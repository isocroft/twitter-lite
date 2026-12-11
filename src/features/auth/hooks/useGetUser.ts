import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import $axios from '@/shared/api/axiosPoweredClient';
import { Endpoints } from '@/shared/api/endpoints';

import type { UseQueryOptions } from '@tanstack/react-query';
import type { AxiosError } from '@/shared/api/axiosPoweredClient';
import type { TUser, TServerResponse } from '@/shared/types/models';
import type { JwtCacheStrategy } from '@/shared/config/constants';

import { JWT_CACHE_STRATEGY, QueryKey, THREE_MINUTES, TWO_MINUTES } from '@/shared/config/constants';
import { useBrowserStorage, useEffectCallback } from 'react-busser';
import { useReactQueryCache } from '@/shared/hooks/query-helpers';
import { notifyAuthStorageChange, subscribeToAuthStorage } from './auth-helpers';

/** @INFO: Module-level constant so the key is the same instance everywhere it is used */
export const USER_QUERY_KEY = [QueryKey.UserProfile] as const;

/**
 * @INFO: `/users/me` may answer with the `TServerResponse` envelope (`{ data: TUser }`) or a bare `TUser`;
 * both shapes are handled here in one place.
 */
const extractUser = (body: unknown): TUser | null => {
  if (typeof body !== "object" || body === null) {
    return null;
  }

  const envelopeData = (body as { data?: unknown }).data;
  const candidate = typeof envelopeData === "object" && envelopeData !== null ? envelopeData : body;

  return typeof (candidate as Partial<TUser>).id === "string" ? (candidate as TUser) : null;
};

export function getBackOfficeUserQueryOptions <R>(callback: ((payload: TUser | null) => R)) {
  return {
    queryKey: USER_QUERY_KEY,
    queryFn: async (): Promise<R> => {
      try {
        const response = await $axios.get<TServerResponse<TUser> | TUser>(Endpoints.me);

        if (response && response.status === 200) {
          if (typeof callback === "function") {
            return callback(extractUser(response.data));
          }
          throw new Error("user profile request is successful but callback is not a function");
        }
      } catch (error) {
        const $error = error instanceof Error ? error : new Error(String(error));
        if (import.meta.env.DEV) {
          console.error($error.message);
        }
        /* @INFO: rethrow so the query really enters its error state (`isError`, `isRefetchError`, `throwOnError`) */
        throw error;
      }
      return callback(null);
    },
  }
};

export const useGetUser = ({ networkMode, keys, mode = JWT_CACHE_STRATEGY.STORAGE_MODE }: {
  networkMode: UseQueryOptions['networkMode'],
  keys: {
    TOKEN_KEYNAME: string,
    USER_KEYNAME: string
  },
  mode?: JwtCacheStrategy,
  hash: number
}) => {
  const queryClient = useQueryClient();
  const { getFromStorage, setToStorage, clearFromStorage } = useBrowserStorage({ storageType: "local" });
  /* @INFO: reactive (same tab via the auth-storage event, other tabs via the `storage` event) instead of read-once-per-render */
  const hasTokenInStorage = useSyncExternalStore(
    subscribeToAuthStorage,
    () => Boolean(getFromStorage<string>(keys.TOKEN_KEYNAME, null))
  );
  /* @INFO: in cookie mode the token is not readable from JS, so the check is always allowed to run */
  const hasAuthSession = mode === JWT_CACHE_STRATEGY.COOKIE_MODE ? true : hasTokenInStorage;
  const lastAuthUserRefetchTime = useRef<number>(0);

  /* @INFO: the single place where the user entry in storage is written/removed */
  const setAuthUser = (data: TUser | null) => {
    if (data === null) {
      clearFromStorage(keys.USER_KEYNAME);
    } else {
      setToStorage(keys.USER_KEYNAME, data);
    }
    notifyAuthStorageChange();
  };
  const clearAuthUser = () => {
    clearFromStorage(keys.USER_KEYNAME);
    notifyAuthStorageChange();
  };
  const getAuthUser = () => {
    return getFromStorage<TUser | null>(keys.USER_KEYNAME, null);
  };

  const userQueryOptions = getBackOfficeUserQueryOptions((user) => {
    if (user !== null) {
      setAuthUser(user);
      return true;
    }
    return false;
  });

  const { refetch, fetchStatus, isFetching, data, ...rest } = useQuery({
    ...userQueryOptions,
    queryFn: async () => {
      try {
        return await userQueryOptions.queryFn();
      } finally {
        /* @INFO: record every attempt (also failures) so failed checks cannot be retried in a tight loop */
        lastAuthUserRefetchTime.current = hasAuthSession ? Date.now() : 0;
      }
    },
    initialData: false,
    /* @INFO: without this, `initialData` counts as fresh data for `staleTime` and the first fetch is skipped */
    initialDataUpdatedAt: 0,
    enabled: hasAuthSession,
    refetchOnWindowFocus: false,
    retry: (failureCount, error) => {
      const status = (error as AxiosError)?.response?.status;
      const isClientError = typeof status === "number" && status >= 400 && status < 500;
      return !isClientError && failureCount < 2;
    },
    staleTime: TWO_MINUTES,
    gcTime: THREE_MINUTES,
    networkMode
  });
  const { updateQueryCacheData, isCurrentlyFetching, getDataFromCache } = useReactQueryCache<boolean>({
    noRenderOnWrite: true,
    queryKey: USER_QUERY_KEY
  }, false);

  /* @INFO: when the session goes away (logout / token removed) drop every cached "authenticated" answer */
  useEffect(() => {
    if (!hasAuthSession) {
      lastAuthUserRefetchTime.current = 0;
      updateQueryCacheData(USER_QUERY_KEY, () => false);
      queryClient.removeQueries({ queryKey: USER_QUERY_KEY, exact: true });
    }
  }, [hasAuthSession, queryClient, updateQueryCacheData]);

  const checkIfAuthValid = (): Promise<{ data: boolean }> => {
    if (!hasAuthSession) {
      return Promise.resolve({ data: false });
    }

    const cachedAuthState = getDataFromCache(USER_QUERY_KEY);
    const currentAuthState = typeof cachedAuthState === "undefined" ? Boolean(data) : cachedAuthState;

    if (fetchStatus === "fetching" || isCurrentlyFetching(USER_QUERY_KEY) === 1) {
      return Promise.resolve({ data: currentAuthState });
    }

    const now = Date.now();
    const canRefetch = now - lastAuthUserRefetchTime.current >= THREE_MINUTES;

    if (canRefetch) {
      return refetch({ throwOnError: true }).then((result) => {
        updateQueryCacheData(USER_QUERY_KEY, () => result.data);
        return { data: typeof result.data === "undefined" ? false : result.data };
      });
    }

    /* @INFO: checked recently, so answer with the cached auth state instead of rejecting */
    return Promise.resolve({ data: currentAuthState });
  };
  const checkIfUserAuthValid = useEffectCallback(checkIfAuthValid, { immutableRef: true }) as typeof checkIfAuthValid;

  /* @NOTE: `isInitialLoading` which was added in tanstack react-query v4.x.x is now currently deprecated in tanstack react-query v5.x.x */
  /* @CHECK: https://tanstack.com/query/latest/docs/framework/react/reference/useQuery */

  return {
    checkIfUserAuthValid,
    setAuthUser,
    getAuthUser,
    clearAuthUser,
    ...rest,
    /* @INFO: authenticated only while a session exists; a stale cached `true` can never outlive the token */
    data: hasAuthSession ? Boolean(data) : false,
    /* @INFO: Recreating `isInitialLoading` (since deprecated from package): `true` while the user check is in flight.
       `isPending` is not used because `initialData` keeps the query out of the pending state. */
    isInitialLoading: isFetching
  };
};
