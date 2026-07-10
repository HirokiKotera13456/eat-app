import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { UserSummary } from '@/types';

/**
 * 検索結果などのユーザー行。表示名は一意でないため、識別用に userId 先頭を小さく添える。
 */
export function UserListItem({ user, right }: { user: UserSummary; right?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <Link to={`/users/${user.user_id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-tr from-amber-200 to-rose-300 text-lg">
          🍽️
        </div>
        <div className="min-w-0">
          <p className="truncate font-medium">{user.display_name || '(名前未設定)'}</p>
          <p className="truncate text-xs text-muted-foreground">ID: {user.user_id.slice(0, 8)}</p>
        </div>
      </Link>
      {right}
    </div>
  );
}
