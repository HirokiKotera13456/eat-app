import * as React from 'react';
import type { ReactNode } from 'react';
import type { Meal, Profile } from '@/types';
import { Heatmap } from '@/components/Heatmap';
import { ShareableCard } from '@/components/ShareableCard';
import { FoodImage } from '@/components/FoodImage';
import { Modal } from '@/components/ui/modal';
import { StreakBanner } from '@/components/StreakBanner';
import { APP_EMOJI } from '@/lib/brand';

/**
 * プロフィール表示(自分/他人で共通)。ヘッダ(表示名・カウント・アクション)+
 * ヒートマップ + 写真グリッド + カードのモーダル。既存コンポーネントを再利用。
 */
export function ProfileView({
  profile,
  meals,
  action,
}: {
  profile: Profile;
  meals: Meal[];
  action?: ReactNode;
}) {
  const [selected, setSelected] = React.useState<string | null>(null);
  const selectedMeal = meals.find((m) => m.date === selected) ?? null;

  return (
    <div className="space-y-5">
      {/* ヘッダ */}
      <div className="flex items-center gap-4">
        <div className="grid size-20 shrink-0 place-items-center rounded-full bg-gradient-to-tr from-amber-100 via-amber-200 to-orange-200 text-3xl shadow">
          {APP_EMOJI}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold">{profile.display_name || '(名前未設定)'}</h1>
          <div className="mt-1 flex gap-4 text-sm">
            <span>
              <b>{meals.length}</b> <span className="text-muted-foreground">投稿</span>
            </span>
            <span>
              <b>{profile.followers_count}</b> <span className="text-muted-foreground">フォロワー</span>
            </span>
            <span>
              <b>{profile.following_count}</b> <span className="text-muted-foreground">フォロー中</span>
            </span>
          </div>
          {action && <div className="mt-2">{action}</div>}
        </div>
      </div>

      {/* ストリーク(連続投稿)*/}
      <StreakBanner meals={meals} />

      {/* ヒートマップ */}
      <div className="rounded-xl border border-border bg-card p-4">
        <Heatmap meals={meals} onSelect={setSelected} />
      </div>

      {/* 写真グリッド */}
      {meals.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">まだ投稿がありません</p>
      ) : (
        <div className="grid grid-cols-3 gap-0.5">
          {meals.map((m) => (
            <button
              key={m.date}
              onClick={() => setSelected(m.date)}
              className="relative aspect-square overflow-hidden"
            >
              <FoodImage src={m.photo_url} alt={m.user_comment} className="size-full transition hover:opacity-90" />
            </button>
          ))}
        </div>
      )}

      <Modal open={!!selectedMeal} onClose={() => setSelected(null)}>
        {selectedMeal && <ShareableCard meal={selectedMeal} />}
      </Modal>
    </div>
  );
}
