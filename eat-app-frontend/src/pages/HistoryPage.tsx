import * as React from 'react';
import { Loader2, Flame, UtensilsCrossed } from 'lucide-react';
import type { Meal } from '@/types';
import { getMeals } from '@/lib/api';
import { toDateKey } from '@/lib/date';
import { Heatmap } from '@/components/Heatmap';
import { MealCard } from '@/components/MealCard';
import { Modal } from '@/components/ui/modal';
import { Card, CardContent } from '@/components/ui/card';

/** 今日から連続で投稿している日数を数える。 */
function currentStreak(dates: Set<string>): number {
  let streak = 0;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  // 今日未投稿なら昨日から数え始める。
  if (!dates.has(toDateKey(d))) d.setDate(d.getDate() - 1);
  while (dates.has(toDateKey(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

/**
 * 履歴画面。ヒートマップで投稿日を可視化し、セルをタップするとその日のカードを表示。
 */
export function HistoryPage() {
  const [meals, setMeals] = React.useState<Meal[] | null>(null);
  const [selected, setSelected] = React.useState<string | null>(null);

  React.useEffect(() => {
    getMeals().then((r) => setMeals(r.meals));
  }, []);

  const stats = React.useMemo(() => {
    if (!meals) return null;
    const dates = new Set(meals.map((m) => m.date));
    const thisMonth = toDateKey(new Date()).slice(0, 7);
    return {
      total: meals.length,
      streak: currentStreak(dates),
      month: meals.filter((m) => m.date.startsWith(thisMonth)).length,
    };
  }, [meals]);

  const selectedMeal = meals?.find((m) => m.date === selected) ?? null;

  if (!meals || !stats) {
    return (
      <div className="grid place-items-center py-20 text-muted-foreground">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold tracking-tight">これまでの記録</h1>

      {/* 統計 */}
      <div className="grid grid-cols-3 gap-3">
        <StatTile icon={<Flame className="size-4" />} label="連続日数" value={`${stats.streak}日`} />
        <StatTile icon={<UtensilsCrossed className="size-4" />} label="今月" value={`${stats.month}皿`} />
        <StatTile icon={<UtensilsCrossed className="size-4" />} label="合計" value={`${stats.total}皿`} />
      </div>

      {/* ヒートマップ */}
      <Card>
        <CardContent className="p-4">
          <Heatmap meals={meals} onSelect={setSelected} />
        </CardContent>
      </Card>

      <p className="text-center text-xs text-muted-foreground">
        色のついた日をタップすると、その日の一皿を表示します
      </p>

      {/* 選択した日のカード */}
      <Modal open={!!selectedMeal} onClose={() => setSelected(null)}>
        {selectedMeal && <MealCard meal={selectedMeal} />}
      </Modal>
    </div>
  );
}

function StatTile({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-1 p-4">
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          {icon}
          {label}
        </span>
        <span className="text-lg font-bold">{value}</span>
      </CardContent>
    </Card>
  );
}
