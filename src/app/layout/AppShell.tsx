import { useEffect, useState } from 'react';
import { useHistory } from 'react-router-dom';

import { Sidebar } from './Sidebar';
import { TimelineInsights } from '@/features/timeline-insights/components/TimelineInsights';
import { AppEvents, useAppComposite, useRouteChangeEvents } from '@/shared/lib/bus';

import type { ReactNode } from 'react';
import type { BadgeCounts } from '@/shared/lib/bus';
import './app-shell.css';

/** Target hook: "(3) Home / Twitter-lite" - unread counts come from bus events */
function useDocumentTitle() {
  const badges = useAppComposite<BadgeCounts>(
    [AppEvents.BADGES_UPDATED],
    (_previous, payload) => payload as BadgeCounts,
    { unreadNotifications: 0, unreadMentions: 0, unreadMessages: 0 },
    'AppShell.title'
  );
  const [pageTitle, setPageTitle] = useState(document.documentElement.dataset.pageTitle ?? '');

  useEffect(() => {
    const onChange = () => setPageTitle(document.documentElement.dataset.pageTitle ?? '');
    document.addEventListener('page-title-change', onChange);
    return () => document.removeEventListener('page-title-change', onChange);
  }, []);

  useEffect(() => {
    const unread = badges.unreadNotifications + badges.unreadMessages;
    document.title = `${unread > 0 ? `(${unread}) ` : ''}${pageTitle ? `${pageTitle} / ` : ''}Twitter-lite`;
  }, [badges.unreadNotifications, badges.unreadMessages, pageTitle]);
}

export function AppShell({ children }: { children: ReactNode }) {
  const history = useHistory();
  /* @INFO: fires `route:changed` on every navigation (react-busser + React Router v5), e.g. to close modals */
  useRouteChangeEvents(history, 'AppShell');
  useDocumentTitle();

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <Sidebar />
      <main id="main-content" className="app-main" tabIndex={-1}>
        {children}
      </main>
      <TimelineInsights />
    </div>
  );
}
