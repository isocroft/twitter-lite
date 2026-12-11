import { useCallback, useSyncExternalStore } from 'react';

/**
 * @INFO: Shares ONE remote (worker) subscription per key between every component that reads it, and exposes it
 * to React through `useSyncExternalStore`. Used by both workers' hooks (live queries and realtime CRDT values).
 */
type Entry<V> = {
  value: V | undefined;
  listeners: Set<() => void>;
  stop: (() => void) | null;
  starting: boolean;
  closeTimer: ReturnType<typeof setTimeout> | undefined;
};

export type RemoteSubscribe<K, V> = (key: K, onValue: (value: V) => void) => Promise<() => void>;

const CLOSE_DELAY_MS = 1_000;

export class KeyedSubscriptionStore<K, V> {
  private readonly entries = new Map<string, Entry<V>>();

  constructor(private readonly remoteSubscribe: RemoteSubscribe<K, V>) {}

  static hash(key: unknown): string {
    return JSON.stringify(key);
  }

  getSnapshot(hash: string): V | undefined {
    return this.entries.get(hash)?.value;
  }

  subscribe(hash: string, key: K, listener: () => void): () => void {
    let entry = this.entries.get(hash);
    if (!entry) {
      entry = { value: undefined, listeners: new Set(), stop: null, starting: false, closeTimer: undefined };
      this.entries.set(hash, entry);
    }

    clearTimeout(entry.closeTimer);
    entry.listeners.add(listener);

    if (!entry.stop && !entry.starting) {
      entry.starting = true;
      const current = entry;
      this.remoteSubscribe(key, (value) => {
        current.value = value;
        current.listeners.forEach((notify) => notify());
      }).then((stop) => {
        current.starting = false;
        if (current.listeners.size === 0 && this.entries.get(hash) !== current) {
          stop();
        } else {
          current.stop = stop;
        }
      }).catch((error) => {
        current.starting = false;
        console.error('subscription failed', key, error);
      });
    }

    return () => {
      const current = this.entries.get(hash);
      if (!current) return;
      current.listeners.delete(listener);
      if (current.listeners.size === 0) {
        /* @INFO: keep it briefly so quick unmount/remount (route changes, StrictMode) doesn't re-subscribe */
        current.closeTimer = setTimeout(() => {
          if (current.listeners.size === 0) {
            current.stop?.();
            this.entries.delete(hash);
          }
        }, CLOSE_DELAY_MS);
      }
    };
  }

  /** Drops every subscription (e.g. on logout) */
  reset() {
    this.entries.forEach((entry) => {
      clearTimeout(entry.closeTimer);
      entry.stop?.();
    });
    this.entries.clear();
  }
}

export function useKeyedSubscription<K, V>(store: KeyedSubscriptionStore<K, V>, key: K | null): V | undefined {
  const hash = key === null ? '' : KeyedSubscriptionStore.hash(key);

  const subscribe = useCallback(
    (listener: () => void) => (key === null ? () => {} : store.subscribe(hash, key, listener)),
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
    [store, hash]
  );
  const getSnapshot = useCallback(() => (key === null ? undefined : store.getSnapshot(hash)), [store, hash, key]);

  return useSyncExternalStore(subscribe, getSnapshot);
}
