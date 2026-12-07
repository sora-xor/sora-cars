#!/usr/bin/env node
// real-picture-switch.mjs: browser proofs for the race picture's choice (round 26 PIPELINE, Codex review #2 and #3).
//
// --mode switch  [--start real] [--to pixel,real,clean]: loads the street scene with ?picture=<start>, captures the
//   frozen frame, then for each picture in --to switches in the same page (graphics.ts setPicture, as Settings does) and
//   captures again: <scene>-<start>-fresh.png, <scene>-<step>-<picture>-switched.png. Compare those with a fresh load of
//   each destination (another run with --start <picture> --to '').
// --mode mask --masks half,none [--start real]: hides float colour-buffer extensions from WebGL before the page runs
//   ("half": EXT_color_buffer_float hidden, EXT_color_buffer_half_float kept; "none": both hidden; "full": nothing),
//   then drives the street race and reports which picture the race draws, the renderer, GL errors left after the
//   frames, and the frame's mean level and black share (a screenshot of the race canvas is saved).
//
// --mode startup --urls base=http://...,next=http://... --pictures pixel,clean: per picture, fresh loads of each build in
//   ABBA order; reports the time from navigation to the race scene's readiness, and after the frozen capture the WebGL
//   programs, draw calls, triangles, geometries and textures (Codex review #11: pixel and clean pay nothing for real).
//
// node scripts/real-picture-switch.mjs --url http://127.0.0.1:5231 --out output/r26/pipeline/switch --scene tokyo:0:0.95
//   [--size 1672x941] [--mode switch|mask|startup] [--start real] [--to pixel,real,clean] [--masks half,none]
//   [--urls name=url,...] [--pictures pixel,clean]
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { launchChromium } from './lib/browser-launch.mjs';

const { PNG } = createRequire(import.meta.url)('pngjs');
const cfg = { url: 'http://127.0.0.1:5231', out: 'output/r26/pipeline/switch', scene: 'tokyo:0:0.95', size: '1672x941', mode: 'switch',
  start: 'real', to: 'pixel,real,clean', masks: 'half,none', urls: '', pictures: 'pixel,clean', raw: '', views: '' };
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i].replace(/^--/, '');
  if (!(key in cfg) || process.argv[i + 1] === undefined) throw new Error(`Unknown or incomplete option ${process.argv[i]}`);
  cfg[key] = process.argv[i + 1];
}
const [width, height] = cfg.size.split('x').map(Number);
const [head, chapter, lap] = cfg.scene.split(':');
const scene = { route: head === 'tokyo' ? 'tokyo-1986' : head, chapter: +chapter, lap: +lap };
const tag = cfg.scene.replace(/[^a-z0-9_-]/gi, '_');
const out = resolve(cfg.out);
let url = cfg.url.replace(/\/$/, '');
await mkdir(out, { recursive: true });

const MASKS = { full: [], half: ['EXT_color_buffer_float'], none: ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'] };

async function openRace(browser, picture, mask) {
  const errors = [];
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => performance.setResourceTimingBufferSize(100000));
  if (mask.length) await page.addInitScript(hidden => {
    const hide = new Set(hidden);
    for (const proto of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) {
      const get = proto.getExtension, list = proto.getSupportedExtensions;
      proto.getExtension = function (name) { return hide.has(name) ? null : get.call(this, name); };
      proto.getSupportedExtensions = function () { return (list.call(this) ?? []).filter(name => !hide.has(name)); };
    }
  }, mask);
  await page.routeWebSocket(target => target.host === new URL(url).host, socket => socket.send(JSON.stringify({ type: 'connected' })));
  await page.goto(`${url}/?picture=${picture}#/street/${scene.route}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForFunction(() => window.soraCars && window.render_game_to_text && window.advanceTime && document.fonts.status === 'loaded',
    null, { timeout: 600000 });
  await page.evaluate(() => window.advanceTime(0));
  const status = await page.waitForFunction(() => {
    const s = JSON.parse(window.render_game_to_text());
    if (s.graphics.status === 'failed' || s.street?.phase === 'error') return { status: 'failed', message: s.graphics.message ?? s.street?.message ?? '' };
    return s.graphics.status === 'ready' && !s.graphics.preparing && s.mode === 'street' && s.street?.phase === 'ready' ? { status: 'ready' } : null;
  }, null, { timeout: 420000, polling: 250 }).then(handle => handle.jsonValue());
  return { page, errors, status };
}

async function drive(page) {
  await page.locator('[data-action="street-start"]').click();
  await page.keyboard.down('ArrowUp');
  await page.evaluate(() => {
    for (let i = 0; i < 600; i++) { if (JSON.parse(window.render_game_to_text()).street?.phase === 'driving') break; window.advanceTime(1000 / 60); }
    for (let i = 0; i < 150; i++) window.advanceTime(1000 / 60);
  });
  await page.keyboard.up('ArrowUp');
}

/** Freezes the scene state (as tmp/pixel-art/shots.mjs) and installs window.__switch.capture(picture?). */
async function freeze(page) {
  await page.evaluate(async ([scene, raw, views]) => {
    window.requestAnimationFrame = () => 0;
    // Materials whose uniforms the digest also keeps in full (--raw <regexp on the material name>).
    window.__switchRaw = raw ? new RegExp(raw) : null;
    window.__switchViews = views ? views.split(',') : null;
    const entry = path => performance.getEntriesByType('resource').filter(e => new URL(e.name).pathname === path).at(-1)?.name ?? path;
    const [{ getRaceWorld }, graphics, { loadStreetRoute }, { streetPresentation }] = await Promise.all([
      import(entry('/src/game/three/world.ts')), import(entry('/src/game/three/graphics.ts')),
      import(entry('/src/game/street/assets.ts')), import(entry('/src/game/street/presentation.ts'))]);
    const canvas = document.querySelector('#race-canvas');
    const text = JSON.parse(window.render_game_to_text());
    const { bundle } = await loadStreetRoute(scene.route);
    const track = bundle.track, state = structuredClone(text.street.fullStreetState);
    const shift = Math.round(scene.lap * track.lengthMm) - state.cars[text.playerSlot].progressMm;
    for (const car of state.cars) car.progressMm += shift;
    let tick = 0;
    while (tick < 20000 && streetPresentation(track, tick).dawn < scene.chapter) tick += 3;
    state.tick = tick;
    const options = { playerSlot: text.playerSlot, names: text.names, controls: 1, hud: false, objects: bundle.objects, rain: 0 };
    const time = state.tick / 30;
    const ready = () => ['sceneryAsset', 'carAsset', 'understoryAsset', 'lightingAsset', 'groundAsset', 'shaderAsset'].every(key => canvas.dataset[key] === 'detailed');
    // Each draw asks for the canvas's world: after a picture change across real / not real that is a fresh one.
    const draw = () => getRaceWorld(canvas).renderStreet(track, state, options, time);
    window.__switch = {
      async capture(picture) {
        // 'rebuild': a fresh world of the same picture (the null for a switch: a new world's own start-up history).
        if (picture === 'rebuild') { const current = getRaceWorld(canvas); current.realPicture = !current.realPicture; }
        else if (picture) graphics.setPicture(picture);
        let ok = 0, tries = 0, waits = 0;
        const t0 = performance.now();
        while (ok < 6) {
          draw();
          if (ready()) ok++; else { ok = 0; waits++; }
          if (++tries > 8000) throw new Error('World never became ready: ' + JSON.stringify({ ...canvas.dataset }));
          await new Promise(r => setTimeout(r, ok ? 0 : 50));
        }
        // The chase camera's eased envelopes start from rest in every world: a fresh page's world carries the live
        // race's (from before the freeze), a switched one starts new; reset, the first frozen draw sets both alike.
        Object.assign(getRaceWorld(canvas), { speedEnvelope: 0, boostEnvelope: 0, lastProgress: NaN });
        for (let i = 0; i < 24; i++) draw();
        window.__soraPixelArt?.resetHistory?.();
        for (let i = 0; i < 7; i++) draw();
        const world = getRaceWorld(canvas);
        // One whole frame's draw calls and triangles (three resets them per render call by default).
        const info = world.renderer.info;
        info.autoReset = false; info.reset();
        try { world.renderStreet(track, state, options, time); } finally { info.autoReset = true; }
        const calls = info.render.calls, triangles = info.render.triangles;
        // Materials of this world carrying a real-picture decoration (in a pixel or clean world: a leak from a real one).
        const decorated = new Map();
        world.scene.traverse(object => {
          for (const material of [object.material ?? []].flat()) {
            const key = typeof material.customProgramCacheKey === 'function' ? String(material.customProgramCacheKey()) : '';
            const marks = key.match(/sora-real[a-z0-9-]*|real3|-real\b/g);
            if (marks) decorated.set(`${material.type} ${material.name || '(unnamed)'}`, [...new Set(marks)].join(' '));
          }
        });
        // Every material's program key and live uniform values (a digest per material, for diffing a switched world
        // against a fresh load of the same picture: shared state left behind shows up here).
        const hash = text => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };
        const valueText = value => {
          if (value === null || value === undefined) return String(value);
          if (typeof value === 'number') return value.toFixed(5);
          if (typeof value === 'boolean' || typeof value === 'string') return String(value);
          if (value.isTexture) {
            const image = value.image ?? {}, data = image.data;
            let sample = '';
            if (data && data.length && data.length < 4e6) { let h = 0; for (let i = 0; i < data.length; i += 7) h = (h * 31 + Math.round(data[i] * 1000)) | 0; sample = String(h); }
            return `tex(${value.name},${value.wrapS},${value.wrapT},${value.minFilter},${value.magFilter},${value.colorSpace},${image.width}x${image.height},${sample},${value.isRenderTargetTexture ? 'rt' : ''})`;
          }
          if (value.isColor) return `c(${value.r.toFixed(5)},${value.g.toFixed(5)},${value.b.toFixed(5)})`;
          if (Array.isArray(value)) return `[${value.map(valueText).join(',')}]`;
          if (value.elements) return `m(${Array.from(value.elements, v => v.toFixed(4)).join(',')})`;
          if ('x' in value && 'y' in value) return `v(${['x', 'y', 'z', 'w'].filter(k => k in value).map(k => value[k].toFixed(5)).join(',')})`;
          if (ArrayBuffer.isView(value)) return `a(${hash(Array.from(value.slice(0, 4096), v => v.toFixed(4)).join(','))})`;
          return `o(${hash(JSON.stringify(Object.keys(value)))})`;
        };
        const digests = new Map();
        world.scene.traverse(object => {
          for (const material of [object.material ?? []].flat()) {
            if (digests.has(material)) continue;
            const props = world.renderer.properties.get(material), uniforms = props.uniforms ?? {};
            const key = typeof material.customProgramCacheKey === 'function' ? String(material.customProgramCacheKey()) : '';
            const parts = Object.keys(uniforms).sort().map(name => `${name}=${valueText(uniforms[name]?.value)}`);
            const own = ['color', 'emissive', 'roughness', 'metalness', 'envMapIntensity', 'opacity', 'alphaTest', 'transparent', 'visible', 'side']
              .map(name => `${name}=${valueText(material[name])}`);
            const raw = window.__switchRaw && window.__switchRaw.test(material.name) ? parts : undefined;
            digests.set(material, { name: `${material.type} ${material.name || '(unnamed)'}`, key: hash(key), keyText: raw ? key : undefined, uniforms: hash(parts.join(';')), raw,
              own: hash(own.join(';')), parts: Object.fromEntries(parts.map(part => [part.slice(0, part.indexOf('=')), hash(part)])) });
          }
        });
        // The pixel-art pass's intermediate views of this frame (--views <names>), art resolution, for locating a difference.
        const inspected = window.__switchViews && canvas.dataset.renderStyle === 'pixel-art'
          ? window.__soraPixelArt?.inspectViews?.(window.__switchViews) ?? null : null;
        const views = inspected ? { width: inspected.width, height: inspected.height,
          data: Object.fromEntries(Object.entries(inspected.views).map(([name, rows]) => [name, btoa(Array.from(rows, c => String.fromCharCode(c)).join(''))])) } : null;
        return { url: world.canvas.toDataURL('image/png'), views, waits, settleMs: Math.round(performance.now() - t0),
          materials: [...digests.values()],
          pixelOptions: window.__soraPixelArt?.options?.() ?? null, realOptions: window.__soraReal?.options?.() ?? null,
          realDecorated: [...decorated].map(([name, marks]) => `${name}: ${marks}`).sort(),
          programs: info.programs?.length ?? null, calls, triangles,
          programNames: (info.programs ?? []).map(program => program.name).sort(),
          geometries: info.memory.geometries, textures: info.memory.textures,
          picture: graphics.racePicture?.() ?? graphics.getPicture(), chosen: graphics.getPicture(), style: canvas.dataset.renderStyle, drawable: canvas.dataset.drawablePictures };
      },
    };
  }, [scene, cfg.raw, cfg.views]);
}

function stats(png) {
  let sum = 0, black = 0;
  for (let i = 0; i < png.data.length; i += 4) {
    const l = (png.data[i] + png.data[i + 1] + png.data[i + 2]) / 3;
    sum += l; if (l < 4) black++;
  }
  const n = png.data.length / 4;
  return { mean: +(sum / n).toFixed(1), blackShare: +(black / n).toFixed(3) };
}

const browser = await launchChromium({ headless: true });
let failed = false;
try {
  if (cfg.mode === 'startup') {
    const builds = cfg.urls.split(',').map(entry => { const at = entry.indexOf('='); return { name: entry.slice(0, at), url: entry.slice(at + 1).replace(/\/$/, '') }; });
    for (const picture of cfg.pictures.split(',')) {
      const order = [...builds, ...builds.slice().reverse()];
      for (const [k, build] of order.entries()) {
        url = build.url;
        const t0 = Date.now();
        const { page, errors, status } = await openRace(browser, picture, []);
        try {
          const readyMs = Date.now() - t0;
          if (status.status !== 'ready') throw new Error(`${build.name} ${picture}: ${status.message}`);
          await drive(page);
          await freeze(page);
          const shot = await page.evaluate(() => window.__switch.capture(null));
          const name = `${tag}-startup-${picture}-${build.name}-${k}.png`;
          await writeFile(`${out}/${name}`, Buffer.from(shot.url.split(',')[1], 'base64'));
          const { url: _, views: _views, ...rest } = shot;
          console.log(JSON.stringify({ build: build.name, picture, readyMs, ...rest, file: name, errors: errors.slice(0, 4) }));
        } finally { await page.close(); }
      }
    }
  } else if (cfg.mode === 'switch') {
    const t0 = Date.now();
    const { page, errors, status } = await openRace(browser, cfg.start, []);
    try {
      if (status.status !== 'ready') throw new Error(`scene failed: ${status.message}`);
      await drive(page);
      await freeze(page);
      const steps = [null, ...cfg.to.split(',').filter(Boolean)];
      for (const [i, picture] of steps.entries()) {
        const shot = await page.evaluate(picture => window.__switch.capture(picture), picture);
        const name = picture === null ? `${tag}-${cfg.start}-fresh.png` : `${tag}-${i}-${picture}-switched.png`;
        await writeFile(`${out}/${name}`, Buffer.from(shot.url.split(',')[1], 'base64'));
        await writeFile(`${out}/${name.replace(/\.png$/, '.materials.json')}`, JSON.stringify({ materials: shot.materials, pixelOptions: shot.pixelOptions, realOptions: shot.realOptions }));
        for (const [view, data] of Object.entries(shot.views?.data ?? {})) {
          const png = new PNG({ width: shot.views.width, height: shot.views.height }), rows = Buffer.from(data, 'base64');
          // Rows come from the top.
          rows.copy(png.data, 0, 0, Math.min(rows.length, png.data.length));
          await writeFile(`${out}/${name.replace(/\.png$/, `.view-${view}.png`)}`, PNG.sync.write(png));
        }
        console.log(JSON.stringify({ file: name, picture: shot.picture, chosen: shot.chosen, style: shot.style, drawable: shot.drawable,
          waits: shot.waits, settleMs: shot.settleMs, seconds: Math.round((Date.now() - t0) / 1000), errors: errors.slice(0, 4),
          programs: shot.programs, programNames: shot.programNames, realDecorated: shot.realDecorated }));
      }
    } finally { await page.close(); }
  } else {
    for (const mask of cfg.masks.split(',')) {
      const { page, errors, status } = await openRace(browser, cfg.start, MASKS[mask]);
      try {
        const report = { mask, hidden: MASKS[mask], status };
        if (status.status === 'ready') {
          await drive(page);
          for (let i = 0; i < 30; i++) await page.evaluate(() => window.advanceTime(1000 / 60));
        }
        Object.assign(report, await page.evaluate(async () => {
          const entry = path => performance.getEntriesByType('resource').filter(e => new URL(e.name).pathname === path).at(-1)?.name ?? path;
          const [{ getRaceWorld }, graphics] = await Promise.all([import(entry('/src/game/three/world.ts')), import(entry('/src/game/three/graphics.ts'))]);
          const canvas = document.querySelector('#race-canvas'), world = getRaceWorld(canvas);
          const gl = world?.renderer.getContext();
          const glErrors = [];
          if (gl) for (let e = gl.getError(), n = 0; e !== gl.NO_ERROR && n < 16; e = gl.getError(), n++) glErrors.push(e);
          return { chosen: graphics.getPicture(), picture: graphics.racePicture?.() ?? null, renderer: canvas.dataset.renderer,
            style: canvas.dataset.renderStyle ?? null, drawable: canvas.dataset.drawablePictures ?? null, glErrors,
            extensions: gl ? ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].filter(name => gl.getSupportedExtensions().includes(name)) : null };
        }));
        const file = `${out}/${tag}-mask-${mask}.png`;
        // A race that could not start shows its message on the page, not on the canvas.
        const bytes = status.status === 'ready' ? await page.locator('#race-canvas').screenshot() : await page.screenshot();
        await writeFile(file, bytes);
        Object.assign(report, stats(PNG.sync.read(bytes)), { file: file.split('/').pop(), errors: errors.slice(0, 4) });
        console.log(JSON.stringify(report));
      } finally { await page.close(); }
    }
  }
} catch (error) {
  failed = true;
  console.log(JSON.stringify({ error: String(error.stack ?? error).slice(0, 800) }));
} finally { await browser.close(); }
if (failed) process.exitCode = 1;
