import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { civicEntrance, hamletLanding, pillarBox, yardLevel } from '../src/game/three/period-city/forecourts';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import type { PeriodLot } from '../src/game/three/period-city/layout';

// Approximate the grade and frontage opposite the Kasuga shelter. The local
// X axis points down the street toward the high corner of the building.
const lot: PeriodLot = {
  id: 'government', seed: 1, typology: 'ministry', district: 'government',
  row: 1, side: 1, p: 50, x: 16, z: 50, yaw: Math.PI / 2, clearance: 11, width: 73,
  depth: 24, storeys: 4, base: 89.6, rise: 1.8, footprint: { x: 28, z: 50, yaw: Math.PI / 2, halfX: 36.5, halfZ: 12 },
};
const ground = (_x: number, z: number) => 90.5 + (50 - z) * .026;
const road = { length: 100, circuit: false,
  poses: [0, 100].map(p => ({ p, x: 0, z: p, width: 5, heading: 0 })) };

test('mountain doorstep rests on a level pad with descending steps inside the gate', () => {
  const b = new CityMeshBuilder(0, 0), house = { ...lot, width: 10, clearance: 6 };
  const floor = lot.base + lot.rise + .1;
  b.frame(lot.x, floor, lot.z, lot.yaw);
  hamletLanding(b, house, 2.7, ground);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const meshes = [...b.finish().values()].map(g => new Mesh(g, material));
  const at = (x: number, depth: number) => new Raycaster(new Vector3(lot.x - depth, 95, lot.z - x),
    new Vector3(0, -1, 0)).intersectObjects(meshes)[0]?.point.y;
  try {
    for (const x of [-.11, .95, 2.7, 3.65]) assert.ok(Math.abs(at(x, 1.21)! - floor) < .003);
    assert.ok(at(2.7, 1.4)! > at(2.7, 1.78)! && at(2.7, 1.78)! > at(2.7, 2.33)!);
    assert.equal(at(2.7, 3.91), undefined);
  } finally {
    meshes.forEach(m => m.geometry.dispose());
    material.dispose();
  }
});

test('the stepped boundary follows both ends of a sloping forecourt and leaves a clear entrance', () => {
  const b = new CityMeshBuilder(0, 0);
  b.frame(lot.x, lot.base + lot.rise + .1, lot.z, lot.yaw);
  civicEntrance(b, lot, road, ground);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const meshes = [...b.finish().values()].map(g => new Mesh(g, material));
  const at = (z: number, height: number) => new Raycaster(new Vector3(5, ground(5, z) + height, z),
    new Vector3(1, 0, 0), 0, 5).intersectObjects(meshes);
  try {
    for (const z of [14, 30, 45, 55, 70, 86]) {
      const edge = at(z, .06)[0]!;
      assert.ok(edge && edge.distance > 3, 'the wall meets the ground behind the trees');
      assert.equal(at(z, 1.37).length, 0, 'the downhill end stays low');
    }
    assert.equal(at(50, .3).length, 0);
    const up = (x: number) => new Raycaster(new Vector3(x, 92, 50), new Vector3(0, -1, 0))
      .intersectObjects(meshes)[0]!.point.y;
    assert.ok(up(11.8) < up(12.5) && up(12.5) < up(13.6), 'steps to the portico');
    assert.ok(b.triangles < 2300);
  } finally {
    for (const mesh of meshes) mesh.geometry.dispose();
    material.dispose();
  }
});

test('a post box rests on the yard when it is downhill from the shop floor', () => {
  const b = new CityMeshBuilder(0, 0), floor = lot.base + lot.rise + .1;
  b.frame(lot.x, floor, lot.z, lot.yaw);
  const level = yardLevel(lot, ground, -30, -8);
  pillarBox(b, -30, level, -8);
  const geometry = b.finish().get('metal')!;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!, y = ground(8, 80);
  assert.ok(min.y < y && min.y > y - .12 && max.y > y + 1.2 && max.y < y + 1.4);
  geometry.dispose();
});
