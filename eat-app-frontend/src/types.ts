/**
 * ドメイン型。バックエンド(DynamoDB)の属性名と対応させ、後で本物の API に
 * 差し替えても型がそのまま使えるようにしている。
 *
 * 対応: バックエンドは写真を photo_s3_key(S3キー)で持つが、モックでは表示用の
 *   URL を持つため photo_url としている(本番接続時は署名付きGETのURLに相当)。
 */
export interface Meal {
  date: string; // yyyy-mm-dd(SK の MEAL#{date} に対応)
  user_comment: string;
  ai_comment: string; // 未生成なら空文字
  ai_persona: string; // 未生成なら空文字
  photo_url: string;
  created_at: string; // ISO 8601
}

export type PlanType = 'free' | 'premium';

export interface Plan {
  plan_type: PlanType;
  ai_comment_count_today: number;
  count_reset_date: string; // yyyy-mm-dd
}

export interface Persona {
  id: string;
  name: string;
}

/** モック API が上限超過時に投げるエラー(本物の 429 に相当)。 */
export class RateLimitError extends Error {
  constructor(
    message: string,
    public readonly limit: number,
  ) {
    super(message);
    this.name = 'RateLimitError';
  }
}
