import * as Y from 'yjs';

/**
 * @INFO: PN-Counter (positive-negative counter) built on a Y.Map.
 *
 * Every replica only ever writes its OWN two keys (`p:<replica>` and `n:<replica>`) and those values only grow,
 * so concurrent edits never overwrite each other and every peer converges on the same total:
 *   value = Σ p:* − Σ n:*
 * `replicaId` must be unique per running session (we use the peer id), never shared by two live tabs.
 */
export class PNCounter {
  constructor(private readonly map: Y.Map<number>, private readonly replicaId: string) {}

  static in(doc: Y.Doc, name: string, replicaId: string): PNCounter {
    return new PNCounter(doc.getMap<number>(name), replicaId);
  }

  value(): number {
    let positive = 0;
    let negative = 0;

    this.map.forEach((amount, key) => {
      if (key.startsWith('p:')) {
        positive += amount;
      } else if (key.startsWith('n:')) {
        negative += amount;
      }
    });

    return positive - negative;
  }

  increment(by = 1): void {
    if (by <= 0) return;
    const key = `p:${this.replicaId}`;
    this.map.set(key, (this.map.get(key) ?? 0) + by);
  }

  decrement(by = 1): void {
    if (by <= 0) return;
    const key = `n:${this.replicaId}`;
    this.map.set(key, (this.map.get(key) ?? 0) + by);
  }

  /** Brings the total back to `target` (e.g. 0 for "mark all as read") by adding to this replica's counters */
  settleAt(target = 0): void {
    const delta = this.value() - target;
    if (delta > 0) {
      this.decrement(delta);
    } else if (delta < 0) {
      this.increment(-delta);
    }
  }
}
