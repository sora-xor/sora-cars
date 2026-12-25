import assert from 'node:assert/strict';
import { stockUiFixture } from './lib/stock-ui-fixture.mjs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { gameHashLiteralV1 } from '@iroha/iroha-js/game';
import { displayQr } from './stock-settle.mjs';

const network = gameHashLiteralV1(Buffer.alloc(32, 1));
const session = gameHashLiteralV1(Buffer.alloc(32, 3));
const { profile, mainnet } = stockUiFixture(network);
const app = await createServer({
  cacheDir: 'node_modules/.vite-stock-request-' + profile,
  server: { host: '127.0.0.1', port: 0, hmr: false },
});
await app.listen();
const origin = 'http://127.0.0.1:' + app.httpServer.address().port;
const browser = await chromium.launch({ headless: true, timeout: 90_000, args:['--disable-webgl'] });
try {
  // A real direct browser navigation must be able to display the large
  // ML-KEM QR. No URI or image is written to disk.
  let qrUrl;
  const hide = await displayQr('iroha://connect?app_pk=' + 'a'.repeat(1580) + '&token=private', url => { qrUrl = url; });
  try {
    const window = await browser.newPage();
    await window.goto(qrUrl);
    assert(await window.locator('img').evaluate(image => image.complete && image.naturalWidth > 600));
    await window.close();
  } finally { hide(); }
  for (const viewport of [{ width: 1200, height: 800 }, { width: 375, height: 780 }]) {
    const page = await browser.newPage({ viewport, permissions: ['clipboard-write', 'clipboard-read'] });
    page.setDefaultTimeout(90_000);
    const unexpected = [];
    page.on('pageerror', error => unexpected.push(error.message));
    await page.route('**/*', route => {
      const req = route.request();
      if (req.method() !== 'GET') unexpected.push(req.url());
      if (new URL(req.url()).pathname === '/v1/games/capabilities') return route.fulfill({ status: 503 });
      return new URL(req.url()).origin === origin ? route.continue() : route.abort();
    });
    await page.goto(origin + '/#/lobby');
    await page.locator('[data-action=stock-request]').click();
    const copy = page.locator('#copy-stock-command');
    if (mainnet) {
      assert.match(await page.locator('#dialog .eyebrow').innerText(), /MINAMOTO MAINNET/u);
      assert.match(await page.locator('#stock-pay-help').innerText(), /Minamotoメインネット/u);
    }
    assert(await copy.isDisabled());
    await page.locator('#stock-session').fill(session + "';echo bad");
    await page.locator('#stock-fee').fill('0.25');
    assert(await copy.isDisabled());
    await page.locator('#stock-session').fill(session);
    assert.equal(await page.locator('#stock-slot').isVisible(), false);
    await copy.click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `npm run stock:settle -- settle '${network}' '${session}' 0.25`);
    await page.locator('#stock-operation').selectOption('claim');
    await page.locator('#stock-slot').selectOption('2');
    await copy.click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `npm run stock:settle -- claim '${network}' '${session}' 0.25 2`);
    assert(await page.locator('#dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await page.locator('#stock-fee').fill('0');
    assert(await copy.isDisabled());
    await page.locator('#stock-operation').selectOption('receipt');
    assert.equal(await page.locator('#stock-pay-help').isVisible(), false);
    assert.equal(await page.locator('#stock-fee').isVisible(), false);
    assert.equal(await page.locator('#stock-slot').isVisible(), false);
    const hash = '1'.repeat(64);
    await page.locator('#stock-hash').fill(hash + ';');
    assert(await copy.isDisabled());
    await page.locator('#stock-hash').fill(hash);
    await copy.click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `npm run stock:settle -- receipt '${network}' '${session}' ${hash}`);
    await page.locator('#stock-operation').selectOption('verify');
    assert(await page.locator('#stock-public-help').isVisible());
    assert(await page.locator('#stock-check-help').isHidden());
    assert(await page.locator('#stock-fee').isHidden());
    await copy.click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `npm run stock:settle -- verify '${network}' '${session}' ${hash}`);
    await page.locator('.dialog-close').click();
    assert(await page.locator('[data-action=create-race]').isDisabled());
    assert.deepEqual(unexpected, []);
    await page.close();
  }
  console.log('Desktop and phone lobby relay checks passed with no wallet access or submissions.');
} finally {
  await browser.close();
  await app.close();
}
