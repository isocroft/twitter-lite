/**
 * @INFO: Binary framing for CRDT bytes sent over RTCDataChannel (and the optional upstream WebSocket).
 *
 *   [kind: u8][docNameLength: u8][docName: utf-8][payload bytes]
 *
 * kind 0 = SYNC_STEP_1  payload = Y state vector ("this is what I have")
 * kind 1 = SYNC_STEP_2  payload = Y update with everything the other side is missing
 * kind 2 = UPDATE       payload = incremental Y update (broadcast on every local/remote change)
 */
export const MessageKind = {
  SyncStep1: 0,
  SyncStep2: 1,
  Update: 2,
} as const;

export type MessageKindValue = typeof MessageKind[keyof typeof MessageKind];

export type DecodedMessage = { kind: MessageKindValue; docName: string; payload: Uint8Array };

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function encodeMessage(kind: MessageKindValue, docName: string, payload: Uint8Array): Uint8Array<ArrayBuffer> {
  const name = encoder.encode(docName);
  if (name.length > 255) {
    throw new Error(`doc name too long: ${docName}`);
  }

  const frame = new Uint8Array(2 + name.length + payload.length);
  frame[0] = kind;
  frame[1] = name.length;
  frame.set(name, 2);
  frame.set(payload, 2 + name.length);
  return frame;
}

export function decodeMessage(frame: Uint8Array): DecodedMessage | null {
  if (frame.length < 2) {
    return null;
  }

  const kind = frame[0];
  if (kind !== MessageKind.SyncStep1 && kind !== MessageKind.SyncStep2 && kind !== MessageKind.Update) {
    return null;
  }

  const nameLength = frame[1];
  if (frame.length < 2 + nameLength) {
    return null;
  }

  return {
    kind,
    docName: decoder.decode(frame.subarray(2, 2 + nameLength)),
    payload: frame.subarray(2 + nameLength),
  };
}
