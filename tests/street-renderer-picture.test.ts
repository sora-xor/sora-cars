import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// The street race renderer (src/game/street/renderer.ts) in node: its 3D world module (three/world.ts, Vite-only
// imports) is replaced by a stub with no world, and the browser objects it touches are stand-ins.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '../three/world' && context.parentURL?.endsWith('/src/game/street/renderer.ts')) {
      const world = `
        export function getRaceWorld() { return null; }
        export function streetBackdrop() { throw new Error('An empty frame should not build scenery'); }
      `;
      return { url: `data:text/javascript,${encodeURIComponent(world)}`, shortCircuit: true };
    }
    return next(specifier, context);
  },
  // Vite's import.meta.env (the asset base) does not exist in node.
  load(url, context, next) {
    const loaded = next(url, context);
    if (!url.endsWith('/src/game/street/renderer.ts') || loaded.source == null) return loaded;
    return { ...loaded, source: String(loaded.source).replaceAll('import.meta.env.BASE_URL', '"/"') };
  },
});
const store = new Map<string, string>();
Object.assign(globalThis, {
  window: { location: { search: '' }, localStorage: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value) },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), devicePixelRatio: 2 },
  Image: class { src = ''; complete = false; naturalWidth = 0; },
  document: { createElement: () => canvas(), fonts: { ready: new Promise(() => {}) } },
});

/** A 2D context that accepts every call. */
function context(canvas: object): CanvasRenderingContext2D {
  const any: object = new Proxy(function () {}, {
    get: (_, key) => key === Symbol.toPrimitive ? () => 0 : key === 'width' ? 0 : any,
    apply: () => any,
  });
  const values: Record<string | symbol, unknown> = { canvas };
  return new Proxy({}, {
    get: (_, key) => key in values ? values[key] : any,
    set: (_, key, value) => { values[key] = value; return true; },
  }) as CanvasRenderingContext2D;
}
/** A race canvas laid out 1920 x 1080 CSS pixels (a 4K display at device pixel ratio 2). */
function canvas(): HTMLCanvasElement {
  const element = { width: 300, height: 150, dataset: {}, style: {}, getBoundingClientRect: () => ({ width: 1920, height: 1080 }) } as unknown as HTMLCanvasElement;
  (element as unknown as { getContext: () => CanvasRenderingContext2D }).getContext = () => context(element);
  return element;
}

const { StreetRaceRenderer } = await import('../src/game/street/renderer');
const { setDrawablePictures, setPicture } = await import('../src/game/three/graphics');
type Renderer = InstanceType<typeof StreetRaceRenderer>;
// A frame with no player: the renderer sizes its canvas, clears it and returns.
const draw = (renderer: Renderer) => renderer.draw({ samples: [] } as unknown as Parameters<Renderer['draw']>[0], { tick: 0, cars: [] },
  { playerSlot: 0 } as unknown as Parameters<Renderer['draw']>[2], 1);

test('round 26 review3 #9: the street race canvas is sized again for the picture\'s pixel cap when it changes', () => {
  try {
    // Settings -> Picture: real to pixel and clean, and back.
    setPicture('real'); setDrawablePictures(['pixel', 'clean', 'real']);
    const element = canvas(), renderer = new StreetRaceRenderer(element);
    assert.deepEqual([element.width, element.height], [3840, 2160], 'the real picture presents at the display\'s size');
    setPicture('pixel'); draw(renderer);
    assert.deepEqual([element.width, element.height], [1920, 1080], 'pixel: about 1080p again at its next frame');
    setPicture('clean'); draw(renderer);
    assert.deepEqual([element.width, element.height], [1920, 1080]);
    setPicture('real'); draw(renderer);
    assert.deepEqual([element.width, element.height], [3840, 2160]);
    // Real asked for, sized before the GPU probe; the probe finds the GPU cannot draw it and the race draws pixel.
    setDrawablePictures(null);
    const probed = canvas(), first = new StreetRaceRenderer(probed);
    assert.deepEqual([probed.width, probed.height], [3840, 2160]);
    setDrawablePictures(['pixel', 'clean']); draw(first);
    assert.deepEqual([probed.width, probed.height], [1920, 1080], 'after the probe: the picture actually drawn');
  } finally { setPicture('pixel'); setDrawablePictures(null); }
});
