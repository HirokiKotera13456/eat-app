import * as React from 'react';
import { toast } from 'sonner';
import { Loader2, Search } from 'lucide-react';
import type { UserSummary } from '@/types';
import { searchUsers } from '@/lib/api';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { UserListItem } from '@/components/UserListItem';

/**
 * ユーザー検索(表示名の前方一致)。結果からプロフィールへ遷移してフォローする。
 */
export function SearchUsersPage() {
  const [q, setQ] = React.useState('');
  const [results, setResults] = React.useState<UserSummary[] | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setBusy(true);
    try {
      setResults(await searchUsers(q));
    } catch {
      toast.error('検索に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold tracking-tight">ユーザーをさがす</h1>
      <form onSubmit={onSubmit} className="flex gap-2">
        <Input
          placeholder="表示名で検索（前方一致）"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus
        />
        <Button type="submit" size="icon" disabled={busy} aria-label="検索">
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
        </Button>
      </form>

      {results &&
        (results.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">見つかりませんでした</p>
        ) : (
          <div className="divide-y divide-border">
            {results.map((u) => (
              <UserListItem key={u.user_id} user={u} />
            ))}
          </div>
        ))}
    </div>
  );
}
