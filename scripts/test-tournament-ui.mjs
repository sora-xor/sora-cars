// Tournament review is local. Only the game server and stubbed public reads are allowed.
import assert from 'node:assert/strict';
import { stockUiFixture } from './lib/stock-ui-fixture.mjs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { gameHashLiteralV1 } from '../../iroha/javascript/iroha_js/dist/game.js';

const network = gameHashLiteralV1(Buffer.alloc(32, 1));
const { profile, mainnet, baseUrl, label, xorAssetDefinition } = stockUiFixture(network);
const app = await createServer({
  cacheDir: 'node_modules/.vite-tournament-' + profile,
  server: { host: '127.0.0.1', port: 0, hmr: false },
});
await app.listen();
const origin = 'http://127.0.0.1:' + app.httpServer.address().port;
const browser = await chromium.launch({ headless: true, args: ['--disable-webgl'], timeout: 90_000 });
try {
  for (const viewport of [{ width: 1180, height: 850 }, { width: 375, height: 780 }]) {
    const page = await browser.newPage({ viewport, serviceWorkers: 'block' });
    page.setDefaultTimeout(150_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.routeWebSocket(/.*/, socket => {
      // Vite's own development socket stays on the server's loopback port.
      if (new URL(socket.url()).host === new URL(origin).host) return socket.connectToServer();
      errors.push('Unexpected external WebSocket');
      return socket.close();
    });
    await page.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      if (req.method() === 'GET') {
        if (url.origin === origin) return route.continue();
        if (url.origin === baseUrl && url.pathname === '/v1/games/sessions') {
          return route.fulfill({ json: { version: 1, network_id: network, items: [], next_cursor: null } });
        }
      }
      errors.push(req.method() + ' ' + url.pathname);
      return route.abort();
    });
    async function fits(selector) {
      const overflow = await page.locator(selector).evaluateAll(async nodes => {
        await document.fonts.ready;
        return nodes.filter(node => node.scrollWidth > node.clientWidth + 1)
          .map(node => node.id || node.className || node.tagName);
      });
      assert.deepEqual(overflow, [], 'Horizontal overflow at ' + viewport.width + 'px');
    }
    const entry = id => page.locator('#dialog[open] #entry-' + id);
    async function checkEntry(operation) {
      assert.equal(await entry('op').inputValue(), operation);
      assert(await entry('op').isDisabled());
      assert.equal(await entry('stake').inputValue(), '1');
      assert(await entry('stake').evaluate(input => input.readOnly));
      await fits('#dialog, #native-entry');
    }
    async function openBoard() {
      await page.locator('[data-action=tournament]').click();
      await page.locator('.cup-board').waitFor();
      assert.equal(new URL(page.url()).hash, '#/tournament');
      assert.equal(await page.locator('#cup-capacity').inputValue(), '2');
      const board = await page.locator('.cup-board').innerText();
      assert(board.includes(label));
      if (mainnet) assert.match(board, /7 real XOR/iu);
      const stages = await page.locator('.cup-stage').allInnerTexts();
      assert.equal(stages.length, 3);
      for (const [i, amount] of [1, 2, 4].entries()) {
        assert.match(stages[i], new RegExp('\\b' + amount + '\\s*XOR\\b', 'u'));
      }
      await fits('html, #screen, .cup-board, .cup-stage');
    }

    await page.goto(origin);
    assert.equal(await page.locator('#stake').inputValue(), '1');
    await page.locator('#grid-size').selectOption('2');
    await page.locator('#stake').fill('0.25');
    await openBoard();
    await page.locator('#cup-host').click();
    await checkEntry('OpenGameSessionV1');
    assert.equal(await entry('grid').inputValue(), '2');
    assert(await entry('grid').isDisabled());
    await entry('deadline').fill('300');
    await entry('fee').fill('0.5');
    await entry('prepare').click();
    await entry('pair').waitFor();
    const terms = await entry('terms').locator('dd').allTextContents();
    for (const value of ['OpenGameSessionV1', '0 / 2', '1 XOR', '0 XOR + fee', '0.5 XOR']) {
      assert(terms.includes(value), 'Missing tournament review term ' + value);
    }
    assert(!await entry('qr').isVisible());
    await fits('#dialog, #native-entry');
    await page.locator('.dialog-close').click();
    await page.locator('#cup-join').click();
    await checkEntry('JoinGameSessionV1');
    assert.equal(await entry('session').inputValue(), '');
    await page.locator('.dialog-close').click();
    await page.locator('#cup-back').click();
    await page.locator('.xor-lobby').waitFor();
    assert.equal(new URL(page.url()).hash, '#/lobby');
    assert.equal(await page.locator('#stake').inputValue(), '0.25');
    assert.equal(await page.locator('#grid-size').inputValue(), '2');
    await openBoard();
    // Exercise restoration with local standings only. This fixture cannot
    // sign, fund an entry or serve as a settlement receipt.
    const key = 'sora-cars:stock-cup:v1:' + network + ':' + xorAssetDefinition;
    const first = {sessionId:gameHashLiteralV1(Buffer.alloc(32,3)),accounts:['DriverA','DriverB'],winners:[1]};
    const second = {sessionId:gameHashLiteralV1(Buffer.alloc(32,5)),accounts:['DriverB','DriverA'],winners:[0]};
    const final = {sessionId:gameHashLiteralV1(Buffer.alloc(32,7)),accounts:['DriverA','DriverB'],winners:[0]};
    async function restore(results) {
      await page.evaluate(({key,results})=>localStorage.setItem(key,JSON.stringify({track:0,capacity:2,results})),{key,results});
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator('.cup-rank').first().waitFor();
    }
    await restore([first,second]);
    assert.equal(await page.locator('.cup-rank code').first().innerText(),'DriverB');
    await page.locator('#cup-host').click();
    assert.equal(await entry('stake').inputValue(),'4');
    assert.equal(await entry('track').inputValue(),'2');
    await page.locator('.dialog-close').click();
    await page.locator('[data-settle="0"]').click();
    assert.equal(await page.locator('#stock-session').inputValue(),first.sessionId);
    await page.locator('.dialog-close').click();
    await restore([first,second,final]);
    assert.equal(await page.locator('#cup-host').count(),0);
    assert.match(await page.locator('.cup-rank').first().textContent(),/DriverB.*CHAMPION.*2 WINS/su);
    await fits('html, #screen, .cup-board, .cup-stage, .cup-record');
    await page.locator('#cup-reset').click();
    await page.locator('#cup-confirm').click();
    await page.locator('#cup-host').waitFor();
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),null);
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('Desktop and mobile tournament stakes and entry reviews passed without pairing or submitting.');
} finally {
  await browser.close();
  await app.close();
}
