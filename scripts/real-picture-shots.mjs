#!/usr/bin/env node
// real-picture-shots.mjs: still frames of the race world at named scenes, for judging a look (round 27). It replaces
// the untracked tmp/pixel-art/shots.mjs of rounds 23 to 26. The field is placed as scripts/real-picture-perf.mjs
// places it; the live frame loop is stopped and the tool draws frames itself until every asset reports `detailed`.
//
//   node scripts/real-picture-shots.mjs --url http://127.0.0.1:5201 --scene tokyo:0:0.95,tokyo:1:0.9 --out output/r27/x
//     [--query picture=real] [--rain 0..1 (street scenes; the hero is night rain: --rain 1)] [--size 1920x1080]
//     [--tag name (file prefix)] [--pre 'js' (runs in the page with (world) once the scene is ready, before the
//     settle frames; e.g. "window.__soraReal.configure('road', { film: 0 })")] [--settle 31 (frames drawn before a
//     capture)] [--strip 12 --step 0.46 (after the still: N more frames, the field rolling `step` metres and the clock
//     1/60 s per frame, each saved; for flicker and motion)] [--keep 1 (with --strip: save every k-th frame)]
//
// A scene is `<route>:<chapter>:<lap>` (route `tokyo` = tokyo-1986, or a street route id such as nara-1986,
// kyoto-1986, irohazaka-1986, aizu-1986, hakone-1986; chapter = the share of the route's story, 0 = night at Tokyo,
// 1 = its dawn; lap = the share of the lap where the player's car stands) or `arcade<0-2>[@lap]`.
// Scenes of one route share a page load. Files: <out>/<tag-><scene>.png (and -s01.png ... for a strip).
// Captures share one GPU: wrap long runs in scripts/lib/capture-lock.sh when timing matters.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { launchChromium } from './lib/browser-launch.mjs';

const cfg = { url: 'http://127.0.0.1:5201', out: 'output/r27/shots', scene: 'tokyo:0:0.95', size: '1920x1080', query: 'picture=real',
  rain: '0', tag: '', pre: '', settle: '31', strip: '0', step: '0.46', keep: '1' };
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i].replace(/^--/, '');
  if (!(key in cfg) || process.argv[i + 1] === undefined) throw new Error(`Unknown or incomplete option ${process.argv[i]}`);
  cfg[key] = process.argv[i + 1];
}
const [width, height] = cfg.size.split('x').map(Number);
const url = cfg.url.replace(/\/$/, ''), out = resolve(cfg.out);
const parse = id => {
  const arcade = /^arcade([0-2])(?:@([\d.]+))?$/.exec(id);
  if (arcade) return { id, key: `arcade${arcade[1]}`, arcade: Number(arcade[1]), lap: arcade[2] === undefined ? null : Number(arcade[2]) };
  const [head, chapter, lap] = id.split(':');
  if (lap === undefined) throw new Error(`Scene ${id}: expected <route>:<chapter>:<lap> or arcade<0-2>[@lap]`);
  const route = head === 'tokyo' ? 'tokyo-1986' : head;
  return { id, key: route, route, chapter: Number(chapter), lap: Number(lap) };
};
const scenes = cfg.scene.split(',').filter(Boolean).map(parse);
const groups = new Map();
for (const scene of scenes) groups.set(scene.key, [...(groups.get(scene.key) ?? []), scene]);
await mkdir(out, { recursive: true });

const browser = await launchChromium({ headless: true, args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows', '--use-angle=metal'] });
let failed = false;
try {
  for (const group of groups.values()) {
    const first = group[0], errors = [];
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    page.on('pageerror', e => errors.push(e.message.slice(0, 300)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
    await page.addInitScript(() => { performance.setResourceTimingBufferSize(100000); window.__nativeRaf = window.requestAnimationFrame.bind(window); });
    await page.routeWebSocket(target => target.host === new URL(url).host, socket => socket.send(JSON.stringify({ type: 'connected' })));
    await page.goto(`${url}/?${cfg.query}${first.route ? `#/street/${first.route}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
    await page.waitForFunction(() => window.soraCars && window.render_game_to_text && window.advanceTime && document.fonts.status === 'loaded', null, { timeout: 300000 });
    await page.evaluate(arcade => { window.advanceTime(0); if (arcade !== undefined) { window.soraCars.setTrack(arcade); window.soraCars.startPractice(); } }, first.arcade);
    await page.waitForFunction(street => {
      const s = JSON.parse(window.render_game_to_text());
      if (s.graphics.status === 'failed' || s.street?.phase === 'error') throw new Error('scene failed to prepare: ' + (s.graphics.message ?? s.street?.message ?? ''));
      return s.graphics.status === 'ready' && !s.graphics.preparing && (street ? s.mode === 'street' && s.street?.phase === 'ready' : s.mode === 'race');
    }, !!first.route, { timeout: 420000, polling: 250 });
    if (first.route) await page.locator('[data-action="street-start"]').click();
    await page.keyboard.down('ArrowUp');
    await page.evaluate(street => {
      for (let i = 0; i < 600; i++) {
        const s = JSON.parse(window.render_game_to_text());
        if (street ? s.street?.phase === 'driving' : s.countdown === 0 && s.tick > 0) break;
        window.advanceTime(1000 / 60);
      }
      for (let i = 0; i < 150; i++) window.advanceTime(1000 / 60);
    }, !!first.route);
    await page.keyboard.up('ArrowUp');
    // Freeze: the live loop stops; window.__shots.capture(scene) places the field and returns PNG data URLs.
    await page.evaluate(async ({ route, rain, pre, settle }) => {
      window.requestAnimationFrame = () => 0;
      const entry = path => performance.getEntriesByType('resource').filter(e => new URL(e.name).pathname === path).at(-1)?.name ?? path;
      const { getRaceWorld } = await import(entry('/src/game/three/world.ts'));
      const canvas = document.querySelector('#race-canvas');
      if (!getRaceWorld(canvas)) throw new Error('WebGL race renderer unavailable');
      const text = JSON.parse(window.render_game_to_text());
      let track = null, bundle = null, streetPresentation = null;
      if (route) {
        const [assets, presentation] = await Promise.all([import(entry('/src/game/street/assets.ts')), import(entry('/src/game/street/presentation.ts'))]);
        ({ bundle } = await assets.loadStreetRoute(route));
        track = bundle.track; streetPresentation = presentation.streetPresentation;
      }
      const ready = () => ['sceneryAsset', 'carAsset', 'understoryAsset', 'lightingAsset', 'groundAsset', 'shaderAsset'].every(key => canvas.dataset[key] === 'detailed');
      // The frame is read at the world canvas's own size (the game's 2D canvas carries a transform of its own).
      const copy = document.createElement('canvas'), copy2d = copy.getContext('2d');
      let preRan = false;
      window.__shots = {
        async capture(scene, strip, step, keep) {
          let state, options;
          const progress = track ? 'progressMm' : 'progress';
          if (track) {
            state = structuredClone(text.street.fullStreetState);
            const shift = Math.round(scene.lap * track.lengthMm) - state.cars[text.playerSlot].progressMm;
            for (const car of state.cars) car.progressMm += shift;
            let tick = 0;
            while (tick < 20000 && streetPresentation(track, tick).dawn < scene.chapter) tick += 3;
            state.tick = tick;
            options = { playerSlot: text.playerSlot, names: text.names, controls: 1, hud: false, objects: bundle.objects, rain };
          } else {
            state = structuredClone(window.soraCars.state());
            if (scene.lap !== null) {
              const lapLength = window.soraCars.trackLength?.() ?? state.cars.reduce((m, c) => Math.max(m, c.progress), 0);
              const shift = Math.round(scene.lap * lapLength) - state.cars[text.playerSlot].progress;
              for (const car of state.cars) car.progress += shift;
            }
            options = { playerSlot: text.playerSlot, names: text.names, controls: 1, hud: false, skins: state.cars.map(c => c.slot === text.playerSlot ? 0 : (c.slot + 1) % 6) };
          }
          const base = state.cars.map(car => car[progress]);
          let time = state.tick / 30;
          const world = () => getRaceWorld(canvas);
          const draw = () => track ? world().renderStreet(track, state, options, time) : world().renderArcade(state, options, time);
          let ok = 0, tries = 0;
          while (ok < 6) {
            draw();
            if (ready()) ok++; else ok = 0;
            if (++tries > 8000) throw new Error('World never became ready: ' + JSON.stringify({ ...canvas.dataset }));
            await new Promise(r => setTimeout(r, ok ? 0 : 50));
          }
          if (pre && !preRan) { preRan = true; await new (Object.getPrototypeOf(async function () {}).constructor)('world', pre)(world()); }
          // The chase camera's eased envelopes start from rest, and every level of detail is offered anew, so a frame
          // does not depend on where the live race stood before the freeze (as scripts/real-picture-switch.mjs).
          Object.assign(world(), { speedEnvelope: 0, boostEnvelope: 0, lastProgress: NaN });
          world().scene.traverse(object => { if (object.isLOD) for (const level of object.levels) level.object.visible = true; });
          for (let i = 0; i < settle; i++) { draw(); if (i % 8 === 7) await new Promise(r => setTimeout(r, 0)); }
          window.__soraPixelArt?.resetHistory?.();
          for (let i = 0; i < 7; i++) draw();
          const grab = () => {
            const source = draw();
            if (copy.width !== source.width || copy.height !== source.height) { copy.width = source.width; copy.height = source.height; }
            copy2d.drawImage(source, 0, 0);
            return copy.toDataURL('image/png');
          };
          const images = [grab()];
          for (let i = 1; i <= strip; i++) {
            time += 1 / 60;
            for (let c = 0; c < state.cars.length; c++) state.cars[c][progress] = base[c] + Math.round(i * step * 1000);
            if (i % keep === 0) images.push(grab()); else draw();
          }
          return { images, ready: ready(), size: [copy.width, copy.height] };
        },
      };
    }, { route: first.route ?? null, rain: Number(cfg.rain), pre: cfg.pre, settle: Number(cfg.settle) });
    for (const scene of group) {
      const started = Date.now();
      const shot = await page.evaluate(([scene, strip, step, keep]) => window.__shots.capture(scene, strip, step, keep), [scene, Number(cfg.strip), Number(cfg.step), Math.max(1, Number(cfg.keep))]);
      const name = `${cfg.tag ? cfg.tag + '-' : ''}${scene.id.replace(/[^a-z0-9_.-]/gi, '_')}`;
      for (let i = 0; i < shot.images.length; i++) {
        const file = resolve(out, `${name}${i ? `-s${String(i).padStart(2, '0')}` : ''}.png`);
        await writeFile(file, Buffer.from(shot.images[i].split(',')[1], 'base64'));
        if (!i) console.log(`${file} ${shot.size.join('x')} ${((Date.now() - started) / 1000).toFixed(1)} s${shot.ready ? '' : ' NOT READY'}`);
      }
    }
    if (errors.length) { failed = true; console.error(`page errors (${first.key}):\n  ${[...new Set(errors)].slice(0, 12).join('\n  ')}`); }
    await page.close();
  }
} finally {
  await browser.close();
}
if (failed) process.exitCode = 1;
