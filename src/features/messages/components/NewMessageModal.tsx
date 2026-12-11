import { useState } from 'react';
import { useHistory } from 'react-router-dom';

import { useLiveQuery } from '@/features/live-queries/useLiveQuery';
import { useSocialActions } from '@/features/realtime/hooks/useSocialActions';
import { useCurrentSession } from '@/app/AuthGate';
import { Modal } from '@/shared/ui/Modal';
import { TextField } from '@/shared/ui/TextField';
import { Avatar } from '@/shared/ui/Avatar';

import type { UserSummary } from '@/shared/types/domain';

export function NewMessageModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const history = useHistory();
  const social = useSocialActions();
  const { profile } = useCurrentSession();
  const trimmed = query.trim();
  const { data: results } = useLiveQuery(open && trimmed ? { name: 'searchUsers', prefix: trimmed, limit: 8 } : null);
  const people = (results ?? []).filter((user) => user.id !== profile?.id);

  const start = async (user: UserSummary) => {
    const channelId = await social.openDirectChannel(user);
    setQuery('');
    onClose();
    history.push(`/messages/${encodeURIComponent(channelId)}`);
  };

  return (
    <Modal open={open} onOpenChange={(next) => !next && onClose()} title="New message">
      <TextField label="Search people" name="people-search" type="search" autoComplete="off" value={query} onValueChange={setQuery} autoFocus />
      <ul className="people-results" aria-label="People">
        {people.map((user) => (
          <li key={user.id}>
            <button type="button" className="person-button" onClick={() => void start(user)}>
              <Avatar user={user} size={40} />
              <span>
                <strong>{user.displayName}</strong>
                <span className="conversation-handle">@{user.handle}</span>
              </span>
            </button>
          </li>
        ))}
        {trimmed && results && people.length === 0 ? <li className="people-empty">No people found for "{trimmed}"</li> : null}
      </ul>
    </Modal>
  );
}
