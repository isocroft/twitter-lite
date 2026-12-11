import { useRealtimeValue } from '@/features/realtime/hooks/useRealtimeValue';

const shortId = (peerId: string) => peerId.slice(-6);

/** Shows the peer-to-peer mesh: who leads, how many peers are known and connected */
export function MeshStatusCard() {
  const mesh = useRealtimeValue({ type: 'mesh' });
  if (!mesh || !mesh.selfPeerId) return null;

  return (
    <section className="insights-card mesh-card" aria-labelledby="insights-mesh">
      <h2 className="insights-title" id="insights-mesh">Live sync</h2>
      <dl className="mesh-stats">
        <div><dt>This tab</dt><dd>peer …{shortId(mesh.selfPeerId)}{mesh.isLeader ? ' (leader)' : ''}</dd></div>
        <div><dt>Leader</dt><dd>{mesh.leaderPeerId ? `…${shortId(mesh.leaderPeerId)}` : '—'}</dd></div>
        <div><dt>Peers known</dt><dd>{mesh.knownPeerCount}</dd></div>
        <div><dt>Direct connections</dt><dd>{mesh.connectedPeerIds.length}</dd></div>
        <div><dt>Signaling</dt><dd>{mesh.signaling === 'websocket' ? 'WebSocket' : 'This browser only'}</dd></div>
      </dl>
    </section>
  );
}
