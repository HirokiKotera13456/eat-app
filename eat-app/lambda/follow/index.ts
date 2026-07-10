import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyResultV2,
} from 'aws-lambda';
import { QueryCommand, BatchGetCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from '../shared/aws';
import {
  userPk,
  PROFILE_SK,
  followingSk,
  followerSk,
  FOLLOWING_PREFIX,
  FOLLOWER_PREFIX,
  idFromFollowingSk,
  idFromFollowerSk,
} from '../shared/keys';
import { json, getUserId } from '../shared/http';

const TABLE_NAME = process.env.TABLE_NAME!;

/** userId の配列 → 表示名付きのユーザー概要に変換(PROFILE を BatchGet)。 */
async function toUserSummaries(ids: string[]) {
  if (ids.length === 0) return [];
  const capped = ids.slice(0, 100); // BatchGet は最大100件
  const res = await ddb.send(
    new BatchGetCommand({
      RequestItems: {
        [TABLE_NAME]: { Keys: capped.map((id) => ({ PK: userPk(id), SK: PROFILE_SK })) },
      },
    }),
  );
  const rows = res.Responses?.[TABLE_NAME] ?? [];
  const nameById = new Map<string, string>();
  for (const r of rows) {
    const uid = (r.PK as string).slice('USER#'.length);
    nameById.set(uid, (r.display_name as string) ?? '');
  }
  return capped.map((id) => ({ user_id: id, display_name: nameById.get(id) ?? '' }));
}

/**
 * follow: フォロー/アンフォローとフォロー一覧。
 * 設計理由: フォローは「FOLLOWING(自分→相手)」「FOLLOWER(相手←自分)」の両方向エッジと
 *   双方の PROFILE カウンタを TransactWrite で原子的に更新し、片方だけ残る不整合を防ぐ。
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
    case 'POST /users/{userId}/follow': {
      const target = event.pathParameters?.userId;
      if (!target) return json(400, { message: 'userId is required' });
      if (target === me) return json(400, { message: '自分自身はフォローできません' });
      const now = new Date().toISOString();
      try {
        await ddb.send(
          new TransactWriteCommand({
            TransactItems: [
              {
                Put: {
                  TableName: TABLE_NAME,
                  Item: { PK: userPk(me), SK: followingSk(target), created_at: now },
                  ConditionExpression: 'attribute_not_exists(SK)', // 二重フォロー防止
                },
              },
              {
                Put: {
                  TableName: TABLE_NAME,
                  Item: { PK: userPk(target), SK: followerSk(me), created_at: now },
                },
              },
              {
                Update: {
                  TableName: TABLE_NAME,
                  Key: { PK: userPk(me), SK: PROFILE_SK },
                  UpdateExpression: 'ADD following_count :one',
                  ExpressionAttributeValues: { ':one': 1 },
                },
              },
              {
                Update: {
                  TableName: TABLE_NAME,
                  Key: { PK: userPk(target), SK: PROFILE_SK },
                  UpdateExpression: 'ADD followers_count :one',
                  ExpressionAttributeValues: { ':one': 1 },
                },
              },
            ],
          }),
        );
      } catch (e) {
        // すでにフォロー済み(条件失敗でトランザクション全体がキャンセル)は成功扱い。
        if ((e as { name?: string })?.name === 'TransactionCanceledException') {
          return json(200, { is_following: true });
        }
        throw e;
      }
      return json(200, { is_following: true });
    }

    case 'DELETE /users/{userId}/follow': {
      const target = event.pathParameters?.userId;
      if (!target) return json(400, { message: 'userId is required' });
      try {
        await ddb.send(
          new TransactWriteCommand({
            TransactItems: [
              {
                Delete: {
                  TableName: TABLE_NAME,
                  Key: { PK: userPk(me), SK: followingSk(target) },
                  ConditionExpression: 'attribute_exists(SK)', // 未フォローなら何もしない
                },
              },
              {
                Delete: { TableName: TABLE_NAME, Key: { PK: userPk(target), SK: followerSk(me) } },
              },
              {
                Update: {
                  TableName: TABLE_NAME,
                  Key: { PK: userPk(me), SK: PROFILE_SK },
                  UpdateExpression: 'ADD following_count :neg',
                  ExpressionAttributeValues: { ':neg': -1 },
                },
              },
              {
                Update: {
                  TableName: TABLE_NAME,
                  Key: { PK: userPk(target), SK: PROFILE_SK },
                  UpdateExpression: 'ADD followers_count :neg',
                  ExpressionAttributeValues: { ':neg': -1 },
                },
              },
            ],
          }),
        );
      } catch (e) {
        if ((e as { name?: string })?.name === 'TransactionCanceledException') {
          return json(200, { is_following: false });
        }
        throw e;
      }
      return json(200, { is_following: false });
    }

    case 'GET /me/following': {
      const res = await ddb.send(
        new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :pfx)',
          ExpressionAttributeValues: { ':pk': userPk(me), ':pfx': FOLLOWING_PREFIX },
        }),
      );
      const ids = (res.Items ?? []).map((it) => idFromFollowingSk(it.SK as string));
      return json(200, { users: await toUserSummaries(ids) });
    }

    case 'GET /me/followers': {
      const res = await ddb.send(
        new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :pfx)',
          ExpressionAttributeValues: { ':pk': userPk(me), ':pfx': FOLLOWER_PREFIX },
        }),
      );
      const ids = (res.Items ?? []).map((it) => idFromFollowerSk(it.SK as string));
      return json(200, { users: await toUserSummaries(ids) });
    }

    default:
      return json(404, { message: 'not found' });
  }
};
