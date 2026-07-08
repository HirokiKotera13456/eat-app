import {
  CognitoUserPool,
  CognitoUser,
  AuthenticationDetails,
  CognitoUserAttribute,
  type CognitoUserSession,
} from 'amazon-cognito-identity-js';
import { config } from '@/config';

/**
 * Cognito 認証のラッパ(コールバックAPIを Promise 化)。
 * 設計理由: amazon-cognito-identity-js はコールバック主体で使いにくいため、
 *   画面から async/await で呼べるよう薄くラップする。SPA なのでクライアント
 *   シークレットなし(UserPoolClient は generateSecret:false)。
 */
const userPool = new CognitoUserPool({
  UserPoolId: config.userPoolId,
  ClientId: config.userPoolClientId,
});

const asUser = (email: string) => new CognitoUser({ Username: email, Pool: userPool });

/** 新規登録。確認コードがメールで届く。 */
export function signUp(email: string, password: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const attributes = [new CognitoUserAttribute({ Name: 'email', Value: email })];
    userPool.signUp(email, password, attributes, [], (err) => (err ? reject(err) : resolve()));
  });
}

/** サインアップの確認(メールのコードで有効化)。 */
export function confirmSignUp(email: string, code: string): Promise<void> {
  return new Promise((resolve, reject) => {
    asUser(email).confirmRegistration(code, true, (err) => (err ? reject(err) : resolve()));
  });
}

/** 確認コードの再送。 */
export function resendConfirmationCode(email: string): Promise<void> {
  return new Promise((resolve, reject) => {
    asUser(email).resendConfirmationCode((err) => (err ? reject(err) : resolve()));
  });
}

/** ログイン(SRP)。 */
export function signIn(email: string, password: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const details = new AuthenticationDetails({ Username: email, Password: password });
    asUser(email).authenticateUser(details, {
      onSuccess: () => resolve(),
      onFailure: (err) => reject(err),
    });
  });
}

/** ログアウト(ローカルのトークンを破棄)。 */
export function signOut(): void {
  userPool.getCurrentUser()?.signOut();
}

/** 現在ログイン中のユーザーのメール(なければ null)。 */
export function getCurrentUserEmail(): string | null {
  return userPool.getCurrentUser()?.getUsername() ?? null;
}

/** 有効な IdToken(JWT)を取得。未ログイン/失効なら null。API 呼び出しに使う。 */
export function getIdToken(): Promise<string | null> {
  return new Promise((resolve) => {
    const user = userPool.getCurrentUser();
    if (!user) return resolve(null);
    user.getSession((err: Error | null, session: CognitoUserSession | null) => {
      if (err || !session || !session.isValid()) return resolve(null);
      resolve(session.getIdToken().getJwtToken());
    });
  });
}

/** パスワードを忘れた: リセットコードをメール送信。 */
export function forgotPassword(email: string): Promise<void> {
  return new Promise((resolve, reject) => {
    asUser(email).forgotPassword({
      onSuccess: () => resolve(),
      onFailure: (err) => reject(err),
    });
  });
}

/** リセットコード + 新パスワードで確定。 */
export function confirmForgotPassword(email: string, code: string, newPassword: string): Promise<void> {
  return new Promise((resolve, reject) => {
    asUser(email).confirmPassword(code, newPassword, {
      onSuccess: () => resolve(),
      onFailure: (err) => reject(err),
    });
  });
}

/** ログイン中にパスワード変更(現パスワード + 新パスワード)。 */
export function changePassword(oldPassword: string, newPassword: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const user = userPool.getCurrentUser();
    if (!user) return reject(new Error('未ログインです'));
    // changePassword には有効なセッションが必要なので先に取得する。
    user.getSession((err: Error | null, session: CognitoUserSession | null) => {
      if (err || !session) return reject(err ?? new Error('セッションが無効です'));
      user.changePassword(oldPassword, newPassword, (e) => (e ? reject(e) : resolve()));
    });
  });
}
