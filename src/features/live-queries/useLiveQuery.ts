import { useMemo } from 'react';

import { liveQueryStore } from './client';
import { useKeyedSubscription } from '@/shared/lib/keyedSubscriptionStore';

import type { LiveQuery, LiveQueryResult } from './types';

/**
 * @INFO: Live query hook - subscribes (through the worker) and re-renders whenever the result changes.
 * Identical queries from different components share one worker subscription.
 * Pass `null` to skip (e.g. while a parameter isn't known yet).
 */
export function useLiveQuery<Q extends LiveQuery>(query: Q | null): { data: LiveQueryResult<Q> | undefined; isLoading: boolean } {
  const hash = query ? JSON.stringify(query) : '';
  /* eslint-disable-next-line react-hooks/exhaustive-deps */
  const stableQuery = useMemo(() => query, [hash]);
  const data = useKeyedSubscription(liveQueryStore, stableQuery) as LiveQueryResult<Q> | undefined;

  return { data, isLoading: query !== null && data === undefined };
}
