import * as React from 'react';
import { toast } from 'sonner';
import { Loader2, Pencil } from 'lucide-react';
import type { Meal } from '@/types';
import { useAuth } from '@/auth/AuthProvider';
import { getMeals, updateMe } from '@/lib/api';
import { ProfileView } from '@/components/ProfileView';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** 自分のプロフィール(表示名編集つき)。 */
export function MyProfilePage() {
  const { profile, refreshProfile } = useAuth();
  const [meals, setMeals] = React.useState<Meal[] | null>(null);
  const [editOpen, setEditOpen] = React.useState(false);

  React.useEffect(() => {
    getMeals()
      .then((r) => setMeals(r.meals))
      .catch(() => setMeals([]));
  }, []);

  if (!profile || !meals) {
    return (
      <div className="grid place-items-center py-24 text-muted-foreground">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }

  return (
    <>
      <ProfileView
        profile={profile}
        meals={meals}
        action={
          <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
            <Pencil className="size-4" /> 表示名を編集
          </Button>
        }
      />
      <EditNameModal
        open={editOpen}
        current={profile.display_name}
        onClose={() => setEditOpen(false)}
        onSaved={refreshProfile}
      />
    </>
  );
}

function EditNameModal({
  open,
  current,
  onClose,
  onSaved,
}: {
  open: boolean;
  current: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = React.useState(current);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) setName(current);
  }, [open, current]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await updateMe(name);
      await onSaved();
      toast.success('表示名を変更しました');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '変更に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} className="max-w-sm">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xl">
        <h2 className="mb-4 text-lg font-bold">表示名を編集</h2>
        <form onSubmit={onSubmit} className="space-y-3">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoFocus />
          <Button type="submit" className="w-full" disabled={busy || !name.trim()}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            保存する
          </Button>
        </form>
      </div>
    </Modal>
  );
}
