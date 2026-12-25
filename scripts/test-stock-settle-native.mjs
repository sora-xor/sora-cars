// Local public fixture. The Rust wallet signs the transaction bytes before
// this test sees them. No wallet secrets, live node or relay are involved.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { startStockMirror, stockPublisher } from './stock-mirror.mjs';
import { loadSdk, runStock } from './stock-settle.mjs';

const sibling = new URL('../../iroha/', import.meta.url);
const bytes = value => Buffer.from(value, 'hex');
const limit = 32 * 1024 * 1024;
const digest = data => createHash('sha3-384').update(data).digest('hex');
let cached;
function fixture() {
  if (cached) return cached;
  const output = execFileSync('cargo', ['test', '--offline', '--locked', '-p', 'iroha_wallet', '--lib',
    'stock::signing::tests::stock_wallet_authenticates_fee_capped_relay_and_full_payout',
    '--', '--exact', '--nocapture'], { cwd: sibling, encoding: 'utf8', maxBuffer: limit });
  const rows = output.split('\n').filter(line => line.startsWith('STOCK_WALLET='));
  assert.equal(rows.length, 1);
  cached = JSON.parse(rows[0].slice('STOCK_WALLET='.length));
  return cached;
}

test('native requester reconstructs both exact Rust transactions and verifies their separate receipts',
  t => exerciseLedger(t, false));
test('cold recovery independently verifies historical Rust settlement and claim, without a signer',
  t => exerciseLedger(t, true));

async function exerciseLedger(t, recoveryOnly) {
  const sdk = await loadSdk();
  const { stock, browser, game, codec } = sdk;
  const { getNativeBinding } = await import(new URL('javascript/iroha_js/dist/native.js', sibling).href);
  const { decodeTransactionPayloadJson, AccountAddress } = await import(new URL('javascript/iroha_js/dist/index.js', sibling).href);
  // Only the SDK may load this host. Complete its custody checks before
  // generating a fresh ledger cut, preserving the 60-second freshness guard.
  for (const api of ['verifyStockFinalityV1', 'createStockHistoryV1', 'splitStockEvidenceV1']) {
    assert.equal(typeof getNativeBinding()[api], 'function');
  }
  const { settlement, claim, execution_hex: executionHex } = fixture();
  const networkId = browser.NetworkId.fromBytes(bytes(settlement.network_hex));
  const sessionId = settlement.session_id, networkPrefix = 753, authority = settlement.authority;
  const baseUrl = 'https://torii.invalid', mirrorOrigin = 'https://mirror.invalid';
  const policyBytes = bytes(settlement.policy_hex);
  const unpaid = stock.verifyNativeStockClaimV1({ sessionRecordBytes: bytes(claim.record_hex), networkPrefix, slot: 0 });
  const xorAssetDefinition = unpaid.asset_definition;
  const operations = [
    ['settle', settlement, claim.evidence_hex, '3'], ['claim', claim, executionHex, '4'],
  ];
  for (const live of [false, true]) {
    const root = mkdtempSync(join(realpathSync(tmpdir()), 'stock-native-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const folder = join(root, settlement.network_hex);
    mkdirSync(folder, { mode: 0o700 });
    writeFileSync(join(folder, 'public.json'), JSON.stringify({
      networkId: networkId.literal, networkPrefix, toriiUrl: baseUrl, mirrorOrigin, xorAssetDefinition,
      policySha3_384: digest(policyBytes),
    }));
    writeFileSync(join(folder, 'policy.norito'), policyBytes);
    for (const operation of operations) await exercise(root, live, ...operation);
  }

  async function exercise(root, live, mode, entry, execution, height) {
    let submitted = 0, approvals = 0;
    const evidenceBytes = bytes(entry.evidence_hex);
    const read = () => stock.verifyNativeStockFinalityV1({ networkId, networkPrefix, sessionId, policyBytes, evidenceBytes });
    const base = mirrorOrigin + '/v1/stock/' + settlement.network_hex;
    const sessionHex = sessionId.slice(5, 69).toLowerCase();
    const mirror = base + '/' + sessionHex;
    const history = base + '/history/';
    const publicReview = mirror + '/transactions/' + entry.hash_hex + '/review.norito';
    const publicReceipt = mirror + '/transactions/' + entry.hash_hex + '.norito';
    // Serve one decision per page so the fixture forces a cold start, a
    // same-height read, an extension and a full recovery from local files.
    const source = live && stock.splitNativeStockEvidenceV1(evidenceBytes, 1);
    const receiptFrame = live && stock.splitNativeStockEvidenceV1(bytes(execution), 1);
    const pageStarts = [];
    let server;
    if (live) {
      const directory = join(realpathSync(root), 'public-' + mode, settlement.network_hex);
      mkdirSync(directory, { recursive: true, mode: 0o700 });
      const deployment = { directory, networkHex: settlement.network_hex };
      const publish = stockPublisher(deployment);
      const pages = [...source.pages, ...receiptFrame.pages.slice(source.pages.length)];
      pages.forEach((pageBytes, index) => publish.history({ first: String(index + 1), pageBytes }));
      publish.current({ sessionHex, height: source.height, observationBytes: source.observationBytes });
      if (mode === 'settle') publish.review({ sessionHex, transactionHashHex: entry.hash_hex,
        height: source.height, observationBytes: source.observationBytes });
      publish.receipt({ sessionHex, transactionHashHex: entry.hash_hex,
        height: receiptFrame.height, observationBytes: receiptFrame.observationBytes });
      server = await startStockMirror({ ...deployment, port: 0 });
      t.after(server.close);
    }
    const fetchPublic = async (address, init) => {
      const url = String(address);
      if (recoveryOnly) {
        assert.equal(init.method ?? 'GET', 'GET');
        assert(url.startsWith(history) || url === publicReceipt || (mode === 'settle' && url === publicReview));
      }
      if (url === baseUrl + '/v1/accounts/inspect') {
        const body = JSON.parse(init.body);
        assert([authority, unpaid.owner].includes(body.account_id));
        const account = AccountAddress.fromI105(body.account_id, networkPrefix);
        return Response.json({ ...body, account_id_hex: account.canonicalHex(),
          kind: 'single_key', curve_id: 2, algorithm: 'ml-dsa', controller: { status: 'absent' } });
      }
      if (url === baseUrl + '/v1/pipeline/transactions') {
        assert.equal(init.method, 'POST');
        assert(Buffer.from(init.body).equals(bytes(entry.signed_hex)), 'submitted bytes differ from the Rust transaction');
        assert.equal(++submitted, 1);
        // Torii's minimal acknowledgement: no body, both identity headers.
        return new Response(null, { status: 202, headers: {
          'x-iroha-entrypoint-hash': entry.hash_hex, 'x-iroha-signed-transaction-hash': entry.hash_hex,
        } });
      }
      if (live && url.startsWith(history)) {
        const [, first, through] = /^([1-9]\d*)\.norito\?through=([1-9]\d*)$/u.exec(url.slice(history.length));
        const frame = through === source.height ? source : receiptFrame;
        assert.equal(through, frame.height);
        assert.equal(init.headers.Accept, 'application/x-norito');
        pageStarts.push([first, through]);
      } else if (url !== mirror + '.norito' && url !== publicReview) {
        assert.equal(url, publicReceipt);
        assert.equal(submitted, recoveryOnly ? 0 : 1);
      }
      if (!live) return new Response(url === publicReceipt ? bytes(execution) : evidenceBytes,
        { headers: { 'Content-Type': 'application/x-norito' } });
      // Only this test substitutes the proxy's loopback upstream for HTTPS.
      const response = await fetch(server.origin + url.slice(mirrorOrigin.length), { ...init, redirect: 'error' });
      return new Response(response.body, { headers: response.headers, status: response.status });
    };
    // Replace only the interactive Connect channel. Rebuild the single
    // instruction from the request and verify it through the actual wallet SDK.
    const pair = async args => ({
      walletUri: 'local',
      close() {},
      async sign() {
        const client = new browser.ToriiBrowserClient(baseUrl, { networkId, networkPrefix, fetchImpl: fetchPublic });
        const nativeIdentity = await client.inspectAccountIdentity(authority);
        const binding = { authority, networkId, networkPrefix, baseUrl, nativeIdentity };
        if (mode === 'claim') {
          assert.equal(args.owner, unpaid.owner);
          assert.equal(args.amount, '6');
          binding.payoutIdentity = await client.inspectAccountIdentity(args.owner);
        }
        const tx = JSON.parse(decodeTransactionPayloadJson(bytes(entry.payload_hex), networkPrefix));
        const instruction = mode === 'settle' ? game.buildGameInstructionV1('SettleGameSessionV1', args.settlement)
          : { ClaimGamePayoutV1: { session_id: args.sessionId, slot: args.slot, amount: args.amount, destination: args.owner } };
        const creationTimeMs = Number(tx.creation_time_ms), ttlMs = 120_000;
        const payload = codec.buildBrowserInstructionTransactionPayload({ ...binding, creationTimeMs,
          ttlMs, instructions: [instruction], feePayment: { payer: 'authority',
            chargeLimits: [{ kind: 'nexus', assetDefinitionId: args.xorAssetDefinition, maxAmount: args.maxFee }] } });
        assert(Buffer.from(payload).equals(bytes(entry.payload_hex)), 'rebuilt payload differs from the Rust transaction');
        const pins = { ...binding, sessionId, xorAssetDefinition, maxFee: args.maxFee, signingPublicKey: bytes(entry.public_key_hex) };
        const wallet = {
          isCurrent: () => true, readFinalizedSession: () => read().sessionRecordBytes,
          verifyClaim: stock.verifyNativeStockClaimV1, verifySettlement: stock.verifyNativeStockSettlementV1,
          confirm: () => ++approvals === 1, signTransactionHash: () => bytes(entry.signature_hex),
        };
        const approved = mode === 'settle'
          ? await stock.approveStockSettlementV1(payload, pins, wallet)
          : await stock.approveStockClaimV1(payload, { ...pins, slot: 0, owner: unpaid.owner, amount: unpaid.remaining, revision: unpaid.revision }, wallet);
        return { ...approved, expiresAtMs: creationTimeMs + ttlMs };
      },
    });
    const connect = mode === 'settle' ? { connectStockSettlementV1: pair } : { connectStockClaimV1: pair };
    const args = [mode, networkId.literal, sessionId, '0.0125', ...(mode === 'claim' ? ['0'] : [])];
    const status = [];
    const options = { sdk: { ...sdk, connect }, root, fetchPublic, pair: () => {}, report: row => status.push(row.status ?? row.operation) };
    const recover = ['receipt', networkId.literal, sessionId, entry.hash_hex];
    let receipt;
    if (recoveryOnly) {
      if (mode === 'settle') {
        // No requester receipt has been created. This award is still in
        // custody, even though the transaction itself succeeded.
        const publicResult = await runStock(['verify', networkId.literal, sessionId, entry.hash_hex], {
          sdk: { stock, browser, game }, root, fetchPublic, pair: assert.fail,
        });
        assert.equal(publicResult.height, height);
        assert.equal(publicResult.award.pool, '6');
        assert.deepEqual(publicResult.award.winners, [0]);
        assert.deepEqual(publicResult.award.entrants.map(row => row.amount), ['6', '0']);
        assert.deepEqual(publicResult.outstandingAtExecution, [{ slot: 0, owner: unpaid.owner, remaining: '6' }]);
        pageStarts.length = 0;
      }
      // Independently recreate the on-disk approval from Rust evidence.
      // No time adjustment, fresh review, live Connect context or write.
      const dir = join(root, settlement.network_hex, 'receipts');
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const file = join(dir, entry.hash_hex);
      const frame = live ? source.observationBytes : evidenceBytes;
      writeFileSync(file + '.norito', frame, { mode: 0o600 });
      writeFileSync(file + '.json', JSON.stringify({
        network: networkId.literal, sessionId, networkPrefix, xorAssetDefinition, toriiUrl: baseUrl, mirrorOrigin,
        hash: entry.hash_hex, policySha3_384: digest(policyBytes), evidenceSha3_384: digest(frame),
        type: live ? 'application/vnd.iroha.stock-observation.v1+norito' : 'application/x-norito',
        ...read().position,
      }), { mode: 0o600 });
      receipt = await runStock(recover, {
        sdk: { stock, browser, game }, root, fetchPublic, pair: () => assert.fail('recovery attempted to pair'),
      });
    } else {
      receipt = await runStock(args, options);
      assert.deepEqual(status, [mode, 'signed']);
      assert.deepEqual(await runStock(recover, options), receipt);
    }
    assert.equal(receipt.height, height);
    assert.equal(receipt.hash, entry.hash_hex);
    assert.deepEqual(receipt.outstandingAtExecution, mode === 'settle'
      ? [{ slot: 0, owner: unpaid.owner, remaining: unpaid.remaining }]
      : []);
    if (live) {
      const starts = source.pages.map((_, index) => [String(index + 1), source.height]);
      starts.push([height, height]);
      assert.deepEqual(pageStarts, recoveryOnly ? starts : [...starts, ...starts]);
    }
    assert.equal(submitted, recoveryOnly ? 0 : 1);
    assert.equal(approvals, recoveryOnly ? 0 : 1);
  }
}
