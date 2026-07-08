import * as React from 'react';
import { toast } from 'sonner';
import { Loader2, KeyRound } from 'lucide-react';
import * as cognito from '@/auth/cognito';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * ログイン中のパスワード変更ダイアログ。
 * 設計理由: Cognito の changePassword(現+新)を使う。認証周りを1箇所にまとめる。
 */
export function ChangePasswordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [current, setCurrent] = React.useState('');
  const [next, setNext] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await cognito.changePassword(current, next);
      toast.success('パスワードを変更しました');
      setCurrent('');
      setNext('');
      onClose();
    } catch (err) {
      const name = (err as { name?: string })?.name;
      toast.error(
        name === 'NotAuthorizedException'
          ? '現在のパスワードが違います'
          : name === 'InvalidPasswordException'
            ? '新しいパスワードが要件を満たしていません'
            : '変更に失敗しました',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} className="max-w-sm">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xl">
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="size-5 text-primary" />
          <h2 className="text-lg font-bold">パスワード変更</h2>
        </div>
        <form onSubmit={onSubmit} className="space-y-3">
          <Input
            type="password"
            placeholder="現在のパスワード"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
            required
          />
          <Input
            type="password"
            placeholder="新しいパスワード（8文字以上・英小文字と数字）"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
            required
          />
          <Button type="submit" className="w-full" disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            変更する
          </Button>
        </form>
      </div>
    </Modal>
  );
}
