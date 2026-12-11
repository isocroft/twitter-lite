import { useMutation } from '@tanstack/react-query';

import { followApi } from '../api/followApi';
import { useRealtimeValue } from '@/features/realtime/hooks/useRealtimeValue';
import { useSocialActions } from '@/features/realtime/hooks/useSocialActions';
import { useCurrentSession } from '@/app/AuthGate';
import { getErrorMessage } from '@/features/auth/hooks/auth-helpers';
import { Button } from '@/shared/ui/Button';
import { useToast } from '@/shared/ui/Toasts';
import { QueryKey } from '@/shared/config/constants';

import type { UserSummary } from '@/shared/types/domain';

/**
 * Follow/unfollow: HTTP persists the relationship; on success the CRDT layer updates the follower ORSet,
 * the follower PN-counter and the target's notifications, which peers receive in real time.
 */
export function FollowButton({ user, size = 'small' }: { user: UserSummary; size?: 'small' | 'medium' }) {
  const { profile } = useCurrentSession();
  const followers = useRealtimeValue({ type: 'followers', userId: user.id });
  const social = useSocialActions();
  const toast = useToast();
  const isFollowing = followers?.followedByMe ?? false;

  const mutation = useMutation({
    mutationKey: [QueryKey.FollowUser, user.id],
    mutationFn: async (follow: boolean) => {
      if (follow) {
        await followApi.follow(user.id);
        await social.follow(user);
      } else {
        await followApi.unfollow(user.id);
        await social.unfollow(user.id);
      }
    },
    onError: (error) => toast(getErrorMessage(error), 'error'),
  });

  if (!profile || profile.id === user.id) {
    return null;
  }

  return (
    <Button
      size={size}
      variant={isFollowing ? 'secondary' : 'primary'}
      isLoading={mutation.isPending}
      aria-pressed={isFollowing}
      aria-label={`${isFollowing ? 'Unfollow' : 'Follow'} @${user.handle}`}
      onClick={() => mutation.mutate(!isFollowing)}
    >
      {isFollowing ? 'Following' : 'Follow'}
    </Button>
  );
}
