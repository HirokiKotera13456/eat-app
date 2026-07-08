import * as React from 'react';
import type { Meal } from '@/types';
import { toDateKey } from '@/lib/date';
import { cn } from '@/lib/utils';

interface Cell {
  key: string;
  date: Date;
  inRange: boolean;
  hasMeal: boolean;
}

/**
 * GitHub の草風ヒートマップ。
 * 設計理由: 「継続」を一目で見せるのに最適な表現。1日1皿なので投稿の有無で
 *   セルを塗り分ける（＝2値）。列=週、行=曜日(日〜土)。横スクロール対応。
 */
export function Heatmap({
  meals,
  onSelect,
  weeks = 27,
}: {
  meals: Meal[];
  onSelect?: (date: string) => void;
  weeks?: number;
}) {
  const { columns, monthLabels } = React.useMemo(() => {
    const mealDates = new Set(meals.map((m) => m.date));

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 直近 weeks 週分の起点を、その週の日曜まで巻き戻す。
    const start = new Date(today);
    start.setDate(today.getDate() - (weeks - 1) * 7 - today.getDay());

    const cols: Cell[][] = [];
    const labels: { col: number; text: string }[] = [];
    let lastMonth = -1;

    for (let c = 0; c < weeks; c++) {
      const col: Cell[] = [];
      for (let r = 0; r < 7; r++) {
        const d = new Date(start);
        d.setDate(start.getDate() + c * 7 + r);
        const key = toDateKey(d);
        const inRange = d <= today;
        col.push({ key, date: d, inRange, hasMeal: inRange && mealDates.has(key) });

        // 各列の先頭(日曜)で月が変わったらラベルを付ける。
        if (r === 0 && d.getMonth() !== lastMonth && inRange) {
          lastMonth = d.getMonth();
          labels.push({ col: c, text: `${d.getMonth() + 1}月` });
        }
      }
      cols.push(col);
    }
    return { columns: cols, monthLabels: labels };
  }, [meals, weeks]);

  return (
    <div className="overflow-x-auto pb-2">
      <div className="inline-flex flex-col gap-1">
        {/* 月ラベル */}
        <div className="relative ml-7 h-4" style={{ width: columns.length * 16 }}>
          {monthLabels.map((l) => (
            <span
              key={`${l.col}-${l.text}`}
              className="absolute text-[10px] text-muted-foreground"
              style={{ left: l.col * 16 }}
            >
              {l.text}
            </span>
          ))}
        </div>

        <div className="flex gap-1">
          {/* 曜日ラベル(月・水・金のみ) */}
          <div className="mr-1 grid grid-rows-7 gap-1 text-[10px] text-muted-foreground">
            {['', '月', '', '水', '', '金', ''].map((w, i) => (
              <span key={i} className="flex h-3 items-center">
                {w}
              </span>
            ))}
          </div>

          {/* 週ごとの列 */}
          {columns.map((col, ci) => (
            <div key={ci} className="grid grid-rows-7 gap-1">
              {col.map((cell) =>
                cell.inRange ? (
                  <button
                    key={cell.key}
                    title={`${cell.key}${cell.hasMeal ? ' ・投稿あり' : ''}`}
                    onClick={() => cell.hasMeal && onSelect?.(cell.key)}
                    className={cn(
                      'size-3 rounded-[3px] transition-colors',
                      cell.hasMeal
                        ? 'bg-primary hover:ring-2 hover:ring-primary/40 cursor-pointer'
                        : 'bg-muted',
                    )}
                  />
                ) : (
                  <div key={cell.key} className="size-3" />
                ),
              )}
            </div>
          ))}
        </div>

        {/* 凡例 */}
        <div className="ml-7 mt-1 flex items-center gap-1.5 text-[10px] text-muted-foreground">
          <span>少ない</span>
          <span className="size-3 rounded-[3px] bg-muted" />
          <span className="size-3 rounded-[3px] bg-primary/60" />
          <span className="size-3 rounded-[3px] bg-primary" />
          <span>多い</span>
        </div>
      </div>
    </div>
  );
}
