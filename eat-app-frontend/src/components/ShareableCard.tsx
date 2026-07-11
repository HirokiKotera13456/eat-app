import * as React from 'react';
import type { Meal } from '@/types';
import { MealCard } from '@/components/MealCard';
import { ShareButton } from '@/components/ShareButton';
import { cn } from '@/lib/utils';

/**
 * 共有可能な投稿カード = MealCard + シェアボタン。
 * 設計理由: PNG 化の対象(カード DOM)への ref を内部に閉じ込め、投稿結果画面・
 *   フィード・プロフィールのモーダルで同じ「カード＋シェア」を使い回せるようにする。
 *   ref を張った div がキャプチャ範囲になる(余白なし＝カードそのものが画像になる)。
 */
export function ShareableCard({ meal, className }: { meal: Meal; className?: string }) {
  const cardRef = React.useRef<HTMLDivElement>(null);

  return (
    <div className={cn('space-y-2', className)}>
      <div ref={cardRef}>
        <MealCard meal={meal} />
      </div>
      <ShareButton targetRef={cardRef} meal={meal} className="w-full" />
    </div>
  );
}
