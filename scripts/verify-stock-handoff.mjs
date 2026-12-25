// Read-only verification of a retained, isolated Stock handoff. The caller
// supplies the independent policy pin, network, session and transaction.
// The archive contains only public history and observations. Its files
// never select a remote endpoint, a signing session or a policy digest.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TAIRA_NETWORK_PREFIX as networkPrefix, TAIRA_XOR_ASSET_DEFINITION as xorAssetDefinition } from '../src/chain/taira.ts';
import { startStockMirror } from './stock-mirror.mjs';
import { loadSdk, runStock, loadVerifiedStockPqPolicy } from './stock-settle.mjs';

export async function verifyHandoff(directory, policySha256, networkHex, sessionHex, transactionHashHex) {
  assert.match(policySha256, /^[0-9a-f]{64}$/u);
  for (const id of [networkHex, sessionHex, transactionHashHex]) assert.match(id, /^[0-9a-f]{63}[13579bdf]$/u);
  const { browser, game, stock } = await loadSdk();
  const network = browser.NetworkId.fromBytes(Buffer.from(networkHex, 'hex')).toString();
  const sessionId = game.gameHashLiteralV1(Buffer.from(sessionHex, 'hex'));
  const policy = join(directory, 'policy.norito');
  const { policyBytes } = await loadVerifiedStockPqPolicy({ network, networkPrefix }, policy, policySha256);
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'verify-stock-'));
  const folder = join(root, networkHex);
  const mirrorOrigin = 'https://mirror.invalid';
  let server;
  try {
    mkdirSync(folder, { mode: 0o700 });
    writeFileSync(join(folder, 'public.json'), JSON.stringify({
      networkId: network, networkPrefix, xorAssetDefinition, mirrorOrigin, toriiUrl: 'https://node.invalid',
      policySha3_384: createHash('sha3-384').update(policyBytes).digest('hex'),
    }));
    writeFileSync(join(folder, 'policy.norito'), policyBytes);
    server = await startStockMirror({ directory: join(directory, networkHex), networkHex, port: 0 });
    const receipt = await runStock(['verify', network, sessionId, transactionHashHex], {
      sdk: { browser, game, stock }, root, pair: () => assert.fail('public verification attempted to pair'),
      async fetchPublic(url, init) {
        assert.equal(init.method ?? 'GET', 'GET');
        assert(url.startsWith(mirrorOrigin + '/v1/stock/' + networkHex + '/'));
        const reply = await fetch(server.origin + url.slice(mirrorOrigin.length), {
          ...init, redirect: 'error', credentials: 'omit', cache: 'no-store',
        });
        // A complete local archive must be self-contained. No polling.
        if (reply.status !== 200) {
          await reply.body?.cancel();
          throw new Error('Missing public handoff evidence.');
        }
        return new Response(reply.body, { status: reply.status, headers: reply.headers });
      },
    });
    assert(!existsSync(join(folder, 'receipts')));
    assert.equal(receipt.height, '26');
    assert.equal(receipt.hash, transactionHashHex);
    // Both browser fixtures have two entrants and exactly one paid winner.
    // Execution alone can also describe a deferred award or an unreadable
    // claim. Neither qualifies as a paid browser handoff.
    const { stake, pool, winners, entrants } = receipt.award;
    assert.ok(stake === '1' || stake === '3');
    assert.equal(pool, stake === '1' ? '2' : '6');
    assert.deepEqual(winners, [0]);
    assert.deepEqual(entrants.map(({ slot, amount }) => [slot, amount]), [[0, pool], [1, '0']]);
    assert.deepEqual(receipt.outstandingAtExecution, [], 'Unconfirmed or unpaid Stock award.');
    return receipt;
  } finally {
    try { await server?.close(); } finally { rmSync(root, { recursive: true, force: true }); }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 7) throw new Error(
    'npm run stock:verify-handoff -- DIRECTORY POLICY_SHA256 NETWORK_HEX SESSION_HEX TRANSACTION_HEX');
  const [directory, ...pins] = process.argv.slice(2);
  const receipt = await verifyHandoff(realpathSync(directory), ...pins);
  console.log(JSON.stringify(receipt, null, 2));
}
