import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { launchChromium } from './lib/browser-launch.mjs';
import { RULES, TRACKS } from '../src/game/rules.ts';
import { TAIRA_TORII_URL } from '../src/chain/taira.ts';

const url = process.env.GAME_URL ?? 'http://127.0.0.1:5173';
const out = 'output/browser';
const { rules_hash: rulesHash } = JSON.parse(await readFile(new URL('../src/game/generated/race-v1-kernels.json', import.meta.url), 'utf8'));
await mkdir(out, { recursive: true });
const errors = [], browsers = [];
// No step may reach a remote host. Every request to a non-local host is recorded and aborted, and no WebSocket
// reaches any server: a remote one is closed, and Vite's own is answered here, so another session saving a file
// cannot reload a page mid-run (as scripts/test-steering-direction.mjs does).
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']), blocked = [];
const walletSession = `${TAIRA_TORII_URL}/v1/connect/session`;
async function isolate(target) {
  await target.route(request => !localHosts.has(request.hostname), route => {
    blocked.push({ method: route.request().method(), url: route.request().url() });
    return route.abort();
  });
  await target.routeWebSocket(() => true, socket => {
    if (localHosts.has(new URL(socket.url()).hostname)) { socket.send(JSON.stringify({ type: 'connected' })); return; }
    blocked.push({ method: 'WEBSOCKET', url: socket.url() }); socket.close();
  });
}
async function openPage(options) {
  // The 3D race scene needs the GPU path: in Playwright's headless shell it never finishes preparing (as in
  // scripts/test-steering-direction.mjs). Each page also gets its own browser, as scripts/test-mesh.mjs gives each
  // racer: pages in one browser share its GPU process while the earlier pages keep drawing their scenes, and there
  // the third page's race scene did not finish preparing within three minutes.
  const browser = await launchChromium({ headless: true, channel: 'chromium', args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] });
  browsers.push(browser);
  const target = await browser.newPage(options);
  // Other sessions load this machine heavily (load averages of 300+): a slow page load, click or screenshot is
  // waited for, never accepted as a different result.
  target.setDefaultTimeout(120_000);
  await isolate(target);
  return target;
}
// A race or replay first prepares its 3D scene in real time; until then the manual clock cannot move it.
const sceneReady = target => target.waitForFunction(() => {
  const state = JSON.parse(window.render_game_to_text());
  return state.mode === 'race' && state.graphics.status === 'ready' && !state.graphics.preparing;
}, null, { timeout: 180_000, polling: 100 });
try {
  const page = await openPage({ viewport: { width: 1440, height: 900 } });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() !== 'error') return;
    // Chromium logs the wallet registration the test aborted as a failed load. That is the cause of the
    // no-connection dialog checked below, not a page fault; any other failed load still counts.
    if (message.text() === 'Failed to load resource: net::ERR_FAILED' && message.location().url === walletSession) return;
    errors.push(message.text());
  });
  await page.goto(url);
  await page.waitForFunction(() => window.soraCars && document.fonts.status === 'loaded');
  assert.equal(await page.evaluate(() => JSON.parse(window.render_game_to_text()).music), true, 'music is enabled on a fresh page');
  await page.evaluate(() => window.advanceTime(200));
  assert.equal(await page.locator('html').getAttribute('lang'), 'ja');
  assert.match(await page.locator('#race-canvas').getAttribute('aria-label'), /^アーケードレース画面 \/ /u);
  await page.screenshot({ path: `${out}/home.png` });
  assert.match(await page.locator('.hero-actions .primary[data-action=lobby]').innerText(), /RACE FOR XOR/);
  assert.match(await page.locator('.solo-play').innerText(), /STORY MODE[\s\S]*FREE PRACTICE/);
  assert.equal(await page.locator('.solo-play #start-btn[data-action=practice]').count(), 1);
  // The wallet button pairs over Iroha Connect: it registers a session with the release's Taira Torii first.
  // With that request blocked, the dialog must end on its Japanese/English no-connection state, with no QR code.
  await page.locator('[data-action="wallet"]').click();
  await page.waitForFunction(() => document.querySelector('#dialog-body h2')?.textContent?.includes('CONNECTION UNAVAILABLE.'));
  assert.deepEqual(blocked, [{ method: 'POST', url: walletSession }], 'the wallet attempted only its Taira Connect registration, which the test blocked');
  assert.equal(await page.locator('#dialog-body h2 [lang="ja"]').textContent(), '接続できませんでした。');
  assert.equal(await page.locator('#dialog-body p [lang="ja"]').first().textContent(), 'ウォレット接続を完了できませんでした。再試行するか、設定から別のTaira接続先を選んでください。');
  assert.equal(await page.locator('#dialog-body p [lang="ja"]').last().textContent(), '操作を完了できませんでした。詳細をご確認ください。');
  assert.equal(await page.locator('#dialog-body .fine-print [lang="en"]').textContent(), 'Failed to fetch', 'the dialog reports the blocked request');
  assert.equal(await page.locator('#dialog-body [data-action="wallet"] [lang="ja"]').textContent(), 'もう一度接続する');
  assert.equal(await page.locator('.wallet-qr').count(), 0, 'no pairing QR code without a connection');
  await page.screenshot({ path: `${out}/wallet-unavailable-japanese.png` });
  await page.locator('.dialog-close').click();
  await page.locator('[data-action="garage"]').click();
  await page.locator('[data-action="car-3"]').click();
  assert.equal(await page.locator('[data-action="car-3"]').getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('[data-action="car-3"]').getAttribute('aria-label'), /^紫を選ぶ \/ Select Murasaki$/u);
  await page.screenshot({ path: `${out}/garage.png` });
  await page.locator('[data-action="settings"]').click();
  const musicCount = await page.evaluate(async () => (await import('/src/game/music-score.ts')).MUSIC_LIBRARY.length);
  assert.equal(await page.locator('.music-downloads a').count(), musicCount);
  for (const link of await page.locator('.music-downloads a').all()) {
    const response = await page.request.get(new URL(await link.getAttribute('href'), page.url()).href);
    assert.equal(response.status(), 200);
    assert.equal((await response.body()).subarray(0, 4).toString(), 'MThd');
  }
  await page.locator('.sound-button').click();
  assert.equal(await page.evaluate(() => JSON.parse(window.render_game_to_text()).music), false);
  await page.locator('.sound-button').click();
  assert.equal(await page.evaluate(() => JSON.parse(window.render_game_to_text()).music), true);
  await page.screenshot({ path: `${out}/sound-system.png` });
  await page.locator('.brand').click();
  // Practice now runs the driving model on the real roads, with no auto-steer. Hakone's road bends within metres of
  // its grid, so throttle alone puts the car on the rail there; only Sakura Pass starts on a long straight (as
  // scripts/test-speed-feel.mjs notes). Pick it on the home screen so the controls act from straight-line running.
  for (const [step, prize] of ['¥10,800', '¥9,000', '¥6,000'].entries()) {
    if (step) await page.locator('[data-action="track-next"]').click();
    assert.ok((await page.locator('.field-picker').innerText()).includes(`WIN ${prize}`), 'practice quotes the course’s first-place purse');
  }
  assert.equal(await page.evaluate(() => JSON.parse(window.render_game_to_text()).track), TRACKS[2].name);
  await page.locator('#start-btn').click();
  await sceneReady(page);
  assert.equal(await page.locator('.race-start-hint [lang="ja"]').first().textContent(), '加速');
  await page.evaluate(() => window.advanceTime(3100));
  await page.keyboard.down('ArrowUp');
  await page.evaluate(() => window.advanceTime(4500));
  const accelerating = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  assert.equal(accelerating.cars.length, 8);
  assert.ok(accelerating.player.speed > 0);
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('Space');
  await page.evaluate(() => window.advanceTime(600));
  const steering = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  assert.ok(steering.player.x > accelerating.player.x, 'steering moves the car right');
  await page.keyboard.up('ArrowRight'); await page.keyboard.up('Space');
  await page.keyboard.down('Shift');
  await page.evaluate(() => window.advanceTime(500));
  const boosted = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  assert.ok(boosted.player.energy < steering.player.energy, 'boost spends energy');
  await page.keyboard.up('Shift'); await page.keyboard.up('ArrowUp');
  await page.keyboard.down('ArrowDown');
  await page.evaluate(() => window.advanceTime(700));
  const braking = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  assert.ok(braking.player.speed < boosted.player.speed, 'braking slows the car');
  await page.keyboard.up('ArrowDown');
  await page.evaluate(() => {
    window.testPad = { connected: true, axes: [0.7, 0], buttons: Array.from({ length: 8 }, (_, i) => ({ pressed: [0, 1, 7].includes(i) })) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.testPad], configurable: true });
  });
  await page.evaluate(() => window.advanceTime(300));
  const padState = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
  assert.equal(padState.gamepadActive, true);
  assert.equal(padState.controls, 1 | 8 | 16 | 32, 'gamepad right/R2/A/B map to steer/gas/boost/drift');
  await page.evaluate(() => { delete navigator.getGamepads; delete window.testPad; });
  await page.screenshot({ path: `${out}/race.png` });
  await page.keyboard.press('Escape');
  const pausedTick = await page.evaluate(() => window.soraCars.state().tick);
  await page.evaluate(() => window.advanceTime(2000));
  assert.equal(await page.evaluate(() => window.soraCars.state().tick), pausedTick);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.soraCars.finishPractice());
  assert.equal(await page.locator('#app').getAttribute('data-view'), 'results');
  assert.equal(await page.locator('.result-row').count(), 8);
  assert.match(await page.locator('.result-actions .primary[data-action=lobby]').innerText(), /RACE FOR XOR/);
  assert.equal(await page.locator('.result-actions [data-action=rematch]').isVisible(), true);
  await page.screenshot({ path: `${out}/results.png` });
  const result = await page.evaluate(() => window.soraCars.state());
  await page.locator('[data-action="watch-last"]').click();
  await sceneReady(page);
  assert.equal(await page.locator('.replay-controls [lang="ja"]').first().textContent(), '練習のリプレイ');
  // Practice runs on the driving model, whose Arcade races may last ARCADE_REAL_MAX_TICKS: replay past that limit.
  const replayTicks = await page.evaluate(async () => (await import('/src/game/drive/course.ts')).ARCADE_REAL_MAX_TICKS);
  await page.evaluate(ms => window.advanceTime(ms), replayTicks / RULES.hz * 1000 + 1000);
  assert.deepEqual(await page.evaluate(() => window.soraCars.state()), result, 'replay reproduces complete race');
  await page.locator('.brand').click();
  await page.locator('[data-action="history"]').click();
  assert.equal(await page.locator('.history-row').count(), 1);
  await page.screenshot({ path: `${out}/history.png` });
  await writeFile(`${out}/state.json`, JSON.stringify({ accelerating, steering, boosted, braking, result }, null, 2));
  await page.close();

  // A complete equal-distance timeout must remain a shared first place through
  // history, the in-race HUD/text state, replay and terminal result rows.
  const tied = await openPage({ viewport: { width: 1440, height: 900 } });
  tied.on('pageerror', error => errors.push(error.message));
  await tied.addInitScript(({ rulesHash, maxTicks }) => localStorage.setItem('sora-cars:history:v1', JSON.stringify([{
    version: 1, rules: 'RaceV1', rulesHash, trackId: 0, names: ['ライバル', 'YOU'], skins: [0, 1],
    inputs: Array.from({ length: maxTicks }, () => [2, 2]), savedAt: '2026-09-05T00:00:00Z', source: 'practice',
  }])), { rulesHash, maxTicks: RULES.maxTicks });
  await tied.goto(url);
  await tied.waitForFunction(() => window.soraCars && document.fonts.status === 'loaded');
  await tied.locator('[data-action="history"]').click();
  assert.equal((await tied.locator('.history-rank').innerText()).split('/')[0].trim(), '01');
  await tied.locator('[data-action="replay-0"]').click();
  await sceneReady(tied);
  await tied.evaluate(() => window.advanceTime(1000));
  assert.equal(await tied.evaluate(() => JSON.parse(window.render_game_to_text()).position), 1);
  await tied.screenshot({ path: `${out}/tied-replay-hud.png` });
  await tied.evaluate(ms => window.advanceTime(ms), RULES.maxTicks / RULES.hz * 1000 + 1000);
  assert.equal(await tied.locator('#app').getAttribute('data-view'), 'results');
  assert.deepEqual(await tied.locator('.result-row > span:first-child').allTextContents(), ['01', '01']);
  assert.match(await tied.locator('.result-title > span').innerText(), /^01/u);
  await tied.screenshot({ path: `${out}/tied-replay-results.png` });
  await tied.close();

  // Both multiplayer actions stay above the fold, even with the asset retry panel visible.
  // Only the menu can scroll and the host setup must stay clear of the title.
  const homeProblems = () => {
    const problems = [];
    for (const selector of ['.hero-actions [data-action=lobby]', '.hero-actions [data-action=race-wallet]']) {
      const start = document.querySelector(selector), r = start.getBoundingClientRect();
      for (const fx of [0.05, 0.5, 0.95]) for (const fy of [0.15, 0.5, 0.85]) {
        const hit = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy);
        if (!hit || !start.contains(hit)) problems.push(`${selector} at ${fx},${fy} is under ${hit?.className || hit?.tagName || 'nothing (off screen)'}`);
      }
    }
    const hero = document.querySelector('.hero-copy').getBoundingClientRect(), title = document.querySelector('.hero-copy h1'), picker = document.querySelector('.circuit-picker').getBoundingClientRect();
    const overlaps = (a, b) => a.bottom > b.top && b.bottom > a.top && a.right > b.left && b.right > a.left;
    const heroBounds = { top: hero.top, bottom: hero.bottom, left: hero.left, right: Math.max(hero.right, title.getBoundingClientRect().left + title.scrollWidth) };
    if (overlaps(heroBounds, picker)) problems.push('the circuit picker overlaps the hero');
    const download = document.querySelector('.home-download')?.getBoundingClientRect();
    if (download && (overlaps(download, heroBounds) || overlaps(download, picker))) problems.push('the download panel overlaps the hero or circuit picker');
    const side = document.querySelector('.hero-side');
    if (side.getClientRects().length) {
      const s = side.getBoundingClientRect();
      if (overlaps(s, picker)) problems.push('the vertical tagline overlaps the circuit picker');
    }
    if (document.documentElement.scrollHeight > innerHeight) problems.push(`the page scrolls by ${document.documentElement.scrollHeight - innerHeight}px`);
    return problems;
  };
  const mobile = await openPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await mobile.emulateMedia({ reducedMotion: 'reduce' });
  mobile.on('pageerror', error => errors.push(error.message));
  await mobile.goto(url); await mobile.waitForFunction(() => window.soraCars && document.fonts.status === 'loaded');
  await mobile.evaluate(() => window.advanceTime(200));
  await mobile.screenshot({ path: `${out}/mobile-home.png` });
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(await mobile.evaluate(homeProblems), []);
  await mobile.locator('#start-btn').tap();
  await sceneReady(mobile);
  await mobile.evaluate(() => window.advanceTime(3100));
  assert.equal(await mobile.locator('#touch-controls').isVisible(), true);
  const gas = await mobile.locator('[data-control="throttle"]').boundingBox();
  await mobile.mouse.move(gas.x + gas.width / 2, gas.y + gas.height / 2); await mobile.mouse.down();
  await mobile.evaluate(() => window.advanceTime(1500));
  await mobile.mouse.up();
  assert.ok(await mobile.evaluate(() => window.soraCars.state().cars[6].speed) > 0);
  await mobile.screenshot({ path: `${out}/mobile-race.png` });
  // Let the car coast to a stop. An unclassified drive must never earn a clean bonus, prize or unlock.
  const garageBefore = await mobile.evaluate(() => JSON.parse(window.render_game_to_text()).garageTech);
  await mobile.evaluate(ms => window.advanceTime(ms), replayTicks / RULES.hz * 1000 + 1000);
  const timeout = await mobile.evaluate(() => JSON.parse(window.render_game_to_text()));
  assert.equal(timeout.mode, 'results');
  assert.equal(timeout.player.finishTick, null);
  assert.equal(timeout.garageTech.award.total, 0);
  assert.equal(timeout.garageTech.money, garageBefore.money);
  assert.deepEqual(timeout.garageTech.fields, garageBefore.fields);
  assert.match(await mobile.locator('.prize-box').innerText(), /DNF/);
  await mobile.close();
  // Refuse the car model locally so the game's actual failure message and retry action are present.
  const landscape = await openPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await landscape.emulateMedia({ reducedMotion: 'reduce' });
  landscape.on('pageerror', error => errors.push(error.message));
  const modelRequest = '**/sora-ae86/ae86.glb';
  await landscape.route(modelRequest, route => route.fulfill({ status: 404, body: 'Model unavailable' }));
  await landscape.goto(url);
  const retry = landscape.locator('.home-download [data-action="scene-reload"]');
  await retry.waitFor();
  await landscape.waitForFunction(() => document.fonts.status === 'loaded');
  for (const [width, height] of [[844, 390], [390, 844], [360, 560]]) {
    await landscape.setViewportSize({ width, height });
    await landscape.locator('#screen').evaluate(screen => { screen.scrollTop = 0; });
    assert.deepEqual(await landscape.evaluate(homeProblems), [], `failed download at ${width}×${height}`);
    await landscape.screenshot({ path: `${out}/home-download-failed-${width}x${height}.png` });
    // Below-the-fold controls live in #screen. A trial tap scrolls each into view and hit-tests it.
    for (const selector of ['.hero-actions [data-action="lobby"]', '.story-home-link', '#start-btn', '.street-entry', '[data-action="scene-reload"]', '[data-action="track-prev"]', '[data-action="stock-open"]']) {
      await landscape.locator(selector).tap({ trial: true });
    }
  }
  // Navigating from the bottom of the scroller opens the next view at its top.
  assert.ok(await landscape.locator('#screen').evaluate(screen => screen.scrollTop > 0));
  await landscape.locator('nav [data-action="story"]').tap();
  assert.equal(await landscape.locator('#screen').evaluate(screen => screen.scrollTop), 0);
  await landscape.locator('.brand').tap();
  await landscape.setViewportSize({ width: 844, height: 390 });
  await landscape.unroute(modelRequest);
  await Promise.all([landscape.waitForEvent('domcontentloaded'), retry.tap()]);
  await landscape.waitForFunction(() => window.soraCars && document.fonts.status === 'loaded');
  await landscape.screenshot({ path: `${out}/landscape-home.png` });
  await landscape.locator('#start-btn').tap();
  await sceneReady(landscape);
  await landscape.locator('[data-control="throttle"]').tap({ trial: true });
  assert.deepEqual(blocked, [{ method: 'POST', url: walletSession }], 'no other step tried to reach a remote host');
  assert.deepEqual(errors, [], 'browser console and page errors');
  console.log('Browser checks passed: Japanese/English interface, offline wallet dialog, desktop controls, boost/brake/drift, pause, eight cars, exact replay/ties, MIDI assets/playback toggle, garage, history, mobile touch, phone home upright and in landscape.');
} finally { await Promise.all(browsers.map(browser => browser.close())); }
