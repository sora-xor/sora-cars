import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { bytesToHex } from '@noble/hashes/utils';
import { StockDelivery } from '../src/network/stock-delivery.ts';
import { findStockMatch } from '../src/network/stock-match.ts';
import { registrationDigest, signalAddress, stockSignalUrl } from '../src/network/stock-signaling.ts';
import { createStockSignaling } from './stock-signaling.mjs';

const grid = { stake:'1', capacity:4, track:1 };
const item = { ...grid, sessionId:'a', count:1, deadline:'9007199254740994' };
test('match skips full, expired, incomplete and off-bracket lobbies across pages', async () => {
  const calls = [];
  const found = await findStockMatch(grid, new AbortController().signal, async (action, cursor) => {
    calls.push([action,cursor]);
    if (action === 'height') return { currentHeight:'9007199254740993' };
    if (!cursor) return { items: [item, ...[{count:4},{track:2},{stake:'1.1'},{capacity:5},{count:undefined},
      {deadline:undefined},{deadline:'9007199254740993'}].map(change => ({ ...item, count:3, ...change }))], nextCursor:'b' };
    return { items:[{ ...item, sessionId:'z', count:3 }], nextCursor:'d' };
  });
  assert.equal(found.sessionId, 'z');
  assert.deepEqual(calls, [['height',undefined],['match',undefined],['match','b']]);
});

test('match bounds requests and drops a late result after cancellation', async () => {
  let calls = 0;
  const controller = new AbortController();
  assert.equal(await findStockMatch(grid, controller.signal, async action => action === 'height'
    ? {currentHeight:'1'} : { items:[], nextCursor:String(++calls) }), undefined);
  assert.equal(calls, 8);
  await assert.rejects(findStockMatch(grid, controller.signal, async action => {
    if (action === 'height') return {currentHeight:'1'};
    controller.abort();
    return { items:[item] };
  }), { name:'AbortError' });
});

test('resume resends only the missing suffix after a lost acknowledgement and dropped commitment', () => {
  const a = new StockDelivery(), b = new StockDelivery();
  const seen = [], sent = [];
  const sync = () => {
    a.accept(b.sync(), assert.fail, frame => sent.push(frame));
    b.accept(a.sync(), assert.fail, assert.fail);
  };
  sync();
  b.accept(a.enqueue('one'), p => seen.push(p), () => {}); // dropped ack
  a.enqueue('two'); // dropped packet
  a.suspend(); b.suspend();
  assert.equal(a.enqueue('three'), undefined);
  sync();
  assert.equal(sent.length, 2);
  for (const frame of sent) b.accept(frame, p => seen.push(p), ack => a.accept(ack, assert.fail, assert.fail));
  assert.deepEqual(seen, ['one','two','three']);
  assert.throws(() => b.accept(sent[0], assert.fail, assert.fail), /order/);
  a.suspend(); b.suspend();
  assert.throws(() => a.accept('["sync",1]', assert.fail, assert.fail), /history/);
  assert.throws(() => a.accept('["sync",4]', assert.fail, assert.fail), /history/);
  sync();
  assert.equal(sent.length, 2);
});

test('delivery cannot skip frames, spoof ACKs before a sync or queue unbounded packets', () => {
  const a = new StockDelivery();
  assert.throws(() => a.accept('["ack",0]', assert.fail, assert.fail));
  a.accept(a.sync(), assert.fail, assert.fail);
  assert.throws(() => a.accept('["data",2,"a"]', assert.fail, assert.fail));
  assert.throws(() => a.accept('["ack",1]', assert.fail, assert.fail));
  assert.throws(() => a.accept('x'.repeat(8193), assert.fail, assert.fail));
  for (let i = 0; i < 32; i++) a.enqueue('a');
  assert.throws(() => a.enqueue('a'), /window/);
});

test('signaling endpoints require wss or local ws and cannot include secrets', () => {
  for (const url of ['https://example.org','ws://example.org','ws://127.0.0.1.example.org','wss://name:password@example.org',
    'wss://example.org/?token=secret','wss://example.org/#secret']) assert.throws(() => stockSignalUrl(url));
  assert.equal(stockSignalUrl('wss://example.org/path'), 'wss://example.org/path');
  assert.equal(stockSignalUrl('ws://127.0.0.1:8789'), 'ws://127.0.0.1:8789/');
});

test('relay isolates registrations by origin, challenge, public key, room and slot', { timeout:10_000 }, async t => {
  const scope = 'a'.repeat(96), origin = 'https://example.org';
  const relay = createStockSignaling({ port:0, origin });
  t.after(async () => {
    for (const client of relay.clients) client.terminate();
    await new Promise(resolve => relay.close(resolve));
  });
  await once(relay, 'listening');
  const url = 'ws://127.0.0.1:' + relay.address().port;
  const bad = new WebSocket(url, { origin:'https://elsewhere.invalid' });
  assert.match((await once(bad,'error'))[0].message, /401|403/);
  const drivers = [ml_dsa65.keygen(), ml_dsa65.keygen()];
  async function subscribe(slot, room = scope, pair = drivers[slot]) {
    const { publicKey, secretKey } = pair;
    const addresses = drivers.map(({publicKey}) => signalAddress(bytesToHex(publicKey)));
    const key = bytesToHex(publicKey), socket = new WebSocket(url, { origin });
    addresses[slot] = signalAddress(key);
    const nonce = (await once(socket,'message'))[0].toString();
    const auth = JSON.stringify([room,slot,[key,addresses],bytesToHex(ml_dsa65.sign(registrationDigest(nonce,room,slot,key,addresses), secretKey))]);
    socket.send(auth);
    assert.equal((await once(socket,'message'))[0].toString(),'ready');
    return { socket, auth, key };
  }
  const sender = await subscribe(0), receiver = await subscribe(1), impostor = await subscribe(1,scope,ml_dsa65.keygen());
  const replay = new WebSocket(url, { origin });
  await once(replay,'message');
  replay.send(receiver.auth);
  assert.equal((await once(replay,'close'))[0],1008);
  const packet = JSON.stringify([scope,0,1,'','offer','sdp','signature']);
  const intercepted = [];
  impostor.socket.on('message', m => intercepted.push(m.toString()));
  sender.socket.on('message', m => intercepted.push(m.toString()));
  impostor.socket.send(JSON.stringify([signalAddress(sender.key),JSON.stringify([scope,1,0,'','answer','sdp','signature'])]));
  sender.socket.send(JSON.stringify([signalAddress(receiver.key),packet]));
  assert.equal((await once(receiver.socket,'message'))[0].toString(),packet);
  sender.socket.send(JSON.stringify([signalAddress(receiver.key),JSON.stringify(['b'.repeat(96),0,1,'','offer','sdp','signature'])]));
  assert.equal((await once(sender.socket,'close'))[0],1008);
  assert.deepEqual(intercepted, []);
});
