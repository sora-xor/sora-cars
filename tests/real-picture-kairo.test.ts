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
import { fitRail, galleryFittings, isGalleryFitting, type GalleryFitting } from '../src/game/three/period-city/kairo';
import { arcadePeriodScenery, createPeriodCityLayout, type PeriodLot } from '../src/game/three/period-city/layout';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { Wayside } from '../src/game/three/period-city/wayside';

async function part(name: GalleryFitting) {
  const bytes = await readFile(new URL('../public/assets/models/kairo/' + name + '.glb', import.meta.url));
  assert.ok(bytes.length < 48000);
  return decodeModel(new Uint8Array(bytes).buffer);
}

test('Kairō has open rails, rolled tiles, divided linen panels and a stepped stone roof', async t => {
  let triangles = 0;
  for (const name of galleryFittings) {
    const model = await part(name), material = new THREE.MeshBasicMaterial();
    t.after(() => { model.dispose(); material.dispose(); });
    const mesh = new THREE.Mesh(model, material), p = model.getAttribute('position'), index = model.index!;
    assert.ok(model.getAttribute('color') && model.getAttribute('_finish'));
    triangles += index.count / 3;
    const tri = new THREE.Triangle();
    for (let i = 0; i < index.count; i += 3) {
      tri.a.fromBufferAttribute(p, index.getX(i));
      tri.b.fromBufferAttribute(p, index.getX(i + 1));
      tri.c.fromBufferAttribute(p, index.getX(i + 2));
      assert.ok(tri.getArea() > 0, name + ' triangle ' + i / 3);
    }
    const hit = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x,y,-1),
      new THREE.Vector3(0,0,1)).intersectObject(mesh)[0]?.point.z;
    if (name === 'kouran') {
      assert.equal(hit(.202,.503), undefined);
      assert.ok(hit(.154,.503)! < -.024);
      assert.ok(hit(0,-.198)! < -.21);
      assert.ok(hit(0,1.093)! < -.098);
    } else if (name === 'nokigawara') {
      assert.ok(hit(0,.055)! < -.098);
      assert.ok(hit(.12,.055)! > -.059);
      assert.ok(hit(.49,-.171)! < -.045);
    } else if (name === 'himaku') {
      assert.equal(hit(0,-.488), undefined);
      assert.ok(hit(.227,-.978)! < hit(.227,-.09)! - .06);
    } else {
      assert.ok(hit(0,1.963)! < -.42);
      assert.ok(hit(.108,1.585)! > -.305);
      assert.ok(hit(0,2.224)! < -.075);
    }
  }
  assert.ok(triangles <= 4200);
});

for (const [track, region, innP, houseP, shopP] of [[2,'nikko',66.6,85.4,88.1],[0,'hakone',89.4,165.4,65.2]] as const) {
  test('galleries turn the corner and the inn entrance stays clear in ' + region, async t => {
    const previous = getPicture();
    t.after(() => setPicture(previous));
    setPicture('real');
    const d = localArcadeCourse(track);
    const options = illustratedApproach(arcadePeriodScenery(track, d.roadRevision, d.periodWidths), track);
    const plan = createPeriodCityLayout({ length: d.finish, circuit: false, poses: courseDrawing(d) },
      { ...options, real: true, groundHeightAt: () => 0 });
    const find = (typology: PeriodLot['typology'], p: number) => {
      const lot = plan.lots.find(l => l.typology === typology && l.row === 1 && Math.abs(l.p - p) < .2);
      assert.ok(lot, typology + ' at ' + p);
      return { ...lot, x: 0, z: 0, yaw: 0, base: 0, rise: 0 };
    };
    const inn = find('ryokan', innP), house = find('house', houseP), shop = find('shophouse', shopP);
    const way = new Wayside({ ...plan, lots: [inn,house,shop], landmarks: [] }, region, { value: .8 }, async name =>
      isGalleryFitting(name) ? part(name) : new THREE.BufferGeometry());
    await way.ready;
    t.after(() => way.dispose());
    const build = (lot: PeriodLot) => {
      const b = new CityMeshBuilder(0, 0), group = new THREE.Group(), chunk = way.chunk(b)!;
      buildLot(b, lot, []);
      chunk.finish(group, 0, 80);
      for (const geo of b.finish().values()) geo.dispose();
      t.after(() => group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); }));
      return (name: GalleryFitting) => {
        const mesh = group.getObjectByName('Wayside / ' + name) as THREE.InstancedMesh;
        if (!mesh) return [];
        assert.ok(mesh.isInstancedMesh && mesh.instanceColor && mesh.userData.sharedGeometry);
        return Array.from({ length: mesh.count }, (_, i) => {
          const m = new THREE.Matrix4();
          mesh.getMatrixAt(i, m);
          const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.getAttribute('position') as THREE.BufferAttribute).applyMatrix4(m);
          const look = new THREE.Vector3(0,0,-1).transformDirection(m);
          assert.ok(box.min.z > 1.1 - lot.clearance);
          return { box, look, centre: new THREE.Vector3().setFromMatrixPosition(m) };
        });
      };
    };
    const guesthouse = build(inn);
    const lamps = guesthouse('ishidoro');
    assert.equal(lamps.length, 2);
    const door = (lamps[0]!.centre.x + lamps[1]!.centre.x) / 2;
    for (const { box, centre } of lamps) {
      assert.ok(Math.abs(Math.abs(centre.x - door) - 2.4) < .001);
      assert.ok(box.min.y < 1.35 && box.max.y < 2.61 && box.min.y > 1.25);
    }
    const cloths = guesthouse('himaku');
    assert.ok(cloths.length > 0 && cloths.length <= 3);
    for (const { box } of cloths) {
      assert.ok(box.max.x < door - 3.8 || box.min.x > door + 3.8);
      assert.ok(Math.max(box.max.x, -box.min.x) < inn.width / 2);
      assert.ok(box.min.z > -1 && box.max.z < -.51 && box.min.y > 1.65);
    }
    for (const [building, w] of [[guesthouse, inn.width],[build(shop), shop.width]] as const) {
      const tiles = building('nokigawara');
      assert.ok(tiles.length >= 2);
      assert.ok(Math.abs(tiles[0]!.box.min.x + w/2 + .1) < .015);
      assert.ok(Math.abs(tiles.at(-1)!.box.max.x - w/2 - .1) < .015);
    }
    const rails = build(house)('kouran');
    const front = rails.filter(r => r.look.z < -.99);
    assert.ok(front.length > 1);
    for (let i = 1; i < front.length; i++)
      assert.ok(Math.abs(front[i - 1]!.box.max.x - front[i]!.box.min.x) < .003);
    assert.ok(rails.some(r => Math.abs(r.look.x) > .99));
    const b = new CityMeshBuilder(0, 0);
    assert.equal(fitRail(b, house, -4, 4, 2.95, 0, 1.08, 0), false);
    b.joinery = () => true;
    assert.equal(fitRail(b, { ...house, row: 2 }, -4, 4, 2.95, 0, 1.08, 0), false);
    setPicture('pixel');
    for (const lot of [inn, house, shop]) {
      const simple = build(lot);
      for (const name of galleryFittings) assert.equal(simple(name).length, 0);
    }
  });
}
