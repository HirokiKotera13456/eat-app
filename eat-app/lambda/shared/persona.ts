/**
 * AI コメントの設定(ペルソナ・モデル・制限)。
 *
 * 設計理由: 当面は固定 1 種のペルソナ。将来「ランダム選択」や「ユーザー選択」に
 *   拡張しやすいよう、ペルソナ情報とプロンプトをこの 1 ファイルに切り出しておく。
 */

export interface Persona {
  /** DynamoDB に保存する識別子。 */
  id: string;
  /** 表示用の名前。ai_persona として保存する。 */
  name: string;
  /** Gemini に渡すキャラクター指示。 */
  instruction: string;
}

/** 固定ペルソナ(当面はこれ 1 種)。 */
export const DEFAULT_PERSONA: Persona = {
  id: 'gentle-gourmet',
  name: 'やさしい美食家',
  instruction:
    'あなたは食を心から愛する、やさしい美食家です。' +
    '投稿された料理の写真と一言コメントを見て、相手が明日もごはんを楽しみに' +
    'できるような、あたたかく前向きな感想を日本語で返してください。' +
    '説教くさくならず、絵文字を1〜2個ほど交えて、2〜3文で簡潔にまとめてください。',
};

/**
 * 使用する Gemini モデル。環境変数 GEMINI_MODEL で上書き可能。
 * 設計理由: 無料枠が大きく安価な Flash-Lite 系を既定にする。
 *   固定バージョンの `gemini-2.0-flash-lite` はプロジェクトによって無料枠が 0 のことがあり
 *   429(quota exceeded, limit:0)になったため、常に最新版を指す
 *   `gemini-flash-lite-latest` エイリアスを既定にしている。
 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL ?? 'gemini-flash-lite-latest';

/**
 * free プランの 1 日あたり AI コメント生成回数。
 * 設計理由: 定数として切り出し、将来 premium などプラン別に変えやすくする。
 *   1日に何度か「別のコメントを再生成」できるよう 3 回にしている。
 */
export const DAILY_FREE_LIMIT = 3;
