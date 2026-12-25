import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { arcadeCourse, localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { PeriodCity } from '../src/game/three/period-city';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import type { CityFixture } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, WALL_LAMP_STRIDE } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { illustratedPort } from '../src/game/three/period-city/port-fronts';
import { Sumire, sumireLot } from '../src/game/three/period-city/sumire';
import { Suisen } from '../src/game/three/period-city/suisen';
import { materialTextures, shadowCasterBatches } from '../src/game/three/shader-warmup';

async function alleyMesh() {
  const bytes = await readFile(new URL('../public/assets/models/sumire/alley.glb', import.meta.url));
  return decodeModel(new Uint8Array(bytes).buffer);
}

test('The starting grid prepares both printed fronts outside its texture radius without drawing either', async t => {
  const group = new THREE.Group(), night = { value: 1 };
  const city = Object.assign(Object.create(PeriodCity.prototype), { group }) as PeriodCity;
  assert.equal(city.preparePrintedFronts(), true, 'no extra work on other routes');
  const shape = await alleyMesh(), print = new THREE.Texture(), bill = new THREE.Texture();
  const alley = new Sumire(night, async () => shape, async () => print);
  const cinema = new Suisen(night, async () => shape.clone(), async () => bill);
  t.after(() => { alley.dispose(); cinema.dispose(); });
  Object.assign(city, { alley, cinema });
  assert.equal(city.preparePrintedFronts(), false, 'wait for decoding');
  await Promise.all([alley.ready, cinema.ready]);
  assert.ok(city.preparePrintedFronts() && city.preparePrintedFronts());
  assert.equal(group.children.length, 2, 'one per front even after a light change');
  assert.ok(group.children.every(m => m instanceof THREE.InstancedMesh && !m.visible));
  assert.equal((group.children[0] as THREE.InstancedMesh).geometry, shape);
  const camera = new THREE.Sphere(new THREE.Vector3(600, 0, 0), 400);
  assert.deepEqual(new Set(materialTextures(group, camera)), new Set([print, bill]));
  assert.ok(shadowCasterBatches(group).length > 0);
  alley.dispose();
  assert.deepEqual(materialTextures(group, camera), [bill]);
  cinema.dispose();
  assert.equal(group.children.length, 0);
});

test('Sumire has one indexed mesh with outward-facing signs and a clear stair entrance', async t => {
  const mesh = await alleyMesh(), front = new THREE.Mesh(mesh, new THREE.MeshBasicMaterial());
  t.after(() => { mesh.dispose(); front.material.dispose(); });
  assert.ok(mesh.index && mesh.index.count > 0 && mesh.index.count / 3 < 22000);
  assert.equal(mesh.groups.length, 0);
  const position = mesh.getAttribute('position'), uv = mesh.getAttribute('_surface');
  for (const key of ['position', 'normal', 'color', '_finish', '_surface']) {
    const a = mesh.getAttribute(key);
    assert.equal(a.count, position.count);
    assert.ok(a.array.every(Number.isFinite));
  }
  for (let i = 0; i < uv.count; i++) {
    if (uv.getZ(i) <= .5) continue;
    assert.ok(uv.getX(i) >= 0 && uv.getX(i) <= 1 && uv.getY(i) >= 0 && uv.getY(i) <= 1);
  }
  const bill = await readFile(new URL('../public/assets/models/sumire/print.webp', import.meta.url));
  assert.equal(bill.toString('ascii', 8, 12), 'WEBP');
  assert.equal(bill.readUInt32LE(4) + 8, bill.length);
  function hit(x: number, y: number) {
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y, -7), new THREE.Vector3(0, 0, 1));
    const first = ray.intersectObject(front)[0];
    assert.ok(first?.face, `missing surface at ${x}, ${y}`);
    return first;
  }
  function print(x: number, y: number) {
    const first = hit(x, y), { a, b, c } = first.face!;
    const point = (i: number) => new THREE.Vector3().fromBufferAttribute(position, i);
    const tex = (i: number) => new THREE.Vector3().fromBufferAttribute(uv, i);
    const sample = THREE.Triangle.getInterpolation(first.point, point(a), point(b), point(c),
      tex(a), tex(b), tex(c), new THREE.Vector3());
    assert.ok(sample && sample.z > .95, `print behind its casing at ${x}, ${y}`);
    return sample;
  }
  // Left is positive X when viewed from the alley. Both signs read upright.
  assert.ok(print(-1, 3.09).x < print(-6, 3.09).x);
  assert.ok(print(-3.61, 3.09).y > .89);
  assert.ok(print(-5.326, 7).y < print(-5.326, 12).y);
  assert.ok(print(-5.326, 7).x < .18);
  assert.ok(print(6.976, 1.25).x > .18);
  assert.ok(print(1.77, 2.049).x > .57);
  // A misplaced horizontal guard across the ground landing would block the door.
  assert.ok(Math.abs(hit(1.77, .75).point.z + .346) < .005);
});

for (const drive of [arcadeCourse(1), localArcadeCourse(1)]) {
  test('Sumire faces the service court and clears the adjoining offices on ' + (drive.roadRevision ?? 'Harbor Run'), async t => {
    const previous = getPicture();
    t.after(() => setPicture(previous));
    setPicture('real');
    const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
    const options = illustratedPort(arcadePeriodScenery(1, drive.roadRevision, drive.periodWidths));
    const city = createPeriodCityLayout(course, { ...options, real: true, groundHeightAt: () => 0 });
    const sites = city.lots.filter(sumireLot);
    assert.equal(sites.length, 1);
    const lot = sites[0], mesh = await alleyMesh(), bill = new THREE.Texture();
    const alley = new Sumire({ value: 1 }, async () => mesh, async () => bill);
    t.after(() => alley.dispose());
    await alley.ready;
    const group = new THREE.Group(), b = new CityMeshBuilder(31, 74), fixtures: CityFixture[] = [];
    setPicture('pixel');
    alley.attach(b, group, city.lots, fixtures);
    assert.equal(group.children.length, 0);
    assert.equal(b.wallLamps.length, 0);
    assert.equal(fixtures.length, 0);
    setPicture('real');
    alley.attach(b, group, city.lots, fixtures);
    assert.equal(group.children.length, 1);
    const model = group.children[0];
    assert.ok(model instanceof THREE.InstancedMesh && model.geometry === mesh && model.userData.sharedGeometry);
    t.after(() => model.dispose());
    assert.equal(model.count, 1);
    assert.equal(b.triangles, mesh.index!.count / 3);
    assert.equal(bill.colorSpace, THREE.SRGBColorSpace);
    assert.equal(bill.flipY, true);
    const world = new THREE.Matrix4();
    model.getMatrixAt(0, world);
    world.premultiply(new THREE.Matrix4().makeTranslation(b.originX, 0, b.originZ));
    const local = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(world);
    // Walk from the front to the rear corner along the building's +X end wall.
    const frame = new THREE.Matrix4().makeRotationY(lot.yaw).setPosition(lot.x, lot.base + lot.rise + .1, lot.z);
    for (const z of [0, lot.depth]) {
      const corner = new THREE.Vector3(lot.width / 2, 0, z).applyMatrix4(frame);
      assert.ok(corner.distanceTo(local(z - lot.depth / 2, 0, 0)) < 1e-4);
    }
    assert.equal(b.wallLamps.length, 3 * WALL_LAMP_STRIDE);
    const lamps = [[-3.61, 2.7, -2.85], [1.77, 2.38, -1.04], [7.18, 2.34, -1.07]];
    lamps.forEach(([x, y, z], i) => {
      const lamp = new THREE.Vector3().fromArray(b.wallLamps, i * WALL_LAMP_STRIDE);
      assert.ok(lamp.distanceTo(local(x, y, z)) < 1e-4);
    });
    assert.equal(fixtures.length, 3);
    [-5.8, -1.7, 1.77].forEach((x, i) => {
      assert.ok(fixtures[i].position.distanceTo(local(x, 2.36, -2.24)) < 1e-4);
      assert.ok(fixtures[i].target.distanceTo(local(x, 0, -4.6)) < 1e-4);
    });
    // The awning reaches farther than the stairs. Test the actual triangles
    // against both angled neighbours with the layout's 30 cm lot margin.
    const neighbours = city.lots.filter(other => other.id === '1:1:5524' || other.id === '1:1:5915');
    assert.equal(neighbours.length, 2);
    for (const { footprint: f, id } of neighbours) {
      const matrix = new THREE.Matrix4().makeRotationY(f.yaw).setPosition(f.x, 0, f.z).invert().multiply(world);
      const size = new THREE.Vector3(f.halfX + .3, 40, f.halfZ + .3);
      const bounds = new THREE.Box3(size.clone().negate(), size), face = new THREE.Triangle();
      const vertices = mesh.getAttribute('position'), indices = mesh.index!;
      for (let i = 0; i < indices.count; i += 3) {
        face.setFromAttributeAndIndices(vertices, indices.getX(i), indices.getX(i + 1), indices.getX(i + 2));
        face.a.applyMatrix4(matrix); face.b.applyMatrix4(matrix); face.c.applyMatrix4(matrix);
        assert.ok(!bounds.intersectsTriangle(face), id);
      }
    }
  });
}
