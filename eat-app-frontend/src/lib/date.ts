/** Date を yyyy-mm-dd(ローカル)に整形。ヒートマップやキー生成で使う共通ユーティリティ。 */
export function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
