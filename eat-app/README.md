# 「今日の一皿」バックエンドインフラ (AWS CDK)

写真1枚と一言コメントを投稿すると、AI(Google Gemini Flash-Lite)が食事への感想を生成する食事記録アプリのバックエンド。個人開発・学習用途で、AWS/Gemini の無料枠内に収まる構成にしています。

## アーキテクチャ

```
[React SPA] --(Cognito JWT)--> [API Gateway HTTP API + JWT Authorizer]
                                        |
        postMeal          generateAiComment           getMeals
        (署名付きURL発行     (Gemini呼び出し+           (履歴Query)
         +DDB保存)           free1日1回制限)
                                        |
                    [S3 Bucket]  [DynamoDB MealDiaryTable]  [Secrets Manager]
```

スタックは 3 つに分割:
- **EatAppDataStack** … DynamoDB (`MealDiaryTable`, オンデマンド) + 非公開 S3 バケット
- **EatAppAuthStack** … Cognito User Pool + Client
- **EatAppApiStack** … HTTP API + JWT Authorizer + Lambda 3 関数 + Gemini 用 Secret

## ディレクトリ構成

```
eat-app/
├── bin/eat-app.ts            # CDK エントリ。3スタックを生成し依存を配線
├── lib/
│   ├── data-stack.ts         # DynamoDB + S3
│   ├── auth-stack.ts         # Cognito
│   └── api-stack.ts          # API Gateway + Lambda + IAM + Secret
├── lambda/
│   ├── shared/               # クライアント/キー/HTTP/ペルソナの共通コード
│   ├── post-meal/index.ts
│   ├── generate-ai-comment/index.ts
│   └── get-meals/index.ts
├── cdk.json / tsconfig.json / package.json
```

## 前提

- Node.js 20 以上
- **AWS CLI**(認証情報を設定済み: `aws configure`)
- CDK ブートストラップ(アカウント/リージョンで初回のみ): `npx cdk bootstrap`

## デプロイ手順

```bash
npm install

# 設計図を検証(AWSには何も作らない)
npm run synth

# 3スタックをまとめてデプロイ
npm run deploy          # = cdk deploy --all
```

デプロイ後、出力(Outputs)に以下が表示されます:
- `EatAppApiStack.ApiBaseUrl` … API のベース URL
- `EatAppAuthStack.UserPoolId` / `UserPoolClientId` … フロント設定用
- `EatAppApiStack.GeminiSecretName` … 下記でキーを投入する対象

## Gemini API キーの投入(デプロイ後に手動)

キーはコード/環境変数に直書きせず、Secrets Manager に手で入れます:

```bash
aws secretsmanager put-secret-value \
  --secret-id eat-app/gemini-api-key \
  --secret-string '{"GEMINI_API_KEY":"あなたのGeminiキー"}'
```

## 動作確認(end-to-end)

```bash
# 1. テストユーザー作成
aws cognito-idp admin-create-user --user-pool-id <UserPoolId> \
  --username test@example.com --message-action SUPPRESS
aws cognito-idp admin-set-user-password --user-pool-id <UserPoolId> \
  --username test@example.com --password 'Passw0rd!' --permanent

# 2. ログインして ID トークン(JWT)を取得
aws cognito-idp initiate-auth --auth-flow USER_PASSWORD_AUTH \
  --client-id <UserPoolClientId> \
  --auth-parameters USERNAME=test@example.com,PASSWORD='Passw0rd!'
# → AuthenticationResult.IdToken を JWT として使う
JWT=<IdToken>
API=<ApiBaseUrl>

# 3. 投稿(署名付きURLとdateが返る)
curl -X POST "$API/meals" -H "Authorization: Bearer $JWT" \
  -H 'content-type: application/json' \
  -d '{"user_comment":"朝の目玉焼き","content_type":"image/jpeg"}'

# 4. 返却された upload_url に写真を直接 PUT
curl -X PUT "<upload_url>" -H 'content-type: image/jpeg' --data-binary @photo.jpg

# 5. AIコメント生成(2回目は 429 = free制限を確認)
curl -X POST "$API/meals/<date>/ai-comment" -H "Authorization: Bearer $JWT"

# 6. 履歴取得
curl "$API/meals" -H "Authorization: Bearer $JWT"

# 認可の確認: JWT なしは 401 になること
curl -i "$API/meals"
```

## 後片付け

```bash
npm run destroy   # = cdk destroy --all
```

> 注: 学習用のため DynamoDB/S3/Cognito は `RemovalPolicy.DESTROY`(削除でデータも消える)。
> 本番運用では `RETAIN` に変更し、誤削除を防いでください。

## 主なコマンド

| コマンド | 内容 |
|---------|------|
| `npm run synth` | CloudFormation テンプレート生成(検証) |
| `npm run diff` | 現状との差分表示 |
| `npm run deploy` | デプロイ |
| `npm run destroy` | 削除 |
