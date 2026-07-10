/**
 * DynamoDB のキー構築ヘルパ(シングルテーブル設計)。
 *
 * 設計理由: PK/SK の文字列フォーマットを 1 箇所に集約し、
 *   各 Lambda でのタイプミス由来のバグを防ぐ。
 *
 *   PK = USER#{userId}         … その人のデータをまとめる
 *   SK = MEAL#{yyyy-mm-dd}     … 日付ごとの投稿
 *   SK = PLAN                  … その人の利用状況(プラン/AIコメント回数)
 *   SK = PROFILE               … その人のプロフィール(表示名など)
 *   SK = FOLLOWING#{targetId}  … 自分がフォローしている相手
 *   SK = FOLLOWER#{followerId} … 自分をフォローしている相手(逆引き用)
 *
 *   PK = USERS                 … 表示名検索用のディレクトリ(1パーティションに集約)
 *   SK = NAME#{nameLower}#{userId} … 表示名(小文字)前方一致で検索できる
 */
export const userPk = (userId: string): string => `USER#${userId}`;
export const mealSk = (date: string): string => `MEAL#${date}`;

export const PLAN_SK = 'PLAN';
export const PROFILE_SK = 'PROFILE';
export const MEAL_SK_PREFIX = 'MEAL#';

/** MEAL#2026-07-07 → 2026-07-07 のように日付部分だけ取り出す。 */
export const dateFromMealSk = (sk: string): string => sk.slice(MEAL_SK_PREFIX.length);

// === フォロー関係(両方向に持って高速に引けるようにする) ===
export const FOLLOWING_PREFIX = 'FOLLOWING#';
export const FOLLOWER_PREFIX = 'FOLLOWER#';
export const followingSk = (targetId: string): string => `${FOLLOWING_PREFIX}${targetId}`;
export const followerSk = (followerId: string): string => `${FOLLOWER_PREFIX}${followerId}`;
export const idFromFollowingSk = (sk: string): string => sk.slice(FOLLOWING_PREFIX.length);
export const idFromFollowerSk = (sk: string): string => sk.slice(FOLLOWER_PREFIX.length);

// === 表示名検索ディレクトリ ===
export const USERS_PK = 'USERS';
export const NAME_PREFIX = 'NAME#';
/** 表示名は一意でないので、SK 末尾に userId を付けて重複を区別する。 */
export const userDirSk = (nameLower: string, userId: string): string =>
  `${NAME_PREFIX}${nameLower}#${userId}`;
/** 検索クエリ(前方一致)用の SK プレフィックス。 */
export const nameSearchPrefix = (queryLower: string): string => `${NAME_PREFIX}${queryLower}`;
