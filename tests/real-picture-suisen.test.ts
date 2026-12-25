import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { arcadeCourse, localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { buildLot, type CityFixture } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, WALL_LAMP_STRIDE } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { illustratedPort } from '../src/game/three/period-city/port-fronts';
import { cinemaLot, Suisen } from '../src/game/three/period-city/suisen';

async function cinemaMesh() {
  const bytes = await readFile(new URL('../public/assets/models/suisen/cinema.glb', import.meta.url));
  return decodeModel(new Uint8Array(bytes).buffer);
}

test('Suisen puts each poster and both directions of the cinema name on the outside of its own casing', async t => {
  const mesh = await cinemaMesh();
  const model = new THREE.Mesh(mesh, new THREE.MeshBasicMaterial());
  t.after(() => { mesh.dispose(); model.material.dispose(); });
  assert.ok(mesh.index && mesh.index.count / 3 < 16000);
  assert.equal(mesh.groups.length, 0);
  const uv = mesh.getAttribute('_surface');
  for (const key of ['_surface', '_finish', 'position', 'normal', 'color']) {
    const a = mesh.getAttribute(key);
    assert.equal(a.count, uv.count);
    assert.ok(a.array.every(Number.isFinite));
  }
  mesh.computeBoundingBox();
  const { min, max } = mesh.boundingBox!;
  assert.ok(min.x >= -9.8 && max.x <= 9.8 && min.z > -3.2 && max.z <= .1);
  assert.ok(min.y > -.3 && max.y < 14.25 && max.y > 13);
  // A ray from the spectator hits the print first. UVs at the left
  // and top must read correctly on each side of the projecting sign.
  const point = (i: number) => new THREE.Vector3().fromBufferAttribute(mesh.attributes.position, i);
  const tex = (i: number) => new THREE.Vector3().fromBufferAttribute(uv, i);
  function hit(x: number, y: number, z = -5, side = 0) {
    const cast = new THREE.Raycaster(new THREE.Vector3(x, y, z), new THREE.Vector3(-side, 0, side ? 0 : 1));
    const first = cast.intersectObject(model)[0];
    assert.ok(first?.face, `missing surface at ${x},${y},${z}`);
    const { a, b, c } = first.face;
    const sample = THREE.Triangle.getInterpolation(first.point,
      point(a), point(b), point(c), tex(a), tex(b), tex(c), new THREE.Vector3());
    assert.ok(sample && sample.z > .95, 'printed face in front of metal frame');
    return sample;
  }
  for (const s of [-1, 1]) {
    // Street-side barrier feet cross the pavement below the lobby step.
    const foot = new THREE.Raycaster(new THREE.Vector3(s * .795, -.115, -3), new THREE.Vector3(0, 0, 1));
    const base = foot.intersectObject(model)[0];
    assert.ok(base && base.point.z < -2.36, 'rope post must reach the pavement');
    const at = (u: number, h: number) => hit(8.8 + 4*s, h, -1.964 - s*u, s);
    assert.ok(at(-.68, 8).x < at(.68, 8).x);
    assert.ok(at(0, 7).y < at(0, 11).y);
    for (let i = 0; i < 3; i++) {
      const paper = hit(s*(4.433+i*1.732), 1.55);
      assert.ok(paper.x > 0 && paper.x < .71 && paper.y > .35 && paper.y < .85);
    }
  }
  assert.ok(hit(6, 4).x < hit(-6, 4).x);
  assert.ok(hit(0, 3.85).y < hit(0, 4.35).y);
});

for (const drive of [arcadeCourse(1), localArcadeCourse(1)]) {
  test('Only the bank street cinema reserves the lobby on ' + (drive.roadRevision ?? 'Harbor Run'), async t => {
    const previous = getPicture();
    setPicture('real');
    t.after(() => setPicture(previous));
    const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
    const options = illustratedPort(arcadePeriodScenery(1, drive.roadRevision, drive.periodWidths));
    const city = createPeriodCityLayout(course, { ...options, real: true, groundHeightAt: () => 0 });
    const occupied = city.lots.filter(cinemaLot);
    assert.equal(occupied.length, 1);
    const lot = occupied[0];
    assert.ok(!cinemaLot({ ...lot, clearance: 3.5 }));
    const mesh = await cinemaMesh(), texture = new THREE.Texture();
    const cinema = new Suisen({ value: 1 }, async () => mesh, async () => texture);
    t.after(() => cinema.dispose());
    const b = new CityMeshBuilder(31, 74), group = new THREE.Group(), fixtures: CityFixture[] = [];
    assert.equal(cinema.attach(b, group, city.lots, fixtures), undefined);
    await cinema.ready;
    setPicture('pixel');
    assert.equal(cinema.attach(b, group, city.lots, fixtures), undefined);
    setPicture('real');
    assert.equal(cinema.attach(b, group, city.lots, fixtures), lot);
    assert.equal(group.children.length, 1);
    const sign = group.children[0];
    assert.ok(sign instanceof THREE.InstancedMesh && sign.userData.sharedGeometry && sign.geometry === mesh);
    const transform = new THREE.Matrix4();
    sign.getMatrixAt(0, transform);
    const expected = new THREE.Matrix4().makeRotationY(lot.yaw)
      .setPosition(lot.x-b.originX, lot.base+lot.rise+.1, lot.z-b.originZ);
    transform.elements.forEach((v,i) => assert.ok(Math.abs(v-expected.elements[i]) < 1e-4));
    assert.equal(fixtures.length, 3);
    assert.equal(b.wallLamps.length, 3*WALL_LAMP_STRIDE);
    assert.equal(texture.colorSpace, THREE.SRGBColorSpace);
    assert.equal(texture.flipY, true);
    buildLot(b, lot, fixtures, course, city.groundHeightAt, true);
    const built = b.finish();
    assert.ok(built.has('wall') && built.has('metal'));
    for (const g of built.values()) g.dispose();
    sign.dispose();
  });
}

test('An incomplete cinema or a course switch releases each resource that arrived exactly once', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  for (const failure of ['mesh', 'coordinates', 'bill', 'course switch']) {
    const shape = await cinemaMesh(), bill = new THREE.Texture();
    let models = 0, prints = 0;
    shape.addEventListener('dispose', () => models++);
    bill.addEventListener('dispose', () => prints++);
    if (failure === 'coordinates') shape.deleteAttribute('_surface');
    const cinema = new Suisen({ value: 1 }, async signal => {
      if (failure === 'mesh') throw new Error('No model');
      await Promise.resolve();
      assert.equal(signal.aborted, failure === 'course switch');
      return shape;
    }, async () => {
      if (failure === 'bill') throw new Error('No print');
      return bill;
    });
    if (failure === 'course switch') cinema.dispose();
    await cinema.ready;
    const warmup = new THREE.Group();
    assert.ok(cinema.prepare(warmup), 'a failed or cancelled front cannot block the countdown');
    assert.equal(warmup.children.length, 0);
    cinema.dispose();
    assert.equal(models, failure === 'mesh' ? 0 : 1);
    assert.equal(prints, failure === 'bill' ? 0 : 1);
    if (!models) shape.dispose();
    if (!prints) bill.dispose();
  }
  assert.equal(warn.mock.callCount(), 3);
});
