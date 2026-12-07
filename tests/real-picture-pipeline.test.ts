import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { carGrid, gridClipRemap } from '../src/game/three/real/car-fallback';
import { realGlossFragment, realGlossKey } from '../src/game/three/real/gloss';
import { cubeUvDefines } from '../src/game/three/real/pass-math';
import { createScaleController, haltonJitter } from '../src/game/three/real/scale';

const physical = THREE.ShaderLib.physical.fragmentShader;
const basic = THREE.ShaderLib.basic.fragmentShader;

test('gloss: written to alpha after the last built-in chunk, computed after the lights, env specular removed once', () => {
  const out = realGlossFragment(physical, 'wetness * 0.9');
  assert.ok(out.startsWith('uniform float soraRealSsrOn;\nfloat soraRealGloss = 0.0;\n'));
  const lights = out.indexOf('#include <lights_fragment_end>');
  const compute = out.indexOf('soraRealGloss = clamp(float(wetness * 0.9), 0.0, 1.0);');
  const remove = out.indexOf('reflectedLight.indirectSpecular *= 1.0 - soraRealGloss * soraRealSsrOn;');
  const dithering = out.indexOf('#include <dithering_fragment>');
  const write = out.indexOf('gl_FragColor.a = 1.0 - soraRealGloss;');
  assert.ok(lights > 0 && compute > lights && remove > compute, 'gloss is computed after the lights, then removes env specular');
  assert.ok(write > dithering && write > out.indexOf('#include <premultiplied_alpha_fragment>'), 'alpha is written after premultiplied alpha and dithering');
  assert.equal(out.split('gl_FragColor.a = 1.0 - soraRealGloss;').length, 2, 'one alpha write');
  assert.match(out, /clearcoatSpecularIndirect \*= 1\.0 - soraRealGloss \* soraRealSsrOn;/);
});

test('gloss: materials without lights compute it before opaque_fragment; unknown layouts are refused', () => {
  const out = realGlossFragment(basic, '0.5');
  assert.ok(out.indexOf('soraRealGloss = clamp(float(0.5), 0.0, 1.0);') < out.indexOf('#include <opaque_fragment>'));
  assert.ok(!out.includes('reflectedLight.indirectSpecular *='), 'no lights, nothing to remove');
  assert.throws(() => realGlossFragment('void main() { gl_FragColor = vec4(1.0); }', '1.0'), /opaque_fragment/);
  assert.notEqual(realGlossKey('a'), realGlossKey('b'), 'each expression is its own program');
});

test('car grid: whole-pixel square cells from the output height, covering the output from its top-left', () => {
  assert.deepEqual(carGrid(1920, 1080), { cell: 3, cellsWide: 640, cellsHigh: 360 });
  assert.deepEqual(carGrid(2560, 1440), { cell: 4, cellsWide: 640, cellsHigh: 360 });
  assert.deepEqual(carGrid(1672, 941), { cell: 3, cellsWide: 558, cellsHigh: 314 });
  assert.deepEqual(carGrid(300, 200), { cell: 1, cellsWide: 300, cellsHigh: 200 });
  for (const [w, h] of [[1672, 941], [1366, 768], [3456, 2234]] as const) {
    const grid = carGrid(w, h);
    assert.ok(grid.cellsWide * grid.cell >= w && (grid.cellsWide - 1) * grid.cell < w);
    assert.ok(grid.cellsHigh * grid.cell >= h && (grid.cellsHigh - 1) * grid.cell < h);
  }
});

test('car grid: the clip remap keeps the output top-left and pixel scale when the grid overhangs right and bottom', () => {
  const [sx, ox, sy, oy] = gridClipRemap(1672, 941, 1674, 942);
  const toGrid = (ndc: number, s: number, o: number) => ndc * s + o;
  // Output left edge and top edge stay at the grid's left and top edges.
  assert.ok(Math.abs(toGrid(-1, sx, ox) + 1) < 1e-12);
  assert.ok(Math.abs(toGrid(1, sy, oy) - 1) < 1e-12);
  // The output's right edge lands 2 px short of the grid's right edge, its bottom 1 px above the grid's bottom.
  assert.ok(Math.abs((toGrid(1, sx, ox) + 1) / 2 * 1674 - 1672) < 1e-9);
  assert.ok(Math.abs((1 - toGrid(-1, sy, oy)) / 2 * 942 - 941) < 1e-9);
});


test('scale controller (GPU timer): steps down under sustained load at once, up only with predicted headroom', () => {
  const c = createScaleController({ downFrames: 4, upFrames: 10 });
  const feed = (frames: number, gpu: number | null, interval = 16.7) => { for (let i = 0; i < frames; i++) c.update(interval, gpu); };
  assert.equal(c.scale, 1);
  feed(3, 19);
  assert.equal(c.scale, 1, 'a short spike does not step down');
  feed(1, 19);
  assert.equal(c.scale, 0.9, 'four frames over budget: one step down');
  feed(60, 13.5);
  assert.equal(c.scale, 0.9, '13.5 ms at .9 predicts ~16 ms at 1.0: over the headroom, stay');
  feed(30, 9);
  assert.equal(c.scale, 1, 'plenty of headroom: back up');
  feed(400, 40);
  assert.equal(c.scale, 0.5, 'never below the last step');
  c.reset();
  assert.equal(c.scale, 1);
});

test('scale controller (frame intervals only): down on dropped frames, probes up, backs off after a failed probe', () => {
  const c = createScaleController({ downFrames: 4, upFrames: 10 });
  const feed = (frames: number, interval: number) => { for (let i = 0; i < frames; i++) c.update(interval, null); };
  feed(4, 33.3);
  assert.equal(c.scale, 0.9);
  feed(4 + 9, 16.7);
  assert.equal(c.scale, 0.9, 'cool-down, then waits out the probe interval');
  feed(1, 16.7);
  assert.equal(c.scale, 1, 'probes up after the wait');
  feed(4 + 4, 33.3);
  assert.equal(c.scale, 0.9, 'the probe dropped frames: back down');
  feed(4 + 19, 16.7);
  assert.equal(c.scale, 0.9, 'the next probe waits twice as long');
  feed(1, 16.7);
  assert.equal(c.scale, 1);
  assert.equal(c.update(Number.NaN, null), 1, 'bad samples change nothing');
});

test('jitter: Halton(2,3) centred sub-pixel offsets, cycle of 8, mean near zero', () => {
  const samples = Array.from({ length: 8 }, (_, i) => haltonJitter(i));
  for (const [x, y] of samples) assert.ok(Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5);
  assert.deepEqual(haltonJitter(8), haltonJitter(0));
  assert.deepEqual(samples[0], [0, 1 / 3 - 0.5]);
  const mean = samples.reduce((m, [x, y]) => [m[0] + x / 8, m[1] + y / 8], [0, 0]);
  assert.ok(Math.abs(mean[0]) < 0.07 && Math.abs(mean[1]) < 0.07);
});

test('cube-UV defines match three r186 for a 256-high PMREM', () => {
  assert.deepEqual(cubeUvDefines(256), { CUBEUV_TEXEL_WIDTH: String(1 / 336), CUBEUV_TEXEL_HEIGHT: String(1 / 256), CUBEUV_MAX_MIP: '6.0' });
});
