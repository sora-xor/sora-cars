import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer as listen } from 'node:net';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { gameHashLiteralV1 } from '@iroha/iroha-js/game';
import { stockLocalPlugin } from './stock-local.mjs';
import { stockUiFixture } from './lib/stock-ui-fixture.mjs';

const network = gameHashLiteralV1(Buffer.alloc(32, 1));
const session = gameHashLiteralV1(Buffer.alloc(32, 3));
const hash = '1'.repeat(64);

test('private settlement handoff, QR cleanup, lost submission recovery, and outstanding claims', async t => {
  stockUiFixture(network);
  const probe = listen();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  await once(probe, 'close');
  const calls = [];
  let approve;
  let cancelled = false;
  const run = async (args, { pair, report, signal }) => {
    calls.push(args);
    const [mode, chain, id] = args;
    assert.equal(chain, network);
    assert.equal(id, session);
    if (mode === 'verify') return { status: 'execution verified', height: '11', network, sessionId: session, hash,
      award: { entrants: [{ slot: 0, amount: '2' }, { slot: 1, amount: '0' }] }, outstandingAtExecution: [] };
    if (mode === 'settle' && args[3] === '0.0125') {
      report({ status: 'signed', hash });
      return { status: 'execution verified', height: '11', network, sessionId: session,
        hash: '3'.repeat(64), outstandingAtExecution: [] };
    }
    if (mode !== 'receipt') {
      report({ operation: mode, height: '10', stake: '1', liability: '2', winner_slots: [0], remaining: '2' });
      const hide = await pair('iroha://connect?token=private');
      await new Promise(resolve => {
        approve = resolve;
        signal.addEventListener('abort', () => { cancelled = true; resolve(); }, { once: true });
      });
      signal.throwIfAborted();
      hide();
      report({ status: 'signed', hash });
      throw new Error('private token must never appear');
    }
    return { status: 'execution verified', height: '11', network, sessionId: session, hash,
      outstandingAtExecution: [{ slot: 0, remaining: '2', owner: 'private' }] };
  };
  const app = await createServer({ cacheDir: 'node_modules/.vite-stock-local',
    plugins: [stockLocalPlugin({ port, network, run })],
    server: { host: '127.0.0.1', port, strictPort: true, hmr: false, cors: false } });
  await app.listen();
  t.after(() => app.close());
  const origin = 'http://127.0.0.1:' + port;
  const url = origin + '/__stock/request';
  const headers = { Origin: origin, 'Sec-Fetch-Site': 'same-origin', 'X-Sora-Stock': '1', 'Content-Type': 'application/json' };
  const args = ['settle', network, session, '0.01'];
  const post = (extra = {}, body = args) => fetch(url, {
    headers: { ...headers, ...extra }, body: JSON.stringify(body), method: 'POST' });
  assert.equal((await fetch(url)).status, 403);
  assert.equal((await post({ Origin: 'https://wrong.invalid' })).status, 403);
  assert.equal((await post({ 'X-Sora-Stock': '0' })).status, 403);
  assert.equal((await post({}, [...args, 'extra'])).status, 400);
  assert.equal((await post({}, ['settle', session, network, '1'])).status, 400);
  assert.equal((await post({}, ['settle', network, session, '1'.repeat(2048)])).status, 413);
  const malformed = Buffer.from(JSON.stringify(args));
  malformed[malformed.indexOf('settle')] |= 0x80;
  assert.equal((await fetch(url, { method: 'POST', headers, body: malformed })).status, 400);
  assert.deepEqual(calls, []);
  const browser = await chromium.launch({ args: ['--disable-webgl'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 375, height: 790 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const target = new URL(route.request().url());
    if (target.origin !== origin) { errors.push(target.origin); return route.abort(); }
    if (target.pathname === '/fixture') return route.fulfill({ contentType: 'text/html',
      body: '<!doctype html><dialog id="dialog"></dialog>' });
    return route.continue();
  });
  await page.goto(origin + '/fixture');
  await page.evaluate(async ({ network, session }) => {
    const { stockRequestDialog } = await import('/src/ui/stock-request.ts');
    const dialog = document.querySelector('dialog');
    stockRequestDialog(html => { dialog.innerHTML = html; dialog.showModal(); }, network, session);
  }, { network, session });
  const button = page.locator('#run-stock-request');
  const qr = page.locator('#stock-local img');
  assert(await button.isDisabled());
  await page.locator('#stock-fee').fill('0.01');
  await button.click();
  await qr.waitFor();
  assert(await button.isDisabled());
  assert.equal((await post()).status, 409);
  assert.equal(await qr.evaluate(img => img.src.startsWith('data:image/png;base64,')), true);
  assert.deepEqual(calls, [args]);
  approve();
  await page.waitForFunction(() => !document.querySelector('#run-stock-request').disabled);
  assert(await qr.isHidden());
  assert.equal(await qr.getAttribute('src'), null);
  assert.equal(await page.locator('#stock-operation').inputValue(), 'receipt');
  assert.equal(await page.locator('#stock-hash').inputValue(), hash);
  assert.match(await page.locator('#stock-local output').textContent(), /unconfirmed/u);
  assert.doesNotMatch(await page.locator('dialog').textContent(), /private token/u);
  await button.click();
  await page.waitForFunction(() => document.querySelector('#stock-local output').textContent.includes('verified'));
  assert.match(await page.locator('#stock-local output').textContent(), /Still in custody · slot 0 · 2 XOR/u);
  assert.deepEqual(calls, [args, ['receipt', network, session, hash]]);
  await page.locator('#stock-operation').selectOption('verify');
  await button.click();
  await page.waitForFunction(() => document.querySelector('#stock-local output').textContent.includes('No outstanding'));
  assert.match(await page.locator('#stock-local p').textContent(), /slot 0 · 2 XOR/u);
  assert.equal(await qr.getAttribute('src'), null);
  assert.deepEqual(calls[2], ['verify', network, session, hash]);
  await page.locator('#stock-operation').selectOption('claim');
  await button.click();
  await qr.waitFor();
  await page.evaluate(() => document.querySelector('dialog').close());
  await page.waitForFunction(() => !document.querySelector('#stock-local img').hasAttribute('src'));
  for (let i = 0; !cancelled && i < 100; i++) await new Promise(resolve => setTimeout(resolve, 20));
  assert(cancelled);
  assert.deepEqual(calls[3], ['claim', network, session, '0.01', '0']);
  assert.deepEqual(errors, []);
  const badReceipt = await post({}, ['settle', network, session, '0.0125']);
  const events = (await badReceipt.text()).trim().split('\n').map(line => JSON.parse(line).stage);
  assert.deepEqual(events, ['checking', 'signed', 'stopped']);
});
