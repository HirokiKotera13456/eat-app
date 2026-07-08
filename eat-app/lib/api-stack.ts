import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as path from 'path';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as lambdaNode from 'aws-cdk-lib/aws-lambda-nodejs';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import { HttpApi, HttpMethod, CorsHttpMethod } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpUserPoolAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';

/**
 * ApiStack が必要とする、他スタックの成果物。
 * 設計理由: Data/Auth スタックの構造体をコンストラクタ引数で受け取ることで、
 *   CDK が「ApiStack は Data/Auth に依存する」と理解し、作成順序を自動で守る。
 */
export interface ApiStackProps extends cdk.StackProps {
  readonly table: dynamodb.Table;
  readonly photoBucket: s3.Bucket;
  readonly userPool: cognito.UserPool;
  readonly userPoolClient: cognito.UserPoolClient;
}

/**
 * ApiStack: 「窓口(API Gateway)」と「頭脳(Lambda)」を担うスタック。
 *
 * 設計理由:
 * - 全エンドポイントを Cognito の JWT Authorizer で保護する。
 * - 各 Lambda には必要な権限だけを付与(最小権限の原則)。
 * - Gemini API キーは Secrets Manager で管理し、環境変数へは ARN のみ渡す。
 */
export class ApiStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const { table, photoBucket, userPool, userPoolClient } = props;

    // === Secrets Manager: Gemini API キーの金庫 ===
    // 設計理由: キー値はコード/環境変数に直書きせず、空の Secret だけを作る。
    //   デプロイ後に AWS CLI で実際のキーを投入する(キーが CloudFormation/Git に残らない)。
    const geminiSecret = new secretsmanager.Secret(this, 'GeminiApiKeySecret', {
      secretName: 'eat-app/gemini-api-key',
      description: 'Gemini API key for generateAiComment Lambda. Set value after deploy.',
      removalPolicy: cdk.RemovalPolicy.DESTROY, // 学習用。本番では RETAIN。
    });

    // === Lambda 生成ヘルパ ===
    // 設計理由: 3 関数で共通の設定(ランタイム/バンドル/ログ)を 1 箇所にまとめる。
    //   NodejsFunction は esbuild で TypeScript を自動バンドルする。
    //   @aws-sdk/* は Lambda ランタイムに同梱されるためバンドルから除外し、
    //   バンドルサイズと起動時間を抑える。
    //   ログは保存量=コストなので、明示的な LogGroup を作り 1 週間で失効させる。
    const makeFunction = (
      id: string,
      dir: string,
      functionName: string,
      environment: Record<string, string>,
      timeoutSeconds: number,
    ): lambdaNode.NodejsFunction =>
      new lambdaNode.NodejsFunction(this, id, {
        functionName,
        entry: path.join(__dirname, '..', 'lambda', dir, 'index.ts'),
        handler: 'handler',
        runtime: lambda.Runtime.NODEJS_20_X,
        memorySize: 256, // 無料枠を意識して控えめに。
        timeout: cdk.Duration.seconds(timeoutSeconds),
        environment,
        logGroup: new logs.LogGroup(this, `${id}LogGroup`, {
          logGroupName: `/aws/lambda/${functionName}`,
          retention: logs.RetentionDays.ONE_WEEK,
          removalPolicy: cdk.RemovalPolicy.DESTROY,
        }),
        bundling: {
          externalModules: ['@aws-sdk/*'],
          minify: true,
          sourceMap: true,
          target: 'node20',
        },
      });

    // --- postMeal ---
    const postMealFn = makeFunction('PostMealFunction', 'post-meal', 'eat-app-post-meal', {
      TABLE_NAME: table.tableName,
      BUCKET_NAME: photoBucket.bucketName,
    }, 10);

    // --- generateAiComment ---
    // 設計理由: Gemini API 呼び出しがあるため、他より長めのタイムアウト(30 秒)にする。
    const generateAiCommentFn = makeFunction(
      'GenerateAiCommentFunction',
      'generate-ai-comment',
      'eat-app-generate-ai-comment',
      {
        TABLE_NAME: table.tableName,
        BUCKET_NAME: photoBucket.bucketName,
        GEMINI_SECRET_ARN: geminiSecret.secretArn,
      },
      30,
    );

    // --- getMeals ---
    const getMealsFn = makeFunction('GetMealsFunction', 'get-meals', 'eat-app-get-meals', {
      TABLE_NAME: table.tableName,
      BUCKET_NAME: photoBucket.bucketName,
    }, 10);

    // === 最小権限の付与(grant ヘルパで必要なアクションのみ) ===
    // postMeal: 署名付き PUT 用の S3 書き込み + DynamoDB 書き込み
    photoBucket.grantPut(postMealFn);
    table.grantWriteData(postMealFn);

    // generateAiComment: S3 読み取り + DynamoDB 読み書き + Secret 読み取り
    photoBucket.grantRead(generateAiCommentFn);
    table.grantReadWriteData(generateAiCommentFn);
    geminiSecret.grantRead(generateAiCommentFn);

    // getMeals: DynamoDB 読み取り + S3 読み取り(表示用の署名付き GET URL 発行のため)
    table.grantReadData(getMealsFn);
    photoBucket.grantRead(getMealsFn);

    // === API Gateway (HTTP API) ===
    // 設計理由: REST API より安価な HTTP API を採用。フロント(別オリジン)から
    //   叩けるよう CORS を有効化する。
    const httpApi = new HttpApi(this, 'HttpApi', {
      apiName: 'eat-app-api',
      corsPreflight: {
        allowOrigins: ['*'], // 本番ではフロントの実ドメインに絞る。
        allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST, CorsHttpMethod.OPTIONS],
        allowHeaders: ['authorization', 'content-type'],
      },
    });

    // === JWT Authorizer(Cognito 連携) ===
    // 設計理由: すべてのルートをこの Authorizer で保護する。API Gateway が
    //   Lambda 起動前に JWT を検証するため、各 Lambda は本人確認済みの相手だけを扱える。
    const authorizer = new HttpUserPoolAuthorizer('CognitoAuthorizer', userPool, {
      userPoolClients: [userPoolClient],
    });

    // === ルート定義 ===
    httpApi.addRoutes({
      path: '/meals',
      methods: [HttpMethod.POST],
      integration: new HttpLambdaIntegration('PostMealIntegration', postMealFn),
      authorizer,
    });

    httpApi.addRoutes({
      path: '/meals',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('GetMealsIntegration', getMealsFn),
      authorizer,
    });

    httpApi.addRoutes({
      // 設計理由: 日付ごとの投稿に対して AI コメントを生成するため date をパスに含める。
      path: '/meals/{date}/ai-comment',
      methods: [HttpMethod.POST],
      integration: new HttpLambdaIntegration('GenerateAiCommentIntegration', generateAiCommentFn),
      authorizer,
    });

    // フロントの設定で使う API のベース URL を出力。
    new cdk.CfnOutput(this, 'ApiBaseUrl', { value: httpApi.apiEndpoint });
    new cdk.CfnOutput(this, 'GeminiSecretName', { value: geminiSecret.secretName });
  }
}
