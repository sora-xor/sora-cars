import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { kandaWindow } from '../src/game/three/period-city/kanda-window';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { kandaLights } from '../src/game/three/period-city/tokyo-signs';

const cafe: PeriodLot = {
  id: 'kissaten', typology: 'shophouse', district: 'kanda', seed: 1248700637, row: 1, side: -1, p: 6942,
  x: -9.4, z: 0, yaw: -Math.PI / 2, base: 0, rise: 0, clearance: 3.4, width: 5.9, depth: 10, storeys: 2,
  footprint: { x: -14.4, z: 0, yaw: -Math.PI / 2, halfX: 2.95, halfZ: 5 },
};
const road = {
  length: 7013, circuit: false, poses: [-100, 100].map(z => ({ x: 0, z, p: 6942 + z, width: 6, heading: 0 })),
};

test('only Real Tokyo adds the projecting trade sign to the Kanda coffee house', () => {
  const previous = getPicture();
  function hasSign(picture: Picture, id: string, row: PeriodLot['row']) {
    setPicture(picture);
    const b = new CityMeshBuilder(0, 0), course = { ...road, key: { id } };
    buildLot(b, { ...cafe, row }, [], course);
    const meshes = b.finish();
    try {
      const lamp = meshes.get('lamp')?.getAttribute('position');
      if (!lamp) return false;
      for (let i = 0; i < lamp.count; i++) {
        if (Math.abs(lamp.getX(i) - (cafe.x + 1.66 + .478)) < .001) return true;
      }
      return false;
    } finally { for (const mesh of meshes.values()) mesh.dispose(); }
  }
  try {
    assert.ok(hasSign('real', 'tokyo-1986', 1));
    assert.ok(!hasSign('pixel', 'tokyo-1986', 1));
    assert.ok(!hasSign('clean', 'tokyo-1986', 1));
    assert.ok(!hasSign('real', 'kyoto-1986', 1));
    assert.ok(!hasSign('real', 'tokyo-1986', 2));
  } finally { setPicture(previous); }
});

test('display cases fit their own windows and projecting signs stay over the pavement', () => {
  for (const trade of ['bookshop', 'clocks', 'kissaten', 'flowers', 'mannequins', 'shutter']) {
    const b = new CityMeshBuilder(0, 0), block = trade === 'mannequins';
    const lot: PeriodLot = block ? { ...cafe, style: 'glass-boutique' } : cafe;
    const depth = block ? .4 : .12;
    kandaWindow(b, lot, trade, -1.7, 1.7, block ? 4.3 : 2.5, depth);
    if (trade === 'shutter') { assert.equal(b.triangles, 0); continue; }
    assert.ok(b.triangles > 0 && b.triangles < 700);
    for (const mesh of b.finish().values()) {
      const p = mesh.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        assert.ok(Math.abs(p.getX(i)) <= 1.701 && p.getZ(i) < depth + .001);
        assert.ok(p.getZ(i) > -lot.clearance + .9);
        if (p.getZ(i) < -.42) assert.ok(p.getY(i) >= 2.3);
      }
      mesh.dispose();
    }
  }
});

test('the festoon reaches the boutique wall clear of its billboard on both Tokyo road drawings', () => {
  // Glass shop frontage, boutique frontage, and their relative centres measured on the current and original grids.
  for (const [width, oppositeWidth, offset] of [[16.6, 42.87, .47], [28.53, 39.56, 6.63]] as const) {
    const lot: PeriodLot = { ...cafe, style: 'glass-shops', width };
    const b = new CityMeshBuilder(0, 0);
    b.frame(lot.x, 0, lot.z, lot.yaw);
    kandaLights(b, lot, road);
    const parts = b.finish();
    try {
      const cable = parts.get('metal')!.boundingBox!;
      assert.ok(cable.min.x <= -9.39 && cable.max.x >= 9.39);
      const anchor = -offset - cable.getCenter(new Vector3()).z;
      assert.ok(Math.abs(anchor) < oppositeWidth / 2 && Math.abs(anchor + 8.8) > 3.8);
      assert.ok(parts.get('lamp')!.boundingBox!.min.y > 7.5);
    } finally { for (const mesh of parts.values()) mesh.dispose(); }
  }
});
