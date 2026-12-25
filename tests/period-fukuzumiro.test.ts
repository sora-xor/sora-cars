import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { fixtureStation } from '../src/game/three/period-city/fixtures';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityPlantingClear, poseAt } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { siteBoard } from '../src/game/three/period-city/signs';
import { TAMANOO, tonosawaGround, tonosawaReaches } from '../src/game/three/period-city/tonosawa-plan';

const drive = localArcadeCourse(0), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = illustratedApproach(arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), 0);
const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: () => 0 });
const site = layout.landmarks.find(l => l.kind === 'fukuzumiro')!, hall = poseAt(course, site.p);
const point = (p: number, x: number, d: number, height: number) => {
  const at = poseAt(course, p), c = Math.cos(at.heading), s = Math.sin(at.heading);
  return new Vector3(at.x + c * (at.width + d) - s * x, at.y + height, at.z - s * (at.width + d) - c * x);
};

test('Fukuzumirō reserves its entrance after Chitose and its linked wings behind the bend', () => {
  const old = arcadePeriodScenery(0).landmarks.find(l => l.kind === site.kind)!;
  assert.equal(old.approach, undefined);
  assert.equal(old.depth, 18);
  assert.equal(site.side, 1);
  assert.equal(site.p + site.approachOffset!, 995);
  for (const p of [992.2, 995, 997.8]) assert.equal(fixtureStation(p, 1, [], plan.crossings, layout.landmarks), null);
  const openings = layout.street.approaches ?? [];
  for (const p of [1007, 1010, 1013]) assert.equal(fixtureStation(p, 1, [], plan.crossings, openings), null);
  // The road and the inn are no longer parallel along the west garden.
  for (let p = 1029; p <= 1041; p += 3) {
    const pos = point(p, 0, 5.5, 0);
    assert.ok(!periodCityPlantingClear(layout, pos.x, pos.z, .1));
  }
  for (const x of [-39, -30, -19, -8, 9]) for (const d of [8, 16, 26]) {
    const position = point(site.p, x, d, 0);
    assert.ok(!periodCityPlantingClear(layout, position.x, position.z, .1));
  }
});

test('Fukuzumirō has a curved portico, a level entry from the rising kerb and taller river galleries', t => {
  const before = getPicture(), material = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => { setPicture(before); material.dispose(); });
  setPicture('real');
  const b = new CityMeshBuilder(0, 0), { print, pattern, shoji, shojiMood, window } = b;
  buildOpenGround(b, layout, site.p - 1, site.p);
  assert.equal(b.triangles, 0);
  buildOpenGround(b, layout, site.p, site.p + 1);
  assert.deepEqual([b.print, b.pattern, b.shoji, b.shojiMood, b.window], [print, pattern, shoji, shojiMood, window]);
  const meshes = b.finish();
  for (const [key, geometry] of meshes) {
    t.after(() => geometry.dispose());
    const pos = geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getY(i)));
      assert.ok(roadPlantingClear(course, pos.getX(i), pos.getZ(i), key === 'ground' ? .31 : 1.6), key + ' intrudes onto Route 1');
    }
  }
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const radius = b.flora[i] === FLORA_KIND.bush ? 1.5 : 4;
    assert.ok(roadPlantingClear(course, b.flora[i + 1]!, b.flora[i + 3]!, radius));
  }
  const signs = meshes.get('sign')!, uv = signs.getAttribute('uv'), [u0, v0, u1, v1] = siteBoard('fukuzumiro');
  assert.equal(uv.count, 4);
  for (let i = 0; i < uv.count; i++) {
    assert.ok(uv.getX(i) >= u0 - 1e-5 && uv.getX(i) <= u1 + 1e-5);
    assert.ok(uv.getY(i) >= v0 - 1e-5 && uv.getY(i) <= v1 + 1e-5);
  }
  const surface = new Mesh(meshes.get('ground')!, material), roof = new Mesh(meshes.get('roof')!, material);
  function height(mesh: Mesh, origin: Vector3) {
    const hit = new Raycaster(origin, new Vector3(0, -1, 0)).intersectObject(mesh)[0];
    assert.ok(hit, 'gap at ' + origin.toArray());
    return hit.point.y;
  }
  for (const p of [993.5, 995, 996.5]) {
    const y = poseAt(course, p).y;
    assert.ok(Math.abs(height(surface, point(p, 0, .5, 2)) - y) < .06);
    for (let d = 1; d < 6.6; d += .35) {
      const level = height(surface, point(p, 0, d, 2));
      assert.ok(level > y && level < hall.y + .05);
    }
  }
  const slab = new Mesh(meshes.get('stone')!, material);
  for (const p of [1008.5, 1010, 1011.5]) {
    const kerb = point(p, 0, .5, 1);
    assert.ok(Math.abs(height(surface, kerb) - poseAt(course, p).y) < .06);
    const x = site.p - p;
    const apron = height(surface, point(site.p, x, 3.85, 2));
    assert.ok(Math.abs(apron - height(slab, point(site.p, x, 4.15, 2))) < .02);
  }
  const atRoof = (x: number, d: number) => height(roof, point(site.p, x, d, 17)) - hall.y;
  assert.ok(atRoof(9, 4) > atRoof(11, 4) + .94);
  assert.ok(atRoof(12, 4) > atRoof(11.4, 4));
  assert.ok(atRoof(-18, 31) > atRoof(9, 12) + 2);
  // The bridge abutment joins a planted ledge. Uphill of it the terrain
  // must stay beneath the veranda, even when the bank climbs several metres.
  for (const d of [4, 8, 13]) assert.ok(Math.abs(height(surface, point(site.p, 16, d, 2)) - hall.y) < .5);
  const bridge = poseAt(course, TAMANOO);
  const bank = tonosawaGround({
    sample: () => ({ height: hall.y + 4, strip: false, beyond: 20 }),
    heightAt: () => hall.y + 4, clearOfOtherLegs: () => true,
  }, bridge, tonosawaReaches(bridge, poseAt(course, 970)), hall);
  for (const [x, d] of [[-33, 34], [-18, 37], [3, 29]] as const) {
    const terrace = point(site.p, x, d, 2), soil = bank.heightAt(terrace.x, terrace.z);
    const path = height(surface, terrace);
    assert.ok(soil !== null && soil < path && path < hall.y && path - soil < .2);
  }
});
