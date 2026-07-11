import type { Meal } from '@/types';
import { toDateKey } from '@/lib/date';

/**
 * 投稿履歴から「連続投稿日数」を算出する。
 * 設計理由: 習慣化(＝毎日開く動機)を後押しするストリーク表示に使う。通知は使わず、
 *   アプリ内のバナー/バッジだけで継続を可視化する方針(計画 D)。
 *
 * - current: 今日(まだ未投稿なら昨日)を起点に、途切れるまで遡った連続日数。
 *   「今日まだ投稿していない」だけでは 0 にせず、昨日まで続いていれば継続中とみなす
 *   (その日のうちに投稿すれば current が伸びる)。
 * - best: 全履歴の中で最も長かった連続日数(自己ベスト。マイルストーン判定にも使う)。
 */
export function computeStreak(meals: Meal[]): { current: number; best: number } {
  if (meals.length === 0) return { current: 0, best: 0 };

  const days = new Set(meals.map((m) => m.date));

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = toDateKey(today);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayKey = toDateKey(yesterday);

  // --- current: 起点を決めて遡る ---
  let current = 0;
  const cursor = new Date(today);
  if (!days.has(todayKey)) {
    // 今日未投稿。昨日投稿があれば昨日を起点に、なければ継続なし。
    if (days.has(yesterdayKey)) cursor.setDate(today.getDate() - 1);
    else cursor.setTime(0); // 起点なし → ループに入らない
  }
  while (cursor.getTime() > 0 && days.has(toDateKey(cursor))) {
    current += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  // --- best: 全日付を昇順に見て最長連続を数える ---
  const sorted = [...days].sort();
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const key of sorted) {
    const d = new Date(`${key}T00:00:00`);
    if (prev) {
      const diff = Math.round((d.getTime() - prev.getTime()) / 86_400_000);
      run = diff === 1 ? run + 1 : 1;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prev = d;
  }

  return { current, best };
}

/** マイルストーン(達成でバッジ点灯)。設計理由: 節目を用意し、次の目標を見せる。 */
export const MILESTONES = [3, 7, 14, 30, 100] as const;
