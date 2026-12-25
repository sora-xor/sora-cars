import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { clubBoard, kandaLights, tokyoDirectory } from '../src/game/three/period-city/tokyo-signs';

const boutique: PeriodLot = {
  id: 'boutique', seed: 567, typology: 'office', district: 'kanda', row: 1, side: 1, p: 6676,
  x: 3, z: 8, yaw: .55, clearance: 3.4, width: 39.6, depth: 12, storeys: 9, base: 0, rise: 0,
  footprint: { x: 3, z: 8, yaw: .55, halfX: 19.8, halfZ: 6 }, style: 'glass-boutique',
};

test('the Kanda club board turns towards drivers without displacing the rest of the shop', () => {
  const b = new CityMeshBuilder(1, 4);
  b.frame(boutique.x, 1.2, boutique.z, boutique.yaw);
  const origin = new Vector3(1, 2, -.2), expected = b.world(origin);
  clubBoard(b, boutique);
  assert.deepEqual(b.world(origin), expected);
  const parts = b.finish();
  const sign = parts.get('sign')!;
  assert.equal(sign.getAttribute('position').count, 4);
  assert.ok(Math.abs(sign.getAttribute('normal').getX(0) + Math.sin(.55 - .32)) < .001);
  for (const g of parts.values()) g.dispose();
});

test('the outer moat directories hang above the shop floor and keep the walkway clear', () => {
  const lot: PeriodLot = { ...boutique, style: undefined, p: 1770, side: -1, district: 'residential' };
  for (const clearance of [2, 4]) {
    const b = new CityMeshBuilder(0, 0);
    tokyoDirectory(b, { ...lot, clearance }, 25);
    const parts = b.finish();
    assert.equal(parts.has('sign'), clearance === 4);
    for (const g of parts.values()) {
      g.computeBoundingBox();
      assert.ok(g.boundingBox!.min.y > 9 && g.boundingBox!.max.y < 25);
      assert.ok(g.boundingBox!.min.z > -clearance + .5);
      g.dispose();
    }
  }
});

test('office panels stay in front of the wall, under the cornice and off the kerb at narrow lots', () => {
  for (const clearance of [2.75, 3.5, 6.5]) {
    const b = new CityMeshBuilder(0, 0);
    const lot: PeriodLot = { ...boutique, style: undefined, p: 4930, side: -1, district: 'office', clearance };
    tokyoDirectory(b, lot, 25);
    const parts = b.finish(), signs = parts.get('sign')!;
    assert.equal(signs.getAttribute('position').count, 3 * 8);
    assert.ok(signs.boundingBox!.max.z < -.7);
    for (const piece of parts.values()) {
      assert.ok(piece.boundingBox!.min.z > -clearance + .5);
      assert.ok(piece.boundingBox!.max.y < 25);
      assert.ok(piece.boundingBox!.min.y > 9);
      piece.dispose();
    }
    const rear = new CityMeshBuilder(0, 0);
    tokyoDirectory(rear, { ...lot, row: 2 }, 25);
    assert.equal(rear.triangles, 0);
  }
});

test('the Kanda lantern cable spans the kerbs once at both road widths and clears traffic', () => {
  for (const width of [7, 9]) {
    const shop: PeriodLot = { ...boutique, style: 'glass-shops', side: -1, x: -width - 3.4, yaw: -Math.PI / 2, z: 50, p: 50 };
    const road = { length: 100, circuit: false, poses: [0, 100].map(p => ({ x: 0, z: p, p, width, heading: 0 })) };
    const b = new CityMeshBuilder(0, 0);
    kandaLights(b, boutique, road);
    assert.equal(b.triangles, 0);
    b.frame(shop.x, 0, shop.z, shop.yaw);
    kandaLights(b, shop, road);
    const pieces = b.finish(), cable = pieces.get('metal')!.boundingBox!, lights = pieces.get('lamp')!.boundingBox!;
    assert.ok(cable.min.x <= shop.x + .001 && cable.max.x >= -shop.x);
    assert.ok(lights.min.x < -width && lights.max.x > width);
    assert.ok(lights.min.y > 7.5 && cable.min.y > 7.5);
    for (const mesh of pieces.values()) mesh.dispose();
  }
});

test('the high shop directories frame the existing signs without encroaching on the street', () => {
  for (const style of ['glass-boutique', 'glass-shops'] as const) {
    const b = new CityMeshBuilder(0, 0);
    tokyoDirectory(b, { ...boutique, style }, 30);
    const pieces = b.finish(), face = pieces.get('sign')!;
    assert.ok(face.getAttribute('position').count >= 5 * 8);
    for (const g of pieces.values()) {
      assert.ok(g.boundingBox!.min.y > 9 && g.boundingBox!.max.y < 26);
      assert.ok(g.boundingBox!.min.z > -boutique.clearance + .5);
      g.dispose();
    }
  }
});
