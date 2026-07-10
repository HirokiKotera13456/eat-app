---
title: "AI×食事記録SNSを個人開発した記録（AWS CDK + React + Gemini）"
emoji: "🍽️"
type: "tech"
topics: ["aws", "awscdk", "react", "dynamodb", "個人開発"]
published: false
---

## はじめに

「今日食べたごはんを1枚の写真と一言で記録すると、AIがやさしくコメントしてくれる」——そんな食事記録SNS **「今日の一皿」** を個人開発しました。学習とポートフォリオを兼ねて、**できるだけ無料枠に収まるサーバーレス構成**でゼロから作り、公開・ソーシャル機能追加まで一通りやったので、その記録を1本にまとめます。

作ったもの（機能）:

- 📷 **投稿**: 写真1枚 + 一言コメント
- 🤖 **AIコメント生成**: Google Gemini が「やさしい美食家」として感想を返す
- 🖼️ **おしゃれカード表示** & **ヒートマップ**（GitHubの草風に継続を可視化）
- 👥 **ソーシャル**: 表示名でユーザー検索 → フォロー → フィード（タイムライン）でフォロー中の投稿を閲覧

技術スタックはざっくり以下です。

| レイヤー | 採用技術 |
|---|---|
| IaC | AWS CDK (TypeScript) |
| 認証 | Amazon Cognito (User Pool) |
| API | API Gateway (HTTP API) + JWT Authorizer |
| 処理 | AWS Lambda (Node.js 20, TypeScript) |
| DB | Amazon DynamoDB（シングルテーブル） |
| 画像 | Amazon S3（署名付きURL） |
| AI | Google Gemini API（Flash-Lite） |
| 秘密情報 | AWS Secrets Manager |
| フロント | Vite + React 19 + TypeScript |
| UI | Tailwind CSS v4 + shadcn/ui |
| 配信 | S3 + CloudFront |

:::message
本記事のコードは要点を抜粋・簡略化しています。値（API URL やリソース名）は例示です。
:::

## 全体アーキテクチャ

```mermaid
flowchart TB
  U["ユーザー / ブラウザ"] -->|HTTPS| CF["CloudFront"]
  CF --> S3W["S3: 静的サイト（非公開 / OAC）"]
  U -->|"JWT (Authorization)"| APIGW["API Gateway (HTTP API)＋JWT Authorizer"]
  COG["Cognito User Pool"] -. JWT検証 .-> APIGW
  APIGW --> L1["Lambda: postMeal"]
  APIGW --> L2["Lambda: generateAiComment"]
  APIGW --> L3["Lambda: getMeals"]
  APIGW --> L4["Lambda: profile"]
  APIGW --> L5["Lambda: follow"]
  APIGW --> L6["Lambda: feed"]
  L1 --> DDB["DynamoDB（単一テーブル）"]
  L3 --> DDB
  L4 --> DDB
  L5 --> DDB
  L6 --> DDB
  L1 -->|署名付きPUT| S3P["S3: 写真（非公開）"]
  L3 -->|署名付きGET| S3P
  L6 -->|署名付きGET| S3P
  L2 --> SM["Secrets Manager: Geminiキー"]
  L2 --> GEM["Google Gemini API"]
```

ポイントは **「サーバーを常時起動しない」** こと。アクセスが無ければ課金も発生しないので、個人開発の放置に強い構成です。

## なぜサーバーレス + 単一テーブルなのか

設計の最優先事項は **「無料枠に収める」** ことでした。

- **DynamoDB はオンデマンド（PAY_PER_REQUEST）**: アイドル時の固定料金なし。
- **Lambda + API Gateway (HTTP API)**: 使った分だけ。HTTP API は REST API より安い。
- **DynamoDB シングルテーブル設計**: GSIを使わず、PK/SKだけで複数の実体を1テーブルに同居。運用がシンプルで、テーブル1つで完結します。

「初心者が高額請求を食らう典型」の NAT Gateway や常時起動EC2/RDSを**一切使わない**ことも意識しました。

## バックエンド（AWS CDK）

### スタック分割

関心事ごとに4スタックへ分割しました。依存の向きは Data / Auth → Api、Hosting は独立です。

```mermaid
flowchart LR
  Data["DataStack: DynamoDB + S3"] --> Api["ApiStack: API GW + Lambda + Secrets"]
  Auth["AuthStack: Cognito"] --> Api
  Host["HostingStack: S3 + CloudFront"]
```

`bin/eat-app.ts` で各スタックを生成し、参照を渡すだけで CDK が依存（作成順）を解決してくれます。

```ts
const dataStack = new DataStack(app, 'EatAppDataStack', { env });
const authStack = new AuthStack(app, 'EatAppAuthStack', { env });
new ApiStack(app, 'EatAppApiStack', {
  env,
  table: dataStack.table,          // DynamoDB を渡す
  photoBucket: dataStack.photoBucket,
  userPool: authStack.userPool,    // Cognito を渡す
  userPoolClient: authStack.userPoolClient,
});
new HostingStack(app, 'EatAppHostingStack', { env });
```

### DataStack（DynamoDB + S3）

```ts
this.table = new dynamodb.Table(this, 'MealDiaryTable', {
  tableName: 'MealDiaryTable',
  partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
  sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
  billingMode: dynamodb.BillingMode.PAY_PER_REQUEST, // オンデマンド
});

this.photoBucket = new s3.Bucket(this, 'PhotoBucket', {
  blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL, // 一般公開しない
  cors: [{ allowedMethods: [s3.HttpMethods.PUT, s3.HttpMethods.GET], allowedOrigins: ['*'] }],
});
```

### シングルテーブル設計

1つの `MealDiaryTable` に、投稿・利用状況・プロフィール・フォロー関係・検索インデックスまで全部同居させています。

| 目的 | PK | SK | 主な属性 |
|---|---|---|---|
| 投稿 | `USER#{userId}` | `MEAL#{yyyy-mm-dd}` | photo_s3_key, user_comment, ai_comment, ai_persona |
| 利用状況 | `USER#{userId}` | `PLAN` | ai_comment_count_today, count_reset_date |
| プロフィール | `USER#{userId}` | `PROFILE` | display_name, followers_count, following_count |
| フォロー中 | `USER#{me}` | `FOLLOWING#{targetId}` | created_at |
| フォロワー | `USER#{target}` | `FOLLOWER#{me}` | created_at |
| 検索用 | `USERS` | `NAME#{名前小文字}#{userId}` | userId, display_name |

`PK = USER#{userId}` で「その人のデータ一式」がまとまり、`begins_with(SK, "MEAL#")` で投稿だけ、`begins_with(SK, "FOLLOWING#")` でフォロー一覧…と絞れます。キーの文字列は1ファイルに集約してタイプミスを防ぎました。

```ts
export const userPk = (userId: string) => `USER#${userId}`;
export const mealSk = (date: string) => `MEAL#${date}`;
export const followingSk = (targetId: string) => `FOLLOWING#${targetId}`;
```

### API Gateway + Cognito JWT Authorizer

全ルートを Cognito の JWT で保護します。`userId` は**リクエストのパラメータではなく、検証済みJWTの `sub`** から取るのがセキュリティの肝です（他人のIDを詐称して他人のデータに触れない）。

```ts
const authorizer = new HttpUserPoolAuthorizer('CognitoAuthorizer', userPool, {
  userPoolClients: [userPoolClient],
});

httpApi.addRoutes({
  path: '/meals',
  methods: [HttpMethod.POST],
  integration: new HttpLambdaIntegration('PostMealIntegration', postMealFn),
  authorizer, // ← Lambda 起動前に JWT を検証
});
```

Lambda 側は共通ヘルパで sub を取り出します。

```ts
export const getUserId = (event) => {
  const sub = event.requestContext.authorizer?.jwt?.claims?.sub;
  if (typeof sub !== 'string') throw new Error('Unauthorized');
  return sub;
};
```

### Lambda は「最小権限」で

6つのLambdaは共通の `makeFunction` ヘルパ（esbuildバンドル・ログ保持1週間など）で生成し、権限は CDK の grant ヘルパで**必要な操作だけ**を付与しました。

```ts
// postMeal: 署名付きPUT用のS3書き込み + DynamoDB書き込み
photoBucket.grantPut(postMealFn);
table.grantWriteData(postMealFn);

// getMeals: DynamoDB読み取り + S3読み取り（署名付きGET発行のため）
table.grantReadData(getMealsFn);
photoBucket.grantRead(getMealsFn);
```

`cdk synth` で生成されたIAMポリシーを確認すると、getMeals には書き込み権限が一切付いていない、といった最小権限を目視できます。

### 写真はLambdaを通さない（署名付きURL）

数MBの画像をLambda経由で運ぶと実行時間・転送量が無駄。そこで **postMeal は「S3への署名付きPUT URL」だけ発行**し、写真本体はフロントから直接S3へアップロードします。

```ts
const uploadUrl = await getSignedUrl(
  s3,
  new PutObjectCommand({ Bucket: BUCKET_NAME, Key: s3Key, ContentType: contentType }),
  { expiresIn: 300 }, // 5分だけ有効
);
```

閲覧時（getMeals / feed）は逆に **署名付きGET URL** を発行して返します。バケットは非公開のままなので、URLを知らなければ画像は見られません。

### Gemini呼び出し + free制限

AIコメント生成は「呼び出し前に回数チェック → Gemini呼び出し → 結果を追記 → カウント加算」の流れ。キーは環境変数に直書きせず **Secrets Manager** から取得します。

```ts
// 1日の上限チェック（count_reset_date が今日でなければ 0 扱い）
const effectiveCount = plan?.count_reset_date === today ? storedCount : 0;
if (planType === 'free' && effectiveCount >= DAILY_FREE_LIMIT) {
  return json(429, { message: 'daily AI comment limit reached' });
}

// Secrets Manager からキーを取得（ウォームスタート間でキャッシュ）
const apiKey = await getGeminiApiKey();
const model = genAI.getGenerativeModel({ model: GEMINI_MODEL, systemInstruction: PERSONA });
const result = await model.generateContent([
  { text: `一言: ${userComment}` },
  { inlineData: { mimeType, data: imageBase64 } },
]);
```

## フロントエンド（Vite + React + Tailwind/shadcn）

React SPA を Vite で構築。UIは Tailwind CSS v4 + shadcn/ui 風のコンポーネントで組みました。

工夫したのは **「モックAPI → 本番API」を差し替えやすくした**ことです。最初はサーバー無しでUIを完成させ、`lib/api.ts` の中身を fetch に差し替えるだけで本番接続できる形に。関数シグネチャを揃えたので画面側の変更は最小限で済みました。

```ts
// すべての呼び出しに Cognito の IdToken を付ける
async function authHeader() {
  const token = await getIdToken();
  if (!token) throw new Error('ログインが必要です');
  return { Authorization: `Bearer ${token}` };
}

export async function postMeal({ userComment, file }) {
  const res = await fetch(`${API}/meals`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify({ user_comment: userComment, content_type: file.type }),
  });
  const { upload_url } = await res.json();
  await fetch(upload_url, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file }); // 直PUT
}
```

認証は `amazon-cognito-identity-js` で、サインアップ / 確認コード / SRPログイン / パスワードリセット・変更を実装。さらに **初回ログイン時に「表示名」を設定させるゲート** を入れ、未設定ならアプリ本体に進めないようにしました（ソーシャルで表示・検索される名前が必要なため）。

## 公開（S3 + CloudFront）

配信は「非公開S3 + CloudFront(HTTPS)」。ログイン（パスワード入力）があるのでHTTPS必須です。これも CDK で `HostingStack` として足しました。

```ts
const siteBucket = new s3.Bucket(this, 'SiteBucket', {
  blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL, // 非公開
});

const distribution = new cloudfront.Distribution(this, 'SiteDistribution', {
  defaultRootObject: 'index.html',
  defaultBehavior: {
    origin: origins.S3BucketOrigin.withOriginAccessControl(siteBucket), // OACでCloudFront専用
    viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
  },
  // SPA対応: 実体の無いパスは index.html を 200 で返す
  errorResponses: [
    { httpStatus: 403, responseHttpStatus: 200, responsePagePath: '/index.html' },
    { httpStatus: 404, responseHttpStatus: 200, responsePagePath: '/index.html' },
  ],
});

// dist を自動アップロード + デプロイ毎にCDNキャッシュ無効化
new s3deploy.BucketDeployment(this, 'DeploySite', {
  sources: [s3deploy.Source.asset('../eat-app-frontend/dist')],
  destinationBucket: siteBucket,
  distribution,
  distributionPaths: ['/*'],
});
```

`npm run build` して `cdk deploy EatAppHostingStack` すれば、アップロードからキャッシュ無効化まで一発です。

## ソーシャル機能の設計

後から「フォロー」と「他ユーザーの投稿閲覧」を追加しました。単一テーブルのまま、GSIを増やさずに実現しています。

### フォロー（両方向エッジ + カウンタを原子的に）

「自分→相手（FOLLOWING）」「相手←自分（FOLLOWER）」の**両方向エッジ**を持ち、両者のカウンタも `TransactWrite` で**まとめて原子的に**更新します。片方だけ書けて不整合、を防ぐためです。

```ts
await ddb.send(new TransactWriteCommand({
  TransactItems: [
    { Put: { TableName, Item: { PK: userPk(me), SK: followingSk(target), created_at },
             ConditionExpression: 'attribute_not_exists(SK)' } }, // 二重フォロー防止
    { Put: { TableName, Item: { PK: userPk(target), SK: followerSk(me), created_at } } },
    { Update: { TableName, Key: { PK: userPk(me), SK: 'PROFILE' },
                UpdateExpression: 'ADD following_count :one', ExpressionAttributeValues: { ':one': 1 } } },
    { Update: { TableName, Key: { PK: userPk(target), SK: 'PROFILE' },
                UpdateExpression: 'ADD followers_count :one', ExpressionAttributeValues: { ':one': 1 } } },
  ],
}));
```

### フィード（read-time fan-out）

フィードは「自分のフォロー一覧を取得 → 各相手の最新投稿を少しずつ取得 → マージして新しい順」というシンプルな**読み取り時集約**にしました。フォロー数が小さい個人アプリ前提の割り切りです（大規模化するなら書き込み時fan-outを検討）。

### 表示名検索（ディレクトリ・パーティション）

表示名は一意にしない方針だったので、`PK = USERS` の1パーティションに `NAME#{名前小文字}#{userId}` を並べ、`begins_with` で**前方一致検索**できるようにしました。GSI不要で検索を実現できます。

## ハマりどころと解決

個人開発でリアルに詰まった点をいくつか。

### 1. Geminiのモデルが無料枠 `limit: 0`

`gemini-2.0-flash-lite` を指定したら、デプロイ後のAIコメント生成が 502 に。CloudWatch Logs を見ると Google 側から `429 quota exceeded ... free_tier_requests, limit: 0` が返っていました。**そのモデルの無料枠が0**だったのが原因。常に最新を指すエイリアス **`gemini-flash-lite-latest`** に変えたら無料枠で通りました。モデルIDは環境変数で差し替えられるようにしておくと、こういう時にコード修正なしで対応できます。

### 2. CloudFrontでSPAの直リンクが404

`/history` などに**直接アクセス**すると、S3にそのオブジェクトが無いため 403/404。前述の `errorResponses` で **403/404 → `/index.html`（200）** にフォールバックさせて解決しました。

### 3. Viteで `global is not defined`

`amazon-cognito-identity-js` が内部で使う `buffer` ポリフィルが Node の `global` を参照し、ブラウザで落ちる問題。Viteの `define` で解決します。

```ts
// vite.config.ts
export default defineConfig({
  define: { global: 'globalThis' },
});
```

### 4. Cognitoが「Username should be an email」

Eメールをサインインエイリアスにしたプールでは、ユーザー名もメール形式でないと作成できませんでした。CLIでのテストユーザー作成時に `--username <email>` にして解決。

### 5. 最小権限はgrantヘルパ + synthで確認

IAMポリシーを手書きせず `table.grantReadData()` などに任せ、`cdk synth` で生成されたテンプレートのアクション一覧を目視。「getMealsに書き込み権限が無い」ことを確認できて安心でした。

## コストの話

低トラフィックの個人アプリでは、月額は **実質 Secrets Manager の約 $0.40 だけ** に収まります。

- DynamoDB（オンデマンド）/ Lambda / API Gateway / Cognito / CloudFront … いずれも無料枠内
- S3 / CloudWatch Logs … 僅少
- 固定費は Secrets Manager（1シークレット $0.40/月）

`AWS Budgets` で「月$5でメール通知」を1つ入れておくと、想定外の課金にすぐ気づけます。

## まとめ / 学び

- **IaC（CDK）の再現性は正義**。`cdk deploy` 一発で作り直せるし、`cdk destroy` で綺麗に消せる。学習で作って壊してを繰り返すのに最適でした。
- **単一テーブル設計**は最初はとっつきにくいですが、「PKでまとめてSKで絞る」の感覚を掴むと、GSIなしでも意外と多くのアクセスパターンをさばけます。
- **署名付きURL**でLambdaに重い画像を通さない、**JWTのsubを正とする**、**最小権限をgrantに任せる**——このあたりはサーバーレスの定番として身についた気がします。

次は独自ドメイン + ACM証明書、CI/CD（GitHub Actions で `cdk deploy`）、画像のサムネイル生成あたりに手を広げたいところです。

ここまで読んでいただきありがとうございました。同じようにサーバーレスで個人開発する方の参考になれば嬉しいです🍽️
