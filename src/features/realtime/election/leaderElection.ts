/**
 * @INFO: Leader election + mesh policy for an ever-growing set of peers (pure functions, unit-testable).
 *
 * Peer ids are ULIDs, which sort by creation time. The leader is the OLDEST live peer (smallest id):
 * - every peer computes the same answer from the same presence list (no extra voting round),
 * - a newcomer never takes over from an existing leader (stable leadership as the mesh grows),
 * - when the leader leaves or stops heartbeating, the next-oldest peer takes over automatically.
 *
 * The leader is the single "gateway": the only peer that keeps the upstream backend WebSocket open
 * (so N tabs/devices don't each hold a connection), and the peer everyone keeps a direct connection to.
 */

export type PeerRecord = {
  peerId: string;
  userId: string;
  lastSeen: number;
  /** user ids this peer shares direct-message channels with */
  sharesWith: string[];
};

export const PRESENCE_INTERVAL_MS = 3_000;
export const PEER_TIMEOUT_MS = 10_000;
export const MAX_DIRECT_CONNECTIONS = 6;

export function electLeader(livePeerIds: Iterable<string>): string | null {
  let leader: string | null = null;
  for (const peerId of livePeerIds) {
    if (leader === null || peerId < leader) {
      leader = peerId;
    }
  }
  return leader;
}

/** Peers that stopped heartbeating */
export function findStalePeers(peers: Iterable<PeerRecord>, now: number, timeoutMs = PEER_TIMEOUT_MS): string[] {
  const stale: string[] = [];
  for (const peer of peers) {
    if (now - peer.lastSeen > timeoutMs) {
      stale.push(peer.peerId);
    }
  }
  return stale;
}

/** Avoids "glare" (both sides sending an offer): the smaller id always makes the offer */
export function isInitiator(selfPeerId: string, otherPeerId: string): boolean {
  return selfPeerId < otherPeerId;
}

/**
 * Which peers this peer should hold a direct RTCDataChannel with.
 * A full mesh doesn't scale, so connections are capped; updates still reach everyone because every peer
 * re-broadcasts what it receives (gossip). Priority:
 *   1. the leader (everyone stays one hop from the gateway),
 *   2. peers of users we have direct-message conversations with (DM docs are only synced directly),
 *   3. other peers of the same user (multiple tabs/devices),
 *   4. the remaining peers, oldest first.
 */
export function choosePeersToConnect(options: {
  selfPeerId: string;
  selfUserId: string;
  selfSharesWith: string[];
  peers: PeerRecord[];
  leaderPeerId: string | null;
  max?: number;
}): string[] {
  const { selfPeerId, selfUserId, selfSharesWith, peers, leaderPeerId, max = MAX_DIRECT_CONNECTIONS } = options;
  const dmPartners = new Set(selfSharesWith);

  const rank = (peer: PeerRecord) => {
    if (peer.peerId === leaderPeerId) return 0;
    if (dmPartners.has(peer.userId) || peer.sharesWith.includes(selfUserId)) return 1;
    if (peer.userId === selfUserId) return 2;
    return 3;
  };

  return peers
    .filter((peer) => peer.peerId !== selfPeerId)
    .sort((a, b) => rank(a) - rank(b) || (a.peerId < b.peerId ? -1 : 1))
    .slice(0, max)
    .map((peer) => peer.peerId);
}
