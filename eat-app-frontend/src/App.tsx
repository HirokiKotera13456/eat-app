import type { JSX } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { AppShell } from '@/components/AppShell';
import { LoginPage } from '@/pages/LoginPage';
import { PostPage } from '@/pages/PostPage';
import { HistoryPage } from '@/pages/HistoryPage';

/**
 * 未ログインなら /login へリダイレクトするガード。
 * 設計理由: バックエンドの Cognito JWT 保護の代わりに、フロント側でルートを守る。
 */
function RequireAuth({ children }: { children: JSX.Element }) {
  const { user, loading } = useAuth();
  // セッション確認中はログイン画面を一瞬出さないよう待つ。
  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center text-muted-foreground">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
          <Route index element={<PostPage />} />
          <Route path="history" element={<HistoryPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster richColors position="top-center" />
    </AuthProvider>
  );
}
