import * as React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Home, Search, PlusSquare, User, LogOut, KeyRound } from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/ui/button';
import { ChangePasswordDialog } from '@/components/ChangePasswordDialog';
import { cn } from '@/lib/utils';
import { APP_NAME, APP_EMOJI } from '@/lib/brand';

/**
 * 共通レイアウト。上部にブランド、下部ナビ(フィード/さがす/投稿/マイページ)。
 * 設計理由: ソーシャル化に伴い SNS 的な下部タブに再編。パスワード変更・ログアウトは
 *   上部の右端にまとめる。
 */
const navItems = [
  { to: '/', icon: Home, label: 'フィード', end: true },
  { to: '/search', icon: Search, label: 'さがす', end: false },
  { to: '/post', icon: PlusSquare, label: '投稿', end: false },
  { to: '/me', icon: User, label: 'マイページ', end: false },
];

export function AppShell() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [pwOpen, setPwOpen] = React.useState(false);

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-md items-center justify-between px-4 py-3">
          <NavLink to="/" className="flex items-center gap-2 font-bold">
            <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
              {APP_EMOJI}
            </span>
            <span className="tracking-tight">{APP_NAME}</span>
          </NavLink>
          <div className="flex items-center gap-1">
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
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-md px-4 py-5 pb-24">
        <Outlet />
      </main>

      {/* 下部タブ */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-md items-center justify-around px-2">
          {navItems.map(({ to, icon: Icon, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              aria-label={label}
              className={({ isActive }) =>
                cn(
                  'flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[10px] transition-colors',
                  isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className="size-6" strokeWidth={isActive ? 2.5 : 2} />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      <ChangePasswordDialog open={pwOpen} onClose={() => setPwOpen(false)} />
    </div>
  );
}
