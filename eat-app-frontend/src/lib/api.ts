import type { Meal, Profile, UserSummary, FeedItem } from '@/types';
import { RateLimitError } from '@/types';
import { config } from '@/config';
import { getIdToken } from '@/auth/cognito';

/**
 * 本番 API クライアント。バックエンド(API Gateway + Cognito JWT + Lambda)を呼ぶ。
 * 設計理由: すべての呼び出しに Cognito の IdToken を Authorization ヘッダで付ける
 *   (バックエンドの JWT Authorizer が検証する)。モック版と同じ関数シグネチャなので
 *   画面側の変更は最小限。
 */

export const FREE_LIMIT = 3;

async function authHeader(): Promise<Record<string, string>> {
  const token = await getIdToken();
  if (!token) throw new Error('ログインが必要です');
  return { Authorization: `Bearer ${token}` };
}

/**
 * postMeal: 投稿する。
 *  1. POST /meals で署名付き PUT URL を受け取る。
 *  2. その URL へ写真を直接 S3 に PUT(バックエンドを写真が通らない)。
 * 表示用には、その場の File から作った objectURL を photo_url として返す
 * (アップロード直後の画面表示用。履歴取得時はサーバーが署名付き GET URL を返す)。
 */
export async function postMeal(input: { userComment: string; file: File }): Promise<Meal> {
  const contentType = input.file.type || 'image/jpeg';
  const res = await fetch(`${config.apiBaseUrl}/meals`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify({ user_comment: input.userComment, content_type: contentType }),
  });
  if (!res.ok) throw new Error(`投稿に失敗しました (${res.status})`);
  const data = (await res.json()) as { date: string; upload_url: string; upload_content_type: string };

  // 署名付き URL へ写真を直接アップロード。
  const put = await fetch(data.upload_url, {
    method: 'PUT',
    headers: { 'Content-Type': data.upload_content_type },
    body: input.file,
  });
  if (!put.ok) throw new Error(`写真のアップロードに失敗しました (${put.status})`);

  return {
    date: data.date,
    user_comment: input.userComment.trim(),
    ai_comment: '',
    ai_persona: '',
    photo_url: URL.createObjectURL(input.file),
    created_at: new Date().toISOString(),
  };
}

/**
 * generateAiComment: AIコメントを生成。
 * free 上限超過時、バックエンドは 429 を返すので RateLimitError に変換する。
 *
 * 設計理由: persona(ペルソナID)を渡すと、そのキャラでコメントを生成する。
 *   ルートは増やさず POST 本体で受け渡す(バックエンドはホワイトリスト照合し、
 *   未指定/未知なら既定ペルソナに丸める)。
 */
export async function generateAiComment(
  date: string,
  persona?: string,
): Promise<{ aiComment: string; aiPersona: string }> {
  const res = await fetch(`${config.apiBaseUrl}/meals/${date}/ai-comment`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify(persona ? { persona } : {}),
  });
  if (res.status === 429) {
    throw new RateLimitError('本日のAIコメントは上限に達しました（無料プランは1日1回）', FREE_LIMIT);
  }
  if (!res.ok) throw new Error(`AIコメントの生成に失敗しました (${res.status})`);
  const data = (await res.json()) as { ai_comment: string; ai_persona: string };
  return { aiComment: data.ai_comment, aiPersona: data.ai_persona };
}

/**
 * getMeals: 投稿一覧を取得(写真は署名付き GET URL 付き)。
 * あわせて本日の AI コメント使用回数(残り表示用)も返す。
 */
export async function getMeals(): Promise<{ meals: Meal[]; aiCommentCountToday: number }> {
  const res = await fetch(`${config.apiBaseUrl}/meals`, {
    headers: { ...(await authHeader()) },
  });
  if (!res.ok) throw new Error(`一覧の取得に失敗しました (${res.status})`);
  const data = (await res.json()) as { meals: Meal[]; ai_comment_count_today?: number };
  return { meals: data.meals, aiCommentCountToday: data.ai_comment_count_today ?? 0 };
}

// === ソーシャル ===
/** JWT を付けて API を叩く共通ヘルパ。 */
async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${config.apiBaseUrl}${path}`, {
    ...init,
    headers: { ...(init?.headers ?? {}), ...(await authHeader()) },
  });
}

async function errorMessage(res: Response, fallback: string): Promise<string> {
  const body = (await res.json().catch(() => ({}))) as { message?: string };
  return body.message ?? `${fallback} (${res.status})`;
}

/** 自分のプロフィール(display_name が空/is_setup=false なら未設定)。 */
export async function getMe(): Promise<Profile> {
  const res = await apiFetch('/me');
  if (!res.ok) throw new Error(await errorMessage(res, 'プロフィール取得に失敗しました'));
  return (await res.json()) as Profile;
}

/** 表示名を設定/変更。 */
export async function updateMe(displayName: string): Promise<void> {
  const res = await apiFetch('/me', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ display_name: displayName }),
  });
  if (!res.ok) throw new Error(await errorMessage(res, '更新に失敗しました'));
}

/** 表示名で前方一致検索。 */
export async function searchUsers(q: string): Promise<UserSummary[]> {
  if (!q.trim()) return [];
  const res = await apiFetch(`/users?q=${encodeURIComponent(q.trim())}`);
  if (!res.ok) throw new Error(await errorMessage(res, '検索に失敗しました'));
  return ((await res.json()) as { users: UserSummary[] }).users;
}

/** 対象ユーザーのプロフィール(is_following 付き)。 */
export async function getUserProfile(userId: string): Promise<Profile> {
  const res = await apiFetch(`/users/${encodeURIComponent(userId)}`);
  if (!res.ok) throw new Error(await errorMessage(res, 'プロフィール取得に失敗しました'));
  return (await res.json()) as Profile;
}

/** 対象ユーザーの投稿一覧。 */
export async function getUserMeals(userId: string): Promise<Meal[]> {
  const res = await apiFetch(`/users/${encodeURIComponent(userId)}/meals`);
  if (!res.ok) throw new Error(await errorMessage(res, '投稿の取得に失敗しました'));
  return ((await res.json()) as { meals: Meal[] }).meals;
}

export async function followUser(userId: string): Promise<void> {
  const res = await apiFetch(`/users/${encodeURIComponent(userId)}/follow`, { method: 'POST' });
  if (!res.ok) throw new Error(await errorMessage(res, 'フォローに失敗しました'));
}

export async function unfollowUser(userId: string): Promise<void> {
  const res = await apiFetch(`/users/${encodeURIComponent(userId)}/follow`, { method: 'DELETE' });
  if (!res.ok) throw new Error(await errorMessage(res, 'アンフォローに失敗しました'));
}

export async function getFollowing(): Promise<UserSummary[]> {
  const res = await apiFetch('/me/following');
  if (!res.ok) throw new Error(await errorMessage(res, '取得に失敗しました'));
  return ((await res.json()) as { users: UserSummary[] }).users;
}

export async function getFollowers(): Promise<UserSummary[]> {
  const res = await apiFetch('/me/followers');
  if (!res.ok) throw new Error(await errorMessage(res, '取得に失敗しました'));
  return ((await res.json()) as { users: UserSummary[] }).users;
}

/** フォロー中ユーザーのタイムライン。 */
export async function getFeed(): Promise<FeedItem[]> {
  const res = await apiFetch('/feed');
  if (!res.ok) throw new Error(await errorMessage(res, 'フィード取得に失敗しました'));
  return ((await res.json()) as { items: FeedItem[] }).items;
}
