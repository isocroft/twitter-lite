import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { useBrowserStorage } from 'react-busser';

import AuthProvider, { useAuthConfig } from '@/features/auth/context/AuthProvider';
import { AuthGate, useCurrentSession } from './AuthGate';
import { RealtimeProvider } from '@/features/realtime/RealtimeProvider';
import { liveQueryWorker } from '@/features/live-queries/client';
import { EventBusProvider } from '@/shared/lib/bus';
import { ACTIVE_JWT_CACHE_STRATEGY, AUTH_TOKEN_STORAGE_KEYS, ZERO_CACHE_URL } from '@/shared/config/constants';

import type { ReactNode } from 'react';

/** Points the live-query worker at Zero (when configured) for the signed-in user */
function LiveQueriesBridge({ children }: { children: ReactNode }) {
  const { profile } = useCurrentSession();
  const { tokenStorageKeys } = useAuthConfig();
  const { getFromStorage } = useBrowserStorage({ storageType: "local" }); 

  useEffect(() => {
    let token: string | null = null;
    try {
      token = getFromStorage(tokenStorageKeys.TOKEN_KEYNAME, null);
    } catch {
      token = getFromStorage(tokenStorageKeys.TOKEN_KEYNAME);
    }
    void liveQueryWorker().init({ userId: profile?.id ?? '', authToken: token, zeroCacheUrl: ZERO_CACHE_URL });
  }, [profile?.id, tokenStorageKeys.TOKEN_KEYNAME]);

  return (
    <>{children}</>
  );
}

function SessionScopedProviders({ children }: { children: ReactNode }) {
  const { profile } = useCurrentSession();
  return (
    <RealtimeProvider user={profile}>
      <LiveQueriesBridge>{children}</LiveQueriesBridge>
    </RealtimeProvider>
  );
}

/**
 * @INFO: Provider order (outermost first): react-busser event bus -> TanStack Query -> React Router v5 ->
 * auth (axios interceptors, mounted once) -> session gate (`useAuthCheck` once) -> realtime + live queries.
 */
export function AppProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: { refetchOnWindowFocus: false, retry: 1 },
      mutations: { retry: 0 },
    },
  }));

  return (
    <EventBusProvider>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider mode={ACTIVE_JWT_CACHE_STRATEGY} keys={AUTH_TOKEN_STORAGE_KEYS}>
            <AuthGate>
              <SessionScopedProviders>{children}</SessionScopedProviders>
            </AuthGate>
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </EventBusProvider>
  );
}
