import * as Comlink from 'comlink';

import { KeyedSubscriptionStore } from '@/shared/lib/keyedSubscriptionStore';

import type { LiveQueryWorkerApi } from './worker/liveQuery.worker';
import type { LiveQuery, LiveQueryResult, LocalChange } from './types';

let remote: Comlink.Remote<LiveQueryWorkerApi> | null = null;

export function liveQueryWorker(): Comlink.Remote<LiveQueryWorkerApi> {
  if (!remote) {
    const worker = new Worker(new URL('./worker/liveQuery.worker.ts', import.meta.url), {
      type: 'module',
      name: 'twitter-lite-live-queries',
    });
    remote = Comlink.wrap<LiveQueryWorkerApi>(worker);
  }
  return remote;
}

export const liveQueryStore = new KeyedSubscriptionStore<LiveQuery, unknown>(async (query, onResult) => {
  const api = liveQueryWorker();
  const id = await api.subscribe(query, Comlink.proxy(onResult));
  return () => {
    void api.unsubscribe(id);
  };
});

/** One-shot read (no subscription) */
export function runLiveQuery<Q extends LiveQuery>(query: Q): Promise<LiveQueryResult<Q>> {
  return liveQueryWorker().run(query) as Promise<LiveQueryResult<Q>>;
}

/** Feeds a successful HTTP write to the read side (no-op for Zero, which syncs it from the server) */
export function ingestLocalChange(change: LocalChange): Promise<void> {
  return liveQueryWorker().ingest(change);
}
