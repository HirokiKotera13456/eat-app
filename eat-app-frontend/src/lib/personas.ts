/**
 * 選択可能な AI ペルソナ一覧(表示用)。
 * 設計理由: 実際の instruction はバックエンド(lambda/shared/persona.ts)が持つ。
 *   フロントは「選ばせる」ための id / 表示名 / 絵文字 だけを持てばよい。
 *   id はバックエンドの PERSONAS と一致させること(これで instruction が引かれる)。
 *   先頭が既定(persona 未指定時にバックエンドが使うもの)。
 */
export interface PersonaOption {
  id: string;
  name: string;
  emoji: string;
}

export const PERSONA_OPTIONS: PersonaOption[] = [
  { id: 'gentle-owner', name: 'やさしい飼い主', emoji: '🌱' },
  { id: 'tsundere-cat', name: 'ツンデレ猫', emoji: '🐱' },
  { id: 'cheerful-groomer', name: '元気なトリマー', emoji: '✂️' },
  { id: 'poet', name: '詩人', emoji: '🖋️' },
  { id: 'kansai-mom', name: '関西のおかん', emoji: '🍢' },
];

export const DEFAULT_PERSONA_OPTION = PERSONA_OPTIONS[0];
