import { Menu } from '@base-ui/react/menu';
import { NavLink } from 'react-router-dom';

import { useCurrentSession } from '../AuthGate';
import { AppEvents, useAppComposite } from '@/shared/lib/bus';
import { Avatar } from '@/shared/ui/Avatar';
import { useModals } from '@/shared/ui/useModals';

import type { ReactNode } from 'react';
import type { BadgeCounts } from '@/shared/lib/bus';
import './sidebar.css';

type NavItem = { to: string; label: string; icon: ReactNode; badge?: number; exact?: boolean };

const icons = {
  home: <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="sidebar-icon-filled"><path d="M21.591 7.146 13.34.717a2.09 2.09 0 0 0-2.573 0L2.416 7.146A2.09 2.09 0 0 0 1.6 8.8v11.11a2.09 2.09 0 0 0 2.09 2.09h4.85v-6.44a3.15 3.15 0 0 1 6.3 0V22h4.85a2.09 2.09 0 0 0 2.09-2.09V8.8a2.09 2.09 0 0 0-.819-1.654Z" /></svg>,
  explore: <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.8" cy="10.8" r="6.9" /><path d="m16 16 5 5" /></svg>,
  notifications: <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18.5 9.5c0-4.15-2.2-7-6.5-7s-6.5 2.85-6.5 7v4.2L4 17.5h16l-1.5-3.8V9.5Z" /><path d="M9 20h6" /></svg>,
  messages: <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 11.3c0 4.55-4.03 8.2-9 8.2-1.28 0-2.5-.24-3.58-.68L3 20l1.52-3.75A7.7 7.7 0 0 1 2 11.3c0-4.55 4.03-8.2 9-8.2s9 3.65 9 8.2Z" /></svg>,
  communities: <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="3" /><circle cx="16.5" cy="9" r="2.5" /><path d="M2.5 19c.4-3.4 2.3-5.2 5.5-5.2s5.1 1.8 5.5 5.2H2.5Z" /><path d="M14 14.2c.8-.3 1.6-.4 2.5-.4 2.6 0 4.2 1.5 4.6 4.2h-6.4" /></svg>,
  profile: <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="7" r="3.2" /><path d="M5 21c.5-4.3 2.7-6.5 7-6.5s6.5 2.2 7 6.5H5Z" /></svg>,
};

/** @INFO: An original mark (not a third-party logo) */
const Logo = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <rect x="2" y="2" width="28" height="28" rx="8" fill="currentColor" />
    <path d="M9 11h14M16 11v12M20 18l3-3" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" fill="none" />
  </svg>
);

const formatBadge = (count: number) => (count > 99 ? '99+' : String(count));

export function Sidebar() {
  const { profile } = useCurrentSession();
  const { openModal } = useModals();

  /* @INFO: target hook - badge counts arrive as bus events fired by the realtime (CRDT) layer */
  const badges = useAppComposite<BadgeCounts>(
    [AppEvents.BADGES_UPDATED],
    (_previous, payload) => payload as BadgeCounts,
    { unreadNotifications: 0, unreadMentions: 0, unreadMessages: 0 },
    'Sidebar.badges'
  );

  const items: NavItem[] = [
    { to: '/home', label: 'Home', icon: icons.home },
    { to: '/explore', label: 'Explore', icon: icons.explore },
    { to: '/notifications', label: 'Notifications', icon: icons.notifications, badge: badges.unreadNotifications },
    { to: '/messages', label: 'Messages', icon: icons.messages, badge: badges.unreadMessages },
    { to: '/communities', label: 'Communities', icon: icons.communities },
    { to: profile ? `/profile/${encodeURIComponent(profile.handle)}` : '/home', label: 'Profile', icon: icons.profile, exact: true },
  ];

  return (
    <aside className="sidebar">
      <NavLink to="/home" className="sidebar-logo" aria-label="Twitter-lite home">
        <Logo />
      </NavLink>

      <nav className="sidebar-nav" aria-label="Primary">
        {items.map((item) => (
          <NavLink
            key={item.label}
            to={item.to}
            exact={item.exact}
            className="sidebar-nav-item"
            activeClassName="is-active"
          >
            <span className="sidebar-icon">
              {item.icon}
              {item.badge ? <span className="sidebar-badge" aria-hidden="true">{formatBadge(item.badge)}</span> : null}
            </span>
            <span className="sidebar-nav-label">
              {item.label}
              {item.badge ? <span className="sr-only">, {item.badge} unread</span> : null}
            </span>
          </NavLink>
        ))}
      </nav>

      <button type="button" className="sidebar-post-button" onClick={() => openModal('compose-post')}>
        <span className="sidebar-post-label">Post</span>
        <svg className="sidebar-post-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z" fill="currentColor" /></svg>
      </button>

      {profile ? (
        <Menu.Root>
          <Menu.Trigger className="sidebar-profile" aria-label={`Account menu for @${profile.handle}`}>
            <Avatar user={profile} size={40} />
            <span className="sidebar-profile-details" aria-hidden="true">
              <strong className="sidebar-profile-name">{profile.displayName}</strong>
              <span className="sidebar-profile-handle">@{profile.handle}</span>
            </span>
            <span className="sidebar-profile-menu" aria-hidden="true">&hellip;</span>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner sideOffset={8} side="top" align="start">
              <Menu.Popup className="menu-popup">
                <Menu.Item className="menu-item" onClick={() => openModal('confirm-logout')}>
                  Log out @{profile.handle}
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      ) : null}
    </aside>
  );
}
