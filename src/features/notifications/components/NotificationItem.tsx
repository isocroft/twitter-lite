import { Link } from 'react-router-dom';

import { Avatar } from '@/shared/ui/Avatar';
import { longTimestamp, shortRelativeTime } from '@/shared/lib/time';

import type { ActivityNotification } from '@/shared/types/domain';

const copy: Record<ActivityNotification['kind'], string> = {
  follow: 'followed you',
  mention: 'mentioned you',
  reaction: 'liked your post',
  reply: 'replied to your post',
  'direct-message': 'sent you a message',
};

const icon: Record<ActivityNotification['kind'], string> = {
  follow: '👤',
  mention: '@',
  reaction: '♥',
  reply: '↩',
  'direct-message': '✉',
};

export function NotificationItem({ notification, unread }: { notification: ActivityNotification; unread: boolean }) {
  const { actor, kind, preview, subjectId, createdAt } = notification;
  const target = kind === 'direct-message' && subjectId
    ? `/messages/${encodeURIComponent(subjectId)}`
    : kind === 'follow' ? `/profile/${encodeURIComponent(actor.handle)}` : null;

  const body = (
    <>
      <span className="notification-icon" data-kind={kind} aria-hidden="true">{icon[kind]}</span>
      <Avatar user={actor} size={32} />
      <span className="notification-text">
        <strong>{actor.displayName}</strong> {copy[kind]}
        {unread ? <span className="sr-only"> (new)</span> : null}
        {preview ? <span className="notification-preview">{preview}</span> : null}
      </span>
      <time className="notification-time" dateTime={createdAt} title={longTimestamp(createdAt)}>{shortRelativeTime(createdAt)}</time>
    </>
  );

  return (
    <li className="notification-item" data-unread={unread || undefined}>
      {target ? <Link className="notification-link" to={target}>{body}</Link> : <div className="notification-link">{body}</div>}
    </li>
  );
}
