// Load the isolated payout in a new Chromium profile after the validators
// have stopped. Exercise the real local request stream and native verifier.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { realpathSync } from 'node:fs';
import { createServer as listen } from 'node:net';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { stockUiFixture } from './lib/stock-ui-fixture.mjs';
import { stockLocalPlugin } from './stock-local.mjs';
import { loadSdk } from './stock-settle.mjs';
import { verifyHandoff } from './verify-stock-handoff.mjs';

assert.equal(process.argv.length, 7, 'Expected DIRECTORY POLICY_SHA256 NETWORK_HEX SESSION_HEX TRANSACTION_HEX');
const [path, digest, networkHex, sessionHex, hash] = process.argv.slice(2);
const archive = realpathSync(path);
const { browser: sdk, game } = await loadSdk();
const network = sdk.NetworkId.fromBytes(Buffer.from(networkHex, 'hex')).toString();
const session = game.gameHashLiteralV1(Buffer.from(sessionHex, 'hex'));
assert.equal(stockUiFixture(network).mainnet, false);
const other = (hash[0] === '0' ? '1' : '0') + hash.slice(1);
const requested = [];
let receipt;
const probe = listen().listen(0, '127.0.0.1');
await once(probe, 'listening');
const { port } = probe.address();
probe.close();
await once(probe, 'close');
const origin = 'http://127.0.0.1:' + port;
const app = await createServer({
  cacheDir: 'node_modules/.vite-stock-handoff',
  plugins: [stockLocalPlugin({ port, network, async run(args) {
    requested.push(args);
    assert.deepEqual(args, ['verify', network, session, requested.length === 1 ? other : hash]);
    receipt = await verifyHandoff(archive, digest, networkHex, sessionHex, args[3]);
    return receipt;
  } })],
  server: { host: '127.0.0.1', port, strictPort: true, hmr: false, cors: false },
});
let browser;
try {
  await app.listen();
  browser = await chromium.launch({ args: ['--disable-webgl'] });
  const page = await browser.newPage({ viewport: { width: 375, height: 790 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { errors.push(url.origin); return route.abort(); }
    if (url.pathname === '/fixture') return route.fulfill({ contentType: 'text/html',
      body: '<!doctype html><dialog></dialog>' });
    return route.continue();
  });
  await page.goto(origin + '/fixture');
  await page.evaluate(async ({ network, session }) => {
    const { stockRequestDialog } = await import('/src/ui/stock-request.ts');
    const dialog = document.querySelector('dialog');
    stockRequestDialog(html => { dialog.innerHTML = html; dialog.showModal(); }, network, session);
  }, { network, session });
  await page.locator('#stock-operation').selectOption('verify');
  for (const tx of [other, hash]) {
    await page.locator('#stock-hash').fill(tx);
    await page.locator('#run-stock-request').click();
    await page.waitForFunction(() => !document.querySelector('#run-stock-request').disabled, null, { timeout: 120_000 });
    const panel = page.locator('#stock-local');
    const status = await panel.locator('output').textContent();
    assert.equal(await panel.locator('img').getAttribute('src'), null);
    if (tx === other) {
      assert.match(status, /Execution unconfirmed/u);
      assert.equal(receipt, undefined);
      assert.equal(await panel.locator('p').textContent(), '');
    } else {
      assert.equal(receipt.hash, hash);
      assert.equal(status, 'Execution verified at block 26. No outstanding awards at that block.');
      assert.equal(await panel.locator('p').textContent(),
        'Awards · slot 0 · ' + receipt.award.pool + ' XOR, slot 1 · 0 XOR');
      console.log(status, await panel.locator('p').textContent());
    }
  }
  assert.deepEqual(requested, [other, hash].map(tx => ['verify', network, session, tx]));
  assert.deepEqual(errors, []);
  console.log('Chromium rejected the substituted hash and verified the retained payment over loopback without a QR.');
} finally {
  try { await browser?.close(); } finally { await app.close(); }
}
