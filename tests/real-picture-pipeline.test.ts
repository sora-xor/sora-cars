import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { carGrid, gridClipRemap } from '../src/game/three/real/car-fallback';
import { realGlossFragment, realGlossKey } from '../src/game/three/real/gloss';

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
