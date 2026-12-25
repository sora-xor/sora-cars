import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { PeriodPeople } from '../src/game/three/period-city/people';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { galleryGuests } from '../src/game/three/period-city/tsutsuji';
import { Wayside } from '../src/game/three/period-city/wayside';

async function planter() {
  const bytes = await readFile(new URL('../public/assets/models/tsutsuji/tsutsuji.glb', import.meta.url));
  assert.ok(bytes.length < 185000);
  return decodeModel(new Uint8Array(bytes).buffer);
}

test('the planter saddles straddle a ten-centimetre rail and the vines hang over the front', async t => {
  const model = await planter();
  t.after(() => model.dispose());
  const p = model.getAttribute('position'), index = model.index!;
  assert.ok(index.count < 12000 && model.getAttribute('color') && model.getAttribute('_finish'));
  const tri = new THREE.Triangle();
  for (let i = 0; i < index.count; i += 3) {
    tri.a.fromBufferAttribute(p, index.getX(i));
    tri.b.fromBufferAttribute(p, index.getX(i + 1));
    tri.c.fromBufferAttribute(p, index.getX(i + 2));
    assert.ok(tri.getArea() > 0);
  }
  const metal = new THREE.MeshBasicMaterial();
  t.after(() => metal.dispose());
  const mesh = new THREE.Mesh(model, metal);
  for (const x of [-.434, .434]) {
    const faces = new THREE.Raycaster(new THREE.Vector3(x, -.117, -1), new THREE.Vector3(0,0,1))
      .intersectObject(mesh).map(hit => hit.point.z);
    assert.ok(faces.some(z => z < -.05 && z > -.08) && faces.some(z => z > .05 && z < .08));
  }
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < -.18) assert.ok(p.getZ(i) < -.08, 'foliage clears the balusters');
  }
});

for (const [track, region] of [[2,'nikko'], [0,'hakone']] as const) {
  test('planters and watching guests share the working inn galleries in ' + region, async t => {
    const previous = getPicture();
    t.after(() => setPicture(previous));
    setPicture('real');
    const d = localArcadeCourse(track);
    const options = illustratedApproach(arcadePeriodScenery(track, d.roadRevision, d.periodWidths), track);
    const plan = createPeriodCityLayout({ length: d.finish, circuit: false, poses: courseDrawing(d) },
      { ...options, real: true, groundHeightAt: () => 0 });
    const inn = plan.lots.find(l => l.row === 1 && !l.roadFront && l.p > 0 && l.typology === 'ryokan')!;
    assert.ok(inn && inn.p < 75);
    const site = { ...plan, lots: [inn] };
    const guests = galleryGuests(site);
    assert.ok(guests.length > 0 && guests.length <= 2);
    assert.deepEqual(galleryGuests({ ...site, street: { ...site.street, raceCrowds: false } }), []);
    assert.deepEqual(galleryGuests({ ...site, lots: [{ ...inn, row: 2 }] }), []);
    const way = new Wayside({ ...site, landmarks: [] }, region, { value: .8 }, async name =>
      name === 'tsutsuji' ? planter() : new THREE.BufferGeometry());
    t.after(() => way.dispose());
    await way.ready;
    const build = () => {
      const b = new CityMeshBuilder(inn.x, inn.z), group = new THREE.Group(), chunk = way.chunk(b)!;
      buildLot(b, inn, []);
      chunk.finish(group, 0, 80);
      for (const g of b.finish().values()) g.dispose();
      t.after(() => group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); }));
      return group.getObjectByName('Wayside / tsutsuji') as THREE.InstancedMesh;
    };
    const boxes = build();
    assert.ok(boxes?.isInstancedMesh && boxes.userData.sharedGeometry && boxes.instanceColor);
    const people = new PeriodPeople(undefined, undefined, ['a.png', 'b.png']);
    t.after(() => people.clear());
    const h = inn.base + inn.rise + .1, c = Math.cos(inn.yaw), s = Math.sin(inn.yaw);
    const local = (p: THREE.Vector3) => p.applyAxisAngle(new THREE.Vector3(0,1,0), -inn.yaw);
    const matrix = new THREE.Matrix4();
    for (const rain of [0, 1]) {
      people.update(site, inn.p, .2 + rain, rain);
      for (let j = 0; j < guests.length; j++) {
        const guest = guests[j]!, k = people.mesh.count - guests.length + j;
        people.mesh.getMatrixAt(k, matrix);
        const actual = new THREE.Vector3().setFromMatrixPosition(matrix);
        assert.ok(actual.distanceTo(guest) < .002);
        assert.ok(people.walkers!.covered.getX(k), 'close observer uses the 3D cast');
        const dx = guest.x - inn.x, dz = guest.z - inn.z;
        const x = dx * c - dz * s, z = dx * s + dz * c;
        assert.ok(z > -.81 && z < -.56);
        assert.ok(Math.abs(Math.cos(guest.yaw - inn.yaw) + 1) < .19, 'looking out into the road');
        assert.ok([3.2,6.1].some(y => Math.abs(y + h - guest.y) < .001));
        for (let i = 0; i < boxes.count; i++) {
          boxes.getMatrixAt(i, matrix);
          const box = local(new THREE.Vector3().setFromMatrixPosition(matrix));
          assert.ok(Math.abs(box.z + 1.1) < .001);
          assert.ok([4.15,7.05].some(y => Math.abs(y + h - box.y) < .001));
          assert.ok(Math.abs(box.y - guest.y - .95) > .01 || Math.abs(x - box.x) > 1.45);
        }
      }
    }
    setPicture('pixel');
    assert.equal(build(), undefined);
  });
}
