import { stockUiFixture } from './lib/stock-ui-fixture.mjs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { build, createServer } from 'vite';
import { gameHashLiteralV1, gameMessageHashV1 } from '../../iroha/javascript/iroha_js/dist/game.js';
import { STOCK_APPLICATION_ID_V1, STOCK_REPLAY_PROFILE_ID_V1 } from '../../iroha/javascript/iroha_js/dist/noritoGameRegistry.js';

const hash = n => gameHashLiteralV1(Buffer.alloc(32, n));
const network = hash(1), sessionId = hash(3);
const { profile, mainnet, label, networkPrefix, baseUrl, socketOrigin, xorAssetDefinition } = stockUiFixture(network);
const manifest = {
  version: 1, application_id: gameHashLiteralV1(Buffer.from(STOCK_APPLICATION_ID_V1, 'hex')),
  profile_id: gameHashLiteralV1(Buffer.from(STOCK_REPLAY_PROFILE_ID_V1, 'hex')),
  application_parameters: [1,0,0,0], min_participants: 2, max_participants: 2, batch_ticks: 6,
  max_ticks: 8100, max_input_bytes: 12, max_participant_data_bytes: 1,
  access: { kind: 'public', public_key: null }, payout_policy: { kind: 'equal_winners_or_refund', value: null },
};
const row = { version: 1, session_id: sessionId, network_id: network, manifest, profile_id: manifest.profile_id,
  manifest_hash: gameHashLiteralV1(gameMessageHashV1(network, 'session-manifest', manifest)),
  asset_definition: xorAssetDefinition, stake: '3', revision: 1, deadline_height: 320,
  next_tick:0, epoch:0, checkpoint:null, pending_certificate:null, input_commitments:[], input_reveals:[],
  result:null, verification_id:null, terminal_at_height:null, forced_batches:[], transcript_anchors:[],
  participants: [], phase: { kind:'lobby', value:null }, resources:[], item_stakes:[], payout_claims:[] };
// Serve the production application from memory for the mainnet rehearsal.
// No release files are written. The test imports two additional source
// modules from local Vite solely for the pin and gameplay-key assertions.
const assets = new Map();
if (mainnet) {
  const result = await build({ logLevel:'warn', build:{write:false,copyPublicDir:false,sourcemap:false} });
  for (const file of result.output) {
    const contentType = file.type === 'chunk' ? 'text/javascript' : file.fileName.endsWith('.css')
      ? 'text/css' : file.fileName === 'index.html' ? 'text/html' : undefined;
    if (contentType) assets.set('/' + file.fileName, {
      contentType, body: file.type === 'chunk' ? file.code : file.source,
    });
  }
  assert(assets.has('/index.html'));
}
const app = await createServer({ cacheDir: 'node_modules/.vite-stock-entry-' + profile,
  server:{host:'127.0.0.1',port:0,hmr:false} });
await app.listen();
const origin = 'http://127.0.0.1:' + app.httpServer.address().port;
const browser = await chromium.launch({ headless:true, timeout:90_000, args:['--disable-webgl'] });
try {
  for (const viewport of [{ width: 1180, height: 850 }, { width: 375, height: 780 }]) {
    const page = await browser.newPage({ viewport, serviceWorkers:'block' });
    await page.context().grantPermissions(['clipboard-read','clipboard-write'], { origin });
    page.setDefaultTimeout(90_000);
    const errors = [];
    const cursors = [], firstCursor = hash(5), secondCursor = hash(7), lastId = hash(9);
    let registration, revoked = false, listing = 'open';
    page.on('pageerror', error => { errors.push(error.message); console.error(error.message.slice(0,256)); });
    // Intercept even before navigation. Only Vite may open a real socket.
    await page.context().routeWebSocket(/.*/, socket => {
      if (new URL(socket.url()).origin === origin.replace('http:', 'ws:')) return socket.connectToServer();
      errors.push('Unexpected external WebSocket');
      return socket.close();
    });
    await page.context().route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin === baseUrl && url.pathname === '/v1/connect/session' && req.method() === 'POST') {
        const { node,...identity } = req.postDataJSON();
        assert.equal(node,url.origin);
        assert.equal(identity.network_id,network);
        assert.equal(Buffer.from(identity.app_pk, 'base64url').length,1184);
        registration = identity.sid;
        const token = n => Buffer.alloc(32,n).toString('base64url');
        const uri = (role,n) => 'iroha://connect?' + new URLSearchParams({...identity,node,v:'1',role,token:token(n),relay:token(4)});
        return route.fulfill({json:{ ...identity, wallet_uri:uri('wallet',1),app_uri:uri('app',2),
          token_app:token(2),token_wallet:token(1),token_management:token(3),token_relay:token(4) }});
      }
      if (registration && url.origin === baseUrl && req.method() === 'DELETE'
        && url.pathname === '/v1/connect/session/' + registration) {
        revoked = true;
        return route.fulfill({status:204});
      }
      if (req.method() !== 'GET') {
        errors.push('unexpected method ' + req.method());
        return route.abort();
      }
      if (url.origin === origin) {
        const asset = assets.get(url.pathname === '/' ? '/index.html' : url.pathname);
        return asset ? route.fulfill(asset) : route.continue();
      }
      if (url.origin === baseUrl) {
        if (url.pathname === '/v1/games/capabilities') return route.fulfill({ json: { version:1, network_id:network, current_height:'32',
          enabled:true,native_game_sessions:true,fee_asset_id:row.asset_definition,profiles:[{profile_id:manifest.profile_id,qualified:false}],
          connect_transport:{enabled:true,policy:{frame_max_bytes:192*1024,session_buffer_max_bytes:256*1024}} } });
        if (url.pathname === '/v1/games/sessions') {
          const cursor = url.searchParams.get('cursor');
          cursors.push(cursor);
          if (listing === 'unavailable') return route.fulfill({ status:503 });
          if (listing === 'paged') {
            const pageData = cursor === null
              ? {items:[{ ...row, participants:[{}, {}] }],next_cursor:firstCursor}
              : cursor === firstCursor.slice(5, 69).toLowerCase() ? {items:[],next_cursor:secondCursor}
                : {items:[{ ...row,session_id:lastId,stake:'4' }],next_cursor:null};
            return route.fulfill({json:{version:1,network_id:network,...pageData}});
          }
          const items = listing === 'open' ? [row] : [{ ...row, participants:[{}, {}] }];
          return route.fulfill({ json: { version:1, network_id:network, items } });
        }
        if (url.pathname === '/v1/games/sessions/' + sessionId.slice(5, 69).toLowerCase()) return route.fulfill({ json:row });
      }
      if (url.pathname.startsWith('/v1/')) errors.push('Unexpected API request to ' + url.origin + url.pathname);
      return route.abort();
    });
    const el = id => page.locator('#dialog[open] #entry-' + id);
    const checkDialogNetwork = async () => {
      const dialog = page.locator('#dialog[open]');
      assert((await dialog.locator('.eyebrow').innerText()).includes(label), 'Expected ' + label);
      if (mainnet) assert.doesNotMatch(await dialog.innerText(), /taira|testnet|テストネット/iu);
    };
    await page.goto(origin);
    await page.locator('.wallet-button').waitFor();
    if (mainnet) {
      assert.equal(await page.locator('script[src^="/src/"]').count(), 0);
      assert.match(await page.locator('.footer .network').innerText(), /MINAMOTO MAINNET/u);
      assert.doesNotMatch(await page.locator('.hero-copy').innerText(), /taira|testnet|テストネット/iu);
    }
    const release = await page.evaluate(async () => {
      const { stockRelease } = await import('/src/chain/stock-release.ts');
      const { baseUrl, network, networkPrefix, xorAssetDefinition } = stockRelease.pins;
      return { profile:stockRelease.profile, label:stockRelease.label, accountProtocol:stockRelease.accountProtocol,
        baseUrl, network, networkPrefix, xorAssetDefinition };
    });
    assert.deepEqual(release, { profile, label, accountProtocol:'ml-kem-768', baseUrl, network, networkPrefix, xorAssetDefinition });
    // Hold the socket open without a wallet to exercise native QR cancellation.
    await page.evaluate(expectedOrigin=>{
      window.stockSockets = [];
      window.WebSocket = class extends EventTarget {
        readyState = 0;
        constructor(url) {
          super();
          const origin = new URL(url).origin;
          window.stockSockets.push(origin);
          if (origin !== expectedOrigin) throw new Error('Unexpected socket target');
          window.closeFixture = () => this.close();
        }
        close() {
          this.readyState = 3;
          this.dispatchEvent(new CloseEvent('close',{code:1000}));
        }
      };
    }, socketOrigin);
    await page.locator('.wallet-button').click();
    const walletQr = page.locator('#dialog[open] .wallet-qr');
    await walletQr.waitFor();
    await checkDialogNetwork();
    assert.deepEqual(await page.evaluate(()=>window.stockSockets), [socketOrigin]);
    assert(await walletQr.evaluate(img => img.src.startsWith('data:image/png;base64,') && img.naturalWidth > 700));
    const link = new URL(await page.locator('#dialog a.primary').getAttribute('href'));
    assert.equal(link.searchParams.get('sid'),registration);
    assert.equal(link.searchParams.get('network_id'),network);
    assert.equal(link.searchParams.get('node'),baseUrl);
    const deleted = page.waitForResponse(res => res.request().method() === 'DELETE'
      && res.url() === baseUrl + '/v1/connect/session/' + registration);
    await page.keyboard.press('Escape');
    await deleted;
    await page.locator('#dialog .wallet-qr').waitFor({state:'detached'});
    assert(revoked);
    registration = undefined;
    revoked = false;
    await page.locator('#grid-size').selectOption('4');
    await page.locator('#stake').fill('0.250000000000000001');
    await page.locator('[data-action=track-next]').click();
    await page.locator('.hero-actions .primary[data-action=lobby]').click();
    const race = page.locator('#stock-races .stock-row');
    await race.waitFor();
    assert.match(await race.innerText(), /Harbor Run[\s\S]*0 \/ 2[\s\S]*3 XOR/u);
    assert.equal(await page.locator('#lobby-track').inputValue(), '1');
    assert.equal(await page.locator('#grid-size').inputValue(), '4');
    assert.equal(await page.locator('#stake').inputValue(), '0.250000000000000001');
    await page.locator('[data-action=stock-match]').click();
    assert(await el('match').evaluate(details => details.open));
    assert.equal(await el('match-track').inputValue(), '1');
    assert.equal(await el('match-grid').inputValue(), '4');
    assert.equal(await el('stake').inputValue(), '0.250000000000000001');
    assert.equal(await el('session').inputValue(), '');
    assert.match(await el('results').textContent(), /Searching for Harbor Run/);
    await el('match-host').click();
    assert.equal(await el('op').inputValue(), 'OpenGameSessionV1');
    assert.equal(await el('track').inputValue(), '1');
    assert.equal(await el('grid').inputValue(), '4');
    assert.equal(await el('stake').inputValue(), '0.250000000000000001');
    assert.equal(await el('fee').inputValue(), '');
    assert.equal(registration, undefined);
    await page.locator('.dialog-close').click();
    await race.click();
    assert.equal(await el('op').inputValue(), 'JoinGameSessionV1');
    await checkDialogNetwork();
    assert.equal(await el('session').inputValue(), sessionId);
    assert.equal(await el('stake').inputValue(), '3', 'Joining uses the listing, never the host draft');
    await page.locator('.dialog-close').click();
    listing = 'paged';
    cursors.length = 0;
    const lobbyNext = page.locator('#stock-next');
    await page.locator('[data-action=refresh]').click();
    await lobbyNext.waitFor();
    assert.equal(await race.count(),0);
    assert.deepEqual(cursors,[null], 'A full page must not trigger a background search');
    const oldNext = await lobbyNext.elementHandle();
    await lobbyNext.click();
    await lobbyNext.waitFor();
    assert.equal(await race.count(),0);
    await oldNext.evaluate(button=>button.click());
    await lobbyNext.click();
    await race.waitFor();
    assert.deepEqual(cursors,[null,'05'.repeat(32),'07'.repeat(32)]);
    assert.equal(await lobbyNext.count(),0);
    await race.click();
    assert.equal(await el('session').inputValue(),lastId);
    assert.equal(await el('stake').inputValue(),'4');
    await page.locator('.dialog-close').click();
    listing = 'full';
    await page.locator('[data-action=refresh]').click();
    await page.getByText(/No open races found/).waitFor();
    assert.equal(cursors.at(-1),null,'Refresh starts at the first page');
    listing = 'unavailable';
    await page.locator('[data-action=refresh]').click();
    await page.getByText(/Couldn’t load races/).waitFor();
    await page.locator('[data-action=stock-entry]').click();
    assert.equal(await el('session').inputValue(), '');
    assert.equal(await el('stake').inputValue(), '');
    await el('list').click();
    await el('results').getByText(/Couldn’t load this page/).waitFor();
    listing = 'paged';
    cursors.length = 0;
    await el('list').click();
    await el('next').waitFor();
    assert.equal(await el('results').locator('button').count(),1,'Join skips full rooms');
    await el('next').click();
    await el('next').waitFor();
    assert.deepEqual(cursors,[null,'05'.repeat(32)]);
    await el('next').click();
    const last = el('results').getByText(/4 XOR/);
    await last.waitFor();
    assert.equal(await el('next').count(),0);
    const staleRoom = await last.elementHandle();
    await el('list').click();
    await el('next').waitFor();
    assert.deepEqual(cursors,[null,'05'.repeat(32),'07'.repeat(32),null]);
    await staleRoom.evaluate(button=>button.click());
    assert.equal(await el('session').inputValue(),'');
    await el('op').selectOption('StartGameSessionV1');
    assert.equal(await el('next').count(),0);
    await el('list').click();
    await el('results').getByText(/3 XOR/).click();
    assert.equal(await el('session').inputValue(),sessionId,'A full race must still be available to start');
    await el('op').selectOption('JoinGameSessionV1');
    cursors.length = 0;
    await el('match').locator('summary').click();
    await el('match-track').selectOption('1');
    await el('match-grid').selectOption('2');
    await el('stake').fill('4');
    await el('match-go').click();
    await page.waitForFunction(() => document.querySelector('#entry-results').textContent.includes('Match found'));
    assert.deepEqual(cursors,[null,'05'.repeat(32),'07'.repeat(32)]);
    assert.equal(await el('session').inputValue(),lastId);
    assert.equal(registration,undefined,'A match does not pair a wallet');
    await el('match-grid').selectOption('4');
    assert.equal(await el('session').inputValue(),'','Editing the bracket clears a stale match');
    await el('match-go').click();
    await el('match-go').click();
    assert.equal(await el('results').textContent(),'');
    await el('match').locator('summary').click();
    // Leave a lookup pending. Manual entry must cancel that lookup and
    // remain usable even if a transport delivers its response late.
    await page.evaluate(row=>{
      const original = window.fetch;
      window.fetch = (url, options) => {
        if (new URL(url,location.href).pathname !== '/v1/games/sessions') return original(url,options);
        window.fetch = original;
        return new Promise(resolve=>{
          window.releasePage = () => {
            resolve(Response.json({version:1,network_id:row.network_id,items:[row]}));
            return options.signal.aborted;
          };
        });
      };
    },row);
    await el('list').click();
    await el('session').fill(lastId);
    assert(await page.evaluate(()=>window.releasePage()));
    await el('stake').fill('4');
    assert.equal(await el('results').textContent(),'');
    assert.equal(await el('session').inputValue(),lastId);
    await page.locator('.dialog-close').click();
    await page.locator('[data-action=stock-drive]').click();
    assert.equal(await el('op').inputValue(), 'drive');
    await page.locator('.dialog-close').click();
    listing = 'open';
    await page.locator('.brand').click();
    await page.locator('[data-action=stock-open]').click();
    assert.equal(await el('op').inputValue(), 'OpenGameSessionV1');
    await checkDialogNetwork();
    assert.equal(await el('track').inputValue(), '1');
    assert.equal(await el('grid').inputValue(), '4');
    assert.equal(await el('stake').inputValue(), '0.250000000000000001');
    assert.equal(registration, undefined, 'Browsing and editing do not initiate wallet pairing');
    await el('height').click();
    await page.waitForFunction(() => document.querySelector('#entry-status').textContent.includes('32'));
    await el('deadline').fill('320');
    await el('stake').fill('3');
    await el('fee').fill('0.5');
    await el('prepare').click();
    await el('pair').waitFor();
    assert.match(await el('pair').innerText(), /CONNECT WALLET & REVIEW/);
    assert.match(await el('terms').textContent(), /OpenGameSessionV1/);
    await page.getByRole('button',{name:'Copy Maximum fee',exact:true}).click();
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'0.5');
    await el('pair').click();
    await el('qr').waitFor();
    await checkDialogNetwork();
    assert.deepEqual(await page.evaluate(()=>window.stockSockets), [socketOrigin, socketOrigin]);
    assert(await el('qr').evaluate(img=>img.src.startsWith('data:image/png;base64,') && img.naturalWidth > 700));
    await page.evaluate(()=>window.closeFixture());
    await page.waitForFunction(()=>document.querySelector('#entry-status').textContent.includes('exact XOR fee'));
    assert(!await el('qr').getAttribute('src'));
    assert(await el('pair').isDisabled());
    await el('edit').click();
    assert.equal(await el('fee').inputValue(),'0.5');
    await el('fee').fill('0.25');
    await el('op').selectOption('JoinGameSessionV1');
    await el('list').click();
    await el('results').locator('button').click();
    assert.equal(await el('session').inputValue(), sessionId);
    const password = 'synthetic fixture only';
    const prepare = async () => {
      await el('pass').fill(password);
      await el('confirm').fill(password);
      await el('prepare').click();
      await el('pair').waitFor();
      assert.equal(await el('pass').inputValue(), '');
      const terms = await el('terms').textContent();
      assert(terms.includes(row.manifest_hash));
      assert(terms.includes('Harbor Run'));
      assert(await page.locator('#dialog').evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth + 1));
      return terms.match(/[0-9a-f]{96}/u)?.[0];
    };
    const digest = await prepare();
    assert(digest);
    await page.getByRole('button',{name:'Copy Gameplay key SHA3-384',exact:true}).click();
    assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),digest);
    const storage = await page.evaluate(() => {
      const key = Object.keys(localStorage).find(key => key.startsWith('sora-cars/scp1/gameplay/'));
      return { key, data: localStorage[key] };
    });
    assert(!storage.data.includes(password));
    assert.equal(JSON.parse(storage.data).ciphertext.length, 96);
    await page.evaluate(key => localStorage.removeItem(key), storage.key);
    await el('edit').click();
    await el('restore').setInputFiles({ name:'key.json', mimeType:'application/json', buffer:Buffer.from(storage.data) });
    assert.equal(await prepare(), digest);
    await el('edit').click();
    await el('pass').fill('wrong fixture passphrase');
    await el('confirm').fill('wrong fixture passphrase');
    await el('prepare').click();
    await page.waitForFunction(() => document.querySelector('#entry-status').textContent.includes('unlock'));
    assert(!await el('pair').isVisible());
    await page.keyboard.press('Escape');
    await page.locator('#dialog').waitFor({ state: 'hidden' });
    const signed = await page.evaluate(async ({network,sessionId,password}) => {
      const { gameplayKey } = await import('/src/chain/native-gameplay.ts');
      const unlock = () => gameplayKey(network,sessionId,password,undefined,true);
      const [a,b] = await Promise.all([unlock(),unlock()]);
      const results = await Promise.allSettled([
        a.driver.signTerminal(new Uint8Array(48).fill(1)),
        b.driver.signTerminal(new Uint8Array(48).fill(2)),
      ]);
      a.driver.close();
      b.driver.close();
      let closed = false;
      try { a.driver.signSignal(new Uint8Array(48)); } catch { closed = true; }
      return {closed, statuses:results.map(result=>result.status).sort()};
    },{network,sessionId,password});
    assert.deepEqual(signed,{closed:true,statuses:['fulfilled','rejected']});
    assert.deepEqual(errors, []);
    assert(revoked);
    await page.close();
  }
  console.log(label + ' desktop and mobile native paid lobby and encrypted key recovery passed.');
} finally { await browser.close(); await app.close(); }
