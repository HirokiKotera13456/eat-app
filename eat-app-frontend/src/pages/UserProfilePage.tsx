import * as React from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import type { Meal, Profile } from '@/types';
import { getUserProfile, getUserMeals, followUser, unfollowUser } from '@/lib/api';
import { ProfileView } from '@/components/ProfileView';
import { FollowButton } from '@/components/FollowButton';

/** 他ユーザーのプロフィール(フォロー/アンフォロー可)。 */
export function UserProfilePage() {
  const { userId } = useParams<{ userId: string }>();
  const [profile, setProfile] = React.useState<Profile | null>(null);
  const [meals, setMeals] = React.useState<Meal[] | null>(null);
  const [notFound, setNotFound] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!userId) return;
    setNotFound(false);
    getUserProfile(userId)
      .then(setProfile)
      .catch(() => setNotFound(true));
    getUserMeals(userId)
      .then(setMeals)
      .catch(() => setMeals([]));
  }, [userId]);

  async function toggleFollow() {
    if (!profile || !userId) return;
    setBusy(true);
    try {
      if (profile.is_following) {
        await unfollowUser(userId);
        setProfile({
          ...profile,
          is_following: false,
          followers_count: Math.max(0, profile.followers_count - 1),
        });
      } else {
        await followUser(userId);
        setProfile({ ...profile, is_following: true, followers_count: profile.followers_count + 1 });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '操作に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  if (notFound) {
    return <p className="py-20 text-center text-sm text-muted-foreground">ユーザーが見つかりませんでした</p>;
  }
  if (!profile || !meals) {
    return (
      <div className="grid place-items-center py-24 text-muted-foreground">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }

  return (
    <ProfileView
      profile={profile}
      meals={meals}
      action={
        profile.is_me ? undefined : (
          <FollowButton isFollowing={!!profile.is_following} busy={busy} onToggle={toggleFollow} />
        )
      }
    />
  );
}
