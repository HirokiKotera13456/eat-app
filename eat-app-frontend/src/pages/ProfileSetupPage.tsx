import * as React from 'react';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { updateMe } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { APP_EMOJI } from '@/lib/brand';

/**
 * 表示名の初回設定画面(ゲート)。
 * 設計理由: 他ユーザーに表示・検索される名前が必要なので、未設定なら先に設定させる。
 */
export function ProfileSetupPage() {
  const { refreshProfile } = useAuth();
  const [name, setName] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await updateMe(name);
      await refreshProfile();
      toast.success('プロフィールを設定しました');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '設定に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-gradient-to-br from-amber-50 via-orange-50 to-amber-100 p-4 dark:from-neutral-900 dark:via-neutral-900 dark:to-neutral-800">
      <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-8 shadow-xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid size-16 place-items-center rounded-2xl bg-primary text-3xl shadow-lg">
            {APP_EMOJI}
          </div>
          <h1 className="text-2xl font-black tracking-tight">表示名を設定</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            他のユーザーに表示・検索される名前です
          </p>
        </div>
        <form onSubmit={onSubmit} className="space-y-3">
          <Input
            placeholder="表示名（例: たろう）"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={30}
            autoFocus
          />
          <Button type="submit" size="lg" className="w-full" disabled={busy || !name.trim()}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            はじめる
          </Button>
        </form>
        <p className="mt-4 text-center text-xs text-muted-foreground">後からマイページで変更できます</p>
      </div>
    </div>
  );
}
