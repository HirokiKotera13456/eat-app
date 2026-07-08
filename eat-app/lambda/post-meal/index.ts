import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyResultV2,
} from 'aws-lambda';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, s3 } from '../shared/aws';
import { userPk, mealSk } from '../shared/keys';
import { json, getUserId, parseJsonBody, todayInTokyo } from '../shared/http';

const TABLE_NAME = process.env.TABLE_NAME!;
const BUCKET_NAME = process.env.BUCKET_NAME!;

// 署名付き URL の有効期限(秒)。設計理由: 短くして URL 漏洩時のリスクを抑える。
const UPLOAD_URL_TTL_SECONDS = 300;

interface PostMealBody {
  user_comment?: string;
  content_type?: string; // 例: image/jpeg, image/png
}

/**
 * postMeal: 投稿を受け付ける。
 *
 * 処理の流れ:
 *  1. JWT から userId を取得(パラメータの userId は信用しない)。
 *  2. S3 への「署名付き PUT URL」を発行し、写真はフロントから直接 S3 へ送らせる
 *     (Lambda を写真が通らないので実行時間/転送量を節約=無料枠内)。
 *  3. DynamoDB に MEAL レコードを作成(user_comment を保存、ai_comment はまだ空)。
 */
export const handler = async (
  event: APIGatewayProxyEventV2WithJWTAuthorizer,
): Promise<APIGatewayProxyResultV2> => {
  let userId: string;
  try {
    userId = getUserId(event);
  } catch {
    return json(401, { message: 'Unauthorized' });
  }

  const body = parseJsonBody<PostMealBody>(event);
  const userComment = (body.user_comment ?? '').trim();
  const contentType = body.content_type ?? 'image/jpeg';

  if (userComment.length === 0) {
    return json(400, { message: 'user_comment is required' });
  }
  if (!contentType.startsWith('image/')) {
    return json(400, { message: 'content_type must be an image/* type' });
  }

  // 設計理由: 日付は「今日(JST)」をサーバー側で決める。「今日の一皿」は 1 日 1 皿なので
  //   キーを日付ベースにし、同日の再投稿は上書きされる。
  const date = todayInTokyo();
  // 拡張子は content_type から素朴に決める(image/png → png)。
  const ext = contentType.split('/')[1] ?? 'jpg';
  const s3Key = `meals/${userId}/${date}.${ext}`;

  // --- 1. 署名付き PUT URL を発行 ---
  const uploadUrl = await getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: s3Key,
      ContentType: contentType,
    }),
    { expiresIn: UPLOAD_URL_TTL_SECONDS },
  );

  // --- 2. DynamoDB に MEAL レコードを作成 ---
  await ddb.send(
    new PutCommand({
      TableName: TABLE_NAME,
      Item: {
        PK: userPk(userId),
        SK: mealSk(date),
        photo_s3_key: s3Key,
        user_comment: userComment,
        ai_comment: '', // この時点では空。generateAiComment で追記する。
        ai_persona: '',
        created_at: new Date().toISOString(),
      },
    }),
  );

  return json(201, {
    date,
    s3_key: s3Key,
    // フロントはこの URL に、指定の Content-Type ヘッダを付けて写真を PUT する。
    upload_url: uploadUrl,
    upload_content_type: contentType,
    upload_expires_in: UPLOAD_URL_TTL_SECONDS,
  });
};
