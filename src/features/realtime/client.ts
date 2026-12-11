import * as Comlink from 'comlink';

import { KeyedSubscriptionStore } from '@/shared/lib/keyedSubscriptionStore';

import type { SyncWorkerApi } from './worker/sync.worker';
import type { RealtimeKey } from './types';

/** @INFO: One sync worker per tab, created lazily on first use */
let remote: Comlink.Remote<SyncWorkerApi> | null = null;

export function realtimeWorker(): Comlink.Remote<SyncWorkerApi> {
  if (!remote) {
    const worker = new Worker(new URL('./worker/sync.worker.ts', import.meta.url), {
      type: 'module',
      name: 'twitter-lite-sync',
    });
    remote = Comlink.wrap<SyncWorkerApi>(worker);
  }
  return remote;
}

export const realtimeStore = new KeyedSubscriptionStore<RealtimeKey, unknown>(async (key, onValue) => {
  const api = realtimeWorker();
  const id = await api.subscribe(key, Comlink.proxy(onValue));
  return () => {
    void api.unsubscribe(id);
  };
});
