import * as React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { UtensilsCrossed, CalendarDays, LogOut, KeyRound } from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { ChangePasswordDialog } from '@/components/ChangePasswordDialog';
import { cn } from '@/lib/utils';

/**
 * 共通レイアウト。上部にブランドとナビ（投稿 / 履歴）、パスワード変更、ログアウト。
 * 認証済みルートの外枠として <Outlet/> で各ページを描画する。
 */
export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [pwOpen, setPwOpen] = React.useState(false);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
      isActive ? 'bg-secondary text-secondary-foreground' : 'text-muted-foreground hover:text-foreground',
    );

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <NavLink to="/" className="flex items-center gap-2 font-bold">
            <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
              🍽️
            </span>
            <span className="tracking-tight">今日の一皿</span>
          </NavLink>

          <nav className="flex items-center gap-1">
            <NavLink to="/" end className={navClass}>
              <UtensilsCrossed className="size-4" /> <span className="hidden sm:inline">投稿</span>
            </NavLink>
            <NavLink to="/history" className={navClass}>
              <CalendarDays className="size-4" /> <span className="hidden sm:inline">履歴</span>
            </NavLink>
            <div className="mx-1 h-5 w-px bg-border" />
            <span className="hidden max-w-32 truncate px-2 text-sm text-muted-foreground md:inline">
              {user?.email}
            </span>
            <Button variant="ghost" size="icon" aria-label="パスワード変更" onClick={() => setPwOpen(true)}>
              <KeyRound className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="ログアウト"
              onClick={() => {
                logout();
                navigate('/login');
              }}
            >
              <LogOut className="size-4" />
            </Button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6">
        <Outlet />
      </main>

      <ChangePasswordDialog open={pwOpen} onClose={() => setPwOpen(false)} />
    </div>
  );
}
