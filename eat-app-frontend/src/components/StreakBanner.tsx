import type { Meal } from '@/types';
import { computeStreak, MILESTONES } from '@/lib/streak';
import { cn } from '@/lib/utils';

/**
 * ストリーク(連続投稿)バナー + マイルストーンバッジ。
 * 設計理由: 「🔥 連続◯日」を大きく見せ、達成済みバッジを点灯させることで
 *   継続の手応えを可視化する(習慣化)。通知は使わずアプリ内表示のみ(計画 D)。
 *   投稿が無いときは出さない(空の状態を煽らない)。
 */
export function StreakBanner({ meals, className }: { meals: Meal[]; className?: string }) {
  const { current, best } = computeStreak(meals);
  if (meals.length === 0) return null;

  // 次に目指すマイルストーン(未達成の最小値)。
  const nextMilestone = MILESTONES.find((m) => current < m);

  return (
    <div
      className={cn(
        'rounded-2xl border border-orange-200 bg-gradient-to-br from-amber-50 to-orange-100 p-4 dark:border-orange-900/40 dark:from-neutral-900 dark:to-neutral-800',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl">🔥</span>
          <span className="text-2xl font-black tabular-nums text-orange-600 dark:text-orange-400">
            連続{current}日
          </span>
        </div>
        {best > 0 && (
          <span className="text-xs font-medium text-muted-foreground">自己ベスト {best}日</span>
        )}
      </div>

      {/* マイルストーンバッジ */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {MILESTONES.map((m) => {
          const achieved = best >= m;
          return (
            <span
              key={m}
              className={cn(
                'rounded-full px-2 py-0.5 text-xs font-semibold',
                achieved
                  ? 'bg-orange-500 text-white'
                  : 'bg-muted text-muted-foreground opacity-60',
              )}
              title={achieved ? `${m}日達成🎉` : `${m}日であと少し`}
            >
              {achieved ? '🏅' : '🔒'} {m}日
            </span>
          );
        })}
      </div>

      {nextMilestone && (
        <p className="mt-2 text-xs text-muted-foreground">
          次は <b>{nextMilestone}日</b> まであと <b>{nextMilestone - current}日</b>！
        </p>
      )}
    </div>
  );
}
