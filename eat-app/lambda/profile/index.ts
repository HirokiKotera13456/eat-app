import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyResultV2,
} from 'aws-lambda';
import { GetCommand, UpdateCommand, DeleteCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from '../shared/aws';
import { userPk, PROFILE_SK, followingSk, USERS_PK, userDirSk, nameSearchPrefix } from '../shared/keys';
import { json, getUserId, parseJsonBody } from '../shared/http';

const TABLE_NAME = process.env.TABLE_NAME!;
const MAX_NAME_LEN = 30;

/** DynamoDB の PROFILE 項目を API 形に整える。 */
function toProfile(item: Record<string, unknown> | undefined, userId: string) {
  return {
    user_id: userId,
    display_name: (item?.display_name as string) ?? '',
    followers_count: (item?.followers_count as number) ?? 0,
    following_count: (item?.following_count as number) ?? 0,
  };
}

/**
 * profile: プロフィール(表示名)と検索を担う。
 * 設計理由: 表示名は一意でないため、検索用に PK=USERS の1パーティションへ
 *   NAME#{小文字}#{userId} を書き、前方一致 Query で探せるようにする。
 *   全ルートは JWT 保護。userId は sub から取得し、パラメータの userId は閲覧対象のみ。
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
    // 自分のプロフィール。display_name が空なら未設定。
    case 'GET /me': {
      const res = await ddb.send(
        new GetCommand({ TableName: TABLE_NAME, Key: { PK: userPk(me), SK: PROFILE_SK } }),
      );
      const p = toProfile(res.Item, me);
      return json(200, { ...p, is_setup: p.display_name.length > 0 });
    }

    // 表示名の設定/変更。
    case 'PUT /me': {
      const body = parseJsonBody<{ display_name?: string }>(event);
      const name = (body.display_name ?? '').trim();
      if (name.length === 0 || name.length > MAX_NAME_LEN) {
        return json(400, { message: `display_name は1〜${MAX_NAME_LEN}文字で指定してください` });
      }
      const nameLower = name.toLowerCase();

      // 旧プロフィール(旧ディレクトリ項目の削除に使う)。
      const cur = await ddb.send(
        new GetCommand({ TableName: TABLE_NAME, Key: { PK: userPk(me), SK: PROFILE_SK } }),
      );
      const oldLower = cur.Item?.display_name_lower as string | undefined;

      // PROFILE を upsert(フォロー数などは保持)。
      await ddb.send(
        new UpdateCommand({
          TableName: TABLE_NAME,
          Key: { PK: userPk(me), SK: PROFILE_SK },
          UpdateExpression:
            'SET display_name = :n, display_name_lower = :nl, created_at = if_not_exists(created_at, :now), followers_count = if_not_exists(followers_count, :z), following_count = if_not_exists(following_count, :z)',
          ExpressionAttributeValues: { ':n': name, ':nl': nameLower, ':now': new Date().toISOString(), ':z': 0 },
        }),
      );

      // 検索ディレクトリを張り替え(名前が変わったら旧項目を削除)。
      if (oldLower && oldLower !== nameLower) {
        await ddb.send(
          new DeleteCommand({ TableName: TABLE_NAME, Key: { PK: USERS_PK, SK: userDirSk(oldLower, me) } }),
        );
      }
      await ddb.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: { PK: USERS_PK, SK: userDirSk(nameLower, me), userId: me, display_name: name },
        }),
      );
      return json(200, { user_id: me, display_name: name });
    }

    // 対象ユーザーのプロフィール + 自分がフォロー中か。
    case 'GET /users/{userId}': {
      const target = event.pathParameters?.userId;
      if (!target) return json(400, { message: 'userId is required' });
      const [pRes, fRes] = await Promise.all([
        ddb.send(new GetCommand({ TableName: TABLE_NAME, Key: { PK: userPk(target), SK: PROFILE_SK } })),
        target === me
          ? Promise.resolve(null)
          : ddb.send(new GetCommand({ TableName: TABLE_NAME, Key: { PK: userPk(me), SK: followingSk(target) } })),
      ]);
      if (!pRes.Item) return json(404, { message: 'user not found' });
      return json(200, {
        ...toProfile(pRes.Item, target),
        is_me: target === me,
        is_following: !!(fRes && fRes.Item),
      });
    }

    // 表示名 前方一致検索。
    case 'GET /users': {
      const q = (event.queryStringParameters?.q ?? '').trim().toLowerCase();
      if (q.length === 0) return json(200, { users: [] });
      const res = await ddb.send(
        new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :pfx)',
          ExpressionAttributeValues: { ':pk': USERS_PK, ':pfx': nameSearchPrefix(q) },
          Limit: 20,
        }),
      );
      const users = (res.Items ?? []).map((it) => ({
        user_id: it.userId as string,
        display_name: it.display_name as string,
      }));
      return json(200, { users });
    }

    default:
      return json(404, { message: 'not found' });
  }
};
