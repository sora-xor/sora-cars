import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connectRegistration, consensusCompatibility, inspectStockAccount, nativeCommittees, publicJson, tairaMigration, tairaRelayStatus, transactionCors, votingObservation } from './lib/taira-diagnostics.mjs';
import { TAIRA_BLS_STOCK_NETWORK_ID } from '../src/chain/taira.ts';
import { AccountIdBytes } from '../../iroha/javascript/iroha_js/dist/accountIdCommitment.js';
import { selectStockRelease } from '../src/chain/stock-profile.ts';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';

test('Stock checks the account codec separately from successful relay registration', async () => {
  const { pins } = selectStockRelease({});
  const origin = 'http://127.0.0.1:3000';
  const keys = ml_dsa65.keygen();
  keys.secretKey.fill(0);
  const account = AccountIdBytes.singleKey('ml-dsa', keys.publicKey);
  const id = account.toI105(pins.networkPrefix);
  const probe = (patch, status = 200, allowed = origin) => inspectStockAccount(pins, origin, id, async (url, init) => {
    assert.equal(new URL(url).href, pins.baseUrl + '/v1/accounts/inspect');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.redirect, 'error');
    assert.equal(init.headers.get('Origin'), origin);
    const data = status === 200 ? { ...JSON.parse(init.body), kind:'single_key', curve_id:2, algorithm:'ml-dsa',
      controller:{ status:'absent' }, account_id_hex:'0x' + Buffer.from(account.bytes).toString('hex'), ...patch } : patch;
    return Response.json(data, { status, headers:{ 'access-control-allow-origin':allowed } });
  });
  assert.equal((await probe({})).accepted, true);
  for (const patch of [{ nonce:'0'.repeat(64) }, { account_id_hex:'0x00' }, { account_id:'other' }, { controller:null }]) {
    assert.equal((await probe(patch)).accepted, false);
  }
  assert.equal((await probe({}, 200, 'https://other.example')).accepted, false);
  const old = await probe({ code:'query_validation_failed', message:'account_id is not a canonical native account for this network' }, 400);
  assert.deepEqual(old, { accepted:false, http:400, cors:true, accountCodecRejected:true });
});

test('the separate Connect relay must advertise the matching version, network, suite and capacity', () => {
  const valid = { version:1, network_id:TAIRA_BLS_STOCK_NETWORK_ID, transport:'ML-KEM-768',
    frame_max_bytes:196608, session_buffer_max_bytes:262144 };
  assert.equal(tairaRelayStatus(valid), true);
  for (const patch of [{ version:2 }, { network_id:'other' }, { transport:'X25519' },
    { frame_max_bytes:65536 }, { session_buffer_max_bytes:'262144' }]) {
    assert.equal(tairaRelayStatus({ ...valid, ...patch }), false);
  }
});

test('strict Stock commissioning applies without a pinned Taira release', () => {
  for (const profile of ['taira', 'minamoto']) {
    assert.deepEqual(consensusCompatibility(profile, 'npos'), {
      mode: 'npos', matchesPublicProfile: true, matchesStockPolicy: false,
    });
    assert.deepEqual(consensusCompatibility(profile, 'permissioned'), {
      mode: 'permissioned', matchesPublicProfile: false, matchesStockPolicy: true,
    });
    for (const mode of ['NPoS', undefined, ['permissioned']]) {
      assert.deepEqual(consensusCompatibility(profile, mode), {
        mode: 'unknown', matchesPublicProfile: false, matchesStockPolicy: false,
      });
    }
  }
});

test('the Taira edge must expose both admission hashes to the actual game origin', () => {
  const origin = 'https://races.example';
  const probe = (headers = {}, status = 204) => transactionCors(new Response(null, { status, headers: {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'accept, Content-Type, X-Iroha-Public-Key',
    'Access-Control-Expose-Headers': 'X-Iroha-Entrypoint-Hash, x-iroha-signed-transaction-hash',
    ...headers,
  } }), origin);
  assert.equal(probe().compatible, true);
  const legacy = probe({ 'Access-Control-Expose-Headers': 'etag, location, retry-after' });
  assert.equal(legacy.allowed, true);
  assert.equal(legacy.compatible, false);
  assert.deepEqual(legacy.missing, ['x-iroha-entrypoint-hash', 'x-iroha-signed-transaction-hash']);
  assert.deepEqual(probe({ 'Access-Control-Expose-Headers': 'x-iroha-entrypoint-hash' }).missing,
    ['x-iroha-signed-transaction-hash']);
  assert.equal(probe({ 'Access-Control-Allow-Origin': 'http://127.0.0.1:3000' }).compatible, false);
  assert.equal(probe({ 'Access-Control-Allow-Methods': 'GET, OPTIONS' }).compatible, false);
  assert.equal(probe({ 'Access-Control-Allow-Headers': 'x-content-type' }).compatible, false);
  assert.equal(probe({ 'Access-Control-Allow-Headers': 'content-type' }).compatible, false);
  assert.equal(probe({ 'Access-Control-Allow-Headers': 'content-type, x-iroha-public-key-extra' }).compatible, false);
  assert.equal(probe({}, 403).compatible, false);
});

const current = '^[A-Za-z0-9_-]{1579}$';
const legacy = '^[A-Za-z0-9_-]{43}$';

function spec(request = current, response = request) {
  const schema = pattern => ({ required: ['app_pk'], properties: { app_pk: { type: 'string', pattern } } });
  const ref = name => ({ content: { 'application/json': { schema: { $ref: '#/components/schemas/' + name } } } });
  return {
    paths: { '/v1/connect/session': { post: {
      requestBody: ref('ConnectSessionCreateRequest'),
      responses: { 200: ref('ConnectSessionCreateResponse') },
    } } },
    components: { schemas: {
      ConnectSessionCreateRequest: schema(request),
      ConnectSessionCreateResponse: schema(response),
    } },
  };
}

test('Connect checks both required app_pk patterns and identifies legacy X25519', () => {
  const ok = connectRegistration(spec());
  assert.equal(ok.compatible, true);
  assert.deepEqual(ok.required, { suite: 'ML-KEM-768', bytes: 1184, pattern: current });
  const old = connectRegistration(spec(legacy));
  assert.equal(old.compatible, false);
  assert.deepEqual(old.request, { suite: 'X25519', bytes: 32, pattern: legacy });
  assert.deepEqual(old.request, old.response);
  assert.equal(connectRegistration(spec(current, legacy)).compatible, false);
  assert.equal(connectRegistration(spec(legacy, current)).compatible, false);
});

test('Connect never compiles or echoes unknown patterns or follows unrelated refs', () => {
  for (const pattern of ['([untrusted', '.*', current + '|.*', null, [current]]) {
    const report = connectRegistration(spec(pattern));
    assert.equal(report.compatible, false);
    assert.equal(report.request, null);
    assert.equal(report.response, null);
    assert.doesNotMatch(JSON.stringify(report), /untrusted/u);
  }
  for (const change of [
    doc => { delete doc.paths; },
    doc => { doc.paths['/v1/connect/session'].post.requestBody = {}; },
    doc => { doc.paths['/v1/connect/session'].post.requestBody = doc.paths['/v1/connect/session'].post.responses[200]; },
    doc => { doc.components.schemas.ConnectSessionCreateResponse.required = []; },
    doc => { doc.components.schemas.ConnectSessionCreateRequest.properties.app_pk.type = 'object'; },
  ]) {
    const doc = spec();
    change(doc);
    assert.equal(connectRegistration(doc).compatible, false);
  }
});

const pin = 'hash:4978D0BD15FC32B834672B27BBD8A03653B1DF060A1EEE7E9374D29AF3886D91#6774';
const ml = Array.from('ABCD', c => ({ public_key: 'ee01a00f' + c.repeat(3904) }));
const bls = Array.from('ABCD', c => ({ public_key: 'ea0130' + c.repeat(96) }));
const first = committee => ({ block_header: { height: 1, prev_block_hash: null }, committee });
const second = committee => ({ block_header: { height: 2, prev_block_hash: pin }, committee });

test('a strict NPoS diagnostic needs the exact locally verified PQ network', () => {
  const network = pin.replace('4978', '5978');
  assert.notEqual(network, pin);
  assert.deepEqual(consensusCompatibility('minamoto', 'npos', network, network), {
    mode: 'npos', matchesPublicProfile: true, matchesStockPolicy: true,
  });
  for (const wrong of [undefined, pin, true, 'npos', { network }]) {
    assert.equal(consensusCompatibility('minamoto', 'npos', network, wrong).matchesStockPolicy, false);
  }
  assert.equal(consensusCompatibility('minamoto', 'permissioned', network, network).matchesStockPolicy, false);
});

test('only the Taira testnet release pin selects the NPoS policy with BLS history', () => {
  assert.equal(tairaMigration('taira', pin), true);
  assert.deepEqual(consensusCompatibility('taira', 'npos', pin), {
    mode: 'npos', matchesPublicProfile: true, matchesStockPolicy: true,
  });
  assert.equal(consensusCompatibility('taira', 'permissioned', pin).matchesStockPolicy, false);
  assert.deepEqual(nativeCommittees(first(bls), second(bls), pin, 'taira'), {
    required: 'BLS-normal', linked: true, genesis: 'BLS-normal', block2: 'BLS-normal', compatible: true,
  });
  for (const [profile, network] of [['minamoto', pin], ['taira', pin.replace('4978', '5978')], ['local', pin]]) {
    assert.equal(tairaMigration(profile, network), false);
    assert.equal(consensusCompatibility(profile, 'npos', network).matchesStockPolicy, false);
    const linked = { ...second(bls), block_header: { height: 2, prev_block_hash: network } };
    assert.equal(nativeCommittees(first(bls), linked, network, profile).compatible, false);
  }
  assert.equal(nativeCommittees(first(bls), second(ml), pin, 'taira').compatible, false);
  assert.equal(nativeCommittees(first(ml), second(ml), pin, 'taira').compatible, false);
  assert.equal(votingObservation({block_header: {height: 3}, committee: bls}, '3')?.suite, 'BLS-normal');
});

test('a newer voting suite cannot rewrite the genesis trust observation', () => {
  const tip = { block_header: { height: 22292 }, committee: ml };
  assert.deepEqual(votingObservation(tip, '22292'), { height: '22292', seats: 4, suite: 'ML-DSA-65' });
  assert.equal(nativeCommittees(first(bls), second(bls), pin).compatible, false);
  assert.equal(votingObservation({ ...tip, committee: [bls[0], ...ml.slice(1)] }, '22292'), null);
  for (const height of ['22293', '022292', '22292/..', '9007199254740993', 22292, null]) {
    assert.equal(votingObservation(tip, height), null);
  }
});

test('strict Stock requires ML-DSA-65 at genesis even if block 2 changes key suite', () => {
  assert.deepEqual(nativeCommittees(first(bls), second(bls), pin), {
    required: 'ML-DSA-65', linked: true, genesis: 'BLS-normal', block2: 'BLS-normal', compatible: false,
  });
  assert.equal(nativeCommittees(first(bls), second(ml), pin).compatible, false);
  assert.equal(nativeCommittees(first(ml), second(bls), pin).compatible, false);
  assert.equal(nativeCommittees(first(ml), second(ml), pin).compatible, true);
});

test('Unlinked headers and malformed, mixed or duplicate committees fail closed', () => {
  const malformed = [ml[1], bls[0], {}, { public_key: ml[0].public_key.slice(0, -1) },
    { public_key: 'ee01a00f' + '0'.repeat(3904) }];
  for (const committee of [null, [], ml.slice(1), [...ml, bls[0]], ...malformed.map(key => [key, ...ml.slice(1)])]) {
    assert.equal(nativeCommittees(first(committee), second(ml), pin).compatible, false);
    assert.equal(nativeCommittees(first(ml), second(committee), pin).compatible, false);
  }
  for (const [a, b, network] of [
    [first(ml), second(ml), pin.replace('4978', '5978')],
    [first(ml), first(ml), pin],
    [second(ml), second(ml), pin],
    [null, null, null],
  ]) {
    const report = nativeCommittees(a, b, network);
    assert.equal(report.compatible, false);
    assert.equal(report.linked, false);
    assert.equal(report.genesis, null);
  }
});

test('Public JSON bounds declared and streamed lengths and rejects bad encoding', async () => {
  const headers = { 'Content-Type': 'application/json; charset=utf-8' };
  assert.deepEqual(await publicJson(new Response('{}', { headers }), 2), {});
  await assert.rejects(publicJson(new Response('{}'), 2));
  await assert.rejects(publicJson(new Response('{}', { headers: { ...headers, 'Content-Length': '3' } }), 2));
  await assert.rejects(publicJson(new Response(' {}', { headers }), 2));
  await assert.rejects(publicJson(new Response(Uint8Array.of(34, 255, 34), { headers }), 3));
});
