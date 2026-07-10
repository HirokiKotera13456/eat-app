import { Loader2, UserPlus, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** フォロー/フォロー中トグルボタン。 */
export function FollowButton({
  isFollowing,
  busy,
  onToggle,
}: {
  isFollowing: boolean;
  busy: boolean;
  onToggle: () => void;
}) {
  return (
    <Button
      variant={isFollowing ? 'outline' : 'default'}
      size="sm"
      disabled={busy}
      onClick={onToggle}
    >
      {busy ? (
        <Loader2 className="size-4 animate-spin" />
      ) : isFollowing ? (
        <UserCheck className="size-4" />
      ) : (
        <UserPlus className="size-4" />
      )}
      {isFollowing ? 'フォロー中' : 'フォロー'}
    </Button>
  );
}
