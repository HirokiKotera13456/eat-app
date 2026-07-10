import type { JSX } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { AppShell } from '@/components/AppShell';
import { LoginPage } from '@/pages/LoginPage';
import { ProfileSetupPage } from '@/pages/ProfileSetupPage';
import { FeedPage } from '@/pages/FeedPage';
import { PostPage } from '@/pages/PostPage';
import { SearchUsersPage } from '@/pages/SearchUsersPage';
import { MyProfilePage } from '@/pages/MyProfilePage';
import { UserProfilePage } from '@/pages/UserProfilePage';

function FullScreenSpinner() {
  return (
    <div className="grid min-h-dvh place-items-center text-muted-foreground">
      <Loader2 className="size-6 animate-spin" />
    </div>
  );
}

/** 未ログインなら /login へ。セッション確認中はスピナー。 */
function RequireAuth({ children }: { children: JSX.Element }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenSpinner />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

/** 表示名が未設定なら設定画面へ誘導するゲート。 */
function ProfileGate({ children }: { children: JSX.Element }) {
  const { profile } = useAuth();
  if (!profile || !profile.is_setup) return <ProfileSetupPage />;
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
              <ProfileGate>
                <AppShell />
              </ProfileGate>
            </RequireAuth>
          }
        >
          <Route index element={<FeedPage />} />
          <Route path="post" element={<PostPage />} />
          <Route path="search" element={<SearchUsersPage />} />
          <Route path="me" element={<MyProfilePage />} />
          <Route path="users/:userId" element={<UserProfilePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster richColors position="top-center" />
    </AuthProvider>
  );
}
