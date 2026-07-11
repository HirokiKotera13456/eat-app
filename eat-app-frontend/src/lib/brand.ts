/**
 * アプリのブランド定義(名前・絵文字・URL)を1ファイルに集約。
 * 設計理由: ピボットで題材を「食事」→「ペット」に変えた。ロゴ文言が各画面に
 *   散らばると変更漏れが出るため、表示名・絵文字・公開URLはここだけで管理する。
 *   最終的なアプリ名を変えるときも、原則このファイルの定数を書き換えるだけで済む。
 */

/** アプリ表示名(作業名。確定時はここを変えるだけ)。 */
export const APP_NAME = '今日のうちの子';

/** ロゴ・アバターのフォールバックに使う絵文字(犬モチーフ)。 */
export const APP_EMOJI = '🐶';

/**
 * 公開URL。共有カードの透かし & Web Share の url に使う流入導線。
 * 設計理由: CloudFront の公開URL。環境変数 VITE_APP_URL で上書き可能。
 */
export const APP_URL = import.meta.env.VITE_APP_URL ?? 'https://d5u25wligif4p.cloudfront.net';
