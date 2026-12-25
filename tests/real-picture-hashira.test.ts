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
import { exposedEnd, fitBargeboard, gableFittings, isGableFitting, type GableFitting } from '../src/game/three/period-city/hashira';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { Wayside } from '../src/game/three/period-city/wayside';

async function part(name: GableFitting) {
  const bytes = await readFile(new URL('../public/assets/models/hashira/' + name + '.glb', import.meta.url));
  assert.ok(bytes.length < 155000);
  return decodeModel(new Uint8Array(bytes).buffer);
}

test('the gable has a projecting ridge, open sash and rolled tiles', async t => {
  let triangles = 0;
  for (const name of gableFittings) {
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
      assert.ok(tri.getArea() > 0, name);
    }
    const hit = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x,y,-1),
      new THREE.Vector3(0,0,1)).intersectObject(mesh)[0]?.point.z;
    if (name === 'hafu') {
      assert.ok(hit(0,2.426)! < -.61, 'ridge-end plate');
      assert.ok(hit(.066,.758)! > -.15, 'recess behind the grille');
      assert.ok(hit(0,.758)! < -.21, 'projecting vent bars');
    } else if (name === 'hisashi') {
      assert.ok(hit(0,.072)! < -.77, 'projecting tile roll');
      assert.ok(hit(.14,.072)! > -.69);
    } else {
      assert.equal(hit(.039,1.1), undefined, 'the room remains visible');
      assert.ok(hit(.242,1.1)! < -.15, 'outer stile');
      assert.ok(hit(-.351,1.1)! > -.1, 'inner stile');
    }
  }
  assert.ok(triangles < 9500);
});

for (const [track, region, p] of [[2,'nikko',85.4],[0,'hakone',65.2]] as const) {
  test('Hashira follows the actual roof and turns towards the approach in ' + region, async t => {
    const previous = getPicture();
    t.after(() => setPicture(previous));
    setPicture('real');
    const d = localArcadeCourse(track);
    const options = illustratedApproach(arcadePeriodScenery(track, d.roadRevision, d.periodWidths), track);
    const plan = createPeriodCityLayout({ length: d.finish, circuit: false, poses: courseDrawing(d) },
      { ...options, real: true, groundHeightAt: () => 0 });
    const target = plan.lots.find(l => exposedEnd(l) && Math.abs(l.p - p) < .2)!;
    assert.ok(target);
    const lot = { ...target, x: 0, yaw: 0, z: 0, base: 0, rise: 0 };
    assert.equal(exposedEnd({ ...lot, realFlankGap: [.5,.5] }), false);
    assert.equal(exposedEnd({ ...lot, row: 2 }), false);
    const way = new Wayside({ ...plan, lots: [lot], landmarks: [] }, region, { value: .8 }, async name =>
      isGableFitting(name) ? part(name) : new THREE.BufferGeometry());
    await way.ready;
    t.after(() => way.dispose());
    let ridge = 0, eave = 0;
    const build = () => {
      const b = new CityMeshBuilder(0,0), group = new THREE.Group(), chunk = way.chunk(b)!;
      const roof = b.gableRoof.bind(b);
      b.gableRoof = (...args) => {
        const [, , , left, right, h, rise, overhang = .45] = args;
        ridge = h + rise + .1;
        eave = h + .1 - rise * overhang / ((right - left) / 2 + overhang);
        roof(...args);
      };
      buildLot(b, lot, []);
      chunk.finish(group,0,80);
      for (const geo of b.finish().values()) geo.dispose();
      t.after(() => group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); }));
      return group;
    };
    const group = build();
    for (const name of gableFittings) {
      const model = group.getObjectByName('Wayside / ' + name) as THREE.InstancedMesh;
      assert.ok(model?.isInstancedMesh && model.instanceColor && model.userData.sharedGeometry);
      let flank = 0;
      for (let i = 0; i < model.count; i++) {
        const m = new THREE.Matrix4();
        model.getMatrixAt(i,m);
        const origin = new THREE.Vector3().setFromMatrixPosition(m);
        const look = new THREE.Vector3(0,0,-1).transformDirection(m);
        const box = new THREE.Box3().setFromBufferAttribute(model.geometry.getAttribute('position') as THREE.BufferAttribute).applyMatrix4(m);
        if (look.z < -.99) {
          assert.equal(lot.typology, 'house');
          assert.ok(box.min.z > -1 && box.max.z < 0);
          continue;
        }
        flank++;
        assert.ok(Math.abs(look.x - lot.side) < .001);
        assert.ok(Math.max(Math.abs(box.min.x), Math.abs(box.max.x)) < lot.width / 2 + .8);
        if (name === 'hafu') {
          assert.ok(Math.abs(origin.y - eave) < .001);
          assert.ok(Math.abs(new THREE.Vector3(0,2.1,0).applyMatrix4(m).y - ridge) < .001);
        }
      }
      assert.equal(flank, name === 'tsumado' ? (track === 2 ? 4 : 3) : 1);
    }
    assert.equal(fitBargeboard(new CityMeshBuilder(0,0),lot,5.6,2,.6), false);
    setPicture('pixel');
    const simple = build();
    for (const name of gableFittings) assert.equal(simple.getObjectByName('Wayside / ' + name), undefined);
  });
}
