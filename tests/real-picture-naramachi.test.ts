import assert from 'node:assert/strict';
import test from 'node:test';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, hashInts, seeded } from '../src/game/three/period-city/layout';
import { naramachiHouse } from '../src/game/three/period-city/naramachi';
import { pagodaApproach } from '../src/game/three/real/chase';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';

test('Sarusawa houses leave the footpath clear and vary in height across the actual station seeds', () => {
  const rooftops: number[] = [];
  for (let p = 1044; p < 1309; p += 12) {
    const b = new CityMeshBuilder(0, 0), random = seeded(hashInts(p / 4, -1, 83));
    naramachiHouse(b, random, 8 + random() * 5, 9);
    assert.equal(b.beacons.length, 7);
    assert.ok(b.beacons[6]! < .4, 'only a small entrance lantern glows in the distance');
    assert.equal(b.shoji, false);
    assert.equal(b.shojiMood, 0);
    const meshes = b.finish();
    rooftops.push(meshes.get('roof')!.boundingBox!.max.y);
    for (const mesh of meshes.values()) {
      const { min, max } = mesh.boundingBox!;
      assert.ok(min.x > -6 && max.x < 6 && min.z > -.8 && max.z < 9.71);
      mesh.dispose();
    }
  }
  assert.ok(Math.min(...rooftops) < 7.6 && Math.max(...rooftops) > 10, 'both low shops and tall inns');
});

test('the Real pond changes the houses while keeping the bank, water and willows in place', () => {
  const layout = createPeriodCityLayout({
    length: 144, circuit: false,
    poses: [0, 144].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 5 })),
  }, { groundHeightAt: () => 0, districtAt: (_, side) => side < 0 ? 'pond' : 'forest' });
  const old = getPicture();
  function draw(mode: Picture) {
    setPicture(mode);
    const b = new CityMeshBuilder(0, 0);
    buildOpenGround(b, layout, 0, 144);
    const meshes = b.finish();
    const result = {
      water: meshes.get('water')!.getAttribute('position').array,
      ground: meshes.get('ground')!.getAttribute('position').array,
      roof: meshes.get('roof')!.getAttribute('position').array,
      flora: b.flora,
    };
    for (const mesh of meshes.values()) mesh.dispose();
    return result;
  }
  try {
    const pixel = draw('pixel'), real = draw('real');
    assert.deepEqual(draw('clean'), pixel);
    assert.deepEqual(draw('real'), real);
    assert.ok(real.roof.length > pixel.roof.length);
    for (const key of ['ground', 'water', 'flora'] as const) assert.deepEqual(real[key], pixel[key]);
  } finally { setPicture(old); }
});

test('the Nara pond carries the inn spacing into the water shader and the old pictures retain their banks', () => {
  const layout = createPeriodCityLayout({
    length: 144, circuit: false,
    poses: [0, 144].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 5 })),
  }, { groundHeightAt: () => 0, districtAt: (_, side) => side < 0 ? 'pond' : 'forest',
    localsAt: () => ({ kind: 'deer', density: .15 }) });
  const old = getPicture();
  function draw(mode: Picture, from: number, to: number) {
    setPicture(mode);
    const b = new CityMeshBuilder(0, 0);
    buildOpenGround(b, layout, from, to);
    const meshes = b.finish(), water = meshes.get('water')!;
    const colours = water.getAttribute('color'), positions = water.getAttribute('position');
    const rows = Array.from({ length: positions.count / 4 }, (_, i) => [
      colours.getX(i * 4) * 8192, colours.getY(i * 4) * 8192, colours.getZ(i * 4), positions.getY(i * 4),
    ]);
    for (const mesh of meshes.values()) mesh.dispose();
    return rows;
  }
  try {
    const pixel = draw('pixel', 0, 144), real = draw('real', 0, 144);
    assert.deepEqual(draw('clean', 0, 144), pixel);
    assert.deepEqual(real, [...draw('real', 0, 64), ...draw('real', 64, 144)]);
    assert.equal(real.length, 36);
    for (const [i, row] of real.entries()) {
      assert.deepEqual(row.slice(0, 3), [4 * i, 4 * (i + 1), .25]);
      assert.ok(row[3]! > pixel[i]![3]! && row[3]! < 0);
    }
  } finally { setPicture(old); }
});

test('the pagoda stays in view over the straight with a smooth pan into and out of it', () => {
  assert.equal(pagodaApproach(850), 0);
  assert.equal(pagodaApproach(1150), 1);
  assert.equal(pagodaApproach(1300), 0);
  for (let p = 900; p <= 1300; p++) {
    const amount = pagodaApproach(p);
    assert.ok(amount >= 0 && amount <= 1);
    assert.ok(Math.abs(pagodaApproach(p + 1) - amount) < .015);
  }
});
