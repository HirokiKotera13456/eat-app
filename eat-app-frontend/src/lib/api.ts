import type { Meal } from '@/types';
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
 */
export async function generateAiComment(
  date: string,
): Promise<{ aiComment: string; aiPersona: string }> {
  const res = await fetch(`${config.apiBaseUrl}/meals/${date}/ai-comment`, {
    method: 'POST',
    headers: { ...(await authHeader()) },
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
