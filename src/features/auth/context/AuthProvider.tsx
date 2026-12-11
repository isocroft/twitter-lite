import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useBrowserStorage } from 'react-busser';

import type { ReactNode } from 'react';
import type { VerifyUserResponse, LoginRequest, LoginResponse, TUser } from '@/shared/types/models';
import type { JwtCacheStrategy } from '@/shared/config/constants';

import { useAuthServiceProvider, subscribeToAuthStorage } from '../hooks/auth-helpers';

import { AUTH_TOKEN_STORAGE_KEYS, JWT_CACHE_STRATEGY } from '@/shared/config/constants';

type AuthStatusContextDetails = {
  loginMutationCallback: (payload: LoginRequest) => Promise<void>,
  logoutMutationCallback: (payload: { token: string }) => Promise<void>,
  getRefreshToken: () => string,
};

type AuthConfigContextDetails = {
  tokenStorageMode: JwtCacheStrategy,
  tokenStorageKeys: {
    TOKEN_KEYNAME: string,
    R_TOKEN_KEYNAME: string,
    USER_KEYNAME: string
  }
};

type AuthStateContextDetails = {
  /** @INFO: `true` when a session is stored locally (access token in storage mode, user entry in cookie mode). Not a server-verified flag. */
  hasStoredSession: boolean,
  getAuthUser: () => TUser | null,
};

/** @INFO: The refresh endpoint answers with the same envelope as the verify/login responses (`{ ..., data: AuthPayloadT }`) */
type RefreshTokenRequest = { refresh_token: string };
type RefreshTokenResponse = VerifyUserResponse;

// Create separate contexts for status, config and state to optimize re-renders
const AuthConfigContext = createContext<AuthConfigContextDetails>({
  tokenStorageMode: JWT_CACHE_STRATEGY.STORAGE_MODE,
  tokenStorageKeys: {
    TOKEN_KEYNAME: AUTH_TOKEN_STORAGE_KEYS.TOKEN_KEYNAME,
    R_TOKEN_KEYNAME: AUTH_TOKEN_STORAGE_KEYS.R_TOKEN_KEYNAME,
    USER_KEYNAME: AUTH_TOKEN_STORAGE_KEYS.USER_KEYNAME
  }
});

const AuthCallbacksContext = createContext<AuthStatusContextDetails>({
  logoutMutationCallback: (payload = { token: "" }) => payload && Promise.resolve(undefined),
  loginMutationCallback: (payload = { email: '', password: '' }) => Promise.resolve(void(payload)),
  getRefreshToken: () => "",
});

const AuthStateContext = createContext<AuthStateContextDetails>({
  hasStoredSession: false,
  getAuthUser: () => null,
});

/* eslint-disable-next-line react-refresh/only-export-components */
export const useAuthCallbacks = () => {
  const context = useContext(AuthCallbacksContext);
  if (context === undefined) {
    throw new Error('`useAuthCallbacks(...)` must be used within an AuthProvider');
  }
  return context;
};

/* eslint-disable-next-line react-refresh/only-export-components */
export const useAuthConfig = () => {
  const context = useContext(AuthConfigContext);
  if (context === undefined) {
    throw new Error('`useAuthConfig(...)` must be used within an AuthProvider');
  }
  return context;
};

/* eslint-disable-next-line react-refresh/only-export-components */
export const useAuthState = () => useContext(AuthStateContext);

interface AuthProviderProps {
  children: ReactNode;
  mode: AuthConfigContextDetails['tokenStorageMode'];
  keys: AuthConfigContextDetails['tokenStorageKeys'];
}

let mountedAuthProviders = 0;

/**
 * @INFO: Mount this ONCE, at the root of the app (inside `QueryClientProvider` when React Query is used),
 * because it registers global Axios interceptors. `mode`/`keys` changes are picked up by the provider.
 */
const AuthProvider = ({ children, mode, keys }: AuthProviderProps) => {
  const { logoutMutationFn, loginMutationFn, getRefreshToken } = useAuthServiceProvider<
    RefreshTokenRequest, RefreshTokenResponse, LoginRequest, LoginResponse, { token: string }
  >({
    R_TOKEN_KEYNAME: keys.R_TOKEN_KEYNAME,
    TOKEN_KEYNAME: keys.TOKEN_KEYNAME,
    USER_KEYNAME: keys.USER_KEYNAME,
    MODE: mode
  });
  const { getFromStorage } = useBrowserStorage({ storageType: "local" });

  useEffect(() => {
    mountedAuthProviders += 1;

    if (import.meta.env.DEV && mountedAuthProviders > 1) {
      console.warn('`AuthProvider` is mounted more than once; mount it a single time at the app root.');
    }

    return () => {
      mountedAuthProviders -= 1;
    };
  }, []);

  const authCallbacksValue = useMemo(() => {
    return {
      getRefreshToken,
      logoutMutationCallback (payload: { token: string }) {
        return logoutMutationFn(payload);
      },
      loginMutationCallback (payload: LoginRequest) {
        return loginMutationFn(payload);
      }
    };
  }, [logoutMutationFn, loginMutationFn, getRefreshToken]);

  const authConfigValue = useMemo(() => {
    return {
      tokenStorageMode: mode,
      tokenStorageKeys: {
        TOKEN_KEYNAME: keys.TOKEN_KEYNAME,
        R_TOKEN_KEYNAME: keys.R_TOKEN_KEYNAME,
        USER_KEYNAME: keys.USER_KEYNAME
      }
    };
  }, [mode, keys.TOKEN_KEYNAME, keys.R_TOKEN_KEYNAME, keys.USER_KEYNAME]);

  const hasStoredSession = useSyncExternalStore(subscribeToAuthStorage, () => {
    return mode === JWT_CACHE_STRATEGY.STORAGE_MODE
      ? Boolean(getFromStorage<string>(keys.TOKEN_KEYNAME, null))
      : Boolean(getFromStorage<TUser | null>(keys.USER_KEYNAME, null));
  });

  const authStateValue = useMemo(() => {
    return {
      hasStoredSession,
      getAuthUser: () => getFromStorage<TUser | null>(keys.USER_KEYNAME, null)
    };
  /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [hasStoredSession, keys.USER_KEYNAME]);

  return (
    <AuthConfigContext.Provider value={authConfigValue}>
      <AuthCallbacksContext.Provider value={authCallbacksValue}>
        <AuthStateContext.Provider value={authStateValue}>
          {children}
        </AuthStateContext.Provider>
      </AuthCallbacksContext.Provider>
    </AuthConfigContext.Provider>
  );
};

export default AuthProvider;
