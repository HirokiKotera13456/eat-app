import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';

/**
 * DataStack: データの「倉庫」を担うスタック。
 *
 * 設計理由:
 * - データ層(DynamoDB / S3)は一番壊したくない・他スタックから依存される「土台」。
 *   そのため Auth/Api とは別スタックに分離し、最初に作る。
 * - table / photoBucket を public readonly で公開し、ApiStack 側の Lambda に
 *   最小権限を付与できるようにする(cross-stack 参照)。
 */
export class DataStack extends cdk.Stack {
  public readonly table: dynamodb.Table;
  public readonly photoBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // === DynamoDB: MealDiaryTable ===
    // 設計理由: PK/SK だけのシングルテーブル設計。
    //   投稿(SK=MEAL#日付)と利用状況(SK=PLAN)を 1 テーブルに同居させ、
    //   PK=USER#{userId} で「その人のデータ」をまとめて引ける。GSI は不要。
    this.table = new dynamodb.Table(this, 'MealDiaryTable', {
      tableName: 'MealDiaryTable',
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      // 設計理由: オンデマンド課金。アクセスの少ない個人開発では
      //   アイドル時の固定料金が発生せず、使った分だけでほぼ無料。
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      // 設計理由: 学習用のため、スタック削除でテーブルも消えるようにする。
      //   本番運用では RETAIN にしてデータの誤削除を防ぐこと。
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      // 万一の操作ミスに備えたポイントインタイムリカバリ。
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
    });

    // === S3: 投稿写真の保存先バケット ===
    // 設計理由: 写真は Lambda を経由せず、署名付き URL でフロントから
    //   直接 S3 へアップロードする(Lambda の実行時間/転送量を節約=無料枠内)。
    //   したがってバケットは一般公開せず、アクセスは署名付き URL 経由のみに限定する。
    this.photoBucket = new s3.Bucket(this, 'PhotoBucket', {
      // 全公開を明示的にブロック(誤って公開状態にしない)。
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      // 保存データを自動暗号化(追加料金なしの S3 管理キー)。
      encryption: s3.BucketEncryption.S3_MANAGED,
      // 設計理由: フロント(別オリジン)から署名付き URL で PUT/GET するため CORS を許可。
      //   本番では allowedOrigins をフロントの実ドメインに絞ること。
      cors: [
        {
          allowedMethods: [s3.HttpMethods.PUT, s3.HttpMethods.GET],
          allowedOrigins: ['*'],
          allowedHeaders: ['*'],
          maxAge: 3000,
        },
      ],
      // 設計理由: 学習用のため、スタック削除でバケットと中身も消す。
      //   本番では RETAIN + autoDeleteObjects=false にすること。
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // 参照しやすいよう出力しておく(デプロイ後に値を確認できる)。
    new cdk.CfnOutput(this, 'TableName', { value: this.table.tableName });
    new cdk.CfnOutput(this, 'PhotoBucketName', { value: this.photoBucket.bucketName });
  }
}
