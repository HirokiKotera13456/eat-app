/**
 * バックエンド接続設定。
 * 設計理由: Cognito の UserPool/Client ID や API URL は SPA では公開される値なので、
 *   ここに直書きしてよい(秘密情報ではない)。環境変数 VITE_* で上書きも可能。
 *   値は CDK デプロイ出力(cdk-outputs.json)に対応。
 */
export const config = {
  region: import.meta.env.VITE_AWS_REGION ?? 'ap-northeast-1',
  userPoolId: import.meta.env.VITE_USER_POOL_ID ?? 'ap-northeast-1_AvhvRAJ6r',
  userPoolClientId: import.meta.env.VITE_USER_POOL_CLIENT_ID ?? '39g0qd1min5jcnl5om9cq1grg0',
  apiBaseUrl:
    import.meta.env.VITE_API_BASE_URL ?? 'https://18k1ml0hek.execute-api.ap-northeast-1.amazonaws.com',
};
