import * as React from 'react';
import * as cognito from './cognito';

/**
 * 認証状態のプロバイダ(Cognito 実装)。
 * 設計理由: 起動時に既存セッションの有効性を確認してからログイン状態を確定する。
 *   確認前に画面を出さないよう loading を持つ。サインアップ/リセット等の一発処理は
 *   cognito.ts を直接呼び、状態が変わるログイン/ログアウトのみここで管理する。
 */
interface AuthUser {
  email: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<AuthUser | null>(null);
  const [loading, setLoading] = React.useState(true);

  // 起動時: 有効なセッションがあればログイン状態にする。
  React.useEffect(() => {
    let active = true;
    cognito.getIdToken().then((token) => {
      if (!active) return;
      const email = cognito.getCurrentUserEmail();
      setUser(token && email ? { email } : null);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const login = React.useCallback(async (email: string, password: string) => {
    await cognito.signIn(email, password);
    setUser({ email });
  }, []);

  const logout = React.useCallback(() => {
    cognito.signOut();
    setUser(null);
  }, []);

  const value = React.useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout]);
  return <AuthContext value={value}>{children}</AuthContext>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error('useAuth は AuthProvider の内側で使ってください');
  return ctx;
}
