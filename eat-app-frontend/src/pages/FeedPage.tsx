import * as React from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Users } from 'lucide-react';
import type { FeedItem } from '@/types';
import { getFeed } from '@/lib/api';
import { ShareableCard } from '@/components/ShareableCard';
import { buttonVariants } from '@/components/ui/button';
import { APP_EMOJI } from '@/lib/brand';

/** yyyy-mm-dd → 「7/10」 */
const shortDate = (d: string) => d.slice(5).replace('-', '/');

/**
 * フィード(ホーム)。フォロー中ユーザーの投稿を新しい順に表示。
 * 空ならユーザー検索へ誘導。
 */
export function FeedPage() {
  const [items, setItems] = React.useState<FeedItem[] | null>(null);

  React.useEffect(() => {
    getFeed()
      .then(setItems)
      .catch(() => setItems([]));
  }, []);

  if (!items) {
    return (
      <div className="grid place-items-center py-24 text-muted-foreground">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <Users className="size-10 text-muted-foreground" />
        <p className="text-muted-foreground">フォロー中のユーザーの投稿がここに表示されます</p>
        <Link to="/search" className={buttonVariants({})}>
          ユーザーをさがす
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {items.map((it, i) => (
        <div key={`${it.author.user_id}-${it.date}-${i}`} className="space-y-2">
          <Link to={`/users/${it.author.user_id}`} className="flex items-center gap-2">
            <div className="grid size-8 place-items-center rounded-full bg-gradient-to-tr from-amber-200 to-orange-300 text-base">
              {APP_EMOJI}
            </div>
            <span className="font-semibold">{it.author.display_name || '(名前未設定)'}</span>
            <span className="text-xs text-muted-foreground">{shortDate(it.date)}</span>
          </Link>
          <ShareableCard meal={it} />
        </div>
      ))}
    </div>
  );
}
