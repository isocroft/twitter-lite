#!/usr/bin/env node
/**
 * @INFO: Tiny WebRTC signaling relay for local development (no dependencies, Node 18+).
 *
 *   npm run signaling            -> ws://localhost:8787
 *   PORT=9000 npm run signaling
 *
 * Then set VITE_SIGNALING_URL=ws://localhost:8787 so tabs in DIFFERENT browsers (or devices on your LAN)
 * can find each other. It only relays small JSON text messages (presence + SDP/ICE) to every other
 * client; CRDT data never passes through it (that goes peer-to-peer over RTCDataChannel).
 * Not for production: no auth, no rate limiting.
 */
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

const PORT = Number(process.env.PORT || 8787);
const MAX_MESSAGE_BYTES = 64 * 1024;
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const clients = new Set();

function encodeFrame(opcode, payload) {
  const length = payload.length;
  let header;
  if (length < 126) {
    header = Buffer.from([0x80 | opcode, length]);
  } else if (length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(length), 2);
  }
  return Buffer.concat([header, payload]);
}

function sendText(socket, text) {
  if (!socket.destroyed) socket.write(encodeFrame(0x1, Buffer.from(text)));
}

/** Parses as many complete frames as `buffer` holds; returns the leftover bytes */
function parseFrames(buffer, onFrame) {
  let offset = 0;
  while (buffer.length - offset >= 2) {
    const first = buffer[offset];
    const second = buffer[offset + 1];
    const opcode = first & 0x0f;
    const masked = (second & 0x80) !== 0;
    let length = second & 0x7f;
    let cursor = offset + 2;

    if (length === 126) {
      if (buffer.length < cursor + 2) break;
      length = buffer.readUInt16BE(cursor);
      cursor += 2;
    } else if (length === 127) {
      if (buffer.length < cursor + 8) break;
      length = Number(buffer.readBigUInt64BE(cursor));
      cursor += 8;
    }

    const maskLength = masked ? 4 : 0;
    if (buffer.length < cursor + maskLength + length) break;

    const mask = masked ? buffer.subarray(cursor, cursor + 4) : null;
    cursor += maskLength;
    const payload = Buffer.from(buffer.subarray(cursor, cursor + length));
    if (mask) {
      for (let index = 0; index < payload.length; index += 1) payload[index] ^= mask[index % 4];
    }

    onFrame(opcode, payload);
    offset = cursor + length;
  }
  return buffer.subarray(offset);
}

const server = createServer((_request, response) => {
  response.writeHead(200, { 'content-type': 'text/plain' });
  response.end(`twitter-lite signaling relay - ${clients.size} client(s) connected\n`);
});

server.on('upgrade', (request, socket) => {
  const key = request.headers['sec-websocket-key'];
  if (!key || request.headers.upgrade?.toLowerCase() !== 'websocket') {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    return;
  }

  const accept = createHash('sha1').update(key + GUID).digest('base64');
  socket.write([
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`,
    '', '',
  ].join('\r\n'));

  clients.add(socket);
  let pending = Buffer.alloc(0);

  socket.on('data', (chunk) => {
    pending = parseFrames(Buffer.concat([pending, chunk]), (opcode, payload) => {
      if (opcode === 0x8) { /* close */
        socket.end(encodeFrame(0x8, Buffer.alloc(0)));
        return;
      }
      if (opcode === 0x9) { /* ping -> pong */
        socket.write(encodeFrame(0xa, payload));
        return;
      }
      if (opcode !== 0x1 || payload.length > MAX_MESSAGE_BYTES) return;

      const text = payload.toString('utf8');
      try {
        JSON.parse(text);
      } catch {
        return; /* only relay JSON */
      }
      clients.forEach((client) => {
        if (client !== socket) sendText(client, text);
      });
    });
  });

  const drop = () => clients.delete(socket);
  socket.on('close', drop);
  socket.on('error', drop);
});

server.listen(PORT, () => {
  console.log(`twitter-lite signaling relay listening on ws://localhost:${PORT}`);
});
