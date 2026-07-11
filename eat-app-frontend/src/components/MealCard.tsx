import { Sparkles, Quote } from 'lucide-react';
import type { Meal } from '@/types';
import { cn } from '@/lib/utils';
import { APP_NAME, APP_EMOJI, APP_URL } from '@/lib/brand';
import { FoodImage } from './FoodImage';

/** 透かし用に URL からスキーム(https://)を除いたホスト表記にする。 */
const watermarkUrl = APP_URL.replace(/^https?:\/\//, '');

/** yyyy-mm-dd → 「2026年7月7日 (火)」 */
function formatDate(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00`);
  return new Intl.DateTimeFormat('ja-JP', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  }).format(d);
}

/**
 * インスタ映えを狙った投稿カード（アプリの中核）。
 * 設計理由: 写真をヒーローにし、下部グラデーション上に AI コメントを大きく配置。
 *   4:5 の縦長でシェア画像として映える構図にする。ai_comment が未生成のときは
 *   ユーザーの一言を主役にする。
 */
export function MealCard({ meal, className }: { meal: Meal; className?: string }) {
  const hasAi = meal.ai_comment.trim().length > 0;

  return (
    <div
      className={cn(
        'relative aspect-[4/5] w-full overflow-hidden rounded-2xl shadow-xl ring-1 ring-black/5',
        className,
      )}
    >
      <FoodImage src={meal.photo_url} alt={meal.user_comment} className="absolute inset-0 size-full" />

      {/* 上部: ブランド + 日付 */}
      <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/50 to-transparent p-4 text-white">
        <span className="text-sm font-semibold tracking-wide drop-shadow">
          {APP_EMOJI} {APP_NAME}
        </span>
        <span className="text-xs font-medium text-white/90 drop-shadow">{formatDate(meal.date)}</span>
      </div>

      {/* 下部: コメント */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-5 pt-16 text-white">
        {hasAi ? (
          <>
            <div className="mb-2 inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-medium backdrop-blur">
              <Sparkles className="size-3" />
              {meal.ai_persona || 'AIコメント'}
            </div>
            <p className="flex gap-1.5 text-lg font-medium leading-relaxed drop-shadow-md">
              <Quote className="mt-1 size-4 shrink-0 opacity-70" />
              <span>{meal.ai_comment}</span>
            </p>
            <p className="mt-3 text-sm text-white/75 drop-shadow">- {meal.user_comment}</p>
          </>
        ) : (
          <p className="text-xl font-semibold leading-relaxed drop-shadow-md">{meal.user_comment}</p>
        )}
        {/* 透かし: 共有画像からの流入導線(アプリURL)。 */}
        <p className="mt-3 text-right text-[10px] font-medium tracking-wide text-white/60 drop-shadow">
          {watermarkUrl}
        </p>
      </div>
    </div>
  );
}
