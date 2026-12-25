// Local protocol test. Use the desktop wallet's wire implementation and the
// public Connect vectors, replacing only the transport and local consent.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { promisify } from 'node:util';
import { hkdfSync } from 'node:crypto';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import * as wire from '../../iroha-demo-javascript/src/utils/soraswapConnectWire.ts';
import { parseStockSelection, stockCars } from '../../iroha-demo-javascript/src/utils/stockReview.ts';
import { stockFinalityNotice } from '../src/ui/stock-finality.ts';
import { TAIRA_BLS_STOCK_NETWORK_ID as walletTairaBls, matchesStockFinalityProfile } from '../../iroha-demo-javascript/src/utils/firstReleaseNetworkIdentity.ts';
import { selectStockRelease } from '../src/chain/stock-profile.ts';
import { MINAMOTO_NETWORK_PREFIX, MINAMOTO_TORII_URL, MINAMOTO_CHAIN_ID, SORA_XOR_ASSET_DEFINITION_ID, TAIRA_NETWORK_PREFIX, TAIRA_TORII_URL } from '../../iroha-demo-javascript/src/utils/firstReleaseNetworkIdentity.ts';
import { inspectStockEntryPayloadV1 } from '../../iroha/javascript/iroha_js/dist/stockSettlement.js';
import { gameHashLiteralV1, gameMessageHashV1 } from '../../iroha/javascript/iroha_js/dist/game.js';
import { STOCK_APPLICATION_ID_V1, STOCK_REPLAY_PROFILE_ID_V1 } from '../../iroha/javascript/iroha_js/dist/noritoGameRegistry.js';
import {
  browserSignedTransactionHashHex, browserTransactionPayloadHashHex, validateBrowserInstructionTransactionSignable,
} from '../../iroha/javascript/iroha_js/dist/public/transactionCodec.js';
import { AccountIdBytes } from '../../iroha/javascript/iroha_js/dist/accountIdCommitment.js';
import { inspectToriiAccountIdentityViaNativeTransport } from '../../iroha/javascript/iroha_js/dist/nativeAccountInspection.js';
import { NetworkId } from '../../iroha/javascript/iroha_js/dist/networkId.js';
import { encodeStockAdmissionV1 } from '../../iroha/javascript/iroha_js/dist/game.js';
import { certificate, checkpointFor, checkStockEntry, entryError, entryHints, pairStockAccount, prepareEntry, readPlaying, readRecovery, validateStockTransport } from './lib/stock-browser.mjs';
import { stockConnectTransport, stockTransactionTransport } from './lib/stock-connect.mjs';
import { assertStockFee } from './lib/stock-fees.mjs';
import { replayRace, StockRun } from '../src/network/stock-race.ts';
import { LIVERIES } from '../src/game/rules.ts';
import { TAIRA_TORII_URL as gameTorii, TAIRA_NETWORK_PREFIX as gamePrefix, TAIRA_XOR_ASSET_DEFINITION as gameXor,
  TAIRA_MLKEM_PATH } from '../src/chain/taira.ts';

const vector = JSON.parse(readFileSync(new URL('../../iroha/fixtures/connect/session_vectors.json', import.meta.url)));
const approval = vector.approval;
const { secretKey, publicKey } = ml_dsa65.keygen(new Uint8Array(hkdfSync('sha512',
  Buffer.from(approval.account_private_key_seed_hex, 'hex'), 'iroha:ml-dsa:keygen:v1', 'iroha:ml-dsa:fips204:keypair', 32)));
assert.equal(wire.bytesToHex(publicKey), approval.account_public_key_hex);
const keys = [1,2,3,4,5].map(i => ml_dsa65.keygen(Buffer.alloc(32, i)));
const pins = { network:vector.network_id, baseUrl:'https://torii.example', networkPrefix:753, xorAssetDefinition:'6TEAJqbb8oEPmLncoNiMRbLEK6tw' };
const drivers = keys.slice(3).map(({publicKey}) => AccountIdBytes.singleKey('ml-dsa', publicKey).toI105(pins.networkPrefix));
const sessionId = gameHashLiteralV1(Buffer.alloc(32, 3));
const manifest = {
  version:1, application_id:gameHashLiteralV1(Buffer.from(STOCK_APPLICATION_ID_V1, 'hex')),
  profile_id:gameHashLiteralV1(Buffer.from(STOCK_REPLAY_PROFILE_ID_V1, 'hex')),
  application_parameters:[0,0,0,0], min_participants:2, max_participants:2, batch_ticks:6, max_ticks:8100,
  max_input_bytes:12, max_participant_data_bytes:1, access:{kind:'public',public_key:null},
  payout_policy:{kind:'equal_winners_or_refund',value:null},
};
const manifestHash = gameHashLiteralV1(gameMessageHashV1(pins.network, 'session-manifest', manifest));
const joining = 'JoinGameSessionV1';
const relayStatus = { version:1, network_id:walletTairaBls, transport:'ML-KEM-768',
  frame_max_bytes:196608, session_buffer_max_bytes:262144 };
const starting = 'StartGameSessionV1';
const commit = 'CommitStockCheckpointV1';
const inspect = body => ({ ...body, kind:'single_key', curve_id:2, algorithm:'ml-dsa', controller:{ status:'absent' },
  account_id_hex:AccountIdBytes.fromI105(body.account_id).id.canonicalHex });
function signature(message) {
  const sig = ml_dsa65.sign(message, secretKey);
  return {algorithmCode:4, algorithmLabel:'ML-DSA-65', signatureHex:wire.bytesToHex(sig),signatureBase64:wire.bytesToBase64(sig)};
}

export function fixture(operation, deployment = pins) {
  const pins = deployment;
  const sessionPath = (pins.connectTransport ? TAIRA_MLKEM_PATH : '/v1/connect') + '/session';
  const row = { version:1, network_id:pins.network, session_id:sessionId, profile_id:manifest.profile_id,
    manifest, manifest_hash:manifestHash, asset_definition:pins.xorAssetDefinition, stake:'2',
    revision:operation === commit ? 4 : operation === starting ? 3 : 2, epoch:0, next_tick:0,
    input_commitments:[], input_reveals:[], pending_certificate:null, checkpoint:null,
    transcript_anchors:[], forced_batches:[], result:null, verification_id:null, terminal_at_height:null,
    deadline_height:240, phase:{kind:'lobby',value:null}, resources:[], item_stakes:[], payout_claims:[],
    participants:keys.slice(0, operation === starting || operation === commit ? 2 : 1).map(({publicKey}, i) => ({
      account:drivers[i], input_key:'ee01a00f' + wire.bytesToHex(publicKey).toUpperCase(), application_data:[i], dnf_at_tick:null,
    })) };
  const terms = { operation, sessionId, track:0, capacity:2, deadline:'240', car:5, stake:'2', maxFee:'0.25' };
  const called = [], state = { transport:{
    enabled:true, policy:{frame_max_bytes:96_000,session_buffer_max_bytes:256_000},
  }, capacityReads:0, capabilities:{
    version:1, network_id:pins.network, enabled:true, native_game_sessions:true, fee_asset_id:pins.xorAssetDefinition,
    profiles:[{profile_id:manifest.profile_id, qualified:false}], execution_transport_ready:false,
  } };
  let socket, registration, traffic;
  const token = i => Buffer.alloc(32, i).toString('base64url');
  class Socket extends EventTarget {
    readyState = 0;
    constructor(url) {
      super();
      assert.equal(new URL(url).origin, pins.baseUrl.replace('https:', 'wss:'));
      socket = this;
    }
    close() { this.readyState=3; this.dispatchEvent(new Event('close')); }
    reply(frame) { this.dispatchEvent(new MessageEvent('message', {data:frame})); }
    send(bytes) {
      const frame = wire.decodeConnectFrame(bytes);
      if (frame.kind === 'control') {
        assert.equal(frame.control.type,'open');
        state.methods = frame.control.permissions?.methods;
        called.push('open');
        return;
      }
      const { payload } = wire.decryptConnectEnvelope(traffic.appKey, registration.sid, frame.direction, frame.seq,
        wire.hexToBytes(frame.ciphertext.aeadHex));
      if (payload.type === 'control_close') {
        // The wallet detaches on encrypted Close. Only then may Torii
        // remove the registration without racing delivery of that frame.
        queueMicrotask(() => this.close());
        return;
      }
      assert.equal(payload.type,'sign_request_tx');
      state.tx = wire.hexToBytes(payload.txBytesHex);
      state.frameLength = bytes.byteLength;
      const hash = browserTransactionPayloadHashHex(state.tx, pins.networkPrefix);
      called.push('approve');
      const seq = 2, sid = registration.sid, direction='wallet_to_app';
      const aead = wire.encryptConnectEnvelope(traffic.walletKey, sid, direction, seq,
        {type:'sign_result_ok', signature:signature(wire.hexToBytes(hash))});
      if (state.change) row.revision++;
      queueMicrotask(() => this.reply(wire.encodeCiphertextConnectFrame({sid,direction,seq,aead})));
    }
  }
  const opts = {
    getGameplayKey:async () => keys[2].publicKey, webSocketImpl:Socket,
    async fetchImpl(url, init) {
      const parsed = new URL(url);
      assert.equal(parsed.origin, pins.baseUrl);
      assert.equal(init.credentials,'omit');
      assert.equal(init.redirect,'error');
      if (init.method === 'DELETE') {
        state.revoked = parsed.pathname === sessionPath + '/' + registration.sid
          && init.headers.Authorization === 'Bearer ' + token(3) && !parsed.search;
        return new Response(null,{status:204});
      }
      if (parsed.pathname === '/v1/games/capabilities') {
        state.capacityReads++;
        return Response.json({...state.capabilities, connect_transport:state.transport});
      }
      if (parsed.pathname === '/v1/games/sessions/' + sessionId.slice(5, 69).toLowerCase()) return Response.json(row);
      assert.equal(init.method, 'POST');
      if (parsed.pathname === '/v1/pipeline/transactions') {
        called.push('submit');
        const hash = browserSignedTransactionHashHex(init.body, pins.networkPrefix);
        assert.equal(hash, state.hash);
        if (state.lost) throw new Error('response lost');
        // Torii's minimal acknowledgement: no body, both identity headers.
        return new Response(null, { status:202, headers:{ 'x-iroha-entrypoint-hash':hash, 'x-iroha-signed-transaction-hash':hash } });
      }
      const body = JSON.parse(init.body);
      if (parsed.pathname === '/v1/accounts/inspect') return Response.json(inspect(body));
      assert.equal(parsed.pathname, sessionPath);
      const { node, ...identity } = body;
      assert.equal(node,pins.baseUrl);
      registration = identity;
      const uri = (role,n) => 'iroha://connect?' + new URLSearchParams({...identity,node,v:'1',role,token:token(n),relay:token(4)});
      return Response.json({...identity,wallet_uri:uri('wallet',1),app_uri:uri('app',2),
        token_app:token(2),token_wallet:token(1),token_management:token(3),token_relay:token(4)});
    },
  };
  const hooks = {
    async onQr(uri) {
      assert.equal(new URL(uri).searchParams.get('token'), token(1));
      const input = {sid:registration.sid, appPublicKeyHex:Buffer.from(registration.app_pk,'base64url').toString('hex')};
      traffic = wire.deriveConnectWalletDirectionKeys(input);
      const accountKey = { algorithmCode:4, publicKeyHex:approval.account_public_key_hex };
      const accountId = pins.connectTransport
        ? AccountIdBytes.singleKey('ml-dsa', publicKey).toI105(pins.networkPrefix) : approval.account_id;
      const body = {accountKey, accountId, walletCiphertextHex:traffic.walletCiphertextHex};
      const preimage = wire.buildApprovePreimage({...input, ...body, networkId:pins.network, relayToken:token(4)});
      socket.readyState=1;
      socket.dispatchEvent(new Event('open'));
      socket.reply(wire.encodeApproveConnectFrame(input.sid,1,{...body,signature:signature(preimage)}));
    },
    onSigned(hash) { called.push('signed'); state.hash = hash; },
  };
  return { row, terms, pins, opts, hooks, called, state };
}

test('browser deployment defaults and car IDs agree with the first-release wallet', () => {
  assert.equal(gameTorii,TAIRA_TORII_URL);
  assert.equal(gamePrefix,TAIRA_NETWORK_PREFIX);
  assert.equal(gameXor,SORA_XOR_ASSET_DEFINITION_ID);
  assert.deepEqual(LIVERIES.map(car=>car.name + ' ' + car.japanese),[...stockCars]);
});

test('the original Taira release defaults to the versioned Connect relay, without retry', async () => {
  const env = { VITE_TAIRA_CONNECT:'taira-mlkem-v1' };
  const relay = selectStockRelease(env);
  assert.deepEqual(selectStockRelease({}), relay);
  assert.equal(selectStockRelease({ VITE_TAIRA_NETWORK_ID:pins.network }).pins.connectTransport, undefined);
  assert.equal(relay.accountProtocol, 'ml-kem-768');
  assert.equal(relay.pins.connectTransport, env.VITE_TAIRA_CONNECT);
  assert.throws(() => selectStockRelease({ ...env, VITE_TAIRA_NETWORK_ID:pins.network }), /original Taira/u);
  for (const change of [{ baseUrl:'https://other.example' }, { network:pins.network },
    { networkPrefix:753 }, { connectTransport:'legacy' }]) {
    assert.throws(() => stockConnectTransport({ ...relay.pins, ...change }), /transport or network/u);
  }
  const paths = [];
  const fetchImpl = async (url, opts) => {
    paths.push(new URL(url).pathname);
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.credentials, 'omit');
    return new Response(null, { status:400 });
  };
  for (const [value, expected] of [[undefined, '/v1/connect/ml-kem-768/v1/session'], ['ml-kem-768', '/v1/connect/session'],
    ['x25519', '/v1/connect/session'],
    [env.VITE_TAIRA_CONNECT, '/v1/connect/ml-kem-768/v1/session']]) {
    const { pins: selected } = selectStockRelease({ VITE_TAIRA_CONNECT:value });
    await assert.rejects(pairStockAccount(selected, {
      signal:AbortSignal.timeout(15_000), fetchImpl, onQr() { assert.fail('unexpected link'); },
    }), /HTTP 400/u);
    assert.deepEqual(paths.splice(0), [expected]);
  }
  const selected = stockConnectTransport(relay.pins, fetchImpl);
  assert.throws(() => selected.fetchImpl('https://other.example/v1/connect/session'), /origin/u);
  assert.throws(() => selected.fetchImpl(gameTorii + '/v1/connect/session?target=other'), /Connect request/u);
  assert.throws(() => new selected.webSocketImpl('wss://other.example/v1/connect/ws'), /socket/u);
});

test('Taira reset overrides require a canonical checked genesis at build time', () => {
  const network = gameHashLiteralV1(Buffer.alloc(32, 1));
  const select = value => selectStockRelease({ VITE_TAIRA_NETWORK_ID: value });
  assert.equal(select(network).pins.network, network);
  const original = select(undefined).pins.network;
  assert.equal(original, walletTairaBls);
  assert.match(stockFinalityNotice(original), /BLS/u);
  assert.equal(stockFinalityNotice(network), '');
  assert.equal(matchesStockFinalityProfile(original, gamePrefix, undefined), false);
  assert.equal(matchesStockFinalityProfile(original, gamePrefix, 'taira-bls-testnet'), true);
  assert.equal(matchesStockFinalityProfile(network, gamePrefix, 'taira-bls-testnet'), false);
  assert.equal(matchesStockFinalityProfile(network, gamePrefix, undefined), true);
  for (const invalid of [network.slice(0, 69), network + ' ', 'wrong',
    network.slice(0, -1) + (network.endsWith('0') ? '1' : '0')]) {
    assert.throws(() => select(invalid));
  }
});

test('a Minamoto release pins the wallet profile and never falls back to Taira or X25519', () => {
  const network = gameHashLiteralV1(Buffer.alloc(32, 1));
  const taira = selectStockRelease({});
  assert.equal(taira.profile, 'taira');
  assert.equal(taira.pins.baseUrl, TAIRA_TORII_URL);
  assert.equal(taira.pins.networkPrefix, TAIRA_NETWORK_PREFIX);
  const asset = '62Fk4FPcMuLvW5QjDGNF2a4jAmjM'; // synthetic canonical test definition
  const build = { VITE_STOCK_PROFILE: 'minamoto', VITE_STOCK_NETWORK_ID: network,
    VITE_STOCK_XOR_ASSET_DEFINITION: asset, VITE_TAIRA_CONNECT: 'x25519' };
  const release = selectStockRelease(build);
  assert.equal(release.profile, 'minamoto');
  assert.equal(release.label, 'MINAMOTO MAINNET');
  assert.equal(release.accountProtocol, 'ml-kem-768');
  assert.deepEqual(release.pins, { network, baseUrl: MINAMOTO_TORII_URL,
    networkPrefix: MINAMOTO_NETWORK_PREFIX, xorAssetDefinition: asset });
  assert(Object.isFrozen(release) && Object.isFrozen(release.pins));
  assert.throws(() => selectStockRelease({ VITE_STOCK_NETWORK_ID: network }));
  for (const overrides of [
    { VITE_STOCK_PROFILE: 'other' }, { VITE_STOCK_PROFILE: 'taira' },
    { VITE_STOCK_NETWORK_ID: '' }, { VITE_STOCK_NETWORK_ID: taira.pins.network },
    { VITE_TAIRA_NETWORK_ID: network }, { VITE_STOCK_NETWORK_ID: network + ' ' },
    { VITE_STOCK_NETWORK_ID: network.slice(0, -1) + (network.endsWith('0') ? '1' : '0') },
    { VITE_STOCK_XOR_ASSET_DEFINITION: 'other' }, { VITE_STOCK_XOR_ASSET_DEFINITION: asset + ' ' },
    { VITE_STOCK_XOR_ASSET_DEFINITION: undefined, VITE_XOR_ASSET_DEFINITION: asset },
    { VITE_STOCK_XOR_ASSET_DEFINITION: SORA_XOR_ASSET_DEFINITION_ID },
  ]) assert.throws(() => selectStockRelease({ ...build, ...overrides }));
});

test('release identities match the public genesis profile contract in Iroha', () => {
  const source = readFileSync(new URL('../../iroha/crates/iroha_deploy/src/genesis/profile.rs', import.meta.url), 'utf8');
  for (const [name, type, value] of [
    ['PUBLIC_NEXUS_CHAIN_ID', '&str', JSON.stringify(MINAMOTO_CHAIN_ID)],
    ['NEXUS_CHAIN_DISCRIMINANT', 'u16', MINAMOTO_NETWORK_PREFIX],
    ['TAIRA_CHAIN_DISCRIMINANT', 'u16', TAIRA_NETWORK_PREFIX],
    ['TAIRA_XOR_ASSET_DEFINITION_ID', '&str', JSON.stringify(gameXor)],
  ]) assert(source.includes(`pub const ${name}: ${type} = ${value};`), 'Wrong wallet or game release constant ' + name);
  assert.throws(() => selectStockRelease({ VITE_XOR_ASSET_DEFINITION: '62Fk4FPcMuLvW5QjDGNF2a4jAmjM' }));
  assert.throws(() => selectStockRelease({ VITE_STOCK_XOR_ASSET_DEFINITION: gameXor }));
});

test('Stock discovery reports exact circuit and occupancy hints without inventing missing seats', async t => {
  const { row } = fixture(joining);
  const id = n => gameHashLiteralV1(Buffer.alloc(32, n));
  const items = [
    { ...row, stake:'invalid' },
    { ...row, network_id:id(11) },
    { ...row, manifest:{ ...manifest, application_parameters:[1,0,0,1] } },
    { ...row, manifest:{ ...manifest, application_parameters:[3,0,0,0] } },
    { ...row, manifest:{ ...manifest, max_participants:9 } },
    { ...row, participants:[{}, {}, {}] },
    { ...row, participants:{length:0} },
    row,
    { ...row, session_id:id(5), participants:[], manifest:{ ...manifest, application_parameters:[2,0,0,0], max_participants:8 } },
    { ...row, session_id:id(7), participants:undefined, manifest:{ ...manifest, application_parameters:undefined, max_participants:undefined } },
    { ...fixture(starting).row, session_id:id(9) },
  ];
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.origin, pins.baseUrl);
    assert.equal(url.pathname, '/v1/games/sessions');
    return Response.json({ version:1, network_id:pins.network, items });
  });
  const result = await entryHints(pins, 'list', new AbortController().signal);
  assert.deepEqual(result.items, [
    { sessionId, stake:'2', track:0, capacity:2, count:1 },
    { sessionId:id(5), stake:'2', track:2, capacity:8, count:0 },
    { sessionId:id(7), stake:'2' },
    { sessionId:id(9), stake:'2', track:0, capacity:2, count:2 },
  ]);
});

test('Stock discovery reads a full page of ML-DSA grids and advances over filtered pages', async t => {
  const { row } = fixture(joining);
  const id = n => gameHashLiteralV1(Buffer.alloc(32, n));
  const participants = Array.from({ length:8 }, () => ({ ...row.participants[0], account:approval.account_id }));
  const items = Array.from({ length:32 }, (_, i) => ({
    ...row, session_id:id(2*i+1), manifest:{ ...manifest, max_participants:8 }, participants,
  }));
  const replies = [
    { items, next_cursor:id(63) },
    { items:[], next_cursor:id(87) },
    { items:[row], next_cursor:id(87) },
    { items:[], next_cursor:id(3) },
    { items:[row], next_cursor:'https://invalid.example/' },
  ];
  const cursors = [null, '3f'.repeat(32), ...Array(3).fill('57'.repeat(32))];
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.origin, pins.baseUrl);
    assert.equal(url.searchParams.get('application_id'), manifest.application_id);
    assert.equal(url.searchParams.get('profile_id'), manifest.profile_id);
    assert.equal(url.searchParams.get('cursor'), cursors.shift());
    const reply = replies.shift();
    const body = JSON.stringify({ version:1, network_id:pins.network, ...reply });
    const length = Buffer.byteLength(body);
    if (reply.items === items) assert.ok(length > 1_000_000);
    return new Response(body, { headers:{ 'Content-Type':'application/json', 'Content-Length':String(length) } });
  });
  const page = cursor => entryHints(pins, 'list', new AbortController().signal, cursor);
  const full = await page();
  assert.equal(full.items.length, 32);
  assert.ok(full.items.every(item => item.count === 8 && item.capacity === 8));
  assert.equal(full.nextCursor, id(63));
  assert.deepEqual(await page(full.nextCursor), { items:[], nextCursor:id(87) });
  for (let i = 0; i < 3; i++) assert.equal((await page(id(87))).nextCursor, undefined);
  await assert.rejects(page('untrusted'), /Invalid lobby cursor/);
  assert.equal(cursors.length, 0);
});

test('Stock keeps separate byte and row bounds on list and single responses', async t => {
  const headers = { 'Content-Type':'application/json' };
  const tooLarge = 4 * 1024 * 1024 + 1;
  const replies = [
    new Response('{}', { headers:{ ...headers, 'Content-Length':String(tooLarge) } }),
    new Response(new Uint8Array(tooLarge), { headers }),
    Response.json({ version:1, network_id:pins.network, items:Array(33).fill(null) }),
    new Response(new Uint8Array(512 * 1024 + 1), { headers }),
  ];
  t.mock.method(globalThis, 'fetch', async () => replies.shift());
  const get = action => entryHints(pins, action, new AbortController().signal);
  await assert.rejects(get('list'), /No bounded JSON/);
  await assert.rejects(get('list'), /exceeds the lobby bound/);
  await assert.rejects(get('list'), /Invalid lobby page/);
  await assert.rejects(get('height'), /exceeds the lobby bound/);
});

// Decode exactly what crossed the encrypted channel using the same wallet
// selection schema and signable verifier as the desktop Stock entry path.
async function checkWalletSelection(f, review, quotedCreationTimeMs) {
  const {operation,sessionId,manifestHash,stake,maxFee} = review;
  const intent = parseStockSelection({operation,sessionId,manifestHash,stake,maxFee,
    ...(operation === joining ? {car:review.car,inputKeyDigestHex:review.inputKeyDigestHex} : {}),
    ...(operation === 'OpenGameSessionV1' ? {joinDeadlineHeight:review.deadline} : {})});
  const payloadBytes = f.state.tx;
  assert.equal(f.state.frameLength,payloadBytes.byteLength + 472);
  const networkId = NetworkId.parse(pins.network);
  const authority = approval.account_id;
  const nativeIdentity = await inspectToriiAccountIdentityViaNativeTransport({
    accountId:authority,networkId,baseUrl:pins.baseUrl,
  },async ({body})=>inspect(JSON.parse(body)));
  const accepted = validateBrowserInstructionTransactionSignable({
    authority,nativeIdentity,networkId,baseUrl:pins.baseUrl,networkPrefix:pins.networkPrefix,
    signingPublicKey:publicKey,payloadBytes,payloadHashHex:browserTransactionPayloadHashHex(payloadBytes,pins.networkPrefix),
  });
  const {body,ttlMs,creationTimeMs} = inspectStockEntryPayloadV1(accepted,gameXor,intent.maxFee,intent.operation);
  if (quotedCreationTimeMs !== undefined) assert.equal(creationTimeMs,BigInt(quotedCreationTimeMs));
  assert.equal(ttlMs,120_000n);
  assert.equal((body.input ?? body.reveal ?? body).session_id,intent.sessionId);
  assert.throws(()=>inspectStockEntryPayloadV1(accepted,gameXor,'0.26',intent.operation));
  if (operation === joining) {
    assert.equal(body.expected_stake,intent.stake);
    assert.equal(body.expected_manifest_hash,intent.manifestHash);
    assert.equal(body.expected_asset_definition,gameXor);
    assert.equal(body.application_data[0],intent.car);
    assert.equal(body.input_key.slice(8).toLowerCase(),wire.bytesToHex(keys[2].publicKey));
  }
  if (operation === 'OpenGameSessionV1') {
    assert.equal(String(body.join_deadline_height),intent.joinDeadlineHeight);
    assert.equal(body.stake,intent.stake);
  }
  if (operation === commit) {
    assert.equal(body.checkpoint.checkpoint.tick,review.terminal.tick);
    assert.throws(() => parseStockSelection({ ...intent, operation:'CommitGameCheckpointV1' }));
    assert.throws(() => inspectStockEntryPayloadV1(accepted,gameXor,intent.maxFee,'CommitGameCheckpointV1'));
  }
  return body;
}

test('native account pairing uses ML-KEM, verifies the wallet and revokes without any spending permission', async () => {
  const f = fixture(joining);
  const id = await pairStockAccount(pins, {
    ...f.opts, signal:new AbortController().signal,
    async onQr(uri) {
      assert.equal(Buffer.from(new URL(uri).searchParams.get('app_pk'), 'base64url').length, 1184);
      await f.hooks.onQr(uri);
    },
  });
  assert.equal(id, approval.account_id);
  assert.deepEqual(f.state.methods, []);
  assert.deepEqual(f.called, ['open']);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.state.revoked, true);
});

test('Taira proof of control cannot authorize Open when native account inspection rejects the same key', async () => {
  const { pins: release } = selectStockRelease({});
  const f = fixture('OpenGameSessionV1', release);
  const id = AccountIdBytes.singleKey('ml-dsa', publicKey).toI105(release.networkPrefix);
  const inspections = [];
  f.state.capabilities.current_height = '22407';
  const opts = { ...f.opts, signal:AbortSignal.timeout(30_000), async fetchImpl(url, init) {
    const path = new URL(url).pathname;
    if (path === TAIRA_MLKEM_PATH + '/status') return Response.json(relayStatus);
    if (path === '/status') return Response.json({ sumeragi:{mode_tag:'npos'} });
    if (path === '/v1/bridge/finality/22407') return Response.json({ block_header:{height:22407},
      committee:keys.slice(0,4).map(({publicKey}) => ({public_key:'ee01a00f' + wire.bytesToHex(publicKey).toUpperCase()})) });
    if (path !== '/v1/accounts/inspect') return f.opts.fetchImpl(url, init);
    inspections.push(JSON.parse(init.body).account_id);
    return Response.json({ code:'query_validation_failed' }, { status:400 });
  } };
  assert.equal(await pairStockAccount(release, { ...opts, onQr:f.hooks.onQr }), id);
  assert.deepEqual(f.state.methods, []);
  assert.deepEqual(inspections, []);
  const room = await prepareEntry(release, { ...f.terms, stake:'1', maxFee:'0.01' }, opts);
  await assert.rejects(room.submit(f.hooks));
  assert.deepEqual(inspections, [id]);
  assert.deepEqual(f.state.methods, ['sign_transaction']);
  assert.deepEqual(f.called, ['open', 'open']);
  assert.equal(f.state.tx, undefined);
});

test('Stock registration refusal never downgrades, shows a QR or echoes Torii response data', async () => {
  let attempts = 0;
  const opts = {
    signal:new AbortController().signal, onQr:assert.fail,
    async fetchImpl(url, init) {
      assert.equal(new URL(url).pathname, '/v1/connect/session');
      assert.equal(JSON.parse(init.body).app_pk.length, 1579);
      attempts++;
      return new Response('secret-token', { status:400 });
    },
  };
  const refused = error => {
    assert.match(entryError(error), /HTTP 400.*ML-KEM-768/);
    assert.doesNotMatch(String(error), /secret-token/);
    return true;
  };
  await assert.rejects(pairStockAccount(pins, opts), refused);
  assert.equal(attempts, 1);
  const f = fixture('OpenGameSessionV1');
  const entry = await prepareEntry(pins, f.terms, { ...f.opts, fetchImpl:(url, init) =>
    new URL(url).pathname === '/v1/connect/session' ? opts.fetchImpl(url, init) : f.opts.fetchImpl(url, init) });
  await assert.rejects(entry.submit({ onQr:assert.fail, onSigned:assert.fail }), refused);
  assert.equal(attempts, 2);
  assert.deepEqual(f.called, []);
});

for (const operation of ['OpenGameSessionV1', joining, starting]) {
  test(operation + ' uses the native wallet KEM, signature and one exact submission', {timeout:30_000}, async () => {
    const f = fixture(operation);
    f.row.stake = f.terms.stake = '1';
    f.terms.maxFee = '0.0125';
    const entry = await prepareEntry(pins, f.terms, f.opts);
    assert.equal(entry.review.manifestHash,manifestHash);
    assert.equal(entry.review.stake,'1');
    assert.equal(entry.review.maxFee,'0.0125');
    assert.equal(entry.review.car, operation === joining ? 5 : undefined);
    const result = await entry.submit(f.hooks);
    assert.equal(result.admitted,true);
    assert.deepEqual(f.state.methods, ['sign_transaction']);
    assert.deepEqual(f.called,['open','approve','signed','submit']);
    assert.equal(f.state.capacityReads,operation === starting ? 0 : 1);
    assert.equal(result.hash,f.state.hash);
    await checkWalletSelection(f,entry.review);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(f.state.revoked,true);
    await assert.rejects(entry.submit(f.hooks), /single use/);
  });
}

function setGridSize(row, capacity) {
  row.manifest = {...manifest,max_participants:capacity};
  row.manifest_hash = gameHashLiteralV1(gameMessageHashV1(pins.network,'session-manifest',row.manifest));
}

test('the 1 XOR fee ceiling uses canonical decimals without rounding or binary floats', () => {
  for (const fee of ['0.000000001', '0.01', '0.012499999999999999', '0.0125']) {
    assert.doesNotThrow(() => assertStockFee('1', fee));
  }
  for (const fee of ['0', '0.01250', '0.012500000000000001', '0.013', '1e-6', '-0.01', ' 0.01', 0.01]) {
    assert.throws(() => assertStockFee('1', fee));
  }
  for (const stake of ['01', '1.0', ' 1', '1e0', undefined]) {
    assert.throws(() => assertStockFee(stake, '0.25'));
  }
  assert.doesNotThrow(() => assertStockFee('3', '0.25'));
});

test('1 XOR refuses excessive individual fees before opening a session or creating a gameplay key', async () => {
  for (const operation of ['OpenGameSessionV1', joining, starting, commit]) {
    const f = fixture(operation);
    for (const maxFee of ['0.012500000000000001', '0.0126', '1', '61.1002']) {
      const options = { ...f.opts, fetchImpl:assert.fail, getGameplayKey:assert.fail };
      await assert.rejects(prepareEntry(pins,{...f.terms,stake:'1',maxFee},options),
        error => /at most 0\.0125 XOR/u.test(entryError(error)));
      assert.deepEqual(f.called,[]);
    }
  }
});

test('1 XOR Open and Join reject a foreign network, absent Stock profile or wrong asset before pairing', async () => {
  for (const operation of ['OpenGameSessionV1', joining]) {
    for (const [change,reason] of [
      [{network_id:sessionId}, /Unexpected network/],
      [{enabled:false}, /Stock race profile/],
      [{native_game_sessions:false}, /Stock race profile/],
      [{profiles:undefined}, /Stock race profile/],
      [{profiles:[{profile_id:sessionId, qualified:true}]}, /Stock race profile/],
      [{fee_asset_id:'different'}, /pinned XOR asset/],
    ]) {
      const f = fixture(operation);
      f.row.stake = f.terms.stake = '1';
      f.terms.maxFee = '0.01';
      Object.assign(f.state.capabilities, change);
      const request = await prepareEntry(pins,f.terms,f.opts);
      await assert.rejects(request.submit(f.hooks), reason);
      assert.deepEqual(f.called,[]);
    }
  }
});

test('release checks validate Connect capacity independently of the advertised profiles', () => {
  const { state } = fixture(joining);
  validateStockTransport(sessionId, 2, state.transport);
  assert.throws(() => validateStockTransport(sessionId, 2, undefined), /Connect capacity/);
  state.transport.policy.session_buffer_max_bytes = 128;
  assert.throws(() => validateStockTransport(sessionId, 2, state.transport), /Connect capacity/);
  assert.equal(entryError(new Error('private server reply'), 'Metadata unavailable'), 'Metadata unavailable');
});

test('new commitments budget the complete grid and both Connect limits before pairing', async () => {
  const open = 'OpenGameSessionV1';
  for (const [operation, capacity, frame, buffer, allowed] of [
    [open,6,96_000,96_000,true], [open,7,96_000,192*1024,false],
    [joining,8,192*1024,96_000,false], [joining,8,192*1024,192*1024,true],
  ]) {
    const f = fixture(operation);
    setGridSize(f.row,capacity);
    f.state.transport.policy = {frame_max_bytes:frame,session_buffer_max_bytes:buffer};
    const entry = await prepareEntry(pins, {...f.terms,capacity}, f.opts);
    if (allowed) {
      assert.equal((await entry.submit(f.hooks)).admitted,true);
    } else {
      await assert.rejects(entry.submit(f.hooks), /Connect capacity/);
      assert.deepEqual(f.called,[]);
    }
    assert.equal(f.state.capacityReads,1);
  }
  const f = fixture(joining);
  f.state.transport = undefined;
  await assert.rejects((await prepareEntry(pins,f.terms,f.opts)).submit(f.hooks),/Connect capacity/);
  assert.deepEqual(f.called,[]);
});
test('a prequoted entry preserves the draft time and refuses an invalid clock before pairing', async () => {
  const quotedCreationTimeMs = Date.now() - 2_000;
  const f = fixture(joining);
  const request = await prepareEntry(pins,f.terms,{...f.opts,quotedCreationTimeMs});
  assert.equal((await request.submit(f.hooks)).admitted,true);
  await checkWalletSelection(f,request.review,quotedCreationTimeMs);
  for (const time of [Date.now()-120_000, Date.now()+600_000, 0, null, '1', 1.5, NaN]) {
    const refused = fixture(joining);
    const draft = await prepareEntry(pins,refused.terms,{...refused.opts,quotedCreationTimeMs:time});
    await assert.rejects(draft.submit(refused.hooks),/creation time/);
    assert.deepEqual(refused.called,[]);
  }
});

test('a quote expiring during pairing cannot become a fresh transaction', async t => {
  const f = fixture(joining);
  const quotedCreationTimeMs = Date.now();
  const entry = await prepareEntry(pins,f.terms,{...f.opts,quotedCreationTimeMs});
  await assert.rejects(entry.submit({
    ...f.hooks,
    async onQr(uri) {
      t.mock.method(Date,'now',() => quotedCreationTimeMs + 120_000);
      await f.hooks.onQr(uri);
    },
  }), /Approval expired/);
  assert.deepEqual(f.called,['open']);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.state.revoked,true);
});

test('a cancelled pairing closes and revokes the exact Connect registration without submitting', async () => {
  const f = fixture(joining);
  const request = await prepareEntry(pins,f.terms,f.opts);
  await assert.rejects(request.submit({...f.hooks,onQr(){throw new Error('cancelled');}}),/cancelled/);
  assert.equal(f.state.revoked,true);
  assert.deepEqual(f.called,[]);
});
test('a stale lobby, alternate stake or changed public manifest cannot authorize a transaction', async () => {
  const f = fixture(joining);
  await assert.rejects(prepareEntry(pins,{...f.terms,stake:'3'},f.opts));
  await assert.rejects(prepareEntry(pins,{...f.terms,maxFee:'0'},f.opts));
  await assert.rejects(prepareEntry(pins,f.terms,{...f.opts,getGameplayKey:async()=>keys[0].publicKey}));
  f.row.manifest = { ...manifest, max_ticks:1 };
  await assert.rejects(prepareEntry(pins,f.terms,f.opts));
  f.row.manifest = manifest;
  const entry = await prepareEntry(pins,f.terms,f.opts);
  f.state.change=true;
  await assert.rejects(entry.submit(f.hooks), /changed/);
  assert.equal(f.called.includes('submit'),false);
});

const tournamentGrid = { track:0, capacity:2, stake:'2' };
test('tournament Open and Join enforce the selected circuit, grid size and exact stake before pairing', async () => {
  for (const operation of ['OpenGameSessionV1', joining]) {
    const f = fixture(operation);
    for (const change of [{track:1}, {capacity:3}, {stake:'4'}]) {
      const expectedGrid = {...tournamentGrid,...change};
      await assert.rejects(prepareEntry(pins,{...f.terms,expectedGrid},f.opts), /tournament/i);
    }
    assert.deepEqual(f.called,[]);
  }
});

test('tournament Join allows a new first grid and returning accounts in any slot order', async () => {
  for (const accounts of [undefined, [approval.account_id,drivers[0]]]) {
    const f = fixture(joining);
    const stake = accounts ? '2' : '1';
    f.row.stake = stake;
    const expectedGrid = {...tournamentGrid,stake,accounts};
    const entry = await prepareEntry(pins,{...f.terms,stake,maxFee:'0.01',expectedGrid},f.opts);
    assert.equal((await entry.submit(f.hooks)).admitted,true);
    assert.deepEqual(f.called,['open','approve','signed','submit']);
    await checkWalletSelection(f,entry.review);
  }
});

test('tournament Join rejects a substitute entrant or a different wallet before requesting a transaction signature', async () => {
  const f = fixture(joining);
  const join = accounts => prepareEntry(pins,{...f.terms,expectedGrid:{...tournamentGrid,accounts}},f.opts);
  await assert.rejects(join([drivers[1],approval.account_id]), /tournament/i);
  assert.deepEqual(f.called,[]);
  const entry = await join([...drivers]);
  await assert.rejects(entry.submit(f.hooks), /tournament/i);
  assert.deepEqual(f.called,['open']);
  assert.equal(f.state.revoked,true);
});

test('tournament Start requires a full grid even when the ordinary lobby can start with two drivers', async () => {
  const f = fixture(starting);
  const start = expectedGrid => prepareEntry(pins,{...f.terms,expectedGrid},f.opts);
  await start({...tournamentGrid,accounts:[...drivers].reverse()});
  await assert.rejects(start({...tournamentGrid,accounts:[drivers[0],approval.account_id]}), /tournament/i);
  setGridSize(f.row,3);
  await start(undefined);
  await assert.rejects(start({...tournamentGrid,capacity:3}), /tournament/i);
  assert.deepEqual(f.called,[]);
});

async function driving(capacity = 2) {
  const f = fixture(commit);
  setGridSize(f.row,capacity);
  const { row } = f, networkId = NetworkId.parse(pins.network), baseUrl = pins.baseUrl;
  const entrants = await Promise.all(row.participants.map(async p => ({
    account:p.account, car:p.application_data[0], inputKeyHex:p.input_key.slice(8).toLowerCase(),
    nativeIdentity: await inspectToriiAccountIdentityViaNativeTransport({ accountId:p.account, networkId, baseUrl },
      async ({body}) => inspect(JSON.parse(body))),
  })));
  const { rosterHash } = encodeStockAdmissionV1({ networkId, sessionId, baseUrl, entrants });
  Object.assign(row, { phase:{kind:'playing',value:null}, next_tick:0, epoch:0, roster_hash:rosterHash,
    input_commitments:[null,null], input_reveals:[null,null],
    checkpoint:{checkpoint:{session_id:sessionId,tick:0,epoch:0,terminal:false},replay:[],signatures:[]},
    pending_certificate:null, forced_batches:[], transcript_anchors:[] });
  const race = await readPlaying(pins, sessionId, row.stake, new AbortController().signal, f.opts.fetchImpl);
  const messages = [];
  const engines = race.players.map((_, slot) => new StockRun(race, slot, digest => ml_dsa65.sign(digest,keys[slot].secretKey),
    packet => messages.push([slot,packet]), (replay, state) => checkpointFor(race,replay,state).digest));
  const deliver = () => {
    while (messages.length) {
      const [slot, packet] = messages.shift();
      engines[1 - slot].receive(slot,packet);
    }
  };
  return {f,race,engines,messages,deliver};
}

const controls = new Uint8Array(readFileSync(new URL('../../iroha/crates/iroha_core_privacy/tests/fixtures/stock/tokyo.controls', import.meta.url)));
test('tournament Drive and checkpoint review both require the full grid', async () => {
  const { f,race } = await driving(3);
  const { state } = replayRace(0,2,controls);
  const { digest } = checkpointFor(race,controls,state);
  const checkpointFile = certificate(race,controls,state,keys.slice(0,2).map(key => ml_dsa65.sign(digest,key.secretKey)));
  const opts = {...f.opts,replayRace,checkpointFile};
  await prepareEntry(pins,f.terms,opts);
  const expectedGrid = {...tournamentGrid,capacity:3};
  await assert.rejects(readPlaying(pins,sessionId,f.row.stake,new AbortController().signal,f.opts.fetchImpl,expectedGrid), /tournament/i);
  await assert.rejects(prepareEntry(pins,{...f.terms,expectedGrid},opts), /tournament/i);
  assert.deepEqual(f.called,[]);
});

test('isolated game builder reproduces the paid gate checkpoint without receiving a spending key', async t => {
  const { f, race } = await driving();
  const replay = Uint8Array.from({length:16200}, (_,i) => 1 - i%2);
  const { state } = replayRace(0,2,replay);
  const { digest } = checkpointFor(race,replay,state);
  const checkpointFile = certificate(race,replay,state,keys.slice(0,2).map(k => ml_dsa65.sign(digest,k.secretKey)));
  const entry = await prepareEntry(pins,f.terms,{...f.opts,replayRace,checkpointFile});
  await assert.rejects(prepareEntry(pins,{...f.terms,operation:'CommitGameCheckpointV1'},
    {...f.opts,replayRace,checkpointFile}), /Unsupported Stock action/);
  const authority = approval.account_id, creationTimeMs = Date.now();
  const nativeIdentity = await inspectToriiAccountIdentityViaNativeTransport({
    accountId:authority,networkId:NetworkId.parse(pins.network),baseUrl:pins.baseUrl,
  }, async ({body}) => inspect(JSON.parse(body)));
  const expected = entry.unsignedPayload({authority,nativeIdentity,creationTimeMs});
  const reads = [];
  const server = createServer(async (request,response) => {
    reads.push(request.method + ' ' + request.url);
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const result = request.method === 'GET' ? f.row : inspect(JSON.parse(Buffer.concat(chunks)));
    response.writeHead(200, { 'content-type':'application/json' });
    response.end(JSON.stringify(result));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => server.close());
  const result = promisify(execFile)(process.execPath, ['--import','tsx','scripts/stock-entry-peer.mjs'],
    { encoding:'buffer',env:{ PATH:process.env.PATH } });
  result.child.stdin.end(JSON.stringify({
    authority, creationTimeMs:String(creationTimeMs), pins, port:server.address().port, selection:{...f.terms,manifestHash},
    gameplayHex:wire.bytesToHex(keys[0].publicKey), checkpoint:Buffer.from(checkpointFile).toString('base64'),
  }));
  assert.ok((await result).stdout.equals(expected));
  assert.deepEqual(reads, ['GET /v1/games/sessions/' + sessionId.slice(5, 69).toLowerCase(), ...Array(3).fill('POST /v1/accounts/inspect')]);
});

test('native cooperative replay signs exactly the Rust control fixture and a third wallet submits it', async () => {
  const { f,race,engines,deliver } = await driving();
  for (let i=0;i<controls.length;i+=12) {
    for (let slot=0;slot<2;slot++) engines[slot].play(Array.from({length:6},(_,j)=>controls[i+2*j+slot]));
    deliver();
  }
  assert.deepEqual(engines[0].state,engines[1].state);
  assert.deepEqual(engines[0].replay,controls);
  assert.deepEqual(engines[0].terminal,engines[1].terminal);
  for (const [slot,engine] of engines.entries()) engine.approve(ml_dsa65.sign(engine.terminal,keys[slot].secretKey));
  deliver();
  const files = engines.map(engine => certificate(race,engine.replay,engine.state,engine.signatures));
  assert.deepEqual(files[0],files[1]);
  const entry = await prepareEntry(pins,f.terms,{...f.opts,replayRace,checkpointFile:files[0]});
  assert.equal(entry.review.terminal.tick,controls.length / 2);
  assert.equal(entry.review.terminal.players.length,2);
  const receipt = await entry.submit(f.hooks);
  assert.equal(receipt.admitted,true);
  assert.equal(f.state.capacityReads,0);
  await checkWalletSelection(f,entry.review);
  assert.deepEqual(f.called,['open','approve','signed','submit']);
  console.log('Signed native checkpoint',files[0].length,'bytes, tick',entry.review.terminal.tick,'winning slots',entry.review.terminal.winners);
});

test('relay rejects altered replay, signer order, trailing inputs, stale rows and concealed forced history', async () => {
  const { f,race,engines,messages } = await driving();
  engines[0].play([1,1,1,1,1,1]);
  const forged = JSON.parse(messages[0][1]);
  forged[2]='00'.repeat(48);
  assert.throws(()=>engines[1].receive(0,JSON.stringify(forged)));
  const {state} = replayRace(0,2,controls);
  assert.throws(()=>replayRace(0,2,controls.slice(0,-12)));
  assert.throws(()=>replayRace(0,2,Uint8Array.from([...controls,...Array(12).fill(0)])));
  const {digest} = checkpointFor(race,controls,state);
  const signatures = keys.slice(0,2).map(key=>ml_dsa65.sign(digest,key.secretKey));
  assert.throws(()=>certificate(race,controls,state,[...signatures].reverse()));
  const checkpointFile = certificate(race,controls,state,signatures);
  const signed = { ...f.opts, replayRace, checkpointFile };
  const damaged = new Uint8Array(checkpointFile);
  damaged[damaged.length-5]^=1;
  await assert.rejects(prepareEntry(pins,f.terms,{...signed,checkpointFile:damaged}));
  f.row.forced_batches=[{}];
  await assert.rejects(prepareEntry(pins,f.terms,signed));
  f.row.forced_batches=[];
  f.row.input_commitments[1]=sessionId;
  await assert.rejects(prepareEntry(pins,f.terms,signed));
  f.row.input_commitments[1]=null;
  f.row.roster_hash=sessionId;
  await assert.rejects(prepareEntry(pins,f.terms,signed));
  assert.deepEqual(f.called,[]);
});

test('three drivers retain original order across delayed reveals and an early next commitment', () => {
  const race = {network:pins.network, sessionId, manifestHash, rosterHash:sessionId,
    track:0, players:keys.slice(0,3).map(key=>({inputKeyHex:wire.bytesToHex(key.publicKey)}))};
  const out = [[],[],[]];
  const peers = race.players.map((_, slot) => new StockRun(race,slot,
    hash => ml_dsa65.sign(hash,keys[slot].secretKey), packet => out[slot].push(packet),
    () => assert.fail('early terminal')));
  const play = (slot,base) => peers[slot].play(Array(6).fill(base + slot));
  for (const i of [0,1,2]) play(i,1);
  for (const i of [0,1,2]) for (const j of [0,1,2]) if (i !== j) peers[i].receive(j,out[j][0]);
  // Slot zero still awaits the reveal from slot two. Each link remains ordered.
  peers[0].receive(1,out[1][1]);
  peers[1].receive(0,out[0][1]);
  peers[1].receive(2,out[2][1]);
  play(1,4);
  peers[0].receive(1,out[1][2]);
  assert.equal(peers[0].state.tick,0);
  peers[0].receive(2,out[2][1]);
  peers[2].receive(1,out[1][1]);
  peers[2].receive(0,out[0][1]);
  peers[2].receive(1,out[1][2]);
  play(0,4);
  play(2,4);
  for (const i of [0,1,2]) for (const j of [0,2]) if (i !== j) peers[i].receive(j,out[j][2]);
  for (const i of [0,1,2]) for (const j of [0,1,2]) if (i !== j) peers[i].receive(j,out[j][3]);
  for (const peer of peers) {
    assert.equal(peer.state.tick,12);
    assert.deepEqual(peer.state,peers[0].state);
    assert.deepEqual([...peer.replay], [...Array(6).fill([1,2,3]),...Array(6).fill([4,5,6])].flat());
  }
  assert.throws(()=>peers[0].receive(1,out[1][2]));
});

test('recovery submits only the reviewed native action through a separate single-use wallet approval', async () => {
  const salt = Uint8Array.from(Buffer.alloc(32, 3));
  const controls = [1,5,9,17,33,0];
  const reveal = { session_id:sessionId, epoch:'0', start_tick:0, slot:0,
    payload:controls.flatMap(n=>[n,0]), salt:gameHashLiteralV1(salt) };
  const commitment = gameHashLiteralV1(gameMessageHashV1(pins.network,'input-reveal',reveal));
  for (const [kind, operation, tip] of [
    ['lobby','ExpireGameSessionV1',240],
    ['playing','ChallengeGameSessionV1',200],
    ['selecting_checkpoint','AdvanceGameDeadlineV1',240],
    ['forced_commit','CommitGameInputsV1',200],
    ['forced_reveal','RevealGameInputsV1',200],
    ['forced_reveal','AdvanceGameDeadlineV1',240],
  ]) {
    const f = kind === 'lobby' ? fixture(joining) : (await driving()).f;
    f.state.capabilities.current_height = tip;
    f.row.phase.kind = kind;
    if (kind === 'forced_reveal') f.row.input_commitments[0] = commitment;
    f.terms.operation = operation;
    const hint = await readRecovery(pins,sessionId,f.terms.stake,new AbortController().signal,f.opts.fetchImpl);
    assert.equal(hint.operation, operation);
    let closed = false, retained;
    const request = await prepareEntry(pins,f.terms,{...f.opts,recoveryRevision:hint.revision,recoveryControls:controls,
      unlockRecovery:async () => ({publicKey:keys[0].publicKey,driver:{
        signRecovery:digest=>ml_dsa65.sign(digest,keys[0].secretKey),
        opening:async () => ({ controls,salt, retain:async digest=>{ retained=digest; } }),
        close(){closed=true;},
      }})});
    assert.equal(closed,['ChallengeGameSessionV1','CommitGameInputsV1','RevealGameInputsV1'].includes(operation));
    assert.equal(retained, operation === 'CommitGameInputsV1' ? commitment : undefined);
    assert.deepEqual(f.called,[]);
    assert.equal((await request.submit(f.hooks)).admitted,true);
    assert.deepEqual(f.called,['open','approve','signed','submit']);
    const body = await checkWalletSelection(f,request.review);
    if (body.input || body.signature) {
      const {signature,...fields} = body.input ?? body;
      const digest = gameMessageHashV1(pins.network,body.input ? 'input-commitment':'challenge',fields);
      assert(ml_dsa65.verify(wire.hexToBytes(signature), digest, keys[0].publicKey));
      if (body.input) assert.equal(fields.commitment,commitment);
    }
    if (body.reveal) assert.equal(gameHashLiteralV1(gameMessageHashV1(pins.network,'input-reveal',body.reveal)),commitment);
    await assert.rejects(request.submit(f.hooks),/single use/u);
  }
});

test('refund is unavailable for a startable lobby, early deadline or stale recovery snapshot', async () => {
  const f = fixture(joining);
  f.state.capabilities.current_height = 239;
  f.terms.operation = 'ExpireGameSessionV1';
  const prepare = () => prepareEntry(pins,f.terms,{ ...f.opts, recoveryRevision:String(f.row.revision) });
  await assert.rejects(prepare(), /phase changed/u);
  f.state.capabilities.current_height = 240;
  const draft = await prepare();
  f.row.participants.push(fixture(starting).row.participants[1]);
  await assert.rejects(draft.submit(f.hooks), /state or deadline changed/u);
  await assert.rejects(prepare(), /phase changed/u);
  assert.deepEqual(f.called,[]);
});

test('recovery rejects duplicate, late, wrong-slot and uncommitted forced inputs before pairing', async () => {
  const {f} = await driving();
  f.state.capabilities.current_height = 239;
  f.row.phase.kind = 'forced_commit';
  f.terms.operation = 'CommitGameInputsV1';
  const prepare = (index = 0) => prepareEntry(pins, f.terms, {...f.opts, recoveryRevision:String(f.row.revision),
    unlockRecovery:async()=>({publicKey:keys[index].publicKey,driver:{close(){}}})});
  f.row.input_commitments[0] = sessionId;
  await assert.rejects(prepare(), /already recorded/u);
  await assert.rejects(prepare(2), /original active/u);
  f.row.phase.kind = 'forced_reveal';
  f.terms.operation = 'RevealGameInputsV1';
  await assert.rejects(prepare(1), /no active commitment/u);
  f.state.capabilities.current_height = 240;
  await assert.rejects(prepare(), /phase changed/u);
  assert.deepEqual(f.called,[]);
});

test('transaction capacity comes from the selected socket route and never falls back', async () => {
  const { pins: release } = selectStockRelease({});
  const { state } = fixture(joining, release);
  const game = { ...state.capabilities, current_height:'22407', connect_transport:state.transport };
  const integrated = { ...release, connectTransport:undefined };
  assert.equal(stockTransactionTransport(integrated, game, undefined), state.transport);
  assert.equal(stockTransactionTransport(integrated, {}, relayStatus), undefined);
  const limits = validateStockTransport(sessionId, 2, stockTransactionTransport(release, {}, relayStatus));
  assert.ok(limits.frameBytes > 16200 + 2 * 3309 && limits.frameBytes <= limits.frameMaxBytes);
  assert.deepEqual([limits.frameMaxBytes, limits.sessionBufferMaxBytes], [196608, 262144]);
  for (const patch of [{ network:pins.network }, { networkPrefix:753 }, { baseUrl:pins.baseUrl }]) {
    assert.throws(() => stockTransactionTransport({ ...release, ...patch }, game, relayStatus), /transport or network/u);
  }
  for (const bad of [null, {enabled:false}, {version:2}, {network_id:pins.network}, {transport:'X25519'},
    {frame_max_bytes:128}, {session_buffer_max_bytes:128}]) {
    const paths = [];
    await assert.rejects(checkStockEntry(release, sessionId, 2, async url => {
      paths.push(new URL(url).pathname);
      return Response.json(paths.length === 1 ? game : bad && { ...relayStatus, ...bad });
    }), /Connect capacity/);
    assert.deepEqual(paths, ['/v1/games/capabilities', TAIRA_MLKEM_PATH + '/status']);
  }
});

test('original Taira paid entry stops on a profile-only upgrade, wrong consensus or stale committee', async () => {
  const { pins } = selectStockRelease({});
  const { state } = fixture(joining, pins);
  assert.equal(pins.network, walletTairaBls);
  const replies = {
    '/v1/games/capabilities': { ...state.capabilities, current_height:'22407' },
    [TAIRA_MLKEM_PATH + '/status']: relayStatus,
    '/status': { sumeragi:{mode_tag:'permissioned'} },
    '/v1/bridge/finality/22407': { block_header:{height:22407}, committee:keys.slice(0,4).map((_, i) =>
      ({public_key:'ea0130' + String(i+1).repeat(96)})) },
  };
  const check = () => checkStockEntry(pins, sessionId, 2, async url => {
    assert.equal(new URL(url).origin, pins.baseUrl);
    return Response.json(replies[new URL(url).pathname]);
  });
  await assert.rejects(check(), /NPoS/u);
  replies['/status'].sumeragi.mode_tag = 'npos';
  await assert.rejects(check(), /ML-DSA-65 voting/u);
  const proof = replies['/v1/bridge/finality/22407'];
  proof.committee = keys.slice(0,4).map(({publicKey}) => ({public_key:'ee01a00f' + wire.bytesToHex(publicKey).toUpperCase()}));
  await check();
  proof.block_header.height--;
  await assert.rejects(check(), /advertised height/u);
  replies['/v1/games/capabilities'].current_height = '../';
  await assert.rejects(check(), /height/u);
});
