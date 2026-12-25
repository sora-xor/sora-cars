// Exercise the released app, desktop URI parser and wallet wire, plus the
// native Taira Connect service. No ledger, faucet, transaction or external IO.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { on, once } from 'node:events';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import WebSocket from 'ws';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { AccountIdBytes } from '../../iroha/javascript/iroha_js/dist/accountIdCommitment.js';
import { gameHashLiteralV1 } from '../../iroha/javascript/iroha_js/dist/game.js';
import * as wire from '../../iroha-demo-javascript/src/utils/soraswapConnectWire.ts';
import { selectStockRelease } from '../src/chain/stock-profile.ts';
import { TAIRA_MLKEM_PATH as prefix, TAIRA_MLKEM_RELAY } from '../src/chain/taira.ts';
import { pairStockAccount } from './lib/stock-browser.mjs';

const { pins } = selectStockRelease({ VITE_TAIRA_CONNECT: TAIRA_MLKEM_RELAY });
const binary = process.env.STOCK_CONNECT_RELAY_BINARY;
const edgeHeaders = { 'x-real-ip': '127.0.0.1' };

async function loadDesktop() {
  const root = new URL('../../iroha-demo-javascript/src/', import.meta.url);
  const alias = registerHooks({
    resolve(name, context, next) {
      return next(name.startsWith('@/') && context.parentURL?.startsWith(root.href)
        ? new URL(name.slice(2) + '.ts', root).href : name, context);
    },
  });
  try { return await import('../../iroha-demo-javascript/src/utils/irohaConnect.ts'); }
  finally { alias.deregister(); }
}

async function pair(local, desktop, signal) {
  const keys = ml_dsa65.keygen();
  const account = AccountIdBytes.singleKey('ml-dsa', keys.publicKey);
  const accountId = account.toI105(pins.networkPrefix);
  const deleted = Promise.withResolvers();
  const requests = [];
  let sid, ws, traffic, close, stage = 'registration';
  class LoopbackSocket extends WebSocket {
    constructor(url, protocols) {
      const target = new URL(url);
      assert.ok(target.origin === 'wss://taira.sora.org' && target.pathname === prefix + '/ws');
      assert.ok(target.searchParams.get('sid') === sid);
      const role = target.searchParams.get('role');
      assert.ok(['app', 'wallet'].includes(role));
      requests.push(role);
      super('ws://' + new URL(local).host + target.pathname + target.search, protocols,
        { headers:edgeHeaders, followRedirects:false, handshakeTimeout:15_000 });
    }
  }

  async function fetchImpl(url, init) {
    const target = new URL(url);
    assert.ok(target.origin === pins.baseUrl && !target.search && !target.hash);
    const path = target.pathname;
    assert.notEqual(path, '/v1/accounts/inspect');
    if (path === prefix + '/session' && init.method === 'POST') {
      const request = JSON.parse(init.body);
      assert.ok(request.network_id === pins.network && request.node === pins.baseUrl);
      assert.equal(Buffer.from(request.app_pk, 'base64url').length, 1184);
      sid = request.sid;
    } else {
      assert.ok(sid && path === prefix + '/session/' + sid && init.method === 'DELETE');
    }
    const headers = new Headers(init.headers);
    headers.set('x-real-ip', edgeHeaders['x-real-ip']);
    assert.equal(init.redirect, 'error');
    const response = await fetch(local + path, { ...init, headers });
    if (init.method === 'DELETE') deleted.resolve(response.status);
    else {
      stage = 'registration HTTP ' + response.status;
      requests.push('register');
      assert.equal(response.status, 200);
      const invalid = { method:'POST', headers, redirect:'error', signal };
      const req = JSON.parse(init.body);
      for (const patch of [
        { app_pk:Buffer.alloc(32, 12).toString('base64url') },
        { node:'https://invalid.example' }, { network_id:gameHashLiteralV1(Buffer.alloc(32, 7)) },
        { sid:Buffer.alloc(32, 11).toString('base64url') },
      ]) {
        const rejected = await fetch(local + path, { ...invalid, body:JSON.stringify({ ...req, ...patch }) });
        assert.equal(rejected.status, 400);
      }
      const manage = local + prefix + '/session/' + sid;
      assert.equal((await fetch(manage, { signal, redirect:'error' })).status, 401);
      assert.equal((await fetch(manage, { method:'DELETE', signal, redirect:'error',
        headers:{ Authorization:'Bearer ' + Buffer.alloc(32, 9).toString('base64url') } })).status, 404);
    }
    return new Response(response.body, { status:response.status, headers:response.headers });
  }
  try {
    const received = await pairStockAccount(pins, { signal, fetchImpl, webSocketImpl:LoopbackSocket,
      async onQr(uri) {
        stage = 'wallet link';
        const session = desktop.parseIrohaConnectUri(uri);
        assert.ok(session.sid === sid && session.networkId === pins.network && session.transport === TAIRA_MLKEM_RELAY);
        const input = { sid, appPublicKeyHex:session.appPublicKeyHex };
        const request = desktop.buildIrohaConnectApprovalRequest({ session, accountId });
        ws = new LoopbackSocket(request.url, request.protocols);
        const messages = on(ws, 'message', { signal, close:['close'] });
        const next = async () => {
          for (;;) {
            const { value, done } = await messages.next();
            if (done) throw new Error('Socket closed early.');
            const frame = wire.decodeConnectFrame(new Uint8Array(value[0]));
            assert.ok(frame.sid === sid && frame.direction === 'app_to_wallet');
            if (frame.control?.type !== 'server_event') return frame;
          }
        };
        stage = 'Open';
        const open = await next();
        assert.ok(open.control?.type === 'open' && open.control.appPublicKeyHex === input.appPublicKeyHex);
        assert.equal(open.control.constraints.networkId, pins.network);
        assert.deepEqual(open.control.permissions.methods, []);
        assert.deepEqual(open.control.permissions.events, []);
        assert.deepEqual(open.control.permissions.resources, []);
        stage = 'ML-DSA-65 approval';
        traffic = wire.deriveConnectWalletDirectionKeys(input);
        const body = { accountId, walletCiphertextHex:traffic.walletCiphertextHex,
          accountKey:{ algorithmCode:4, publicKeyHex:wire.bytesToHex(keys.publicKey) } };
        const preimage = wire.buildApprovePreimage({ ...input, ...body, networkId:pins.network, relayToken:session.relayToken });
        const sig = ml_dsa65.sign(preimage, keys.secretKey);
        const signature = { algorithmCode:4, algorithmLabel:'ML-DSA-65',
          signatureHex:wire.bytesToHex(sig), signatureBase64:wire.bytesToBase64(sig) };
        ws.send(wire.encodeApproveConnectFrame(sid, 1, { ...body, signature }));
        close = next().then(frame => {
          const { payload } = wire.decryptConnectEnvelope(traffic.appKey, sid, frame.direction, frame.seq,
            wire.hexToBytes(frame.ciphertext.aeadHex));
          return payload.type === 'control_close';
        }).catch(() => false);
      },
    });
    assert.equal(received, accountId);
    stage = 'encrypted Close';
    assert.equal(await close, true);
    stage = 'teardown';
    const code = await Promise.race([deleted.promise, once(signal, 'abort').then(() => null)]);
    assert.ok([204, 404].includes(code));
    assert.deepEqual(requests, ['register','app','wallet']);
    return accountId;
  } catch (error) {
    // Do not forward native errors with session IDs or wallet links into test output.
    throw new Error('Pairing failed at ' + stage + ' (' + error.name + ').');
  } finally {
    ws?.terminate();
    keys.secretKey.fill(0);
    traffic?.appKey.fill(0);
    traffic?.walletKey.fill(0);
  }
}

test('two wallets prove ownership and close on the Taira relay without account lookups', {
  skip: !binary && 'Set STOCK_CONNECT_RELAY_BINARY to the local iroha-taira-connect binary.',
  timeout: 150_000,
}, async t => {
  const desktop = await loadDesktop();
  const child = spawn(binary, ['0'], { env:{}, stdio:['ignore', 'pipe', 'ignore'] });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null && child.pid) {
      const exit = once(child, 'exit', { signal:AbortSignal.timeout(10_000) });
      child.kill();
      await exit;
    }
  });
  const [line] = await once(child.stdout, 'data', { signal:AbortSignal.timeout(20_000) });
  const match = /^Taira Connect listening on (127\.0\.0\.1:\d+)$/u.exec(line.toString().trim());
  assert.ok(match);
  const local = 'http://' + match[1];
  const signal = AbortSignal.timeout(110_000);
  const status = await fetch(local + prefix + '/status', { signal, redirect:'error' });
  assert.equal(status.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await status.json(), { version:1, network_id:pins.network, transport:'ML-KEM-768',
    frame_max_bytes:196608, session_buffer_max_bytes:262144 });
  assert.equal((await fetch(local + '/v1/connect/session', { method:'POST', signal, redirect:'error' })).status, 404);
  const a = await pair(local, desktop, signal);
  const b = await pair(local, desktop, signal);
  assert.notEqual(a, b);
});
