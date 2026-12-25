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
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { isAsahi, asahiFittings, type AsahiFitting } from '../src/game/three/period-city/asahi';
import { Wayside } from '../src/game/three/period-city/wayside';

async function part(name: AsahiFitting) {
  const bytes = await readFile(new URL('../public/assets/models/asahi/' + name + '.glb', import.meta.url));
  assert.ok(bytes.length < 66000);
  return decodeModel(new Uint8Array(bytes).buffer);
}

function plan(track: 0 | 2) {
  const d = localArcadeCourse(track);
  const options = illustratedApproach(arcadePeriodScenery(track, d.roadRevision, d.periodWidths), track);
  return createPeriodCityLayout({ length: d.finish, circuit: false, poses: courseDrawing(d) },
    { ...options, real: true, groundHeightAt: () => 0 });
}

test('the bay looks past the lamp and pottery into the room, and the lanterns hang separately', async t => {
  let triangles = 0;
  const mat = new THREE.MeshBasicMaterial();
  t.after(() => mat.dispose());
  for (const name of asahiFittings) {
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
    if (name === 'demado') {
      assert.equal(hit(.015,.525), undefined);
      assert.equal(hit(-.32,1.05), undefined);
      assert.ok(finish.getZ(hit(-.39,.49)!.face!.a) > 1.5);
      assert.ok(hit(.41,.19)!.point.z > -.31);
      assert.ok(hit(.41,.054)!.point.z < -.42);
    } else {
      for (const x of [-.6,0,.6]) assert.ok(finish.getZ(hit(x,-.39)!.face!.a) > 1);
      for (const x of [-.3,.3]) assert.equal(hit(x,-.39), undefined);
    }
  }
  assert.ok(triangles <= 3300);
});

for (const [track, region, p] of [[2,'nikko',66.6],[0,'hakone',51.9]] as const) {
  test('the first ' + region + ' gallery keeps lights behind the kerb and bays inside the rail', async t => {
    const saved = getPicture();
    t.after(() => setPicture(saved));
    setPicture('real');
    const layout = plan(track);
    const site = layout.lots.find(l => l.row === 1 && l.typology === 'ryokan' && Math.abs(l.p - p) < .15);
    assert.ok(site);
    const lot = { ...site, x: 0, z: 0, yaw: 0, base: 0, rise: 0 };
    const way = new Wayside({ ...layout, lots: [lot], landmarks: [] }, region, { value: .76 },
      async name => isAsahi(name) ? part(name) : new THREE.BufferGeometry());
    t.after(() => way.dispose());
    await way.ready;
    function build() {
      const b = new CityMeshBuilder(0, 0), chunk = way.chunk(b)!, group = new THREE.Group();
      buildLot(b, lot, []);
      chunk.finish(group, 0, 80);
      for (const g of b.finish().values()) g.dispose();
      t.after(() => group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); }));
      return (name: AsahiFitting) => group.getObjectByName('Wayside / ' + name) as THREE.InstancedMesh;
    }
    const placed = build();
    for (const name of asahiFittings) {
      const mesh = placed(name);
      assert.ok(mesh?.count && mesh.instanceColor && mesh.geometry.hasAttribute('joineryLight'), name);
      mesh.geometry.computeBoundingBox();
      for (let i = 0; i < mesh.count; i++) {
        const m = new THREE.Matrix4();
        mesh.getMatrixAt(i, m);
        const box = mesh.geometry.boundingBox!.clone().applyMatrix4(m);
        assert.ok(Math.max(-box.min.x, box.max.x) < lot.width / 2);
        assert.ok(box.min.z > 1.1 - lot.clearance);
        if (name === 'tsuribi') assert.ok(box.max.z < -1.15 && box.min.y > 4.4);
        else assert.ok(box.min.z > -.73 && box.min.y > 3.15);
      }
    }
    setPicture('pixel');
    const pixel = build();
    for (const name of asahiFittings) assert.equal(pixel(name), undefined);
  });
}

test('the smoked tile rolls have smooth rims and recessed faces below the crest', async t => {
  for (const [asset, y, depth, radius] of [
    ['kumiko/yakuimon', 2.517, .454, .099],
    ['kairo/nokigawara', .064, .101, .089],
    ['hashira/hisashi', .076, .778, .106],
  ] as const) {
    const bytes = await readFile(new URL('../public/assets/models/' + asset + '.glb', import.meta.url));
    const geo = await decodeModel(new Uint8Array(bytes).buffer);
    t.after(() => geo.dispose());
    const p = geo.getAttribute('position'), n = geo.getAttribute('normal');
    const angles = new Set<number>();
    let crest = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), h = p.getY(i) - y, z = -p.getZ(i) - depth;
      const r = Math.hypot(x,h);
      if (r < .71 * radius && z > .003) crest++;
      if (Math.abs(r - radius) > .001 || Math.abs(z + .133 * radius) > .001) continue;
      if (Math.abs(n.getZ(i)) > .05) continue;
      assert.ok((x * n.getX(i) + h * n.getY(i)) / r > .997, asset + ' radial normals');
      angles.add(Math.round(Math.atan2(h,x) * 100));
    }
    assert.ok(angles.size >= 13 && crest >= 21, asset + ' rolled lip and three raised whorls');
  }
});
