import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import type { WindowSeat } from '../src/game/three/period-city/engawa';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, type PeriodLot } from '../src/game/three/period-city/layout';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { Wayside } from '../src/game/three/period-city/wayside';
import { supperGallery } from '../src/game/three/period-city/yumoto-supper';

async function loadRoom(name: WindowSeat) {
  const bytes = await readFile(new URL('../public/assets/models/engawa/' + name + '.glb', import.meta.url));
  assert.ok(bytes.length < 145000);
  return decodeModel(Uint8Array.from(bytes).buffer);
}

for (const name of ['tsukimi', 'tsubaki'] as const) test(name + ' fits the sill and separates lit paper from timber', async t => {
  const g = await loadRoom(name);
  t.after(() => g.dispose());
  assert.ok(g.index && g.index.count / 3 < 5000);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  assert.ok(min.x >= -1.226 && max.x <= 1.226 && max.x - min.x > 2.4);
  assert.ok(min.y > -.03 && max.y < 1.93 && max.y > 1.88);
  assert.ok(min.z >= -.82 && min.z < -.7 && max.z <= 0);
  const finish = g.getAttribute('_finish'), paint = g.getAttribute('color');
  let emitting = 0, dark = 0;
  const wood = new Set<number>();
  for (let j = 0; j < finish.count; j++) {
    if (finish.getZ(j) > 1) emitting++;
    else if (finish.getZ(j) === 0) {
      dark++;
      wood.add(paint.getX(j));
    }
  }
  assert.ok(emitting > 16 && dark > 300 && wood.size > 20);
});

test('the two window seats face the starting grid on different storeys and bays', async t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  setPicture('real');
  const corner: PeriodLot = {
    id: '1:1:392', seed: 43, typology: 'machiya', row: 1, side: 1, character: 'yumoto', district: 'onsen', p: 39.2,
    x: 0, z: 0, yaw: 0, base: 0, rise: 0, clearance: 3.54, width: 6.4, depth: 9, storeys: 2,
    footprint: { x: 0, z: 4.5, yaw: 0, halfX: 3.2, halfZ: 4.5 },
  };
  const d = localArcadeCourse(0);
  const course = { length: d.finish, circuit: false, poses: courseDrawing(d) };
  const plan = illustratedApproach(arcadePeriodScenery(0, d.roadRevision, d.periodWidths), 0);
  const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: () => 0 });
  const way = new Wayside({ ...layout, lots: [corner], landmarks: [] }, 'hakone', { value: 1 }, async name =>
    name === 'tsukimi' || name === 'tsubaki' ? loadRoom(name) : new THREE.BufferGeometry());
  t.after(() => way.dispose());
  await way.ready;
  const b = new CityMeshBuilder(0, 0), group = new THREE.Group();
  const chunk = way.chunk(b)!;
  b.frame(0, 0, 0, 0);
  b.mute = true;
  assert.equal(b.windowSeat!('tsukimi', 0, 0, 0, 2.45, 0), false);
  b.mute = false;
  for (const width of [1.9, 3.1]) assert.equal(b.windowSeat!('tsubaki', 0, 0, 0, width, 0), false);
  supperGallery(b, corner, 1, 3.2, 2);
  supperGallery(b, corner, 2, 5.76, 2);
  chunk.finish(group, 0, 80);
  for (const [name, sill, z] of [['tsukimi', 3.414, 1.385], ['tsubaki', 5.974, 3.965]] as const) {
    const mesh = group.getObjectByName('Wayside / ' + name) as THREE.InstancedMesh;
    assert.ok(mesh?.isInstancedMesh);
    t.after(() => mesh.dispose());
    assert.equal(mesh.count, 1);
    assert.ok(!Array.isArray(mesh.material) && mesh.material.name === 'Engawa / ' + name);
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(0, matrix);
    assert.ok(Math.abs(matrix.determinant() - 1) < .001);
    assert.ok(new THREE.Vector3(0, 0, -1).transformDirection(matrix).x > .999);
    const origin = new THREE.Vector3().setFromMatrixPosition(matrix);
    assert.ok(origin.distanceTo(new THREE.Vector3(3.218, sill, z)) < .001);
  }
});
