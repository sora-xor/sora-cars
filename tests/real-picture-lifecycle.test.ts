import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { runnerImport } from 'vite';

/**
 * The race world's lifecycle (round 26 review 3: #1, #2, #4, #5, #10, #20), built for real in node: a stand-in WebGL 2
 * context (every call accepted; `checkFramebufferStatus` answers as `layouts` says, as the GPU probe reads it), a 2D
 * canvas that draws nothing, and the network held by the test (`fetches`): each request waits until the test answers it,
 * so a frame runs its CPU half and stops where the loading assets stop it, before any rendering.
 */
const fetches: { url: string; resolve: (response: unknown) => void; reject: (error: unknown) => void }[] = [];
const harness = { layouts: (_call: number) => true, lost: false };

function fakeGl(canvas: object) {
  const constants = new Map<string, number>();
  const c = (name: string) => { if (!constants.has(name)) constants.set(name, 0x10000 + constants.size); return constants.get(name)!; };
  let statusCalls = 0;
  const methods: Record<string, unknown> = {
    canvas, drawingBufferWidth: 1, drawingBufferHeight: 1,
    getParameter: (p: number) => p === c('VERSION') ? 'WebGL 2.0' : p === c('SHADING_LANGUAGE_VERSION') ? 'WebGL GLSL ES 3.00'
      : p === c('VIEWPORT') || p === c('SCISSOR_BOX') ? new Int32Array([0, 0, 1, 1]) : p === c('MAX_SAMPLES') ? 4 : 4096,
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getExtension: () => null, getSupportedExtensions: () => [],
    getContextAttributes: () => ({ alpha: false, antialias: false, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false }),
    checkFramebufferStatus: () => harness.layouts(statusCalls++) ? c('FRAMEBUFFER_COMPLETE') : c('FRAMEBUFFER_UNSUPPORTED'),
    getError: () => c('NO_ERROR'), isContextLost: () => harness.lost,
    getProgramInfoLog: () => '', getShaderInfoLog: () => '', getShaderSource: () => '',
  };
  return new Proxy({}, { get(_, key) {
    if (typeof key !== 'string') return undefined;
    if (key in methods) return methods[key];
    if (/^[A-Z0-9_]+$/.test(key)) return c(key);
    return () => ({});
  } });
}

function fake2d() {
  return new Proxy({}, { get(_, key) {
    if (key === 'getImageData' || key === 'createImageData') return (...size: number[]) => {
      const [w, h] = key === 'getImageData' ? [size[2]!, size[3]!] : [size[0]!, size[1]!];
      return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
    };
    if (key === 'measureText') return () => ({ width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 });
    if (key === 'createLinearGradient' || key === 'createRadialGradient' || key === 'createPattern') return () => ({ addColorStop() {} });
    return () => undefined;
  }, set() { return true; } });
}

const listeners = { addEventListener() {}, removeEventListener() {} };
const g = globalThis as Record<string, unknown>;
g.document = {
  fonts: { check: () => true, load: () => Promise.resolve([]), ready: Promise.resolve() },
  createElement: () => {
    const canvas: Record<string, unknown> = { width: 1, height: 1, style: {}, dataset: {}, ...listeners, setAttribute() {}, toDataURL: () => '' };
    canvas.getContext = (kind: string) => kind === '2d' ? fake2d() : kind === 'webgl2' ? fakeGl(canvas) : null;
    return canvas;
  },
  createElementNS: () => ({ ...listeners, set src(_url: string) {} }),
};
g.Image = class { decoding = ''; addEventListener() {} removeEventListener() {} set src(_url: string) {} decode() { return Promise.resolve(); } };
g.Request = class { constructor(readonly url: string) {} };
g.fetch = (request: string | { url: string }) => new Promise((resolve, reject) =>
  fetches.push({ url: typeof request === 'string' ? request : request.url, resolve, reject }));
g.window = { location: { search: '' }, matchMedia: () => ({ matches: false, ...listeners }), localStorage: { getItem: () => null, setItem() {} } };

const { module: life } = await runnerImport<typeof import('./helpers/race-world-lifecycle-entry')>(
  fileURLToPath(new URL('./helpers/race-world-lifecycle-entry.ts', import.meta.url)));

/** The world's private parts, as the tests reach them. */
type World = Record<string, any>;
function canvas() { return { dataset: {} as Record<string, string>, width: 640, height: 360 }; }
function build(output = canvas()): World { return new life.RaceWorld(output as unknown as HTMLCanvasElement) as unknown as World; }
const raceWorld = (output: ReturnType<typeof canvas>) => life.getRaceWorld(output as unknown as HTMLCanvasElement) as unknown as World | null;
/** Answers every request made so far with a network failure; `settled` once the loaders have heard. */
function offline() { for (const request of fetches.splice(0)) request.reject(new TypeError('offline')); }
const settled = () => new Promise(resolve => setTimeout(resolve, 100));
async function until(done: () => boolean, ms = 10_000) {
  const end = Date.now() + ms;
  while (!done() && Date.now() < end) await new Promise(resolve => setTimeout(resolve, 5));
  return done();
}

/** A 1 x 1 Radiance HDR, as the dusk lighting's file arrives. */
function hdr() {
  const header = new TextEncoder().encode('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 1 +X 1\n');
  const bytes = new Uint8Array(header.length + 4); bytes.set(header); bytes.set([128, 128, 128, 129], header.length);
  return { status: 200, body: undefined, headers: new Headers(), arrayBuffer: async () => bytes.buffer };
}
/** Answers the requests made so far for `path` with `response`. */
function answer(path: string, response: unknown) {
  for (let i = fetches.length - 1; i >= 0; i--) if (fetches[i]!.url.endsWith(path)) fetches.splice(i, 1)[0]!.resolve(response);
}
const quiet = (t: TestContext) => ({ errors: t.mock.method(console, 'error', () => {}), warnings: t.mock.method(console, 'warn', () => {}) });
const LOADS = ['lightingAsset', 'understoryAsset', 'sceneryAsset', 'carAsset'] as const;

test('a world disposed while it loads writes nothing on its canvas when its loads fail (review 3 #1)', async t => {
  const { errors } = quiet(t);
  life.setPicture('pixel'); life.setDrawablePictures(null); harness.layouts = () => true;
  const output = canvas(), world = build(output);
  world.dispose();
  // getRaceWorld builds the next world on the same canvas: the readiness there is the next world's own.
  for (const key of LOADS) output.dataset[key] = 'loading';
  offline();
  const failed = () => errors.mock.calls.map(call => String(call.arguments[0]));
  assert.ok(await until(() => ['Dusk lighting', 'Forest understory', 'Detailed roadside', 'Detailed vehicle']
    .every(what => failed().some(message => message.startsWith(what)))), `every load failed: ${failed()}`);
  assert.deepEqual(LOADS.map(key => output.dataset[key]), ['loading', 'loading', 'loading', 'loading'],
    'the dead world\'s failures are not the next world\'s');
});

test('a world replaced while its lighting loads leaves it unused: nothing drawn with its lost renderer (review 3 #1)', async t => {
  quiet(t);
  life.setPicture('pixel'); life.setDrawablePictures(null); harness.layouts = () => true;
  const output = canvas();
  const old = raceWorld(output)!;
  // A Settings change across the picture families: the old world goes, a real one takes the canvas.
  life.setPicture('real');
  const next = raceWorld(output);
  assert.ok(next && next !== old && next.realPicture);
  const drawn = t.mock.method(old.renderer, 'setRenderTarget');
  answer('/lighting/qwantani-dusk.hdr', hdr());
  assert.ok(await until(() => output.dataset.lightingAsset === 'detailed'), 'the next world\'s lighting arrived');
  assert.ok(next.lightingTarget, 'and it filtered it');
  assert.equal(old.lightingTarget, undefined, 'the old world filtered nothing');
  assert.equal(old.scene.environment, null);
  assert.equal(drawn.mock.callCount(), 0, 'its lost renderer drew nothing');
  offline(); await settled();
});

test('a disposed world releases the understory and the cars that arrive late, and places no scenery (review 3 #1)', async t => {
  quiet(t);
  life.setPicture('pixel'); life.setDrawablePictures(null); harness.layouts = () => true;
  const output = canvas(), world = build(output);
  world.dispose();
  for (const key of LOADS) output.dataset[key] = 'loading';
  const released: string[] = [];
  const understory = { group: new THREE.Group(), dispose: () => released.push('understory') };
  world.understoryLoaded(understory);
  const cars = [0, 1].map(i => ({ group: new THREE.Group(), dispose: () => released.push(`car ${i}`) }));
  const placeholders = [...world.cars];
  world.carFleetLoaded(cars);
  world.sceneryPlaced();
  assert.deepEqual(released, ['understory', 'car 0', 'car 1'], 'released, not kept');
  assert.equal(world.understory, null);
  assert.deepEqual(world.cars, placeholders);
  assert.equal(world.cityBatch, undefined, 'no city blocks batched');
  assert.deepEqual(LOADS.map(key => output.dataset[key]), ['loading', 'loading', 'loading', 'loading']);
  offline(); await settled();
});

test('disposing a world ends its warm-up\'s wait for a program its lost context never completes (review 3 #2)', async t => {
  quiet(t);
  life.setPicture('pixel'); life.setDrawablePictures(null); harness.layouts = () => true;
  const world = build();
  // The last first-use step of a course's warm-up (readyForDrawing), waiting for a program the driver still links.
  let recovered = false;
  world.renderer.info.programs = [{ usedTimes: 1, isReady: () => recovered, getUniforms() {} }];
  const warming = world.readyForDrawing([], world.warmGeneration);
  await new Promise(resolve => setTimeout(resolve, 30));
  world.dispose();
  try {
    const outcome = await Promise.race([warming.then(() => 'ended'), new Promise(resolve => setTimeout(resolve, 3000, 'still polling'))]);
    assert.equal(outcome, 'ended', 'the disposed world is not kept alive on a 10 ms timer');
  } finally { recovered = true; }
  offline(); await settled();
});

test('disposing a real world lets go of its published frame: its camera and cars, and through them its scene (review 3 #5)', async t => {
  quiet(t);
  life.setDrawablePictures(null); harness.layouts = () => true;
  life.setPicture('real');
  const real = build();
  assert.ok(real.realPicture);
  // As draw() publishes the frame every real frame (real/frame.ts).
  const publish = (world: World) => life.publishRealFrame({ camera: world.camera, view: 'chase', time: 1, cars: world.cars.map((model: World) => model.group),
    playerSlot: 0, rain: 0, wetness: 0, night: 1, reset: false }, [{ lens: new THREE.Vector3() }], new THREE.Color(), 1);
  publish(real);
  assert.equal(life.realFrame.cars[0]!.parent, real.scene);
  // A pixel world going does not touch the real world's frame.
  life.setPicture('pixel');
  build().dispose();
  assert.equal(life.realFrame.camera, real.camera);
  real.dispose();
  assert.equal(life.realFrame.camera, null);
  assert.deepEqual(life.realFrame.cars, []);
  assert.deepEqual(life.realFrame.lamps, []);
  assert.equal(life.realFrame.reset, true, 'the next real world starts its history afresh');
  offline(); await settled();
});

test('a cold ?picture=real on a GPU that cannot draw real builds the fallback\'s forest and tail lamps (review 3 #4)', async t => {
  quiet(t);
  // The page's first world: nothing probed yet. The GPU renders the pixel and clean layouts (hdrDepth, hdrMultisampled,
  // float, cellResolve), not the real picture's (hdrDepthTexture, hdrTriple).
  life.setPicture('real'); life.setDrawablePictures(null); harness.layouts = call => call < 4;
  const output = canvas(), world = build(output);
  assert.equal(output.dataset.drawablePictures, 'pixel clean');
  assert.equal(world.realPicture, false, 'the race falls back to pixel');
  assert.equal(world.tailStreaks.real, false, 'the pixel picture\'s tail lamps, not the real glow');
  const crowns = world.forestMass.group.children.map((mesh: World) => String(mesh.material.name));
  assert.ok(crowns.length > 0 && crowns.every((name: string) => !name.startsWith('r26-')), `the painted forest, not the photographed one: ${crowns}`);
  world.dispose(); offline(); await settled();
});

test('the forest, the tail lamps and the far lamps keep their place in the build order on a GPU that draws every picture (review 3 #4)', async t => {
  // three sorts opaque draws by material id, and equal depths by object id: built after the probe, they are still made
  // after the sky and the road and before everything the constructor builds, so pixel and clean draw what they drew.
  quiet(t);
  for (const picture of ['pixel', 'clean'] as const) {
    life.setPicture(picture); life.setDrawablePictures(null); harness.layouts = () => true;
    const world = build();
    const objects = [world.paintedSky.mesh, world.road, world.forestMass.group, world.tailStreaks.mesh, world.lampFarLights.points, world.posts];
    // (The far lamps share the period city's one material, made with the module.)
    const materials = [world.paintedSky.mesh, world.forestMass.group.children[0], world.tailStreaks.mesh, world.posts]
      .map((object: World) => object.material);
    for (const [what, list] of [['objects', objects], ['materials', materials]] as const)
      assert.deepEqual(list.map((item: World) => item.id), list.map((item: World) => item.id).sort((a: number, b: number) => a - b), `${picture}: ${what}`);
    world.dispose();
  }
  offline(); await settled();
});

test('a context interruption uses the road fallback until the existing world can draw again', async t => {
  quiet(t);
  t.after(() => { harness.lost = false; });
  life.setPicture('real'); life.setDrawablePictures(null); harness.layouts = () => true;
  const output = canvas(), original = raceWorld(output);
  assert.ok(original);
  const pending = fetches.length;
  harness.lost = true;
  assert.equal(raceWorld(output), null);
  assert.equal(output.dataset.renderer, 'webgl-recovering');
  assert.equal(raceWorld(output), null);
  assert.equal(fetches.length, pending, 'no repeated asset requests while the GPU is unavailable');
  harness.lost = false;
  assert.equal(raceWorld(output), original);
  original.dispose();
  offline(); await settled();
});

test('a GPU probe that failed while the context was lost is tried again when the picture changes family (review 3 #10)', async t => {
  const { warnings } = quiet(t);
  const attempts = () => warnings.mock.calls.filter(call => String(call.arguments[0]).startsWith('3D renderer unavailable')).length;
  for (const [failed, next] of [['real', 'pixel'], ['pixel', 'real']] as const) {
    const output = canvas(), before = attempts();
    // A lost context: every framebuffer layout fails, so the probe finds no picture it can draw.
    life.setPicture(failed); life.setDrawablePictures(null); harness.layouts = () => false;
    assert.equal(raceWorld(output), null);
    assert.equal(output.dataset.renderer, 'canvas-compatibility');
    assert.equal(raceWorld(output), null, `${failed}: the same request keeps the compatibility renderer`);
    assert.equal(attempts(), before + 1, `${failed}: not rebuilt every frame`);
    // The GPU is back, and the player picks a picture of the other family.
    harness.layouts = () => true;
    life.setPicture(next);
    const world = raceWorld(output);
    assert.ok(world, `${failed} then ${next}: built again`);
    assert.equal(world.realPicture, next === 'real');
    world.dispose();
  }
  offline(); await settled();
});

test('on a camera cut the real sky\'s stars and moon take this frame\'s camera, not the last one\'s (review 3 #20)', async t => {
  quiet(t);
  life.setPicture('real'); life.setDrawablePictures(null); harness.layouts = () => true;
  const world = build();
  // Arcade 0, the moonlit mountain: a clear night, stars and moon drawn. The frames' CPU half runs (the assets are still
  // loading, so nothing is rendered).
  const state = life.createRace(0, 8), options = { playerSlot: 0, names: [], skins: [0, 1, 2, 3, 4, 5, 0, 1] };
  world.renderArcade(state, { ...options, camera: 'chase' }, 0);
  world.renderArcade(state, { ...options, camera: 'bumper' }, 1 / 60);
  const stars = world.realRig.stars;
  assert.ok(stars.mesh.visible, 'a starry night');
  world.camera.updateMatrixWorld();
  const drawn = stars.uniforms.starsCameraWorld.value.elements as number[], camera = world.camera.matrixWorld.elements as number[];
  assert.ok(drawn.every((value, i) => Math.abs(value - camera[i]!) < 1e-9), `the bumper camera's orientation: ${drawn.slice(0, 3)} against ${camera.slice(0, 3)}`);
  world.dispose(); offline(); await settled();
});
