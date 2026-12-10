import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { runnerImport } from 'vite';
import { createLocalCarReflections } from '../src/game/three/reflections';
import { setDrawablePictures, setPicture, type Picture } from '../src/game/three/graphics';
import { realOptions } from '../src/game/three/real/options';
import { createScaleController } from '../src/game/three/real/scale';
import { createFrameTimer } from '../src/game/three/real/frame-timer';
import { markStaticCaster, markStaticShadowLight, REAL_STATIC_CASTER_LAYER } from '../src/game/three/real/shadows';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');

// ---- #3: the local reflection probe at racing speed on a slow machine ----

/** The probe's cadence option, registered here as real/pass.ts ships it (pass.ts needs Vite's import.meta.glob). */
const probeOptions = realOptions('pipeline', { probeEvery: 0 });

function probeRenderer(): THREE.WebGLRenderer {
  const noop = () => {};
  return {
    coordinateSystem: THREE.WebGLCoordinateSystem, xr: { enabled: false }, shadowMap: {},
    getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    getViewport: noop, getScissor: noop, getClearColor: noop, getClearAlpha: () => 1, getScissorTest: () => false,
    setRenderTarget: noop, setViewport: noop, setScissor: noop, setClearColor: noop, setScissorTest: noop,
    compile: noop, render: noop,
  } as unknown as THREE.WebGLRenderer;
}

/**
 * Drives the probe in a straight line, one update per displayed frame. Returns its publications and its schedule:
 * one letter per frame, `c` a face rendered, `f` the filter (a publication), `.` nothing drawn.
 */
function drive(picture: Picture, kmh: number, fps: number, frames = 300) {
  setPicture(picture);
  const probe = createLocalCarReflections(probeRenderer()), scene = new THREE.Scene();
  const paint = new THREE.MeshStandardMaterial({ name: 'Primary' }), car = new THREE.Mesh(new THREE.BoxGeometry(), paint);
  const position = new THREE.Vector3(), stride = kmh / 3.6 / fps;
  let schedule = '';
  try {
    for (let frame = 0; frame < frames; frame++) {
      position.set(frame * stride, 1.1, 0);
      const { stage } = probe.update(scene, [car], position, 10 + frame / fps);
      schedule += stage === 'capture' ? 'c' : stage === 'filter' ? 'f' : '.';
    }
  } finally { probe.dispose(); car.geometry.dispose(); paint.dispose(); }
  return { published: schedule.split('f').length - 1, schedule };
}

test('review 3 #3: the real picture\'s local probe still publishes at racing speed on a slow machine', async t => {
  const shipped = /\n  probeEvery: (\d+),/.exec(await source('game/three/real/pass.ts'));
  assert.ok(shipped, 'real/pass.ts registers pipeline.probeEvery');
  probeOptions.probeEvery = Number(shipped[1]);
  assert.equal(probeOptions.probeEvery, 2);
  setDrawablePictures(null);
  t.after(() => setPicture('pixel'));
  const table: string[] = [];
  for (const fps of [60, 30, 20]) for (const kmh of [100, 180, 225, 260]) {
    const clean = drive('clean', kmh, fps).published, real = drive('real', kmh, fps).published;
    table.push(`${kmh} km/h ${fps} fps: clean ${clean}, real ${real}`);
    // Wherever the probe publishes in the clean picture, it publishes in the real picture too.
    if (clean > 0) assert.ok(real > 0, `the real probe never published at ${kmh} km/h and ${fps} fps (clean ${clean})\n${table.join('\n')}`);
  }
  // Codex's run: 225 km/h at 30 fps, 300 frames.
  const codex = drive('real', 225, 30);
  assert.ok(codex.published >= 20, `real at 225 km/h, 30 fps: ${codex.published} publications\n${codex.schedule}`);
});

test('review 3 #3: the capture schedule is unchanged for the pixel and clean pictures, and for real at 60 fps', () => {
  setDrawablePictures(null);
  try {
    // Pixel and clean: one face a frame, the filter on the seventh, the next capture as soon as the car has moved
    // 2.5 m from the published position (or half a second), whatever the speed and frame rate.
    for (const picture of ['pixel', 'clean'] as const) for (const [kmh, fps] of [[0, 60], [100, 60], [225, 60], [225, 30], [260, 20]] as const) {
      const { schedule } = drive(picture, kmh, fps, 120);
      const captures = schedule.match(/c+f/g) ?? [];
      assert.ok(captures.length > 0 && captures.every(capture => capture === 'ccccccf'), `${picture} ${kmh} km/h ${fps} fps: ${schedule}`);
    }
    // Not moving: a capture every half second at 60 fps, each face on every frame.
    assert.equal(drive('clean', 0, 60, 120).schedule, `ccccccf${'.'.repeat(23)}`.repeat(4));
    // Real at 60 fps and racing speeds: one step every other frame, as before (a capture is 14 frames).
    for (const kmh of [0, 100, 180, 225]) {
      const { schedule } = drive('real', kmh, 60, 120);
      const captures = schedule.match(/[c.]*f/g) ?? [];
      assert.ok(captures.length > 0, `real ${kmh} km/h: ${schedule}`);
      for (const capture of captures) assert.match(capture, /(\.c){6}\.f$/, `real ${kmh} km/h 60 fps: ${schedule}`);
    }
  } finally { setPicture('pixel'); }
});

// ---- #7: the frame-interval ladder after successful recoveries ----

test('review 3 #7: a successful probe back to full quality does not lengthen the next recovery', () => {
  const c = createScaleController();
  const frame = (interval: number) => c.update(interval, null);
  const waits: number[] = [];
  for (let slowdown = 0; slowdown < 6; slowdown++) {
    // An independent slowdown: dropped frames until the ladder steps down one rung.
    let frames = 0;
    while (c.index === 0) { frame(33.3); assert.ok(++frames < 100, 'steps down under dropped frames'); }
    // Then frames on budget: the ladder probes back to full quality, and the probe holds for 600 frames.
    frames = 0;
    while (c.index !== 0) { frame(16.7); assert.ok(++frames < 10_000, 'recovers'); }
    waits.push(frames);
    for (let good = 0; good < 600; good++) frame(16.7);
    assert.equal(c.index, 0);
  }
  // The cool-down (12 frames) and the probe wait (120): the same for every recovery, as for the first.
  assert.deepEqual(waits, Array(6).fill(132), `frames on budget before each recovery: ${waits.join(', ')}`);
});

test('review 3 #7: a failed probe still doubles the wait; one that holds at full quality keeps it from doubling again', () => {
  const c = createScaleController({ downFrames: 4, upFrames: 10 });
  const feed = (frames: number, interval: number) => { for (let i = 0; i < frames; i++) c.update(interval, null); };
  feed(4, 33.3); assert.equal(c.index, 1);
  feed(4 + 10, 16.7); assert.equal(c.index, 0, 'probes up after the cool-down and the wait');
  feed(4 + 4, 33.3); assert.equal(c.index, 1, 'the probe dropped frames: back down');
  feed(4 + 19, 16.7); assert.equal(c.index, 1, 'the next probe waits twice as long');
  feed(1, 16.7); assert.equal(c.index, 0);
  // This probe holds (downFrames x 4 frames on budget at rung zero): a later slowdown starts from the doubled wait
  // the failure earned, not from a wait doubled again.
  feed(4 + 16, 16.7);
  feed(4, 33.3); assert.equal(c.index, 1);
  feed(4 + 19, 16.7); assert.equal(c.index, 1);
  feed(1, 16.7); assert.equal(c.index, 0, 'the same wait as before the successful probe');
});

// ---- The real pass on a renderer that keeps three r186's target, viewport and scissor rules (#17, #18) ----

const loadPass = async () => (await runnerImport<typeof import('./helpers/real-pass-entry')>(
  fileURLToPath(new URL('./helpers/real-pass-entry.ts', import.meta.url)))).module;

/**
 * Binding a target applies the target's own viewport, scissor and scissor test; binding the canvas applies the canvas's
 * (scaled by the pixel ratio); setViewport / setScissor / setScissorTest set the canvas's values and apply them to
 * whatever is bound. `gl` is the effective state. With `timer`, a GPU timer whose queries finish a frame after they end
 * and report `gpuMs` as it was when they began.
 */
function passRenderer(timer = false) {
  const SCISSOR_BOX = 0x0c10, SCISSOR_TEST = 0x0c11, TIME_ELAPSED_EXT = 0x88bf, GPU_DISJOINT_EXT = 0x8fbb;
  let pixelRatio = 1, width = 1280, height = 720, bound: THREE.WebGLRenderTarget | null = null;
  const viewport = new THREE.Vector4(0, 0, width, height), scissor = new THREE.Vector4(0, 0, width, height);
  let scissorTest = false;
  const state = { gl: { viewport: viewport.clone(), scissor: scissor.clone(), scissorTest: false }, frame: 0, gpuMs: 10,
    disjoint: false, drawn: [] as THREE.WebGLRenderTarget[] };
  type Query = { began: number; ms: number; ended?: number };
  let active: Query | null = null;
  const gl = {
    SCISSOR_BOX, SCISSOR_TEST, QUERY_RESULT_AVAILABLE: 0x8867, QUERY_RESULT: 0x8866, CURRENT_QUERY: 0x8865,
    isEnabled: (cap: number) => cap === SCISSOR_TEST && state.gl.scissorTest,
    getParameter: (name: number) => name === SCISSOR_BOX ? Int32Array.from(state.gl.scissor.toArray())
      : name === GPU_DISJOINT_EXT ? state.disjoint : null,
    createQuery: (): Query => ({ began: -1, ms: 0 }),
    beginQuery(_: number, query: Query) { query.began = state.frame; query.ms = state.gpuMs; active = query; },
    endQuery() { if (active) active.ended = state.frame; active = null; },
    getQuery: () => active,
    getQueryParameter: (query: Query, name: number) => name === gl.QUERY_RESULT_AVAILABLE
      ? query.ended !== undefined && state.frame > query.ended : query.ms * 1e6,
    deleteQuery() {},
  };
  const applyCanvas = () => {
    state.gl.viewport.copy(viewport).multiplyScalar(pixelRatio).floor();
    state.gl.scissor.copy(scissor).multiplyScalar(pixelRatio).floor();
    state.gl.scissorTest = scissorTest;
  };
  const vector = (out: THREE.Vector4, x: number | THREE.Vector4, y?: number, w?: number, h?: number) =>
    typeof x === 'object' ? out.copy(x) : out.set(x, y!, w!, h!);
  const renderer = {
    autoClear: true, autoClearColor: true, autoClearDepth: true, autoClearStencil: true, toneMappingExposure: 1,
    toneMapping: THREE.NoToneMapping, outputColorSpace: THREE.SRGBColorSpace,
    shadowMap: { enabled: false, autoUpdate: true, needsUpdate: false, render() {} }, xr: { enabled: false },
    extensions: { has: (name: string) => timer && name === 'EXT_disjoint_timer_query_webgl2', get: () => ({ TIME_ELAPSED_EXT, GPU_DISJOINT_EXT }) },
    capabilities: { isWebGL2: true }, domElement: undefined,
    getContext: () => gl,
    getRenderTarget: () => bound, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    setRenderTarget(target: THREE.WebGLRenderTarget | null) {
      bound = target;
      if (!target) { applyCanvas(); return; }
      state.gl.viewport.copy(target.viewport); state.gl.scissor.copy(target.scissor); state.gl.scissorTest = target.scissorTest;
    },
    getViewport: (out: THREE.Vector4) => out.copy(viewport), getScissor: (out: THREE.Vector4) => out.copy(scissor),
    getCurrentViewport: (out: THREE.Vector4) => out.copy(state.gl.viewport),
    setViewport(x: number | THREE.Vector4, y?: number, w?: number, h?: number) {
      vector(viewport, x, y, w, h); state.gl.viewport.copy(viewport).multiplyScalar(pixelRatio).round();
    },
    setScissor(x: number | THREE.Vector4, y?: number, w?: number, h?: number) {
      vector(scissor, x, y, w, h); state.gl.scissor.copy(scissor).multiplyScalar(pixelRatio).round();
    },
    getScissorTest: () => scissorTest,
    setScissorTest(on: boolean) { scissorTest = on; state.gl.scissorTest = on; },
    getPixelRatio: () => pixelRatio,
    getDrawingBufferSize: (out: THREE.Vector2) => out.set(Math.floor(width * pixelRatio), Math.floor(height * pixelRatio)),
    setDrawingBufferSize(w: number, h: number, ratio: number) { width = w; height = h; pixelRatio = ratio; renderer.setViewport(0, 0, w, h); },
    getClearColor: (out: THREE.Color) => out.set(0), getClearAlpha: () => 1, setClearColor() {},
    clear() {}, compileAsync: async () => {},
    render() { if (bound) state.drawn.push(bound); },
  };
  return { renderer: renderer as unknown as THREE.WebGLRenderer, state };
}

/** The world's linear scale and whether the reflections ran, read from the targets the last frame drew. */
function rungOf(drawn: readonly THREE.WebGLRenderTarget[], outputWidth: number) {
  const world = drawn.find(target => target.texture.name === 'SORA real world HDR')!;
  // The reflections' own target (round 27: the trace buffer also runs for the ambient occlusion alone).
  return { scale: world.viewport.z / outputWidth, reflections: drawn.some(target => target.texture.name === 'SORA real reflections') };
}

test('review 3 #17: a new course (its preparation) and a new output size start the quality ladder at full quality', async t => {
  const { createRealPass, pipelineOptions, realQualityRung, rungCost } = await loadPass();
  assert.equal(pipelineOptions.scale, 0, 'players get the ladder');
  let clock = 1000;
  t.mock.method(performance, 'now', () => clock);
  const { renderer, state } = passRenderer();
  const pass = createRealPass(renderer), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  let size: [number, number] = [1280, 720];
  const frame = (ms: number) => {
    clock += ms; state.drawn.length = 0;
    pass.beginFrame(); pass.render(scene, camera, size[0], size[1], clock / 1000);
    return rungOf(state.drawn, size[0]);
  };
  // A slow GPU: 60 ms a full frame, and each rung saves what it predicts (sixth pass: a step that saves nothing is undone).
  const slow = () => 60 * rungCost(realQualityRung.current);
  const toBottom = () => {
    for (let i = 0; i < 600; i++) frame(slow());
    assert.deepEqual(frame(slow()), { scale: 0.5, reflections: false }, 'a slow machine ends on the last rung');
  };
  try {
    assert.deepEqual(frame(16), { scale: 1, reflections: true });
    toBottom();
    // A cut keeps the rung (it fires on every camera change and progress jump, and the frame costs the same).
    pass.resetHistory();
    assert.deepEqual(frame(slow()), { scale: 0.5, reflections: false }, 'a cut keeps the rung');
    // A new course: the world prepares its scene (seconds of loading pass on the clock), then draws.
    clock += 5000;
    await pass.prepare(scene, camera, size[0], size[1], clock / 1000);
    assert.deepEqual(frame(16), { scale: 1, reflections: true }, 'the new course starts at full quality');
    // The load's long gap is no frame interval: frames on budget stay at full quality.
    for (let i = 0; i < 60; i++) assert.deepEqual(frame(16), { scale: 1, reflections: true });
    // Same size frame after frame: no reset, so a slow machine still walks down.
    toBottom();
    // A new output size: full quality again.
    size = [1366, 768];
    assert.deepEqual(frame(40), { scale: 1, reflections: true }, 'a new output size starts at full quality');
    for (let i = 0; i < 11; i++) assert.equal(frame(16).scale, 1);
  } finally { pass.dispose(); }
});

test('review 3 #17: a new course discards the GPU times the old one left queued', async t => {
  const { createRealPass, realQualityRung, rungCost } = await loadPass();
  t.mock.method(performance, 'now', () => 0);
  const { renderer, state } = passRenderer(true);
  const pass = createRealPass(renderer), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const frame = () => {
    state.drawn.length = 0; pass.beginFrame(); pass.render(scene, camera, 1280, 720, 0); state.frame++;
    return rungOf(state.drawn, 1280);
  };
  try {
    // The old course is far over budget on this GPU (each rung saving what it predicts): its last frames' queries are
    // still queued when the course changes.
    for (let i = 0; i < 400; i++) { state.gpuMs = 60 * rungCost(realQualityRung.current); frame(); }
    state.gpuMs = 60;
    assert.deepEqual(frame(), { scale: 0.5, reflections: false });
    await pass.prepare(scene, camera, 1280, 720, 0);
    // The new course fits: none of the old course's 60 ms frames may count against it.
    state.gpuMs = 15;
    for (let i = 0; i < 30; i++) assert.deepEqual(frame(), { scale: 1, reflections: true }, `frame ${i} after the new course`);
  } finally { pass.dispose(); }
});

test('review 3 #18: the real pass gives an offscreen caller back its viewport and scissor overrides', async () => {
  const { createRealPass } = await loadPass();
  const { renderer, state } = passRenderer();
  const pass = createRealPass(renderer), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const target = new THREE.WebGLRenderTarget(64, 64), own = new THREE.WebGLRenderTarget(64, 64);
  own.viewport.set(4, 4, 32, 32); own.scissor.set(6, 6, 20, 20); own.scissorTest = true;
  const v = new THREE.Vector4();
  /** The bound target, the effective state and the canvas's own values. */
  const snapshot = () => ({
    target: renderer.getRenderTarget(),
    gl: { viewport: state.gl.viewport.toArray(), scissor: state.gl.scissor.toArray(), scissorTest: state.gl.scissorTest },
    canvas: { viewport: renderer.getViewport(v).toArray(), scissor: renderer.getScissor(v).toArray(), scissorTest: renderer.getScissorTest() },
  });
  const canvas = (test: boolean) => {
    renderer.setRenderTarget(null); renderer.setViewport(0, 0, 1280, 720); renderer.setScissor(0, 0, 1280, 720); renderer.setScissorTest(test);
  };
  const render = () => pass.render(scene, camera, 1280, 720, 0);
  try {
    // Codex's case: a 64 x 64 target bound, then an 8 x 8 viewport (and a scissor) set on it.
    canvas(false);
    renderer.setRenderTarget(target); renderer.setViewport(0, 0, 8, 8); renderer.setScissor(2, 2, 4, 4); renderer.setScissorTest(true);
    let before = snapshot();
    assert.deepEqual(before.gl, { viewport: [0, 0, 8, 8], scissor: [2, 2, 4, 4], scissorTest: true });
    render();
    assert.deepEqual(snapshot(), before, 'the overrides survive the pass');
    // Only the viewport overridden.
    canvas(false);
    renderer.setRenderTarget(target); renderer.setViewport(0, 0, 8, 8);
    before = snapshot(); render();
    assert.deepEqual(snapshot(), before, 'a viewport override alone');
    // No override: the target's own viewport and scissor, never the canvas's (whose scissor test is on here).
    for (const bound of [target, own]) {
      canvas(true);
      renderer.setRenderTarget(bound);
      before = snapshot(); render();
      assert.deepEqual(snapshot(), before, `the target's own state (${bound === own ? 'its own viewport and scissor' : 'the defaults'})`);
    }
    // The canvas, as before: its own viewport and scissor.
    canvas(true); renderer.setViewport(10, 20, 640, 360); renderer.setScissor(5, 5, 100, 100);
    before = snapshot(); render();
    assert.deepEqual(snapshot(), before, 'the canvas');
  } finally { pass.dispose(); target.dispose(); own.dispose(); }
});

// ---- #16 (the timer half): a disjoint ----

test('review 3 #16: a disjoint drops the query open across it as well as the queued ones', () => {
  const { renderer, state } = passRenderer(true);
  const timer = createFrameTimer(renderer);
  /** One frame as the real pass runs it: the query opens, the ladder polls inside the frame, the query closes. */
  const frame = (gpuMs: number, disjoint = false) => {
    state.gpuMs = gpuMs;
    timer.begin();
    state.disjoint = disjoint; // GPU_DISJOINT_EXT reads true once, at the poll after the event
    const polled = timer.poll();
    state.disjoint = false;
    timer.end(); state.frame++;
    return polled;
  };
  try {
    assert.deepEqual([frame(5), frame(5), frame(5)], [null, 5, 5]);
    // The disjoint (a GPU reset, a clock change) happens while this frame's query runs: its 900 ms is undefined.
    assert.equal(frame(900, true), null, 'the poll that sees the disjoint has nothing');
    const after = [frame(5), frame(5), frame(5)];
    assert.ok(!after.includes(900), `the frame open across the disjoint is never read: ${JSON.stringify(after)}`);
    assert.deepEqual(after, [null, 5, 5]);
    assert.equal(timer.open, false);
  } finally { timer.dispose(); }
});

// ---- #15: a caster that leaves the static layer ----

test('review 3 #15: a plant taken off the static layer keeps casting in the moving shadow draw at once', async () => {
  const { createRealPass } = await loadPass();
  const { renderer } = passRenderer();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const light = new THREE.DirectionalLight(0xffffff, 2);
  light.castShadow = true; scene.add(light, light.target);
  markStaticShadowLight(light);
  const plant = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  plant.castShadow = true; markStaticCaster(plant); scene.add(plant);
  scene.updateMatrixWorld(true);
  // three's renderer hands every render to its shadow map, which draws only while it may update.
  type Draw = { view: THREE.Camera; lights: THREE.Light[]; plantCasts: boolean };
  const draws: Draw[] = [];
  const shadowMap = { enabled: true, autoUpdate: true, needsUpdate: false,
    render(lights: THREE.Light[], _scene: THREE.Scene, view: THREE.Camera) {
      if (this.autoUpdate || this.needsUpdate) draws.push({ view, lights: [...lights], plantCasts: plant.castShadow });
    } };
  const base = renderer.render.bind(renderer);
  Object.assign(renderer, { shadowMap, render(object: THREE.Object3D, view: THREE.Camera) {
    if ((object as THREE.Scene).isScene) renderer.shadowMap.render([], object as THREE.Scene, view); base(object, view);
  } });
  const pass = createRealPass(renderer);
  const staticBit = 1 << REAL_STATIC_CASTER_LAYER;
  /** The plant's casting in the static lights' moving draw of one frame (the draw whose view sees more than the static layer). */
  const frame = () => {
    draws.length = 0;
    pass.beginFrame(); pass.render(scene, camera, 1280, 720, 0);
    const moving = draws.filter(draw => draw.lights.includes(light) && draw.view.layers.mask !== staticBit);
    assert.equal(moving.length, 1, 'one moving draw of the static light a frame');
    assert.equal(plant.castShadow, true, 'put back after the draw');
    return moving[0]!.plantCasts;
  };
  try {
    // A few frames in (the first ones find the casters again as the static light appears).
    for (let i = 0; i < 3; i++) assert.equal(frame(), false, 'a static plant is held out of the moving draw (its depth comes from the cache)');
    // light.stillPlants off: LIGHT takes the plant off the static layer and has the cache redrawn without it.
    plant.layers.disable(REAL_STATIC_CASTER_LAYER); light.shadow.needsUpdate = true;
    const after = Array.from({ length: 5 }, frame);
    assert.deepEqual(after, [true, true, true, true, true], 'no longer static: it casts in the moving draw from the next frame');
    // The list is found again without it (round 27: the census walks a share of the scene a frame); it keeps casting.
    for (let i = 0; i < 121; i++) assert.equal(frame(), true);
    // Marked static again: in both maps until the census finds it (the same depth twice, merged LessEqual: the map is
    // what it would be), then held out of the moving draw: this small scene's walk takes a frame.
    markStaticCaster(plant); light.shadow.needsUpdate = true;
    let held = 0;
    for (let i = 0; i < 100 && held === 0; i++) if (!frame()) held = i + 1;
    assert.ok(held > 0 && held <= 2, `found again within a walk (frame ${held})`);
    for (let i = 0; i < 10; i++) assert.equal(frame(), false, 'and held out from then on');
  } finally { pass.dispose(); plant.geometry.dispose(); plant.material.dispose(); }
});
