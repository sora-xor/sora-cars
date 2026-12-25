import { launchChromium } from './lib/browser-launch.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const out = 'output/browser/replay-cameras'; await mkdir(out, { recursive: true });
const browser = await launchChromium({ headless: true, channel: 'chromium', args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] }), errors = [], checks = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(180_000);
  const state = () => page.evaluate(() => JSON.parse(window.render_game_to_text()));
  const ready = () => page.waitForFunction(() => {
    const s = JSON.parse(window.render_game_to_text());
    return s.mode === 'race' && s.graphics.status === 'ready' && !s.graphics.preparing;
  }, null, { polling: 100 });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(process.env.GAME_URL ?? 'http://127.0.0.1:5173');
  await page.waitForFunction(() => window.soraCars && document.fonts.status === 'loaded');
  await page.evaluate(() => window.advanceTime(0));
  await page.locator('#start-btn').click();
  await ready();
  await page.evaluate(() => window.advanceTime(3200));
  const real = await page.locator('#race-canvas').getAttribute('data-render-style') === 'real';
  const button = page.locator('#race-tools [data-action="race-camera"]');
  const cockpit = real ? ['cockpit'] : [];
  await page.keyboard.down('ArrowUp'); await page.evaluate(() => window.advanceTime(5000));
  const driving = await page.evaluate(() => window.soraCars.state());
  for (const angle of ['chase', ...cockpit, 'bumper', 'aerial']) {
    assert.equal((await state()).camera, angle);
    assert.equal(await button.getAttribute('data-camera'), angle);
    if (angle === 'chase') await page.keyboard.press('KeyC');
    else await button.click();
    await page.evaluate(() => window.advanceTime(0));
    assert.deepEqual(await page.evaluate(() => window.soraCars.state()), driving);
  }
  assert.equal((await state()).camera, 'chase');
  await page.evaluate(() => window.advanceTime(100));
  assert.ok((await state()).controls & 1, 'the accelerator stays held through camera changes');
  await page.keyboard.up('ArrowUp');
  await page.evaluate(() => window.soraCars.finishPractice());
  await page.locator('[data-action="watch-last"]').click();
  await ready();
  assert.equal(await button.isVisible(), false);
  await page.evaluate(() => window.advanceTime(3800));
  const before = await page.evaluate(() => window.soraCars.state());
  for (const angle of ['chase', 'bumper', 'aerial', ...cockpit]) {
    assert.equal(await page.evaluate(() => JSON.parse(window.render_game_to_text()).replayCamera), angle);
    await page.screenshot({ path: `${out}/${angle}.png` });
    assert.deepEqual(await page.evaluate(() => window.soraCars.state()), before, 'camera switching must not alter the replay state or clock');
    await page.locator('[data-action="replay-camera"]').click();
    await page.evaluate(() => window.advanceTime(0));
    checks.push(angle);
  }
  await page.keyboard.press('KeyC');
  assert.equal(await page.evaluate(() => JSON.parse(window.render_game_to_text()).replayCamera), 'bumper');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${out}/mobile.png` });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.locator('[data-action="home"]').filter({ visible: true }).last().click();
  await page.goto(`${process.env.GAME_URL ?? 'http://127.0.0.1:5173'}/#/settings`);
  await page.waitForSelector('.radio-track');
  const musicCount = await page.evaluate(async () => (await import('/src/game/music-score.ts')).MUSIC_LIBRARY.length);
  assert.equal(await page.locator('.radio-track').count(), musicCount);
  assert.equal(await page.evaluate(() => JSON.parse(window.render_game_to_text()).music), true, 'music is enabled after loading the settings page');
  await page.locator('.sound-button').click();
  assert.equal(await page.evaluate(() => JSON.parse(window.render_game_to_text()).music), false);
  await page.locator('[data-action="music-track-8"]').click();
  assert.equal(await page.evaluate(() => JSON.parse(window.render_game_to_text()).music), true);
  await page.screenshot({ path: `${out}/jukebox.png`, fullPage: true });
  assert.deepEqual(errors, []);
  await writeFile(`${out}/report.json`, JSON.stringify({ checks, errors, scope: `Actual Chromium: ${checks.length} cameras preserve driving inputs and replay state, keyboard camera switch, mobile overflow, ${musicCount}-song jukebox playback activation.` }, null, 2));
  console.log(`Replay camera and ${musicCount}-song jukebox browser checks passed`);
} finally { await browser.close(); }
