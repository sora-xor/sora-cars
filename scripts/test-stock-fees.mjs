// Run the real isolated Stock fee test or cross-check its saved diagnostics.
// The Rust gate authenticates the ledger. The JSON below only reports its
// amounts and checks the arithmetic again independently of Rust.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertStockFee, ONE_XOR_FEE_CAP } from './lib/stock-fees.mjs';

const test = 'native_game_sessions::stock_gate::ml_dsa_stock_one_xor_four_validators';

function run() {
  const cwd = realpathSync(join(import.meta.dirname, '../../iroha'));
  const target = join(cwd, 'target/stock-verify');
  const env = { ...process.env, VERGEN_GIT_SHA: 'local-fast-build', CARGO_TARGET_DIR: target,
    CARGO_INCREMENTAL: '0', CARGO_PROFILE_DEV_DEBUG: '0', CARGO_BUILD_JOBS: '3' };
  const offline = ['--locked', '--offline', '-p', 'integration_tests'];
  execFileSync('python3', ['-B', 'scripts/check_stock_replay_profile.py'], { cwd, env, stdio: ['ignore', 2, 2] });
  execFileSync('cargo', ['build', ...offline, '--example', 'stock_pq_validator'], { cwd, env, stdio: 'inherit' });
  const home = mkdtempSync(join(realpathSync(tmpdir()), 'sora-cars-stock-'));
  try {
    const result = spawnSync('cargo', ['test', ...offline, '--test', 'core_api', test,
      '--', '--ignored', '--exact', '--nocapture', '--test-threads=1'], {
      cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
      env: { ...env, TMPDIR: home, TEST_NETWORK_TMP_DIR: home, IROHA_TEST_REQUIRE_NETWORK: '1',
        TEST_NETWORK_BIN_IROHAD: join(target, 'debug/examples/stock_pq_validator'),
        IROHA_TEST_SERIALIZE_NETWORKS: '1', IROHA_TEST_SKIP_BUILD: '1',
        RAYON_NUM_THREADS: '2', TOKIO_WORKER_THREADS: '2' },
    });
    if (result.error) throw result.error;
    const log = result.stdout + '\n' + result.stderr;
    process.stderr.write(log);
    assert.equal(result.status, 0, 'Native Stock test did not complete');
    return log;
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

// The disposable network issues XOR to nine decimal places.
const unit = 1_000_000_000n;
function amount(text) {
  assert.match(text, /^(0|[1-9]\d{0,6})(?:\.\d{0,8}[1-9])?$/u);
  const [whole, fraction = ''] = text.split('.');
  return BigInt(whole) * unit + BigInt(fraction.padEnd(9, '0'));
}
function format(n) {
  const value = n < 0n ? -n : n;
  const fraction = String(value % unit).padStart(9, '0').replace(/0+$/u, '');
  return (n < 0n ? '-' : '') + String(value / unit) + (fraction ? '.' + fraction : '');
}

function report(log) {
  assert.ok(log.includes('test ' + test + ' ...'));
  assert.match(log, /^test result: ok\. 1 passed; 0 failed; 0 ignored;/mu);
  const [settled, extra] = log.matchAll(/^Stock settlement with four local ML-DSA-65 publishers: height=8 transaction=([a-f0-9]{64}) receipt=([a-f0-9]{64}) stake=1 winner=0 paid=2 liability=0$/gmu);
  assert.ok(settled && !extra, 'Expected one fully paid settlement');
  const labels = ['Open', 'Host join', 'Guest join', 'Start', 'Checkpoint', 'Unrelated log', 'Settle'];
  const fees = [...log.matchAll(/^Stock fee height=(\d+) slot=(\d+) charged=([\d.]+)$/gmu)];
  assert.deepEqual(fees.map(([, h, slot]) => h + '/' + slot), ['2/0', '3/0', '4/1', '5/0', '6/0', '7/4', '8/2']);
  const costs = new Map();
  const transactions = fees.map(([, height, slot, fee], index) => {
    assertStockFee('1', fee);
    costs.set(slot, (costs.get(slot) ?? 0n) + amount(fee));
    return { height: Number(height), operation: labels[index], fee };
  });
  const rows = [...log.matchAll(/^Stock balance network=(hash:[0-9A-F]{64}#[0-9A-F]{4}) session=([a-f0-9]{64}) height=(\d+) slot=(\d+) balance=([\d.]+) paid=(true|false) liability=(\d+)$/gmu)];
  assert.equal(rows.length, 8);
  const [, network, session] = rows[0];
  const initial = amount('1000000');
  const parties = ['0', '1', '2', '4'].map((slot, index) => {
    const fees = costs.get(slot);
    const balances = rows.filter(r => r[4] === slot);
    assert.equal(balances.length, 2);
    for (const [i, row] of balances.entries()) {
      assert.deepEqual(row.slice(1, 4), [network, session, String(7 + i)]);
      assert.deepEqual(row.slice(6), i ? ['true', '0'] : ['false', '2']);
    }
    const before = amount(balances[0][5]), after = amount(balances[1][5]);
    assert.equal(before, initial - (index < 2 ? unit : 0n) - (index === 2 ? 0n : fees));
    assert.equal(after, before + (index === 0 ? 2n * unit : 0n) - (index === 2 ? fees : 0n));
    if (index === 0) assert.ok(after - initial >= amount('0.95'));
    return { role: ['Host (winner)', 'Guest', 'Relayer', 'Unrelated bystander'][index],
      initial: format(initial), beforeSettlement: format(before), afterSettlement: format(after),
      fees: format(fees), netChange: format(after - initial) };
  });
  return { scope: 'Isolated test XOR. Arithmetic cross-check of a local Rust test log.',
    network, session, settlementTx: settled[1], receipt: settled[2], height: 8,
    stake: '1', grossAward: '2', liability: '0', feeCapPerTransaction: ONE_XOR_FEE_CAP,
    transactions, parties };
}

const args = process.argv.slice(2);
assert.ok(args.length === 0 || (args.length === 2 && args[0] === '--log'), 'Usage: test-stock-fees.mjs [--log LOG]');
console.log(JSON.stringify(report(args.length ? readFileSync(args[1], 'utf8') : run()), null, 2));
