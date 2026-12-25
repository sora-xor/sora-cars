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
import { isRoofFitting, roofFittings, type RoofFitting } from '../src/game/three/period-city/hibara';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { Wayside } from '../src/game/three/period-city/wayside';

async function part(name: RoofFitting) {
  const bytes = await readFile(new URL('../public/assets/models/hibara/' + name + '.glb', import.meta.url));
  assert.ok(bytes.length < 160000);
  return decodeModel(new Uint8Array(bytes).buffer);
}

test('Hibara preserves the swept silhouette, deep reveals and overhead clearance in one primitive per fitting', async t => {
  let triangles = 0;
  for (const name of roofFittings) {
    const g = await part(name);
    const m = new THREE.MeshBasicMaterial();
    const mesh = new THREE.Mesh(g,m);
    t.after(() => { g.dispose(); m.dispose(); });
    assert.ok(g.index && g.getAttribute('_finish') && g.getAttribute('color'));
    triangles += g.index.count / 3;
    const triangle = new THREE.Triangle(), position = g.getAttribute('position');
    for (let i = 0; i < g.index.count; i += 3) {
      triangle.a.fromBufferAttribute(position, g.index.getX(i));
      triangle.b.fromBufferAttribute(position, g.index.getX(i + 1));
      triangle.c.fromBufferAttribute(position, g.index.getX(i + 2));
      assert.ok(triangle.getArea() > 0, 'collapsed face in ' + name);
    }
    const at = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x,y,-2),
      new THREE.Vector3(0,0,1)).intersectObject(mesh)[0]?.point.z;
    const height = (x: number) => new THREE.Raycaster(new THREE.Vector3(x,3,0),
      new THREE.Vector3(0,-1,0)).intersectObject(mesh)[0]!.point.y;
    const bounds = new THREE.Box3().setFromObject(mesh);
    if (name === 'karahafu') {
      assert.ok(bounds.min.y + 3.12 > 2.5 && bounds.min.z - 1.66 > -2.75);
      assert.ok(height(0) - height(1.5) > .63);
      assert.ok(height(2.073) > height(1.8), 'copper kicks up at the outer tips');
      assert.ok(at(.872,-.251)! < -.65, 'pendant lamps clear the corbels');
      assert.ok(at(.02,.67)! < -.97 && at(.475,.302)! > -.68, 'silk inset behind the boss');
    } else if (name === 'chidori') {
      assert.ok(height(.02) > 1.62 && height(1.49) < .73);
      assert.ok(at(.036,.45)! > at(.002,.45)! + .036, 'vent grille in front of the paper');
    } else {
      assert.ok(bounds.max.x - bounds.min.x > 7);
      assert.ok(bounds.max.z > 1 && bounds.min.z < -.17, 'outlet returns to wall');
    }
  }
  assert.ok(triangles < 12000);
});

for (const [track,region] of [[2,'nikko'],[0,'hakone']] as const) {
  test('Hibara fits the first row in ' + region + ' and leaves the spa sign clear', async t => {
    const previous = getPicture();
    t.after(() => setPicture(previous));
    setPicture('real');
    const d = localArcadeCourse(track);
    const options = illustratedApproach(arcadePeriodScenery(track, d.roadRevision, d.periodWidths), track);
    const plan = createPeriodCityLayout({length: d.finish, circuit: false, poses: courseDrawing(d)}, {
      ...options, real: true, groundHeightAt: () => 0,
    });
    const lots = plan.lots.filter(l => l.row === 1 && !l.roadFront && l.p > 0 && l.p < 240);
    const inn = lots.find(l => l.typology === 'ryokan' && l.width > 14)!;
    const shop = lots.find(l => l.typology === 'machiya' && l.seed % 3 === 0 && l.p > 110)!;
    assert.ok(inn && shop);
    const way = new Wayside({ ...plan, landmarks: [] }, region, {value: .8}, async name =>
      isRoofFitting(name) ? part(name) : new THREE.BufferGeometry());
    t.after(() => way.dispose());
    await way.ready;
    function build(real: boolean, signed = false) {
      setPicture(real ? 'real' : 'pixel');
      const b = new CityMeshBuilder(3, -20), group = new THREE.Group(), chunk = way.chunk(b)!;
      if (signed) b.spaRoof = () => true;
      for (const lot of [inn,shop]) buildLot(b,{...lot, x: 3, yaw: 0, z: -20, base: 0, rise: 0},[]);
      chunk.finish(group, 0, 80);
      for (const g of b.finish().values()) g.dispose();
      t.after(() => { group.traverse(ob => { if (ob instanceof THREE.InstancedMesh) ob.dispose(); }); });
      return group;
    }
    const real = build(true), pixel = build(false), signed = build(true, true);
    for (const name of roofFittings) {
      const id = 'Wayside / ' + name;
      assert.equal(pixel.getObjectByName(id), undefined);
      assert.equal(!!signed.getObjectByName(id), name !== 'chidori');
      const mesh = real.getObjectByName(id) as THREE.InstancedMesh;
      assert.ok(mesh?.isInstancedMesh && mesh.userData.sharedGeometry && mesh.instanceColor);
      assert.equal(mesh.count, 1);
      const m = new THREE.Matrix4();
      mesh.getMatrixAt(0,m);
      const box = new THREE.Box3().setFromBufferAttribute(mesh.geometry.getAttribute('position') as THREE.BufferAttribute).applyMatrix4(m);
      const lot = name === 'karahafu' ? inn : shop;
      assert.ok(box.min.z > -lot.clearance + .3 && box.min.y > 2.5);
      assert.ok(Math.max(Math.abs(box.min.x),Math.abs(box.max.x)) < lot.width / 2 + .12);
    }
  });
}
