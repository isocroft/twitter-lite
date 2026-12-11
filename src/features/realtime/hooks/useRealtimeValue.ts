import { useMemo } from 'react';

import { realtimeStore } from '../client';
import { useKeyedSubscription } from '@/shared/lib/keyedSubscriptionStore';

import type { RealtimeKey, RealtimeValue } from '../types';

/**
 * @INFO: Live value from the CRDT layer (re-renders whenever a local or remote change alters it).
 * `undefined` until the worker has answered.
 */
export function useRealtimeValue<K extends RealtimeKey>(key: K | null): RealtimeValue<K> | undefined {
  const hash = key ? JSON.stringify(key) : '';
  /* eslint-disable-next-line react-hooks/exhaustive-deps */
  const stableKey = useMemo(() => key, [hash]);
  const value = useKeyedSubscription(realtimeStore, stableKey);
  return (value ?? undefined) as RealtimeValue<K> | undefined;
}
