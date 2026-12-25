import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { arcadeCourse, localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CityMeshBuilder, WALL_LAMP_STRIDE } from '../src/game/three/period-city/geometry';
import { kannaiDirectory } from '../src/game/three/period-city/kannai-directory';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { Mikage, shippingHall } from '../src/game/three/period-city/mikage';
import { illustratedPort } from '../src/game/three/period-city/port-fronts';
import { printSlice, signPrint, verticalWord, verticalWordSlice } from '../src/game/three/period-city/signs';

test('Mikage fits the canal corner and retains raised lettering at the entrance and on both blade faces', async t => {
  const bytes = await readFile(new URL('../public/assets/models/mikage/mikage.glb', import.meta.url));
  const shape = await decodeModel(new Uint8Array(bytes).buffer);
  t.after(() => shape.dispose());
  const { position, normal, color, _finish: finish } = shape.attributes;
  assert.ok(shape.index && shape.index.count > 0 && shape.index.count / 3 < 24000);
  assert.equal(shape.groups.length, 0);
  for (const attr of [position, normal, color, finish]) {
    assert.equal(attr.count, position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  shape.computeBoundingBox();
  const { min, max } = shape.boundingBox!;
  assert.ok(min.x > -23 && min.x < -21 && max.x > 20.7 && max.x < 22);
  assert.ok(min.y >= -.5 && min.y < .3 && max.y > 26 && max.y < 31);
  assert.ok(min.z > -7.25 && min.z < -5.5 && max.z > 21 && max.z < 22.5);

  // Sample outward-facing strokes in each letter cell, excluding the bronze and enamel grounds.
  const front = new Set<number>(), left = new Set<number>(), right = new Set<number>();
  for (let i = 0; i < position.count; i++) {
    if (finish.getZ(i) <= 1) continue;
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    if (Math.abs(z + 3.02) < .1 && Math.abs(y - 9.3) < .5 && Math.abs(x) < 2.36 && normal.getZ(i) < -.75)
      front.add(Math.floor(2 + x / 1.18));
    if (Math.abs(z + 2.008) > .74 || Math.abs(y - 8.37) > 3.25) continue;
    const side = Math.sign(x + 20.34);
    if (Math.abs(x + 20.34 - side * .263) < .08 && normal.getX(i) * side > .75)
      (side < 0 ? left : right).add(Math.round((10.813 - y) / 1.628));
  }
  for (const letters of [front, left, right]) assert.ok(letters.size >= 3);
});

for (const drive of [localArcadeCourse(1), arcadeCourse(1)]) {
  test('One shipping hall and paired Kannai tenant prints on ' + (drive.roadRevision ?? 'Harbor Run'), async t => {
    const previous = getPicture();
    t.after(() => setPicture(previous));
    setPicture('real');
    const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
    const options = illustratedPort(arcadePeriodScenery(1, drive.roadRevision, drive.periodWidths));
    const city = createPeriodCityLayout(course, { ...options, real: true, groundHeightAt: () => 0 });
    const lots = city.lots.filter(shippingHall);
    assert.equal(lots.length, 1);
    const lot = lots[0]!;
    assert.equal(shippingHall({ ...lot, blockedForecourt: true }), false);

    const shape = new THREE.BoxGeometry();
    let releases = 0;
    shape.addEventListener('dispose', () => releases++);
    const hall = new Mikage({ value: 1 }, async () => shape);
    const b = new CityMeshBuilder(73, -128), chunk = new THREE.Group();
    chunk.position.set(b.originX, 0, b.originZ);
    hall.attach(b, chunk, lots);
    assert.equal(b.triangles, 0);
    assert.equal(chunk.children.length, 0);
    assert.equal(b.wallLamps.length, 0);
    await hall.ready;
    for (const block of city.chunks.values()) hall.attach(b, chunk, block);
    assert.equal(chunk.children.length, 1);
    assert.equal(b.triangles, 12);
    const mesh = chunk.children[0];
    assert.ok(mesh instanceof THREE.InstancedMesh && mesh.count === 1 && mesh.geometry === shape);
    assert.ok(mesh.userData.sharedGeometry && !Array.isArray(mesh.material) && mesh.castShadow && mesh.receiveShadow);
    chunk.updateMatrixWorld(true);
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(0, matrix);
    matrix.premultiply(mesh.matrixWorld);
    const expected = new THREE.Matrix4().makeRotationY(lot.yaw).setPosition(lot.x, lot.base + lot.rise + .1, lot.z);
    matrix.elements.forEach((v, i) => assert.ok(Math.abs(v - expected.elements[i]) < 1e-4));
    const door = new THREE.Vector3(0, 3.72, -.55).applyMatrix4(matrix);
    assert.ok(door.distanceTo(new THREE.Vector3().fromArray(b.wallLamps)) < 1e-4);
    mesh.dispose();
    assert.equal(releases, 0);
    hall.dispose();
    assert.equal(releases, 1);

    const signs = new CityMeshBuilder(73, -128);
    const print = signs.print, colour = signs.colour.clone();
    for (const site of city.lots) kannaiDirectory(signs, site);
    assert.equal(signs.print, print);
    assert.ok(signs.colour.equals(colour));
    const parts = signs.finish();
    t.after(() => { for (const g of parts.values()) g.dispose(); });
    assert.ok(parts.has('lamp') && parts.has('metal') && parts.has('sign'));
    const { position, normal, uv } = parts.get('sign')!.attributes;
    assert.ok(position.count > 0 && position.count % 8 === 0);
    assert.equal(signs.wallLamps.length, position.count / 8 * WALL_LAMP_STRIDE);
    const available = new Set<string>(), printed = new Set<string>();
    for (let i = 0; verticalWord(i); i++) {
      const rect = printSlice(signPrint('vertical', i), ...verticalWordSlice(i, 20, .5));
      available.add(rect.map(Math.fround).join(','));
    }
    const n = (i: number) => new THREE.Vector3().fromBufferAttribute(normal, i);
    for (let i = 0; i < position.count; i += 8) {
      assert.ok(n(i).dot(n(i + 4)) < -.999);
      assert.ok(position.getY(i + 2) > position.getY(i));
      const rect = [uv.getX(i), uv.getY(i), uv.getX(i + 2), uv.getY(i + 2)].join(',');
      assert.ok(available.has(rect), 'the face carries a complete tenant word');
      printed.add(rect);
      for (let j = i; j < i + 4; j++) {
        assert.equal(uv.getX(j), uv.getX(j + 4));
        assert.equal(uv.getY(j), uv.getY(j + 4));
      }
    }
    assert.ok(printed.size > 1);
  });
}

test('Leaving Kannai aborts the hall request and releases a late decode', async () => {
  const shape = new THREE.BufferGeometry();
  let releases = 0, request: AbortSignal | undefined;
  shape.addEventListener('dispose', () => releases++);
  const hall = new Mikage({ value: 1 }, async signal => { request = signal; return shape; });
  hall.dispose();
  await hall.ready;
  assert.ok(request?.aborted);
  assert.equal(releases, 1);
});

test('The shipping hall and Kannai directories stay off other arcade courses', t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  setPicture('real');
  for (const style of [0, 2]) {
    const drive = localArcadeCourse(style);
    const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
    const options = arcadePeriodScenery(style, drive.roadRevision, drive.periodWidths);
    const city = createPeriodCityLayout(course, { ...options, real: true, groundHeightAt: () => 0 });
    assert.equal(city.lots.some(shippingHall), false);
    const b = new CityMeshBuilder(0, 0);
    for (const lot of city.lots) kannaiDirectory(b, lot);
    assert.equal(b.triangles, 0);
    assert.equal(b.wallLamps.length, 0);
  }
});
