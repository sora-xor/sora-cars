// node --import tsx scripts/check-stock-pair-live.mjs --live
// The two disposable keys only approve Connect Open with empty permissions.
// No ledger account registration, faucet, transaction or wallet files.
// The exit code covers pairing and teardown. A separate native inspection
// result records whether Torii accepts each paired identity for further use.
import assert from 'node:assert/strict';
import { on } from 'node:events';
import { registerHooks } from 'node:module';
import WebSocket from 'ws';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { AccountIdBytes } from '../../iroha/javascript/iroha_js/dist/accountIdCommitment.js';
import * as wire from '../../iroha-demo-javascript/src/utils/soraswapConnectWire.ts';
import { selectStockRelease } from '../src/chain/stock-profile.ts';
import { TAIRA_MLKEM_PATH as prefix, TAIRA_MLKEM_RELAY } from '../src/chain/taira.ts';
import { pairStockAccount } from './lib/stock-browser.mjs';
import { inspectStockAccount, publicJson, tairaRelayStatus } from './lib/taira-diagnostics.mjs';

const origin = 'http://127.0.0.1:3000';
const { pins } = selectStockRelease({});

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

async function pair(desktop, result) {
  const signal = AbortSignal.timeout(60_000);
  const deleted = Promise.withResolvers();
  const keys = ml_dsa65.keygen();
  const sockets = [];
  let sid, accountId, traffic, closed, cleanupToken;
  let step = 'generate account';

  class LiveSocket extends WebSocket {
    constructor(url, protocols) {
      const target = new URL(url);
      const role = target.searchParams.get('role');
      assert.ok(role === (sockets.length ? 'wallet' : 'app') && sockets.length < 2);
      assert.ok(sid && target.href === 'wss://taira.sora.org' + prefix + '/ws?sid=' + sid + '&role=' + role);
      super(target.href, protocols, {
        ...(role === 'app' ? { origin } : {}),
        followRedirects:false, handshakeTimeout:15_000, maxPayload:196608, perMessageDeflate:false,
      });
      sockets.push(this);
      this.once('open', () => { result[role + 'Connected'] = true; });
      this.on('error', () => { result[role + 'SocketError'] = true; });
    }
  }

  async function fetchImpl(url, init) {
    const target = new URL(url);
    const headers = new Headers(init.headers);
    headers.set('Origin', origin);
    assert.ok(target.origin === pins.baseUrl && !target.search && !target.hash && !target.username && !target.password);
    assert.ok(init.redirect === 'error' && init.credentials === 'omit');
    const path = target.pathname;
    if (init.method === 'DELETE') {
      assert.ok(sid && path === prefix + '/session/' + sid && headers.has('authorization'));
      try {
        const res = await fetch(target, { ...init, headers });
        result.cleanup = res.status;
        result.cleanupCors = res.headers.get('access-control-allow-origin') === origin;
        return res;
      } finally { deleted.resolve(); }
    }
    if (path === '/v1/accounts/inspect') {
      result.pairingInspections++;
      step = 'unexpected account inspection during pairing';
    }
    assert.ok(path === prefix + '/session' && init.method === 'POST' && !headers.has('authorization'));
    const body = JSON.parse(init.body);
    assert.ok(body.network_id === pins.network);
    assert.ok(!sid && body.node === pins.baseUrl && /^[A-Za-z0-9_-]{43}$/u.test(body.sid));
    assert.ok(Buffer.from(body.app_pk, 'base64url').length === 1184);
    sid = body.sid;
    const res = await fetch(target, { ...init, headers });
    result.registration = res.status;
    result.registrationCors = res.headers.get('access-control-allow-origin') === origin;
    // Keep a one-shot fallback if the SDK rejects a malformed registration
    // before it can schedule revocation. Never follow a URL from the JSON.
    if (res.ok) {
      const data = await publicJson(res.clone(), 32_768);
      if (data.sid === sid && /^[A-Za-z0-9_-]{43}$/u.test(data.token_management)) cleanupToken = data.token_management;
    }
    return res;
  }

  try {
    accountId = AccountIdBytes.singleKey('ml-dsa', keys.publicKey).toI105(pins.networkPrefix);
    step = 'session registration';
    const received = await pairStockAccount(pins, { signal, fetchImpl, webSocketImpl:LiveSocket,
      async onQr(uri) {
        step = 'wallet link';
        assert.ok(result.registration === 200 && result.registrationCors);
        const session = desktop.parseIrohaConnectUri(uri);
        assert.ok(session.sid === sid && session.networkId === pins.network && session.transport === TAIRA_MLKEM_RELAY);
        const input = { sid, appPublicKeyHex:session.appPublicKeyHex };
        const request = desktop.buildIrohaConnectApprovalRequest({ session, accountId });
        const ws = new LiveSocket(request.url, request.protocols);
        const messages = on(ws, 'message', { signal, close:['close'] });
        const next = async () => {
          for (;;) {
            const { value, done } = await messages.next();
            assert.ok(!done);
            const frame = wire.decodeConnectFrame(new Uint8Array(value[0]));
            assert.ok(frame.sid === sid && frame.direction === 'app_to_wallet');
            if (frame.control?.type !== 'server_event') return frame;
          }
        };
        step = 'Open';
        const { control } = await next();
        assert.ok(control?.type === 'open' && control.appPublicKeyHex === input.appPublicKeyHex);
        assert.ok(control.constraints.networkId === pins.network);
        assert.deepEqual(control.permissions.methods, []);
        assert.deepEqual(control.permissions.events, []);
        assert.deepEqual(control.permissions.resources, []);
        result.emptyPermissions = true;
        step = 'ML-DSA-65 approval';
        traffic = wire.deriveConnectWalletDirectionKeys(input);
        const body = { accountId, walletCiphertextHex:traffic.walletCiphertextHex,
          accountKey:{ algorithmCode:4, publicKeyHex:wire.bytesToHex(keys.publicKey) } };
        const preimage = wire.buildApprovePreimage({ ...input, ...body, networkId:pins.network, relayToken:session.relayToken });
        const sig = ml_dsa65.sign(preimage, keys.secretKey);
        keys.secretKey.fill(0);
        const signature = { algorithmCode:4, algorithmLabel:'ML-DSA-65',
          signatureHex:wire.bytesToHex(sig), signatureBase64:wire.bytesToBase64(sig) };
        ws.send(wire.encodeApproveConnectFrame(sid, 1, { ...body, signature }));
        result.approvalSent = true;
        step = 'approval verification';
        closed = next().then(frame => {
          const { payload } = wire.decryptConnectEnvelope(traffic.appKey, sid, frame.direction, frame.seq,
            wire.hexToBytes(frame.ciphertext.aeadHex));
          return payload.type === 'control_close';
        }).catch(() => false);
      },
    });
    assert.ok(received === accountId && result.pairingInspections === 0 && result.approvalSent);
    result.paired = true;
    step = 'encrypted Close';
    assert.ok(await closed);
    result.encryptedClose = true;
  } catch {
    // SDK and socket errors can contain session tokens or account addresses.
    result.failedAt = step;
  } finally {
    keys.secretKey.fill(0);
    traffic?.appKey.fill(0);
    traffic?.walletKey.fill(0);
    if (result.registration === 200) {
      const timer = setTimeout(deleted.resolve, 8_000);
      await deleted.promise;
      clearTimeout(timer);
      if (cleanupToken && ![204, 404].includes(result.cleanup)) {
        result.cleanupRetry = true;
        await fetchImpl(pins.baseUrl + prefix + '/session/' + sid, {
          method:'DELETE', headers:{ Authorization:'Bearer ' + cleanupToken }, signal:AbortSignal.timeout(5_000),
          redirect:'error', credentials:'omit', cache:'no-store',
        }).catch(() => {});
      }
      result.revoked = [204, 404].includes(result.cleanup);
    }
    for (const socket of sockets) socket.terminate();
  }
  return accountId;
}

async function main() {
  const desktop = await loadDesktop();
  if (process.argv.length !== 3 || process.argv[2] !== '--live') {
    console.error('Skipped. Pass --live to create and revoke two disposable Taira Connect sessions.');
    process.exitCode = 2;
    return;
  }
  const report = { date:new Date().toISOString(), origin, route:prefix, network:pins.network, wallets:[] };
  try {
    assert.ok(pins.baseUrl === 'https://taira.sora.org' && pins.networkPrefix === 369 && pins.connectTransport === TAIRA_MLKEM_RELAY);
    const status = await fetch(pins.baseUrl + prefix + '/status', {
      signal:AbortSignal.timeout(15_000), headers:{ Origin:origin }, redirect:'error', credentials:'omit',
    });
    report.status = status.status;
    report.relayVerified = tairaRelayStatus(await publicJson(status, 4096));
    assert.ok(report.relayVerified);
    const accounts = new Set();
    for (let i = 0; i < 2; i++) {
      const result = { paired:false, pairingInspections:0 };
      report.wallets.push(result);
      const accountId = await pair(desktop, result);
      assert.ok(result.revoked);
      if (result.paired) {
        accounts.add(accountId);
        result.nativeInspection = await inspectStockAccount(pins, origin, accountId);
      }
    }
    report.distinct = accounts.size === 2;
    report.inspectionOk = report.wallets.every(w => w.nativeInspection?.accepted);
    assert.ok(report.distinct && report.wallets.every(w => w.paired && w.pairingInspections === 0
      && w.emptyPermissions && w.encryptedClose && w.cleanupCors && !w.cleanupRetry));
    report.pairingOk = true;
  } catch {
    report.pairingOk = false;
    process.exitCode = 1;
  }
  console.log(JSON.stringify(report));
}

await main();
