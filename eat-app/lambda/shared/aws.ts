import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { S3Client } from '@aws-sdk/client-s3';
import { SecretsManagerClient } from '@aws-sdk/client-secrets-manager';

/**
 * AWS SDK クライアントの共有インスタンス。
 *
 * 設計理由: クライアントはハンドラの外(モジュールスコープ)で 1 回だけ生成する。
 *   Lambda は同じ実行環境を使い回す(ウォームスタート)ため、毎回作り直すより
 *   接続を再利用でき高速。
 */

// DocumentClient を使うと、DynamoDB の型付き JSON を素の JS オブジェクトとして扱える。
export const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

export const s3 = new S3Client({});

export const secrets = new SecretsManagerClient({});
