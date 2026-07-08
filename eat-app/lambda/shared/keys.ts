/**
 * DynamoDB のキー構築ヘルパ(シングルテーブル設計)。
 *
 * 設計理由: PK/SK の文字列フォーマットを 1 箇所に集約し、
 *   各 Lambda でのタイプミス由来のバグを防ぐ。
 *
 *   PK = USER#{userId}      … その人のデータをまとめる
 *   SK = MEAL#{yyyy-mm-dd}  … 日付ごとの投稿
 *   SK = PLAN               … その人の利用状況(プラン/AIコメント回数)
 */
export const userPk = (userId: string): string => `USER#${userId}`;
export const mealSk = (date: string): string => `MEAL#${date}`;

export const PLAN_SK = 'PLAN';
export const MEAL_SK_PREFIX = 'MEAL#';

/** MEAL#2026-07-07 → 2026-07-07 のように日付部分だけ取り出す。 */
export const dateFromMealSk = (sk: string): string => sk.slice(MEAL_SK_PREFIX.length);
