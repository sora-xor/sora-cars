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
import { isYoimachi, yoimachiFittings, type YoimachiFitting } from '../src/game/three/period-city/yoimachi';
import { Wayside } from '../src/game/three/period-city/wayside';

async function part(name: YoimachiFitting) {
  const bytes = await readFile(new URL('../public/assets/models/yoimachi/' + name + '.glb', import.meta.url));
  assert.ok(bytes.length < 100000);
  return decodeModel(new Uint8Array(bytes).buffer);
}

function plan(track: 0 | 2) {
  const d = localArcadeCourse(track);
  const options = illustratedApproach(arcadePeriodScenery(track, d.roadRevision, d.periodWidths), track);
  return createPeriodCityLayout({ length: d.finish, circuit: false, poses: courseDrawing(d) },
    { ...options, real: true, groundHeightAt: () => 0 });
}

test('paper lamp bodies, pleated cotton and raised lettering on both opal faces', async t => {
  let triangles = 0;
  const mat = new THREE.MeshBasicMaterial();
  t.after(() => mat.dispose());
  for (const name of yoimachiFittings) {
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

    if (name === 'yumakado') {
      for (const x of [-.79, 0, .79]) {
        const paper = hit(x, -.548)!;
        assert.ok(paper.point.z < -.22);
        assert.ok(finish.getZ(paper.face!.a) > 1);
        assert.ok(hit(x, -.449)!.point.z < -.227);
      }
      assert.equal(hit(.46, -.449), undefined);
    } else if (name === 'aonami') {
      assert.ok(hit(0, -.735));
      for (const x of [-.794, .794]) {
        assert.equal(hit(x, -.735), undefined);
        assert.ok(hit(x, -.63));
      }
      const fold = Array.from({ length: 27 }, (_, i) => hit((i - 13) * .027, -.18)!.point.z);
      assert.ok(Math.max(...fold) - Math.min(...fold) > .033);
    } else {
      for (const side of [-1, 1]) {
        const at = (x: number, y: number) => new THREE.Raycaster(
          new THREE.Vector3(x, y, side), new THREE.Vector3(0, 0, -side)).intersectObject(mesh)[0]!;
        const diffuser = at(.25, .623);
        assert.ok(finish.getZ(diffuser.face!.a) > .8);
        let letters = 0;
        for (let i = 0; i < 90; i++)
          if (at(.018 * side, .143 + i * .01).distance < diffuser.distance - .015) letters++;
        assert.ok(letters >= 10 && letters < 80, name + ' raised lettering on ' + side);
      }
    }
  }
  assert.ok(triangles < 11000);
});

for (const [track, region, p, name] of [
  [2,'nikko',85.4,'aonami'], [0,'hakone',72,'aonami'],
  [2,'nikko',66.6,'yumakado'], [0,'hakone',51.9,'yumakado'], [0,'hakone',89.4,'yumakado'],
  [2,'nikko',88.1,'sushikan'], [0,'hakone',72,'sushikan'], [0,'hakone',82,'sushikan'], [0,'hakone',118.2,'yukanban'],
] as const) {
  test(region + ' ' + p + ' m ' + name + ' is mounted clear of the road', async t => {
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
      async name => isYoimachi(name) ? part(name) : new THREE.BufferGeometry());
    t.after(() => { shops.dispose(); way.dispose(); });
    await Promise.all([shops.ready, way.ready]);
    function build() {
      const b = new CityMeshBuilder(0, 0), chunk = way.chunk(b)!, group = new THREE.Group();
      shops.chunk(b);
      buildLot(b, lot, []);
      chunk.finish(group, 0, 80);
      for (const g of b.finish().values()) g.dispose();
      t.after(() => group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); }));
      return (name: YoimachiFitting) => {
        const mesh = group.getObjectByName('Wayside / ' + name) as THREE.InstancedMesh | undefined;
        if (!mesh) return [];
        assert.ok(mesh.instanceColor && mesh.geometry.hasAttribute('joineryLight'));
        mesh.geometry.computeBoundingBox();
        return Array.from({ length: mesh.count }, (_, i) => {
          const m = new THREE.Matrix4();
          mesh.getMatrixAt(i, m);
          return mesh.geometry.boundingBox!.clone().applyMatrix4(m);
        });
      };
    }

    const boxes = build()(name);
    assert.equal(boxes.length, name === 'yumakado' ? 2 : 1);
    if (boxes.length === 2) assert.ok(!boxes[0]!.intersectsBox(boxes[1]!));
    for (const box of boxes) {
      assert.ok(box.min.z > 1.12 - lot.clearance);
      if (name === 'yumakado') {
        assert.ok(box.min.y > 2.31 && box.max.y < 3.18);
        assert.ok(box.min.z < -2.05 && box.max.z > -1.36);
        assert.ok(Math.max(-box.min.x, box.max.x) < lot.width / 2);
      } else if (name === 'aonami') {
        assert.ok(box.min.y > 3.24 && box.max.y < 4.82);
        if (track === 0) assert.ok(box.max.z < -1.08 && box.min.z > -1.5);
        else assert.ok(box.min.z > .2 && box.max.z < lot.depth - .2 && box.max.x < -lot.width * .5);
      } else {
        // The back plate bites into the wall on either side of the road.
        // Allow 35 cm for the pier in front of the wall, clear of the case.
        assert.ok(box.max.z > 0 && box.max.z < .03 && box.min.z > -1.055);
        const wallToCase = -box.min.z - (.401 + .363) * .84;
        assert.ok(wallToCase > .35, 'the pier must leave both inscriptions visible');
        assert.ok(box.min.y > 2.05 && box.max.y < 3.5);
        assert.ok(Math.abs(box.getCenter(new THREE.Vector3()).x - lot.side * (lot.width / 2 - .1)) < .01);
      }
    }
    setPicture('pixel');
    const pixel = build();
    for (const name of yoimachiFittings) assert.equal(pixel(name).length, 0);
  });
}
