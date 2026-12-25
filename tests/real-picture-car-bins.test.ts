import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { LAYER_MAX_QUADS } from '../src/game/three/pixel-art/pass';
import { bindCarLayer, carLayerEmptyBins, carLayerGrid, cellAt, LayerTiles } from '../src/game/three/real/car-layer';

// The shader addresses the 32 words as eight uvec4s in row-major order.
function empty(mask: Uint32Array, x: number, y: number) {
  const row = Math.floor(y / 64);
  return ((mask[4 * (row >> 2) + (row & 3)]! >>> Math.floor(x / 64)) & 1) === 1;
}

test('empty car bins exclude the entire sample footprint, including the last bit and a full-width rectangle', () => {
  const grid = carLayerGrid(2048, 2048, 2048);
  const mask = new Uint32Array(32);
  const rectangles = [
    [0, 0, 1, 1], [71, 71, 72, 72], [184, 320, 248, 376], [0, 930, 2048, 941],
    [104, 612, 738, 635], [1536, 1810, 2048, 1900], [2047, 2047, 2048, 2048],
  ];
  carLayerEmptyBins(grid, { count: rectangles.length, quads: Float32Array.from(rectangles.flat()),
    bounds: new THREE.Vector4(0, 0, 2048, 2048) }, mask);
  for (let y = 0; y < 2048; y += 64) for (let x = 0; x < 2048; x += 64) {
    const touches = rectangles.some(([l, b, r, t]) =>
      x - 8 < r && x + 64 + 8 > l && y - 8 < t && y + 64 + 8 > b);
    assert.equal(empty(mask, x, y), !touches, `bin at ${x},${y}`);
  }
});

test('odd and lifted grids preserve the shutter and trace at every corner through the two clearing frames', () => {
  for (const [w, h] of [[1440, 810], [1673, 941], [2561, 1441], [3841, 2161]]) {
    const grid = carLayerGrid(w, h), tiles = new LayerTiles(), mask = new Uint32Array(32);
    const lift = grid.artHeight * grid.cell - h;
    tiles.resize(grid.artWidth, grid.artHeight);
    const frame = (visible: boolean) => {
      tiles.begin();
      if (visible) tiles.mark(640, 128, 960, 320);
      carLayerEmptyBins(grid, tiles.finish(true) ? tiles : null, mask);
    };
    frame(false); frame(false);
    for (let age = 0; age <= 2; age++) {
      frame(age === 0);
      assert.equal(empty(mask, 0, 0), true, 'distant road skips the car fetches');
      for (const x of [640, 960]) for (const y of [128, 320]) {
        const px = x * grid.cell + (x === 640 ? .5 : -.5);
        const py = y * grid.cell - lift + (y === 128 ? .5 : -.5);
        for (const dx of [-3.2, 0, 3.2, 8]) for (const dy of [-3.2, 0, 3.2, 8]) {
          const [cx, cy] = cellAt(px - dx, py - dy, h, grid);
          assert.equal(empty(mask, cx, cy), false, 'the footprint can see an exported cell');
        }
      }
    }
    frame(false);
    assert.equal(empty(mask, 640, 128), true, 'old rectangles expire');
  }
});

test('whole draws, excess rectangles, oversized grids and missing metadata reset the empty mask', () => {
  const grid = carLayerGrid(1440, 810), tiles = new LayerTiles(), mask = new Uint32Array(32);
  const unknown = new Uint32Array(32);
  tiles.resize(grid.artWidth, grid.artHeight);
  for (const [size, cells] of [
    [grid, null], [grid, { ...tiles, count: LAYER_MAX_QUADS + 1 }],
    [carLayerGrid(2049, 810), tiles], [carLayerGrid(810, 2049), tiles],
  ] as const) {
    carLayerEmptyBins(size, cells, mask.fill(0xffffffff));
    assert.deepEqual(mask, unknown);
  }
  const uniforms: Record<string, THREE.IUniform> = {};
  const out = { color: new THREE.Texture(), depth: new THREE.Texture(), cell: 1, cellsWide: 1440, cellsHigh: 810 };
  const tiled = { ...out, emptyBins: mask.fill(0xffffffff) };
  bindCarLayer(uniforms, tiled);
  assert.equal(uniforms.carLayerEmpty.value, mask);
  bindCarLayer(uniforms, out);
  assert.deepEqual(uniforms.carLayerEmpty.value, unknown);
});
