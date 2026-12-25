#!/usr/bin/env node
// real-picture-perf.mjs: paired in-page GPU cost of parts of the REAL picture's frame at a named scene (round 26,
// PIPELINE), adapted from round 23's perf-scene.mjs (method: memory note gpu-frame-measurement.md).
//
// The field is placed like tmp/pixel-art/shots.mjs places it (tokyo:0:0.95, arcade0, nara-1986:0.05:0.05 ...) and the
// tool draws frames itself, one per animation frame, creeping the field back and forth by --step metres per frame so
// shadows, probes and streaming all run. Each toggle alternates its baseline (a) and variant (b) EVERY DRAWN FRAME
// (a b b a a b b a ..., paired as (a b) (b a) ...) inside one page; each frame (the world's draw plus the game's
// WebGL -> 2D canvas drawImage handoff) is timed with one EXT_disjoint_timer_query_webgl2 TIME_ELAPSED query; the
// result is the median of adjacent paired differences (a - b) with a 95% bootstrap interval, plus each state's median.
// Whole-run comparisons and per-pass timers are useless on this shared machine.
//
//   node scripts/real-picture-perf.mjs --url http://127.0.0.1:5201 --scene tokyo:0:0.95 --toggles null,ssr,bloom
//     [--frames 160] [--out dir] [--tag name] [--step 0.25] [--span 12] [--size 1920x1080] [--file my-toggles.mjs]
//     [--block 24 (hold each state for 24 frames, for options that reallocate render targets: cars.supersample)]
//     [--query picture=real] [--rain 0..1 (street scenes' rain; the hero is night rain: --rain 1)]
//     [--drive <to lap>:<km/h>] (after the toggles: a moving replay from the scene's lap to <to lap> at that speed, one
//     drawn frame per animation frame, every frame timed; reports median and p95 of GPU time and of the frame interval,
//     the share over 16.7 ms, per third of the drive; e.g. --scene tokyo:0:0.25 --drive 0.95:100 --toggles '')
//     [--driveFrames 1500] [--cpu real] (with --drive: one drive per picture with every world method, its
//     sub-objects' methods and each kind of renderer.render timed in the page, inclusive; median and p95 per frame;
//     pictures on the page's side of real / not real only: a change across it builds a fresh world (Codex review #3),
//     so compare real with pixel or clean by two runs, each with its own --query picture=...)
//     [--cpuBefore js --cpuAfter js] (with --cpu: each picture's drive twice, after each code (run in the page with
//     (world, T)); the order alternates between pictures: before after, after before, ...)
//     [--matrices 1] (with --drive: per scene child, its full matrix update's time, descendants, and the frames in which
//     a descendant's local matrix changed, it gained descendants, or the child itself moved: the rigid-subtree census)
//
// Built-in toggles (see TOGGLES below; --file adds or overrides): null (a = b: the noise floor), post (every pipeline
// stage after the world off), volumetric, ssr, bloom, aa, cars, scale90, scale75, scale50, steps16. (The real -> clean and real ->
// pixel toggles are gone: a picture change across real / not real builds a fresh world, so it cannot alternate per frame
// in one page; each picture's cost comes from its own page load.) Any lead can test its own feature with a file exporting
// { name: { a: 'js', b: 'js', note } }: each string runs in the page with (world, T) before every frame of its state;
// `T.real(area, values)` = window.__soraReal.configure, `T.main(fn)` runs fn just before the world's main render
// and undoes what it returns after it, `T.hide(pred)` hides matching objects for one frame.
// Wrap every run with scripts/lib/capture-lock.sh perl -e 'alarm 480; exec @ARGV' node ...
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchChromium } from './lib/browser-launch.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const cfg = { url: 'http://127.0.0.1:5201', out: resolve(here, '../output/r26/perf'), scene: 'tokyo:0:0.95', size: '1920x1080', toggles: 'null',
  frames: '160', block: '1', step: '0.25', span: '12', query: 'picture=real', file: '', tag: '', warm: '8', census: '0', pre: '', profile: '0', uploads: '0', rain: '0', drive: '', driveFrames: '1500', cpu: '', matrices: '', cpuBefore: '', cpuAfter: '' };
const P = values => `T.real('pipeline', ${JSON.stringify(values)});`;
// Every frame first returns EVERY area's options to the values they had when the toggle started (the registered
// defaults, or what --pre set), then runs its state's code; so BASE needs no values of its own, and a variant's change
// can never leak into its baseline (Codex's m1b review: the old BASE omitted cars: 1, so after the first b frame the
// baseline kept the frozen car layer).
const BASE = '';
/** Built-in toggles of the real picture (a = its default frame unless noted). */
const TOGGLES = {
  null: { a: BASE, b: BASE, note: 'a = b: the measurement floor' },
  post: { a: BASE, b: P({ aa: 0, ssr: 0, volumetric: 0, bloom: 0, grain: 0, vignette: 0 }), note: 'every pipeline stage after the world pass and car layer' },
  volumetric: { a: BASE, b: P({ volumetric: 0 }), note: 'scattered sunlight and headlight beams' },
  ssr: { a: BASE, b: P({ ssr: 0 }), note: 'reflections: trace buffer, march, stretch pyramid' },
  steps16: { a: BASE, b: P({ ssrSteps: 16 }), note: 'reflection march 28 -> 16 steps' },
  bloom: { a: BASE, b: P({ bloom: 0 }), note: 'bloom chain' },
  aa: { a: BASE, b: P({ aa: 0 }), note: 'world edge filter' },
  cars: { a: BASE, b: P({ cars: 0 }), note: 'car layer render + composite lookups (check the draws a/b column differs)' },
  scale90: { a: BASE, b: P({ scale: 0.9 }), note: 'world at 90% linear' },
  scale75: { a: BASE, b: P({ scale: 0.75 }), note: 'world at 75% linear' },
  scale50: { a: BASE, b: P({ scale: 0.5 }), note: 'world at 50% linear' },
};
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i].replace(/^--/, '');
  if (!(key in cfg) || process.argv[i + 1] === undefined) throw new Error(`Unknown or incomplete option ${process.argv[i]}`);
  cfg[key] = process.argv[i + 1];
}
const [width, height] = cfg.size.split('x').map(Number), block = Math.max(1, Math.round(Number(cfg.block)) || 1);
const all = { ...TOGGLES, ...(cfg.file ? (await import(pathToFileURL(resolve(cfg.file)).href)).default : {}) };
const names = cfg.toggles ? cfg.toggles.split(',') : [];
for (const name of names) if (!all[name] || name.startsWith('__')) throw new Error(`Unknown toggle ${name}; known: ${Object.keys(all).join(', ')}`);
{
  const pagePicture = new URLSearchParams(cfg.query).get('picture') ?? 'pixel';
  const across = (cfg.cpu ? cfg.cpu.split(',') : []).filter(picture => (picture === 'real') !== (pagePicture === 'real'));
  if (across.length) throw new Error(`--cpu ${across.join(',')}: a picture change across real / not real builds a fresh world (Codex review #3); run it with its own --query picture=${across[0]}`);
}
const sceneId = cfg.scene, tag = cfg.tag || sceneId.replace(/[^a-z0-9_-]/gi, '_');
const arcade = /^arcade([0-2])(?:@([\d.]+))?$/.exec(sceneId);
const scene = arcade ? { id: sceneId, arcade: Number(arcade[1]), lap: arcade[2] === undefined ? null : Number(arcade[2]) }
  : (([head, chapter, lap]) => ({ id: sceneId, route: head === 'tokyo' ? 'tokyo-1986' : head, chapter: +chapter, lap: +lap }))(sceneId.split(':'));
const out = resolve(cfg.out), url = cfg.url.replace(/\/$/, '');
await mkdir(out, { recursive: true });

/**
 * In-page CPU profiler (--cpu): wraps the world's methods, its sub-objects' methods, scene.updateMatrixWorld, the
 * shadow map's render, each kind of renderer.render and the WebGL -> 2D drawImage handoff with performance.now(),
 * inclusive (a nested name's time is also in its caller's). Per frame sums; median, p95 and mean over the frames.
 */
function installProfiler() {
  window.__perfProfilerMake = (world, extra = []) => {
    const renderer = world.renderer, prof = new Map();
    let on = false, worldPasses = 0, wrapped = 0;
    const add = (name, ms) => { let e = prof.get(name); if (!e) prof.set(name, e = { frame: 0, calls: 0, list: [] }); e.frame += ms; e.calls++; };
    const wrap = (owner, key, name) => {
      const fn = owner[key];
      if (typeof fn !== 'function' || fn.__prof) return;
      const timed = function (...args) {
        if (!on) return fn.apply(this, args);
        const t = performance.now();
        try { return fn.apply(this, args); } finally { add(name, performance.now() - t); }
      };
      timed.__prof = true; owner[key] = timed; wrapped++;
    };
    const plain = value => {
      if (!value || typeof value !== 'object' || Array.isArray(value) || value === renderer || value instanceof Map || value instanceof Set
        || ArrayBuffer.isView(value) || value instanceof HTMLElement || value instanceof WebGL2RenderingContext) return false;
      for (const k in value) if (k.startsWith('is') && value[k] === true) return false; // three's own objects and maths
      return true;
    };
    const methods = object => {
      const names = new Set();
      for (let p = Object.getPrototypeOf(object); p && p !== Object.prototype; p = Object.getPrototypeOf(p))
        for (const k of Object.getOwnPropertyNames(p)) { const d = Object.getOwnPropertyDescriptor(p, k); if (k !== 'constructor' && typeof d?.value === 'function') names.add(k); }
      for (const k of Object.keys(object)) if (typeof object[k] === 'function') names.add(k);
      return [...names];
    };
    for (const k of methods(world)) wrap(world, k, `world.${k}`);
    for (const [prop, value] of Object.entries(world)) if (plain(value)) for (const k of methods(value)) wrap(value, k, `world.${prop}.${k}`);
    wrap(world.scene, 'updateMatrixWorld', 'three: world.scene.updateMatrixWorld (inside each render of the scene)');
    wrap(renderer.shadowMap, 'render', 'three: shadowMap.render (inside a render)');
    for (const [owner, key, name] of extra) wrap(owner, key, name);
    const render = renderer.render;
    renderer.render = function (scene, camera) {
      if (!on) return render.call(this, scene, camera);
      const kind = scene === world.scene && camera === world.camera ? (worldPasses++ ? 'render: world scene, main camera, again (late layer)' : 'render: world pass (world scene, main camera)')
        : camera.isOrthographicCamera && camera.near > 1e6 ? 'render: shadow pass (real pass)'
        : camera.parent?.isCubeCamera || camera.parent?.parent?.isCubeCamera ? `render: cube face (${scene === world.scene ? 'world probe' : 'sky'})`
        : scene === world.scene ? 'render: world scene, other camera (car layer / pixel stage)'
        : scene.isMesh ? 'render: fullscreen pass' : 'render: other';
      const t = performance.now();
      try { return render.call(this, scene, camera); } finally { add(kind, performance.now() - t); }
    };
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (source, ...rest) {
      if (!on || source !== renderer.domElement) return drawImage.call(this, source, ...rest);
      const t = performance.now();
      try { return drawImage.call(this, source, ...rest); } finally { add('handoff: WebGL canvas -> 2D drawImage', performance.now() - t); }
    };
    let frames = 0;
    return window.__perfProfiler = {
      wrapped: () => wrapped, add,
      set: value => { on = value; prof.clear(); frames = 0; },
      frameStart: () => { worldPasses = 0; },
      frameEnd: () => { if (!on) return; frames++; for (const e of prof.values()) { e.list.push(e.frame); e.frame = 0; } },
      result: () => [...prof].map(([name, e]) => {
        const v = [...Array(Math.max(0, frames - e.list.length)).fill(0), ...e.list].sort((a, b) => a - b);
        return { name, median: v[(v.length - 1) >> 1], p95: v[Math.min(v.length - 1, Math.floor(.95 * v.length))], mean: v.reduce((a, b) => a + b, 0) / v.length, calls: e.calls / frames };
      }),
      frames: () => frames,
    };
  };
}
const profileRows = (picture, rows, frames) => {
  say(`# CPU per frame, ${picture} picture, ${frames} frames (inclusive ms; a nested name's time is also in its caller's): median p95 mean calls/frame`);
  for (const r of rows.filter(r => r.mean >= 0.03 || r.name.startsWith('frame') || r.name.startsWith('game')).sort((a, b) => b.mean - a.mean).slice(0, 48))
    say(`cpu ${picture.padEnd(5)} ${r.name.slice(0, 78).padEnd(78)} ${r.median.toFixed(2).padStart(6)} ${r.p95.toFixed(2).padStart(6)} ${r.mean.toFixed(2).padStart(6)} ${r.calls.toFixed(1).padStart(7)}`);
};

const median = v => { const s = v.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : NaN; };
const browser = await launchChromium({ headless: true, args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows', '--use-angle=metal'] });
const lines = [];
const say = line => { lines.push(line); console.log(line); };
try {
  const errors = [], started = Date.now();
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errors.push(e.message.slice(0, 300)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); else if (m.text().startsWith('perf ')) say('# ' + m.text()); });
  await page.addInitScript(() => { performance.setResourceTimingBufferSize(100000); window.__nativeRaf = window.requestAnimationFrame.bind(window); });
  await page.routeWebSocket(target => target.host === new URL(url).host, socket => socket.send(JSON.stringify({ type: 'connected' })));
  await page.goto(`${url}/?${cfg.query}${scene.route ? `#/street/${scene.route}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForFunction(() => window.soraCars && window.render_game_to_text && window.advanceTime && document.fonts.status === 'loaded', null, { timeout: 300000 });
  await page.evaluate(arcade => { window.advanceTime(0); if (arcade !== undefined) { window.soraCars.setTrack(arcade); window.soraCars.startPractice(); } }, scene.arcade);
  // Fail fast (the capture lock is shared): a scene that failed to prepare throws; at most 7 minutes to ready.
  await page.waitForFunction(street => {
    const s = JSON.parse(window.render_game_to_text());
    if (s.graphics.status === 'failed' || s.street?.phase === 'error') throw new Error('scene failed to prepare: ' + (s.graphics.message ?? s.street?.message ?? ''));
    return s.graphics.status === 'ready' && !s.graphics.preparing && (street ? s.mode === 'street' && s.street?.phase === 'ready' : s.mode === 'race');
  }, !!scene.route, { timeout: 420000, polling: 250 });
  if (scene.route) await page.locator('[data-action="street-start"]').click();
  await page.keyboard.down('ArrowUp');
  await page.evaluate(street => {
    for (let i = 0; i < 600; i++) {
      const s = JSON.parse(window.render_game_to_text());
      if (street ? s.street?.phase === 'driving' : s.countdown === 0 && s.tick > 0) break;
      window.advanceTime(1000 / 60);
    }
    for (let i = 0; i < 150; i++) window.advanceTime(1000 / 60);
  }, !!scene.route);
  const pictures = cfg.cpu ? cfg.cpu.split(',') : [];
  // The replay drive below also profiles Arcade, which skips the StreetPractice warm-up.
  if (pictures.length) await page.evaluate(installProfiler);
  if (pictures.length && scene.route) {
    // The game's own frame (--cpu): window.advanceTime(1/60 s) = the street game step (StreetPractice.update) and its
    // draw (presentation, the world, the handoff, speed lines, HUD), with the player holding the throttle; one block of
    // frames per picture, after it reaches ready. The live loop stops here (the frames below use the native rAF).
    const game = await page.evaluate(async ({ pictures, frames }) => {
      window.requestAnimationFrame = () => 0;
      const entry = path => performance.getEntriesByType('resource').filter(e => new URL(e.name).pathname === path).at(-1)?.name ?? path;
      const [{ getRaceWorld }, graphics, { StreetPractice }, { StreetRaceRenderer }] = await Promise.all(['/src/game/three/world.ts',
        '/src/game/three/graphics.ts', '/src/ui/street-practice.ts', '/src/game/street/renderer.ts'].map(path => import(entry(path))));
      const canvas = document.querySelector('#race-canvas'), world = getRaceWorld(canvas);
      const P = window.__perfProfilerMake(world, [[StreetPractice.prototype, 'update', 'game step: StreetPractice.update'],
        [StreetPractice.prototype, 'draw', 'game draw: StreetPractice.draw'], [StreetRaceRenderer.prototype, 'draw', 'game draw: StreetRaceRenderer.draw']]);
      const raf = () => new Promise(r => window.__nativeRaf(r));
      const ready = () => ['sceneryAsset', 'carAsset', 'understoryAsset', 'lightingAsset', 'groundAsset', 'shaderAsset'].every(key => canvas.dataset[key] === 'detailed');
      const result = {};
      for (const picture of pictures) {
        graphics.setPicture(picture);
        for (let i = 0, ok = 0; i < 4000 && (ok < 30 || i < 60); i++) { window.advanceTime(1000 / 60); ok = ready() ? ok + 1 : 0; await raf(); }
        P.set(true);
        const intervals = [];
        let last = performance.now();
        for (let i = 0; i < frames; i++) {
          P.frameStart();
          const t0 = performance.now();
          window.advanceTime(1000 / 60);
          P.add('frame: advanceTime (game step + draw)', performance.now() - t0);
          P.frameEnd();
          await raf();
          const now = performance.now(); intervals.push(now - last); last = now;
        }
        const text = JSON.parse(window.render_game_to_text());
        result[picture] = { rows: P.result(), frames: P.frames(), wrapped: P.wrapped(), kmh: (text.player?.speedMmPerTick ?? 0) * 30 * 3.6 / 1000,
          intervals: intervals.slice(1).sort((a, b) => a - b), isolated: crossOriginIsolated };
        P.set(false);
      }
      graphics.setPicture(pictures[0]);
      return result;
    }, { pictures, frames: Number(cfg.driveFrames) > 0 ? Math.min(900, Number(cfg.driveFrames)) : 600 });
    for (const [picture, r] of Object.entries(game)) {
      const iv = r.intervals;
      say(`# game frame (advanceTime 1/60 s, throttle held, ${picture}): ${r.frames} frames; player ${r.kmh.toFixed(0)} km/h at the end; rAF interval median ${iv[(iv.length - 1) >> 1]?.toFixed(1)} p95 ${iv[Math.floor(.95 * iv.length)]?.toFixed(1)} ms; ${r.wrapped} functions timed; crossOriginIsolated ${r.isolated}`);
      profileRows(`game:${picture}`, r.rows, r.frames);
    }
  }
  await page.keyboard.up('ArrowUp');
  const info = await page.evaluate(async ({ scene, step, span, rain }) => {
    window.requestAnimationFrame = () => 0; // stop the live loop; frames below use the native one
    const entry = path => performance.getEntriesByType('resource').filter(e => new URL(e.name).pathname === path).at(-1)?.name ?? path;
    const { getRaceWorld } = await import(entry('/src/game/three/world.ts'));
    const canvas = document.querySelector('#race-canvas'), world = getRaceWorld(canvas);
    if (!world) throw new Error('WebGL race renderer unavailable');
    const text = JSON.parse(window.render_game_to_text());
    let state, track, options;
    if (scene.route) {
      const [{ loadStreetRoute }, { streetPresentation }] = await Promise.all([import(entry('/src/game/street/assets.ts')), import(entry('/src/game/street/presentation.ts'))]);
      const { bundle } = await loadStreetRoute(scene.route);
      track = bundle.track;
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
        const courseMm = world.course.length * 1000;
        const shift = Math.round(scene.lap * courseMm) - state.cars[text.playerSlot].progress;
        for (const car of state.cars) car.progress += shift;
      }
      options = { playerSlot: text.playerSlot, names: text.names, controls: 1, hud: false, skins: state.cars.map(c => c.slot === text.playerSlot ? 0 : (c.slot + 1) % 6) };
    }
    const time = state.tick / 30, progress = track ? 'progressMm' : 'progress', unit = track ? 1000 : 1000;
    // Frame i: the field creeps `step` metres per frame along a triangular path of +-span metres, the clock runs at 30 Hz.
    const period = Math.max(2, Math.round(2 * span / Math.max(step, 1e-6)));
    const offset = i => { const k = i % (2 * period); return (k < period ? k : 2 * period - k) * step - span; };
    const moved = structuredClone(state);
    const draw = i => {
      const shift = offset(i) * unit;
      for (let c = 0; c < state.cars.length; c++) moved.cars[c][progress] = state.cars[c][progress] + shift;
      return track ? world.renderStreet(track, moved, options, time + i / 30) : world.renderArcade(moved, options, time + i / 30);
    };
    const ready = () => ['sceneryAsset', 'carAsset', 'understoryAsset', 'lightingAsset', 'groundAsset', 'shaderAsset'].every(key => canvas.dataset[key] === 'detailed');
    const raf = () => new Promise(r => window.__nativeRaf(r));
    let ok = 0, tries = 0;
    while (ok < 6) { draw(0); if (ready()) ok++; else ok = 0; if (++tries > 6000) throw new Error('World never became ready: ' + JSON.stringify({ ...canvas.dataset })); await new Promise(r => setTimeout(r, ok ? 0 : 50)); }
    const renderer = world.renderer, gl = renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const out2d = canvas.getContext('2d');
    // Hooks around the beauty render of the frame (the shadow pass runs inside it; probe faces are separate renders).
    const graphics = await import(entry('/src/game/three/graphics.ts'));
    const T = window.__perfT = { world, pre: [], everyRender: [], frame: 0, handle: window.__soraPixelArt, store: {}, entry,
      real: (area, values) => window.__soraReal.configure(area, values), picture: name => graphics.setPicture(name) };
    const nativeRender = renderer.render.bind(renderer);
    renderer.render = (s, c) => {
      const mainPass = s === world.scene && c === world.camera;
      const undo = [];
      for (const fn of T.everyRender) { const u = fn(s, c, mainPass); if (u) undo.push(u); }
      if (mainPass) for (const fn of T.pre) { const u = fn(); if (u) undo.push(u); }
      if (T.skipRender && T.skipRender(s, c, mainPass)) { for (let k = undo.length - 1; k >= 0; k--) undo[k](); return; }
      try { return nativeRender(s, c); } finally { for (let k = undo.length - 1; k >= 0; k--) undo[k](); }
    };
    T.main = fn => { T.pre.push(fn); };
    T.every = fn => { T.everyRender.push(fn); };
    T.hide = pred => T.main(() => { const hidden = []; world.scene.traverse(o => { if (o !== world.scene && o.visible && pred(o)) { o.visible = false; hidden.push(o); } }); return () => { for (const o of hidden) o.visible = true; }; });
    T.cfg = options => T.handle?.configure(options);
    T.lights = role => { const found = []; world.scene.traverse(o => { if (!o.isSpotLight) return; const r = Math.abs(o.distance - 12) < 0.01 ? 'shops' : Math.abs(o.angle - 0.35) < 0.01 ? 'heads' : 'lamps'; if (role === 'all' || role === r) found.push(o); }); return found; };
    T.dim = role => T.main(() => { const saved = T.lights(role).map(l => [l, l.intensity]); for (const [l] of saved) l.intensity = 0; return () => { for (const [l, v] of saved) l.intensity = v; }; });
    T.names = pattern => o => { for (let p = o; p; p = p.parent) if (pattern.test(p.name)) return true; return false; };
    const pending = [];
    const poll = () => {
      if (!ext) return;
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      for (let k = pending.length - 1; k >= 0; k--) {
        const e = pending[k];
        if (!gl.getQueryParameter(e.q, gl.QUERY_RESULT_AVAILABLE)) continue;
        if (!disjoint) e.frame.gpu = gl.getQueryParameter(e.q, gl.QUERY_RESULT) / 1e6;
        gl.deleteQuery(e.q); pending.splice(k, 1);
      }
    };
    renderer.info.autoReset = false;
    const run = async (toggle, frames, warm, block = 1) => {
      const fn = code => code ? new Function('world', 'T', code) : () => {};
      const a = fn(toggle.a), b = fn(toggle.b);
      const baseline = window.__soraReal?.options?.() ?? {};
      const restore = () => { for (const [area, values] of Object.entries(baseline)) window.__soraReal.configure(area, values); };
      if (toggle.setup) await new (Object.getPrototypeOf(async function () {}).constructor)('world', 'T', toggle.setup)(world, T);
      const records = [];
      for (let i = -warm; i < frames; i++) {
        // a b b a a b b a ...: every adjacent pair still differs, and each state lands on even and odd frames alike (the
        // reflection probe runs a 10-frame cycle, so plain alternation tied a state to the same cube faces: the null
        // toggle then read 1.15 ms [0.25, 2.61]).
        // --block N holds each state for N frames, for options that reallocate targets; the first four settle unrecorded.
        const turn = Math.floor((i + 4000 * block) / block) & 3, settling = block > 1 && (i + 4000 * block) % block < 4;
        const variant = turn === 1 || turn === 2;
        T.pre.length = 0; T.everyRender.length = 0; T.skipRender = null;
        restore();
        (variant ? b : a)(world, T);
        poll();
        renderer.info.reset();
        const q = ext ? gl.createQuery() : null;
        if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        const t0 = performance.now();
        const source = draw(T.frame++);
        out2d.drawImage(source, 0, 0, canvas.width, canvas.height);
        const cpu = performance.now() - t0;
        if (q) gl.endQuery(ext.TIME_ELAPSED_EXT);
        const frame = { state: variant ? 'b' : 'a', cpu, gpu: null, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, ready: ready() };
        if (q && !settling) pending.push({ q, frame }); else if (q) gl.deleteQuery(q);
        if (settling) frame.cpu = null;
        if (i >= 0) records.push(frame);
        await raf();
        // A variant that needs new programs: wait out the world's (and three's) compilation without recording.
        if (!frame.ready) { let n = 0; while (!ready() && n++ < 2000) { draw(T.frame); await new Promise(r => setTimeout(r, 50)); } }
      }
      T.pre.length = 0; T.everyRender.length = 0; T.skipRender = null; restore();
      for (let n = 0; n < 240 && pending.length; n++) { await raf(); poll(); }
      return records;
    };
    window.__perfRun = run;
    // The moving replay: the field drives from the scene's lap to `toLap` at `metresPerFrame` (60 Hz frames).
    window.__perfDrive = async (toLap, metresPerFrame, maxFrames) => {
      const lapLength = track ? track.lengthMm / 1000 : world.course.length;
      const startLap = scene.lap ?? state.cars[text.playerSlot][progress] / (lapLength * 1000);
      const distance = (toLap - startLap) * lapLength;
      // At most maxFrames: a longer drive goes faster (reported).
      metresPerFrame = Math.max(metresPerFrame, Math.abs(distance) / maxFrames);
      const frames = Math.max(1, Math.round(Math.abs(distance) / metresPerFrame));
      const records = [];
      let last = performance.now();
      for (let i = 0; i < frames; i++) {
        const shift = Math.sign(distance) * i * metresPerFrame * 1000;
        for (let c = 0; c < state.cars.length; c++) moved.cars[c][progress] = state.cars[c][progress] + shift;
        poll();
        const q = ext ? gl.createQuery() : null;
        if (q) gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        const P = window.__perfProfiler;
        P?.frameStart();
        const t0 = performance.now();
        const source = track ? world.renderStreet(track, moved, options, time + i / 60)
          : world.renderArcade(moved, options, time + i / 60);
        out2d.drawImage(source, 0, 0, canvas.width, canvas.height);
        const cpu = performance.now() - t0;
        P?.add(track ? 'frame: renderStreet + handoff' : 'frame: renderArcade + handoff', cpu);
        P?.frameEnd();
        window.__perfAfterFrame?.();
        if (q) gl.endQuery(ext.TIME_ELAPSED_EXT);
        const frame = { i, lap: startLap + shift / (lapLength * 1000), cpu, gpu: null, interval: 0, scale: canvas.dataset.realScale ?? null };
        if (q) pending.push({ q, frame });
        records.push(frame);
        await raf();
        const now = performance.now(); frame.interval = now - last; last = now;
      }
      for (let n = 0; n < 240 && pending.length; n++) { await raf(); poll(); }
      return { records, kmh: metresPerFrame * 60 * 3.6, metres: Math.abs(distance) };
    };
    const census = world.scene.children.map(o => { let meshes = 0, tris = 0; o.traverse(m => { if (!m.isMesh && !m.isPoints) return; meshes++; const g = m.geometry; const n = g?.index ? g.index.count : g?.attributes?.position?.count ?? 0; tris += Math.floor(n / 3) * (m.isInstancedMesh ? m.count : m.isBatchedMesh ? 1 : 1); }); return { name: o.name || o.type, type: o.type, visible: o.visible, meshes, tris }; });
    return { art: window.__soraPixelArt?.grid?.() ?? null, timer: !!ext, period, census, real: window.__soraReal?.options?.() ?? null,
      gpu: (() => { const d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown'; })(),
      lights: T.lights('all').map(l => ({ role: Math.abs(l.distance - 12) < 0.01 ? 'shop' : Math.abs(l.angle - 0.35) < 0.01 ? 'head' : 'lamp', intensity: +l.intensity.toFixed(1) })) };
  }, { scene, step: Number(cfg.step), span: Number(cfg.span), rain: Number(cfg.rain) });
  say(`# ${sceneId} ${width}x${height} ${cfg.query}; ${info.gpu}`);
  say(`# real options: ${JSON.stringify(info.real?.pipeline ?? null)}`);
  say(`# step ${cfg.step} m/frame over +-${cfg.span} m; frames per toggle ${cfg.frames}; load ready after ${Math.round((Date.now() - started) / 1000)} s; timer ${info.timer}`);
  say(`# spot lights now: ${info.lights.map(l => `${l.role}:${l.intensity}`).join(' ')}`);
  if (cfg.census !== '0') { const groups = new Map(); for (const o of info.census) { const key = o.name.replace(/\d+/g, '#'); const g = groups.get(key) ?? { n: 0, visible: 0, meshes: 0, tris: 0 }; g.n++; g.visible += o.visible ? 1 : 0; g.meshes += o.meshes; g.tris += o.tris; groups.set(key, g); }
    say('# scene children (name, count, visible, meshes, nominal triangles):'); for (const [key, g] of [...groups].sort((x, y) => y[1].tris - x[1].tris).slice(0, 60)) say(`#   ${key.slice(0, 60).padEnd(60)} x${g.n} vis ${g.visible} meshes ${g.meshes} tris ${g.tris}`); }
  say('toggle                 base GPU ms   variant GPU ms   paired saving (a-b) ms [95% bootstrap]      % of base   n pairs   CPU a-b ms [95%]        draws a/b      tris a/b');
  const results = {};
  // The condition every toggle starts from and is returned to: --pre, else the toggle file's __pre (the round-23 file
  // sets the 7b75fd5f frame: the speedups off), else nothing.
  const pre = cfg.pre || all.__pre || '';
  if (pre) say(`# condition before each toggle: ${pre}`);
  for (const name of names) {
    if (pre) await page.evaluate(code => new Function('world', 'T', code)(window.__perfT.world, window.__perfT), pre);
    const frames = await page.evaluate(([toggle, frames, warm, block]) => window.__perfRun(toggle, frames, warm, block), [all[name], Number(cfg.frames), Number(cfg.warm), block]);
    const paired = key => {
      const diffs = [];
      // Blocks pair frame for frame: the k-th of one state with the k-th of the next.
      if (block > 1) for (let i = 0; i + block < frames.length; i++) {
        const p = frames[i], c = frames[i + block];
        if (Math.floor(i / block) % 2 || p.state === c.state || !Number.isFinite(p[key]) || !Number.isFinite(c[key])) continue;
        diffs.push(c.state === 'b' ? p[key] - c[key] : c[key] - p[key]);
      } else for (let i = 1; i < frames.length; i++) {
        const p = frames[i - 1], c = frames[i];
        if (p.state === c.state || !Number.isFinite(p[key]) || !Number.isFinite(c[key])) continue;
        diffs.push(c.state === 'b' ? p[key] - c[key] : c[key] - p[key]);
        i++; // disjoint pairs: (a b) (b a) (a b) ...
      }
      const boot = [];
      for (let k = 0; k < 2000; k++) { const sample = new Array(diffs.length); for (let j = 0; j < diffs.length; j++) sample[j] = diffs[Math.floor(Math.random() * diffs.length)]; boot.push(median(sample)); }
      boot.sort((x, y) => x - y);
      return { n: diffs.length, median: median(diffs), lo: boot[49], hi: boot[1949] };
    };
    const of = (state, key) => median(frames.filter(f => f.state === state).map(f => f[key]).filter(Number.isFinite));
    const gpu = paired('gpu'), cpu = paired('cpu'), baseGpu = of('a', 'gpu'), variantGpu = of('b', 'gpu');
    results[name] = { gpu, cpu, baseGpu, variantGpu, baseCpu: of('a', 'cpu'), variantCpu: of('b', 'cpu'), calls: [of('a', 'calls'), of('b', 'calls')], tris: [of('a', 'tris'), of('b', 'tris')], note: all[name].note ?? '' };
    say(`${name.padEnd(22)} ${baseGpu.toFixed(2).padStart(11)} ${variantGpu.toFixed(2).padStart(16)}   ${gpu.median.toFixed(2).padStart(7)} [${gpu.lo?.toFixed(2)}, ${gpu.hi?.toFixed(2)}]`.padEnd(88)
      + `${(100 * gpu.median / baseGpu).toFixed(1).padStart(6)}%  ${String(gpu.n).padStart(7)}   ${cpu.median.toFixed(2).padStart(6)} [${cpu.lo?.toFixed(2)}, ${cpu.hi?.toFixed(2)}]`.padEnd(48)
      + `  ${of('a', 'calls')}/${of('b', 'calls')}  ${(of('a', 'tris') / 1e6).toFixed(2)}M/${(of('b', 'tris') / 1e6).toFixed(2)}M`);
    await writeFile(`${out}/${tag}-${name}-frames.json`, JSON.stringify(frames));
  }
  const ab = cfg.cpuBefore || cfg.cpuAfter;
  const drives = !cfg.drive ? [] : !pictures.length ? [''] : !ab ? pictures
    : pictures.flatMap((picture, k) => k % 2 ? [`${picture}:after`, `${picture}:before`] : [`${picture}:before`, `${picture}:after`]);
  if (cfg.drive && pictures.length) await page.evaluate(() => { if (!window.__perfProfiler) window.__perfProfilerMake(window.__perfT.world); });
  for (const label of drives) {
    const [picture, condition] = label.split(':');
    const [toLap, kmh] = cfg.drive.split(':').map(Number);
    if (pre) await page.evaluate(code => new Function('world', 'T', code)(window.__perfT.world, window.__perfT), pre);
    let cdp = null;
    if (picture) {
      // Switch picture and draw it (unrecorded, up to its readiness), then time the drive's phases and sample its stacks.
      await page.evaluate(name => window.__perfT.picture(name), picture);
      const code = condition === 'before' ? cfg.cpuBefore : condition === 'after' ? cfg.cpuAfter : '';
      if (code) await page.evaluate(code => new Function('world', 'T', code)(window.__perfT.world, window.__perfT), code);
      await page.evaluate(() => window.__perfRun({ a: '', b: '' }, 40, 20));
      await page.evaluate(() => window.__perfProfiler.set(true));
      cdp = await page.context().newCDPSession(page);
      await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start');
    }
    const drive = await page.evaluate(([to, mpf, n]) => window.__perfDrive(to, mpf, n), [toLap, kmh / 3.6 / 60, Number(cfg.driveFrames)]);
    const frames = drive.records;
    let sampled = null;
    if (picture) {
      sampled = (await cdp.send('Profiler.stop')).profile;
      await cdp.detach();
    }
    const pct = (v, q) => { const s = v.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN; };
    const line = (label, list) => {
      const gpu = list.map(f => f.gpu), interval = list.slice(1).map(f => f.interval), cpu = list.map(f => f.cpu);
      const over = gpu.filter(g => g > 1000 / 60).length / Math.max(1, gpu.filter(Number.isFinite).length);
      say(`${label.padEnd(26)} frames ${String(list.length).padStart(5)}  GPU median ${pct(gpu, .5).toFixed(2)} p95 ${pct(gpu, .95).toFixed(2)} max ${pct(gpu, 1).toFixed(2)} ms`
        + ` (${(100 * over).toFixed(1)}% over 16.7)  interval median ${pct(interval, .5).toFixed(1)} p95 ${pct(interval, .95).toFixed(1)} ms  CPU median ${pct(cpu, .5).toFixed(2)} p95 ${pct(cpu, .95).toFixed(2)} ms`);
    };
    say(`# moving replay ${frames[0].lap} -> ${toLap}${label ? ` (${label})` : ''}: ${drive.metres.toFixed(0)} m at ${drive.kmh.toFixed(0)} km/h (${frames.length} frames at 60 Hz steps; at most ${cfg.driveFrames})`);
    line('whole drive', frames);
    for (let k = 0; k < 3; k++) {
      const part = frames.slice(Math.floor(k * frames.length / 3), Math.floor((k + 1) * frames.length / 3));
      if (part.length) line(`lap ${part[0].lap.toFixed(2)}-${part.at(-1).lap.toFixed(2)}`, part);
    }
    await writeFile(`${out}/${tag}-drive${label ? '-' + label.replace(':', '-') : ''}-frames.json`, JSON.stringify(frames));
    if (picture) {
      const { rows, n } = await page.evaluate(() => { const P = window.__perfProfiler, r = { rows: P.result(), n: P.frames() }; P.set(false); return r; });
      profileRows(`drive:${label}`, rows, n);
      // Self time by function from the sampled stacks (idle and GC included in the total).
      const dt = sampled.timeDeltas ?? [], self = new Map(), byId = new Map(sampled.nodes.map(node => [node.id, node]));
      sampled.samples.forEach((id, i) => { const f = byId.get(id).callFrame; const key = `${f.functionName || '(anonymous)'} ${f.url.replace(/^.*\/(src|node_modules)\//, '$1/').replace(/\?.*$/, '')}:${f.lineNumber + 1}`; self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0) / 1000); });
      say(`# sampled self time per frame, drive:${label} (top 30; ${frames.length} frames; includes idle and GC):`);
      for (const [key, ms] of [...self].sort((x, y) => y[1] - x[1]).slice(0, 30)) say(`self ${label.padEnd(12)} ${(ms / frames.length).toFixed(3).padStart(7)} ms/frame  ${key.slice(0, 140)}`);
    }
  }
  if (cfg.matrices && cfg.drive) {
    // Rigid-subtree census over the same drive (the picture of --query; the census itself costs, so no timing above).
    const [toLap, kmh] = cfg.drive.split(':').map(Number);
    const rows = await page.evaluate(async ([to, mpf, n]) => {
      const world = window.__perfT.world, scene = world.scene, rigid = world.rigidScenery;
      const stats = new Map(), local = new Map(), rootWorld = new Map();
      let frame = 0;
      window.__perfAfterFrame = () => {
        frame++;
        for (const root of scene.children) {
          let s = stats.get(root);
          if (!s) stats.set(root, s = { name: root.name || root.type, type: root.type, rigid: rigid.has(root), autoUpdate: root.matrixAutoUpdate, frames: 0, ms: 0, count: 0, changed: 0, added: 0, moved: 0, first: frame });
          s.frames++;
          const t = performance.now(); root.updateMatrixWorld(true); s.ms += performance.now() - t;
          const was = rootWorld.get(root), now = root.matrixWorld.elements;
          if (was && was.some((v, k) => v !== now[k])) s.moved++;
          rootWorld.set(root, Float64Array.from(now));
          let changed = false, added = false, count = 0;
          root.traverse(o => {
            if (o === root) return;
            count++;
            const e = o.matrix.elements, m = local.get(o);
            if (!m) { local.set(o, Float64Array.from(e)); if (s.frames > 1) added = true; return; }
            for (let k = 0; k < 16; k++) if (m[k] !== e[k]) { changed = true; m.set(e); break; }
          });
          s.count = Math.max(s.count, count);
          if (changed) s.changed++;
          if (added) s.added++;
        }
      };
      try { await window.__perfDrive(to, mpf, n); } finally { window.__perfAfterFrame = null; }
      return [...stats.values()].map(s => ({ ...s, ms: s.ms / s.frames }));
    }, [toLap, kmh / 3.6 / 60, Number(cfg.matrices) > 1 ? Number(cfg.matrices) : 600]);
    say(`# matrix census per scene child over the drive (full updateMatrixWorld ms/frame; frames with a descendant's local change, new descendants, the child moved):`);
    for (const r of rows.sort((a, b) => b.ms - a.ms).slice(0, 60))
      say(`matrices ${r.name.slice(0, 44).padEnd(44)} ${r.type.padEnd(14)} ${r.rigid ? 'rigid' : '     '} desc ${String(r.count).padStart(6)} ms ${r.ms.toFixed(3).padStart(6)}  local ${String(r.changed).padStart(4)}  added ${String(r.added).padStart(4)}  moved ${String(r.moved).padStart(4)}  of ${r.frames}`);
    const total = rows.reduce((a, r) => a + r.ms, 0), still = rows.filter(r => !r.rigid && r.changed === 0 && r.added === 0);
    say(`# full update of every child ${total.toFixed(2)} ms/frame; children never changing below the root (not rigid yet): ${still.length}, ${still.reduce((a, r) => a + r.ms, 0).toFixed(2)} ms/frame`);
  }
  if (cfg.uploads !== '0') {
    // Buffer and texture uploads per frame, by the object being drawn when they happen (plain frames, the condition above).
    if (pre) await page.evaluate(code => new Function('world', 'T', code)(window.__perfT.world, window.__perfT), pre);
    const report = await page.evaluate(async n => {
      const T = window.__perfT, world = T.world, renderer = world.renderer, proto = WebGL2RenderingContext.prototype;
      const tally = new Map(); let current = '(outside a draw)';
      const add = (kind, bytes) => { const key = `${kind} | ${current}`; const e = tally.get(key) ?? { calls: 0, bytes: 0 }; e.calls++; e.bytes += bytes; tally.set(key, e); };
      const size = v => v == null ? 0 : typeof v === 'number' ? v : v.byteLength ?? 0;
      const saved = {};
      for (const name of ['bufferData', 'bufferSubData']) { saved[name] = proto[name]; proto[name] = function (...a) { add(name, name === 'bufferSubData' && a.length >= 5 ? (a[4] || size(a[2]) - (a[3] || 0)) * (a[2]?.BYTES_PER_ELEMENT ?? 1) : size(a[1] ?? a[2])); return saved[name].apply(this, a); }; }
      for (const name of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D']) { saved[name] = proto[name]; proto[name] = function (...a) { const data = a[a.length - 1]; add(name, size(data) || (data && data.width ? data.width * data.height * 4 : 0)); return saved[name].apply(this, a); }; }
      const direct = renderer.renderBufferDirect;
      renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
        let name = object.name || object.type; for (let p = object.parent, d = 0; p && d < 3; p = p.parent, d++) if (p.name) { name = `${p.name} > ${name}`; break; }
        current = `${name} [${material.name || material.type}]`;
        try { return direct.call(this, camera, scene, geometry, material, object, group); } finally { current = '(outside a draw)'; }
      };
      await window.__perfRun({ a: '', b: '' }, n, 0);
      renderer.renderBufferDirect = direct; for (const name of Object.keys(saved)) proto[name] = saved[name];
      return [...tally].map(([key, e]) => ({ key, ...e }));
    }, Number(cfg.uploads) > 1 ? Number(cfg.uploads) : 120);
    const n = Number(cfg.uploads) > 1 ? Number(cfg.uploads) : 120;
    say(`# uploads over ${n} plain frames (bytes and calls per frame, by the draw that triggered them):`);
    for (const e of report.sort((x, y) => y.bytes - x.bytes).slice(0, 30)) say(`upload ${(e.bytes / n / 1024).toFixed(1).padStart(9)} KiB/frame ${(e.calls / n).toFixed(2).padStart(7)} calls/frame  ${e.key.slice(0, 150)}`);
  }
  if (cfg.profile !== '0') {
    // Main-thread profile of plain frames (the condition above), aggregated by function: self time per drawn frame.
    if (pre) await page.evaluate(code => new Function('world', 'T', code)(window.__perfT.world, window.__perfT), pre);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
    await cdp.send('Profiler.start');
    const n = Number(cfg.profile) > 1 ? Number(cfg.profile) : 240;
    const frames = await page.evaluate(([toggle, frames]) => window.__perfRun(toggle, frames, 0), [{ a: '', b: '' }, n]);
    const { profile } = await cdp.send('Profiler.stop');
    const dt = profile.timeDeltas ?? [], self = new Map(), byId = new Map(profile.nodes.map(node => [node.id, node]));
    profile.samples.forEach((id, i) => { const node = byId.get(id), f = node.callFrame; const key = `${f.functionName || '(anonymous)'} ${f.url.replace(/^.*\/(src|node_modules)\//, '$1/').replace(/\?.*$/, '')}:${f.lineNumber + 1}`; self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0) / 1000); });
    const total = [...self.values()].reduce((x, y) => x + y, 0), cpu = median(frames.map(f => f.cpu));
    say(`# CPU profile over ${n} frames: draw() median ${cpu.toFixed(2)} ms per frame; sampled ${(total / n).toFixed(2)} ms per frame in all (idle and GC included)`);
    for (const [key, ms] of [...self].sort((x, y) => y[1] - x[1]).slice(0, 40)) say(`cpu ${(ms / n).toFixed(3).padStart(8)} ms/frame ${(100 * ms / total).toFixed(1).padStart(5)}%  ${key}`);
  }
  say(`# errors: ${errors.length ? errors.slice(0, 6).join(' | ') : 'none'}; total ${Math.round((Date.now() - started) / 1000)} s`);
  await writeFile(`${out}/${tag}${names.length ? '-' + names.slice(0, 3).join('+') : ''}${names.length > 3 ? '+more' : ''}.txt`, lines.join('\n') + '\n');
  await writeFile(`${out}/${tag}${names.length ? '-' + names.slice(0, 3).join('+') : ''}${names.length > 3 ? '+more' : ''}.json`, JSON.stringify({ scene: sceneId, info, results }, null, 1));
} finally { await browser.close(); }
