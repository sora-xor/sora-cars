import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { setTerrainRelief } from '../src/game/three/terrain';
import { deyamaShelf } from '../src/game/three/period-city/deyama-shelf';
import { deyamaShelfGround, ledgeRail, SHELF, SHELF_HALF, shelfRiver } from '../src/game/three/period-city/deyama-shelf-plan';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityPlantingClear, poseAt } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { riverside } from '../src/game/three/period-city/riverside';

const drive = localArcadeCourse(0), course = { length: drive.finish, poses: courseDrawing(drive), circuit: false };
const plan = arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths);
const at = poseAt(course, SHELF), c = Math.cos(at.heading), s = Math.sin(at.heading);
const world = (x: number, z: number) => [at.x + c * x + s * z, at.z - s * x + c * z] as const;
const point = (x: number, h: number, z: number) => new Vector3(c * x + s * z, at.y + h, -s * x + c * z);
const raw = (() => {
  setTerrainRelief(plan.bankAt);
  try { return createArcadeGroundField(course.poses, () => ({ flat: false, edge: Infinity }), 104); }
  finally { setTerrainRelief(null); }
})();
const field = deyamaShelfGround(raw, course);
const layout = createPeriodCityLayout(course, { ...plan, groundHeightAt: field.heightAt, real: true });

test('Deyama shelf leaves both lanes at grade, reserves the railway and lowers the Hayakawa bed', () => {
  for (let p = 2000; p <= 2300; p++) {
    const a = poseAt(course, p);
    for (const d of [-a.width, 0, a.width]) {
      const x = a.x + d * Math.cos(a.heading), z = a.z - d * Math.sin(a.heading);
      assert.equal(field.heightAt(x, z), raw.heightAt(x, z));
    }
  }
  for (let z = -36; z <= 42; z++) {
    const { x, water } = shelfRiver(z);
    for (const off of [-8, 0, 8]) {
      const args = world(x + off, z);
      assert.ok(field.heightAt(...args)! < at.y + water);
      assert.equal(periodCityPlantingClear(layout, ...args, 1), false);
    }
  }
  for (let z = 2; z <= 87; z++) {
    const { x, h } = ledgeRail(z);
    assert.equal(periodCityPlantingClear(layout, ...world(x, z), 1), false);
    assert.ok(field.heightAt(...world(x, z))! < at.y + h - .5);
    assert.ok(roadPlantingClear(course, ...world(x, z), 5));
  }
});

test('the 12 m shelf is supported and the exposed railway has a clear single-track gauge through both portals', t => {
  const b = new CityMeshBuilder(at.x, at.z);
  riverside(b, layout, SHELF - 1, SHELF);
  assert.equal(b.triangles, 0);
  riverside(b, layout, SHELF, SHELF + 1);
  const separate = new CityMeshBuilder(at.x, at.z);
  deyamaShelf(separate, layout, 2048, 2260);
  assert.equal(b.triangles, separate.triangles);
  assert.deepEqual(b.flora, separate.flora);
  const shapes = b.finish(), mat = new MeshBasicMaterial({ side: DoubleSide });
  const meshes = [...shapes.values()].map(g => new Mesh(g, mat));
  t.after(() => { for (const g of shapes.values()) g.dispose(); mat.dispose(); });
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const x = b.flora[i + 1]! + at.x, z = b.flora[i + 3]! + at.z;
    assert.ok(roadPlantingClear(course, x, z, b.flora[i] === FLORA_KIND.bush ? 1.5 : 5));
  }
  for (const [kind, geom] of shapes) {
    const a = geom.getAttribute('position');
    for (let i = 0; i < a.count; i++) {
      if (a.getY(i) < at.y - 3) continue;
      const x = a.getX(i), z = a.getZ(i);
      if (roadPlantingClear(course, at.x + x, at.z + z, .01)) continue;
      const u = x * c - z * s, w = z * c + x * s;
      const road = poseAt(course, SHELF + w);
      const lateral = (at.x + x - road.x) * Math.cos(road.heading) - (at.z + z - road.z) * Math.sin(road.heading);
      assert.ok(kind === 'stone' && lateral < -2.8 && a.getY(i) < road.y - .1,
        'overlap with Route 1 at ' + [kind, u, a.getY(i) - at.y, w]);
    }
  }
  const up = new Vector3(0, 1, 0), down = new Vector3(0, -1, 0);
  for (let z = -2; z <= 91; z += .5) {
    const { x, h, yaw } = ledgeRail(z);
    for (const r of [-1.41, 0, 1.41]) {
      const here = point(x + r * Math.cos(yaw), h + .10, z - r * Math.sin(yaw));
      const hits = new Raycaster(here, up, 0, 4.78).intersectObjects(meshes);
      assert.equal(hits.length, 0, 'bore at ' + [z, r, hits[0]?.distance]);
    }
    for (const r of [-.75, .75]) {
      const here = point(x + r * Math.cos(yaw), h + .1, z - r * Math.sin(yaw));
      assert.ok(new Raycaster(here, down, 0, .16).intersectObjects(meshes).length, 'rail at ' + z + ', ' + r);
    }
  }
  const edge = new Mesh(shapes.get('floodlit')!, mat);
  for (let z = -7; z <= 7; z += .25) {
    const ray = new Raycaster(point(-9, .055 * z - .4, z), new Vector3(c, 0, -s), 0, 4.6);
    if (Math.abs(z) !== SHELF_HALF)
      assert.equal(ray.intersectObject(edge).length > 0, Math.abs(z) < SHELF_HALF);
  }
  for (const z of [-5.59, 0, 5.59]) {
    const crosshead = new Raycaster(point(-5.15, -2.4, z), up, 0, 2.41).intersectObjects(meshes);
    assert.ok(crosshead.length >= 3);
  }
});
