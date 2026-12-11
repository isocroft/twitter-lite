/**
 * @INFO: ULID helpers (48-bit ms timestamp + 80 random bits).
 * 
 * The backend stores ids as BINARY(16) and exposes them as 22-char base64url strings;
 * the frontend generates ids in the same format for optimistic/local-only records.
 */

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function ulidBytes(now: number = Date.now()): Uint8Array {
  const bytes = new Uint8Array(16);
  let time = now;

  for (let index = 5; index >= 0; index -= 1) {
    bytes[index] = time % 256;
    time = Math.floor(time / 256);
  }

  crypto.getRandomValues(bytes.subarray(6));
  return bytes;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(encoded: string): Uint8Array {
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

/** @HINT: New id as the backend would expose it (22-char base64url) */
export function newId(now?: number): string {
  return bytesToBase64Url(ulidBytes(now));
}

/** @HINT: Canonical 26-char Crockford ULID string (sorts lexicographically by creation time) */
export function newUlidString(now?: number): string {
  const bytes = ulidBytes(now);
  let value = 0n;
  bytes.forEach((byte) => {
    value = (value << 8n) | BigInt(byte);
  });

  let output = '';
  for (let index = 0; index < 26; index += 1) {
    output = CROCKFORD[Number(value & 31n)] + output;
    value >>= 5n;
  }
  return output;
}

/** @HINT: Creation time of a base64url-encoded ULID */
export function idCreatedAt(id: string): number {
  const bytes = base64UrlToBytes(id);
  let time = 0;
  for (let index = 0; index < 6; index += 1) {
    time = time * 256 + (bytes[index] ?? 0);
  }
  return time;
}
