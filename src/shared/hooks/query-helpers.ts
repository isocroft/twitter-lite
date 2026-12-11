import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useHistory } from "react-router-dom";

import { useEffectCallback, useEffectMemo, useIsFirstRender } from "react-busser";

import type { FetchQueryOptions, InvalidateQueryFilters, UseMutationOptions, UseQueryOptions } from "@tanstack/react-query";

type TypeSafeQueryKey<TQueryFnData> = UseQueryOptions<TQueryFnData>["queryKey"];
type TypeSafeMutationKey = NonNullable<UseMutationOptions["mutationKey"]>;

type ReactQueryCacheOptions<TQFnData> = {
  noRenderOnWrite?: boolean;
  queryKey: TypeSafeQueryKey<TQFnData>;
};

/** @INFO: A usable query key is a NON-EMPTY array (`null`, objects and `[]` are rejected) */
const isValidQueryKey = (queryKey: unknown): queryKey is readonly unknown[] => {
  return Array.isArray(queryKey) && queryKey.length > 0;
};

/**
 * @INFO: Deterministic string for a query key (object keys are sorted), so equal keys always map to the
 * same cache entry no matter which array instance was passed in.
 */
const toCacheKey = (queryKey: readonly unknown[]): string => {
  return JSON.stringify(queryKey, (_, value) => {
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      return Object.keys(value).sort().reduce<Record<string, unknown>>((sorted, key) => {
        sorted[key] = (value as Record<string, unknown>)[key];
        return sorted;
      }, {});
    }
    return value;
  });
};

/**
 * @INFO: Resolves with the promise's value, or with `undefined` once `timeoutMs` has passed (whichever is first).
 * The promise keeps running in the background; it is never rejected by the timeout.
 */
export const waitForPromise = <T>(promise: Promise<T>, timeoutMs: number): Promise<T | undefined> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((resolve) => {
    timer = setTimeout(resolve, timeoutMs, undefined);
  });

  return Promise.race([promise, timeout]).finally(() => {
    clearTimeout(timer);
  });
};

export function useReactQueryCache<D = unknown, E = unknown>(
    { noRenderOnWrite = false, queryKey }: ReactQueryCacheOptions<D>,
    initial?: D
  ) {
    const queryNoRerenderCache = React.useState(() => new Map<string, D>())[0];
    const queryClient = useQueryClient();
    const queryCache = queryClient.getQueryCache();
    const initialRef = React.useRef<D | undefined>(initial);

    React.useEffect(() => {
      initialRef.current = initial;
    });

    if (!isValidQueryKey(queryKey)) {
      throw new Error("`queryKey` missing for `useReactQueryCache(..)` hook");
    }

    const ownCacheKey = toCacheKey(queryKey);

    return React.useMemo(() => {
      /**
       * @INFO: Reads the no-render cache; the hook's own key falls back to `initial` (no writes during render).
       */
      const readNoRenderCache = (cacheKey: string): D | undefined => {
        const cached = queryNoRerenderCache.get(cacheKey) || undefined;

        if (cached) {
          return cached;
        }

        return cacheKey === ownCacheKey && initialRef.current ? initialRef.current : undefined;
      };

      return {
        fetchQueryCacheData(
          queryKey: NonNullable<TypeSafeQueryKey<D>>
        ): D | undefined {
          let hasEntry = false;

          if (noRenderOnWrite && isValidQueryKey(queryKey)) {
            const cacheKey = toCacheKey(queryKey);
            hasEntry = queryNoRerenderCache.has(cacheKey) || (cacheKey === ownCacheKey && Boolean(initialRef.current));
          }

          if (!isValidQueryKey(queryKey)) {
            console.error("`queryKey` missing for `fetchQueryCacheData(...)` call via `useReactQueryCache(..)` hook");
            return undefined;
          }

          if (noRenderOnWrite && !hasEntry) {
            return undefined;
          }

          return noRenderOnWrite
            ? readNoRenderCache(toCacheKey(queryKey))
            : (queryClient.getQueryData(queryKey) as D);
        },
        cancelOngoingQueries(queryKey: TypeSafeQueryKey<D>): Promise<void> {
          if (!isValidQueryKey(queryKey)) {
            return Promise.reject(new Error("`queryKey` must be a non-empty array to cancel queries"));
          }

          return queryClient.cancelQueries({ queryKey });
        },
        isCurrentlyMutating(mutationKey: TypeSafeMutationKey): number {
          return typeof queryClient.isMutating === "function"
            ? queryClient.isMutating({ mutationKey })
            : 0;
        },
        isCurrentlyFetching(queryKey: TypeSafeQueryKey<D>): number {
          if (!isValidQueryKey(queryKey)) {
            return 0;
          }

          return typeof queryClient.isFetching === "function"
            ? queryClient.isFetching({ queryKey })
            : 0;
        },
        removeQueryCacheData(
          queryKey: NonNullable<TypeSafeQueryKey<D>>
        ): boolean {
          if (!isValidQueryKey(queryKey)) {
            return false;
          }

          if (noRenderOnWrite) {
            return queryNoRerenderCache.delete(toCacheKey(queryKey));
          }

          /* @INFO: `removeQueries` doesn't throw; it is a no-op when nothing matches */
          queryClient.removeQueries({ queryKey, exact: true });
          return true;
        },
        updateQueryCacheData(
          queryKey: NonNullable<TypeSafeQueryKey<D>>,
          callback = (oldData: D | undefined) => oldData
        ): D | undefined {
          if (typeof callback !== "function" || !isValidQueryKey(queryKey)) {
            return undefined;
          }

          if (noRenderOnWrite) {
            const cacheKey = toCacheKey(queryKey);

            queryNoRerenderCache.set(
              cacheKey,
              callback(readNoRenderCache(cacheKey)) as NonNullable<D>
            );

            return queryNoRerenderCache.get(cacheKey);
          }

          return queryClient.setQueryData<D | undefined>(
            queryKey,
            callback as (oldData: D | undefined) => NonNullable<D>
          );
        },
        forceUpdateQueryCacheData(
          queryKey: NonNullable<TypeSafeQueryKey<D>>,
          data: D
        ): D | undefined {
          if (!isValidQueryKey(queryKey)) {
            return data;
          }

          if (!data || typeof data === "function") {
            return undefined;
          }

          return queryClient.setQueryData<D | undefined>(queryKey, data);
        },
        invalidateQueryCache(
          queryKey: TypeSafeQueryKey<D>,
          exact = false
        ): Promise<void> {
          if (!isValidQueryKey(queryKey)) {
            return Promise.reject(new Error("`queryKey` must be a non-empty array to invalidate queries"));
          }

          return queryClient.invalidateQueries({ queryKey, exact });
        },
        invalidateQueryCacheWithPredicate(
          predicate: InvalidateQueryFilters["predicate"]
        ): Promise<void> {
          return queryClient.invalidateQueries({ predicate });
        },
        getDataFromCache(
          queryKey: NonNullable<TypeSafeQueryKey<D>>,
        ): D | undefined {
          if (!isValidQueryKey(queryKey)) {
            return undefined;
          }

          if (!noRenderOnWrite) {
            const query = queryCache.find<D, E>({ queryKey });
            return query?.state?.data || initialRef.current;
          }

          return readNoRenderCache(toCacheKey(queryKey));
        },
      } as const;
    }, [queryClient, queryCache, queryNoRerenderCache, noRenderOnWrite, ownCacheKey]);
};

/* ------------------------------------------------------------------ */
/* Route prefetching                                                   */
/* ------------------------------------------------------------------ */

const PREFETCH_TIMEOUT_MS = 800;

const isExternalUrl = (urlOrPathname: string) => /^https?:\/\//i.test(urlOrPathname)
  && new URL(urlOrPathname).origin !== window.location.origin;

/** @INFO: Keeps `?search` and `#hash`, and turns same-origin absolute URLs into router paths */
const toRouterPath = (urlOrPathname: string) => {
  const url = new URL(urlOrPathname || "/", window.location.origin);
  return `${url.pathname}${url.search}${url.hash}`;
};

export const useRouteQueryPrefetch = ({
  queryOptions,
  prefetchOnMount = false,
  cacheAndPersist = false,
  prefetchTimeoutMs = PREFETCH_TIMEOUT_MS
}: {
  queryOptions: FetchQueryOptions,
  prefetchOnMount?: boolean,
  cacheAndPersist?: boolean,
  prefetchTimeoutMs?: number
}) => {
  const history = useHistory();
  const queryClient = useQueryClient();
  /* @INFO: React 18 transitions can't track async work, so pending state is tracked explicitly */
  const [isPending, setIsPending] = React.useState(false);
  const isPendingRef = React.useRef(false);
  const isFirstRender = useIsFirstRender();

  React.useEffect(() => {
    if (isFirstRender && prefetchOnMount) {
      /* @HINT:  Prefetch in background just after component mount */
      if (!cacheAndPersist) {
        queryClient.prefetchQuery(queryOptions).catch((error) => {
          console.error("`useRouteQueryPrefetch()` cacheAndPerist flag is false and could not store fetched data", error);
        });
      } else {
        /* @CHECK: https://tanstack.com/query/latest/docs/reference/QueryClient#queryclientensurequerydata */
        queryClient.ensureQueryData(queryOptions).catch((error) => {
          console.error("`useRouteQueryPrefetch()` cacheAndPerist flag is true and could not store fetched data", error);
        });
      }
    }
  /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [prefetchOnMount, cacheAndPersist, isFirstRender]);

  const handlePathNavigation = async (urlOrPathname: string) => {
    /* @HINT: Prefetch during route navigation (skipped when the data is already cached) */
    if (queryClient.getQueryData(queryOptions.queryKey) === undefined) {
      await waitForPromise(queryClient.prefetchQuery(queryOptions), prefetchTimeoutMs);
    }

    if (isExternalUrl(urlOrPathname)) {
      window.location.assign(urlOrPathname);
      return;
    }

    React.startTransition(() => {
      history.push(toRouterPath(urlOrPathname));
    });
  };

  const runNavigation = (urlOrPathname: string) => {
    if (isPendingRef.current) {
      return;
    }

    isPendingRef.current = true;
    setIsPending(true);

    handlePathNavigation(urlOrPathname).finally(() => {
      isPendingRef.current = false;
      setIsPending(false);
    });
  };

  /* @INFO: Stable identities that always call the latest closure (so a changing `queryOptions` is never stale) */
  const onRouteNavigation = useEffectCallback((e: React.MouseEvent<HTMLElement>) => {
    e.preventDefault();

    if (isPendingRef.current) {
      e.stopPropagation();
      return;
    }

    runNavigation(e.currentTarget.getAttribute('data-href') || "/");
  }, { immutableRef: true });

  const navigateToRoute = useEffectCallback((urlOrPathname: string) => {
    runNavigation(urlOrPathname);
  }, { immutableRef: true });

  return React.useMemo(() => ({
    isRoutePrefetching: isPending,
    onRouteNavigation: onRouteNavigation as (e: React.MouseEvent<HTMLElement>) => void,
    navigateToRoute: navigateToRoute as (urlOrPathname: string) => void
  } as const), [isPending, onRouteNavigation, navigateToRoute]);
};

/* ------------------------------------------------------------------ */
/* Optimistic mutations                                                */
/* ------------------------------------------------------------------ */

interface OptimisticProps<
  TData = unknown,
  TError = unknown,
  TVariables = void,
  TQueryFnData = unknown
> extends Omit<UseMutationOptions<TData, TError, TVariables, () => void>, "onError" | "onMutate" | "onSettled"> {
  /**
   * @NOTE:
   *
   * The mutation context is omitted in the params here
   * because rollback of data snapshot is done
   * automatically in the error callback.
   */
  onError?: (error: TError, variables: TVariables) => void;
  queryKey: TypeSafeQueryKey<TQueryFnData>;
  updaterFn?: (variables: TVariables, input: TQueryFnData | undefined) => TQueryFnData | undefined;
  noRerenderOnWrite?: boolean;
  queryCacheData?: TQueryFnData | undefined;
}

export const useOptimisticMutation = <
  TData = unknown,
  TError = unknown,
  TVariables = void,
  TQueryFnData = unknown
>({
  queryKey,
  updaterFn,
  onError,
  mutationKey,
  queryCacheData = undefined,
  noRerenderOnWrite = false,
  ...props
}: OptimisticProps<TData, TError, TVariables, TQueryFnData>) => {
  const {
      updateQueryCacheData,
      fetchQueryCacheData,
      removeQueryCacheData,
      invalidateQueryCache,
      cancelOngoingQueries,
      isCurrentlyMutating,
    } = useReactQueryCache<TQueryFnData, TError>(
    { noRenderOnWrite: noRerenderOnWrite, queryKey },
    queryCacheData
  );

  const mutationKeyHash = mutationKey ? toCacheKey(mutationKey) : "";
  const computedMutationKey = useEffectMemo(
    () => (mutationKey ? [...mutationKey] : []),
    [mutationKeyHash]
  ) as unknown[];

  return useMutation({
    ...props,
    mutationKey: computedMutationKey.length > 0 ? computedMutationKey : undefined,
    onMutate: async (variables) => {
      await cancelOngoingQueries(queryKey);

      /* @INFO: Only data actually in the cache is a snapshot; `initial` is not (nothing to restore to) */
      const snapshotResult = fetchQueryCacheData(queryKey as NonNullable<typeof queryKey>);
      const hadSnapshot = snapshotResult !== undefined;

      if (typeof updaterFn === "function") {
        updateQueryCacheData(queryKey as NonNullable<typeof queryKey>, (oldData) => updaterFn(variables, oldData));
      }

      /* @INFO: Rollback works in both cache modes and restores falsy values too */
      return () => {
        if (hadSnapshot) {
          updateQueryCacheData(queryKey as NonNullable<typeof queryKey>, () => snapshotResult);
        } else {
          removeQueryCacheData(queryKey as NonNullable<typeof queryKey>);
        }
      };
    },
    onError: (error, variables, rollback) => {
      if (typeof rollback === "function") {
        rollback();
      }

      if (typeof onError === "function") {
        onError(error, variables);
      }
    },
    onSettled: async () => {
      /*
       * @INFO: With a mutation key, only the last settling mutation for that key invalidates (avoids refetch storms).
       * Without one, there is no way to group mutations, so always invalidate.
       */
      const isLastOfItsKind = computedMutationKey.length === 0
        || isCurrentlyMutating(computedMutationKey) <= 1;

      if (isLastOfItsKind) {
        await invalidateQueryCache(queryKey);
      }
    }
  });
};
