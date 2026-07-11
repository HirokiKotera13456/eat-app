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
 * - キャッシュ戦略(重要): ハッシュ付きの assets は immutable で長期キャッシュ、
 *   index.html は no-cache にする。これをしないと、再訪ブラウザが古い index.html を
 *   握ったまま古いバンドル名を要求 → その JS は消えていて 404 → SPA フォールバックで
 *   index.html(HTML)が JS として返り、アプリが起動できず“固まる/ループする”事故になる。
 *   さらに旧 assets を prune せず残し、移行期のユーザーが 404 を踏まないようにする。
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

    const distPath = path.join(__dirname, '..', '..', 'eat-app-frontend', 'dist');

    // 1) ハッシュ付きアセット(assets/*): 内容が変わればファイル名も変わるので
    //    immutable で1年キャッシュしてよい。prune:false で旧バンドルも残す
    //    (移行期に古い index.html を握ったユーザーが 404 を踏まないため)。
    new s3deploy.BucketDeployment(this, 'DeployAssets', {
      sources: [s3deploy.Source.asset(distPath, { exclude: ['index.html'] })],
      destinationBucket: siteBucket,
      cacheControl: [
        s3deploy.CacheControl.setPublic(),
        s3deploy.CacheControl.maxAge(cdk.Duration.days(365)),
        s3deploy.CacheControl.immutable(),
      ],
      prune: false,
    });

    // 2) index.html: no-cache で毎回再検証。再訪時に必ず最新のバンドル名を読ませる。
    //    こちらでデプロイ毎に CloudFront キャッシュ(/*)を無効化する。
    new s3deploy.BucketDeployment(this, 'DeployHtml', {
      sources: [s3deploy.Source.asset(distPath, { exclude: ['assets/**'] })],
      destinationBucket: siteBucket,
      distribution,
      distributionPaths: ['/*'],
      cacheControl: [s3deploy.CacheControl.setPublic(), s3deploy.CacheControl.noCache()],
      prune: false,
    });

    new cdk.CfnOutput(this, 'SiteUrl', {
      value: `https://${distribution.distributionDomainName}`,
    });
    new cdk.CfnOutput(this, 'SiteBucketName', { value: siteBucket.bucketName });
  }
}
