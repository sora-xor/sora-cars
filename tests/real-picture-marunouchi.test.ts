import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setPicture } from '../src/game/three/graphics';
import { CityMeshBuilder, WALL_PATTERN, type CityMaterialKey } from '../src/game/three/period-city/geometry';
import { buildLandmark, type PeriodLandmarkKind } from '../src/game/three/period-city/landmarks';
import { seeded } from '../src/game/three/period-city/layout';
import { officeFront } from '../src/game/three/period-city/office-fronts';
import { shopArt } from '../src/game/three/period-city/shop-tiles';

function office(kind: PeriodLandmarkKind, picture: 'pixel' | 'real', art = 2) {
  const previous = shopArt.value, random = seeded(34), b = new CityMeshBuilder(0, 0);
  try {
    setPicture(picture);
    shopArt.value = art;
    b.pattern = WALL_PATTERN.tile;
    buildLandmark(b, kind, random);
    assert.equal(b.pattern, WALL_PATTERN.tile);
    const geometry = b.finish();
    const points = (key: CityMaterialKey) => {
      const p = geometry.get(key)?.getAttribute('position');
      return p ? Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]) : [];
    };
    return { points, following: random(), triangles: b.triangles, geometry };
  } finally { setPicture('pixel'); shopArt.value = previous; }
}

test('Marunouchi offices preserve their random streams, clearance and shared city materials', () => {
  for (const kind of ['daiichi', 'meiji-seimei', 'kokusai', 'mitsui-bussan'] as const) {
    const original = office(kind, 'pixel'), real = office(kind, 'real');
    assert.equal(real.following, original.following, kind);
    assert.ok(real.triangles < original.triangles + 5000, kind);
    assert.ok(real.points('metal').length > original.points('metal').length, kind);
    for (const key of real.geometry.keys()) {
      assert.ok(['wall', 'glass', 'shop', 'metal', 'lamp'].includes(key) || (kind === 'mitsui-bussan' && key === 'sign'), key);
      assert.ok(real.points(key).every(p => p.every(Number.isFinite) && p[2]! >= -4), kind);
    }
  }
});

test('the Ōtemachi podium directory reads both ways, with two shop bays clear of the entrance', () => {
  const real = office('mitsui-bussan', 'real');
  assert.equal(office('mitsui-bussan', 'pixel').points('sign').length, 0);
  assert.equal(real.points('sign').length, 4 * 2 * 4);
  const normals = real.geometry.get('sign')!.getAttribute('normal');
  for (let i = 0; i < normals.count; i += 8) {
    assert.equal(normals.getX(i), -1);
    assert.equal(normals.getX(i + 4), 1);
  }
  assert.ok(real.points('sign').every(([x, y, z]) => x! > 32 && x! < 34 && y! > 3 && z! < -1));
  const counters = real.points('shop').filter(([, , z]) => z! < -.3);
  assert.equal(counters.length, 8);
  assert.ok(counters.every(([x, y]) => x! > 10 && x! < 21 && y! < 3.5));
});

test('the stone colonnades reveal bronze glazing from the road and keep the lobby bright', () => {
  for (const kind of ['daiichi', 'meiji-seimei'] as const) {
    const { points } = office(kind, 'real');
    assert.ok(points('shop').length);
    const windows = points('glass').filter(([, y]) => y > 7 && y < 24);
    assert.ok(windows.length > 100);
    const z = windows[0]![2];
    assert.ok(points('metal').some(([, y, depth]) => y > 22 && depth < z && depth > z - .25));
    assert.ok(points('lamp').some(([, y, depth]) => y < 3 && depth < -.4));
  }
});

test('Kokusai covers the blank lower floor even with painted shopfronts disabled', () => {
  const painted = office('kokusai', 'real'), fallback = office('kokusai', 'real', 0);
  assert.equal(painted.points('shop').length, 11 * 4);
  assert.deepEqual(fallback.points('shop'), []);
  assert.deepEqual(fallback.points('glass').slice(-44), painted.points('shop'));
  assert.equal(fallback.following, painted.following);
});

test('an even number of bays puts the doors either side of the central pier, an odd number between piers', () => {
  for (const count of [3, 4, 5, 6]) {
    const b = new CityMeshBuilder(0, 0);
    b.tint('#b3917a');
    const colour = b.colour.clone();
    officeFront(b, 5 * count, 4.8, count, [4.8, 8.3, 11.8], true, false);
    assert.deepEqual(b.colour, colour);
    const geometry = b.finish(), positions = geometry.get('metal')!.getAttribute('position');
    assert.ok(!geometry.has('wall'));
    // The threshold is 1 mm lower. Allow for Float32 rounding without including it.
    const mat = Array.from({ length: positions.count }, (_, i) => i).filter(i => Math.abs(positions.getY(i) - .091) < .0001);
    assert.equal(mat.length, count % 2 ? 4 : 8);
    if (count % 2 === 0) assert.ok(mat.every(i => Math.abs(positions.getX(i)) > .35 && Math.abs(positions.getX(i)) < 2.6));
  }
});

test('the office keeps its piers and lamps but does not put a second set of doors over a fitted window', () => {
  const fixture = (fitted: ReadonlySet<number>) => {
    const b = new CityMeshBuilder(0, 0);
    officeFront(b, 20, 4.8, 4, [4.8, 8.3], false, true, fitted);
    return b.finish();
  };
  const original = fixture(new Set()), fitted = fixture(new Set([1]));
  try {
    const p = fitted.get('metal')!.getAttribute('position');
    const mat = Array.from({ length: p.count }, (_, i) => i).filter(i => Math.abs(p.getY(i) - .091) < .0001);
    assert.equal(mat.length, 4);
    assert.ok(mat.every(i => p.getX(i) > 0));
    assert.deepEqual(fitted.get('lamp')!.getAttribute('position').array, original.get('lamp')!.getAttribute('position').array);
  } finally {
    for (const g of [...original.values(), ...fitted.values()]) g.dispose();
  }
});
