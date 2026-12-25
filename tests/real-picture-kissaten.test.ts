import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import type { CityFixture } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, WALL_LAMP_STRIDE } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { assignFronts } from '../src/game/three/period-city/roads-plan';
import { tradeHue } from '../src/game/three/period-city/shop-light';
import { Wayside } from '../src/game/three/period-city/wayside';

function town(style: 0 | 2, real = true) {
  const road = localArcadeCourse(style);
  const plan = arcadePeriodScenery(style, road.roadRevision, road.periodWidths);
  return createPeriodCityLayout({ length: road.finish, circuit: false, poses: courseDrawing(road) },
    { ...(real ? illustratedApproach(plan, style) : plan), real, groundHeightAt: () => 0 });
}

test('the coffee houses fit the actual early and far shopfronts without replacing special sites', () => {
  for (const style of [0, 2] as const) {
    const shops = town(style).lots.filter(l => l.roadFront === 'shop');
    assert.ok(shops.some(l => l.p >= 0 && l.p <= (style ? 32 : 165)));
    assert.ok(shops.some(l => l.p >= 2400));
    assert.ok(shops.every(l => !l.realSign && !l.style && !l.blockedForecourt && l.row === 1
      && l.clearance >= 2.8 && (l.typology === 'shophouse' || l.typology === 'machiya')));
    assert.ok(!town(style, false).lots.some(l => l.roadFront === 'shop'));
  }
});

test('a steep hillside frontage needs extra pavement for its fifth step', () => {
  const site = town(0).lots.find(l => l.roadFront === 'shop' && l.p > 4000)!;
  for (const clearance of [3.04, 3.44]) {
    const lots = [{ ...site, roadFront: undefined, rise: .65, clearance }];
    assignFronts(lots, 'hakone');
    assert.equal(lots[0].roadFront, clearance > 3.2 ? 'shop' : undefined);
  }
});

test('Akane loads once, keeps a clear path beneath the blade sign, and casts warm pools onto the street', async () => {
  const { course, ...layout } = town(0);
  const lots = layout.lots.filter(l => l.roadFront === 'shop');
  const file = await readFile(new URL('../public/assets/models/showa/shop.glb', import.meta.url));
  const shop = await decodeModel(new Uint8Array(file).buffer);
  assert.ok(shop.index && shop.index.count < 81000);
  const finish = shop.getAttribute('_finish');
  assert.ok(Array.from({ length: finish.count }, (_, i) => finish.getY(i)).some(y => y < 0), 'dyeable awning');
  assert.ok(Array.from({ length: finish.count }, (_, i) => finish.getZ(i)).some(z => z > 3), 'porch lamps');

  let count = 0;
  const assets = new Wayside({ ...layout, lots, course }, 'hakone', { value: 1 }, async name => {
    if (name !== 'shop') return new THREE.BufferGeometry();
    ++count;
    return shop;
  });
  await assets.ready;
  assert.equal(count, 1);
  const b = new CityMeshBuilder(0, 0);
  const fixtures: CityFixture[] = [];
  const batch = assets.chunk(b)!;
  for (const l of lots) assert.ok(batch.front({ ...l, x: 0, z: 0, yaw: 0, base: 0 }, course, fixtures));
  assert.equal(b.wallLamps.length, lots.length * 3 * WALL_LAMP_STRIDE);
  assert.equal(fixtures.length, lots.length);
  assert.ok(fixtures.every(f => f.hue === tradeHue('kissaten') && f.target.z < f.position.z));
  const group = new THREE.Group();
  batch.finish(group, 0, 100);
  const mesh = group.getObjectByName('Wayside / shop') as THREE.InstancedMesh;
  assert.equal(mesh.count, lots.length);
  assert.equal(mesh.geometry, shop);
  const point = new THREE.Vector3(), matrix = new THREE.Matrix4();
  lots.forEach((l, i) => {
    mesh.getMatrixAt(i, matrix);
    const vertices = shop.getAttribute('position');
    for (let k = 0; k < vertices.count; k++) {
      point.fromBufferAttribute(vertices, k).applyMatrix4(matrix);
      assert.ok(Math.abs(point.x) < l.width / 2 && point.z <= l.depth);
      assert.ok(l.clearance + point.z >= 1.49);
      if (point.y < 2.1) assert.ok(point.z > -.64, 'keep the step clear');
    }
  });
  mesh.dispose();
  assets.dispose();
});
