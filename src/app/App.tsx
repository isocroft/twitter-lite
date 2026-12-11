import { Redirect, Route, Switch, useLocation } from 'react-router-dom';

import { useCurrentSession } from './AuthGate';
import { AppShell } from './layout/AppShell';
import { ModalHost } from './ModalHost';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { RegisterPage } from '@/features/auth/pages/RegisterPage';
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage';
import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage';
import { HomePage } from '@/features/posts/pages/HomePage';
import { PostThreadPage } from '@/features/posts/pages/PostThreadPage';
import { ExplorePage } from '@/features/explore/pages/ExplorePage';
import { NotificationsPage } from '@/features/notifications/pages/NotificationsPage';
import { MessagesPage } from '@/features/messages/pages/MessagesPage';
import { CommunitiesPage } from '@/features/communities/pages/CommunitiesPage';
import { CommunityPage } from '@/features/communities/pages/CommunityPage';
import { ProfilePage } from '@/features/profile/pages/ProfilePage';
import { isUnProtectedPathname } from '@/features/auth/hooks/useAuthCheck';
import { EmptyState, Spinner } from '@/shared/ui/Spinner';
import { ToastRegion } from '@/shared/ui/Toasts';
import { LOGIN_PATHNAME } from '@/shared/config/constants';

function PublicRoutes() {
  return (
    <Switch>
      <Route path={LOGIN_PATHNAME} component={LoginPage} />
      <Route path="/register" component={RegisterPage} />
      <Route path="/forgot-password" component={ForgotPasswordPage} />
      <Route path="/reset-password" component={ResetPasswordPage} />
    </Switch>
  );
}

function ProtectedRoutes() {
  return (
    <AppShell>
      <Switch>
        <Route path="/home" component={HomePage} />
        <Route path="/explore" component={ExplorePage} />
        <Route path="/notifications" component={NotificationsPage} />
        <Route path="/messages/:channelId?" component={MessagesPage} />
        <Route path="/communities/:communityId" component={CommunityPage} />
        <Route path="/communities" component={CommunitiesPage} />
        <Route path="/profile/:handle" component={ProfilePage} />
        <Route path="/status/@:handle/:slug" component={PostThreadPage} />
        <Redirect exact from="/" to="/home" />
        <Route>
          <EmptyState title="Page not found">That page doesn't exist.</EmptyState>
        </Route>
      </Switch>
      <ModalHost />
    </AppShell>
  );
}

export function App() {
  const { pathname } = useLocation();
  const { isLoading } = useCurrentSession();
  const isPublic = isUnProtectedPathname(pathname);

  return (
    <>
      {isLoading
        ? <div className="full-page-loader"><Spinner label="Checking your session" /></div>
        : isPublic ? <PublicRoutes /> : <ProtectedRoutes />}
      <ToastRegion />
    </>
  );
}
