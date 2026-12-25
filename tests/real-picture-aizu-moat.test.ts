import assert from 'node:assert/strict';
import test from 'node:test';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, MOAT } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { SIGN_REGIONS } from '../src/game/three/period-city/signs';

test('Aizu lanterns, wet masonry and maples are continuous across the Real moat chunks', () => {
  const previous = getPicture();
  const layout = createPeriodCityLayout({
    length: 320, circuit: false,
    poses: [0, 320].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 5 })),
  }, { districtAt: (_p, side) => side < 0 ? 'moat' : 'town', groundHeightAt: () => 0 });
  function build(mode: Picture, from: number, to: number) {
    setPicture(mode);
    const b = new CityMeshBuilder(0, 0);
    b.signs = SIGN_REGIONS.aizu;
    buildOpenGround(b, layout, from, to);
    const meshes = b.finish(), water = meshes.get('water')!;
    const stone = meshes.get('granite')?.getAttribute('position');
    const result = {
      height: water.getAttribute('position').getY(0), stations: Array.from(water.getAttribute('color').array),
      width: Math.abs(water.getAttribute('position').getX(0) - water.getAttribute('position').getX(3)),
      blocks: stone ? Array.from(stone.array) : [], beacons: b.beacons, plants: b.flora,
    };
    for (const mesh of meshes.values()) mesh.dispose();
    return result;
  }
  try {
    const old = build('pixel', 32, 96);
    assert.deepEqual(old, build('clean', 32, 96));
    assert.equal(old.height, Math.fround(MOAT.level));
    assert.equal(old.blocks.length, 0);
    const whole = build('real', 32, 96), a = build('real', 32, 64), b = build('real', 64, 96);
    assert.ok(whole.height > old.height && whole.height < 0);
    assert.ok(whole.width > 6 && whole.width < old.width / 2);
    assert.ok(whole.blocks.length > 0 && whole.blocks.every(Number.isFinite));
    assert.ok(whole.plants.some((v, i) => i % FLORA_STRIDE === 0 && v === FLORA_KIND.maple));
    for (const key of ['stations', 'blocks', 'beacons', 'plants'] as const)
      assert.deepEqual(whole[key], [...a[key], ...b[key]], key);
    for (let i = 0; i < 4; i++) {
      const p = 32 + i * 16;
      assert.equal(whole.beacons[i * 14 + 2], p);
      assert.equal(whole.beacons[i * 14 + 9], p);
      assert.deepEqual(whole.stations.slice(i * 48, i * 48 + 3), [p * .75 / 8192, (p + 4) * .75 / 8192, .375]);
    }
  } finally { setPicture(previous); }
});
