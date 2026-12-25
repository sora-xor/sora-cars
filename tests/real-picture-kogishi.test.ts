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
import { isKogishi, kogishiFittings, type KogishiFitting } from '../src/game/three/period-city/kogishi';
import { Wayside } from '../src/game/three/period-city/wayside';

async function part(name: KogishiFitting) {
  const bytes = await readFile(new URL('../public/assets/models/kogishi/' + name + '.glb', import.meta.url));
  assert.ok(bytes.length < (name === 'momijibachi' ? 160000 : 61000));
  return decodeModel(new Uint8Array(bytes).buffer);
}

function plan(track: 0 | 2) {
  const d = localArcadeCourse(track);
  const options = illustratedApproach(arcadePeriodScenery(track, d.roadRevision, d.periodWidths), track);
  return createPeriodCityLayout({ length: d.finish, circuit: false, poses: courseDrawing(d) },
    { ...options, real: true, groundHeightAt: () => 0 });
}

test('gallery lamp and raised maple clear the deck, rail and eaves', async t => {
  let triangles = 0;
  const mat = new THREE.MeshBasicMaterial();
  t.after(() => mat.dispose());
  for (const name of kogishiFittings) {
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

    geo.computeBoundingBox();
    const bounds = geo.boundingBox!;
    assert.ok(bounds.min.y >= -.002 && bounds.min.y < .002);
    assert.ok(bounds.max.y > 1.69 && bounds.max.y < 1.89);
    assert.ok(bounds.min.z > -.36 && bounds.max.z < .36);
    if (name === 'bonbori') {
      const paper = hit(.026, 1.376)!, post = hit(0, .77)!;
      assert.ok(finish.getZ(paper.face!.a) > 1 && finish.getZ(post.face!.a) < .14);
      assert.ok(paper.point.z < -.251 && post.point.z > -.042);
      assert.equal(hit(.17, .64), undefined);
    } else {
      const pot = hit(0, .913)!;
      assert.ok(pot.point.z < -.14 && finish.getY(pot.face!.a) < .28);
      assert.equal(hit(0, .41), undefined);
    }
  }
  // Keep the complete pair under 9.4k triangles, including 144 leaf
  // blades, tapered shoots and roots visible from either side.
  assert.ok(triangles < 9400);
});

for (const [track, region, p, lamps, trees, level] of [
  [2, 'nikko', 85.4, 0, 1, 2.99], [2, 'nikko', 35.1, 1, 1, 3.2],
  [0, 'hakone', 51.9, 0, 0, 3.2], [0, 'hakone', 89.4, 0, 0, 3.2],
  [0, 'hakone', 65.2, 1, 0, 3.66], [0, 'hakone', 82, 1, 1, 3.66],
] as const) {
  const check = lamps || trees ? 'movable furnishings sit inside the balcony' : 'the end table stays clear for diners';
  test(region + ' ' + p + ' m ' + check, async t => {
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
      async name => isKogishi(name) ? part(name) : new THREE.BufferGeometry());
    t.after(() => { shops.dispose(); way.dispose(); });
    await Promise.all([shops.ready, way.ready]);
    function build() {
      const b = new CityMeshBuilder(0, 0), chunk = way.chunk(b)!, group = new THREE.Group();
      shops.chunk(b);
      buildLot(b, lot, []);
      chunk.finish(group, 0, 80);
      for (const g of b.finish().values()) g.dispose();
      t.after(() => group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); }));
      return (name: KogishiFitting) => {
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

    const deck = lot.base + lot.rise + .1 + level;
    const parts = build(), lamp = parts('bonbori'), tree = parts('momijibachi');
    assert.deepEqual([lamp.length, tree.length], [lamps, trees]);
    for (const box of [...lamp, ...tree]) {
      assert.ok(Math.abs(box.min.y - deck) < .002);
      assert.ok(box.max.y < deck + 1.89);
      assert.ok(box.min.z > -1.02 && box.max.z < -.24);
      assert.ok(Math.max(Math.abs(box.min.x), Math.abs(box.max.x)) < lot.width * .5);
    }
    if (lamp.length && tree.length) assert.ok(!lamp[0]!.intersectsBox(tree[0]!));
    setPicture('pixel');
    const pixel = build();
    for (const name of kogishiFittings) assert.equal(pixel(name).length, 0);
  });
}
