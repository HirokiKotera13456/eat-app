import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as path from 'path';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';

/**
 * HostingStack: フロント(Vite/React SPA)を S3 + CloudFront で HTTPS 配信する。
 *
 * 設計理由:
 * - S3 は非公開のまま、CloudFront の OAC(Origin Access Control)経由でのみ読ませる
 *   (バケットを一般公開しない=安全)。
 * - SPA なので 403/404 を index.html(200)にフォールバックし、/history 等の
 *   直アクセスでもクライアントルーティングが効くようにする。
 * - BucketDeployment で dist を自動アップロードし、デプロイ毎に CDN キャッシュを無効化。
 */
export class HostingStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // 静的ファイル用の非公開バケット。
    const siteBucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      // 学習用: スタック削除で中身ごと消す。本番は RETAIN 推奨。
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    // CloudFront ディストリビューション(HTTPS 強制 + SPA フォールバック)。
    const distribution = new cloudfront.Distribution(this, 'SiteDistribution', {
      defaultRootObject: 'index.html',
      defaultBehavior: {
        // OAC でこのバケットを CloudFront 専用オリジンにする(バケットポリシーは自動設定)。
        origin: origins.S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
      },
      // SPA: 実体の無いパス(403/404)は index.html を 200 で返す。
      errorResponses: [
        { httpStatus: 403, responseHttpStatus: 200, responsePagePath: '/index.html' },
        { httpStatus: 404, responseHttpStatus: 200, responsePagePath: '/index.html' },
      ],
      comment: 'eat-app frontend',
      // 日本を含むアジアのエッジを使う安価クラス。
      priceClass: cloudfront.PriceClass.PRICE_CLASS_200,
    });

    // dist を S3 へアップロード + デプロイ毎に CloudFront キャッシュを無効化。
    new s3deploy.BucketDeployment(this, 'DeploySite', {
      sources: [s3deploy.Source.asset(path.join(__dirname, '..', '..', 'eat-app-frontend', 'dist'))],
      destinationBucket: siteBucket,
      distribution,
      distributionPaths: ['/*'],
    });

    new cdk.CfnOutput(this, 'SiteUrl', {
      value: `https://${distribution.distributionDomainName}`,
    });
    new cdk.CfnOutput(this, 'SiteBucketName', { value: siteBucket.bucketName });
  }
}
