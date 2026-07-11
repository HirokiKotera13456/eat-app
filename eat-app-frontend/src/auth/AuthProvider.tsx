import * as React from 'react';
import type { Profile } from '@/types';
import * as cognito from './cognito';
import { getMe } from '@/lib/api';

/**
 * 認証 + プロフィール状態のプロバイダ(Cognito 実装)。
 * 設計理由: 起動時に既存セッションの有効性を確認し、ログイン中なら自分のプロフィール
 *   (表示名の設定有無)も取得する。表示名未設定なら App 側のゲートで設定画面に誘導する。
 */
interface AuthUser {
  email: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  profile: Profile | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<AuthUser | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [profile, setProfile] = React.useState<Profile | null>(null);

  const refreshProfile = React.useCallback(async () => {
    try {
      setProfile(await getMe());
    } catch {
      setProfile(null);
    }
  }, []);

  // 起動時: 有効なセッションがあればログイン状態 + プロフィール取得。
  React.useEffect(() => {
    let active = true;

    // 保険: セッション確認(Cognito のトークン更新は内部でネットワークを叩く)が
    //   モバイル回線などで固まっても、ローディングが永久に続かないようにする。
    //   一定時間で必ず loading を解除し、未ログイン扱いでログイン画面へ進める。
    const guard = setTimeout(() => {
      if (active) setLoading(false);
    }, 8000);

    const finish = () => {
      if (!active) return;
      clearTimeout(guard);
      setLoading(false);
    };

    cognito
      .getIdToken()
      .then(async (token) => {
        if (!active) return;
        const email = cognito.getCurrentUserEmail();
        if (token && email) {
          setUser({ email });
          await refreshProfile();
        }
        finish();
      })
      .catch(finish);

    return () => {
      active = false;
      clearTimeout(guard);
    };
  }, [refreshProfile]);

  const login = React.useCallback(
    async (email: string, password: string) => {
      await cognito.signIn(email, password);
      setUser({ email });
      await refreshProfile();
    },
    [refreshProfile],
  );

  const logout = React.useCallback(() => {
    cognito.signOut();
    setUser(null);
    setProfile(null);
  }, []);

  const value = React.useMemo(
    () => ({ user, loading, profile, login, logout, refreshProfile }),
    [user, loading, profile, login, logout, refreshProfile],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error('useAuth は AuthProvider の内側で使ってください');
  return ctx;
}
