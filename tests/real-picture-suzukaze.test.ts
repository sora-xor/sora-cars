import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { innThreshold } from '../src/game/three/period-city/ajiro';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, type PeriodLot } from '../src/game/three/period-city/layout';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { stationInn } from '../src/game/three/period-city/roads-plan';
import { isSuzukaze, suzukazeFittings, type SuzukazeFitting } from '../src/game/three/period-city/suzukaze';
import { Wayside } from '../src/game/three/period-city/wayside';

async function part(name: SuzukazeFitting) {
  const bytes = await readFile(new URL('../public/assets/models/suzukaze/' + name + '.glb', import.meta.url));
  assert.ok(bytes.length < 48000);
  return decodeModel(new Uint8Array(bytes).buffer);
}

function plan(track: 0 | 2) {
  const d = localArcadeCourse(track);
  const options = illustratedApproach(arcadePeriodScenery(track, d.roadRevision, d.periodWidths), track);
  return createPeriodCityLayout({ length: d.finish, circuit: false, poses: courseDrawing(d) },
    { ...options, real: true, groundHeightAt: () => 0 });
}

test('the three Suzukaze fittings preserve the folds, pigment mask and open trestle', async t => {
  let triangles = 0;
  const mat = new THREE.MeshBasicMaterial();
  t.after(() => mat.dispose());
  for (const name of suzukazeFittings) {
    const geo = await part(name), mesh = new THREE.Mesh(geo, mat);
    t.after(() => geo.dispose());
    const p = geo.getAttribute('position'), index = geo.index!, finish = geo.getAttribute('_finish');
    assert.equal(p.count, finish.count);
    triangles += index.count / 3;
    const tri = new THREE.Triangle();
    for (let i = 0; i < index.count; i += 3) {
      tri.a.fromBufferAttribute(p, index.getX(i));
      tri.b.fromBufferAttribute(p, index.getX(i + 1));
      tri.c.fromBufferAttribute(p, index.getX(i + 2));
      assert.ok(tri.getArea() > 0, name + ' triangle ' + i / 3);
    }
    const hit = (x: number, y: number) =>
      new THREE.Raycaster(new THREE.Vector3(x, y, -1), new THREE.Vector3(0,0,1)).intersectObject(mesh)[0];
    if (name === 'umemaku') {
      assert.ok(finish.getY(hit(.01, -.412)!.face!.a) > 0, 'reserved crest');
      assert.ok(finish.getY(hit(.54, -.412)!.face!.a) < 0, 'dyed panel');
      assert.ok(hit(0, -.747) && !hit(.88, -.747), 'gathered corners');
      assert.ok(Math.abs(hit(.68, -.45)!.point.z - hit(.82, -.45)!.point.z) > .01);
    } else if (name === 'komodaru') {
      assert.ok(!hit(.04,.056) && hit(.213,.056) && hit(.04,.552));
    } else {
      assert.ok(hit(.03,.31) && hit(.215,.875) && !hit(.19,.41));
    }
  }
  assert.ok(triangles <= 3800);
});

for (const [track, region, innP, shopP] of [[2, 'nikko', 66.6, 142.8], [0, 'hakone', 89.4, 65.2]] as const) {
  test('rail and threshold clearances in ' + region, async t => {
    const saved = getPicture();
    t.after(() => setPicture(saved));
    setPicture('real');
    const layout = plan(track);
    function lotAt(p: number, typology: PeriodLot['typology']) {
      const lot = layout.lots.find(l => l.row === 1 && l.typology === typology && Math.abs(l.p - p) < .15);
      assert.ok(lot);
      return { ...lot, x: 0, z: 0, yaw: 0, base: 0, rise: 0 };
    }
    const inn = lotAt(innP, 'ryokan'), shop = lotAt(shopP, 'shophouse');
    const way = new Wayside({ ...layout, lots: [inn, shop], landmarks: [] }, region, { value: .5 },
      async name => isSuzukaze(name) ? part(name) : new THREE.BufferGeometry());
    t.after(() => way.dispose());
    await way.ready;
    function build(lot: PeriodLot) {
      const b = new CityMeshBuilder(0, 0), chunk = way.chunk(b)!, group = new THREE.Group();
      buildLot(b, lot, [], null, x => -.07 + x * .04);
      chunk.finish(group, 0, 80);
      for (const g of b.finish().values()) g.dispose();
      t.after(() => group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); }));
      return (name: SuzukazeFitting | 'hikido' | 'tsutsuji') => {
        const mesh = group.getObjectByName('Wayside / ' + name) as THREE.InstancedMesh;
        if (!mesh) return [];
        mesh.geometry.computeBoundingBox();
        if (isSuzukaze(name)) assert.ok(mesh.instanceColor && mesh.geometry.hasAttribute('joineryLight'));
        return Array.from({ length: mesh.count }, (_, i) => {
          const m = new THREE.Matrix4();
          mesh.getMatrixAt(i, m);
          return { box: mesh.geometry.boundingBox!.clone().applyMatrix4(m), at: new THREE.Vector3().setFromMatrixPosition(m) };
        });
      };
    }
    const enter = build(inn), door = enter('hikido')[0]!.at;
    const stand = enter('wagasa')[0]!.box;
    assert.ok(stand.min.x - door.x > .67 && stand.max.x - door.x < 1.47);
    assert.ok(Math.abs(stand.min.y - door.y - .119) < .002);
    const cloth = enter('umemaku');
    assert.ok(cloth.length && cloth.length <= 2);
    for (const { box, at } of cloth) {
      assert.ok(box.min.y > at.y - .86 && box.min.z > 1.1 - inn.clearance);
      for (const garden of enter('tsutsuji')) assert.ok(at.distanceTo(garden.at) > 1.88);
    }
    const cask = build(shop)('komodaru')[0]!;
    assert.ok(cask.box.min.z > 1.1 - shop.clearance);
    assert.ok(Math.abs(cask.box.min.y - (-.07 + (cask.at.x - .24) * .04 - .022)) < .002);
    const empty = new CityMeshBuilder(0,0);
    empty.joinery = name => {
      assert.ok(!isSuzukaze(name), 'no floating stand without the threshold');
      return false;
    };
    innThreshold(empty, inn, 0);
    setPicture('pixel');
    for (const lot of [inn, shop]) {
      const old = build(lot);
      for (const name of suzukazeFittings) assert.equal(old(name).length, 0);
    }
  });
}

test('the station inn reserves a clear path between the two displays', async t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  setPicture('real');
  const layout = plan(2), lot = layout.lots.find(stationInn)!;
  const way = new Wayside({ ...layout, lots: [lot], landmarks: [] }, 'nikko', { value: 1 },
    async name => isSuzukaze(name) ? part(name) : new THREE.BufferGeometry());
  t.after(() => way.dispose());
  await way.ready;
  const b = new CityMeshBuilder(lot.x, lot.z), chunk = way.chunk(b)!, group = new THREE.Group();
  assert.ok(chunk.front(lot, layout.course, []));
  chunk.finish(group, 0, layout.chunkLength);
  for (const g of b.finish().values()) g.dispose();
  t.after(() => group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); }));
  for (const name of suzukazeFittings) {
    const mesh = group.getObjectByName('Wayside / ' + name) as THREE.InstancedMesh;
    assert.equal(mesh.count, name === 'umemaku' ? 9 : 1);
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i++) {
      const m = new THREE.Matrix4();
      mesh.getMatrixAt(i, m);
      m.premultiply(new THREE.Matrix4().makeRotationY(-lot.yaw));
      const box = mesh.geometry.boundingBox!.clone().applyMatrix4(m);
      assert.ok(Math.max(-box.min.x, box.max.x) <= lot.width / 2);
      assert.ok(box.min.z > 0 && box.max.z < lot.depth);
      if (name !== 'umemaku') assert.ok(Math.abs(box.getCenter(new THREE.Vector3()).z - lot.depth / 2) > 1.2);
    }
  }
});
