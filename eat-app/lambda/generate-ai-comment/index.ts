import type {
  APIGatewayProxyEventV2WithJWTAuthorizer,
  APIGatewayProxyResultV2,
} from 'aws-lambda';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { ddb, s3, secrets } from '../shared/aws';
import { userPk, mealSk, PLAN_SK } from '../shared/keys';
import { json, getUserId, todayInTokyo, parseJsonBody } from '../shared/http';
import { resolvePersona, GEMINI_MODEL, DAILY_FREE_LIMIT } from '../shared/persona';

const TABLE_NAME = process.env.TABLE_NAME!;
const BUCKET_NAME = process.env.BUCKET_NAME!;
const GEMINI_SECRET_ARN = process.env.GEMINI_SECRET_ARN!;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Gemini API キーのキャッシュ。
 * 設計理由: Secrets Manager の GetSecretValue は課金対象かつ遅い。
 *   ウォームスタート間で使い回せるようモジュールスコープに保持し、呼び出し回数を減らす。
 */
let cachedApiKey: string | undefined;

const getGeminiApiKey = async (): Promise<string> => {
  if (cachedApiKey) return cachedApiKey;
  const res = await secrets.send(new GetSecretValueCommand({ SecretId: GEMINI_SECRET_ARN }));
  const raw = res.SecretString ?? '{}';
  // Secret は {"GEMINI_API_KEY":"..."} という JSON で保存する想定。
  const parsed = JSON.parse(raw) as { GEMINI_API_KEY?: string };
  if (!parsed.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY not set in secret');
  }
  cachedApiKey = parsed.GEMINI_API_KEY;
  return cachedApiKey;
};

/**
 * generateAiComment: 写真と一言コメントから AI コメントを生成する。
 *
 * 処理の流れ:
 *  1. JWT から userId、パスから date を取得。
 *  2. 対象の MEAL レコードを取得(なければ 404)。
 *  3. PLAN の利用回数を確認 → free で本日分を使い切っていれば 429(呼び出し前チェック)。
 *  4. S3 の写真を取得し、Secrets Manager のキーで Gemini(Flash-Lite)を呼ぶ。
 *  5. MEAL レコードに ai_comment / ai_persona を追記。
 *  6. PLAN の本日カウントを加算(楽観ロックで安全に更新)。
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

  const date = event.pathParameters?.date ?? '';
  if (!DATE_RE.test(date)) {
    return json(400, { message: 'path parameter {date} must be yyyy-mm-dd' });
  }

  // --- 1'. ペルソナ選択(POST 本体の persona / クエリの persona を受ける。未指定は既定) ---
  // 設計理由: ルートは増やさず、リクエスト本体(またはクエリ)で受ける。
  //   resolvePersona がホワイトリスト照合するので、未知の値は既定に丸められ安全。
  const body = parseJsonBody<{ persona?: string }>(event);
  const personaId = body.persona ?? event.queryStringParameters?.persona;
  const persona = resolvePersona(personaId);

  // --- 2. 対象の MEAL レコードを取得 ---
  const mealRes = await ddb.send(
    new GetCommand({ TableName: TABLE_NAME, Key: { PK: userPk(userId), SK: mealSk(date) } }),
  );
  const meal = mealRes.Item;
  if (!meal) {
    return json(404, { message: 'meal not found for the date' });
  }

  // --- 3. free プランの 1 日 1 回制限チェック(Gemini 呼び出しの前に行う) ---
  const today = todayInTokyo();
  const planRes = await ddb.send(
    new GetCommand({ TableName: TABLE_NAME, Key: { PK: userPk(userId), SK: PLAN_SK } }),
  );
  const plan = planRes.Item;
  const planType = (plan?.plan_type as string) ?? 'free';
  const storedCount = typeof plan?.ai_comment_count_today === 'number' ? plan.ai_comment_count_today : 0;
  // 設計理由: count_reset_date が今日でなければ、日付が変わったとみなしカウントを 0 扱いにする。
  const effectiveCount = plan?.count_reset_date === today ? storedCount : 0;

  if (planType === 'free' && effectiveCount >= DAILY_FREE_LIMIT) {
    return json(429, {
      message: 'daily AI comment limit reached for free plan',
      limit: DAILY_FREE_LIMIT,
    });
  }

  // --- 4. S3 の写真を取得 ---
  const photoKey = meal.photo_s3_key as string;
  let imageBase64: string;
  let mimeType: string;
  try {
    const obj = await s3.send(new GetObjectCommand({ Bucket: BUCKET_NAME, Key: photoKey }));
    const bytes = await obj.Body!.transformToByteArray();
    imageBase64 = Buffer.from(bytes).toString('base64');
    mimeType = obj.ContentType ?? 'image/jpeg';
  } catch {
    // 写真がまだアップロードされていない場合など。
    return json(400, { message: 'photo not found in storage. Upload it first.' });
  }

  // --- 4. Gemini(Flash-Lite)呼び出し ---
  const userComment = (meal.user_comment as string) ?? '';
  let aiComment: string;
  try {
    const apiKey = await getGeminiApiKey();
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: GEMINI_MODEL,
      systemInstruction: persona.instruction,
    });
    const result = await model.generateContent([
      { text: `飼い主の一言コメント: 「${userComment}」\nこのペットの写真と一言への感想をお願いします。` },
      { inlineData: { mimeType, data: imageBase64 } },
    ]);
    aiComment = result.response.text().trim();
  } catch (err) {
    console.error('Gemini API call failed', err);
    return json(502, { message: 'failed to generate AI comment' });
  }

  // --- 5. MEAL レコードに追記 ---
  // 設計理由: attribute_exists で対象レコードの存在を条件にし、万一の競合で
  //   空レコードを作ってしまわないようにする。
  await ddb.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: { PK: userPk(userId), SK: mealSk(date) },
      UpdateExpression: 'SET ai_comment = :c, ai_persona = :p',
      ConditionExpression: 'attribute_exists(SK)',
      ExpressionAttributeValues: {
        ':c': aiComment,
        ':p': persona.name,
      },
    }),
  );

  // --- 6. PLAN の本日カウントを加算(楽観ロック) ---
  // 設計理由: 「読み取った storedCount と一致する場合のみ更新」する条件を付け、
  //   同時実行による二重加算を防ぐ。日付が変わっていれば count_reset_date も今日に更新。
  //   Gemini 生成に成功してから加算するため、生成失敗で 1 日分を無駄に消費しない。
  try {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: userPk(userId), SK: PLAN_SK },
        UpdateExpression:
          'SET plan_type = if_not_exists(plan_type, :free), ai_comment_count_today = :newCount, count_reset_date = :today',
        ConditionExpression:
          'attribute_not_exists(PK) OR attribute_not_exists(ai_comment_count_today) OR ai_comment_count_today = :storedCount',
        ExpressionAttributeValues: {
          ':free': 'free',
          ':newCount': effectiveCount + 1,
          ':today': today,
          ':storedCount': storedCount,
        },
      }),
    );
  } catch (err) {
    // 同時実行でカウントが既に進んでいた場合。コメント自体は生成済みなので、
    // ここではログのみ残して成功レスポンスを返す。
    console.warn('plan count update skipped (concurrent update)', err);
  }

  return json(200, {
    date,
    ai_comment: aiComment,
    ai_persona: persona.name,
  });
};
