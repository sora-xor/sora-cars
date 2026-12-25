import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, realpathSync,
  renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gameHashLiteralV1 } from '@iroha/iroha-js/game';
import { NetworkId } from '@iroha/iroha-js/connect-browser';
import { normalizeAssetDefinitionId } from '@iroha/iroha-js/browser';
import { TAIRA_BLS_STOCK_NETWORK_ID as taira } from '../src/chain/taira.ts';
import { displayQr, runStock } from './stock-settle.mjs';

// Exercise the relay state machine without a private key or external network.
// The optional native integration suite checks real quorum, proof and receipt bytes.
const digest = bytes => createHash('sha3-384').update(bytes).digest('hex');
const literal = byte => gameHashLiteralV1(Buffer.alloc(32, byte));
const network = literal(1), session = literal(3), application = literal(5), profile = literal(7);
const asset = '6TEAJqbb8oEPmLncoNiMRbLEK6tw';
const settle = ['settle', network, session, '0.25'];
const claim = ['claim', network, session, '0.0125', '0'];
const hash = '1'.repeat(64);
const recovery = ['receipt', network, session, hash];
const archiveType = 'application/x-norito';
const observationType = 'application/vnd.iroha.stock-observation.v1+norito';
const negotiated = observationType + ', ' + archiveType;
const mirror = 'https://mirror.invalid/v1/stock/' + '01'.repeat(32);
const sessionUrl = mirror + '/' + '03'.repeat(32);
const history = mirror + '/history/';
const approved = Buffer.from('authenticated approval');
const executed = Buffer.from('execution frame');
const transaction = Buffer.from('signed transaction');
const policy = Buffer.from('pinned policy');

function fixture(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'stock-request-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const folder = join(root, '01'.repeat(32));
  mkdirSync(folder, { mode: 0o700 });
  const config = { networkId: network, networkPrefix: 753, toriiUrl: 'https://node.invalid',
    mirrorOrigin: 'https://mirror.invalid', xorAssetDefinition: asset, policySha3_384: digest(policy) };
  writeFileSync(join(folder, 'public.json'), JSON.stringify(config));
  writeFileSync(join(folder, 'policy.norito'), policy);
  const rows = [], calls = [], position = { height: '12', digestHex: digest(approved) };
  const verified = { verified: true, network_id: network, session_id: session, application_id: application,
    profile_id: profile, asset_definition: asset, stake: '3' };
  const local = { record: Buffer.from('canonical Stock session'), age: 10, status: 200,
    firstHeight: '2', lastHeight: '18446744073709551615',
    pending: 0, lost: false, expired: false, admitted: false };
  const connect = operation => async pins => {
    calls.push(operation);
    assert.equal(pins.networkId, network);
    assert.equal(pins.sessionId, session);
    assert.equal(pins.maxFee, operation === 'claim' ? '0.0125' : '0.25');
    assert.equal(pins.xorAssetDefinition, config.xorAssetDefinition);
    assert.equal(pins.baseUrl, config.toriiUrl);
    if (operation === 'claim') {
      assert.equal(pins.slot, 0);
      assert.equal(pins.amount, '2.76');
      assert.equal(pins.owner, 'original owner');
    } else {
      assert.deepEqual(pins.settlement, { session_id: session, proof: 1, outcome: 2 });
      assert.deepEqual(pins.sessionRecordBytes, local.record);
    }
    return {
      walletUri: 'local-qr',
      async sign() {
        calls.push('sign');
        return { signedTransaction: transaction, hashHex: hash, expiresAtMs: Date.now() + (local.expired ? -1 : 120000) };
      },
      close() { calls.push('close'); },
    };
  };
  const sdk = {
    connect: { connectStockSettlementV1: connect('settle'), connectStockClaimV1: connect('claim') },
    browser: {
      NetworkId, NumericV1: { decodeQuantityJson: value => ({ mantissa: BigInt(value.replace('.', '')) }) },
      normalizeAssetDefinitionId,
      ToriiBrowserClient: class {
        constructor(url, options) {
          assert.equal(url, config.toriiUrl);
          assert.equal(options.networkId.literal, network);
        }
        async submitTransaction(bytes) {
          calls.push('submit');
          assert.deepEqual(bytes, transaction);
          assert.deepEqual(readFileSync(join(folder, 'receipts', hash + '.norito')), approved);
          local.admitted = true;
          if (local.lost) throw new Error('admission response lost');
        }
      },
    },
    game: { gameHashLiteralV1, encodeGameValueV1: (name, value) => [name, value] },
    codec: { browserSignedTransactionHashHex: bytes => { assert.deepEqual(bytes, transaction); return hash; } },
    stock: {
      STOCK_APPLICATION_ID_V1: '05'.repeat(32), STOCK_REPLAY_PROFILE_ID_V1: '07'.repeat(32),
      createNativeStockHistoryV1({ policyBytes, networkId, networkPrefix }) {
        assert.deepEqual(policyBytes, policy);
        assert.equal(networkId.literal, network);
        assert.equal(networkPrefix, 753);
        return { height: '0', firstHeight: local.firstHeight, lastHeight: local.lastHeight };
      },
      verifyNativeStockFinalityV1({ previous, policyBytes, evidenceBytes, networkId, sessionId }) {
        calls.push('verify');
        assert.deepEqual(policyBytes, policy);
        assert.equal(networkId.literal, network);
        assert.equal(sessionId, session);
        assert.deepEqual(evidenceBytes, approved);
        if (previous) assert.deepEqual(previous, position);
        return { position, creationTimeMs: String(Date.now() - local.age), sessionRecordBytes: local.record };
      },
      deriveStockSettlementV1(record) {
        assert.deepEqual(record, local.record);
        return { session_id: session, proof: 1, outcome: 2 };
      },
      verifyNativeStockSettlementV1({ proofEnvelopeBytes, outcomeBytes }) {
        assert.deepEqual(proofEnvelopeBytes, ['ExecutionProofEnvelopeV1', 1]);
        assert.deepEqual(outcomeBytes, ['GameOutcomeV1', 2]);
        return verified;
      },
      verifyNativeStockClaimV1({ slot, sessionRecordBytes }) {
        if (sessionRecordBytes === executed && local.claimError && slot === 2) throw local.claimError;
        if (slot !== 0) throw new Error('no unpaid award at this Stock slot');
        return { ...verified, slot, remaining: '2.76', owner: 'original owner' };
      },
      verifyNativeStockReceiptV1({ previous, transactionHashHex, approvedEvidenceBytes, evidenceBytes }) {
        calls.push('verify receipt');
        assert.deepEqual(previous, position);
        assert.equal(transactionHashHex, hash);
        assert.deepEqual(approvedEvidenceBytes, approved);
        assert.deepEqual(evidenceBytes, executed);
        return { position: { height: '13', digestHex: digest(executed) }, creationTimeMs: String(Date.now()), sessionRecordBytes: executed };
      },
    },
  };
  const options = {
    sdk, root, report: row => rows.push(row), pair: async uri => assert.equal(uri, 'local-qr'), wait: async () => {},
    fetchPublic: async (url, init) => {
      const receipt = url !== sessionUrl + '.norito';
      assert(init.headers.Accept === archiveType || (!receipt && init.headers.Accept === negotiated));
      if (receipt) assert.equal(url, sessionUrl + '/transactions/' + hash + '.norito');
      if (receipt && local.pending-- > 0) return new Response(null, { status: 404 });
      return new Response(receipt ? executed : approved, { status: local.status, headers: { 'Content-Type': 'application/x-norito' } });
    },
  };
  return { options, local, calls, folder, verified, rows, config };
}

test('a paid testnet exception requires independent local opt-in to the exact original Taira deployment', async t => {
  const { options, calls, rows, config, folder } = fixture(t);
  const original = join(options.root, taira.slice(5, 69).toLowerCase());
  mkdirSync(original, { mode: 0o700 });
  writeFileSync(join(original, 'policy.norito'), policy);
  const pinned = { ...config, networkId: taira, networkPrefix: 369, toriiUrl: 'https://taira.sora.org' };
  const finality = 'taira-bls-testnet';
  let reads = 0;
  options.fetchPublic = async () => { reads++; throw new Error('offline fixture'); };
  for (const changes of [{}, { finality: 'strict' }, { finality, networkPrefix: 753 },
    { finality, toriiUrl: config.toriiUrl }, { finality, xorAssetDefinition: 'another' }]) {
    writeFileSync(join(original, 'public.json'), JSON.stringify({ ...pinned, ...changes }));
    for (const [op, , ...rest] of [settle, claim]) {
      await assert.rejects(runStock([op, taira, ...rest], options), /finality profile mismatch/u);
    }
  }
  for (const choice of [finality, null, 'legacy']) {
    writeFileSync(join(folder, 'public.json'), JSON.stringify({ ...config, finality: choice }));
    await assert.rejects(runStock(settle, options), /finality profile mismatch/u);
  }
  assert.equal(reads, 0);
  assert.deepEqual(rows, []);
  assert.deepEqual(calls, []);
  writeFileSync(join(original, 'public.json'), JSON.stringify({ ...pinned, finality }));
  await assert.rejects(runStock(['settle', taira, session, '0.25'], options), /offline fixture/u);
  assert.equal(reads, 1);
  assert.match(rows[0].warning, /BLS/u);
  assert.deepEqual(calls, []);
});

// Each fake page encodes its inclusive range. Retain the last review only
// in this reader so recovery must independently replay the approved prefix.
function liveFixture(t) {
  const data = fixture(t);
  const { options, local, calls } = data;
  const pages = [], readers = [];
  Object.assign(local, { target: 3, execution: 5, perPage: 1, queries: 0 });
  options.sdk.stock.createNativeStockHistoryV1 = ({ policyBytes, networkId, networkPrefix, previous }) => {
    assert.deepEqual(policyBytes, policy);
    assert.equal(networkId.literal, network);
    assert.equal(networkPrefix, 753);
    readers.push(previous);
    let height = 0, reviewed;
    const position = () => ({ height: String(height), digestHex: digest('block' + height) });
    return {
      firstHeight: local.firstHeight, lastHeight: local.lastHeight,
      get height() { return String(height); },
      advance({ pageBytes, through }) {
        const [first, end, target] = JSON.parse(pageBytes);
        assert.equal(first, height + 1);
        assert.equal(target, through);
        height = end;
        return this.height;
      },
      review({ observationBytes, sessionId }) {
        calls.push('review');
        assert.equal(sessionId, session);
        assert.deepEqual(observationBytes, approved);
        reviewed = position();
        return { position: reviewed, creationTimeMs: String(Date.now() - local.age), sessionRecordBytes: local.record };
      },
      receipt({ observationBytes, sessionId, transactionHashHex, opening }) {
        calls.push('receipt');
        assert.equal(sessionId, session);
        assert.equal(opening, false);
        assert.equal(transactionHashHex, hash);
        assert.deepEqual(observationBytes, executed);
        assert.equal(reviewed.height, String(local.target));
        assert(height > Number(reviewed.height));
        if (local.invalid) throw new Error('bad receipt');
        reviewed = undefined;
        return { position: position(), creationTimeMs: String(Date.now()), sessionRecordBytes: executed };
      },
    };
  };
  options.fetchPublic = async (url, init) => {
    assert.equal(init.method ?? 'GET', 'GET');
    assert.equal(init.headers['Accept-Encoding'], 'identity');
    assert(init.signal instanceof AbortSignal);
    if (url.startsWith(history)) {
      assert.equal(init.headers.Accept, archiveType);
      const [, start, through] = /^([1-9]\d*)\.norito\?through=([1-9]\d*)$/u.exec(url.slice(history.length));
      const first = Number(start), end = Math.min(first + local.perPage - 1, Number(through));
      pages.push([first, Number(through)]);
      return new Response(JSON.stringify([first, end, through]), { headers: { 'Content-Type': archiveType } });
    }
    const receipt = url !== sessionUrl + '.norito';
    if (receipt) {
      assert.equal(url, sessionUrl + '/transactions/' + hash + '.norito');
      assert.equal(init.headers.Accept, observationType);
      if (local.pending-- > 0) return new Response(null, { status: 202 });
    } else {
      assert.equal(init.headers.Accept, local.queries++ === 0 ? negotiated : observationType);
    }
    return new Response(receipt ? executed : approved, { headers: {
      'Content-Type': observationType, 'x-iroha-stock-height': String(receipt ? local.execution : local.target),
    } });
  };
  return { ...data, pages, readers };
}

for (const [mode, setup, tip] of [['archive', fixture, 12], ['paged', liveFixture, 3]]) {
  test(mode + ' refuses an exhausted policy before pairing for settlement or claim', async t => {
    for (const args of [settle, claim]) {
      const { options, local, calls, folder } = setup(t);
      local.lastHeight = String(tip);
      await assert.rejects(runStock(args, options), /later execution receipt/);
      assert.deepEqual(calls, [mode === 'archive' ? 'verify' : 'review']);
      assert(!existsSync(join(folder, 'receipts')));
    }
  });

  test(mode + ' stops if the reviewed height reaches the signed limit during pairing', async t => {
    const { options, local, calls, folder } = setup(t);
    local.lastHeight = String(tip + 1);
    options.pair = () => {
      if (mode === 'paged') local.target = tip + 1;
      else {
        const original = options.sdk.stock.verifyNativeStockFinalityV1;
        options.sdk.stock.verifyNativeStockFinalityV1 = input => ({
          ...original(input), position: { height: local.lastHeight, digestHex: digest('next') },
        });
      }
    };
    await assert.rejects(runStock(settle, options), /later execution receipt/);
    assert.equal(calls.filter(call => call === 'sign').length, 1);
    assert(!calls.includes('submit'));
    assert(!existsSync(join(folder, 'receipts')));
  });

  test(mode + ' verifies and recovers execution in the final policy block', async t => {
    const { options, local, calls } = setup(t);
    local.firstHeight = String(tip);
    local.lastHeight = String(tip + 1);
    if (mode === 'paged') local.execution = tip + 1;
    const receipt = await runStock(claim, options);
    assert.equal(receipt.height, local.lastHeight);
    assert.deepEqual(await runStock(recovery, options), receipt);
    assert.equal(calls.filter(call => call === 'sign').length, 1);
    assert.equal(calls.filter(call => call === 'submit').length, 1);
  });
}

test('requester requires canonical native witness bounds, even for a complete archive', async t => {
  for (const [firstHeight, lastHeight] of [['1', '13'], ['02', '13'], ['14', '13'], ['2', undefined],
    ['2', 13], ['2', '18446744073709551616']]) {
    const { options, local, calls } = fixture(t);
    Object.assign(local, { firstHeight, lastHeight });
    await assert.rejects(runStock(claim, options), /witness interval/);
    assert.deepEqual(calls, ['verify']);
  }
});

for (const args of [settle, claim]) {
  test(args[0] + ' reviews the authenticated source, rechecks after consent and verifies execution', async t => {
    const { options, local, calls, rows, folder } = fixture(t);
    local.pending = 2;
    local.lost = true;
    const result = await runStock(args, options);
    assert.equal(result.height, '13');
    assert.equal(result.status, 'execution verified');
    assert.deepEqual(result.outstandingAtExecution, [{ slot: 0, owner: 'original owner', remaining: '2.76' }]);
    assert.deepEqual(calls, ['verify', args[0], 'sign', 'close', 'verify', 'submit', 'verify receipt']);
    assert.equal(rows[1].status, 'signed');
    assert.equal(rows[2].status, 'admission unknown, checking execution');
    assert.equal(statSync(join(folder, 'receipts', hash + '.norito')).mode & 0o077, 0);
    calls.length = 0;
    local.age = 2 * 60_000;
    assert.deepEqual(await runStock(['receipt', network, session, hash], options), result);
    assert.deepEqual(calls, ['verify', 'verify receipt']);
  });
}

for (const args of [settle, claim]) {
  test(args[0] + ' extends a single verified prefix, then reconstructs the exact approval for recovery', async t => {
    const { options, local, calls, pages, readers, folder, config } = liveFixture(t);
    local.lost = true;
    local.pending = 2;
    local.perPage = 2;
    options.pair = () => { local.target = 4; };
    const result = await runStock(args, options);
    assert.equal(local.admitted, true);
    assert.equal(result.height, '5');
    assert.equal(result.status, 'execution verified');
    assert.deepEqual(result.outstandingAtExecution, [{ slot: 0, owner: 'original owner', remaining: '2.76' }]);
    assert.deepEqual(pages, [[1, 3], [3, 3], [4, 4], [5, 5]]);
    assert.deepEqual(calls, ['review', args[0], 'sign', 'close', 'review', 'submit', 'receipt']);
    assert.deepEqual(readers, [undefined]);
    const path = join(folder, 'receipts', hash);
    for (const ext of ['.norito', '.json']) assert.equal(statSync(path + ext).mode & 0o077, 0);
    const position = { height: '4', digestHex: digest('block4') };
    assert.deepEqual(JSON.parse(readFileSync(path + '.json')), { ...position,
      network, sessionId: session, networkPrefix: config.networkPrefix, xorAssetDefinition: asset, toriiUrl: config.toriiUrl,
      mirrorOrigin: config.mirrorOrigin, policySha3_384: digest(policy), hash, type: observationType,
      evidenceSha3_384: digest(approved) });
    pages.length = 0;
    calls.length = 0;
    local.age = 24 * 3600_000;
    assert.deepEqual(await runStock(recovery, options), result);
    assert.deepEqual(calls, ['review', 'receipt']);
    assert.deepEqual(pages, [[1, 4], [3, 4], [5, 5]]);
    assert.deepEqual(readers, [undefined, position]);
    assert.equal(local.queries, 2);
  });
}

test('recovery requires the saved approval bytes, binding and authenticated position', async t => {
  const { options, calls, local, folder } = liveFixture(t);
  local.invalid = true;
  await assert.rejects(runStock(settle, options), /bad receipt/);
  await assert.rejects(runStock(recovery, options), /bad receipt/);
  local.invalid = false;
  const path = join(folder, 'receipts', hash);
  const saved = JSON.parse(readFileSync(path + '.json'));
  for (const change of [{ network: session }, { sessionId: network }, { hash: '3'.repeat(64) },
    { policySha3_384: digest('other') }, { type: 'text/html' }, { height: '03' }]) {
    writeFileSync(path + '.json', JSON.stringify({ ...saved, ...change }));
    await assert.rejects(runStock(recovery, options), /approval record/);
  }
  writeFileSync(path + '.json', JSON.stringify({ ...saved, digestHex: digest('fork') }));
  await assert.rejects(runStock(recovery, options), /approval position changed/);
  writeFileSync(path + '.json', JSON.stringify(saved));
  writeFileSync(path + '.norito', 'altered observation');
  await assert.rejects(runStock(recovery, options), /approval bytes changed/);
  assert.equal(calls.filter(name => name === 'submit').length, 1);
  assert.equal(calls.filter(name => name === 'sign').length, 1);
  assert.equal(calls.filter(name => name === 'receipt').length, 2);
});

test('an independently staged XOR definition must match both verified records and the saved approval', async t => {
  // Test-only canonical asset derived from "Sora Cars independent requester test only".
  const other = '5iHFzmAgZNsCPCURWAC4bHu88uQQ';
  const { options, config, folder, verified, calls } = fixture(t);
  config.xorAssetDefinition = other;
  const save = () => writeFileSync(join(folder, 'public.json'), JSON.stringify(config));
  save();
  await assert.rejects(runStock(settle, options), /selected deployment/);
  assert(!calls.includes('sign'));
  verified.asset_definition = other;
  const paid = await runStock(claim, options);
  assert.deepEqual(await runStock(recovery, options), paid);
  for (const override of [{ xorAssetDefinition: asset }, { networkPrefix: 369 }, { toriiUrl: 'https://other.invalid' },
    { mirrorOrigin: 'https://changed.invalid' }]) {
    writeFileSync(join(folder, 'public.json'), JSON.stringify({ ...config, ...override }));
    await assert.rejects(runStock(recovery, options), /approval record/);
  }
  assert.equal(calls.filter(value => value === 'sign').length, 1);
  assert.equal(calls.filter(value => value === 'submit').length, 1);
});

test('linked or writable pins and replaced storage stop the requester before any write', async t => {
  for (const unsafe of ['linked', 'writable', 'receipt link', 'replaced', 'late replacement']) {
    const { options, calls, folder } = fixture(t);
    const receiptDir = join(folder, 'receipts');
    const replace = dir => {
      renameSync(dir, dir + '-old');
      mkdirSync(dir, { mode: 0o700 });
    };
    if (unsafe === 'linked') linkSync(join(folder, 'public.json'), join(folder, 'same-file'));
    if (unsafe === 'writable') chmodSync(join(folder, 'policy.norito'), 0o666);
    if (unsafe === 'receipt link') symlinkSync(options.root, receiptDir);
    if (unsafe === 'replaced') options.pair = () => { replace(folder); };
    if (unsafe === 'late replacement') options.report = row => {
      if (row.status === 'signed') replace(receiptDir);
    };
    await assert.rejects(runStock(settle, options), /owner-controlled|private Stock|directory changed/);
    assert(!calls.includes('submit'));
    if (unsafe !== 'replaced' && unsafe !== 'late replacement') assert(!calls.includes('sign'));
  }
});

test('receipt storage cannot overwrite another approval, follow links or create a second submission', async t => {
  const { options, folder, calls } = fixture(t);
  const receipts = join(folder, 'receipts');
  // A concurrent first request may have initialized the directory after us.
  options.pair = () => { if (!existsSync(receipts)) mkdirSync(receipts, { mode: 0o700 }); };
  const result = await runStock(settle, options);
  assert.equal(statSync(receipts).mode & 0o077, 0);
  await assert.rejects(runStock(settle, options), { code: 'EEXIST' });
  assert.deepEqual(await runStock(recovery, options), result);
  linkSync(join(receipts, hash + '.json'), join(receipts, 'link'));
  await assert.rejects(runStock(recovery, options), /owner-controlled/);
  assert.equal(calls.filter(value => value === 'submit').length, 1);
});

test('disappearing receipt files stop the write and every saved index fits its recovery reader', async t => {
  for (const extension of ['.json', '.norito', null]) {
    const { options, folder, calls, config } = fixture(t);
    const longOrigin = 'https://' + ('a'.repeat(57) + '.').repeat(55) + 'invalid';
    config.toriiUrl = longOrigin;
    writeFileSync(join(folder, 'public.json'), JSON.stringify(config));
    if (extension) {
      options.report = row => {
        if (row.status === 'signed') rmSync(join(folder, 'receipts', hash + extension));
      };
      await assert.rejects(runStock(settle, options), /approval changed before submission/);
      assert(!calls.includes('submit'));
    } else {
      const result = await runStock(settle, options);
      assert.deepEqual(await runStock(recovery, options), result);
    }
  }
});

test('the observation height is bounded canonical decimal and cannot accompany an archive', async t => {
  const { options, calls, readers } = liveFixture(t);
  for (const height of [null, '0', '1', '02', '2e0', '-2', '2.0', '2, 2', '18446744073709551616']) {
    const headers = { 'Content-Type': observationType };
    if (height !== null) headers['x-iroha-stock-height'] = height;
    options.fetchPublic = async () => new Response(approved, { headers });
    await assert.rejects(runStock(settle, options), /bounded Stock/);
  }
  options.fetchPublic = async () => new Response(approved, {
    headers: { 'Content-Type': archiveType, 'x-iroha-stock-height': '2' },
  });
  await assert.rejects(runStock(settle, options), /bounded Stock/);
  assert.deepEqual(calls, []);
  assert.deepEqual(readers, []);
});

test('a mirror cannot switch representation at confirmation or execution', async t => {
  for (const live of [true, false]) {
    for (const after of ['sign', 'submit']) {
      const { options, calls } = (live ? liveFixture : fixture)(t);
      const original = options.fetchPublic;
      options.fetchPublic = (url, init) => {
        if (!calls.includes(after) || url.includes('/history/')) return original(url, init);
        return new Response(approved, { headers: live ? { 'Content-Type': archiveType }
          : { 'Content-Type': observationType, 'x-iroha-stock-height': '5' } });
      };
      await assert.rejects(runStock(settle, options), /bounded Stock/);
      assert.equal(calls.includes('submit'), after === 'submit');
      if (after === 'submit') await assert.rejects(runStock(recovery, options), /bounded Stock/);
    }
  }
});

test('history frames reject malformed transport, no progress, overshoot and oversized advancement', async t => {
  for (const headers of [{ 'Content-Type': observationType, 'x-iroha-stock-height': '3' },
    { 'Content-Length': '67108865' }, { 'Content-Length': '2' }, { 'Content-Encoding': 'gzip' }]) {
    const { options, calls } = liveFixture(t);
    const original = options.fetchPublic;
    options.fetchPublic = (url, init) => url.includes('/history/')
      ? new Response('invalid', { headers: { 'Content-Type': archiveType, ...headers } }) : original(url, init);
    await assert.rejects(runStock(settle, options), /bounded Stock|Incomplete Stock/);
    assert.deepEqual(calls, []);
  }
  for (const end of [0, 4, 257]) {
    const { options, calls, local } = liveFixture(t);
    if (end === 257) local.target = end;
    const original = options.fetchPublic;
    options.fetchPublic = (url, init) => url.includes('/history/')
      ? new Response(JSON.stringify([1, end, String(local.target)]), { headers: { 'Content-Type': archiveType } })
      : original(url, init);
    await assert.rejects(runStock(settle, options), /history progress/);
    assert.deepEqual(calls, []);
  }
});

test('history catch-up runs before pairing and requires an explicit local budget for a second batch', async t => {
  for (const batches of [undefined, 2]) {
    const { options, local, folder, config, calls, pages } = liveFixture(t);
    local.target = 65;
    local.execution = 66;
    writeFileSync(join(folder, 'public.json'), JSON.stringify({ ...config, historyBatches: batches }));
    if (batches) {
      options.pair = () => { assert.equal(pages.length, 65); };
      const result = await runStock(settle, options);
      assert.deepEqual(pages.slice(63), [[64, 65], [65, 65], [66, 66]]);
      assert.deepEqual(await runStock(recovery, options), result);
    } else {
      await assert.rejects(runStock(settle, options), /catch-up budget/);
      assert.equal(pages.length, 64);
      assert.deepEqual(calls, []);
    }
  }
  const { options, folder, config, local, pages } = liveFixture(t);
  for (const historyBatches of [null, 0, -1, 1.5, '2', 65_536]) {
    writeFileSync(join(folder, 'public.json'), JSON.stringify({ ...config, historyBatches }));
    await assert.rejects(runStock(settle, options), /historyBatches/);
  }
  assert.equal(local.queries, 0);
  writeFileSync(join(folder, 'public.json'), JSON.stringify(config));
  local.target = '18446744073709551615';
  await assert.rejects(runStock(settle, options), /catch-up budget/);
  assert.deepEqual(pages, []);
});

test('the local budget also covers a long gap while the wallet pairs and approves', async t => {
  for (const historyBatches of [1, 2]) {
    const { options, local, calls, folder, config, pages } = liveFixture(t);
    writeFileSync(join(folder, 'public.json'), JSON.stringify({ ...config, historyBatches }));
    options.pair = () => { local.target = 68; local.execution = 69; };
    if (historyBatches === 1) {
      await assert.rejects(runStock(settle, options), /catch-up budget/);
      assert.deepEqual(pages.at(-1), [67, 68]);
      assert(!calls.includes('submit'));
    } else {
      assert.equal((await runStock(settle, options)).height, '69');
      assert.deepEqual(pages.slice(-3), [[67, 68], [68, 68], [69, 69]]);
      assert.equal(calls.filter(call => call === 'submit').length, 1);
    }
  }
});

test('an immediate receipt uses the same configured history bounds as cold recovery', async t => {
  const { options, local, calls, folder, config, pages } = liveFixture(t);
  local.execution = 70;
  writeFileSync(join(folder, 'public.json'), JSON.stringify({ ...config, historyBatches: 2 }));
  const receipt = await runStock(settle, options);
  assert.equal(receipt.height, '70');
  assert.equal(pages.length, 70);
  assert.deepEqual(await runStock(recovery, options), receipt);
  assert.equal(calls.filter(call => call === 'submit').length, 1);
});

test('a lost admission response and lagging replica only retry bounded mirror reads at the verified cursor', async t => {
  const { options, local, calls, pages } = liveFixture(t);
  local.lost = true;
  const original = options.fetchPublic;
  const attempts = [], delays = [];
  options.wait = async delay => delays.push(delay);
  options.fetchPublic = async (url, init) => {
    if (calls.includes('submit')) {
      assert.equal(init.method ?? 'GET', 'GET');
      attempts.push(url);
      if (attempts.length === 1) return new Response(null, { status: 503, headers: { 'Retry-After': '2' } });
      if (attempts.length === 4) return new Response(null, { status: 404 });
    }
    return original(url, init);
  };
  assert.equal((await runStock(settle, options)).status, 'execution verified');
  assert.deepEqual(delays, [2000, 1000]);
  const receipt = sessionUrl + '/transactions/' + hash + '.norito';
  const last = history + '5.norito?through=5';
  assert.deepEqual(attempts, [receipt, receipt, history + '4.norito?through=5', last, last]);
  assert.deepEqual(pages, [[1, 3], [2, 3], [3, 3], [4, 5], [5, 5]]);
  assert.equal(calls.filter(call => call === 'sign').length, 1);
  assert.equal(calls.filter(call => call === 'submit').length, 1);
});

test('transient read errors have a shared retry count and cannot extend a signed transaction', async t => {
  let elapsed = 0;
  t.mock.method(performance, 'now', () => elapsed);
  for (const scenario of ['network', 'too long', 'expired', 'redirect']) {
    const { options, calls } = liveFixture(t);
    const original = options.fetchPublic;
    const delays = [];
    options.wait = async delay => {
      delays.push(delay);
      if (scenario === 'expired') elapsed += 121_000;
    };
    options.fetchPublic = async (url, init) => {
      if (!calls.includes('sign')) return original(url, init);
      if (scenario === 'network') throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });
      const response = new Response(null, { status: 429, headers: { 'Retry-After': scenario === 'too long' ? '99' : '1' } });
      if (scenario === 'redirect') Object.defineProperty(response, 'redirected', { value: true });
      return response;
    };
    await assert.rejects(runStock(settle, options),
      scenario === 'expired' ? /expired/ : scenario === 'redirect' ? /bounded Stock/ : /temporarily unavailable/);
    assert.deepEqual(delays, scenario === 'network' ? [500, 1000] : scenario === 'expired' ? [1000] : []);
    assert(!calls.includes('submit'));
  }
});

test('pending polls do not replenish retries and failed receipt reads are recoverable without another signature', async t => {
  const { options, calls } = liveFixture(t);
  const original = options.fetchPublic;
  let count = 0;
  options.fetchPublic = (url, init) => {
    if (!calls.includes('submit')) return original(url, init);
    return new Response(null, { status: ++count % 2 ? 502 : 202 });
  };
  await assert.rejects(runStock(settle, options), /temporarily unavailable/);
  assert.equal(count, 5);
  options.fetchPublic = original;
  assert.equal((await runStock(recovery, options)).height, '5');
  assert.equal(calls.filter(value => value === 'sign').length, 1);
  assert.equal(calls.filter(value => value === 'submit').length, 1);
});

test('renewing a batch cannot renew the signed TTL, even with a stalled wall clock', async t => {
  const { options, local, calls, folder, config, pages } = liveFixture(t);
  writeFileSync(join(folder, 'public.json'), JSON.stringify({ ...config, historyBatches: 2 }));
  const wall = Date.now();
  let elapsed = 0;
  t.mock.method(Date, 'now', () => wall);
  t.mock.method(performance, 'now', () => elapsed);
  options.pair = () => { local.target = 68; local.execution = 69; };
  const original = options.fetchPublic;
  options.fetchPublic = async (url, init) => {
    const response = await original(url, init);
    if (calls.includes('sign') && url.startsWith(history)) elapsed += 1900;
    return response;
  };
  await assert.rejects(runStock(settle, options), /expired before submission/);
  assert.deepEqual(pages.at(-1), [67, 68]);
  assert(!calls.includes('submit'));
  assert(!existsSync(join(folder, 'receipts')));
});

test('per-request elapsed time is checked even before the abort callback runs', async t => {
  const { options, calls, pages } = liveFixture(t);
  let elapsed = 0;
  t.mock.method(performance, 'now', () => elapsed);
  const original = options.fetchPublic;
  options.fetchPublic = async (url, init) => {
    const response = await original(url, init);
    if (url.startsWith(history)) elapsed += 15_001;
    assert(!init.signal.aborted);
    return response;
  };
  await assert.rejects(runStock(settle, options), /mirror request timed out/);
  assert.deepEqual(pages, [[1, 3]]);
  assert.deepEqual(calls, []);
});

test('only one authenticated stale tip can be refreshed on the same prefix before pairing', async t => {
  const { options, local, pages } = liveFixture(t);
  local.age = 65_000;
  const original = options.fetchPublic;
  options.fetchPublic = async (url, init) => {
    if (url === sessionUrl + '.norito' && local.queries === 1) {
      local.age = 1;
      local.target++;
    }
    return original(url, init);
  };
  options.pair = () => { assert.equal(local.queries, 2); };
  assert.equal((await runStock(settle, options)).height, '5');
  assert.deepEqual(pages, [[1, 3], [2, 3], [3, 3], [4, 4], [5, 5]]);
  const stale = liveFixture(t);
  stale.local.age = 65_000;
  await assert.rejects(runStock(settle, stale.options), /stale/);
  assert.deepEqual(stale.calls, ['review', 'review']);
  assert.equal(stale.pages.length, 3);
});

test('post-consent rollback, changed row or stale tip prevents broadcasting', async t => {
  for (const [change, reason] of [[{ target: 2 }, /backwards/], [{ target: 4, record: Buffer.from('different') },
    /changed during approval/], [{ age: 65_000 }, /stale/]]) {
    const { options, local, calls } = liveFixture(t);
    options.pair = () => { Object.assign(local, change); };
    await assert.rejects(runStock(settle, options), reason);
    assert(!calls.includes('submit'));
    assert.equal(local.queries, change.age ? 3 : 2);
  }
});

test('one fresh witnessed tip may replace a stale unchanged approval after consent', async t => {
  for (const changed of [false, true]) {
    const { options, calls, local, pages } = liveFixture(t);
    const original = options.fetchPublic;
    options.pair = () => { local.age = 65_000; };
    options.fetchPublic = (url, init) => {
      if (url === sessionUrl + '.norito' && local.queries === 2) {
        local.age = 1;
        local.target = 4;
        if (changed) local.record = Buffer.from('changed row');
      }
      return original(url, init);
    };
    if (changed) await assert.rejects(runStock(settle, options), /changed during approval/);
    else assert.equal((await runStock(settle, options)).height, '5');
    assert.equal(local.queries, 3);
    assert.deepEqual(pages[3], [4, 4]);
    assert.equal(calls.includes('submit'), !changed);
  }
});

test('the default transport pins every read, omits credentials and refuses redirects', async t => {
  const { options, calls } = liveFixture(t);
  const { fetchPublic } = options;
  delete options.fetchPublic;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.cache, 'no-store');
    assert.equal(init.referrerPolicy, 'no-referrer');
    const response = await fetchPublic(url, init);
    if (url.startsWith(history)) Object.defineProperty(response, 'url', { value: 'https://other.invalid/' });
    return response;
  });
  await assert.rejects(runStock(settle, options), /bounded Stock/);
  assert.deepEqual(calls, []);
});

test('the last freshness and expiry checks run immediately before broadcast', async t => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  for (const [delay, reason] of [[61_000, /stale/], [120_000, /expired before submission/]]) {
    const { options, calls } = liveFixture(t);
    options.report = row => { if (row.status === 'signed') now += delay; };
    await assert.rejects(runStock(settle, options), reason);
    assert(!calls.includes('submit'));
  }
});

test('an execution must advance past the approval block', async t => {
  const { options, local, calls } = liveFixture(t);
  local.execution = local.target;
  await assert.rejects(runStock(settle, options), /Non-advancing/);
  await assert.rejects(runStock(recovery, options), /Non-advancing/);
  assert(!calls.includes('receipt'));
  assert.equal(calls.filter(name => name === 'submit').length, 1);
});

test('an incomplete claim check never reports an empty pot or a partial list', async t => {
  const { options, local } = fixture(t);
  local.claimError = new Error('native verifier unavailable');
  const result = await runStock(settle, options);
  assert.equal(result.status, 'execution verified');
  assert.equal(result.outstandingAtExecution, null);
});

test('refuses alternate owners, fee input, foreign pins, stale evidence and unavailable receipts', async t => {
  const { options, calls, folder, local, verified } = fixture(t);
  for (const args of [[...claim, 'redirect'], [...settle, 'second'], [...claim.slice(0, 4), '8'],
    ...['-1', '0', '1.00', '3e4'].map(value => [...settle.slice(0, 3), value])]) {
    await assert.rejects(runStock(args, options));
  }
  writeFileSync(join(folder, 'policy.norito'), 'foreign');
  await assert.rejects(runStock(settle, options), /deployment pin/);
  writeFileSync(join(folder, 'policy.norito'), policy);
  local.age = 60_001;
  await assert.rejects(runStock(settle, options), /stale/);
  local.age = -20_000;
  await assert.rejects(runStock(claim, options), /future/);
  local.age = 50;
  verified.asset_definition = 'untrusted';
  await assert.rejects(runStock(settle, options), /selected deployment/);
  assert(!calls.includes('sign'));
  verified.asset_definition = asset;
  local.pending = 60;
  await assert.rejects(runStock(claim, options), /unconfirmed/);
  assert.equal(calls.filter(call => call === 'submit').length, 1);
  assert(!calls.includes('verify receipt'));
});

test('approval changes, withdrawal of consent or altered signed bytes prevent submission', async t => {
  const { options, local, calls, folder } = fixture(t);
  options.pair = () => { throw new Error('cancel'); };
  await assert.rejects(runStock(settle, options), /cancel/);
  assert(!calls.includes('sign'));
  assert.equal(calls.at(-1), 'close');
  let displaysClosed = 0;
  options.pair = () => () => { displaysClosed++; };
  local.expired = true;
  await assert.rejects(runStock(settle, options), /expired during approval/);
  assert.equal(displaysClosed, 1);
  local.expired = false;
  options.pair = () => { local.age = 65_000; };
  await assert.rejects(runStock(settle, options), /stale/);
  local.age = 1;
  options.pair = () => { local.record = Buffer.from('another session'); };
  await assert.rejects(runStock(settle, options), /changed during approval/);
  options.sdk.codec.browserSignedTransactionHashHex = () => '3'.repeat(64);
  await assert.rejects(runStock(settle, options), /transaction hash changed/);
  assert(!calls.includes('submit'));
  assert(!existsSync(join(folder, 'receipts')));
});

test('an unverified execution never becomes a payment or causes a second submission', async t => {
  const { options, calls, folder } = fixture(t);
  const original = options.sdk.stock.verifyNativeStockReceiptV1;
  options.sdk.stock.verifyNativeStockReceiptV1 = () => { throw new Error('unverified chain extension'); };
  await assert.rejects(runStock(claim, options), /unverified chain/);
  const retry = ['receipt', network, session, hash];
  await assert.rejects(runStock(retry, options), /unverified chain/);
  options.sdk.stock.verifyNativeStockReceiptV1 = original;
  assert.equal((await runStock(retry, options)).status, 'execution verified');
  writeFileSync(join(folder, 'receipts', hash + '.norito'), Buffer.from('invalid'));
  await assert.rejects(runStock(retry, options));
  assert.equal(calls.filter(name => name === 'sign').length, 1);
  assert.equal(calls.filter(name => name === 'submit').length, 1);
});

test('response bodies are bounded before any native operation', async t => {
  const { options, calls } = fixture(t);
  for (const headers of [{ 'Content-Type': 'text/html' }, { 'Content-Length': '80000000' }, { 'Content-Length': '3' }, { 'Content-Encoding': 'gzip' }]) {
    options.fetchPublic = async () => new Response(approved, { headers: { 'Content-Type': 'application/x-norito', ...headers } });
    await assert.rejects(runStock(settle, options));
  }
  assert.deepEqual(calls, []);
});

test('the one-use QR can only be displayed by direct local navigation', async t => {
  let url;
  const close = await displayQr('iroha://connect?app_pk=' + 'a'.repeat(1580) + '&token=private', value => { url = value; });
  t.after(close);
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/[a-f0-9]{64}$/u);
  const load = (address, headers) => new Promise((resolve, reject) => {
    get(address, { headers, agent: false }, response => {
      const body = [];
      response.on('data', chunk => body.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(body) }));
      response.on('error', reject);
    }).on('error', reject);
  });
  for (const headers of [{ Host: 'other.invalid' }, { Origin: 'https://other.invalid' },
    { 'Sec-Fetch-Site': 'cross-site' }, { 'Sec-Fetch-Dest': 'iframe' }]) {
    assert.equal((await load(url, headers)).status, 404);
  }
  assert.equal((await load(url + '?other')).status, 404);
  const image = await load(url, { 'Sec-Fetch-Site': 'none', 'Sec-Fetch-Dest': 'document' });
  assert.equal(image.status, 200);
  assert.equal(image.headers['content-type'], 'image/png');
  assert(image.headers['cache-control'].includes('no-store'));
  assert.equal(image.body.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  await assert.rejects(load(url), /ECONNREFUSED/);
});

test('verified 1 XOR settlement and small remaining claims reject high fees before pairing', async t => {
  const { options, verified, calls } = fixture(t);
  verified.stake = '1';
  await assert.rejects(runStock(settle, options), /0\.0125/);
  const read = options.sdk.stock.verifyNativeStockClaimV1;
  for (const remaining of ['2', '2.00000001', '7.99', '8']) {
    options.sdk.stock.verifyNativeStockClaimV1 = args => ({ ...read(args), stake: undefined, remaining });
    await assert.rejects(runStock(['claim', network, session, '0.012500000001', '0'], options), /0\.0125/);
  }
  assert.deepEqual(calls, Array(5).fill('verify'));
});

test('only a verified zero-liability no-payout session can settle a zero stake', async t => {
  const { options, calls, verified } = fixture(t);
  Object.assign(verified, { stake: '0', liability: '0' });
  await assert.rejects(runStock(settle, options), /0\.0125/);
  Object.assign(verified, { payout_policy: 'no_payout', liability: '1' });
  await assert.rejects(runStock(settle, options), /0\.0125/);
  verified.liability = '0';
  await assert.rejects(runStock(['settle', network, session, '0'], options));
  assert.ok(!calls.includes('sign'));
  assert.equal((await runStock(settle, options)).status, 'execution verified');
  assert.ok(calls.includes('submit'));
});

test('closing the local request cancels pairing and never sends a late approval', async t => {
  const { options, calls } = fixture(t);
  const controller = new AbortController();
  options.signal = controller.signal;
  options.pair = () => { controller.abort(); };
  await assert.rejects(runStock(settle, options), { name: 'AbortError' });
  assert.ok(calls.includes('close'));
  assert.ok(!calls.includes('sign') && !calls.includes('submit'));
});

test('a driver verifies a public relayer settlement from its historical review, without signing or a local receipt', async t => {
  const { options, calls, local, folder, verified } = fixture(t);
  const results = [{ account: 'winner', amount: '6' }, { account: 'other', amount: '0' }];
  Object.assign(verified, { liability: '6', winner_slots: [0], entrants: results });
  local.age = 600_000;
  const read = options.fetchPublic;
  const receiptUrl = sessionUrl + '/transactions/' + hash;
  options.fetchPublic = async (url, init) => {
    assert.equal(init.method ?? 'GET', 'GET');
    if (url === receiptUrl + '/review.norito') return read(sessionUrl + '.norito', init);
    assert.equal(url, receiptUrl + '.norito');
    return read(url, init);
  };
  const args = ['verify', network, session, hash];
  const receipt = await runStock(args, options);
  assert.deepEqual(receipt.award, { stake: '3', pool: '6', winners: [0],
    entrants: results.map((row, slot) => ({ ...row, slot })) });
  assert.equal(receipt.outstandingAtExecution[0].remaining, '2.76');
  assert.equal(existsSync(join(folder, 'receipts')), false);
  assert.deepEqual(calls, ['verify', 'verify receipt']);
  options.sdk.stock.verifyNativeStockReceiptV1 = () => { throw new Error('substituted execution'); };
  await assert.rejects(runStock(args, options), /substituted/);
  options.sdk.stock.deriveStockSettlementV1 = () => { throw new Error('not a terminal row'); };
  await assert.rejects(runStock(args, options), /not a terminal/);
  assert(!calls.includes('submit') && !calls.includes('sign'));
});

test('closing the tab releases a pending proof read and a pending retry', async t => {
  for (const delayed of [false, true]) {
    const { options, calls } = fixture(t);
    const controller = new AbortController();
    options.signal = controller.signal;
    delete options.wait;
    let attempts = 0;
    options.fetchPublic = async (_url, init) => {
      attempts++;
      setImmediate(() => controller.abort());
      if (delayed) return new Response(null, { status: 503, headers: { 'retry-after': '10' } });
      await new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true }));
    };
    await assert.rejects(runStock(settle, options), { name: 'AbortError' });
    assert.equal(attempts, 1);
    assert.deepEqual(calls, []);
  }
});

test('explicit mirror replica continues at the verified cursor and never handles a submission', async t => {
  const { options, local, calls, pages, folder, config } = liveFixture(t);
  const replica = 'https://second.invalid';
  const save = mirrorReplicaOrigin => writeFileSync(join(folder, 'public.json'),
    JSON.stringify({ ...config, mirrorReplicaOrigin }));
  for (const bad of [null, 2, config.toriiUrl, config.mirrorOrigin, 'http://second.invalid',
    replica + '/', replica + '?session=other', 'https://name@second.invalid']) {
    save(bad);
    await assert.rejects(runStock(settle, options), /replica origin/);
    assert.deepEqual(calls, []);
  }
  save(replica);
  const read = options.fetchPublic;
  const delays = [], paths = [];
  local.lost = true;
  options.wait = async ms => delays.push(ms);
  options.fetchPublic = async (url, init) => {
    const target = new URL(url);
    assert.equal(init.method ?? 'GET', 'GET');
    assert.deepEqual(Object.keys(init.headers).sort(), ['Accept', 'Accept-Encoding']);
    paths.push(target.origin);
    if (url === history + '2.norito?through=3') return new Response(null, { status: 503 });
    if (url === sessionUrl + '/transactions/' + hash + '.norito') return new Response(null, { status: 404 });
    return read(url.replace(replica, config.mirrorOrigin), init);
  };
  const result = await runStock(settle, options);
  assert.equal(result.status, 'execution verified');
  assert.deepEqual(delays, [500, 2000]);
  assert.deepEqual(pages, [[1, 3], [2, 3], [3, 3], [4, 5], [5, 5]]);
  assert.deepEqual(paths.slice(-3), [replica, replica, replica]);
  assert.deepEqual(await runStock(recovery, options), result);
  save(undefined);
  await assert.rejects(runStock(recovery, options), /approval record/);
  for (const op of ['sign', 'submit']) assert.equal(calls.filter(call => call === op).length, 1);
});

test('malformed evidence cannot trigger replica failover', async t => {
  const { options, folder, config, calls } = fixture(t);
  writeFileSync(join(folder, 'public.json'), JSON.stringify({ ...config, mirrorReplicaOrigin:'https://second.invalid' }));
  const paths = [];
  options.fetchPublic = async url => {
    paths.push(url);
    return new Response('bad observation', { headers: { 'Content-Type':'application/x-norito' } });
  };
  await assert.rejects(runStock(settle, options));
  assert.deepEqual(paths, [sessionUrl + '.norito']);
  assert(!calls.includes('sign') && !calls.includes('submit'));
});
