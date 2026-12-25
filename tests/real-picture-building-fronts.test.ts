import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { atticVent, dockBrackets, galleryJoinery, officeBays } from '../src/game/three/period-city/building-fronts';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { merchantFront, townEaves } from '../src/game/three/period-city/town-eaves';

const inn: PeriodLot = {
  id: 'timber', seed: 67, row: 1, side: 1, p: 120, x: 0, z: 0, base: 0, yaw: 0, rise: 0,
  width: 16, depth: 11, storeys: 3, typology: 'ryokan', district: 'nikko', clearance: 3.6,
  footprint: { x: 0, z: 5.5, yaw: 0, halfX: 8, halfZ: 5.5 },
};
const bounds = (b: CityMeshBuilder) => {
  const box = new THREE.Box3();
  for (const geometry of b.finish().values()) {
    geometry.computeBoundingBox();
    box.union(geometry.boundingBox!);
    geometry.dispose();
  }
  return box;
};

test('street roof fittings take the built ridge and pitch once, including variable offices and the three kinds of store', t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  setPicture('real');
  const pitches = new Set<number>();
  const draw = (lot: PeriodLot) => {
    const b = new CityMeshBuilder(0, 0);
    const heights: number[][] = [], roofs: number[][] = [];
    const roof = b.gableRoof.bind(b);
    b.gableRoof = (...args) => {
      roofs.push([args[5], args[6], args[7] ?? .45]);
      roof(...args);
    };
    b.roofCraft = (item, h, rise, overhang) => {
      assert.equal(item, lot);
      heights.push([h, rise, overhang]);
      if (item.typology === 'warehouse') pitches.add(rise);
    };
    buildLot(b, lot, []);
    const box = bounds(b);
    if (heights.length) {
      assert.equal(heights.length, 1);
      if (roofs.length) assert.deepEqual(heights, roofs);
      else assert.deepEqual(heights[0]!.slice(1), [0, 0]);
      const [deck, rise] = heights[0]!;
      assert.ok(deck > 0 && deck + rise <= box.max.y);
    }
    return heights.length;
  };
  for (const typology of ['machiya', 'house', 'shophouse', 'ryokan', 'mansion', 'hotel', 'office', 'zakkyo', 'port-office'] as const) {
    assert.equal(draw({ ...inn, typology, district: 'town' }), 1);
  }
  for (let seed = 0; seed < 20; seed++) assert.equal(draw({ ...inn, seed, typology: 'warehouse', district: 'harbour' }), 1);
  assert.deepEqual(pitches, new Set([0, 1.6, 3]));
  assert.equal(draw({ ...inn, row: 2 }), 0);
  assert.equal(draw({ ...inn, roadFront: 'machiya' }), 0);
  assert.equal(draw({ ...inn, typology: 'office', style: 'glass-boutique' }), 0);
  assert.equal(draw({ ...inn, typology: 'warehouse', warehouseFlankName: true }), 0);
  for (const picture of ['clean', 'pixel'] as const) {
    setPicture(picture);
    assert.equal(draw(inn), 0);
  }
});

test('the merchant street alternates folded and tiled parapets, and long galleries have different working lantern runs', t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  setPicture('real');
  const lanterns = new Set<number>(), caps = new Set<boolean>();
  for (let seed = 0; seed < 18; seed++) {
    const row = new CityMeshBuilder(0, 0), hooks: number[] = [];
    row.paperFrame = x => { hooks.push(x); };
    townEaves(row, { ...inn, seed }, 3);
    assert.ok(hooks.length >= 2 && hooks.every(x => Math.abs(x) < inn.width / 2));
    lanterns.add(hooks.length);
    bounds(row);
    const b = new CityMeshBuilder(0, 0);
    merchantFront(b, { ...inn, typology: 'shophouse', width: 7.6, seed }, 3.2, 2.7, 9.43, 3);
    const meshes = b.finish();
    const p = meshes.get('metal')!.getAttribute('position');
    let folded = false;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > 9.51 && Math.abs(p.getZ(i) + .417) < .001) folded = true;
    }
    caps.add(folded);
    meshes.forEach(g => g.dispose());
  }
  assert.ok(lanterns.size >= 3);
  assert.equal(caps.size, 2);
});

test('rain shutter boxes and privacy screens stay on the ends of the gallery, away from diners and the blade sign', () => {
  let fitted = 0;
  for (let seed = 1; seed < 14; seed++) for (const side of [-1, 1] as const) {
    const b = new CityMeshBuilder(0, 0);
    galleryJoinery(b, { ...inn, seed, side }, 3.2, 6, 1.15);
    if (!b.triangles) continue;
    fitted++;
    for (const part of b.finish().values()) {
      const p = part.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) * side;
        assert.ok(x < -5.27 || x > 7.84);
        assert.ok(p.getZ(i) >= -1.23 && p.getZ(i) <= .07);
        assert.ok(p.getY(i) > 3.2 && p.getY(i) <= 5.621);
      }
      part.dispose();
    }
  }
  assert.ok(fitted >= 12);
});

test('office piers, steel dock knees and gable louvres respect their openings and setbacks', () => {
  const dock = new CityMeshBuilder(0, 0);
  dockBrackets(dock, { ...inn, width: 27 }, 3);
  const parts = dock.finish(), mesh = parts.get('metal')!, p = mesh.getAttribute('position'), n = mesh.getAttribute('normal');
  let braces = 0;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < 4.4) {
      for (const centre of [-9, 0, 9]) assert.ok(Math.abs(p.getX(i) - centre) > 2.2);
    }
    if (Math.abs(n.getZ(i)) > .1 && Math.abs(n.getY(i)) > .1) braces++;
  }
  assert.equal(braces, 6 * 8);
  parts.forEach(g => g.dispose());
  for (let seed = 0; seed < 9; seed++) {
    const b = new CityMeshBuilder(0, 0);
    officeBays(b, { ...inn, seed, character: 'kannai' }, [5, 8.6, 12.2, 15.8], 6, false, false, false);
    const box = bounds(b);
    assert.ok(!box.isEmpty() && box.min.y >= 5 && box.max.y < 15.8 - 1.3);
    assert.ok(box.min.z > -.7 && box.max.z <= 0);
  }
  for (const side of [-1, 1] as const) {
    const b = new CityMeshBuilder(0, 0);
    atticVent(b, { ...inn, side, realFlankGap: [.2, .2] }, 5.6, 1.7);
    assert.equal(b.triangles, 0);
    atticVent(b, { ...inn, side, realFlankGap: [.5, .5] }, 5.6, 1.7);
    const box = bounds(b);
    assert.ok(!box.isEmpty() && box.max.y < 7.3);
    assert.ok(Math.abs(box.min.x) >= 8 && Math.abs(box.max.x) <= 8.28);
    assert.equal(Math.sign(box.max.x), side);
  }
});
