import * as Y from 'yjs';

type Entry<T> = { k: string; v: T };

let tagCounter = 0;

/**
 * @INFO: Observed-Remove Set built on a Y.Map.
 *
 * `add(key)` stores a NEW unique tag for the element; `remove(key)` deletes only the tags this replica has
 * observed. So when one peer removes an element while another concurrently adds it again, the fresh tag
 * survives ("add wins") - the defining OR-Set behaviour, unlike a plain last-writer-wins map.
 */
export class ORSet<T> {
  constructor(private readonly map: Y.Map<Entry<T>>, private readonly replicaId: string) {}

  static in<T>(doc: Y.Doc, name: string, replicaId: string): ORSet<T> {
    return new ORSet<T>(doc.getMap<Entry<T>>(name), replicaId);
  }

  add(key: string, value: T): void {
    tagCounter += 1;
    const tag = `${key}\u0000${this.replicaId}:${Date.now().toString(36)}:${tagCounter.toString(36)}`;
    this.map.set(tag, { k: key, v: value });
  }

  remove(key: string): void {
    const observedTags: string[] = [];
    this.map.forEach((entry, tag) => {
      if (entry.k === key) {
        observedTags.push(tag);
      }
    });
    observedTags.forEach((tag) => this.map.delete(tag));
  }

  has(key: string): boolean {
    for (const entry of this.map.values()) {
      if (entry.k === key) {
        return true;
      }
    }
    return false;
  }

  /** One value per element key (if an element was added concurrently twice, either copy is returned) */
  values(): T[] {
    const byKey = new Map<string, T>();
    this.map.forEach((entry) => {
      if (!byKey.has(entry.k)) {
        byKey.set(entry.k, entry.v);
      }
    });
    return [...byKey.values()];
  }

  keys(): string[] {
    const keys = new Set<string>();
    this.map.forEach((entry) => keys.add(entry.k));
    return [...keys];
  }

  get size(): number {
    return this.keys().length;
  }
}
