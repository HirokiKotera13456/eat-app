import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { s3 } from './aws';

/**
 * 非公開 S3 の写真を表示するための署名付き GET URL を発行する共通ヘルパ。
 * 設計理由: feed / userMeals など複数の関数で同じロジックを使うため集約する
 *   (presign はローカル計算なので低コスト)。
 */
export const VIEW_URL_TTL_SECONDS = 3600;

export const presignView = (bucket: string, key: string): Promise<string> =>
  getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), {
    expiresIn: VIEW_URL_TTL_SECONDS,
  });
