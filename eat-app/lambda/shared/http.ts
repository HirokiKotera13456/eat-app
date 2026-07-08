import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyResultV2,
} from 'aws-lambda';

/** JSON レスポンスを組み立てる小さなヘルパ。 */
export const json = (statusCode: number, body: unknown): APIGatewayProxyResultV2 => ({
  statusCode,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

/**
 * リクエストからユーザー ID(Cognito の sub)を取り出す。
 *
 * 設計理由: userId はリクエストのパラメータではなく、JWT Authorizer が検証済みの
 *   クレーム(sub)から取得する。これにより「他人の userId を詐称して他人のデータを
 *   読む」ことを構造的に防ぐ(=自分のデータのみアクセス可)。
 */
export const getUserId = (event: APIGatewayProxyEventV2WithJWTAuthorizer): string => {
  const sub = event.requestContext.authorizer?.jwt?.claims?.sub;
  if (typeof sub !== 'string' || sub.length === 0) {
    throw new Error('Unauthorized: missing sub claim');
  }
  return sub;
};

/** リクエストボディ(JSON)をパースする。base64 エンコードにも対応。 */
export const parseJsonBody = <T = Record<string, unknown>>(
  event: APIGatewayProxyEventV2WithJWTAuthorizer,
): T => {
  if (!event.body) return {} as T;
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf-8')
    : event.body;
  return JSON.parse(raw) as T;
};

/**
 * 「今日」の日付(yyyy-mm-dd)を日本時間で返す。
 *
 * 設計理由: 「今日の一皿」は 1 日 1 皿。日付の境界はユーザーの生活時間に合わせ
 *   Asia/Tokyo で判定する(UTC だと日本の深夜〜朝で日付がずれるため)。
 *   en-CA ロケールは yyyy-mm-dd 形式で返るのを利用する。
 */
export const todayInTokyo = (): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
