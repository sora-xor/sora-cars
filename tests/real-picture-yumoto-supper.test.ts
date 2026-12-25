import assert from 'node:assert/strict';
import test from 'node:test';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, GUEST_PRINT, PAPER_LIGHT } from '../src/game/three/period-city/geometry';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { mountainShop } from '../src/game/three/period-city/mountain-shops';
import { innGallery } from '../src/game/three/period-city/town-eaves';
import { supper, supperGallery, supperHouse } from '../src/game/three/period-city/yumoto-supper';

const corner: PeriodLot = {
  id: '1:1:392', seed: 43, typology: 'machiya', row: 1, side: 1, character: 'yumoto', district: 'onsen', p: 39.2,
  x: 0, z: 0, yaw: 0, base: 0, rise: 0, clearance: 3.54, width: 6.4, depth: 9, storeys: 2,
  footprint: { x: 0, z: 4.5, yaw: 0, halfX: 3.2, halfZ: 4.5 },
};

test('the upper dining rooms belong to the Real station approach and stay behind its kerb', t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  const roof = (picture: Picture) => {
    setPicture(picture);
    const b = new CityMeshBuilder(0, 0);
    buildLot(b, corner, []);
    const parts = b.finish();
    for (const mesh of parts.values()) t.after(() => mesh.dispose());
    const tiles = parts.get('roof')!;
    tiles.computeBoundingBox();
    return tiles.boundingBox!.max.y;
  };
  assert.equal(roof('pixel'), roof('clean'));
  assert.ok(roof('real') > roof('clean') + 2.5);
  assert.ok(supperHouse({ ...corner, typology: 'ryokan', p: 52 }));
  for (const change of [{ row: 2 }, { side: -1 }, { p: 130 }, { character: 'gion' }] as const)
    assert.ok(!supperHouse({ ...corner, ...change }));

  const b = new CityMeshBuilder(0, 0);
  const original = b.print;
  supperGallery(b, corner, 1, 3.2, 2);
  assert.deepEqual(b.print, original);
  assert.deepEqual(b.animation, [0, 0]);
  const parts = b.finish();
  for (const mesh of parts.values()) {
    t.after(() => mesh.dispose());
    mesh.computeBoundingBox();
    assert.ok(mesh.boundingBox!.min.z > -1.2, 'no rail or table reaches into the public pavement');
  }
  const lamps = parts.get('lamp')!.boundingBox!;
  assert.ok(lamps.min.z < -.96 && lamps.max.z > -.1, 'rail, pendant and backlit transom occupy different planes');
});

test('the two seats turn with the approach and leave both balcony rails clear', () => {
  for (const shallow of [true, false]) for (const side of [-1, 1] as const) for (let seed = 0; seed < 12; seed++) {
    const b = new CityMeshBuilder(0, 0), height = shallow ? 1.93 : 2.42;
    supper(b, 0, 0, side, seed, height, shallow);
    assert.deepEqual(b.animation, [0, 0]);
    const parts = b.finish();
    assert.deepEqual([...parts.keys()].sort(), ['lamp', 'metal']);
    assert.ok(b.triangles < 360);
    for (const mesh of parts.values()) {
      const { min, max } = mesh.boundingBox!;
      assert.ok(min.x > -.89 && max.x < .89 && min.y >= 0 && max.y < height + .001);
      assert.ok(min.z > (shallow ? -.99 : -.95) && max.z < (shallow ? -.42 : -.23));
    }
    const p = parts.get('lamp')!.getAttribute('position');
    const seats: number[] = [];
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getY(i) - .635) < 1e-5) seats.push(p.getZ(i));
    }
    assert.equal(seats.length, 4);
    assert.ok(side * (seats[2]! - seats[0]!) > .08);
    for (const mesh of parts.values()) mesh.dispose();
  }
});

test('Yumoto lights selected tables beyond the station only on wide street-facing upper floors', () => {
  const countPendants = (lot: PeriodLot, floor = 1) => {
    const b = new CityMeshBuilder(0, 0);
    if (lot.typology === 'ryokan') innGallery(b, lot, floor, 3.2 + (floor - 1) * 2.9, 5);
    else mountainShop(b, lot, 'inn', null);
    const parts = b.finish(), lamp = parts.get('lamp')!;
    const uv = lamp.getAttribute('uv'), normals = lamp.getAttribute('normal');
    let corners = 0;
    for (let i = 0; i < uv.count; i++) {
      if (Math.floor(-uv.getY(i) * .5) === PAPER_LIGHT.andon && normals.getZ(i) === -1) corners++;
    }
    for (const part of parts.values()) part.dispose();
    return corners / 4;
  };
  const inn: PeriodLot = { ...corner, typology: 'ryokan', p: 305, width: 13, storeys: 3 };
  for (const side of [-1, 1] as const) {
    assert.equal(countPendants({ ...inn, side }), 1);
    assert.equal(countPendants({ ...inn, side }, 2), 1);
    assert.equal(countPendants({ ...inn, side }, 3), 0);
    const house = { ...corner, p: 147, width: 8.32, seed: 1701188508, side };
    assert.equal(countPendants(house), 1);
    assert.equal(countPendants({ ...house, width: 5.94 }), 0);
    assert.equal(countPendants({ ...house, district: 'nikko' }), 0);
    assert.equal(countPendants({ ...house, row: 2 }), 0);
  }
  assert.equal(countPendants({ ...inn, character: 'gion' }), 0);
  assert.equal(countPendants({ ...inn, clearance: 1.8 }), 0);
});

test('the two curved guest profiles face the table with distinct UVs and a clear line through to the shoji', () => {
  const styles = new Set<number>();
  for (let seed = 0; seed < 72; seed++) {
    const b = new CityMeshBuilder(0, 0), print = b.print;
    supper(b, 0, 0, 1, seed, 2.42);
    assert.equal(b.print, print);
    const parts = b.finish(), lamp = parts.get('lamp')!;
    const uv = lamp.getAttribute('uv'), pos = lamp.getAttribute('position');
    const faces = [new Set<number>(), new Set<number>()];
    const low = [Infinity, Infinity], high = [-Infinity, -Infinity];
    for (let i = 0; i < pos.count; i += 4) {
      if (-uv.getY(i) < GUEST_PRINT) continue;
      const sign = Math.sign(pos.getX(i)), seat = sign < 0 ? 0 : 1;
      const cell = (k: number) => Math.floor(uv.getX(k) * 4) + 4 * Math.floor((-uv.getY(k) - GUEST_PRINT) * 2);
      assert.ok(sign * (pos.getX(i + 1) - pos.getX(i)) < 0);
      assert.ok(uv.getY(i + 2) > uv.getY(i));
      for (let j = i; j < i + 4; j++) {
        assert.equal(cell(j), cell(i));
        assert.ok(Math.abs(pos.getX(j)) > .15 && Math.abs(pos.getX(j)) < .87);
        low[seat] = Math.min(low[seat], pos.getZ(j));
        high[seat] = Math.max(high[seat], pos.getZ(j));
      }
      faces[seat].add(cell(i));
      styles.add(cell(i));
    }
    for (const seat of [0, 1]) {
      assert.equal(faces[seat].size, 1);
      assert.ok(high[seat] - low[seat] > .10);
    }
    assert.notDeepEqual(faces[0], faces[1]);
    for (const mesh of parts.values()) mesh.dispose();
  }
  assert.deepEqual([...styles].sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
});
