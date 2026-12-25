import { sha3_384 } from '@noble/hashes/sha3';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';

const utf8 = new TextEncoder();

// A relay must not hand a driver's SDP to the first socket claiming a slot.
// The public key is already in the roster. Bind proof of possession to this
// socket's challenge, without ever signing a digest chosen by the relay.
export function registrationDigest(nonce: string, scope: string, slot: number, publicKey: string, addresses: string[]) {
  return sha3_384(utf8.encode(JSON.stringify(['sora-cars/scp1/signal-registration/v1', nonce, scope, slot, publicKey, addresses])));
}
export const signalAddress = (publicKey: string) => bytesToHex(sha3_384(hexToBytes(publicKey)));

export function stockSignalUrl(value: string): string {
  const url = new URL(value);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (value.length > 1024 || url.username || url.password || url.href.includes('#') || url.href.includes('?')
    || (url.protocol !== 'wss:' && !(local && url.protocol === 'ws:'))) {
    throw new Error('Invalid Stock signaling URL.');
  }
  return url.href;
}

/** Only connection descriptions pass through this relay. The caller signs and
 * verifies them against the race roster independently of socket registration. */
export function stockSignaling(url: string, scope: string, slot: number, keys: string[],
  sign: (digest: Uint8Array) => Uint8Array, receive: (packet: string) => void) {
  const endpoint = stockSignalUrl(url);
  const addresses = keys.map(signalAddress);
  let socket: WebSocket | undefined, ready = false, stopped = false;
  let retryAt = 0, retryDelay = 500, expires = 0, pingAt = 0;
  function disconnect() {
    const previous = socket;
    socket = undefined;
    ready = false;
    previous?.close();
    retryAt = performance.now() + retryDelay;
    retryDelay = Math.min(5000, 2 * retryDelay);
  }
  function connect() {
    let ws: WebSocket;
    try { ws = new WebSocket(endpoint); } catch { disconnect(); return; }
    socket = ws;
    let registered = false, count = 0;
    let period = performance.now();
    expires = period + 10_000;
    ws.onclose = ws.onerror = () => { if (socket === ws) disconnect(); };
    ws.onmessage = event => {
      if (socket !== ws || stopped) return;
      try {
        const now = performance.now();
        if (now - period > 1000) { period = now; count = 0; }
        const text = event.data;
        if (++count > 32 || typeof text !== 'string' || text.length > 32 * 1024) return disconnect();
        if (!registered) {
          if (!/^[a-f0-9]{64}$/u.test(text)) return disconnect();
          const key = keys[slot]!;
          const signature = sign(registrationDigest(text, scope, slot, key, addresses));
          ws.send(JSON.stringify([scope, slot, [key, addresses], bytesToHex(signature)]));
          registered = true;
          return;
        }
        if (!ready && text !== 'ready') return disconnect();
        if (!ready || text === 'pong') {
          ready = true;
          retryDelay = 500;
          pingAt = now + 5_000;
          expires = now + 12_000;
          return;
        }
        receive(text);
      } catch { disconnect(); }
    };
  }
  const timer = setInterval(() => {
    const now = performance.now();
    if (!socket) { if (now >= retryAt) connect(); }
    else if (now >= expires) disconnect();
    else if (ready && now >= pingAt) {
      pingAt = now + 5_000;
      socket.send('ping');
    }
  }, 500);
  connect();
  return {
    get ready() { return ready; },
    send(to: number, packet: string) {
      if (ready && socket?.readyState === WebSocket.OPEN && socket.bufferedAmount < 256 * 1024) {
        socket.send(JSON.stringify([addresses[to], packet]));
      }
    },
    stop() {
      stopped = true;
      clearInterval(timer);
      disconnect();
    },
  };
}
