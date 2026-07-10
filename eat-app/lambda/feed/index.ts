import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyResultV2,
} from 'aws-lambda';
import { QueryCommand, BatchGetCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from '../shared/aws';
import {
  userPk,
  PROFILE_SK,
  MEAL_SK_PREFIX,
  FOLLOWING_PREFIX,
  dateFromMealSk,
  idFromFollowingSk,
} from '../shared/keys';
import { json, getUserId } from '../shared/http';
import { presignView } from '../shared/photos';

const TABLE_NAME = process.env.TABLE_NAME!;
const BUCKET_NAME = process.env.BUCKET_NAME!;

const MAX_FOLLOWEES = 50; // フィードで集約するフォロー相手の上限
const MEALS_PER_USER = 10; // 各相手から取る最新件数
const FEED_LIMIT = 50; // フィードに返す最大件数

/** MEAL 項目 + 署名付きURL を API 形へ。 */
async function toMeal(item: Record<string, unknown>) {
  const key = item.photo_s3_key as string | undefined;
  return {
    date: dateFromMealSk(item.SK as string),
    user_comment: (item.user_comment as string) ?? '',
    ai_comment: (item.ai_comment as string) ?? '',
    ai_persona: (item.ai_persona as string) ?? '',
    photo_url: key ? await presignView(BUCKET_NAME, key) : '',
    created_at: (item.created_at as string) ?? '',
  };
}

const queryMeals = (userId: string, limit?: number) =>
  ddb.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :pfx)',
      ExpressionAttributeValues: { ':pk': userPk(userId), ':pfx': MEAL_SK_PREFIX },
      ScanIndexForward: false, // 新しい順
      ...(limit ? { Limit: limit } : {}),
    }),
  );

/**
 * feed: フォロー中のタイムラインと、任意ユーザーの投稿一覧。
 * 設計理由: フィードは read-time fan-out(フォロー一覧→各相手の最新を取得→マージ)。
 *   フォロー数が小さい前提。大規模化する場合は fan-out-on-write を検討。
 */
export const handler = async (
  event: APIGatewayProxyEventV2WithJWTAuthorizer,
): Promise<APIGatewayProxyResultV2> => {
  let me: string;
  try {
    me = getUserId(event);
  } catch {
    return json(401, { message: 'Unauthorized' });
  }

  switch (event.routeKey) {
    // 対象ユーザーの投稿一覧(プロフィール閲覧用)。全公開。
    case 'GET /users/{userId}/meals': {
      const target = event.pathParameters?.userId;
      if (!target) return json(400, { message: 'userId is required' });
      const res = await queryMeals(target);
      const meals = await Promise.all((res.Items ?? []).map(toMeal));
      return json(200, { meals });
    }

    // フォロー中のタイムライン。
    case 'GET /feed': {
      const followingRes = await ddb.send(
        new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :pfx)',
          ExpressionAttributeValues: { ':pk': userPk(me), ':pfx': FOLLOWING_PREFIX },
        }),
      );
      const followeeIds = (followingRes.Items ?? [])
        .map((it) => idFromFollowingSk(it.SK as string))
        .slice(0, MAX_FOLLOWEES);
      if (followeeIds.length === 0) return json(200, { items: [] });

      // 各相手の最新投稿を取得(並列)。
      const perUser = await Promise.all(
        followeeIds.map(async (id) => {
          const r = await queryMeals(id, MEALS_PER_USER);
          return (r.Items ?? []).map((item) => ({ authorId: id, item }));
        }),
      );
      const all = perUser.flat();
      all.sort((a, b) => ((a.item.created_at as string) < (b.item.created_at as string) ? 1 : -1));
      const top = all.slice(0, FEED_LIMIT);

      // 投稿者の表示名を BatchGet でまとめて取得。
      const authorIds = [...new Set(top.map((t) => t.authorId))];
      const nameById = new Map<string, string>();
      if (authorIds.length > 0) {
        const profRes = await ddb.send(
          new BatchGetCommand({
            RequestItems: {
              [TABLE_NAME]: { Keys: authorIds.map((id) => ({ PK: userPk(id), SK: PROFILE_SK })) },
            },
          }),
        );
        for (const r of profRes.Responses?.[TABLE_NAME] ?? []) {
          nameById.set((r.PK as string).slice('USER#'.length), (r.display_name as string) ?? '');
        }
      }

      const items = await Promise.all(
        top.map(async ({ authorId, item }) => ({
          ...(await toMeal(item)),
          author: { user_id: authorId, display_name: nameById.get(authorId) ?? '' },
        })),
      );
      return json(200, { items });
    }

    default:
      return json(404, { message: 'not found' });
  }
};
