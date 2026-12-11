import { useParams } from 'react-router-dom';

import { useJoinCommunity } from '../hooks/useCommunityMutations';
import { PostComposer } from '@/features/posts/components/PostComposer';
import { PostList } from '@/features/posts/components/PostList';
import { useLiveQuery } from '@/features/live-queries/useLiveQuery';
import { useCurrentSession } from '@/app/AuthGate';
import { PageHeader } from '@/app/layout/PageHeader';
import { Button } from '@/shared/ui/Button';
import { EmptyState, Spinner } from '@/shared/ui/Spinner';
import '../styles/communities.css';

export function CommunityPage() {
  const { communityId: rawId } = useParams<{ communityId: string }>();
  const communityId = decodeURIComponent(rawId);
  const { profile } = useCurrentSession();
  const { data: community, isLoading } = useLiveQuery({ name: 'community', id: communityId });
  const { data: posts, isLoading: postsLoading } = useLiveQuery({ name: 'communityPosts', communityId, limit: 50 });
  const join = useJoinCommunity(communityId, profile?.id);

  if (isLoading) {
    return <><PageHeader title="Community" showBack /><Spinner label="Loading community" /></>;
  }
  if (!community) {
    return <><PageHeader title="Community" showBack /><EmptyState title="Community not found" /></>;
  }

  const isMember = profile ? community.memberIds.includes(profile.id) : false;

  return (
    <>
      <PageHeader title={community.name} showBack />
      <section className="community-header" aria-label="About this community">
        <h2 className="community-title">{community.name}</h2>
        <p className="community-meta">
          {community.memberIds.length} {community.memberIds.length === 1 ? 'member' : 'members'}
          {' · '}{community.access === 'open' ? 'Anyone can join' : 'Invite only'}
        </p>
        {!isMember && community.access === 'open' ? (
          <Button onClick={() => join.mutate()} isLoading={join.isPending}>Join</Button>
        ) : null}
        {!isMember && community.access === 'invite-only' ? (
          <p className="community-note">You need an invitation to post here.</p>
        ) : null}
      </section>
      {isMember ? <PostComposer placeholder={`Post in ${community.name}`} communityId={community.id} /> : null}
      <PostList posts={posts} isLoading={postsLoading} label={`Posts in ${community.name}`} emptyTitle="No posts in this community yet" />
    </>
  );
}
