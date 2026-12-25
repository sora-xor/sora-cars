import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { Ibuki } from '../src/game/three/period-city/ibuki';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { seeded } from '../src/game/three/period-city/layout';

test('Sakuragichō registers one baked draw in the current landmark frame and leaves the working dial clear', async t => {
  const previous = getPicture();
  setPicture('real');
  t.after(() => setPicture(previous));
  const bytes = await readFile(new URL('../public/assets/models/ibuki/ibuki.glb', import.meta.url));
  const shape = await decodeModel(new Uint8Array(bytes).buffer);
  const { position, _finish: finish } = shape.attributes;
  assert.ok(shape.index && shape.index.count / 3 < 16000);
  assert.equal(shape.groups.length, 0);
  for (const attr of [position, shape.attributes.normal, shape.attributes.color, finish]) {
    assert.equal(attr.count, position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  shape.computeBoundingBox();
  const { min, max } = shape.boundingBox!;
  assert.ok(min.x > -26.5 && min.x < -26 && max.x > 10.9 && max.x < 11.25);
  assert.ok(min.y > -.15 && max.y > 15.3 && max.y < 15.7);
  assert.ok(min.z > -3.4 && min.z < -3.1 && max.z > 18.5 && max.z < 19);
  assert.ok(Array.from({ length: finish.count }, (_, i) => finish.getZ(i)).some(value => value > 3));

  let releases = 0;
  shape.addEventListener('dispose', () => releases++);
  const station = new Ibuki({ value: 1 }, async () => shape);
  const b = new CityMeshBuilder(73, -128), chunk = new THREE.Group();
  chunk.position.set(b.originX, 0, b.originZ);
  station.attach(b, chunk);
  assert.equal(b.stationModel, undefined);
  await station.ready;
  station.attach(b, chunk);
  assert.equal(typeof b.stationModel, 'function');
  assert.equal(chunk.children.length, 0);
  // Registration happens before the builder knows the landmark's grade or yaw.
  const yaw = -.87;
  b.frame(121.25, 3.87, -87.2, yaw);
  buildLandmark(b, 'sakuragicho-station', seeded(1986));
  assert.equal(chunk.children.length, 1);
  const trim = chunk.children[0];
  assert.ok(trim instanceof THREE.InstancedMesh);
  assert.equal(trim.count, 1);
  assert.equal(trim.geometry, shape);
  assert.ok(trim.userData.sharedGeometry && !Array.isArray(trim.material));
  chunk.updateMatrixWorld(true);
  const matrix = new THREE.Matrix4();
  trim.getMatrixAt(0, matrix);
  matrix.premultiply(trim.matrixWorld);
  const expected = new THREE.Matrix4().makeRotationY(yaw).setPosition(121.25, 3.87, -87.2);
  matrix.elements.forEach((v, i) => assert.ok(Math.abs(v - expected.elements[i]) < 1e-5));

  const parts = b.finish(), material = new THREE.MeshBasicMaterial();
  const dial = new THREE.Mesh(parts.get('lamp')!, material);
  chunk.add(dial);
  chunk.updateMatrixWorld(true);
  t.after(() => { material.dispose(); for (const g of parts.values()) g.dispose(); });
  // Fire from the plaza along the local Z axis. A slightly misplaced
  // surround can leave the hands clear while clipping an hour mark.
  const ray = (r: number, angle: number) => {
    const at = (z: number) => b.world(new THREE.Vector3(r * Math.sin(angle), 12.4 + r * Math.cos(angle), z));
    const eye = at(-8), delta = at(1.84).sub(eye);
    return new THREE.Raycaster(eye, delta.clone().normalize(), 0, delta.length());
  };
  assert.equal(ray(0, 0).intersectObject(trim).length, 0);
  for (let hour = 0; hour < 12; hour++) {
    const a = hour * Math.PI / 6;
    assert.equal(ray(.94, a).intersectObject(trim).length, 0);
    assert.ok(ray(.91, a + .1).intersectObject(dial).length > 0);
    assert.ok(ray(1.065, a + .1).intersectObject(trim).length > 0);
  }
  trim.dispose();
  assert.equal(releases, 0, 'streaming a chunk out retains the course geometry');
  station.dispose();
  assert.equal(releases, 1);
});

test('switching courses aborts the station download and disposes a late decode without registering it', async () => {
  const shape = new THREE.BufferGeometry();
  let releases = 0;
  shape.addEventListener('dispose', () => releases++);
  const station = new Ibuki({ value: 1 }, async signal => {
    await Promise.resolve();
    assert.ok(signal.aborted);
    return shape;
  });
  station.dispose();
  await station.ready;
  assert.equal(releases, 1);
  const b = new CityMeshBuilder(12, 36);
  station.attach(b, new THREE.Group());
  assert.equal(b.stationModel, undefined);
});
