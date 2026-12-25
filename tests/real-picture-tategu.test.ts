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
import { isTategu, tateguFittings, type TateguFitting } from '../src/game/three/period-city/tategu';
import { Wayside } from '../src/game/three/period-city/wayside';

async function part(name: TateguFitting) {
  const bytes = await readFile(new URL('../public/assets/models/tategu/' + name + '.glb', import.meta.url));
  assert.ok(bytes.length < 48000);
  return decodeModel(new Uint8Array(bytes).buffer);
}

test('Tategu leaves the middle of the sliding doors and the entrance open', async t => {
  const mat = new THREE.MeshBasicMaterial();
  t.after(() => mat.dispose());
  let triangles = 0;
  for (const name of tateguFittings) {
    const geo = await part(name), mesh = new THREE.Mesh(geo, mat);
    t.after(() => geo.dispose());
    const vertices = geo.getAttribute('position'), finish = geo.getAttribute('_finish');
    assert.equal(vertices.count, finish.count);
    triangles += geo.index!.count / 3;
    const tri = new THREE.Triangle();
    for (let i = 0; i < geo.index!.count; i += 3) {
      tri.a.fromBufferAttribute(vertices, geo.index!.getX(i));
      tri.b.fromBufferAttribute(vertices, geo.index!.getX(i + 1));
      tri.c.fromBufferAttribute(vertices, geo.index!.getX(i + 2));
      assert.ok(tri.getArea() > 0, name + ' face ' + i / 3);
    }
    const hit = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x, y, -2),
      new THREE.Vector3(0,0,1)).intersectObject(mesh)[0]?.point.z;
    const lit = (x: number, y: number) => {
      const point = new THREE.Raycaster(new THREE.Vector3(x, y, -2), new THREE.Vector3(0,0,1)).intersectObject(mesh)[0];
      assert.ok(point?.face && finish.getZ(point.face.a) > .7);
    };
    if (name === 'yukimi') {
      assert.equal(hit(.027, 1.48), undefined);
      assert.equal(hit(-.516, .715), undefined);
      lit(-.516, 1.301);
      assert.ok(hit(-.222,.815)! < -.094);
    } else if (name === 'genkan') {
      for (const x of [-.126, 0, .126]) for (const y of [.55, .92, 1.293]) assert.equal(hit(x,y), undefined);
      lit(-.418, .987);
      assert.ok(hit(.425, .512)! > .17);
      // Seen by the street camera, the rolled rim comes forward again
      // above the narrow neck. The glaze should turn across one facet
      // instead of reflecting a lamp at a single angle over the panel.
      assert.ok(hit(.425, .75)! + .008 < hit(.425, .70)!, 'flared lip of the vase');
      const glaze = (x: number) => new THREE.Raycaster(new THREE.Vector3(x, .5, -2),
        new THREE.Vector3(0, 0, 1)).intersectObject(mesh)[0]!.normal!.x;
      assert.ok(Math.abs(glaze(.425)) < .03 && glaze(.44) > .08 && glaze(.469) > .3,
        'the surface normal turns gradually away from the centre of the vessel');
    } else if (name === 'tsuridoro') {
      lit(.01, -.528);
      assert.ok(hit(.012,-.32)! < -.255);
      assert.equal(hit(.216, -.102), undefined);
    } else if (name === 'sodegaki') {
      assert.ok(hit(0, 1.803)! > -.228);
      assert.ok(hit(0, .785)! < -.94);
    } else {
      assert.ok(hit(0, -.081)! < -1.11);
      assert.ok(hit(.114, -.55)! > -.45);
    }
  }
  assert.ok(triangles <= 5400);
});

function plan(track: 0 | 2) {
  const d = localArcadeCourse(track);
  const options = illustratedApproach(arcadePeriodScenery(track, d.roadRevision, d.periodWidths), track);
  return createPeriodCityLayout({ length: d.finish, circuit: false, poses: courseDrawing(d) },
    { ...options, real: true, groundHeightAt: () => 0 });
}

for (const [track, region, innP, shopP] of [[2, 'nikko', 66.6, 88.1], [0, 'hakone', 89.4, 65.2]] as const) {
  test('lit rooms, cantilevers and gates use the original openings at ' + region, async t => {
    const saved = getPicture();
    t.after(() => setPicture(saved));
    setPicture('real');
    const layout = plan(track);
    const find = (type: PeriodLot['typology'], p: number) => {
      const lot = layout.lots.find(l => l.typology === type && l.row === 1 && Math.abs(l.p - p) < .2);
      assert.ok(lot);
      return { ...lot, x: 0, z: 0, yaw: 0, base: 0, rise: 0 };
    };
    const inn = find('ryokan', innP), shop = find('shophouse', shopP);
    const way = new Wayside({ ...layout, lots: [inn, shop], landmarks: [] }, region, { value: 1 },
      async name => isTategu(name) ? part(name) : new THREE.BufferGeometry());
    t.after(() => way.dispose());
    await way.ready;
    const build = (lot: PeriodLot) => {
      const b = new CityMeshBuilder(0, 0), chunk = way.chunk(b)!;
      buildLot(b, lot, []);
      const group = new THREE.Group();
      chunk.finish(group, 0, 80);
      for (const shape of b.finish().values()) shape.dispose();
      t.after(() => group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); }));
      return (name: TateguFitting) => {
        const mesh = group.getObjectByName('Wayside / ' + name) as THREE.InstancedMesh;
        if (!mesh) return [];
        assert.ok(mesh.userData.sharedGeometry && mesh.instanceColor && mesh.geometry.hasAttribute('joineryLight'));
        mesh.geometry.computeBoundingBox();
        return Array.from({ length: mesh.count }, (_, i) => {
          const m = new THREE.Matrix4();
          mesh.getMatrixAt(i, m);
          const box = mesh.geometry.boundingBox!.clone().applyMatrix4(m);
          assert.ok(box.min.z > 1.1 - lot.clearance);
          return box;
        });
      };
    };
    const entrance = build(inn), windows = build(shop);
    assert.equal(entrance('genkan').length, 1);
    const lobby = entrance('genkan')[0]!;
    assert.ok(lobby.min.z > .12 && lobby.max.z < .46);
    const wing = entrance('sodegaki')[0]!;
    assert.ok(wing.max.x < lobby.min.x - 1.4 || wing.min.x > lobby.max.x + 1.4);
    const lamps = entrance('tsuridoro');
    assert.ok(lamps.length > 0 && lamps.length <= 3);
    for (const light of lamps) {
      assert.ok(light.min.z > -1 && light.min.y > 4.2, 'clear of the outer gallery post');
      assert.ok(entrance('hijiki').some(brace => brace.intersectsBox(light)), 'lamp meets the bracket');
    }
    assert.ok(windows('yukimi').some(win => win.min.y > 3 && win.max.z < 0));
    const empty = new CityMeshBuilder(0, 0);
    empty.joinery = name => name !== 'hikido';
    innThreshold(empty, inn, 0);
    assert.equal(empty.finish().size, 0, 'no floating furniture without the doorway and the raised floor');
    setPicture('pixel');
    for (const lot of [inn, shop]) {
      const old = build(lot);
      for (const name of tateguFittings) assert.equal(old(name).length, 0);
    }
  });
}

test('the gallery light and fittings stay on the station inn parcel after the turn', async t => {
  const saved = getPicture();
  t.after(() => setPicture(saved));
  setPicture('real');
  const layout = plan(2), lot = layout.lots.find(stationInn)!;
  const way = new Wayside({ ...layout, lots: [lot], landmarks: [] }, 'nikko', { value: 1 },
    async name => isTategu(name) ? part(name) : new THREE.BufferGeometry());
  t.after(() => way.dispose());
  await way.ready;
  const b = new CityMeshBuilder(lot.x, lot.z), chunk = way.chunk(b)!;
  const group = new THREE.Group();
  assert.ok(chunk.front(lot, layout.course, []));
  chunk.finish(group, 0, layout.chunkLength);
  for (const shape of b.finish().values()) shape.dispose();
  t.after(() => group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); }));
  for (const name of ['yukimi', 'tsuridoro', 'sodegaki']) {
    const mesh = group.getObjectByName('Wayside / ' + name) as THREE.InstancedMesh;
    assert.ok(mesh.count > 1);
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i++) {
      const m = new THREE.Matrix4();
      mesh.getMatrixAt(i, m);
      m.premultiply(new THREE.Matrix4().makeRotationY(-lot.yaw));
      const box = mesh.geometry.boundingBox!.clone().applyMatrix4(m);
      assert.ok(Math.max(-box.min.x, box.max.x) <= lot.width / 2);
      assert.ok(box.min.z >= 0 && box.max.z < lot.depth);
    }
  }
});
