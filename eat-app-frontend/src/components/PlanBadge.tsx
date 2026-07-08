import { Sparkles } from 'lucide-react';
import { FREE_LIMIT } from '@/lib/api';
import { Badge } from '@/components/ui/badge';

/**
 * 本日の AI コメント残り回数バッジ。
 * 設計理由: free プランの1日1回制限をユーザーに可視化する（上限時は色を変える）。
 *   used = 本日消費済みの回数。
 */
export function PlanBadge({ used }: { used: number }) {
  const remaining = Math.max(0, FREE_LIMIT - used);
  const exhausted = remaining === 0;

  return (
    <Badge variant={exhausted ? 'muted' : 'secondary'} className="gap-1.5 py-1">
      <Sparkles className="size-3.5" />
      本日のAIコメント: 残り {remaining}/{FREE_LIMIT}
      <span className="opacity-70">（無料）</span>
    </Badge>
  );
}
