import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setPicture, type Picture } from '../src/game/three/graphics';
import { buildLot } from '../src/game/three/period-city/buildings';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { nikkoFence } from '../src/game/three/period-city/nikko-houses';

const house: PeriodLot = {
  id: 'house', seed: 3257030059, typology: 'house', district: 'town', row: 1, side: 1, p: 3552,
  x: 0, z: 0, yaw: 0, base: 0, rise: 0, clearance: 6.9, width: 7.6, depth: 8.2, storeys: 2,
  footprint: { x: 0, z: 4.1, yaw: 0, halfX: 3.8, halfZ: 4.1 }, realFlankGap: [1.45, 1.45],
};

function build(lot: PeriodLot, key: number, picture: Picture = 'real', storySummer = false) {
  setPicture(picture);
  try {
    const b = new CityMeshBuilder(0, 0);
    const road = { key, storySummer, length: 4000, circuit: false,
      poses: [0, 4000].map(p => ({ x: 0, z: p, p, heading: 0, width: 5 })) };
    buildLot(b, lot, [], road);
    assert.deepEqual(b.animation, [0, 0]);
    const meshes = b.finish();
    return { triangles: b.triangles, flora: b.flora, painted: meshes.get('painted')?.getAttribute('position').count ?? 0,
      signs: meshes.get('sign')?.getAttribute('position').array, uv: meshes.get('sign')?.getAttribute('uv').array };
  } finally { setPicture('pixel'); }
}

test('Nikkō screens and tiled eaves keep existing side adverts and stay on Real roadside homes', () => {
  for (const side of [-1, 1] as const) {
    const lot = { ...house, side }, plain = build(lot, 0), dressed = build(lot, 2);
    assert.ok(dressed.painted > plain.painted && dressed.triangles - plain.triangles < 650);
    assert.ok(dressed.signs?.length);
    assert.deepEqual(dressed.signs, plain.signs);
    assert.deepEqual(dressed.uv, plain.uv);
  }
  for (const picture of ['clean', 'pixel'] as const) assert.deepEqual(build(house, 2, picture), build(house, 0, picture));
  for (const lot of [{ ...house, row: 2 }, { ...house, district: 'nikko' }] as const)
    assert.deepEqual(build(lot, 2), build(lot, 0));
});

test('gate posts leave a 1.4 m entrance and the planter clears the carport and kerb', () => {
  for (const width of [7, 9, 11]) for (const side of [-1, 1] as const) {
    const lot = { ...house, side, width }, gate = width * .27, z = 2.1 - lot.clearance;
    const b = new CityMeshBuilder(0, 0);
    nikkoFence(b, lot, gate, z, false);
    for (const mesh of b.finish().values()) {
      const p = mesh.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        assert.ok(Math.abs(p.getX(i) - gate) >= .6999 && Math.abs(p.getX(i)) <= width / 2);
        assert.ok(p.getZ(i) + lot.clearance > 1.8);
      }
    }
    assert.equal(b.flora.length, 2 * FLORA_STRIDE);
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      assert.equal(b.flora[i], FLORA_KIND.bush);
      assert.ok(b.flora[i + 1]! > -width / 2 + 3.2 && b.flora[i + 1]! < gate - 1.2);
    }
  }
});

test('Nikkō front gardens skip blocked or small yards and lose their spring colour in summer', () => {
  for (const lot of [{ ...house, blockedForecourt: true }, { ...house, clearance: 4.5 }] as const)
    assert.deepEqual(build(lot, 2).flora, build(lot, 0).flora);
  const azalea = { ...house, seed: 11 };
  const spring = build(azalea, 2).flora, summer = build(azalea, 2, 'real', true).flora;
  assert.equal(spring.length, 2 * FLORA_STRIDE);
  assert.ok(spring[FLORA_STRIDE + 6]! > summer[FLORA_STRIDE + 6]!);
});
