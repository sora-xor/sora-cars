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
import { isMukuri, mukuriFittings, type MukuriFitting } from '../src/game/three/period-city/mukuri';
import { Wayside } from '../src/game/three/period-city/wayside';

async function part(name: MukuriFitting) {
  const bytes = await readFile(new URL('../public/assets/models/mukuri/' + name + '.glb', import.meta.url));
  const limits = { mukuriyane: 232000, tatekoshi: 56000, udegi: 134000 };
  assert.ok(bytes.length < limits[name]);
  return decodeModel(new Uint8Array(bytes).buffer);
}

function plan(track: 0 | 2) {
  const d = localArcadeCourse(track);
  const options = illustratedApproach(arcadePeriodScenery(track, d.roadRevision, d.periodWidths), track);
  return createPeriodCityLayout({ length: d.finish, circuit: false, poses: courseDrawing(d) },
    { ...options, real: true, groundHeightAt: () => 0 });
}

test('curved copper crown, framed paper and two open cable runs', async t => {
  let triangles = 0;
  const mat = new THREE.MeshBasicMaterial();
  t.after(() => mat.dispose());
  for (const name of mukuriFittings) {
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

    if (name === 'mukuriyane') {
      const down = (x: number) => new THREE.Raycaster(new THREE.Vector3(x, 2, -.2),
        new THREE.Vector3(0, -1, 0)).intersectObject(mesh)[0]!;
      const centre = down(0), shoulder = down(1.01), corner = down(2.283);
      assert.ok(centre.point.y > 1.225);
      assert.ok(shoulder.point.y < 1 && shoulder.point.y > .748);
      assert.ok(corner.point.y < .394 && corner.point.y > .219);
      const paper = hit(.053, .29)!, timber = hit(0, .29)!;
      assert.ok(finish.getZ(paper.face!.a) > .71 && finish.getZ(timber.face!.a) < .14);
      assert.ok(paper.point.z > timber.point.z + .08);
      // The relief has three distinct depths in front of the backlit
      // paper. The old central batten stops at the open part of the sky.
      const pine = hit(-.287, .486)!, ridge = hit(.187, .486)!;
      const sun = hit(.392, .465)!, sky = hit(0, .465)!;
      assert.ok(sky.point.z > sun.point.z + .03 && finish.getZ(sky.face!.a) > .7);
      assert.ok(sun.point.z > ridge.point.z + .03 && ridge.point.z > pine.point.z + .06);
      assert.ok(hit(0, .935)!.point.z < -.53 && hit(0, .72)!.point.z < -.47);
    } else if (name === 'tatekoshi') {
      const paper = hit(.031, 1.3)!, oak = hit(0, 1.3)!;
      assert.ok(finish.getZ(paper.face!.a) > .59);
      assert.ok(finish.getZ(oak.face!.a) < .14);
      assert.ok(paper.point.z > oak.point.z + .092);
      assert.equal(hit(.234, 1.3), undefined);
      assert.ok(hit(0, .434)!.point.z < -.125);
      assert.ok(hit(.226, .215)!.point.z < -.072);
      assert.ok(hit(.056, 1.7)!.point.z < -.1);
    } else {
      // A rolled tile lip arches above the trough. The brace sweeps
      // back to the wall, leaving the lower cable run unobstructed.
      assert.ok(hit(0, .097)!.point.z < -.19 && !hit(.151, .097));
      assert.ok(hit(1.725, -.354)!.point.z < .1 && hit(1.725, -.453)!.point.z > .5);
      assert.ok(hit(0, -.314)!.point.z < -.28);
      assert.ok(hit(0, -.521)!.point.z < -.299);
      assert.equal(hit(0, -.41), undefined);
      assert.ok(hit(1.725, -.19)!.point.z < -.243);
      assert.ok(hit(2.083, -.114)!.point.z < -.311);
    }
  }
  // Three instanced meshes include the carved transom, hanging board,
  // chamfered shutter and fourteen rolled tiles across the copper tray.
  assert.ok(triangles < 14200);
});

for (const [track, region, p, roofs, screens, wires] of [
  [2, 'nikko', 85.4, 1, 3, 0], [2, 'nikko', 66.6, 1, 4, 0], [2, 'nikko', 88.1, 0, 1, 1],
  [0, 'hakone', 72, 0, 2, 1], [0, 'hakone', 51.9, 1, 2, 0], [0, 'hakone', 82, 1, 0, 0],
] as const) {
  test(region + ' ' + p + ' m upper storey clears the kerb and leaves the centre room open', async t => {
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
      async name => isMukuri(name) ? part(name) : new THREE.BufferGeometry());
    t.after(() => { shops.dispose(); way.dispose(); });
    await Promise.all([shops.ready, way.ready]);
    function build() {
      const b = new CityMeshBuilder(0, 0), chunk = way.chunk(b)!, group = new THREE.Group();
      shops.chunk(b);
      buildLot(b, lot, []);
      chunk.finish(group, 0, 80);
      for (const g of b.finish().values()) g.dispose();
      t.after(() => group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); }));
      return (name: MukuriFitting) => {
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

    const parts = build(), gables = parts('mukuriyane'), battens = parts('tatekoshi'), beams = parts('udegi');
    assert.deepEqual([gables.length, battens.length, beams.length], [roofs, screens, wires]);
    for (const box of [...gables, ...battens, ...beams]) {
      assert.ok(box.min.z > 1.12 - lot.clearance);
      assert.ok(box.min.y > 3.04);
    }
    for (const box of gables) {
      assert.ok(box.max.y > 6.5);
      assert.ok(box.min.z < -1.55 && box.max.z > -.3);
      assert.ok(Math.max(-box.min.x, box.max.x) < lot.width * .5);
    }
    for (const box of battens) {
      if (box.min.z < 0) {
        assert.ok(box.min.z < -1.27 && box.max.z > -1.1);
      } else {
        // Brackets reach the face of the rail but the screen stays in
        // the free alley. The cloth over the middle room hangs clear.
        const end = Math.min(lot.depth - .36, 8.2);
        assert.ok(box.max.z < end / 3 || box.min.z > 2 * end / 3);
        const outside = Math.max(-box.min.x, box.max.x) - lot.width / 2;
        assert.ok(outside > .78 && outside < .94);
        assert.ok(Math.min(Math.abs(box.min.x), Math.abs(box.max.x)) < lot.width / 2 + .59);
      }
    }
    for (const box of beams) {
      assert.ok(box.min.y > 5.21 && box.max.y < 6.09);
      assert.ok(box.min.z < -1.49 && box.max.z > 0);
      assert.ok(Math.max(-box.min.x, box.max.x) < lot.width * .5);
    }
    setPicture('pixel');
    const pixel = build();
    for (const name of mukuriFittings) assert.equal(pixel(name).length, 0);
  });
}
