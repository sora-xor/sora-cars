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
// --mode proof [--chains 'real=pixel,real,clean,real;pixel=real,pixel;clean=real,clean'] [--expect real=-1,...]: per
//   chain a fresh page load of its start picture, a rebuilt world of it, then each switch followed by a rebuilt world
//   of the destination; every page draws the first page's frozen race state. A picture may carry a mood,
//   picture@chapter (the scene's chapter scale, 0 = the story's start, 1 = its end): the switch also moves the story
//   there, e.g. --scene tokyo:0:0.25 --chains 'pixel@0=real,pixel@1;pixel@1=' (Tokyo's moat, night -> real -> dawn,
//   against a page that only ever drew pixel at dawn). Fails (exit code 1) unless:
//   - the switched and rebuilt worlds have the draw calls and triangles of the fresh load of their picture and mood,
//     and hold no program the fresh load does not (by program key, the custom shaders' cache ids aside); with
//     --expect, also its program count plus the stated difference;
//   - every program they link compiles a shader text the fresh load compiles (hashed; the lines that differ and both
//     texts are written to <scene>-sources/): a world built after another family's must not inherit its shader edits;
//   - each switched world's frame equals the rebuilt one after it, and every world's frame equals the rebuilt world of
//     a page that started in its picture and mood (its "own page"), at threshold 12 (0.00% of pixels changed by more
//     than 12 of 255; two newly built worlds already differ below it);
//   - every material of a world binds the uniform values (those its program reads) its twin binds in that own page's
//     world: state a switch carries over that the frame does not show (review 2 #2's moat water) fails here.
//   Pixels against the fresh load are reported, not asserted: a fresh page's world carries the live race's history
//   (the pixel picture's known floor: 8.67% of pixels by more than 12). Programs a fresh load holds and a rebuilt world
//   does not are its history too, reported ("-n" in the table), not asserted (round 27 third pass: until then a count
//   with a per-course --expect, one fewer for every picture by default). The fresh page's live drive starts at the
//   course's start: the period city keeps the chunks it built there (hidden, for the next lap) and their materials'
//   programs, which a world rebuilt at the frozen place never builds (irohazaka-1986:0:0.3: 8 town materials and an
//   awning's shadow program, 9 in pixel and clean, 12 in real; Nara 2, Kyoto 1; and, before the warm-up held a hazard
//   sign, the plaster of a sign passed on the live drive at Tokyo and Aizu). A program a rebuilt or switched world
//   holds and the fresh load does not ("+n") is a picture's leftover or a different compile, and fails.
//   --scene arcade<0-2> proves an arcade course: a practice race, frozen 100 m on from where its live drive stops.
//
// In every mode but mask, each capture also fails the run on a shader compile or link error logged since the previous
// capture, an unlinked program in the renderer, a draw with an unlinked program, or an undrawn mesh (shown, on the
// camera's layers and inside its frustum, yet neither drawn in the frame nor holding a linked program).
//
// node scripts/real-picture-switch.mjs --url http://127.0.0.1:5231 --out output/r26/pipeline/switch --scene tokyo:0:0.95
//   [--size 1672x941] [--mode switch|mask|startup|proof] [--start real] [--to pixel,real,clean] [--masks half,none]
//   [--urls name=url,...] [--pictures pixel,clean] [--chains ...] [--expect picture=delta,...] [--frames N (frames each
//   world draws before the frozen ones; proof: 60, else 0)]
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { launchChromium } from './lib/browser-launch.mjs';

const { PNG } = createRequire(import.meta.url)('pngjs');
const cfg = { url: 'http://127.0.0.1:5231', out: 'output/r26/pipeline/switch', scene: 'tokyo:0:0.95', size: '1672x941', mode: 'switch',
  start: 'real', to: 'pixel,real,clean', masks: 'half,none', urls: '', pictures: 'pixel,clean', raw: '', views: '',
  chains: 'real=pixel,real,clean,real;pixel=real,pixel;clean=real,clean', expect: '', frames: '' };
const PROOF_FRAMES = 60;
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i].replace(/^--/, '');
  if (!(key in cfg) || process.argv[i + 1] === undefined) throw new Error(`Unknown or incomplete option ${process.argv[i]}`);
  cfg[key] = process.argv[i + 1];
}
// Proofs draw 60 frames in every world before the frozen ones by default (a world is ready after 7 to 34 on this
// machine): the pixel picture's frame depends on how many a world has drawn (round 27 fifth pass: Kyoto 0.262's pixel
// worlds 25 and 26 frames in put 0.02% of pixels, the road reflections' streaks, more than 12 apart).
const framesBefore = cfg.frames !== '' ? +cfg.frames : cfg.mode === 'proof' ? PROOF_FRAMES : 0;
const [width, height] = cfg.size.split('x').map(Number);
const [head, chapter, lap] = cfg.scene.split(':');
// An arcade course (round 27 third pass): `arcade<0-2>`, a practice race drawn where the live drive leaves it (no
// story, so no chapter; no lap share).
const arcadeCourse = /^arcade([0-2])$/.exec(head);
const scene = arcadeCourse ? { route: null, arcade: +arcadeCourse[1], chapter: 0, lap: 0 }
  : { route: head === 'tokyo' ? 'tokyo-1986' : head, arcade: null, chapter: +chapter, lap: +lap };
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
  // The shader text of every program, for the proof's program-source check (three deletes a program's shaders once it
  // is linked, so their source cannot be read back afterwards).
  if (cfg.mode === 'proof') await page.addInitScript(() => {
    const sources = new WeakMap(), attached = new WeakMap();
    const proto = WebGL2RenderingContext.prototype, shaderSource = proto.shaderSource, attachShader = proto.attachShader;
    proto.shaderSource = function (shader, source) { sources.set(shader, source); return shaderSource.call(this, shader, source); };
    proto.attachShader = function (program, shader) {
      if (!attached.has(program)) attached.set(program, []);
      attached.get(program).push(shader);
      return attachShader.call(this, program, shader);
    };
    window.__programSource = program => (attached.get(program) ?? []).map(shader => sources.get(shader) ?? '').join('\n// ---- next shader ----\n');
  });
  if (mask.length) await page.addInitScript(hidden => {
    const hide = new Set(hidden);
    for (const proto of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) {
      const get = proto.getExtension, list = proto.getSupportedExtensions;
      proto.getExtension = function (name) { return hide.has(name) ? null : get.call(this, name); };
      proto.getSupportedExtensions = function () { return (list.call(this) ?? []).filter(name => !hide.has(name)); };
    }
  }, mask);
  await page.routeWebSocket(target => target.host === new URL(url).host, socket => socket.send(JSON.stringify({ type: 'connected' })));
  await page.goto(`${url}/?picture=${picture}${scene.route ? `#/street/${scene.route}` : ''}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await page.waitForFunction(() => window.soraCars && window.render_game_to_text && window.advanceTime && document.fonts.status === 'loaded',
    null, { timeout: 600000 });
  await page.evaluate(arcade => { window.advanceTime(0); if (arcade !== null) { window.soraCars.setTrack(arcade); window.soraCars.startPractice(); } }, scene.arcade);
  const status = await page.waitForFunction(street => {
    const s = JSON.parse(window.render_game_to_text());
    if (s.graphics.status === 'failed' || s.street?.phase === 'error') return { status: 'failed', message: s.graphics.message ?? s.street?.message ?? '' };
    return s.graphics.status === 'ready' && !s.graphics.preparing && (street ? s.mode === 'street' && s.street?.phase === 'ready' : s.mode === 'race') ? { status: 'ready' } : null;
  }, !!scene.route, { timeout: 420000, polling: 250 }).then(handle => handle.jsonValue());
  return { page, errors, status };
}

async function drive(page) {
  if (scene.route) await page.locator('[data-action="street-start"]').click();
  await page.keyboard.down('ArrowUp');
  await page.evaluate(() => {
    for (let i = 0; i < 600; i++) {
      const s = JSON.parse(window.render_game_to_text());
      if (s.street ? s.street.phase === 'driving' : s.countdown === 0 && s.tick > 0) break;
      window.advanceTime(1000 / 60);
    }
    for (let i = 0; i < 150; i++) window.advanceTime(1000 / 60);
  });
  await page.keyboard.up('ArrowUp');
}

/**
 * Freezes the scene state (as tmp/pixel-art/shots.mjs) and installs window.__switch.capture(picture?). Returns this
 * page's own frozen state; `given` (another page's) is drawn in its place, so every page draws the same race moment.
 */
async function freeze(page, given = null) {
  return await page.evaluate(async ([scene, raw, views, frames, given]) => {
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
    let track = null, own, options, tickOf = () => own.tick;
    if (scene.route) {
      const { bundle } = await loadStreetRoute(scene.route);
      track = bundle.track; own = structuredClone(text.street.fullStreetState);
      const shift = Math.round(scene.lap * track.lengthMm) - own.cars[text.playerSlot].progressMm;
      for (const car of own.cars) car.progressMm += shift;
      // The race moment of a share of the route's story (scene.chapter, 0 = its first chapter's start): its mood.
      tickOf = chapter => { let tick = 0; while (tick < 20000 && streetPresentation(track, tick).dawn < chapter) tick += 3; return tick; };
      own.tick = tickOf(scene.chapter);
      options = { playerSlot: text.playerSlot, names: text.names, controls: 1, hud: false, objects: bundle.objects, rain: 0 };
    } else {
      // An arcade practice race 100 m on from where the live drive left it, every car in its usual livery: a jump, as
      // the street scenes' lap share, so every world places its scenery for the frozen place (world.ts placeScenery
      // places per 20 m cell, at the progress it enters the cell with: the live drive's, else).
      own = structuredClone(window.soraCars.state());
      for (const car of own.cars) car.progress += 100000; // millimetres
      options = { playerSlot: text.playerSlot, names: text.names, controls: 1, hud: false, skins: own.cars.map(c => c.slot === text.playerSlot ? 0 : (c.slot + 1) % 6) };
    }
    const state = given ? structuredClone(given) : own;
    let time = state.tick / 30;
    const ready = () => ['sceneryAsset', 'carAsset', 'understoryAsset', 'lightingAsset', 'groundAsset', 'shaderAsset'].every(key => canvas.dataset[key] === 'detailed');
    // Each draw asks for the canvas's world: after a picture change across real / not real that is a fresh one.
    const render = world => track ? world.renderStreet(track, state, options, time) : world.renderArcade(state, options, time);
    const draw = () => render(getRaceWorld(canvas));
    window.__switch = {
      async capture(picture, chapter = null) {
        // A mood change (proof chains' picture@chapter): the same moment of the race, another time of the story.
        if (chapter !== null && track) { state.tick = tickOf(chapter); time = state.tick / 30; }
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
        // Every world draws the same number of frames before the frozen ones (--frames), so per-world frame counters
        // (streaming, shadow caches, noise seeds) stand alike in a switched world and the rebuilt one it is judged by.
        const settled = tries;
        while (tries < frames) { draw(); tries++; await new Promise(r => setTimeout(r, 0)); }
        // The chase camera's eased envelopes start from rest in every world: a fresh page's world carries the live
        // race's (from before the freeze), a switched one starts new; reset, the first frozen draw sets both alike.
        Object.assign(getRaceWorld(canvas), { speedEnvelope: 0, boostEnvelope: 0, lastProgress: NaN });
        // Level-of-detail switches have hysteresis (THREE.LOD): a fresh page's trees keep the levels the live race left
        // them at (it starts near the frozen place). Show every level, as a newly built LOD does, so the first frozen
        // draw picks the levels alike in every world.
        getRaceWorld(canvas).scene.traverse(object => { if (object.isLOD) for (const level of object.levels) level.object.visible = true; });
        // The real sky's rebuilds and cloud-drift redraws are spread over frames (a strip of its hidden cube a frame): a
        // fresh page's sky is part way through those the freeze set off (its live race stood at another moment and
        // place), a new world's has drawn once and idles under the frozen clock. Every world's sky starts over as a new
        // one's (its restored-context path: drawn whole at the next frame, then idle), so the frozen frames draw alike
        // (round 27 fifth pass: Irohazaka 0:0.3's fresh page drew one strip more, 1 call and 12 triangles).
        const sky = getRaceWorld(canvas).realRig?.sky;
        if (sky) {
          if (typeof sky.restored !== 'function') throw new Error('RealSky has no restored(): the proof cannot settle the sky');
          sky.restored();
        }
        // The real ground cover lays its tufts again only once the camera has moved 1.5 m (nature-ground.ts RELAY), faded
        // by their distance from it: a fresh page's were laid for the camera before the envelopes' reset moved it. Every
        // world lays them at the next frame, for the frozen camera (fifth pass: arcade 0's fresh page held one kerb weed
        // more, 6 triangles).
        const cover = getRaceWorld(canvas).groundCover;
        if (cover) {
          if (!cover.last?.isVector3) throw new Error('GroundCover has no last relay place: the proof cannot lay it again');
          cover.last.set(Infinity, 0, 0);
        }
        for (let i = 0; i < 24; i++) draw();
        window.__soraPixelArt?.resetHistory?.();
        for (let i = 0; i < 7; i++) draw();
        const world = getRaceWorld(canvas);
        // One whole frame's draw calls and triangles (three resets them per render call by default), and every draw's
        // program: one that failed to compile or link draws nothing, though three still counts the call.
        const info = world.renderer.info, gl = world.renderer.getContext();
        const linked = program => !!program?.program && gl.getProgramParameter(program.program, gl.LINK_STATUS) === true;
        const label = (object, material) => `${object.type} ${object.name || '(unnamed)'} / ${material?.type} ${material?.name || '(unnamed)'}`;
        const drawn = new Set(), broken = new Map(), perDraw = new Map();
        const renderBufferDirect = world.renderer.renderBufferDirect;
        world.renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
          const before = info.render.calls, trianglesBefore = info.render.triangles;
          const result = renderBufferDirect.apply(this, arguments);
          // Draws and triangles per object and material (in the materials file, for locating a count difference).
          const entry = perDraw.get(label(object, material)) ?? [0, 0];
          entry[0] += info.render.calls - before; entry[1] += info.render.triangles - trianglesBefore;
          perDraw.set(label(object, material), entry);
          drawn.add(object);
          if (!linked(world.renderer.properties.get(material).currentProgram)) broken.set(label(object, material), (broken.get(label(object, material)) ?? 0) + 1);
          return result;
        };
        info.autoReset = false; info.reset();
        try { render(world); } finally { info.autoReset = true; world.renderer.renderBufferDirect = renderBufferDirect; }
        const calls = info.render.calls, triangles = info.render.triangles;
        // Undrawn meshes: shown (the object and its ancestors visible, its material visible, on the camera's layers,
        // inside the camera's frustum) but neither drawn this frame nor holding any linked program of its material.
        const camera = world.camera, view = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse).elements;
        const planes = [[3, 0, -1], [3, 0, 1], [3, 1, 1], [3, 1, -1], [3, 2, -1], [3, 2, 1]].map(([w, a, s]) => {
          const p = [0, 1, 2, 3].map(c => view[c * 4 + w] + s * view[c * 4 + a]);
          const length = Math.hypot(p[0], p[1], p[2]);
          return p.map(v => v / length);
        });
        const inFrustum = object => {
          if (object.frustumCulled === false) return true;
          let sphere = null;
          if (object.boundingSphere !== undefined) { if (object.boundingSphere === null) object.computeBoundingSphere?.(); sphere = object.boundingSphere; }
          else if (object.geometry) { if (object.geometry.boundingSphere === null) object.geometry.computeBoundingSphere?.(); sphere = object.geometry.boundingSphere; }
          if (!sphere) return true;
          const centre = sphere.center.clone().applyMatrix4(object.matrixWorld), radius = sphere.radius * object.matrixWorld.getMaxScaleOnAxis();
          return planes.every(p => p[0] * centre.x + p[1] * centre.y + p[2] * centre.z + p[3] >= -radius);
        };
        const shown = object => { for (let o = object; o; o = o.parent) if (!o.visible) return false; return true; };
        const undrawn = new Map();
        let candidates = 0, inView = 0;
        world.scene.traverse(object => {
          if (!(object.isMesh || object.isPoints || object.isLine || object.isSprite)) return;
          if (!shown(object) || !object.layers.test(camera.layers) || !inFrustum(object)) return;
          inView++;
          if (drawn.has(object)) return;
          for (const material of [object.material ?? []].flat()) {
            if (!material.visible) continue;
            candidates++;
            const props = world.renderer.properties.get(material);
            const programs = props.programs ? [...props.programs.values()] : [];
            if (!programs.some(linked) && !linked(props.currentProgram)) undrawn.set(label(object, material), (undrawn.get(label(object, material)) ?? 0) + 1);
          }
        });
        const unlinkedPrograms = (info.programs ?? []).filter(program => !linked(program)).map(program => program.name || '(unnamed)');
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
        // Every program's linked shader text (proof mode), hashed: a world built after another family's visit must
        // compile the text a fresh load compiles. The texts stay in the page (window.__switchSources) for the report.
        window.__switchSources ??= new Map();
        const sourceHashes = window.__programSource ? (info.programs ?? []).map(program => {
          const text = window.__programSource(program.program), key = `${hash(text)}-${text.length.toString(36)}`;
          window.__switchSources.set(key, text);
          // Its program key too: three's key is made of the material's parameters, not the text, so a global chunk edit
          // keeps the key and changes the text (the fresh load's program of the same key is the one to compare with).
          return [program.name || '(unnamed)', key, hash(program.cacheKey ?? '')];
        }).sort((a, b) => a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : null;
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
        // Uniform values no draw reads (round 27 third pass: the proof judged them as state a switch carries over, at
        // Irohazaka and Nara since round 26): a light slot its shader skips (real/city.ts: `if (lamp.w == 0.) continue;`
        // for rcWallLamps, whose dark slots keep the place of an earlier lamp), and a value an object fits in its own
        // onBeforeRender before each of its draws (farPixels: period-city far-lights.ts fitPixels, far-land.ts) while no
        // object of the material was drawn this frame (it holds the size of the last target drawn, another world's).
        const skippedSlots = new Set(['rcWallLamps']), refitBeforeDraw = new Set(['farPixels']), drawnMaterials = new Set();
        for (const object of drawn) for (const material of [object.material ?? []].flat()) drawnMaterials.add(material);
        const uniformText = (name, value) => skippedSlots.has(name) && Array.isArray(value)
          ? `[${value.map(slot => slot && slot.w === 0 ? 'dark' : valueText(slot)).join(',')}]` : valueText(value);
        const digests = new Map();
        world.scene.traverse(object => {
          for (const material of [object.material ?? []].flat()) {
            if (digests.has(material)) continue;
            const props = world.renderer.properties.get(material), uniforms = props.uniforms ?? {};
            const key = typeof material.customProgramCacheKey === 'function' ? String(material.customProgramCacheKey()) : '';
            const parts = Object.keys(uniforms).sort().map(name => `${name}=${uniformText(name, uniforms[name]?.value)}`);
            const own = ['color', 'emissive', 'roughness', 'metalness', 'envMapIntensity', 'opacity', 'alphaTest', 'transparent', 'visible', 'side']
              .map(name => `${name}=${valueText(material[name])}`);
            const raw = window.__switchRaw && window.__switchRaw.test(material.name) ? parts : undefined;
            // The uniforms its program reads (a value the program never reads, as a fog uniform with no fog, draws nothing).
            const active = props.currentProgram?.getUniforms ? Object.keys(props.currentProgram.getUniforms().map ?? {}) : null;
            const live = active ? parts.filter(part => active.includes(part.slice(0, part.indexOf('=')))
              && !(refitBeforeDraw.has(part.slice(0, part.indexOf('='))) && !drawnMaterials.has(material))) : null;
            digests.set(material, { name: `${material.type} ${material.name || '(unnamed)'}`, key: hash(key), keyText: raw ? key : undefined, uniforms: hash(parts.join(';')), raw,
              own: hash(own.join(';')), parts: Object.fromEntries(parts.map(part => [part.slice(0, part.indexOf('=')), hash(part)])),
              live: live ? Object.fromEntries(live.map(part => [part.slice(0, part.indexOf('=')), hash(part)])) : null });
          }
        });
        // The pixel-art pass's intermediate views of this frame (--views <names>), art resolution, for locating a difference.
        const inspected = window.__switchViews && canvas.dataset.renderStyle === 'pixel-art'
          ? window.__soraPixelArt?.inspectViews?.(window.__switchViews) ?? null : null;
        const views = inspected ? { width: inspected.width, height: inspected.height,
          data: Object.fromEntries(Object.entries(inspected.views).map(([name, rows]) => [name, btoa(Array.from(rows, c => String.fromCharCode(c)).join(''))])) } : null;
        return { url: world.canvas.toDataURL('image/png'), views, waits, settled, draws: tries, settleMs: Math.round(performance.now() - t0),
          materials: [...digests.values()],
          pixelOptions: window.__soraPixelArt?.options?.() ?? null, realOptions: window.__soraReal?.options?.() ?? null,
          realDecorated: [...decorated].map(([name, marks]) => `${name}: ${marks}`).sort(),
          programs: info.programs?.length ?? null, calls, triangles,
          programNames: (info.programs ?? []).map(program => program.name).sort(),
          programKeys: (info.programs ?? []).map(program => [program.name, program.cacheKey]), sourceHashes,
          perDraw: Object.fromEntries([...perDraw].sort()),
          check: { unlinkedPrograms, drawnBroken: [...broken].map(([name, n]) => `${name} ×${n}`), undrawn: [...undrawn].map(([name, n]) => `${name} ×${n}`),
            drawnObjects: drawn.size, inView, undrawnCandidates: candidates },
          geometries: info.memory.geometries, textures: info.memory.textures,
          picture: graphics.racePicture?.() ?? graphics.getPicture(), chosen: graphics.getPicture(), style: canvas.dataset.renderStyle, drawable: canvas.dataset.drawablePictures };
      },
    };
    return own;
  }, [scene, cfg.raw, cfg.views, framesBefore, given]);
}

// The harness fails on its own (exit code 1): every capture must have no shader compile or link error (three logs
// each failed program once, as a console error, when it is first used: the page's errors since the previous capture),
// no unlinked program among the renderer's, no draw with an unlinked program and no undrawn mesh (see capture).
const violations = [];
const SHADER_ERROR = /Shader Error|WebGLProgram|is not compiled|ERROR: \d+:\d+/;
function checkStep(where, shot, newErrors) {
  const shaderErrors = newErrors.filter(text => SHADER_ERROR.test(text));
  const check = { shaderErrors: shaderErrors.length, otherErrors: newErrors.length - shaderErrors.length,
    unlinkedPrograms: shot.check.unlinkedPrograms.length, drawnBroken: shot.check.drawnBroken.length, undrawn: shot.check.undrawn.length,
    drawnObjects: shot.check.drawnObjects, inView: shot.check.inView, undrawnCandidates: shot.check.undrawnCandidates };
  const found = [];
  if (shaderErrors.length) found.push(`${shaderErrors.length} shader errors: ${shaderErrors[0].split('\n').filter(Boolean).slice(0, 3).join(' | ').slice(0, 300)}`);
  if (check.unlinkedPrograms) found.push(`unlinked programs: ${shot.check.unlinkedPrograms.slice(0, 6).join(', ')}`);
  if (check.drawnBroken) found.push(`draws with an unlinked program: ${shot.check.drawnBroken.slice(0, 6).join(', ')}`);
  if (check.undrawn) found.push(`undrawn meshes: ${shot.check.undrawn.slice(0, 6).join(', ')}`);
  for (const text of found) violations.push(`${where}: ${text}`);
  return check;
}

/** Changed pixels (any channel, and by more than 12 of 255), the largest and the mean change. */
function pixelDiff(a, b) {
  if (a.width !== b.width || a.height !== b.height) return null;
  let changed = 0, over12 = 0, max = 0, sum = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    let d = 0;
    for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(a.data[i + c] - b.data[i + c]));
    if (d > 0) changed++; if (d > 12) over12++; if (d > max) max = d; sum += d;
  }
  const n = a.data.length / 4;
  return { changedPct: +(100 * changed / n).toFixed(2), over12Pct: +(100 * over12 / n).toFixed(2), max, mean: +(sum / n).toFixed(3) };
}

/** Programs ([name, source key]) of `a` whose source no program of `b` has (a multiset difference both ways, by source). */
function sourceDiff(a, b) {
  const count = new Map();
  for (const [, key] of a) count.set(key, (count.get(key) ?? 0) + 1);
  for (const [, key] of b) count.set(key, (count.get(key) ?? 0) - 1);
  const take = (list, sign) => { const left = new Map(count); return list.filter(([, key]) => { const n = left.get(key) * sign; if (n > 0) { left.set(key, left.get(key) - sign); return true; } return false; }); };
  return { extra: take(a, 1), missing: take(b, -1) };
}

/**
 * Materials of world `a` whose read uniforms hold other values than their twin's in world `b` (twins: same name and
 * program key, paired by equal values first). Materials in one world only are left to the draw and program counts.
 */
function uniformDiff(a = [], b = []) {
  const group = list => { const m = new Map(); for (const d of list) { if (!d.live) continue; const k = `${d.name}|${d.key}`; if (!m.has(k)) m.set(k, []); m.get(k).push(d); } return m; };
  const A = group(a), B = group(b), out = [];
  const text = d => JSON.stringify(Object.entries(d.live).sort());
  for (const [k, list] of A) {
    const left = [...(B.get(k) ?? [])];
    if (!left.length) continue;
    const unpaired = [];
    for (const d of list) { const i = left.findIndex(e => text(e) === text(d)); if (i >= 0) left.splice(i, 1); else unpaired.push(d); }
    for (const d of unpaired) {
      if (!left.length) break;
      const differs = e => Object.keys({ ...d.live, ...e.live }).filter(name => d.live[name] !== e.live[name]);
      const twin = left.reduce((best, e) => differs(e).length < differs(best).length ? e : best);
      out.push({ material: d.name, uniforms: differs(twin) });
      left.splice(left.indexOf(twin), 1);
    }
  }
  return out;
}

/** The first lines of one shader text that the other lacks (for locating a source difference). */
function linesOnly(a = '', b = '') {
  const other = new Set((b ?? '').split('\n'));
  return (a ?? '').split('\n').filter(line => line.trim() && !other.has(line)).slice(0, 6).map(line => line.slice(0, 160));
}

/** Program names present in one list and not the other (a multiset difference both ways). */
function nameDiff(a, b) {
  const count = new Map();
  for (const name of a) count.set(name, (count.get(name) ?? 0) + 1);
  for (const name of b) count.set(name, (count.get(name) ?? 0) - 1);
  const extra = [], missing = [];
  for (const [name, n] of count) for (let i = 0; i < Math.abs(n); i++) (n > 0 ? extra : missing).push(name || '(unnamed)');
  return { extra, missing };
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
          const { url: _, views: _views, programKeys: _keys, perDraw: _draws, ...rest } = shot;
          const check = checkStep(`startup ${picture} (${build.name}, load ${k})`, shot, errors);
          console.log(JSON.stringify({ build: build.name, picture, readyMs, ...rest, file: name, check, errors: errors.slice(0, 4) }));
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
      let seen = 0;
      for (const [i, picture] of steps.entries()) {
        const shot = await page.evaluate(picture => window.__switch.capture(picture), picture);
        const name = picture === null ? `${tag}-${cfg.start}-fresh.png` : `${tag}-${i}-${picture}-switched.png`;
        const check = checkStep(`${name}`, shot, errors.slice(seen));
        seen = errors.length;
        await writeFile(`${out}/${name}`, Buffer.from(shot.url.split(',')[1], 'base64'));
        await writeFile(`${out}/${name.replace(/\.png$/, '.materials.json')}`, JSON.stringify({ materials: shot.materials, pixelOptions: shot.pixelOptions, realOptions: shot.realOptions,
          programKeys: shot.programKeys, perDraw: shot.perDraw }));
        for (const [view, data] of Object.entries(shot.views?.data ?? {})) {
          const png = new PNG({ width: shot.views.width, height: shot.views.height }), rows = Buffer.from(data, 'base64');
          // Rows come from the top.
          rows.copy(png.data, 0, 0, Math.min(rows.length, png.data.length));
          await writeFile(`${out}/${name.replace(/\.png$/, `.view-${view}.png`)}`, PNG.sync.write(png));
        }
        console.log(JSON.stringify({ file: name, picture: shot.picture, chosen: shot.chosen, style: shot.style, drawable: shot.drawable,
          waits: shot.waits, settleMs: shot.settleMs, seconds: Math.round((Date.now() - t0) / 1000), check, errors: errors.slice(0, 4),
          calls: shot.calls, triangles: shot.triangles, programs: shot.programs, programNames: shot.programNames, realDecorated: shot.realDecorated }));
      }
    } finally { await page.close(); }
  } else if (cfg.mode === 'proof') {
    // Per chain "<start>=<to>,...": a fresh page load of <start> (step 0, also every picture's fresh reference), then a
    // rebuilt world of it, then each switch followed by a rebuilt world of its destination in the same page. A picture
    // may carry a mood, picture@chapter (scene.chapter's scale): the switch also moves the story to that chapter.
    const point = text => { const [picture, chapter] = text.split('@'); return { picture, chapter: chapter === undefined ? +scene.chapter : +chapter }; };
    const named = (picture, chapter) => chapter === +scene.chapter ? picture : `${picture}@${chapter}`;
    const chains = cfg.chains.split(';').filter(Boolean).map(entry => {
      const [start, to = ''] = entry.split('=');
      return { start: point(start), to: to.split(',').filter(Boolean).map(point) };
    });
    const expect = Object.fromEntries(cfg.expect.split(',').filter(Boolean).map(entry => entry.split('=')).map(([picture, delta]) => [picture, +delta]));
    const records = [], sourceTexts = new Map();
    // The live drive before the freeze need not leave every page's race at the same moment (the cars' places and
    // lamps): the first page's frozen state is drawn in every page.
    let frozen = null;
    for (const chain of chains) {
      const name = named(chain.start.picture, chain.start.chapter);
      const { page, errors, status } = await openRace(browser, chain.start.picture, []);
      try {
        if (status.status !== 'ready') { violations.push(`${name} page: scene failed: ${status.message}`); continue; }
        await drive(page);
        const own = await freeze(page, frozen);
        if (frozen) console.log(JSON.stringify({ chain: name, ownFrozenStateEqualsFirst: JSON.stringify(own) === JSON.stringify(frozen) }));
        frozen ??= own;
        let seen = 0, current = chain.start.picture, chapter = chain.start.chapter;
        const steps = [{ picture: null, chapter }, { picture: 'rebuild', chapter: null }, ...chain.to.flatMap(to => [to, { picture: 'rebuild', chapter: null }])];
        for (const [i, step] of steps.entries()) {
          const shot = await page.evaluate(([picture, chapter]) => window.__switch.capture(picture, chapter), [step.picture, step.chapter]);
          const kind = step.picture === null ? 'fresh' : step.picture === 'rebuild' ? 'rebuild' : 'switch', from = named(current, chapter);
          if (kind === 'switch') { current = step.picture; chapter = step.chapter; }
          const at = named(current, chapter);
          const label = kind === 'fresh' ? `startup ${at}` : kind === 'rebuild' ? `rebuild ${at}` : `${from} → ${at}`;
          const file = `${tag}-${name.replace('@', '_at_')}-${i}-${kind}-${at.replace('@', '_at_')}.png`;
          const bytes = Buffer.from(shot.url.split(',')[1], 'base64');
          await writeFile(`${out}/${file}`, bytes);
          await writeFile(`${out}/${file.replace(/\.png$/, '.materials.json')}`, JSON.stringify({ materials: shot.materials, pixelOptions: shot.pixelOptions,
            realOptions: shot.realOptions, programKeys: shot.programKeys, sourceHashes: shot.sourceHashes, perDraw: shot.perDraw }));
          // The shader texts not seen before (for the report of a program-source difference).
          const unseen = [...new Set((shot.sourceHashes ?? []).map(([, key]) => key).filter(key => !sourceTexts.has(key)))];
          if (unseen.length) (await page.evaluate(keys => keys.map(key => window.__switchSources.get(key)), unseen)).forEach((text, k) => sourceTexts.set(unseen[k], text));
          const where = `${name} page, step ${i} (${label})`;
          const check = checkStep(where, shot, errors.slice(seen));
          seen = errors.length;
          // The race must draw the picture it was switched to (a picture it cannot draw falls back silently).
          if (shot.picture !== current) violations.push(`${where}: draws ${shot.picture}, not ${current}`);
          if (framesBefore > 0 && shot.settled > framesBefore) console.log(`note: ${where} needed ${shot.settled} frames to be ready, more than --frames ${framesBefore}: its frame counters differ from the other worlds'`);
          const record = { chain: name, step: i, kind, from, picture: current, chapter, at, label, file, style: shot.style, drawn: shot.picture,
            calls: shot.calls, triangles: shot.triangles, programs: shot.programs, programNames: shot.programNames, programKeys: shot.programKeys, sourceHashes: shot.sourceHashes, materials: shot.materials,
            png: PNG.sync.read(bytes), check,
            waits: shot.waits, settled: shot.settled, draws: shot.draws, settleMs: shot.settleMs, realDecorated: shot.realDecorated, errors: errors.slice(seen - check.shaderErrors - check.otherErrors, seen).map(text => text.slice(0, 300)) };
          records.push(record);
          console.log(JSON.stringify({ ...record, png: undefined, programNames: undefined, sourceHashes: undefined, materials: undefined }));
        }
      } finally { await page.close(); }
    }
    // Against a fresh page load of the destination (step 0 of its own chain, same picture and mood): equal draw calls
    // and triangles for the frozen frame and equal programs (or the stated --expect difference). Pixels: against the
    // fresh load (reported), against the rebuilt world that follows in the same page, and against the rebuilt world of
    // the destination's own page (a page that never drew another family: state a switch carries over shows there).
    const table = [];
    // A world's programs by name and key; a custom shader's key starts with its two shader-cache ids, which count the
    // shaders a page has made (its text is judged by the source hashes below).
    const keyed = record => {
      const counts = new Map();
      for (const [name, key] of record.programKeys ?? []) { const id = `${name || '(unnamed)'}|${String(key).replace(/^\d+,\d+,/, '')}`; counts.set(id, (counts.get(id) ?? 0) + 1); }
      return counts;
    };
    const beyond = (a, b) => { const out = []; for (const [id, n] of a) for (let k = b.get(id) ?? 0; k < n; k++) out.push(id.slice(0, id.indexOf('|'))); return out.sort(); };
    for (const [n, record] of records.entries()) {
      const fresh = records.find(other => other.kind === 'fresh' && other.at === record.at);
      const home = records.find(other => other.kind === 'rebuild' && other.step === 1 && other.at === record.at);
      const rebuilt = record.kind === 'switch' ? records[n + 1] : null;
      const row = { label: record.label, chain: record.chain, step: record.step, picture: record.picture, at: record.at, ...record.check,
        calls: record.calls, triangles: record.triangles, programs: record.programs };
      if (fresh && fresh !== record) {
        const programDelta = record.programs - fresh.programs, allowed = expect[record.picture];
        const notInFresh = beyond(keyed(record), keyed(fresh)), freshOnly = beyond(keyed(fresh), keyed(record));
        Object.assign(row, { freshCalls: fresh.calls, freshTriangles: fresh.triangles, freshPrograms: fresh.programs, programDelta, notInFresh, freshOnly,
          programNamesVsFresh: nameDiff(record.programNames, fresh.programNames), pixelsVsFresh: pixelDiff(record.png, fresh.png) });
        const where = `${record.chain} page, step ${record.step} (${record.label}) against a fresh ${record.at} load`;
        if (record.calls !== fresh.calls) violations.push(`${where}: ${record.calls} draw calls, fresh ${fresh.calls}`);
        if (record.triangles !== fresh.triangles) violations.push(`${where}: ${record.triangles} triangles, fresh ${fresh.triangles}`);
        if (notInFresh.length) violations.push(`${where}: ${notInFresh.length} programs the fresh load does not hold: ${notInFresh.slice(0, 12).join(', ')}`);
        if (allowed !== undefined && programDelta !== allowed) violations.push(`${where}: ${record.programs} programs, fresh ${fresh.programs} (expected difference ${allowed}): ${JSON.stringify(row.programNamesVsFresh)}`);
        // Program sources: every program of this world must compile a shader text the fresh load compiles (a global
        // shader chunk or library edit left behind by another family's world shows up as programs of new text).
        if (record.sourceHashes && fresh.sourceHashes) {
          const diff = sourceDiff(record.sourceHashes, fresh.sourceHashes);
          row.sourcesVsFresh = { extra: diff.extra.length, missing: diff.missing.length, programs: [...new Set(diff.extra.map(([name]) => name))] };
          if (diff.extra.length) {
            await mkdir(`${out}/${tag}-sources`, { recursive: true });
            row.sourcesVsFresh.examples = [];
            for (const [name, key] of diff.extra) {
              const programKey = record.sourceHashes.find(([, k]) => k === key)?.[2];
              const twin = fresh.sourceHashes.find(([, , other]) => other === programKey) ?? diff.missing.find(([other]) => other === name);
              for (const k of [key, twin?.[1]].filter(Boolean)) await writeFile(`${out}/${tag}-sources/${k}.glsl`, sourceTexts.get(k) ?? '');
              if (row.sourcesVsFresh.examples.length < 6) row.sourcesVsFresh.examples.push({ program: name, switched: key, fresh: twin?.[1] ?? null,
                sameProgramKey: !!twin && twin[2] === programKey,
                onlySwitched: linesOnly(sourceTexts.get(key), sourceTexts.get(twin?.[1])), onlyFresh: linesOnly(sourceTexts.get(twin?.[1]), sourceTexts.get(key)) });
            }
            violations.push(`${where}: ${diff.extra.length} programs compile a shader text no fresh load compiles (${row.sourcesVsFresh.programs.slice(0, 8).join(', ')}); first: ${JSON.stringify(row.sourcesVsFresh.examples[0]).slice(0, 400)}`);
          }
        }
      }
      // Two newly built worlds of one picture already differ by a few levels in scattered pixels (clean: about 5% by
      // at most 1 to 2 levels, and a handful by more than 12), so a newly built world is judged at threshold 12: 0.00%.
      const judge = (other, what) => {
        const diff = pixelDiff(record.png, other.png);
        if (!diff || diff.over12Pct !== 0) violations.push(`${record.chain} page, step ${record.step} (${record.label}) against ${what}: ${diff?.over12Pct}% of pixels differ by more than 12`);
        return diff;
      };
      if (rebuilt && rebuilt.kind === 'rebuild' && rebuilt.at === record.at) {
        Object.assign(row, { pixelsVsRebuilt: judge(rebuilt, 'the rebuilt world after it'), callsVsRebuilt: record.calls - rebuilt.calls,
          trianglesVsRebuilt: record.triangles - rebuilt.triangles, programsVsRebuilt: record.programs - rebuilt.programs });
        if (row.callsVsRebuilt || row.trianglesVsRebuilt) violations.push(`${record.chain} page, step ${record.step} (${record.label}) against the rebuilt world after it: draw calls ${row.callsVsRebuilt}, triangles ${row.trianglesVsRebuilt}`);
      }
      if (home && home !== record && record.kind !== 'fresh') {
        row.pixelsVsHome = judge(home, `the rebuilt ${record.at} world of a ${record.at} page`);
        // Uniform values: every material of this world binds the values its twin binds in the home world (the uniforms
        // its program reads). State a switch carries over that the frozen frame does not show (review 2 #2: the moat
        // water kept the first world's road ceilings) shows here.
        const differ = uniformDiff(record.materials, home.materials);
        row.uniformsVsHome = { materials: differ.length, names: differ.map(entry => `${entry.material}: ${entry.uniforms.join(' ')}`) };
        if (differ.length) violations.push(`${record.chain} page, step ${record.step} (${record.label}) against the rebuilt ${record.at} world of a ${record.at} page: `
          + `${differ.length} materials bind other uniform values: ${row.uniformsVsHome.names.slice(0, 6).join('; ').slice(0, 500)}`);
      }
      table.push(row);
    }
    await writeFile(`${out}/${tag}-proof.json`, JSON.stringify({ chains: cfg.chains, expectPrograms: expect, table, violations }, null, 1));
    console.log('step | shader errors | unlinked | broken draws | undrawn (of shown in view) | calls (fresh) | triangles (fresh) | programs (fresh) +not in it -only there | program sources not in the fresh load (fresh ones not here) | pixels vs fresh | pixels vs rebuilt | pixels vs its own page\'s rebuilt | materials with other uniform values than there');
    for (const row of table) {
      console.log([`${row.chain}#${row.step} ${row.label}`, row.shaderErrors, row.unlinkedPrograms, row.drawnBroken, `${row.undrawn} (${row.inView})`,
        `${row.calls} (${row.freshCalls ?? '-'})`, `${row.triangles} (${row.freshTriangles ?? '-'})`,
        `${row.programs} (${row.freshPrograms ?? '-'})${row.notInFresh ? ` +${row.notInFresh.length} -${row.freshOnly.length}` : ''}`,
        row.sourcesVsFresh ? `${row.sourcesVsFresh.extra} (${row.sourcesVsFresh.missing})` : '-',
        row.pixelsVsFresh ? `${row.pixelsVsFresh.changedPct}% (>12: ${row.pixelsVsFresh.over12Pct}%) max ${row.pixelsVsFresh.max}` : '-',
        row.pixelsVsRebuilt ? `${row.pixelsVsRebuilt.changedPct}% (>12: ${row.pixelsVsRebuilt.over12Pct}%) max ${row.pixelsVsRebuilt.max}` : '-',
        row.pixelsVsHome ? `${row.pixelsVsHome.changedPct}% (>12: ${row.pixelsVsHome.over12Pct}%) max ${row.pixelsVsHome.max}` : '-',
        row.uniformsVsHome ? `${row.uniformsVsHome.materials}${row.uniformsVsHome.materials ? ` (${[...new Set(row.uniformsVsHome.names)].slice(0, 3).join('; ').slice(0, 160)})` : ''}` : '-'].join(' | '));
    }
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
// A run that threw (a page that did not load, a timeout) proved nothing: it must not read as a pass.
if (cfg.mode !== 'mask') console.log(violations.length ? `FAIL: ${violations.length} violations\n${violations.join('\n')}`
  : failed ? 'FAIL: the run did not complete (the error is above); nothing was proved' : 'PASS: no shader errors, unlinked programs or undrawn meshes'
  + (cfg.mode === 'proof' ? `; draw calls and triangles equal to fresh loads, no program a fresh load does not hold${cfg.expect ? ` and program counts with --expect ${cfg.expect}` : ''}; switched worlds equal to rebuilt ones at threshold 12` : ''));
if (failed || violations.length) process.exitCode = 1;
