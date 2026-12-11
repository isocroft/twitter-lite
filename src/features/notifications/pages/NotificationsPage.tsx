import { useEffect } from 'react';
import { Tabs } from '@base-ui/react/tabs';

import { NotificationItem } from '../components/NotificationItem';
import { useRealtimeValue } from '@/features/realtime/hooks/useRealtimeValue';
import { useSocialActions } from '@/features/realtime/hooks/useSocialActions';
import { PageHeader } from '@/app/layout/PageHeader';
import { EmptyState, Spinner } from '@/shared/ui/Spinner';
import '../styles/notifications.css';

const MARK_READ_DELAY_MS = 1_500;

/**
 * Notifications (follows, mentions, replies, reactions, direct messages) come from the CRDT layer:
 * peers write them into the recipient's ORSet; this page reads them live and marks them read.
 */
export function NotificationsPage() {
  const notifications = useRealtimeValue({ type: 'notifications' });
  const badges = useRealtimeValue({ type: 'badges' });
  const social = useSocialActions();
  const unread = (badges?.unreadNotifications ?? 0) + (badges?.unreadMentions ?? 0);

  useEffect(() => {
    if (unread === 0) return;
    /* @INFO: give the user a moment to see what is new before clearing the badges */
    const timer = window.setTimeout(() => void social.markNotificationsRead(), MARK_READ_DELAY_MS);
    return () => clearTimeout(timer);
  }, [unread, social]);

  if (!notifications) {
    return <><PageHeader title="Notifications" /><Spinner label="Loading notifications" /></>;
  }

  const readIds = new Set(notifications.readIds);
  const mentions = notifications.items.filter((item) => item.kind === 'mention' || item.kind === 'reply');

  const renderList = (items: typeof notifications.items, emptyTitle: string) => (
    items.length === 0
      ? <EmptyState title={emptyTitle}>Likes, follows, mentions and messages show up here as they happen.</EmptyState>
      : (
        <ul className="notification-list">
          {items.map((item) => <NotificationItem key={item.id} notification={item} unread={!readIds.has(item.id)} />)}
        </ul>
      )
  );

  return (
    <>
      <PageHeader title="Notifications" />
      <Tabs.Root defaultValue="all" className="tabs">
        <Tabs.List className="tabs-list" aria-label="Notification filters">
          <Tabs.Tab value="all" className="tabs-tab">All</Tabs.Tab>
          <Tabs.Tab value="mentions" className="tabs-tab">
            Mentions{badges && badges.unreadMentions > 0 ? <span className="tabs-count">{badges.unreadMentions}</span> : null}
          </Tabs.Tab>
          <Tabs.Indicator className="tabs-indicator" />
        </Tabs.List>
        <Tabs.Panel value="all">{renderList(notifications.items, 'Nothing to see here yet')}</Tabs.Panel>
        <Tabs.Panel value="mentions">{renderList(mentions, 'No mentions yet')}</Tabs.Panel>
      </Tabs.Root>
    </>
  );
}
