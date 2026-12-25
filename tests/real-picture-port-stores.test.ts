import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { arcadeCourse, localArcadeCourse } from '../src/game/drive/setup';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedPort, portFronts } from '../src/game/three/period-city/port-fronts';
import { PortStores } from '../src/game/three/period-city/port-stores';
import { portWharf } from '../src/game/three/period-city/port-wharf';

test('the three open brick stores share one model and stay on their own aprons', async t => {
  const bytes = await readFile(new URL('../public/assets/models/minato/sanei.glb', import.meta.url));
  const model = await decodeModel(new Uint8Array(bytes).buffer);
  const vertices = model.getAttribute('position');
  assert.ok(model.index && model.index.count < 60000);
  for (const attr of ['normal', 'color', '_finish']) {
    assert.equal(model.getAttribute(attr).count, vertices.count);
    assert.ok(model.getAttribute(attr).array.every(Number.isFinite));
  }
  let releases = 0;
  model.addEventListener('dispose', () => ++releases);
  const stores = new PortStores(async () => model);
  await stores.ready;
  for (const drive of [arcadeCourse(1), localArcadeCourse(1)]) {
    const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
    const options = illustratedPort(arcadePeriodScenery(1,drive.roadRevision,drive.periodWidths));
    const layout = createPeriodCityLayout(course, { ...options, real: true, groundHeightAt: () => 0 });
    const b = new CityMeshBuilder(31,83);
    const mesh = portFronts(b, layout, 0, stores);
    assert.ok(mesh && mesh.geometry === model && mesh.userData.sharedGeometry);
    t.after(() => { for (const part of b.finish().values()) part.dispose(); });
    assert.equal(mesh.count,3);
    const matrix = new THREE.Matrix4(), point = new THREE.Vector3();
    for (const [i, station] of [10,24,66].entries()) {
      mesh.getMatrixAt(i, matrix);
      const box = new THREE.Box3();
      for (let k = 0; k < vertices.count; k++) {
        point.fromBufferAttribute(vertices,k).applyMatrix4(matrix);
        point.x += b.originX;
        point.z += b.originZ;
        box.expandByPoint(point);
      }
      assert.ok(box.min.z > station - 7 && box.max.z < station + 7);
      assert.ok(box.min.x < -18 && box.min.x > -28.1 && box.max.x < -9.02);
      assert.ok(box.min.y >= .001*station && box.max.y < 8.8+.001*station);
      for (const x of [box.min.x,box.max.x]) for (const z of [box.min.z,box.max.z])
        assert.ok(roadPlantingClear(course,x,z,1.5));
    }
    mesh.dispose();
    assert.equal(releases,0);
  }
  stores.dispose();
  assert.equal(releases,1);
});

test('fallback while loading, followed by a full opening and the rear dispatch counter', async () => {
  const stores = new PortStores(async () => new THREE.BufferGeometry());
  const b = new CityMeshBuilder(0,0);
  const loading = new CityMeshBuilder(0,0);
  const pending = stores.batch(loading);
  assert.equal(pending,undefined);
  portWharf(loading,66,80,pending);
  const fallback = loading.finish();
  assert.ok(fallback.get('shop')!.boundingBox!.min.x > -18);
  for (const g of fallback.values()) g.dispose();
  await stores.ready;
  const batch = stores.batch(b)!;
  const { print, pattern, window } = b;
  portWharf(b,66,80,batch);
  const mesh = batch.finish()!;
  assert.equal(mesh.count,1);
  assert.equal(b.print,print);
  assert.equal(b.window,window);
  assert.equal(b.pattern,pattern);
  const parts = b.finish();
  assert.ok(parts.has('flag') && parts.has('sign') && parts.has('glass'));
  const rear = parts.get('shop')!.getAttribute('position');
  for (let i=0; i<rear.count; i++) assert.ok(rear.getX(i) < -18);
  for (const g of parts.values()) g.dispose();
  mesh.dispose();
  const closed = new CityMeshBuilder(0,0);
  const next = stores.batch(closed)!;
  portWharf(closed,80,81,next);
  assert.equal(next.finish(),undefined);
  const end = closed.finish();
  assert.ok(end.has('wall') && !end.has('shop'));
  for (const part of end.values()) part.dispose();
  stores.dispose();
});

test('a decode which finishes after leaving the waterfront is released', async () => {
  let released = false;
  const stores = new PortStores(async signal => {
    await Promise.resolve();
    assert.ok(signal.aborted);
    const model = new THREE.BufferGeometry();
    model.addEventListener('dispose', () => { released = true; });
    return model;
  });
  stores.dispose();
  await stores.ready;
  assert.ok(released);
  assert.equal(stores.batch(new CityMeshBuilder(0,0)), undefined);
});

test('the seven staffed wharf windows open onto real counters and recessed office walls', t => {
  for (const [p, windows] of [[10, [0, 1]], [24, [0, 1, 3]], [66, [2, 3]], [80, []]] as const) {
    const builder = new CityMeshBuilder(0, 0);
    portWharf(builder, p, p + 1);
    const parts = builder.finish();
    const material = new THREE.MeshBasicMaterial();
    const meshes = [...parts].map(([key, g]) => {
      const mesh = new THREE.Mesh(g, material);
      mesh.name = key;
      return mesh;
    });
    t.after(() => { material.dispose(); for (const part of parts.values()) part.dispose(); });
    const offices = new Set<number>(windows);
    [-4.14, -1.39, 1.39, 4.14].forEach((x, i) => {
      // Look through a pane, clear of the vertical and horizontal bars.
      const see = (y: number) => new THREE.Raycaster(
        new THREE.Vector3(-11.6, y + p * .001, p + x + .36), new THREE.Vector3(-1, 0, 0)
      ).intersectObjects(meshes)[0];
      const wall = see(6.46);
      if (!offices.has(i)) {
        assert.equal(wall.object.name, 'glass');
        return;
      }
      assert.equal(wall.object.name, 'lamp');
      assert.ok(wall.distance > 2);
      const counter = see(5.66);
      assert.equal(counter.object.name, 'lamp');
      assert.ok(counter.distance > .65 && counter.distance < .8);
    });
  }
});
