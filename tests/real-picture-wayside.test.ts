import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { arcadeCourse, localArcadeCourse } from '../src/game/drive/setup';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, type PeriodLot } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { banks } from '../src/game/three/period-city/roads-banks';
import { roadRegion, type Front, type RoadModel } from '../src/game/three/period-city/roads-plan';
import { stationBus } from '../src/game/three/period-city/station-bus';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { Wayside } from '../src/game/three/period-city/wayside';

function town(style: 0 | 1 | 2, real = true, local = true) {
  const d = local ? localArcadeCourse(style) : arcadeCourse(style);
  return createPeriodCityLayout({ length: d.finish, circuit: false, poses: courseDrawing(d) },
    { ...arcadePeriodScenery(style, d.roadRevision, d.periodWidths), real, groundHeightAt: () => 0 });
}

test('custom frontages belong to Real on the seven surveyed alignments', () => {
  for (const [track, region] of [
    ['tokyo', 'tokyo'], ['kyoto', 'kyoto'], ['nara', 'nara'], ['aizu-wakamatsu', 'aizu'], ['irohazaka', 'iroha'],
  ]) {
    const scene = streetScene(track + '-1986')!;
    assert.equal(roadRegion({ street: scene.street!, landmarks: scene.landmarks ?? [] }), region);
  }
  for (const style of [0, 2] as const) {
    const layout = town(style), original = town(style, false), network = town(style, true, false);
    assert.equal(roadRegion(layout), style ? 'nikko' : 'hakone');
    assert.ok(layout.lots.some(l => l.roadFront));
    assert.ok(layout.lots.filter(l => l.roadFront).every(l => l.row === 1 && !l.blockedForecourt && !l.realSign && l.clearance >= 2.8));
    assert.ok(!original.lots.some(l => l.roadFront));
    assert.ok(!network.lots.some(l => l.roadFront));
  }
  assert.equal(roadRegion(town(1)), undefined);
});

function forest() {
  // A steep return leg 18 m east of the first. No bank can straddle it.
  const poses = Array.from({ length: 240 }, (_, i) => ({
    p: i * 10, width: 4, heading: i < 120 ? 0 : Math.PI, y: 0,
    x: i < 120 ? 0 : 18, z: i < 120 ? i * 10 : (239 - i) * 10,
  }));
  return createPeriodCityLayout({ length: 2390, circuit: false, poses },
    { districtAt: () => 'forest', groundHeightAt: () => 0, real: true });
}

test('a mountain bank clears the return leg, avoids drops and follows the ground', () => {
  const layout = forest(), sites = banks(layout, 'iroha');
  assert.ok(sites.some(l => l.model === 'jizo') && sites.some(l => l.model === 'outcrop'));
  assert.deepEqual(sites, banks(layout, 'iroha'));
  for (const site of sites) {
    assert.ok(roadPlantingClear(layout.course, site.x, site.z, site.model === 'jizo' ? 1.6 : 2.4));
    assert.ok(Math.abs(site.y) < .2);
  }
  assert.equal(banks({ ...layout, vegetationGroundHeightAt: () => -12 }, 'iroha').length, 0);
});

const fronts: Front[] = ['machiya', 'kura', 'yatai', 'news', 'sound', 'recess', 'coach', 'shelter', 'belfry', 'chozuya'];

test('the Nikkō yuba shop faces the opening straight and leaves the spectator walk clear', async () => {
  const layout = town(2);
  const sites = layout.lots.filter(l => l.roadFront === 'yuba');
  assert.equal(sites.length, 1);
  const [lot] = sites;
  assert.ok(lot.side === 1 && Math.abs(lot.p - 101) < 1);
  assert.ok(!lot.realSign && !lot.blockedForecourt && lot.typology === 'machiya');
  assert.ok(!town(0).lots.some(l => l.roadFront === 'yuba'));
  const bytes = await readFile(new URL('../public/assets/models/roads/yuba.glb', import.meta.url));
  const shape = await decodeModel(new Uint8Array(bytes).buffer);
  assert.ok(shape.index && shape.index.count < 81000);
  const vertices = shape.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    assert.ok(Math.abs(x) <= 4 && z <= 9.1 && y >= -.001);
    // Only the upper eaves and hanging sign can project beyond the lit entrance.
    assert.ok(lot.clearance + z >= (y < 2.5 ? 2.8 : 2));
  }
  const assets = new Wayside({ ...layout, lots: sites }, 'nikko', { value: 1 },
    async name => name === 'yuba' ? shape : new THREE.BufferGeometry());
  await assets.ready;
  const b = new CityMeshBuilder(lot.x, lot.z);
  const batch = assets.chunk(b)!;
  const print = b.print;
  assert.ok(batch.front(lot, layout.course, []));
  assert.equal(b.print, print);
  const geometry = b.finish();
  assert.equal(geometry.get('shop')!.getAttribute('position').count, 8);
  for (const g of geometry.values()) g.dispose();
  assets.dispose();
});

test('each baked mesh loads once, instances share geometry and maintain their local frame', async () => {
  const layout = forest(), base = town(0).lots.find(l => l.roadFront)!;
  const lots: PeriodLot[] = fronts.map((roadFront, i) => ({
    ...base, roadFront, x: 5, z: 12 + 24 * i, yaw: Math.PI / 2, base: 2, rise: .2, width: 12, depth: 11,
  }));
  const loaded = new Map<RoadModel, THREE.BufferGeometry>(), disposed: string[] = [];
  const assets = new Wayside({ ...layout, lots }, 'iroha', { value: 0 }, async name => {
    const bytes = await readFile(new URL('../public/assets/models/roads/' + name + '.glb', import.meta.url));
    const g = await decodeModel(new Uint8Array(bytes).buffer);
    assert.ok(!loaded.has(name));
    loaded.set(name, g);
    g.addEventListener('dispose', () => disposed.push(name));
    return g;
  });
  const b = new CityMeshBuilder(5, 12);
  assert.equal(assets.chunk(b), undefined);
  await assets.ready;
  assert.equal(loaded.size, 12);
  for (const [name, g] of loaded) {
    const count = g.getAttribute('position').count;
    assert.ok(count > 0 && g.index && g.index.count < 81000, name);
    for (const attr of ['position', 'normal', 'color', '_finish']) {
      const v = g.getAttribute(attr);
      assert.equal(v.count, count);
      assert.ok(v.array.every(Number.isFinite));
    }
    if (['machiya', 'kura', 'yatai'].includes(name)) {
      const v = g.getAttribute('_finish');
      assert.ok(Array.from({ length: count }, (_, i) => v.getY(i)).some(x => x < 0), name);
    }
  }
  const batch = assets.chunk(b)!;
  for (const lot of lots) assert.ok(batch.front(lot, layout.course, []));
  b.frame(20, 3, 7, Math.PI / 2);
  stationBus(b, 4, 2, 'kyoto');
  const group = new THREE.Group();
  batch.finish(group, 0, layout.course.length);
  assert.equal(group.children.length, 12);
  const bus = group.getObjectByName('Wayside / coach') as THREE.InstancedMesh;
  assert.equal(bus.count, 2);
  assert.equal(bus.geometry, loaded.get('coach'));
  assert.ok(bus.userData.sharedGeometry && bus.instanceColor);
  const matrix = new THREE.Matrix4();
  bus.getMatrixAt(1, matrix);
  assert.ok(new THREE.Vector3().setFromMatrixPosition(matrix).distanceTo(new THREE.Vector3(17, 3.33, -9)) < .001);
  bus.dispose();
  assert.equal(disposed.length, 0);
  assets.dispose();
  assert.deepEqual(disposed.sort(), [...loaded.keys()].sort());
});

test('a late decoder releases its result when the driver changes course', async () => {
  const layout = town(0);
  let count = 0, releases = 0;
  const assets = new Wayside(layout, 'hakone', { value: 1 }, async (_, signal) => {
    ++count;
    await Promise.resolve();
    assert.ok(signal.aborted);
    const g = new THREE.BufferGeometry();
    g.addEventListener('dispose', () => ++releases);
    return g;
  });
  assets.dispose();
  await assets.ready;
  assert.ok(count > 0);
  assert.equal(releases, count);
  assert.equal(assets.chunk(new CityMeshBuilder(0, 0)), undefined);
});
