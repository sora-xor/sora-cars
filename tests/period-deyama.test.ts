import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DoubleSide, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { buildDeyama } from '../src/game/three/period-city/deyama';
import { DEYAMA, DEYAMA_DRIVE, DEYAMA_RAIL, DEYAMA_WIRE, deyamaGround, suspensionZ } from '../src/game/three/period-city/deyama-plan';
import { approachAt, fixtureStation } from '../src/game/three/period-city/fixtures';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder, type CityMaterialKey } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityPlantingClear, poseAt } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { buildRoadStructures } from '../src/game/three/period-city/road-structures';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(0), course = { length: drive.finish, poses: courseDrawing(drive), circuit: false };
const plan = illustratedApproach(arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), 0);
const at = poseAt(course, DEYAMA), c = Math.cos(at.heading), s = Math.sin(at.heading);
const world = (x: number, z: number) => [at.x + x * c + z * s, at.z - x * s + z * c] as const;
const raw = (() => {
  setTerrainRelief(plan.bankAt);
  try { return createArcadeGroundField(course.poses, () => ({ flat: false, edge: Infinity }), 104); }
  finally { setTerrainRelief(null); }
})();
const field = deyamaGround(raw, at);
const layout = createPeriodCityLayout(course, { ...plan, groundHeightAt: field.heightAt, real: true });

test('Deyama precedes the turn and the suspension bridge has a clear mouth on the right', () => {
  const old = arcadePeriodScenery(0);
  const oldRail = old.street?.arches?.find(a => a.kind === 'rail-girder');
  assert.equal(oldRail?.p, 1960);
  assert.equal(layout.street.arches?.find(a => a.kind === 'rail-girder')?.p, 1932);
  const p = 1883.5, drives = layout.street.approaches!;
  assert.equal(approachAt(drives, p, -1, 0)?.approach, 10);
  assert.equal(fixtureStation(p, -1, [], layout.crossings, drives), null);
  assert.equal(approachAt(drives, p, 1, 0), undefined);
  for (const z of [-48, 0]) for (let x = -14; x > -85; x -= 5) {
    const pt = world(x, z);
    assert.equal(field.heightAt(...pt), null);
    assert.equal(field.sample(...pt).height, null);
    assert.equal(periodCityPlantingClear(layout, ...pt, 1), false);
  }
  for (const a of course.poses) for (const dx of [-a.width, 0, a.width]) {
    const x = a.x + dx * Math.cos(a.heading), z = a.z - dx * Math.sin(a.heading);
    assert.equal(field.heightAt(x, z), raw.heightAt(x, z));
  }
});

test('both spans cross a clear gorge with unobstructed road, train and bridge paths', t => {
  const b = new CityMeshBuilder(at.x, at.z);
  buildRoadStructures(b, layout, DEYAMA - 1, DEYAMA);
  assert.equal(b.triangles, 0);
  buildRoadStructures(b, layout, DEYAMA, DEYAMA + 1);
  const m = new MeshBasicMaterial({ side: DoubleSide }), shapes = b.finish();
  const all = [...shapes.values()].map(g => new Mesh(g, m));
  t.after(() => { for (const shape of shapes.values()) shape.dispose(); m.dispose(); });
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const x = b.flora[i + 1]! + at.x, z = b.flora[i + 3]! + at.z;
    const bush = b.flora[i] === FLORA_KIND.bush;
    assert.ok(roadPlantingClear(course, x, z, bush ? 1.7 : 5));
    const localX = (x - at.x) * c - (z - at.z) * s, localZ = (x - at.x) * s + (z - at.z) * c;
    if (localX < -6) assert.ok(Math.abs(localZ - suspensionZ(localX)) >= (bush ? 5.49 : 8.99));
  }
  const up = new Vector3(0, 1, 0);
  for (let p = DEYAMA - 78; p < DEYAMA + 78; p += .75) {
    const a = poseAt(course, p);
    for (const dx of [-a.width, 0, a.width]) {
      const v = new Vector3(a.x - at.x + dx * Math.cos(a.heading), a.y - .1, a.z - at.z - dx * Math.sin(a.heading));
      assert.equal(new Raycaster(v, up, 0, 5.3).intersectObjects(all).length, 0, 'road at ' + p + ' / ' + dx);
    }
  }
  for (let x = -79; x <= 13; x += .5) for (const z of [-1.3, 0, 1.3]) {
    const [u, v] = world(x, z);
    const ray = new Raycaster(new Vector3(u - at.x, at.y + DEYAMA_RAIL + .01, v - at.z), up, 0, 4.89);
    assert.equal(ray.intersectObjects(all).length, 0, 'train at ' + x + ' / ' + z);
  }
  const mouth = poseAt(course, DEYAMA_DRIVE), down = new Vector3(0, -1, 0);
  const deck = new Mesh(shapes.get('floodlit')!, m);
  for (let x = -95; x < -7; x++) {
    const [u, v] = world(x, suspensionZ(x));
    const ray = new Raycaster(new Vector3(u - at.x, mouth.y + .2, v - at.z), up, 0, 3);
    assert.equal(ray.intersectObjects(all).length, 0, 'suspension bridge at ' + x);
  }
  // Follow the sloped driveway from the kerb to the flat part of the span.
  for (const offset of [-1, 0, 1]) {
    let prior = poseAt(course, DEYAMA_DRIVE + offset).y;
    for (let x = -4.35; x > -10; x -= .25) {
      const [u, v] = world(x, suspensionZ(x) + offset);
      const ray = new Raycaster(new Vector3(u - at.x, mouth.y + .6, v - at.z), down, 0, 1);
      const y = ray.intersectObject(deck)[0]?.point.y;
      assert.ok(y !== undefined && y > field.heightAt(u, v)!, 'drive apron at ' + x + ' / ' + offset);
      assert.ok(Math.abs(y - prior) < (x === -4.35 ? .15 : .04), 'step at ' + x + ' / ' + offset);
      prior = y;
    }
  }
  const water = new Mesh(shapes.get('water')!, m);
  for (const z of [-44, -20, 0, 16, 37]) {
    const [u, v] = world(-42, z);
    const ray = new Raycaster(new Vector3(u - at.x, at.y - 10, v - at.z), down);
    const y = ray.intersectObject(water)[0]?.point.y;
    assert.ok(y !== undefined && Math.abs(y - at.y - DEYAMA_RAIL + 43 - .022 * z) < .001);
  }
});

test('the orange pair crosses both spans and disappears into the tunnel on the hillside', t => {
  const b = new CityMeshBuilder(at.x, at.z), group = new Group(), m = new MeshBasicMaterial();
  const mats = { metal: m, lamp: m } as Record<CityMaterialKey, MeshBasicMaterial>;
  const move = buildDeyama(b, layout, Math.floor(DEYAMA / layout.chunkLength), group, mats)!;
  const pair = group.children[0]!;
  t.after(() => { for (const g of pair.children) (g as Mesh).geometry.dispose(); m.dispose(); });
  const along = (time: number) => {
    move(time, 1810);
    pair.updateMatrixWorld();
    return pair.position.x * c - pair.position.z * s;
  };
  const fixed = along(0);
  assert.ok(fixed < -24 && fixed > -54);
  assert.ok(along(24) < fixed && along(30) > fixed);
  for (const m of pair.children) {
    const points = (m as Mesh).geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      const v = new Vector3().fromBufferAttribute(points, i).applyMatrix4(m.matrixWorld);
      assert.ok(v.y - at.y > DEYAMA_RAIL - .001 && v.y - at.y < DEYAMA_WIRE + .001);
      assert.ok(Math.abs(v.x * s + v.z * c) < 1.4);
    }
  }
  assert.ok(along(33) > 0 && pair.visible);
  assert.ok(along(36) > 27 && !pair.visible);
  assert.equal(along(0), fixed);
  assert.equal(pair.visible, true);
});
