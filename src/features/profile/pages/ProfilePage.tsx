import { useHistory, useParams } from 'react-router-dom';

import { FollowButton } from '../components/FollowButton';
import { PostList } from '@/features/posts/components/PostList';
import { useLiveQuery } from '@/features/live-queries/useLiveQuery';
import { useRealtimeValue } from '@/features/realtime/hooks/useRealtimeValue';
import { useSocialActions } from '@/features/realtime/hooks/useSocialActions';
import { LogoutButton } from '@/features/auth/components/ConfirmLogoutModal';
import { useCurrentSession } from '@/app/AuthGate';
import { PageHeader } from '@/app/layout/PageHeader';
import { Avatar } from '@/shared/ui/Avatar';
import { Button } from '@/shared/ui/Button';
import { EmptyState, Spinner } from '@/shared/ui/Spinner';
import '../styles/profile.css';

export function ProfilePage() {
  const { handle } = useParams<{ handle: string }>();
  const history = useHistory();
  const { profile: me } = useCurrentSession();
  const social = useSocialActions();
  const { data: user, isLoading } = useLiveQuery({ name: 'userByHandle', handle });
  const { data: posts, isLoading: postsLoading } = useLiveQuery(user ? { name: 'userPosts', userId: user.id, limit: 50 } : null);
  const followers = useRealtimeValue(user ? { type: 'followers', userId: user.id } : null);

  if (isLoading) {
    return <><PageHeader title="Profile" showBack /><Spinner label="Loading profile" /></>;
  }

  if (!user) {
    return (
      <>
        <PageHeader title="Profile" showBack />
        <EmptyState title="This account doesn't exist">Try searching for another.</EmptyState>
      </>
    );
  }

  const isMe = me?.id === user.id;

  const message = async () => {
    const channelId = await social.openDirectChannel(user);
    history.push(`/messages/${encodeURIComponent(channelId)}`);
  };

  return (
    <>
      <PageHeader title={user.displayName} showBack />
      <section className="profile-header" aria-label="Profile">
        <div className="profile-banner" aria-hidden="true" />
        <div className="profile-identity">
          <div className="profile-avatar">
            <Avatar user={user} size={112} />
          </div>
          <div className="profile-actions">
            {isMe ? <LogoutButton /> : (
              <>
                <Button variant="secondary" onClick={message}>Message</Button>
                <FollowButton user={user} size="medium" />
              </>
            )}
          </div>
        </div>
        <h2 className="profile-name">{user.displayName}</h2>
        <p className="profile-handle">@{user.handle}</p>
        <p className="profile-stats">
          <strong>{followers?.count ?? 0}</strong> {followers?.count === 1 ? 'Follower' : 'Followers'}
        </p>
      </section>
      <PostList
        posts={posts}
        isLoading={postsLoading}
        label={`Posts by @${user.handle}`}
        emptyTitle={isMe ? "You haven't posted yet" : `@${user.handle} hasn't posted yet`}
      />
    </>
  );
}
