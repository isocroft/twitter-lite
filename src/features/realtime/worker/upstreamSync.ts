import { decodeMessage, encodeMessage, MessageKind } from '../protocol/wire';

/**
 * @INFO: Leader-only connection to the backend.
 * 
 * Uses the same binary framing as the data channels: on open it sends SYNC_STEP_1 for the public doc,
 * then streams every update; whatever the server sends back is handed to `onFrame` and merged like a peer's bytes.
 * With no `VITE_SYNC_UPSTREAM_URL` this class is never created.
 */
export class UpstreamSync {
  private socket: WebSocket | null = null;
  private closed = false;
  private retryDelayMs = 1_000;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly url: string,
    private readonly getStateVector: () => Uint8Array,
    private readonly onFrame: (frame: Uint8Array) => void
  ) {
    this.connect();
  }

  private connect() {
    if (this.closed) return;

    const socket = new WebSocket(this.url);
    socket.binaryType = 'arraybuffer';
    this.socket = socket;

    socket.onopen = () => {
      this.retryDelayMs = 1_000;
      socket.send(encodeMessage(MessageKind.SyncStep1, 'public', this.getStateVector()));
    };

    socket.onmessage = (event: MessageEvent) => {
      if (event.data instanceof ArrayBuffer) {
        const frame = new Uint8Array(event.data);
        if (decodeMessage(frame)) {
          this.onFrame(frame);
        }
      }
    };

    socket.onclose = () => {
      this.socket = null;
      if (!this.closed) {
        this.retryTimer = window.setTimeout(() => this.connect(), this.retryDelayMs);
        this.retryDelayMs = Math.min(this.retryDelayMs * 2, 30_000);
      }
    };

    socket.onerror = () => socket.close();
  }

  send(frame: Uint8Array) {
    if (this.socket?.readyState === WebSocket.OPEN) {
      /* @INFO: copy into a plain ArrayBuffer-backed view (WebSocket.send doesn't accept SharedArrayBuffer views) */
      this.socket.send(new Uint8Array(frame));
    }
  }

  close() {
    this.closed = true;
    clearTimeout(this.retryTimer);
    this.socket?.close();
  }
}
