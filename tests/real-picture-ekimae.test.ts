import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { stationInn, stationShop } from '../src/game/three/period-city/roads-plan';
import { Wayside } from '../src/game/three/period-city/wayside';

function nikko() {
  const d = localArcadeCourse(2);
  return createPeriodCityLayout({ length: d.finish, circuit: false, poses: courseDrawing(d) },
    { ...arcadePeriodScenery(2, d.roadRevision, d.periodWidths), real: true, groundHeightAt: () => 0 });
}

test('the Nikkō inn turns its gable towards the square and stays inside its second-row parcel', async () => {
  const layout = nikko(), sites = layout.lots.filter(stationInn);
  assert.equal(sites.length, 1);
  const lot = sites[0]!;
  assert.ok(!lot.roadFront && lot.side === -1 && lot.row === 2 && Math.abs(lot.p - 86.5) < .1);
  assert.ok(!stationInn({ ...lot, row: 1 }) && !stationInn({ ...lot, depth: 13 }));
  const bytes = await readFile(new URL('../public/assets/models/roads/ekimae.glb', import.meta.url));
  const shape = await decodeModel(new Uint8Array(bytes).buffer);
  assert.ok(shape.index && shape.index.count < 81000);
  const vertices = shape.getAttribute('position');
  const assets = new Wayside({ ...layout, lots: sites }, 'nikko', { value: 1 },
    async name => name === 'ekimae' ? shape : new THREE.BufferGeometry());
  const b = new CityMeshBuilder(lot.x, lot.z);
  assert.equal(assets.chunk(b), undefined);
  await assets.ready;
  const chunk = assets.chunk(b)!;
  assert.ok(chunk.front(lot, layout.course, []));
  assert.ok(!chunk.front({ ...lot, p: 10 }, layout.course, []));
  const group = new THREE.Group();
  chunk.finish(group, 0, layout.chunkLength);
  const mesh = group.getObjectByName('Wayside / ekimae') as THREE.InstancedMesh;
  assert.equal(mesh.count, 1);
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(0, matrix);
  const p = new THREE.Vector3();
  const c = Math.cos(lot.yaw), s = Math.sin(lot.yaw);
  // Check every transformed vertex in the original frontage frame. Even the
  // outer ridge tiles and the lowest step must clear the station drive.
  for (let i = 0; i < vertices.count; ++i) {
    p.fromBufferAttribute(vertices, i).applyMatrix4(matrix);
    assert.ok(Math.abs(c * p.x - s * p.z) <= lot.width / 2);
    const depth = s * p.x + c * p.z;
    assert.ok(depth >= 0 && depth <= lot.depth && p.y >= lot.base + lot.rise);
  }
  const door = p.set(0, 0, -11).applyMatrix4(matrix);
  assert.ok(c * door.x - s * door.z < -10.99);
  mesh.dispose();
  for (const geometry of b.finish().values()) geometry.dispose();
  assets.dispose();
});

test('the opposite corner fits the original footprint and reuses three painted rooms', async () => {
  const layout = nikko(), sites = layout.lots.filter(stationShop);
  assert.equal(sites.length, 1);
  const lot = sites[0]!;
  assert.ok(!stationInn(lot) && !lot.roadFront && Math.abs(lot.p - 43.6) < .1);
  const bytes = await readFile(new URL('../public/assets/models/roads/miyage.glb', import.meta.url));
  const shape = await decodeModel(new Uint8Array(bytes).buffer);
  assert.ok(shape.index && shape.index.count < 36000);
  const p = shape.getAttribute('position');
  for (let i = 0; i < p.count; ++i) {
    assert.ok(Math.abs(p.getX(i)) <= lot.footprint.halfX && Math.abs(p.getZ(i)) <= lot.footprint.halfZ);
  }
  const assets = new Wayside({ ...layout, lots: sites }, 'nikko', { value: 1 },
    async name => name === 'miyage' ? shape : new THREE.BufferGeometry());
  await assets.ready;
  const b = new CityMeshBuilder(lot.x, lot.z), print = b.print;
  assert.ok(assets.chunk(b)!.front(lot, layout.course, []));
  assert.equal(b.print, print);
  const geometry = b.finish();
  assert.equal(geometry.get('shop')!.getAttribute('position').count, 12);
  for (const g of geometry.values()) g.dispose();
  assets.dispose();
});

test('both procedural buildings remain available if their models cannot be decoded', async t => {
  const layout = nikko(), lots = layout.lots.filter(l => stationInn(l) || stationShop(l));
  const warning = t.mock.method(console, 'warn', () => {});
  const assets = new Wayside({ ...layout, lots }, 'nikko', { value: 1 }, async name => {
    if (name === 'ekimae' || name === 'miyage') throw new Error('failed to decode building');
    return new THREE.BufferGeometry();
  });
  await assets.ready;
  assert.equal(warning.mock.callCount(), 2);
  const chunk = assets.chunk(new CityMeshBuilder(0, 0))!;
  for (const lot of lots) assert.equal(chunk.front(lot, layout.course, []), false);
  assets.dispose();
});
