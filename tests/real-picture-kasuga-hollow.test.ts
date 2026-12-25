import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { runnerImport } from 'vite';
import { publishedStreetBundle } from './helpers/published-street';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { kasugaBasin, KASUGA_BEND } from '../src/game/three/period-city/kasuga-hollow';
import { roadPlantingClear } from '../src/game/three/period-city/planting';

const { track } = publishedStreetBundle('nara-1986');
const course = {
  circuit: false, length: track.lengthMm / 1000,
  poses: track.samples.map(s => ({ p: s.progressMm! / 1000, x: -s.eastMm! / 1000, z: s.northMm! / 1000,
    y: s.elevationMm! / 1000, heading: -s.headingMicroturn! * Math.PI * 2 / 1e6, width: s.halfWidthMm! / 1000 })),
};

function build(from = 3680, to = 3760, summer = false, picture: Picture = 'real') {
  const old = getPicture(), b = new CityMeshBuilder(0, 0);
  try {
    setPicture(picture);
    const layout = createPeriodCityLayout({ ...course, storySummer: summer }, {
      groundHeightAt: () => null, vegetationGroundHeightAt: (x, z) => kasugaBasin(x, z, 165),
      districtAt: () => 'forest', localsAt: () => ({ kind: 'deer', density: .03 }),
    });
    buildOpenGround(b, layout, from, to);
    const mesh = b.finish(), water = mesh.get('water');
    const positions = Array.from(water?.getAttribute('position').array ?? []);
    for (const geometry of mesh.values()) geometry.dispose();
    return { positions, flora: b.flora };
  } finally { setPicture(old); }
}

test('the pool stays level and its bank keeps clear of every Nara switchback', async t => {
  const { module: { createSlopeTerrain } } = await runnerImport<typeof import('../src/game/three/terrain')>(
    fileURLToPath(new URL('../src/game/three/terrain.ts', import.meta.url)));
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const slope = createSlopeTerrain(course.poses, [kasugaBasin], p => p > 2600);
  // The woodland should descend toward the lower road as it runs out
  // of samples. A return to the upper road height here exposes a spike.
  const shoulder = [-2644, -2614, -2584, -2560].map(x => slope.heightAt(x, 1388));
  assert.ok(shoulder.every(Number.isFinite));
  assert.ok(shoulder[0] > 250 && shoulder[3] < 220);
  for (let i = 1; i < shoulder.length; i++) assert.ok(shoulder[i] < shoulder[i - 1]);
  const { positions, flora } = build();
  assert.ok(positions.length > 0 && flora.length > 0);
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0), level = positions[1]!;
  for (const [i, x] of positions.entries()) {
    if (i % 3 !== 0) continue;
    const z = positions[i + 2]!;
    assert.equal(positions[i + 1], level);
    assert.ok(roadPlantingClear(course, x, z, 12));
    ray.set(new THREE.Vector3(x, 260, z), down);
    const hit = ray.intersectObject(slope.group)[0]!;
    assert.ok(hit);
    if (i % 12) assert.ok(hit.point.y > level, 'water edge must be hidden below the hillside');
    else assert.ok(hit.point.y < level, 'the bed lies under the water');
  }
  for (let i = 0; i < flora.length; i += 10)
    assert.ok(roadPlantingClear(course, flora[i + 1]!, flora[i + 3]!, 1.6));
  for (const at of course.poses) for (const side of [-1, 1])
    assert.equal(kasugaBasin(at.x + Math.cos(at.heading) * (at.width + 5) * side,
      at.z - Math.sin(at.heading) * (at.width + 5) * side, at.y), at.y);
});

test('the Kasuga meadow and pool are stable across chunk cuts and seasons, in Real only', () => {
  const all = build(), summer = build(3680, 3760, true);
  assert.deepEqual(build(KASUGA_BEND), all);
  assert.deepEqual(build(3680, KASUGA_BEND), { positions: [], flora: [] });
  assert.deepEqual(summer.positions, all.positions);
  assert.equal(summer.flora.length, all.flora.length);
  for (let i = 0; i < all.flora.length; i += 10) {
    assert.deepEqual(summer.flora.slice(i, i + 6), all.flora.slice(i, i + 6));
    assert.ok(summer.flora[i + 6]! < summer.flora[i + 7]!);
  }
  for (const picture of ['pixel', 'clean'] as const)
    assert.deepEqual(build(3680, 3760, false, picture), { positions: [], flora: [] });
});
