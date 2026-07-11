import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import * as cognito from '@/auth/cognito';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { APP_NAME, APP_EMOJI } from '@/lib/brand';

type Mode = 'login' | 'signup' | 'confirm' | 'forgot' | 'reset';

/** Cognito のエラーを日本語メッセージに変換。 */
function jpError(err: unknown): string {
  const name = (err as { name?: string })?.name ?? '';
  const map: Record<string, string> = {
    NotAuthorizedException: 'メールアドレスまたはパスワードが違います',
    UserNotFoundException: 'このメールアドレスは登録されていません',
    UsernameExistsException: 'このメールアドレスは既に登録されています',
    CodeMismatchException: '確認コードが違います',
    ExpiredCodeException: 'コードの有効期限が切れています。再送してください',
    InvalidPasswordException: 'パスワードが要件を満たしていません（8文字以上・英小文字と数字を含む）',
    InvalidParameterException: '入力内容を確認してください',
    LimitExceededException: '試行回数が多すぎます。しばらく待ってから再度お試しください',
    UserNotConfirmedException: 'メール確認が未完了です。確認コードを入力してください',
  };
  return map[name] ?? (err as { message?: string })?.message ?? 'エラーが発生しました';
}

const TITLES: Record<Mode, string> = {
  login: 'ログイン',
  signup: '新規登録',
  confirm: 'メール確認',
  forgot: 'パスワードの再設定',
  reset: '新しいパスワードの設定',
};

/**
 * 認証画面(1画面でモード切替)。Cognito のログイン/新規登録/確認コード/
 * パスワードリセットに対応する。
 */
export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = React.useState<Mode>('login');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [code, setCode] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'login') {
        try {
          await login(email, password);
          navigate('/', { replace: true });
        } catch (err) {
          // 未確認ユーザーは確認画面へ誘導。
          if ((err as { name?: string })?.name === 'UserNotConfirmedException') {
            setMode('confirm');
            toast.message('メール確認が必要です。届いたコードを入力してください');
          } else {
            throw err;
          }
        }
      } else if (mode === 'signup') {
        await cognito.signUp(email, password);
        setMode('confirm');
        toast.success('確認コードをメールに送信しました');
      } else if (mode === 'confirm') {
        await cognito.confirmSignUp(email, code);
        // パスワードが手元にあれば自動ログイン。
        if (password) {
          await login(email, password);
          navigate('/', { replace: true });
        } else {
          setMode('login');
          toast.success('確認できました。ログインしてください');
        }
      } else if (mode === 'forgot') {
        await cognito.forgotPassword(email);
        setMode('reset');
        toast.success('再設定用のコードをメールに送信しました');
      } else if (mode === 'reset') {
        await cognito.confirmForgotPassword(email, code, newPassword);
        setPassword('');
        setMode('login');
        toast.success('パスワードを再設定しました。ログインしてください');
      }
    } catch (err) {
      toast.error(jpError(err));
    } finally {
      setBusy(false);
    }
  }

  async function onResend() {
    try {
      await cognito.resendConfirmationCode(email);
      toast.success('確認コードを再送しました');
    } catch (err) {
      toast.error(jpError(err));
    }
  }

  const showEmail = mode !== 'reset' && mode !== 'confirm';
  const showPassword = mode === 'login' || mode === 'signup';
  const showCode = mode === 'confirm' || mode === 'reset';
  const showNewPassword = mode === 'reset';

  return (
    <div className="grid min-h-dvh place-items-center bg-gradient-to-br from-amber-50 via-orange-50 to-amber-100 p-4 dark:from-neutral-900 dark:via-neutral-900 dark:to-neutral-800">
      <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-8 shadow-xl">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 grid size-16 place-items-center rounded-2xl bg-primary text-3xl shadow-lg">
            {APP_EMOJI}
          </div>
          <h1 className="text-3xl font-black tracking-tight">{APP_NAME}</h1>
          <p className="mt-2 text-sm font-medium text-muted-foreground">{TITLES[mode]}</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          {(showEmail || showCode) && (
            <Input
              type="email"
              placeholder="メールアドレス"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              readOnly={mode === 'confirm' || mode === 'reset'}
              className={mode === 'confirm' || mode === 'reset' ? 'opacity-70' : undefined}
            />
          )}
          {showPassword && (
            <Input
              type="password"
              placeholder={mode === 'signup' ? 'パスワード（8文字以上・英小文字と数字）' : 'パスワード'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
            />
          )}
          {showCode && (
            <Input
              placeholder="メールに届いた確認コード"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              required
            />
          )}
          {showNewPassword && (
            <Input
              type="password"
              placeholder="新しいパスワード（8文字以上・英小文字と数字）"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
          )}

          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            {mode === 'login' && 'ログイン'}
            {mode === 'signup' && '登録する'}
            {mode === 'confirm' && '確認する'}
            {mode === 'forgot' && 'コードを送信'}
            {mode === 'reset' && 'パスワードを再設定'}
          </Button>
        </form>

        {/* モード切替リンク */}
        <div className="mt-4 space-y-1 text-center text-sm text-muted-foreground">
          {mode === 'login' && (
            <>
              <p>
                <button className="font-medium text-primary hover:underline" onClick={() => setMode('signup')}>
                  新規登録
                </button>
                {' / '}
                <button className="font-medium text-primary hover:underline" onClick={() => setMode('forgot')}>
                  パスワードを忘れた
                </button>
              </p>
            </>
          )}
          {mode === 'signup' && (
            <button className="font-medium text-primary hover:underline" onClick={() => setMode('login')}>
              ログインに戻る
            </button>
          )}
          {mode === 'confirm' && (
            <p>
              コードが届かない?{' '}
              <button className="font-medium text-primary hover:underline" onClick={onResend}>
                再送する
              </button>
            </p>
          )}
          {(mode === 'forgot' || mode === 'reset') && (
            <button className="font-medium text-primary hover:underline" onClick={() => setMode('login')}>
              ログインに戻る
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
