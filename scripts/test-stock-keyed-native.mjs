// Cross-repository, local release rehearsal. Core executes the race and
// the operator verifies its exact rows. This reader gets only public files.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startStockMirror } from './stock-mirror.mjs';
import { verifyHandoff } from './verify-stock-handoff.mjs';
import { loadSdk, verifyStockPqPolicy } from './stock-settle.mjs';
import { reviewSuccessor, runBrowserHandoff } from './lib/stock-browser-handoff.mjs';
import { TAIRA_NETWORK_PREFIX } from '../src/chain/taira.ts';

const sibling = realpathSync(fileURLToPath(new URL('../../iroha/', import.meta.url)));
const target = join(sibling, 'target');
const marked = /^[a-f0-9]{63}[13579bdf]$/u;
const commissioned = process.env.STOCK_KEYED_NETWORK === '1';
const pqBeacon = process.env.STOCK_KEYED_PQ_BEACON === '1';
const rotation = process.env.STOCK_KEYED_ROTATION === '1';
const desktop = process.env.STOCK_KEYED_DESKTOP === '1';
const handoff = process.env.STOCK_KEYED_BROWSER === '1';
const retain = process.env.STOCK_KEEP_PROOFS === '1';
assert.ok(!retain || handoff, 'Only the isolated browser handoff can retain public proofs.');
const oneXor = process.env.STOCK_KEYED_ONE_XOR === '1';
assert.ok(!oneXor || handoff, 'Reduced fees require the disposable paid browser handoff.');
// The desktop entry fixture commissions its own network with the wallet's
// display prefix. The remaining native fixtures use the SDK test prefix.
const networkPrefix = handoff ? TAIRA_NETWORK_PREFIX : 753;
const beaconHeights = handoff ? [10n, 11n, 22n, 23n] : commissioned ? [6n, 7n, 14n, 15n] : [4n, 5n];
if (handoff) {
  assert.ok(commissioned && pqBeacon && desktop && !rotation, 'The paid handoff requires its own live PQ wallet deployment.');
}
if (rotation) {
  assert.ok(commissioned && pqBeacon && desktop, 'Rotation requires a live PQ network and the independent desktop reader.');
  beaconHeights.push(22n, 23n);
}
assert.ok(!desktop || pqBeacon, 'The desktop boundary check requires the signed PQ epoch.');

// Use the pinned operator transcript in another process. Do not import the
// game reader, its accepted height or its authenticated session into the wallet.
function desktopGate(home, policyDigest, [network, session, height, hash]) {
  assert.equal(height, rotation ? '24' : commissioned ? '17' : '7');
  const wallet = realpathSync(join(sibling, '../iroha-demo-javascript'));
  const artifact = process.env.IROHA_JS_NATIVE_DIR;
  assert.ok(artifact && realpathSync(artifact) === artifact, 'Expected the canonical local-unit directory.');
  const env = { ...process.env, NODE_ENV: 'test' };
  for (const name of Object.keys(env)) if (name.startsWith('STOCK_')) delete env[name];
  const result = execFileSync(process.execPath, [
    join(wallet, 'node_modules/vitest/vitest.mjs'), 'run', '--pool=forks', '--maxWorkers=1',
    '--reporter=json', 'tests/stockPqBeacon.spec.ts',
  ], {
    cwd: wallet, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'],
    env: {
      ...env, STOCK_WALLET_NATIVE_DIR: artifact, STOCK_KEYED_MIRROR_DIR: join(home, 'mirror'),
      STOCK_KEYED_NETWORK_HEX: network, STOCK_KEYED_POLICY_SHA256: policyDigest,
      ...(rotation ? { STOCK_WALLET_ROTATION: '1' } : {
        STOCK_WALLET_SETTLE_HEIGHT: height, STOCK_KEYED_SESSION_HEX: session, STOCK_KEYED_SETTLE_HASH: hash,
      }),
    },
  });
  // The SDK may print its selected checkout before the JSON reporter.
  const reports = result.split('\n').filter(line => line.startsWith('{'));
  assert.equal(reports.length, 1);
  const report = JSON.parse(reports[0]);
  assert.equal(report.numTotalTests, 1);
  assert.equal(report.numPassedTests, 1, 'The separate desktop wallet must actually verify settlement.');
}

// Use Cargo's reported artifacts from the current checkout. Building the
// daemon and test together also keeps their dependency features in sync.
function networkGate(home) {
  const env = {
    ...process.env, CARGO_INCREMENTAL: '0', RUST_MIN_STACK: '67108864',
    CARGO_PROFILE_DEV_DEBUG: '0', VERGEN_GIT_SHA: 'local-fast-build',
  };
  // Only this invocation chooses the wallet mode and the public output.
  for (const name of Object.keys(env)) if (name.startsWith('STOCK_')) delete env[name];
  const build = (dir, args) => {
    const rows = execFileSync('cargo', [
      'build', '--locked', '--offline', '-j', '2', '--message-format=json-render-diagnostics', ...args,
    ], {
      cwd: sibling, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'],
      env: { ...env, CARGO_TARGET_DIR: dir },
    }).trim().split('\n').map(row => JSON.parse(row));
    return (kind, name) => {
      const artifacts = rows.filter(row => row.reason === 'compiler-artifact' && row.target.name === name
        && row.target.kind.includes(kind) && row.executable);
      assert.equal(artifacts.length, 1, 'Expected one Cargo executable for ' + name);
      return realpathSync(artifacts[0].executable);
    };
  };
  const dir = join(target, 'stock-verify');
  const network = build(dir, ['-p', 'irohad', '--bin', 'iroha3d_pq', '-p', 'integration_tests', '--test', 'core_api']);
  const operator = build(join(target, handoff || rotation ? 'stock-handoff-operator' : 'stock-operator'),
    ['-p', 'iroha_cli', '--bin', 'iroha-stock']);
  const testBin = network('test', 'core_api');
  const local = {
    ...env, CARGO_TARGET_DIR: dir,
    IROHA_TEST_REQUIRE_NETWORK: '1', IROHA_TEST_SKIP_BUILD: '1', IROHA_TEST_SERIALIZE_NETWORKS: '1',
    TEST_NETWORK_BIN_IROHAD: network('bin', 'iroha3d_pq'),
    IROHA_STOCK_CLI: operator('bin', 'iroha-stock'),
    STOCK_KEYED_MIRROR_DIR: join(home, 'mirror'),
  };
  if (handoff) {
    // In this case the wallet owns the live exchange and starts the test
    // binary after generating its own controller and separate gameplay key.
    return runBrowserHandoff(realpathSync(join(sibling, '../iroha-demo-javascript')), {
      ...local, IROHA_STOCK_TEST_BIN: testBin,
    }, oneXor);
  }
  const stdout = execFileSync(testBin, [
    rotation ? 'commissioned_pq_rotation_and_recovery_from_signed_genesis'
      : pqBeacon ? 'commissioned_keyed_pq_beacon_from_signed_genesis' : 'commissioned_keyed_stock_from_signed_genesis',
    '--ignored', '--nocapture',
  ], {
    cwd: join(sibling, 'integration_tests'), encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'inherit'], env: local,
  });
  assert.match(stdout, /test result: ok\. 1 passed; 0 failed;/u);
  return stdout;
}

function gate(home, operator) {
  const coreTest = pqBeacon ? 'export_paid_pq_beacon_stock_gate' : 'export_paid_stock_gate';
  const readerTest = pqBeacon ? 'funded_pq_beacon_receipts_from_core' : 'funded_keyed_receipts_from_core';
  const [crate, name, build] = operator
    ? ['iroha_cli_lib', 'stock_operator::tests::funded::' + readerTest, 'stock-operator']
    : ['iroha_core', 'game_session_retention::tests::paid::' + coreTest, 'stock-core-tests'];
  const stdout = execFileSync('cargo', [
    'test', '--locked', '--offline', '-j', '3', '-p', crate, '--lib', name, '--', '--ignored', '--nocapture',
  ], {
    cwd: sibling, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'],
    env: {
      ...process.env, CARGO_INCREMENTAL: '0', CARGO_TARGET_DIR: join(target, build),
      RUST_MIN_STACK: '67108864',
      ...(operator ? { CARGO_PROFILE_DEV_DEBUG: '0', VERGEN_GIT_SHA: 'local-fast-build' } : {}),
      STOCK_KEYED_GATE_DIR: join(home, 'ledger'), STOCK_KEYED_MIRROR_DIR: join(home, 'mirror'),
    },
  });
  assert.match(stdout, /test result: ok\. 1 passed; 0 failed;/u);
  return stdout;
}

const scenario = pqBeacon ? 'PQ NPoS boundary' : 'fixed committee';
const label = handoff ? 'Chromium and desktop wallet enter a paid race across a complete PQ committee handoff'
  : rotation ? 'eight PQ operators rotate, restart and verify the successor through two fresh readers'
  : `funded Stock (${scenario}) verifies six receipts through the public mirror and native SDK`;
test(label, async t => {
  const { browser, game, stock } = await loadSdk();
  const home = mkdtempSync(join(target, 'stock-keyed-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  if (!commissioned) gate(home, false);
  const output = commissioned ? await networkGate(home) : gate(home, true);
  const receipts = output.split('\n').filter(line => line.startsWith('STOCK_KEYED_RECEIPT='))
    .map(line => line.slice('STOCK_KEYED_RECEIPT='.length).split(' '));
  assert.equal(receipts.length, handoff ? 1 : rotation ? 0 : 6);
  const networks = [...output.matchAll(/^STOCK_ROTATION_NETWORK=([a-f0-9]{64})$/gmu)];
  assert.equal(networks.length, rotation ? 1 : 0);
  const [networkHex, sessionHex] = rotation ? [networks[0][1]] : receipts[0];
  assert.match(networkHex, marked);
  if (!rotation) assert.match(sessionHex, marked);
  const networkId = browser.NetworkId.fromBytes(Buffer.from(networkHex, 'hex'));
  const sessionId = rotation ? undefined : game.gameHashLiteralV1(Buffer.from(sessionHex, 'hex'));
  const policyBytes = readFileSync(join(home, 'mirror', 'policy.norito'));
  let policyDigest;
  if (pqBeacon) {
    const pins = [...output.matchAll(/^STOCK_KEYED_POLICY_SHA256=([a-f0-9]{64})$/gmu)];
    assert.equal(pins.length, 1, 'Expected exactly one independent operator policy pin.');
    policyDigest = pins[0][1];
    assert.equal(createHash('sha256').update(policyBytes).digest('hex'), policyDigest);
  }
  const pins = { network: networkId.toString(), networkPrefix };
  const policyPath = join(home, 'mirror', 'policy.norito');
  if (pqBeacon) {
    assert.equal(await verifyStockPqPolicy(pins, policyPath, policyDigest), pins.network);
    await assert.rejects(verifyStockPqPolicy(pins, policyPath, '0'.repeat(64)), /digest mismatch/u);
    const wrong = Buffer.from(networkHex, 'hex');
    wrong[0] ^= 1;
    await assert.rejects(verifyStockPqPolicy({
      ...pins, network: browser.NetworkId.fromBytes(wrong).toString(),
    }, policyPath, policyDigest));
  } else {
    const digest = createHash('sha256').update(policyBytes).digest('hex');
    await assert.rejects(verifyStockPqPolicy(pins, policyPath, digest), /signed PQ NPoS policy/u);
  }
  const checkpoint = handoff ? {
    height: '24', digestHex: /^STOCK_KEYED_CHECKPOINT_DIGEST=([a-f0-9]{96})$/mu.exec(output)[1],
  } : undefined;
  const reader = stock.createNativeStockHistoryV1({ policyBytes, networkId, networkPrefix, previous: checkpoint });
  const directory = join(home, 'mirror', networkHex);
  const server = await startStockMirror({ networkHex, directory, port: 0 });
  try {
    const base = server.origin + '/v1/stock/' + networkHex + '/';
    const request = async (path, height, type) => {
      const response = await fetch(base + path, { redirect: 'error', signal: AbortSignal.timeout(15_000) });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('x-iroha-stock-height'), height);
      assert.equal(response.headers.get('content-type'), type);
      return Buffer.from(await response.arrayBuffer());
    };
    const observationType = 'application/vnd.iroha.stock-observation.v1+norito';
    const advance = async height => {
      while (BigInt(reader.height) < BigInt(height)) {
        const first = BigInt(reader.height) + 1n;
        const pageBytes = await request('history/' + first + '.norito?through=' + height, null, 'application/x-norito');
        if (pqBeacon && beaconHeights.includes(first)) {
          // Each single-decision page ends with the public freeze or opening.
          const { validateNoritoFrame } = await import('../../iroha/javascript/iroha_js/dist/norito.js');
          const offset = pageBytes.lastIndexOf('NRT0\0\0');
          assert.ok(offset > 0, 'Missing PQ sideframe.');
          const frame = pageBytes.subarray(offset);
          validateNoritoFrame(frame, {
            expectedTypeName: first % 2n === 0n ? 'iroha.sumeragi.PqBeaconFreezeV1' : 'iroha.sumeragi.PqBeaconOpeningV1',
            requireNonEmptyPayload: true,
          });
          if (!commissioned) {
            const name = 'beacon-' + String(first).padStart(20, '0') + '.norito';
            assert.deepEqual(frame, readFileSync(join(home, 'ledger', name)));
          }
          const altered = Buffer.from(pageBytes);
          altered[altered.length - 1] ^= 1;
          const previous = reader.height;
          assert.throws(() => reader.advance({ pageBytes: altered, through: height }));
          assert.equal(reader.height, previous, 'A failed PQ proof must leave the reader at its prior height.');
        }
        assert.equal(reader.advance({ pageBytes, through: height }), String(first));
      }
    };
    let award;
    if (handoff) {
      assert.equal(reader.firstHeight, '25');
      assert.equal(reader.lastHeight, '36');
      await advance('23');
      const pageBytes = await request('history/25.norito?through=25', null, 'application/x-norito');
      assert.throws(() => reader.advance({ pageBytes, through: '25' }));
      assert.equal(reader.height, '23', 'Cannot omit the retiring committee decision.');
      await advance('25');
      const path = sessionHex + '/transactions/' + receipts[0][3] + '/review.norito';
      const observationBytes = await request(path, '25', observationType);
      const changed = Buffer.from(observationBytes);
      changed[changed.length - 1] ^= 1;
      assert.throws(() => reader.review({ sessionId, observationBytes: changed }));
      award = reviewSuccessor({ reader, observationBytes, game, stock, networkId, networkPrefix, sessionId, oneXor });
    } else if (rotation) {
      assert.equal(reader.firstHeight, '17');
      assert.equal(reader.lastHeight, '24');
      await advance('24');
      assert.equal(reader.height, '24');
    }
    let last;
    for (const [index, [network, session, height, transactionHashHex]] of receipts.entries()) {
      assert.equal(network, networkHex);
      assert.equal(session, sessionHex);
      assert.equal(height, handoff ? '26' : String(index + (commissioned ? 12 : 2)));
      assert.match(transactionHashHex, marked);
      await advance(height);
      const observationBytes = await request(session + '/transactions/' + transactionHashHex + '.norito', height, observationType);
      const input = { sessionId, observationBytes, transactionHashHex, opening: !handoff && index === 0 };
      const wrong = handoff ? sessionHex : index === 0 ? receipts[1][3] : receipts[0][3];
      assert.throws(() => reader.fork().receipt({ ...input, transactionHashHex: wrong }));
      const verified = reader.receipt(input);
      assert.equal(verified.position.height, height);
      if (handoff) {
        for (const slot of [0, 1]) {
          assert.throws(() => stock.verifyNativeStockClaimV1({
            networkPrefix, sessionRecordBytes: verified.sessionRecordBytes, slot,
          }), { message: 'no unpaid award at this Stock slot' });
        }
      }
      assert.deepEqual(reader.review({ sessionId, observationBytes }).position, verified.position);
      last = observationBytes;
    }
    if (handoff) {
      // A third party has only public pins, a transaction hash and a fresh
      // verifier. No prior wallet position, signer or payer files.
      const hash = receipts[0][3];
      let archive = join(home, 'mirror');
      if (retain) {
        // Export only the 26 public decisions, successor policy, approved
        // public review and receipt. Never copy the publisher's directory.
        const output = fileURLToPath(new URL('../output/', import.meta.url));
        mkdirSync(output, { recursive: true });
        archive = mkdtempSync(join(realpathSync(output), 'stock-handoff-'));
        mkdirSync(join(archive, networkHex), { mode: 0o700 });
        copyFileSync(policyPath, join(archive, 'policy.norito'), constants.COPYFILE_EXCL);
        const files = Array.from({ length: 26 }, (_, i) => 'history-' + (i + 1) + '.stock');
        files.push('review-' + sessionHex + '-' + hash + '.stock', 'receipt-' + sessionHex + '-' + hash + '.stock');
        for (const name of files) copyFileSync(join(directory, name), join(archive, networkHex, name), constants.COPYFILE_EXCL);
      }
      const verified = await verifyHandoff(archive, policyDigest, networkHex, sessionHex, hash);
      assert.equal(verified.award.stake, award.stake);
      assert.equal(verified.award.pool, award.liability);
      assert.deepEqual(verified.award.winners, [0]);
      assert.deepEqual(verified.award.entrants, award.entrants.map((entrant, slot) => ({ ...entrant, slot })));
      assert.deepEqual(verified.outstandingAtExecution, []);
      if (retain) console.log('STOCK_PUBLIC_ARCHIVE=' + archive);
      console.log('Independent public settlement verified at H26. Prize', award.liability, 'XOR, no unpaid awards.');
    }
    if (!rotation) {
      assert.equal(new Set(receipts.map(row => row[3])).size, receipts.length);
      assert.deepEqual(await request(sessionHex + '.norito', receipts.at(-1)[2], observationType), last);
    }
  } finally {
    await server.close();
  }
  if (desktop && !handoff) desktopGate(home, policyDigest, rotation ? [networkHex, undefined, '24'] : receipts.at(-1));
});
