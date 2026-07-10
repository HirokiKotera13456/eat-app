#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { DataStack } from '../lib/data-stack';
import { AuthStack } from '../lib/auth-stack';
import { ApiStack } from '../lib/api-stack';
import { HostingStack } from '../lib/hosting-stack';

/**
 * CDK アプリのエントリーポイント。
 *
 * 設計理由:
 * - スタックを Data → Auth → Api の順で生成し、Api に Data/Auth の成果物を渡す。
 *   参照を渡すことで CDK が依存関係(作成順序)を自動的に解決する。
 * - env は環境変数(CLI の認証情報)から解決。account/region を固定したい場合は
 *   ここで明示する。
 */
const app = new cdk.App();

const env: cdk.Environment = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION,
};

// 1. データ層(倉庫): 一番依存される土台なので最初に作る。
const dataStack = new DataStack(app, 'EatAppDataStack', { env });

// 2. 認証層: Cognito User Pool / Client。
const authStack = new AuthStack(app, 'EatAppAuthStack', { env });

// 3. API 層: Data/Auth の成果物を受け取り、Lambda に権限を付与し JWT で保護する。
new ApiStack(app, 'EatAppApiStack', {
  env,
  table: dataStack.table,
  photoBucket: dataStack.photoBucket,
  userPool: authStack.userPool,
  userPoolClient: authStack.userPoolClient,
});

// 4. ホスティング層: フロント(dist)を S3 + CloudFront で HTTPS 配信。他スタックと独立。
new HostingStack(app, 'EatAppHostingStack', { env });

app.synth();
