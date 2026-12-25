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
import { displayBay, type Joinery } from '../src/game/three/period-city/komorebi';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { Wayside } from '../src/game/three/period-city/wayside';

async function part(name: Joinery) {
  const bytes = await readFile(new URL('../public/assets/models/komorebi/' + name + '.glb', import.meta.url));
  assert.ok(bytes.length < 75000);
  return decodeModel(new Uint8Array(bytes).buffer);
}

test('Komorebi leaves a real opening in the inn transom and recesses the lit screens behind their runners', async t => {
  for (const name of ['ranma', 'degoshi'] as const) {
    const shape = await part(name);
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(shape, mat);
    t.after(() => { shape.dispose(); mat.dispose(); });
    assert.ok(shape.index && shape.index.count / 3 < (name === 'ranma' ? 950 : 2200));
    const finish = shape.getAttribute('_finish');
    const colours = shape.getAttribute('color');
    assert.equal(finish.count, colours.count);
    let stained = 0, lamps = 0, metal = 0;
    for (let i = 0; i < finish.count; i++) {
      if (finish.getY(i) < 0) stained++;
      if (finish.getZ(i) > 1) lamps++;
      if (finish.getX(i) > .55) metal++;
    }
    assert.ok(stained && metal);
    const at = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x,y,-1), new THREE.Vector3(0,0,1)).intersectObject(mesh)[0]?.point.z;
    if (name === 'ranma') {
      assert.equal(lamps, 0);
      for (const x of [-.91,0,.91]) {
        assert.equal(at(x,.58), undefined);
        assert.ok(at(x,.96)! < 0);
      }
    } else {
      assert.ok(lamps > 30);
      const screen = at(.78,.79)!, runner = at(.73,.79)!;
      assert.ok(screen > runner + .024 && screen < runner + .08);
      assert.ok(at(-.146,1.14)! < -.24, 'shade in front of the rear wall');
      assert.ok(at(.1,.71)! < -.28, 'vase projects from the alcove');
    }
  }
});

for (const [track, region] of [[2,'nikko'],[0,'hakone']] as const) {
  test('Komorebi fits the existing upper floor and inn cap spacing in ' + region, async t => {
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
    const shop = lots.find(l => l.typology === 'machiya' && l.p > 110 && l.width > 6.4)!;
    assert.ok(inn && shop);
    const way = new Wayside({ ...plan, lots: [inn,shop], landmarks: [] }, region, {value: .8}, async name =>
      name === 'degoshi' || name === 'ranma' ? part(name) : new THREE.BufferGeometry());
    t.after(() => way.dispose());
    await way.ready;
    const build = (real: boolean) => {
      setPicture(real ? 'real' : 'pixel');
      const b = new CityMeshBuilder(3, -20), group = new THREE.Group(), chunk = way.chunk(b)!;
      for (const l of [inn,shop]) buildLot(b,{...l, x: 3, yaw: 0, z: -20, base: 0, rise: 0},[]);
      chunk.finish(group, 0, 80);
      for (const g of b.finish().values()) g.dispose();
      t.after(() => { group.traverse(ob => { if (ob instanceof THREE.InstancedMesh) ob.dispose(); }); });
      return group;
    };
    const real = build(true), pixel = build(false);
    for (const name of ['ranma','degoshi'] as const) {
      assert.equal(pixel.getObjectByName('Wayside / ' + name), undefined);
      const mesh = real.getObjectByName('Wayside / ' + name) as THREE.InstancedMesh;
      assert.ok(mesh?.isInstancedMesh && mesh.instanceColor && mesh.userData.sharedGeometry);
      if (name === 'degoshi') assert.equal(mesh.count, 1);
      const pitch = (inn.width - .14) / Math.round(inn.width / 2.6);
      for (let i = 0; i < mesh.count; i++) {
        const m = new THREE.Matrix4();
        mesh.getMatrixAt(i, m);
        const pos = new THREE.Vector3().setFromMatrixPosition(m);
        const bounds = new THREE.Box3().setFromBufferAttribute(mesh.geometry.getAttribute('position') as THREE.BufferAttribute).applyMatrix4(m);
        if (name === 'ranma') {
          const col = (pos.x + inn.width / 2 - .07) / pitch - .5;
          assert.ok(Math.abs(col - Math.round(col)) < 1e-5);
          assert.ok(Math.abs(bounds.max.x - bounds.min.x - pitch) < .005);
          assert.ok(Math.abs(pos.z + 1.10) < .001);
        } else {
          assert.ok(bounds.min.z > -.61 && bounds.max.z < -.14, 'between shade and original sash');
          assert.ok(bounds.min.y > 3.4 && bounds.max.y < 5.2);
        }
      }
    }
    const b = new CityMeshBuilder(0,0);
    assert.equal(displayBay(b,shop,0,2.2,1,3,-1,12), false, 'keep the sash without a model');
    way.chunk(b);
    b.mute = true;
    assert.equal(b.joinery!('degoshi',0,0,0,1,1,'#555555'),false);
    b.mute = false;
    assert.equal(displayBay(b,shop,0,2.2,1,3,1,12), false, 'keep the diners visible');
  });
}
