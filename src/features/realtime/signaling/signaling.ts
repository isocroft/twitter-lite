import type { SignalMessage } from '../types';

/**
 * @INFO: Signaling only carries presence heartbeats and WebRTC offers/answers/ICE candidates (JSON).
 * CRDT bytes never go through it - they travel peer-to-peer over RTCDataChannel.
 */
export interface SignalingChannel {
  readonly kind: 'broadcast-channel' | 'websocket';
  send(message: SignalMessage): void;
  onMessage(listener: (message: SignalMessage) => void): () => void;
  close(): void;
}

const isSignalMessage = (value: unknown): value is SignalMessage =>
  typeof value === 'object' && value !== null && typeof (value as { type?: unknown }).type === 'string'
  && typeof (value as { from?: unknown }).from === 'string';

/** Same-origin tabs of ONE browser (works with no backend at all) */
export class BroadcastChannelSignaling implements SignalingChannel {
  readonly kind = 'broadcast-channel' as const;
  private readonly channel = new BroadcastChannel('twitter-lite:signaling');
  private readonly listeners = new Set<(message: SignalMessage) => void>();

  constructor() {
    this.channel.onmessage = (event: MessageEvent) => {
      if (isSignalMessage(event.data)) {
        this.listeners.forEach((listener) => listener(event.data));
      }
    };
  }

  send(message: SignalMessage) {
    this.channel.postMessage(message);
  }

  onMessage(listener: (message: SignalMessage) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  close() {
    this.listeners.clear();
    this.channel.close();
  }
}

/**
 * Any browsers/devices, through a WebSocket relay (e.g. `npm run signaling`, or the future backend).
 * The relay forwards each JSON message to every other connected client; `rtc` messages carry a `to`
 * field and are ignored by everyone else. Reconnects with exponential backoff and queues while offline.
 */
export class WebSocketSignaling implements SignalingChannel {
  readonly kind = 'websocket' as const;
  private socket: WebSocket | null = null;
  private readonly listeners = new Set<(message: SignalMessage) => void>();
  private readonly queue: string[] = [];
  private retryDelayMs = 500;
  private closed = false;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly url: string) {
    this.connect();
  }

  private connect() {
    if (this.closed) return;

    const socket = new WebSocket(this.url);
    this.socket = socket;

    socket.onopen = () => {
      this.retryDelayMs = 500;
      while (this.queue.length > 0 && socket.readyState === WebSocket.OPEN) {
        socket.send(this.queue.shift()!);
      }
    };

    socket.onmessage = (event: MessageEvent) => {
      try {
        const message = JSON.parse(String(event.data));
        if (isSignalMessage(message)) {
          this.listeners.forEach((listener) => listener(message));
        }
      } catch {
        /* @HINT: ignore non-JSON frames */
      }
    };

    socket.onclose = () => {
      this.socket = null;
      if (!this.closed) {
        this.retryTimer = setTimeout(() => this.connect(), this.retryDelayMs);
        this.retryDelayMs = Math.min(this.retryDelayMs * 2, 15_000);
      }
    };

    socket.onerror = () => {
      socket.close();
    };
  }

  send(message: SignalMessage) {
    const frame = JSON.stringify(message);
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(frame);
    } else if (message.type !== 'presence') {
      /* @INFO: presence is periodic, so stale heartbeats are dropped instead of queued */
      this.queue.push(frame);
    }
  }

  onMessage(listener: (message: SignalMessage) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  close() {
    this.closed = true;
    clearTimeout(this.retryTimer);
    this.listeners.clear();
    this.socket?.close();
  }
}

export function createSignalingChannel(url: string): SignalingChannel {
  return url ? new WebSocketSignaling(url) : new BroadcastChannelSignaling();
}
