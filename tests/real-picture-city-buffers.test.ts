import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { PeriodCity } from '../src/game/three/period-city';
import { BlockSurfaces } from '../src/game/three/period-city/block-surfaces';
import { CityBuffers } from '../src/game/three/period-city/city-buffers';
import { CityMeshBuilder, PAPER_LIGHT } from '../src/game/three/period-city/geometry';
import { prepareStreetMetal } from '../src/game/three/period-city/street-metal';

const transfer = 'transfer' in ArrayBuffer.prototype;
function surfaces(n: number, pool?: CityBuffers) {
  const b = new CityMeshBuilder(40, -75, true);
  b.frame(43, .4, -71, .35, 7);
  b.pattern = 3.25;
  b.window = [.33, 2];
  b.spill = { kind: 2, seed: .6, x0: 0, x1: 8, y0: 0, y1: 2, left: 1, right: 1, up: .2, down: .5 };
  for (let i = 0; i < n; i++) {
    b.tint(i % 2 ? '#b1733d' : '#ffe9aa');
    b.box('glass', i, i + .4, .8, 1.4, -.4, 0, '');
    b.box('wall', i, i + .4, 0, 2, 0, .5, '');
    const shade = () => b.box('lamp', i, i + .5, 2, 2.45, -.5, 0, '');
    if (i % 2) b.paperLight(PAPER_LIGHT.chochin, shade);
    else shade();
    b.smoothPaper('lamp', [1,0,0], [0,1,0], [0,0,1], [-1,0,0]);
  }
  b.face('lamp', [[0,0,0],[0,1,0],[1,0,0]], [0,0,-1]);
  return [...b.finishSlices(pool)].filter(r => r !== null);
}

test('reused city pages retain exact face order, attribute layout, paper gaps, normals, spill and bounds', () => {
  const pool = new CityBuffers();
  for (const [,g] of surfaces(64, pool)) {
    // Leave nonzero bytes behind even in unprinted regions.
    new Uint8Array(g.attributes.position!.array.buffer).fill(0xff);
    g.dispose();
    pool.retired(g);
  }
  const actual = surfaces(62, pool), expected = surfaces(62);
  assert.equal(actual.length, expected.length);
  for (const [i, [name, g]] of actual.entries()) {
    const [key, ref] = expected[i]!;
    assert.equal(name, key);
    assert.deepEqual(Object.keys(g.attributes), Object.keys(ref.attributes));
    assert.deepEqual(g.index!.array, ref.index!.array);
    assert.ok(g.boundingBox!.equals(ref.boundingBox!) && g.boundingSphere!.equals(ref.boundingSphere!));
    let bytes = g.index!.array.byteLength;
    for (const [id, a] of Object.entries(g.attributes)) {
      const b = ref.attributes[id]!;
      assert.equal(a.count, b.count);
      assert.equal(a.itemSize, b.itemSize);
      assert.equal(a.normalized, b.normalized);
      assert.deepEqual(a.array, b.array);
      bytes += a.array.byteLength;
    }
    if (transfer) assert.ok(g.attributes.position!.array.buffer.byteLength > bytes, 'reused a larger retired allocation');
    g.dispose(); ref.dispose();
  }
});

test('only completed disposal releases a city page, never the queue, a different owner or a replaced steel index', () => {
  const buffers = new CityBuffers(), group = new THREE.Group(), block = new THREE.Group();
  const city = Object.assign(Object.create(PeriodCity.prototype), { buffers, group, retiring: [] });
  const b = new CityMeshBuilder(0, 0);
  for (let i = 0; i < 2800; i++) b.box('metal', 8, 8.2, 0, 3, -i * .03, -i * .03 + .01, '');
  const g = [...b.finishSlices(buffers)].at(-1)![1];
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  const view = g.attributes.position!.array;
  const index = g.index!.array;
  assert.ok(index instanceof Uint32Array);
  const course = { length: 1000, circuit: false, poses: [0,500,1000].map(p =>
    ({ p, x: 0, y: 0, z: 600 - p, width: 4, heading: 0 })) };
  for (const _ of prepareStreetMetal(mesh, course, 600, new THREE.Vector3())) { /* consume slices */ }
  const packed = g.index!.array;
  assert.notEqual(packed, index);
  assert.deepEqual(packed.subarray(0, index.length), index);
  block.add(mesh);
  group.add(block);
  let disposed = 0;
  g.addEventListener('dispose', () => { assert.ok(view.byteLength); disposed++; });
  city.dispose({ group: block }, city.retiring);
  assert.equal(disposed, 0);
  assert.equal(block.parent, null);
  new CityBuffers().retired(g);
  assert.ok(view.byteLength);
  city.releaseRetired();
  assert.equal(disposed, 1);
  if (transfer) assert.equal(view.byteLength, 0, 'stale views cannot observe subsequent writes');
  assert.deepEqual(packed.subarray(0, index.length), index);
  mesh.material.dispose();
});

test('packed street rows remain independent of the retiring source and active neighbours', () => {
  const buffers = new CityBuffers(), rows = new BlockSurfaces(), material = new THREE.MeshBasicMaterial();
  const sources = Array.from({length: 5}, (_, i) => {
    const root = new THREE.Group(), b = new CityMeshBuilder(0, 0);
    for (let j = 0; j < 64; j++) b.box('wall', j, j + .8, 0, 3, 0, 1);
    const g = [...b.finishSlices(buffers)].at(-1)![1];
    const mesh = new THREE.Mesh(g, material);
    root.position.x = i * 80;
    root.add(mesh);
    rows.add(i, root, new Map([['wall',mesh]]));
    return g;
  });
  const packed: THREE.BufferGeometry[] = [];
  rows.prepare(true, packed);
  assert.equal(packed.length, 1);
  const view = packed[0]!.attributes.position!.array;
  const saved = view.slice();
  rows.remove(0, g => { g.dispose(); buffers.retired(g); });
  sources[0]!.dispose(); buffers.retired(sources[0]!);
  assert.deepEqual(view, saved);
  for (let i = 1; i < sources.length; i++) {
    assert.ok(sources[i]!.attributes.position!.array.byteLength);
    rows.remove(i);
    sources[i]!.dispose();
  }
  material.dispose();
});

test('idle storage is bounded, and a course change cancels outstanding ownership', { skip: !transfer }, () => {
  const pool = new CityBuffers(), a = new THREE.BufferGeometry(), b = new THREE.BufferGeometry();
  const large = new THREE.BufferGeometry(), next = new THREE.BufferGeometry();
  pool.acquire(large, 9 * 1024 * 1024);
  pool.acquire(next, 10 * 1024 * 1024);
  large.dispose(); pool.retired(large);
  next.dispose(); pool.retired(next);
  assert.equal(pool.acquire(new THREE.BufferGeometry(), 9 * 1024 * 1024 - 1)!.byteLength,
    9 * 1024 * 1024 - 1, 'the first spare was evicted before exceeding 16 MiB');
  pool.acquire(a, 40000);
  const live = pool.acquire(b, 39000)!;
  a.dispose(); pool.retired(a);
  pool.clear();
  b.dispose(); pool.retired(b);
  assert.ok(live.byteLength);
  assert.equal(pool.acquire(new THREE.BufferGeometry(), 38000)!.byteLength, 38000);
});
