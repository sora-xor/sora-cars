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
import { sobaCorner, teaWindows } from '../src/game/three/period-city/hotaru';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { Wayside } from '../src/game/three/period-city/wayside';

function square() {
  const d = localArcadeCourse(0);
  const course = { length: d.finish, circuit: false, poses: courseDrawing(d) };
  const plan = illustratedApproach(arcadePeriodScenery(0, d.roadRevision, d.periodWidths), 0);
  return createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: () => 0 });
}

test('the counter fits under the projecting sill, with warm spill and dark occluded recesses', async t => {
  const bytes = await readFile(new URL('../public/assets/models/hotaru/hotaru.glb', import.meta.url));
  const geo = await decodeModel(Uint8Array.from(bytes).buffer);
  t.after(() => geo.dispose());
  assert.ok(geo.index && geo.index.count / 3 < 12500 && bytes.length < 530000);
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox!;
  assert.ok(min.x > -2.63 && max.x < 2.63 && max.x - min.x > 5.1);
  assert.ok(min.y >= -.001 && max.y < 3.17 && max.y > 3);
  assert.ok(min.z > -1.416 && max.z <= .001);
  const light = geo.getAttribute('_surface'), finish = geo.getAttribute('_finish');
  assert.equal(light.count, geo.attributes.position!.count);
  let warm = 0, dark = 0, lamp = 0;
  for (let i = 0; i < light.count; i++) {
    const r = light.getX(i), g = light.getY(i), b = light.getZ(i);
    assert.ok(Number.isFinite(r + g + b) && r >= g && g >= b && b >= 0);
    if (finish.getZ(i) >= .8) {
      assert.equal(r, 0, 'self-lit paper receives no second lamp bake');
      lamp++;
    } else if (r > .35) warm++;
    else if (r < .02) dark++;
  }
  assert.ok(warm > 100 && dark > 100 && lamp > 100);
});

test('the soba shop faces the station forecourt once, clear of the race and adjacent lots', async t => {
  const prev = getPicture();
  t.after(() => setPicture(prev));
  setPicture('real');
  const layout = square(), sites = layout.lots.filter(sobaCorner);
  assert.equal(sites.length, 1);
  const corner = sites[0]!;
  assert.equal(sobaCorner({ ...corner, realFlankGap: [1.45, .5] }), false);
  assert.equal(sobaCorner({ ...corner, depth: 5 }), false);
  assert.equal(sobaCorner({ ...corner, roadFront: 'machiya' }), false);
  let loads = 0;
  const way = new Wayside({ ...layout, lots: sites, landmarks: [] }, 'hakone', { value: 1 }, async name => {
    if (name === 'hotaru') loads++;
    return new THREE.BoxGeometry();
  });
  t.after(() => way.dispose());
  await way.ready;
  const b = new CityMeshBuilder(corner.x, corner.z), group = new THREE.Group();
  const chunk = way.chunk(b)!;
  b.mute = true;
  b.sobaCounter!(corner);
  b.mute = false;
  buildLot(b, corner, []);
  chunk.finish(group, 0, 80);
  const shop = group.getObjectByName('Wayside / hotaru') as THREE.InstancedMesh;
  assert.equal(loads, 1);
  assert.ok(shop?.isInstancedMesh && shop.count === 1);
  group.traverse(o => { if (o instanceof THREE.InstancedMesh) t.after(() => o.dispose()); });
  assert.ok(!Array.isArray(shop.material) && shop.material.name === 'Yumoto / Hotaru');
  const m = new THREE.Matrix4();
  shop.getMatrixAt(0, m);
  m.premultiply(new THREE.Matrix4().makeRotationY(-corner.yaw));
  const origin = new THREE.Vector3().setFromMatrixPosition(m);
  assert.ok(Math.abs(origin.x - corner.width/2 - .023) < .001 && Math.abs(origin.z - 2.679) < .001);
  assert.ok(new THREE.Vector3(0,0,-1).transformDirection(m).x > .999);
  assert.ok(Math.abs(m.determinant()-1) < .001);
});

test('the projecting tea room sits on the exposed side and reverts to painted bays if unavailable', () => {
  const site = square().lots.find(l => l.roadFront === 'machiya')!;
  for (const side of [-1,1] as const) {
    const b = new CityMeshBuilder(0, 0), print = b.print;
    let attempts = 0;
    b.windowSeat = (_room, x, _sill, _z, width, facing) => {
      assert.ok(x*side > 3 && width > 1.98 && width < 2.45);
      assert.equal(facing,side);
      attempts++;
      return false;
    };
    teaWindows(b, { ...site, side, realFlankGap: [.5,.5] }, .93, 1);
    assert.equal(b.triangles,0);
    teaWindows(b, { ...site, side, realFlankGap: [1.45,1.45] }, .93, 1);
    assert.equal(attempts,1);
    assert.deepEqual(b.print,print);
    const parts=b.finish();
    assert.ok(parts.get('painted')!.attributes.position!.count >= 24);
    for (const part of parts.values()) part.dispose();
  }
});
