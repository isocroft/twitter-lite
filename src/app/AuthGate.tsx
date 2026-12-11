import { createContext, useContext, useMemo } from 'react';

import { useAuthCheck } from '@/features/auth/hooks/useAuthCheck';
import { toUserProfile } from '@/shared/api/mappers';

import type { ReactNode } from 'react';
import type { TUser } from '@/shared/types/models';
import type { UserProfile } from '@/shared/types/domain';

type Session = {
  user: TUser | null;
  profile: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setAuthUser: (user: TUser | null) => void;
  clearAuthUser: () => void;
};

const SessionContext = createContext<Session>({
  user: null,
  profile: null,
  isAuthenticated: false,
  isLoading: true,
  setAuthUser: () => {},
  clearAuthUser: () => {},
});

/**
 * @INFO: Calls `useAuthCheck()` exactly ONCE for the whole app (it owns the user query and the redirects)
 * and shares the result, so pages/hooks never mount their own copy.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const check = useAuthCheck();
  const user = check.user;
  const userJson = user ? JSON.stringify(user) : '';

  const value = useMemo<Session>(() => ({
    user,
    profile: user ? toUserProfile(user) : null,
    isAuthenticated: check.isAuthenticated,
    isLoading: check.isLoading,
    setAuthUser: check.setAuthUser,
    clearAuthUser: check.clearAuthUser,
  /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }), [userJson, check.isAuthenticated, check.isLoading]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/* eslint-disable-next-line react-refresh/only-export-components */
export const useCurrentSession = () => useContext(SessionContext);
