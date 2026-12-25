// Four disposable deployments, one at a time. Concurrent cold replays can
// starve the validators during the deliberately short wallet consent window.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { accessSync, constants, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const cars = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const wallet = realpathSync(join(cars, '../iroha-demo-javascript'));
const target = realpathSync(join(cars, '../iroha/target'));
const build = join(target, 'stock-verify');
const daemon = join(build, 'debug/iroha3d_pq');
const operator = join(target, 'stock-operator/debug/iroha-stock');
const vitest = join(wallet, 'node_modules/vitest/vitest.mjs');
const artifact = process.env.IROHA_JS_NATIVE_DIR;
assert.ok(artifact && realpathSync(artifact) === artifact,
  'Set IROHA_JS_NATIVE_DIR to the original absolute local-unit artifact path.');
accessSync(join(artifact, 'iroha_js_host.local-unit.json'), constants.R_OK);
accessSync(vitest, constants.R_OK);
for (const exe of [daemon, operator]) {
  assert.equal(realpathSync(exe), exe);
  accessSync(exe, constants.X_OK);
}

// Neither a stale test mode nor a caller's publication directory may select
// the rehearsal. Both SDK loaders independently verify the original artifact.
const env = { ...process.env, NODE_ENV: 'test' };
for (const name of Object.keys(env)) {
  if (name.startsWith('STOCK_')) delete env[name];
}
const desktop = {
  ...env,
  CARGO_TARGET_DIR: build, CARGO_NET_OFFLINE: 'true', CARGO_BUILD_JOBS: '2',
  CARGO_PROFILE_DEV_DEBUG: '0', CARGO_INCREMENTAL: '0', VERGEN_GIT_SHA: 'local-fast-build',
  TEST_NETWORK_BIN_IROHAD: daemon, IROHA_STOCK_CLI: operator,
  IROHA_TEST_REQUIRE_NETWORK: '1', IROHA_TEST_SKIP_BUILD: '1', IROHA_TEST_SERIALIZE_NETWORKS: '1',
  STOCK_WALLET_FOUR_PEERS: '1', STOCK_WALLET_KEYED: '1', STOCK_WALLET_NATIVE_DIR: artifact,
};
for (const [label, flags, height] of [
  ['Deferred settlement and claim', { STOCK_WALLET_DEFERRED: '1' }, 20],
  ['Direct settlement', {}, 18],
  ['Chromium paid entry', { STOCK_WALLET_ENTRY: '1', STOCK_WALLET_CARS: '1' }, 16],
]) {
  console.log(label);
  const child = spawn(process.execPath, [
    vitest, 'run', '--pool=forks', '--maxWorkers=1', 'tests/stockNativeReader.spec.ts',
  ], {
    cwd: wallet, env: { ...desktop, ...flags }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  let recovered = false;
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  lines.on('line', line => {
    console.log(line);
    if (line === `Fresh wallet verified commissioned Stock receipt at height ${height}`) recovered = true;
  });
  const [code, signal] = await once(child, 'close');
  assert.equal(code, 0, `${label} failed (${signal ?? code})`);
  // A green suite with only skipped tests cannot qualify the wallet.
  assert.ok(recovered, `${label} did not recover its receipt in a fresh wallet`);
}

console.log('Six receipts through the public mirror');
execFileSync(process.execPath, ['--test', 'scripts/test-stock-keyed-native.mjs'], {
  cwd: cars, env: { ...env, STOCK_KEYED_NETWORK: '1' }, stdio: 'inherit',
});
