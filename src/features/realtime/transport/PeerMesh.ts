import type { RtcSignalPayload } from '../types';

/**
 * @INFO: Thin WebRTC transport on the UI thread (RTCPeerConnection isn't available inside Web Workers).
 * 
 * It never looks inside the bytes: CRDT logic stays in the sync worker. Responsibilities:
 *   - create/close RTCPeerConnections when the worker asks ('connect-peer' / 'disconnect-peer'),
 *   - exchange SDP/ICE through the worker's signaling channel,
 *   - move Uint8Array frames over an ordered RTCDataChannel, chunking large ones
 *     (SCTP messages above ~64 KiB are not portable across browsers).
 */

type PeerConnection = {
  peerId: string;
  pc: RTCPeerConnection;
  channel: RTCDataChannel | null;
  pendingCandidates: RTCIceCandidateInit[];
  open: boolean;
  /* incoming chunk reassembly: messageId -> parts */
  partial: Map<number, { total: number; parts: Uint8Array[]; received: number }>;
};

type PeerMeshOptions = {
  iceServers: RTCIceServer[];
  sendSignal: (to: string, payload: RtcSignalPayload) => void;
  onOpen: (peerId: string) => void;
  onClose: (peerId: string) => void;
  onData: (peerId: string, bytes: Uint8Array) => void;
};

/* frame header: [type u8] 0 = whole message, 1 = chunk -> [messageId u32][index u16][total u16] */
const WHOLE = 0;
const CHUNK = 1;
const CHUNK_HEADER = 9;
const MAX_CHUNK_PAYLOAD = 16 * 1024;
const MAX_BUFFERED_BYTES = 4 * 1024 * 1024;

export class PeerMesh {
  private readonly peers = new Map<string, PeerConnection>();
  private nextMessageId = 1;

  constructor(private readonly options: PeerMeshOptions) {}

  connect(peerId: string, initiator: boolean) {
    const existing = this.peers.get(peerId);
    if (existing) return;

    const peer = this.createPeer(peerId);
    if (initiator) {
      this.attachChannel(peer, peer.pc.createDataChannel('crdt', { ordered: true }));
      void this.makeOffer(peer);
    }
    /* non-initiators wait for the initiator's offer (handled in `handleSignal`) */
  }

  disconnect(peerId: string) {
    const peer = this.peers.get(peerId);
    if (!peer) return;
    this.peers.delete(peerId);
    peer.channel?.close();
    peer.pc.close();
    if (peer.open) {
      peer.open = false;
      this.options.onClose(peerId);
    }
  }

  disconnectAll() {
    [...this.peers.keys()].forEach((peerId) => this.disconnect(peerId));
  }

  async handleSignal(from: string, payload: RtcSignalPayload) {
    let peer = this.peers.get(from);

    if (payload.kind === 'description') {
      const { description } = payload;

      if (description.type === 'offer') {
        /* @INFO: an offer may arrive before our own worker asked us to connect - accept it */
        if (!peer) {
          peer = this.createPeer(from);
        }
        await peer.pc.setRemoteDescription(description);
        await this.flushCandidates(peer);
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        this.options.sendSignal(from, { kind: 'description', description: peer.pc.localDescription!.toJSON() });
      } else if (description.type === 'answer' && peer) {
        await peer.pc.setRemoteDescription(description);
        await this.flushCandidates(peer);
      }
      return;
    }

    if (payload.kind === 'candidate' && peer) {
      if (peer.pc.remoteDescription) {
        await peer.pc.addIceCandidate(payload.candidate).catch(() => undefined);
      } else {
        peer.pendingCandidates.push(payload.candidate);
      }
    }
  }

  send(peerId: string, bytes: Uint8Array) {
    const peer = this.peers.get(peerId);
    const channel = peer?.channel;
    if (!peer || !channel || channel.readyState !== 'open') return;

    if (channel.bufferedAmount > MAX_BUFFERED_BYTES) {
      /* @INFO: the peer is too slow; dropping is safe because the next sync round (re-connect) catches up,
         but close the connection so that round actually happens */
      this.disconnect(peerId);
      return;
    }

    if (bytes.length + 1 <= MAX_CHUNK_PAYLOAD) {
      const frame = new Uint8Array(bytes.length + 1);
      frame[0] = WHOLE;
      frame.set(bytes, 1);
      channel.send(frame);
      return;
    }

    const messageId = this.nextMessageId;
    this.nextMessageId = (this.nextMessageId + 1) >>> 0;
    const total = Math.ceil(bytes.length / MAX_CHUNK_PAYLOAD);

    for (let index = 0; index < total; index += 1) {
      const part = bytes.subarray(index * MAX_CHUNK_PAYLOAD, (index + 1) * MAX_CHUNK_PAYLOAD);
      const frame = new Uint8Array(CHUNK_HEADER + part.length);
      const view = new DataView(frame.buffer);
      frame[0] = CHUNK;
      view.setUint32(1, messageId);
      view.setUint16(5, index);
      view.setUint16(7, total);
      frame.set(part, CHUNK_HEADER);
      channel.send(frame);
    }
  }

  connectedPeerIds(): string[] {
    return [...this.peers.values()].filter((peer) => peer.open).map((peer) => peer.peerId);
  }

  /* ------------------------------------------------------------ */

  private createPeer(peerId: string): PeerConnection {
    const pc = new RTCPeerConnection({ iceServers: this.options.iceServers });
    const peer: PeerConnection = { peerId, pc, channel: null, pendingCandidates: [], open: false, partial: new Map() };
    this.peers.set(peerId, peer);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.options.sendSignal(peerId, { kind: 'candidate', candidate: event.candidate.toJSON() });
      }
    };

    pc.ondatachannel = (event) => this.attachChannel(peer, event.channel);

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.disconnect(peerId);
      }
    };

    return peer;
  }

  private attachChannel(peer: PeerConnection, channel: RTCDataChannel) {
    peer.channel = channel;
    channel.binaryType = 'arraybuffer';

    channel.onopen = () => {
      peer.open = true;
      this.options.onOpen(peer.peerId);
    };

    channel.onclose = () => {
      if (peer.open) {
        peer.open = false;
        this.options.onClose(peer.peerId);
      }
    };

    channel.onmessage = (event: MessageEvent) => {
      if (!(event.data instanceof ArrayBuffer)) return;
      const bytes = this.receive(peer, new Uint8Array(event.data));
      if (bytes) {
        this.options.onData(peer.peerId, bytes);
      }
    };
  }

  private receive(peer: PeerConnection, frame: Uint8Array): Uint8Array | null {
    if (frame[0] === WHOLE) {
      return frame.slice(1);
    }
    if (frame[0] !== CHUNK || frame.length < CHUNK_HEADER) {
      return null;
    }

    const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
    const messageId = view.getUint32(1);
    const index = view.getUint16(5);
    const total = view.getUint16(7);

    const entry = peer.partial.get(messageId) ?? { total, parts: new Array<Uint8Array>(total), received: 0 };
    if (!entry.parts[index]) {
      entry.parts[index] = frame.slice(CHUNK_HEADER);
      entry.received += 1;
    }
    peer.partial.set(messageId, entry);

    if (entry.received < entry.total) {
      return null;
    }

    peer.partial.delete(messageId);
    const size = entry.parts.reduce((sum, part) => sum + part.length, 0);
    const message = new Uint8Array(size);
    let offset = 0;
    entry.parts.forEach((part) => {
      message.set(part, offset);
      offset += part.length;
    });
    return message;
  }

  private async makeOffer(peer: PeerConnection) {
    const offer = await peer.pc.createOffer();
    await peer.pc.setLocalDescription(offer);
    this.options.sendSignal(peer.peerId, { kind: 'description', description: peer.pc.localDescription!.toJSON() });
  }

  private async flushCandidates(peer: PeerConnection) {
    const candidates = peer.pendingCandidates.splice(0);
    for (const candidate of candidates) {
      await peer.pc.addIceCandidate(candidate).catch(() => undefined);
    }
  }
}
