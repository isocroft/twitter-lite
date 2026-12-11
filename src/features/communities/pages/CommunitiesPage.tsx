import { Link } from 'react-router-dom';

import { useLiveQuery } from '@/features/live-queries/useLiveQuery';
import { useCurrentSession } from '@/app/AuthGate';
import { PageHeader } from '@/app/layout/PageHeader';
import { Button } from '@/shared/ui/Button';
import { EmptyState, Spinner } from '@/shared/ui/Spinner';
import { useModals } from '@/shared/ui/useModals';
import '../styles/communities.css';

/** Communities are the backend's open / invite-only `thread_channels` (follow-only channels are DMs) */
export function CommunitiesPage() {
  const { data: communities, isLoading } = useLiveQuery({ name: 'communities' });
  const { profile } = useCurrentSession();
  const { openModal } = useModals();

  return (
    <>
      <PageHeader title="Communities" actions={<Button size="small" onClick={() => openModal('create-community')}>Create</Button>} />
      {isLoading ? <Spinner label="Loading communities" /> : !communities || communities.length === 0 ? (
        <EmptyState title="No communities yet">Create the first one.</EmptyState>
      ) : (
        <ul className="community-list">
          {communities.map((community) => {
            const isMember = profile ? community.memberIds.includes(profile.id) : false;
            return (
              <li key={community.id} className="community-card">
                <Link to={`/communities/${encodeURIComponent(community.id)}`} className="community-link">
                  <span className="community-name">
                    {community.name}
                    {community.isPinned ? <span className="community-pill">Pinned</span> : null}
                  </span>
                  <span className="community-meta">
                    {community.memberIds.length} {community.memberIds.length === 1 ? 'member' : 'members'}
                    {' · '}{community.access === 'open' ? 'Anyone can join' : 'Invite only'}
                    {isMember ? ' · Joined' : ''}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
