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
import { ShoppingStreet } from '../src/game/three/period-city/mise';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { isKoharu, koharuFittings, type KoharuFitting } from '../src/game/three/period-city/koharu';
import { Wayside } from '../src/game/three/period-city/wayside';

async function part(name: KoharuFitting) {
  const bytes = await readFile(new URL('../public/assets/models/koharu/' + name + '.glb', import.meta.url));
  assert.ok(bytes.length < (name === 'kissamado' ? 125000 : 96000));
  return decodeModel(new Uint8Array(bytes).buffer);
}

function plan(track: 0 | 2) {
  const d = localArcadeCourse(track);
  const options = illustratedApproach(arcadePeriodScenery(track, d.roadRevision, d.periodWidths), track);
  return createPeriodCityLayout({ length: d.finish, circuit: false, poses: courseDrawing(d) },
    { ...options, real: true, groundHeightAt: () => 0 });
}

test('the coffee counter opens onto the room and both bottle racks have real depth', async t => {
  let triangles = 0;
  const mat = new THREE.MeshBasicMaterial();
  t.after(() => mat.dispose());
  for (const name of koharuFittings) {
    const geo = await part(name), mesh = new THREE.Mesh(geo, mat);
    t.after(() => geo.dispose());
    const p = geo.getAttribute('position'), index = geo.index!, finish = geo.getAttribute('_finish');
    triangles += index.count / 3;
    const tri = new THREE.Triangle();
    for (let i = 0; i < index.count; i += 3) {
      tri.a.fromBufferAttribute(p, index.getX(i));
      tri.b.fromBufferAttribute(p, index.getX(i + 1));
      tri.c.fromBufferAttribute(p, index.getX(i + 2));
      assert.ok(tri.getArea() > 0, name + ' triangle ' + i / 3);
    }
    const hit = (x: number, y: number) =>
      new THREE.Raycaster(new THREE.Vector3(x,y,-1), new THREE.Vector3(0,0,1)).intersectObject(mesh)[0];
    if (name === 'kissamado') {
      assert.equal(hit(0,1), undefined);
      assert.equal(hit(-.42,1.33), undefined);
      assert.ok(finish.getZ(hit(.42,1.43)!.face!.a) > 2);
      assert.ok(hit(.705,.86)!.point.z > -.47); // Grinder hopper behind the counter lip.
      assert.ok(hit(.32,.47)!.point.z < -.64);
      const top = (x: number, z: number) =>
        new THREE.Raycaster(new THREE.Vector3(x,1.23,z), new THREE.Vector3(0,-1,0)).intersectObject(mesh)[0]!.point.y;
      // The highlights and shadows on the elm use these contact points.
      assert.ok(Math.abs(top(.05, -.41) - .498) < .001);
      assert.ok(top(.279, -.418) > .73);
      assert.ok(top(.791, -.326) > .91);
      // Liquid just below the rim on the left. The stacked cup is empty.
      assert.ok(Math.abs(top(-.164, -.419) - .591) < .002);
      assert.ok(top(-.379, -.296) + .06 < top(-.325, -.296));
    } else if (name === 'ramunebako') {
      assert.ok(finish.getZ(hit(.239,1.62)!.face!.a) > 1);
      for (const h of [.55, .89, 1.22]) {
        assert.ok(hit(.239,h)!.point.z < -.14);
        assert.ok(hit(-.179,h)!.point.z > .094);
      }
      assert.ok(hit(.119,.89)!.point.z > .094); // One bottle sold.
      assert.ok(hit(.285,1.021)!.point.z < -.31);
    } else {
      assert.ok(hit(.21,.68)!.point.z < -.111);
      assert.ok(hit(0,.68)!.point.z > -.025);
      assert.ok(hit(.24,.15)!.point.z < -.18);
    }
  }
  assert.ok(triangles <= 13000);
});

for (const [track, region, p, model] of [
  [2,'nikko',85.4,'kissamado'], [0,'hakone',72,'ramunebako'], [2,'nikko',88.1,'sakabako'],
] as const) {
  test(model + ' fits its opening ' + region + ' shop with the doors and other fittings present', async t => {
    const saved = getPicture();
    t.after(() => setPicture(saved));
    setPicture('real');
    const layout = plan(track);
    const site = layout.lots.find(l => l.row === 1 && Math.abs(l.p - p) < .15);
    assert.ok(site);
    const lot = { ...site, x: 0, z: 0, yaw: 0, base: 0, rise: 0 };
    const block = { ...layout, lots: [lot], landmarks: [] };
    const night = { value: track === 2 ? 0 : 1 };
    const shops = new ShoppingStreet(block, night, async () => new THREE.BufferGeometry());
    const way = new Wayside(block, region, night,
      async name => isKoharu(name) ? part(name) : new THREE.BufferGeometry());
    t.after(() => { shops.dispose(); way.dispose(); });
    await Promise.all([shops.ready, way.ready]);
    function build() {
      const b = new CityMeshBuilder(0, 0), chunk = way.chunk(b)!, group = new THREE.Group();
      shops.chunk(b);
      buildLot(b, lot, [], null, () => -.15);
      chunk.finish(group, 0, 80);
      for (const g of b.finish().values()) g.dispose();
      t.after(() => group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); }));
      return (name: KoharuFitting) => group.getObjectByName('Wayside / ' + name) as THREE.InstancedMesh;
    }
    const mesh = build()(model);
    assert.ok(mesh?.count === 1 && mesh.instanceColor && mesh.geometry.hasAttribute('joineryLight'), model);
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(0, m);
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox!.clone().applyMatrix4(m);
    const front = new THREE.Vector3(0, 0, -1).transformDirection(m);
    if (model === 'kissamado') {
      const pitch = (lot.depth - .36) / 3;
      assert.ok(box.min.z > pitch + .12 && box.max.z < 2 * pitch - .08);
      assert.ok(box.min.y > .56 && box.max.y < 2.81);
      assert.ok(box.min.x > -lot.width / 2 - 1 && box.max.x < -lot.width / 2);
      assert.ok(front.x * lot.side > .99);
    } else {
      assert.ok(Math.max(-box.min.x, box.max.x) < lot.width / 2);
      assert.ok(box.min.z > 1.12 - lot.clearance && box.max.z < -.94);
      assert.ok(box.min.y < -.15 && box.min.y > -.2);
      assert.ok(model === 'ramunebako' ? front.x * lot.side > .99 : front.z < -.99);
    }
    setPicture('pixel');
    const pixel = build();
    for (const name of koharuFittings) assert.equal(pixel(name), undefined);
  });
}
