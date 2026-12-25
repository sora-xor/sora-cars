import assert from 'node:assert/strict';
import test from 'node:test';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, MOAT, moatWidth, TOKYO_1986_STREET } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';

function basin(mode: Picture, tokyo: boolean) {
  const previous = getPicture();
  try {
    setPicture(mode);
    const layout = createPeriodCityLayout({
      length: 144, circuit: false,
      poses: [0, 144].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 5 })),
    }, { districtAt: () => 'moat', groundHeightAt: () => 0, street: tokyo ? TOKYO_1986_STREET : undefined });
    const b = new CityMeshBuilder(0, 0);
    buildOpenGround(b, layout, 32, 96);
    const all = b.finish(), water = all.get('water')!, lamps = all.get('lamp');
    const surface = water.getAttribute('position'), stations = water.getAttribute('color');
    const blocks = all.get('granite')?.getAttribute('position');
    const result = {
      y: surface.getY(0), x: Math.abs(surface.getX(0)),
      far: Math.abs(surface.getX(3)), granite: blocks ? Array.from(blocks.array) : [],
      stations: Array.from({ length: stations.count / 4 }, (_, i) => [stations.getX(i * 4), stations.getY(i * 4), stations.getZ(i * 4)]),
      lamps: lamps?.getAttribute('position').count ?? 0, beacons: b.beacons,
    };
    for (const mesh of all.values()) mesh.dispose();
    return result;
  } finally { setPicture(previous); }
}

test('Uchibori raises the water only in Real Tokyo and retains the 4 m stations through each lamp reflection', () => {
  const pixel = basin('pixel', true);
  assert.deepEqual(pixel, basin('clean', true));
  assert.deepEqual(pixel, basin('real', false));
  assert.equal(pixel.y, Math.fround(MOAT.level));
  const real = basin('real', true);
  assert.ok(real.y > pixel.y && real.y < 0);
  assert.ok(real.x < pixel.x && real.x > 5 + MOAT.bank);
  assert.ok(real.lamps > 0);
  assert.equal(real.beacons.length, 7 * 4 * 2 * 2);
  assert.equal(real.stations.length, 32);
  for (const [i, endpoints] of real.stations.entries()) {
    const p = 32 + i % 16 * 4;
    assert.deepEqual(endpoints, [p / 8192, (p + 4) / 8192, 0]);
  }
});

test('the waterline meets the sloping granite on the far side of Uchibori', () => {
  const real = basin('real', true);
  const toe = 5 + MOAT.water + moatWidth(32);
  const submerged = real.y - (MOAT.level - .2);
  const wall = toe + MOAT.batter * submerged / (MOAT.top - MOAT.level + .2);
  assert.ok(real.far >= wall && real.far < wall + .3);
  assert.ok(real.granite.length > 0 && real.granite.every(Number.isFinite));
  const ys = real.granite.filter((_, i) => i % 3 === 1);
  assert.ok(Math.min(...ys) < real.y && Math.max(...ys) <= MOAT.top);
  assert.equal(basin('clean', true).granite.length, 0);
  assert.equal(basin('real', false).granite.length, 0);
});

test('the opposite blossom row follows the Ichibancho stretch and gives way to black pines in summer', () => {
  const previous = getPicture();
  function row(storySummer: boolean, residential: boolean) {
    const layout = createPeriodCityLayout({
      length: 360, circuit: false, storySummer,
      poses: [0, 360].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 5 })),
    }, { districtAt: (_p, side) => side > 0 ? 'moat' : residential ? 'residential' : 'office',
      groundHeightAt: () => 0, street: TOKYO_1986_STREET });
    const b = new CityMeshBuilder(0, 0);
    buildOpenGround(b, layout, 48, 288);
    const trees: number[] = [];
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      if (b.flora[i + 2] === MOAT.top) trees.push(b.flora[i]!);
    }
    return trees;
  }
  try {
    setPicture('real');
    const spring = row(false, true), summer = row(true, true);
    assert.ok(spring.includes(FLORA_KIND.sakura) && spring.includes(FLORA_KIND.pine));
    assert.equal(summer.length, spring.length);
    assert.ok(summer.every(tree => tree === FLORA_KIND.pine));
    assert.deepEqual(row(false, false), summer);
  } finally { setPicture(previous); }
});
