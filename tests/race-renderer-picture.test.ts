import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// The race renderer (src/game/renderer.ts) in node: its 3D world module (three/world.ts, Vite-only imports) is replaced by
// a stub whose world the test sets, and the browser objects it touches are stand-ins.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './three/world' && context.parentURL?.endsWith('/src/game/renderer.ts')) {
      return { url: `data:text/javascript,${encodeURIComponent('export function getRaceWorld() { return globalThis.__raceWorldStub ?? null; }')}`, shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const store = new Map<string, string>();
Object.assign(globalThis, {
  window: { location: { search: '' }, localStorage: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value) },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), devicePixelRatio: 2 },
  Image: class { src = ''; complete = false; naturalWidth = 0; },
  // The illustrated scenery's sprites (their strokes are not the race canvas's).
  document: { createElement: () => canvas(), fonts: { ready: new Promise(() => {}) } },
});

/** A 2D context that accepts every call and records the stroke colours set on it. */
function context(canvas: object, strokes: string[]): CanvasRenderingContext2D {
  const any: object = new Proxy(function () {}, {
    get: (_, key) => key === Symbol.toPrimitive ? () => 0 : key === 'width' ? 0 : any,
    apply: () => any,
  });
  const values: Record<string | symbol, unknown> = { canvas };
  return new Proxy({}, {
    get: (_, key) => key in values ? values[key] : any,
    set: (_, key, value) => { values[key] = value; if (key === 'strokeStyle') strokes.push(String(value)); return true; },
  }) as CanvasRenderingContext2D;
}
/** A race canvas laid out 1920 x 1080 CSS pixels (a 4K display at device pixel ratio 2). */
function canvas(strokes: string[] = []): HTMLCanvasElement {
  const element = { width: 300, height: 150, dataset: {}, style: {}, getBoundingClientRect: () => ({ width: 1920, height: 1080 }) } as unknown as HTMLCanvasElement;
  (element as unknown as { getContext: () => CanvasRenderingContext2D }).getContext = () => context(element, strokes);
  return element;
}
const stub = globalThis as unknown as { __raceWorldStub?: unknown };

const { RaceRenderer } = await import('../src/game/renderer');
const { projectCarRoundel } = await import('../src/game/car-roundel');
const { LIVERIES } = await import('../src/game/rules');
const { createRace } = await import('../src/game/engine');
const { setDrawablePictures, setPicture } = await import('../src/game/three/graphics');
const rainy = { rain: 1, wind: 0, objects: [] };

test('the Canvas fallback shares one SORA stamp across the hatch, wheel caps and projected panels', () => {
  const renderer = new RaceRenderer(canvas()), ctx = renderer.ctx;
  const stamps: CanvasImageSource[] = [], transforms: number[][] = [];
  ctx.drawImage = image => { stamps.push(image); };
  renderer.drawCar(0, 0, 36, LIVERIES[0]!);
  assert.equal(stamps.length, 0, 'tiny opponents keep their silhouette');
  renderer.drawCar(0, 0, 140, LIVERIES[0]!);
  assert.equal(stamps.length, 1, 'one rear-glass decal');
  renderer.drawShowroom(0, 1);
  assert.equal(stamps.length, 3, 'both visible caps');

  ctx.transform = (...matrix) => { transforms.push(matrix); };
  const centre = { x: 80, y: 40 }, right = { x: 92, y: 44 };
  projectCarRoundel(ctx, centre, right, { x: 80, y: 41 });
  projectCarRoundel(ctx, centre, right, { x: 80, y: 28 });
  projectCarRoundel(ctx, centre, right, null);
  assert.equal(transforms.length, 0, 'edge on, rear facing and clipped panels skip the stamp');
  projectCarRoundel(ctx, centre, right, { x: 78, y: 46 });
  assert.deepEqual(transforms, [[12, 4, -2, 6, 80, 40]]);
  assert.equal(stamps.length, 4);
  assert.equal(new Set(stamps).size, 1);
});

test('round 26 review3 #11: the 2D compatibility renderer draws its rain when WebGL failed before the probe', () => {
  try {
    setPicture('real'); setDrawablePictures(null); stub.__raceWorldStub = null;
    const strokes: string[] = [];
    const renderer = new RaceRenderer(canvas(strokes));
    renderer.draw(createRace(0, 4), { playerSlot: 0, names: [], skins: [], environment: rainy, hud: false }, 1);
    assert.ok(strokes.some(colour => colour === 'rgba(156,191,216,.17)' || colour === 'rgba(189,220,239,.32)'), 'the 2D rain is drawn');
  } finally { setPicture('pixel'); setDrawablePictures(null); stub.__raceWorldStub = undefined; }
});

test('round 26 review3 #11: over a real-picture 3D world the 2D rain stays off (the world draws its own)', () => {
  try {
    setPicture('real'); setDrawablePictures(['pixel', 'clean', 'real']);
    const strokes: string[] = [];
    stub.__raceWorldStub = { renderArcade: () => ({}) };
    const renderer = new RaceRenderer(canvas(strokes));
    renderer.draw(createRace(0, 4), { playerSlot: 0, names: [], skins: [], environment: rainy, hud: false }, 1);
    assert.deepEqual(strokes, [], 'no 2D rain over the real world');
    setPicture('pixel');
    renderer.draw(createRace(0, 4), { playerSlot: 0, names: [], skins: [], environment: rainy, hud: false }, 1);
    assert.ok(strokes.length > 0, 'the pixel and clean worlds keep their 2D rain');
  } finally { setPicture('pixel'); setDrawablePictures(null); stub.__raceWorldStub = undefined; }
});

test('Real HUD reuses its gradient across corners and frames while sizing each readout independently', () => {
  try {
    stub.__raceWorldStub = { renderArcade: () => ({}) };
    const element = canvas(), renderer = new RaceRenderer(element);
    element.dataset.renderStyle = 'real';
    const sizes: number[][] = [];
    let gradients = 0;
    renderer.ctx.createRadialGradient = () => { gradients++; return { addColorStop() {} }; };
    renderer.ctx.scale = (x, y) => { sizes.push([x, y]); };
    const state = createRace(0, 4);
    const options = { playerSlot: 0, names: [], skins: [], storySummer: true, hud: true };
    renderer.draw(state, options, 1);
    renderer.width = 320;
    renderer.draw(state, options, 2);
    assert.equal(gradients, 1);
    assert.deepEqual(sizes, [[164, 148], [216, 117], [156, 97], [140, 120], [94, 63]]);
  } finally { stub.__raceWorldStub = undefined; }
});

test('round 26 review3 #9: the race canvas is sized again for the picture\'s pixel cap when it changes', () => {
  try {
    stub.__raceWorldStub = { renderArcade: () => ({}) };
    const draw = (renderer: InstanceType<typeof RaceRenderer>) =>
      renderer.draw(createRace(0, 4), { playerSlot: 0, names: [], skins: [], storySummer: true, hud: false }, 1);
    // Settings -> Picture: real to pixel and clean, and back.
    setPicture('real'); setDrawablePictures(['pixel', 'clean', 'real']);
    const element = canvas(), renderer = new RaceRenderer(element);
    assert.deepEqual([element.width, element.height], [3840, 2160], 'the real picture presents at the display\'s size');
    setPicture('pixel'); draw(renderer);
    assert.deepEqual([element.width, element.height], [1920, 1080], 'pixel: about 1080p again at its next frame');
    setPicture('clean'); draw(renderer);
    assert.deepEqual([element.width, element.height], [1920, 1080]);
    setPicture('real'); draw(renderer);
    assert.deepEqual([element.width, element.height], [3840, 2160]);
    // Real asked for, sized before the GPU probe; the probe finds the GPU cannot draw it and the race draws pixel.
    setDrawablePictures(null);
    const probed = canvas(), first = new RaceRenderer(probed);
    assert.deepEqual([probed.width, probed.height], [3840, 2160]);
    setDrawablePictures(['pixel', 'clean']); draw(first);
    assert.deepEqual([probed.width, probed.height], [1920, 1080], 'after the probe: the picture actually drawn');
  } finally { setPicture('pixel'); setDrawablePictures(null); stub.__raceWorldStub = undefined; }
});
