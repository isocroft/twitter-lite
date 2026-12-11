/// <reference lib="webworker" />
/**
 * @INFO: Live-query (read side) worker, driven from the UI thread via Comlink.
 * Posts/communities/users are READ here - through Zero (WebSocket to zero-cache) when a cache URL is configured,
 * otherwise from the local IndexedDB source. WRITES never happen here: they go over HTTP (TanStack Query
 * mutations) and are reflected back (`ingest()` locally, or zero-cache's sync).
 */
import * as Comlink from 'comlink';

import { LocalLiveQuerySource } from '../sources/localSource';
import { ZeroLiveQuerySource } from '../sources/zeroSource';

import type { LiveQuery, LiveQueryInitConfig, LiveQuerySource, LocalChange } from '../types';

type Subscription = { query: LiveQuery; callback: (result: unknown) => void; stop: () => void };

let source: LiveQuerySource = new LocalLiveQuerySource();
let sourceKey = 'local';
const subscriptions = new Map<number, Subscription>();
let nextId = 1;

/** Swaps the source (e.g. local -> Zero after login) and moves every open subscription over */
function switchSource(next: LiveQuerySource, key: string) {
  if (key === sourceKey) {
    next.close();
    return;
  }

  subscriptions.forEach((subscription) => subscription.stop());
  source.close();
  source = next;
  sourceKey = key;
  subscriptions.forEach((subscription) => {
    subscription.stop = source.subscribe(subscription.query, subscription.callback);
  });
}

const api = {
  init(config: LiveQueryInitConfig): 'local' | 'zero' {
    if (config.zeroCacheUrl && config.userId) {
      const key = `zero|${config.zeroCacheUrl}|${config.userId}|${config.authToken ?? ''}`;
      if (key !== sourceKey) {
        switchSource(new ZeroLiveQuerySource({
          cacheUrl: config.zeroCacheUrl,
          userId: config.userId,
          authToken: config.authToken,
        }), key);
      }
    } else if (sourceKey !== 'local') {
      switchSource(new LocalLiveQuerySource(), "local");
    }
    return source.kind;
  },

  subscribe(query: LiveQuery, callback: (result: unknown) => void): number {
    const id = nextId;
    nextId += 1;
    const subscription: Subscription = { query, callback, stop: () => {} };
    subscription.stop = source.subscribe(query, callback);
    subscriptions.set(id, subscription);
    return id;
  },

  unsubscribe(id: number) {
    subscriptions.get(id)?.stop();
    subscriptions.delete(id);
  },

  run(query: LiveQuery): Promise<unknown> {
    return source.run(query);
  },

  ingest(change: LocalChange): Promise<void> {
    return source.ingest(change);
  },
};

export type LiveQueryWorkerApi = typeof api;

Comlink.expose(api);
