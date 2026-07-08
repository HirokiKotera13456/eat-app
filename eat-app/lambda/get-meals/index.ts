import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyResultV2,
} from 'aws-lambda';
import { QueryCommand, GetCommand } from '@aws-sdk/lib-dynamodb';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ddb, s3 } from '../shared/aws';
import { userPk, PLAN_SK, MEAL_SK_PREFIX, dateFromMealSk } from '../shared/keys';
import { json, getUserId, todayInTokyo } from '../shared/http';

const TABLE_NAME = process.env.TABLE_NAME!;
const BUCKET_NAME = process.env.BUCKET_NAME!;

// 表示用 URL の有効期限(秒)。設計理由: 閲覧用途なので1時間で十分。
const VIEW_URL_TTL_SECONDS = 3600;

/**
 * getMeals: ログインユーザーの投稿一覧を取得する(ヒートマップ表示用)。
 *
 * 処理の流れ:
 *  1. JWT から userId を取得。
 *  2. PK=USER#{userId} かつ SK が MEAL# で始まる項目を Query。
 *  3. 各写真は非公開 S3 にあるため、表示用の署名付き GET URL を発行して返す。
 *
 * 設計理由: バケットは非公開なので、フロントが直接 URL で表示できるよう
 *   短命の署名付き GET URL をサーバー側で生成する(キーだけ返すと表示できない)。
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

  const result = await ddb.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :mealPrefix)',
      ExpressionAttributeValues: {
        ':pk': userPk(userId),
        ':mealPrefix': MEAL_SK_PREFIX,
      },
      // 設計理由: ヒートマップは日付の新しい順で扱いやすいよう降順で返す。
      ScanIndexForward: false,
    }),
  );

  const items = result.Items ?? [];
  const meals = await Promise.all(
    items.map(async (item) => {
      const s3Key = item.photo_s3_key as string | undefined;
      // 写真がある場合のみ署名付き GET URL を発行(presign はローカル計算で低コスト)。
      const photoUrl = s3Key
        ? await getSignedUrl(s3, new GetObjectCommand({ Bucket: BUCKET_NAME, Key: s3Key }), {
            expiresIn: VIEW_URL_TTL_SECONDS,
          })
        : '';
      return {
        date: dateFromMealSk(item.SK as string),
        user_comment: item.user_comment ?? '',
        ai_comment: item.ai_comment ?? '',
        ai_persona: item.ai_persona ?? '',
        photo_url: photoUrl,
        created_at: item.created_at ?? '',
      };
    }),
  );

  // 本日の AI コメント使用回数も返す(フロントの残り回数表示用)。
  // 設計理由: count_reset_date が今日でなければ 0 とみなす(日付が変われば実質リセット)。
  const planRes = await ddb.send(
    new GetCommand({ TableName: TABLE_NAME, Key: { PK: userPk(userId), SK: PLAN_SK } }),
  );
  const plan = planRes.Item;
  const aiCommentCountToday =
    plan?.count_reset_date === todayInTokyo() && typeof plan?.ai_comment_count_today === 'number'
      ? plan.ai_comment_count_today
      : 0;

  return json(200, { meals, ai_comment_count_today: aiCommentCountToday });
};
