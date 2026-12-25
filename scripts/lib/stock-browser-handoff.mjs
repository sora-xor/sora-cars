// One local race across two independently commissioned witness intervals.
// The game receives public pins and frames only. Chromium submits the four
// entry operations through Connect with a disposable desktop controller.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { TAIRA_XOR_ASSET_DEFINITION } from '../../src/chain/taira.ts';

// A successful Vitest exit can include skipped suites. Require both fresh
// processes and one unambiguous public transcript from this invocation.
export function browserTranscript(lines) {
  const markers = [
    'Fresh wallet verified commissioned Stock receipt at height 24',
    'Fresh wallet verified successor Stock settlement at height 26',
  ];
  for (const marker of markers) {
    assert.equal(lines.filter(line => line === marker).length, 1, 'Missing or repeated result: ' + marker);
  }
  const pins = lines.filter(line => line.startsWith('STOCK_KEYED_'));
  assert.equal(pins.length, 3, 'Expected one checkpoint digest, policy digest and settlement receipt.');
  const one = name => {
    const values = pins.filter(line => line.startsWith(name + '='));
    assert.equal(values.length, 1, 'Expected one ' + name);
    return values[0].slice(name.length + 1);
  };
  assert.match(one('STOCK_KEYED_CHECKPOINT_DIGEST'), /^[a-f0-9]{96}$/u);
  assert.match(one('STOCK_KEYED_POLICY_SHA256'), /^[a-f0-9]{64}$/u);
  assert.match(one('STOCK_KEYED_RECEIPT'), /^(?:[a-f0-9]{63}[13579bdf] ){2}26 [a-f0-9]{63}[13579bdf]$/u);
  return pins.join('\n');
}

export async function runBrowserHandoff(wallet, env, oneXor = false) {
  const artifact = env.IROHA_JS_NATIVE_DIR;
  assert.ok(artifact && realpathSync(artifact) === artifact, 'Expected the canonical local-unit directory.');
  const gate = 'native_game_sessions::stock_gate::operator::rotation::' + (oneXor
    ? 'browser_one_xor_across_pq_handoff_from_signed_genesis'
    : 'browser_race_across_pq_handoff_from_signed_genesis');
  const tests = execFileSync(env.IROHA_STOCK_TEST_BIN, [gate, '--exact', '--ignored', '--list'], {
    env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'],
  });
  assert.ok(tests.split(/\r?\n/u).includes(gate + ': test'), 'Missing live browser handoff test.');
  const child = spawn(process.execPath, [
    join(wallet, 'node_modules/vitest/vitest.mjs'), 'run', '--pool=forks', '--maxWorkers=1',
    'tests/stockNativeReader.spec.ts',
  ], {
    cwd: wallet, stdio: ['ignore', 'pipe', 'inherit'],
    env: {
      ...env, NODE_ENV: 'test', STOCK_WALLET_NATIVE_DIR: artifact,
      STOCK_WALLET_FOUR_PEERS: '1', STOCK_WALLET_KEYED: '1', STOCK_WALLET_ENTRY: '1',
      STOCK_WALLET_CARS: '1', STOCK_WALLET_PQ_HANDOFF: '1', STOCK_WALLET_ONE_XOR: oneXor ? '1' : '0',
    },
  });
  const lines = [];
  const output = createInterface({ input: child.stdout, crlfDelay: Infinity });
  output.on('line', line => {
    if (line.startsWith('Fresh wallet verified ') || line.startsWith('STOCK_KEYED_')) lines.push(line);
    console.log(line);
  });
  const [code, signal] = await once(child, 'close');
  assert.equal(code, 0, 'PQ browser handoff failed (' + (signal ?? code) + ')');
  return browserTranscript(lines);
}

// H24 belongs to the retiring committee. The H25 row is an unchanged
// terminal session, re-witnessed by the incoming committee. It is retained
// in the mirror archive even after the public current URL advances to H26.
export function reviewSuccessor({ reader, observationBytes, game, stock, networkId, networkPrefix, sessionId, oneXor = false }) {
  assert.equal(reader.height, '25');
  const source = reader.review({ sessionId, observationBytes });
  assert.equal(source.position.height, '25');
  const { sessionRecordBytes } = source;
  const { proof, outcome } = stock.deriveStockSettlementV1(sessionRecordBytes, networkPrefix);
  const award = stock.verifyNativeStockSettlementV1({
    networkPrefix, sessionRecordBytes,
    proofEnvelopeBytes: game.encodeGameValueV1('ExecutionProofEnvelopeV1', proof),
    outcomeBytes: game.encodeGameValueV1('GameOutcomeV1', outcome),
  });
  assert.equal(award.verified, true);
  assert.equal(award.network_id, networkId.toString());
  assert.equal(award.session_id, sessionId);
  assert.equal(award.asset_definition, TAIRA_XOR_ASSET_DEFINITION);
  const prize = oneXor ? '2' : '6';
  assert.equal(award.stake, oneXor ? '1' : '3');
  assert.equal(award.liability, prize);
  assert.deepEqual(award.winner_slots, [0]);
  assert.deepEqual(award.entrants.map(({ amount }) => amount), [prize, '0']);
  return award;
}
