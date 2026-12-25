// Read-only draft comparison for test-stock-entry.mjs. The four-validator
// wallet test runs stock-entry-browser.mjs in Chromium.
// Receive public terms only. Build the same unsigned draft as the entry UI.
// No signing, Connect tokens, private keys or network writes belong here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { NetworkId, ToriiBrowserClient } from '../../iroha/javascript/iroha_js/dist/browser.js';
import { entryHints, prepareEntry } from './lib/stock-browser.mjs';
import { replayRace } from '../src/network/stock-race.ts';

const { pins, selection, authority, creationTimeMs, port, gameplayHex, checkpoint } = JSON.parse(readFileSync(0, 'utf8'));
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535);
assert.match(gameplayHex, /^[0-9a-f]{3904}$/u);
const { sessionId, operation, manifestHash, joinDeadlineHeight } = selection;
const sessionPath = '/v1/games/sessions/' + sessionId.slice(5, 69).toLowerCase();

// Keep the SDK bound to the reviewed origin. Only forward the public
// calls required to reconstruct the draft to this test's loopback daemon.
function fetchImpl(url, init = {}) {
  const target = new URL(url);
  assert.equal(target.origin, pins.baseUrl);
  const list = target.pathname === '/v1/games/sessions';
  assert.equal(target.hash, '');
  if (list) assert.deepEqual([...target.searchParams.keys()], ['application_id', 'profile_id']);
  else assert.equal(target.search, '');
  const inspect = target.pathname === '/v1/accounts/inspect';
  if (inspect) {
    assert.equal(init.method, 'POST');
    assert.equal(typeof init.body, 'string');
    assert.equal(JSON.parse(init.body).network_id, pins.network);
  } else {
    if (!list) assert.equal(target.pathname, sessionPath);
    assert.equal(init.method ?? 'GET', 'GET');
    assert.equal(init.body, undefined);
  }
  return new Promise((resolve, reject) => {
    const req = request({
      host: '127.0.0.1', port, path: target.pathname + target.search, method: inspect ? 'POST' : 'GET',
      agent: false, signal: AbortSignal.timeout(15_000),
      headers: { accept: 'application/json', ...(inspect ? {
        'content-type': 'application/json', 'content-length': Buffer.byteLength(init.body),
      } : {}) },
    }, response => {
      const chunks = [];
      let count = 0;
      response.on('error', reject);
      response.on('data', chunk => {
        count += chunk.length;
        if (count > (inspect ? 64 : 512) * 1024) response.destroy(new Error('Oversized public Torii response'));
        else chunks.push(chunk);
      });
      response.on('end', () => {
        if (!response.complete || response.statusCode !== 200) {
          reject(new Error((inspect ? 'Identity' : list ? 'Discovery' : 'Session') + ' Torii read failed with HTTP ' + response.statusCode));
          return;
        }
        resolve(new Response(Buffer.concat(chunks), { headers: { 'content-type': response.headers['content-type'] ?? '' } }));
      });
    });
    req.on('error', reject);
    req.end(init.body);
  });
}

if (operation === 'JoinGameSessionV1') {
  const page = await entryHints(pins, 'list', new AbortController().signal, undefined, fetchImpl);
  assert.deepEqual(page.items, [{sessionId, stake:selection.stake, track:0, capacity:2, count:0}]);
}
const entry = await prepareEntry(pins, { ...selection, deadline:joinDeadlineHeight, track:0, capacity:2 }, {
  getGameplayKey: async () => Uint8Array.from(Buffer.from(gameplayHex, 'hex')),
  checkpointFile: checkpoint ? Uint8Array.from(Buffer.from(checkpoint, 'base64')) : undefined,
  replayRace, fetchImpl,
});
assert.equal(entry.review.manifestHash, manifestHash);
assert.equal(entry.review.inputKeyDigestHex, selection.inputKeyDigestHex);
if (operation === 'CommitStockCheckpointV1') {
  assert.equal(entry.review.terminal.tick, 8100);
  assert.deepEqual(entry.review.terminal.winners, [0]);
}
const client = new ToriiBrowserClient(pins.baseUrl, {
  networkId:NetworkId.parse(pins.network), networkPrefix:pins.networkPrefix, fetchImpl,
});
const nativeIdentity = await client.inspectAccountIdentity(authority);
process.stdout.write(entry.unsignedPayload({ authority, nativeIdentity, creationTimeMs:BigInt(creationTimeMs) }));
