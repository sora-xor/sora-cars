import assert from 'node:assert/strict';
import test from 'node:test';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { kasugaLantern } from '../src/game/three/period-city/kasuga-lantern';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';

test('Kōfuku-ji has five screened storeys within the 50 m tower lot, only in Real', () => {
  const old = getPicture();
  function build(mode: Picture) {
    setPicture(mode);
    const b = new CityMeshBuilder(0, 0);
    buildLandmark(b, 'pagoda-kofukuji', () => .5);
    const geometries = b.finish();
    const lit = new Set<number>();
    for (const [key, geometry] of geometries) {
      const { min, max } = geometry.boundingBox!;
      assert.ok(min.x >= -9 && max.x <= 9 && min.z >= 1 && max.z <= 19);
      assert.ok(min.y > -.31 && max.y <= 50);
      if (key === 'metal') assert.equal(max.y, 50);
      if (key === 'lamp') {
        const points = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
        for (let i = 0; i < points.count; i++) {
          assert.equal(uv.getY(i), 3);
          lit.add(Math.floor((points.getY(i) - 1.4) / 6.3));
        }
      }
      geometry.dispose();
    }
    return Array.from(lit);
  }
  try {
    assert.deepEqual(build('clean'), []);
    assert.deepEqual(build('pixel'), []);
    assert.deepEqual(build('real'), [0, 1, 2, 3, 4]);
  } finally { setPicture(old); }
});

test('Kasuga lanterns stand inside the verge and restore the previous light animation', () => {
  const b = new CityMeshBuilder(0, 0);
  b.animation = [.4, 2];
  kasugaLantern(b, .9);
  assert.deepEqual(b.animation, [.4, 2]);
  assert.equal(b.beacons.length, 7);
  const meshes = b.finish();
  const window = meshes.get('lamp')!.boundingBox!;
  assert.ok(window.min.y < b.beacons[1]! && window.max.y > b.beacons[1]!);
  for (const mesh of meshes.values()) {
    const { min, max } = mesh.boundingBox!;
    assert.ok(Math.max(-min.x, -min.z, max.x, max.z) < .6);
    mesh.dispose();
  }
});

test('the Sarusawa end garden stays over the bank as cells split', () => {
  const old = getPicture();
  try {
    setPicture('real');
    const layout = createPeriodCityLayout({
      length: 180, circuit: false,
      poses: [0, 180].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 5 })),
    }, {
      groundHeightAt: () => 0, districtAt: () => 'forest', localsAt: () => ({ kind: 'deer', density: .15 }),
      open: [{ district: 'pond', side: -1, start: 0, end: 144 }],
      landmarks: [{ kind: 'pagoda-kofukuji', side: 1, p: 36, clearance: 40, length: 20, depth: 20 }],
    });
    const draw = (from: number, to: number) => {
      const b = new CityMeshBuilder(0, 0);
      buildOpenGround(b, layout, from, to);
      const meshes = b.finish();
      const stone = Array.from(meshes.get('stone')!.getAttribute('position').array);
      for (const mesh of meshes.values()) mesh.dispose();
      return { stone, plants: b.flora };
    };
    const full = draw(64, 180), a = draw(64, 128), c = draw(128, 180);
    for (const key of ['stone', 'plants'] as const) assert.deepEqual(full[key], [...a[key], ...c[key]]);
    const roots = [];
    for (let i = 0; i < c.plants.length; i += 10) {
      if (c.plants[i + 3]! > 142) roots.push(c.plants[i + 1]!);
    }
    assert.ok(roots.length > 3 && Math.min(...roots) < -40 && Math.max(...roots) < -9);
  } finally { setPicture(old); }
});
