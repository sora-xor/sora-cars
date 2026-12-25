#!/usr/bin/env node
// WebRTC signaling only. No Torii access, game decisions, funds, wallet
// credentials, persisted rooms or buffered offers for absent participants.
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { registrationDigest, signalAddress } from '../src/network/stock-signaling.ts';

function validOrigin(origin) {
  const url = new URL(origin);
  return url.origin === origin && (url.protocol === 'https:'
    || (url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)));
}

export function createStockSignaling({ host = '127.0.0.1', port = 8789, origin = 'http://127.0.0.1:3000' } = {}) {
  if (!validOrigin(origin) || !Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid relay settings.');
  const routes = new Map();
  const server = new WebSocketServer({ host, port, maxPayload: 40 * 1024, perMessageDeflate: false,
    verifyClient: ({ req }) => req.headers.origin === origin && server.clients.size < 256 });
  server.on('connection', socket => {
    const challenge = randomBytes(32).toString('hex');
    let route, scope, slot, roomId, count = 0, period = Date.now(), lastSeen = period;
    const timer = setInterval(() => {
      if (Date.now() - lastSeen > (route ? 30_000 : 8_000)) socket.terminate();
    }, 5000);
    socket.on('close', () => {
      clearInterval(timer);
      if (routes.get(route) === socket) routes.delete(route);
    });
    socket.on('error', () => socket.terminate());
    socket.on('message', (buffer, binary) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      const reject = () => socket.close(1008, 'Invalid signaling request');
      try {
        lastSeen = Date.now();
        if (lastSeen - period >= 1000) { period = lastSeen; count = 0; }
        if (binary || ++count > 32 || socket.bufferedAmount > 256 * 1024) return reject();
        const text = buffer.toString('utf8');
        if (route && text === 'ping') return socket.send('pong');
        const data = JSON.parse(text);
        if (!Array.isArray(data)) return reject();
        if (!route) {
          const [room, from, identity, signature] = data;
          if (!Array.isArray(identity) || identity.length !== 2) return reject();
          const [key, addresses] = identity;
          if (data.length !== 4 || typeof room !== 'string' || !/^[a-f0-9]{96}$/u.test(room)
            || !Number.isInteger(from) || from < 0 || from > 7
            || typeof key !== 'string' || !/^[a-f0-9]{3904}$/u.test(key)
            || !Array.isArray(addresses) || addresses.length < 2 || addresses.length > 8
            || addresses.some(id => typeof id !== 'string' || !/^[a-f0-9]{96}$/u.test(id))
            || new Set(addresses).size !== addresses.length || signalAddress(key) !== addresses[from]
            || typeof signature !== 'string' || !/^[a-f0-9]{6618}$/u.test(signature)
            || !ml_dsa65.verify(Buffer.from(signature,'hex'), registrationDigest(challenge, room, from, key, addresses), Buffer.from(key,'hex'))) return reject();
          scope = room;
          slot = from;
          // Including the full ordered key list prevents a different key
          // registered for the same public scope and slot from injecting
          // packets addressed to a legitimate peer.
          roomId = [room, ...addresses].join(':');
          route = roomId + ':' + slot + ':' + addresses[slot];
          // A valid new registration supersedes a stale socket after a partition.
          routes.get(route)?.terminate();
          routes.set(route, socket);
          return socket.send('ready');
        }
        const [target, packet] = data;
        if (data.length !== 2 || typeof target !== 'string' || !/^[a-f0-9]{96}$/u.test(target)
          || typeof packet !== 'string' || packet.length > 32 * 1024) return reject();
        const signal = JSON.parse(packet);
        if (!Array.isArray(signal) || signal.length !== 7 || signal[0] !== scope || signal[1] !== slot
          || !Number.isInteger(signal[2]) || signal[2] < 0 || signal[2] > 7 || signal[2] === slot
          || signal[4] !== (slot < signal[2] ? 'offer' : 'answer')) return reject();
        const dest = routes.get(roomId + ':' + signal[2] + ':' + target);
        if (dest?.readyState === WebSocket.OPEN && dest.bufferedAmount < 256 * 1024) dest.send(packet);
      } catch { reject(); }
    });
    socket.send(challenge);
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createStockSignaling({ port: Number(process.env.STOCK_SIGNAL_PORT ?? '8789'), origin: process.env.SORA_CARS_ORIGIN });
  server.on('listening', () => console.log('Stock signaling listening on 127.0.0.1 port', server.address().port));
}
