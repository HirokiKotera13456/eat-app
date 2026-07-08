import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as cognito from 'aws-cdk-lib/aws-cognito';

/**
 * AuthStack: ユーザーの「本人確認」を担うスタック。
 *
 * 設計理由:
 * - Cognito User Pool がユーザー名簿とログインを提供する。ログイン成功時に
 *   JWT(署名付きの会員証)を発行し、以降 API はこの JWT で本人確認する。
 * - userPool / userPoolClient を公開し、ApiStack の JWT Authorizer から参照する。
 */
export class AuthStack extends cdk.Stack {
  public readonly userPool: cognito.UserPool;
  public readonly userPoolClient: cognito.UserPoolClient;

  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // === Cognito User Pool ===
    // 設計理由: メールアドレスでサインイン。個人開発なのでセルフサインアップを許可し、
    //   メール検証で本人確認する(SES 不要の Cognito 既定メール送信を利用)。
    this.userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: 'eat-app-user-pool',
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      standardAttributes: {
        email: { required: true, mutable: true },
      },
      // 設計理由: 学習用途なのでパスワード要件は最低限。本番では強度を上げること。
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireDigits: true,
        requireUppercase: false,
        requireSymbols: false,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      // 設計理由: 学習用のためスタック削除で User Pool も消す。本番では RETAIN。
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });

    // === User Pool Client ===
    // 設計理由: React SPA(公開クライアント)から使うため、クライアントシークレットは
    //   発行しない(ブラウザに秘密情報を置けないため)。
    //   SRP + パスワード認証フローを有効化する。
    this.userPoolClient = this.userPool.addClient('WebClient', {
      userPoolClientName: 'eat-app-web-client',
      generateSecret: false,
      authFlows: {
        userSrp: true,
        userPassword: true,
      },
      // JWT(アクセス/ID トークン)の有効期限。
      accessTokenValidity: cdk.Duration.hours(1),
      idTokenValidity: cdk.Duration.hours(1),
      refreshTokenValidity: cdk.Duration.days(30),
    });

    // ApiStack / フロントの設定で使うため出力しておく。
    new cdk.CfnOutput(this, 'UserPoolId', { value: this.userPool.userPoolId });
    new cdk.CfnOutput(this, 'UserPoolClientId', { value: this.userPoolClient.userPoolClientId });
  }
}
