import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { atticVent, balconyFront } from '../src/game/three/period-city/building-fronts';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { concreteEnd, liftHead, upperRooms } from '../src/game/three/period-city/upper-storeys';

const lot: PeriodLot = {
  id: 'alley', seed: 51, row: 1, side: 1, p: 120, x: 0, z: 0, base: 0, yaw: 0, rise: 0,
  width: 16, depth: 12, storeys: 5, typology: 'office', district: 'town', clearance: 3.6,
  footprint: { x: 0, z: 6, yaw: 0, halfX: 8, halfZ: 6 }, realFlankGap: [.5, .5],
};
function bounds(b: CityMeshBuilder) {
  const box = new THREE.Box3();
  for (const mesh of b.finish().values()) {
    mesh.computeBoundingBox();
    box.union(mesh.boundingBox!);
    mesh.dispose();
  }
  return box;
}

test('parapet returns use the measured approach gap and stop before the rear wall', () => {
  const profiles = new Set<number>();
  for (const side of [-1, 1] as const) for (let seed = 0; seed < 10; seed++) {
    const b = new CityMeshBuilder(0, 0);
    concreteEnd(b, { ...lot, seed, side, realFlankGap: side < 0 ? [.4, 1.6] : [1.6, .4] }, 16, 1);
    assert.equal(b.triangles, 0);
    concreteEnd(b, { ...lot, seed, side }, 16, 1);
    const box = bounds(b);
    assert.ok(box.min.z > 0 && box.max.z <= lot.depth);
    assert.ok(box.min.y > 4 && box.max.y < 18);
    for (const x of [box.min.x, box.max.x]) assert.ok(x * side >= 8 && x * side < 8.5);
    profiles.add(box.max.y);
  }
  assert.equal(profiles.size, 2);
});

test('machinery stays on the lift room and leaves the Marunouchi roof alignment intact', () => {
  const heights = new Set<number>();
  for (let seed = 0; seed < 16; seed++) {
    const b = new CityMeshBuilder(0, 0);
    liftHead(b, { ...lot, seed, character: 'marunouchi' }, -3, 19, 8, 2.1, 2.1);
    assert.equal(b.triangles, 0);
    liftHead(b, { ...lot, seed }, -3, 19, 8, 2.1, 2.1);
    const box = bounds(b);
    if (box.isEmpty()) continue;
    assert.equal(box.min.y, 19);
    assert.ok(box.min.x >= -4.05 && box.max.x <= -1.95);
    assert.ok(box.min.z >= 6.95 && box.max.z <= 9.05);
    heights.add(box.max.y);
  }
  assert.equal(heights.size, 2);
});

test('the side sash stops at the party wall and restores the next pane’s seed and finish', () => {
  const b = new CityMeshBuilder(0, 0), saved = b.window;
  upperRooms(b, { ...lot, realFlankGap: [2, .12] }, 5.8, 8.4, true);
  assert.equal(b.triangles, 0);
  upperRooms(b, lot, 5.8, 8.4, true);
  assert.equal(b.window, saved);
  assert.equal(b.flush, false);
  assert.equal(b.shoji, false);
  const box = bounds(b);
  assert.ok(box.min.x >= 8 && box.max.x < 8.5 && box.min.y > 5.8 && box.max.y < 8.4);
  const attic = new CityMeshBuilder(0, 0);
  atticVent(attic, lot, 8.4, 1.3, .3);
  assert.ok(Math.abs(bounds(attic).min.z - .3) < .001);
});

test('wind screens sit above the railing at the opposite end from the hotel sign', () => {
  let fitted = 0;
  for (let seed = 0; seed < 20; seed++) {
    const b = new CityMeshBuilder(0, 0);
    balconyFront(b, { ...lot, seed, typology: 'hotel' }, 3, 6, 1.15, true, 9);
    for (const mesh of b.finish().values()) {
      const p = mesh.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 7) {
        fitted++;
        assert.ok(p.getX(i) < -6.5 && p.getX(i) >= -8 && p.getY(i) < 8.6);
      }
      mesh.dispose();
    }
  }
  assert.ok(fitted > 0);
});

test('the second row receives upper sashes only in Real', t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  for (const picture of ['clean', 'pixel', 'real'] as const) {
    setPicture(picture);
    const b = new CityMeshBuilder(0, 0);
    b.traceKit = true;
    buildLot(b, { ...lot, row: 2, storeys: 2, typology: 'house' }, []);
    assert.equal(b.kitRuns.some(([key]) => key === 'glass'), picture === 'real');
    bounds(b);
  }
});
