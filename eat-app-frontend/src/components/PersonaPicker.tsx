import { PERSONA_OPTIONS } from '@/lib/personas';
import { cn } from '@/lib/utils';

/**
 * AI ペルソナ選択チップ。
 * 設計理由: 「どのキャラに言われるか」を選べると、再生成のたびに違うコメントが出て
 *   スクショ→シェアの動機になる(拡散ループ)。横スクロールのチップ列にして
 *   モバイルでも押しやすくする。
 */
export function PersonaPicker({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">だれに感想をもらう?</p>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {PERSONA_OPTIONS.map((p) => {
          const active = p.id === value;
          return (
            <button
              key={p.id}
              type="button"
              disabled={disabled}
              onClick={() => onChange(p.id)}
              aria-pressed={active}
              className={cn(
                'flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-foreground hover:bg-muted',
              )}
            >
              <span>{p.emoji}</span>
              <span>{p.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
