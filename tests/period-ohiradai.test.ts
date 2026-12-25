import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder, type CityMaterialKey } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, ohiradaiPlatforms, periodCityPlantingClear, poseAt } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { siteBoard } from '../src/game/three/period-city/signs';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(0), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = illustratedApproach(arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), 0);
setTerrainRelief(plan.bankAt);
const field = createArcadeGroundField(course.poses, () => ({ edge: Infinity, flat: false }));
const layout = createPeriodCityLayout(course, { ...plan, groundHeightAt: field.heightAt, real: true });
setTerrainRelief(null);
const p = 4370, a = poseAt(course, p), f = ohiradaiPlatforms(course);
const onRoad = (x: number, z: number) => new Vector3(a.x - Math.sin(a.heading) * x + Math.cos(a.heading) * z,
  a.y + 12, a.z - Math.cos(a.heading) * x - Math.sin(a.heading) * z);
const onRail = (x: number, z: number) => new Vector3(f.x + Math.cos(f.yaw) * x + Math.sin(f.yaw) * z,
  a.y + 12, f.z - Math.sin(f.yaw) * x + Math.cos(f.yaw) * z);

test('only the local Hakone course reserves the valley-side entrance and lower switchback at Ōhiradai', () => {
  assert.ok(!arcadePeriodScenery(0).landmarks.some(s => s.kind === 'ohiradai'));
  const site = layout.landmarks.find(s => s.kind === 'ohiradai');
  assert.equal(site?.p, p);
  assert.equal(site.side, 1);
  for (const pt of [onRoad(0, 5), onRoad(0, 15), onRail(-31, 2), onRail(0, 11), onRail(30, 5)]) {
    assert.ok(!periodCityPlantingClear(layout, pt.x, pt.z, .1));
  }
});

test('the kerb, passage and stair connect to both lower platforms without intruding on the hairpin', t => {
  const b = new CityMeshBuilder(0, 0);
  buildOpenGround(b, layout, p - 1, p);
  assert.equal(b.triangles, 0, 'omit the station at the far chunk boundary');
  buildOpenGround(b, layout, p, p + 1);
  const geometry = b.finish(), material = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => material.dispose());
  for (const [key, g] of geometry) {
    t.after(() => g.dispose());
    const pos = g.getAttribute('position');
    // The sloped apron, its side faces and the pool of light meet the
    // lowered kerb. Keep the building itself behind the full pavement.
    const margin = key === 'ground' || key === 'pool' || key === 'stone' ? .24 : 1.6;
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getY(i)));
      assert.ok(roadPlantingClear(course, pos.getX(i), pos.getZ(i), margin), key);
    }
  }
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE)
    assert.ok(roadPlantingClear(course, b.flora[i + 1]!, b.flora[i + 3]!, 3));
  // Match the two rooftop boards and the drinks recess in the 3 May 1986 view.
  const signs = geometry.get('sign')!, uv = signs.getAttribute('uv'), pos = signs.getAttribute('position');
  for (const site of ['ohiradai', 'ohiradaiInn'] as const) {
    const [u, v] = siteBoard(site);
    assert.ok(Array.from({ length: pos.count }, (_, i) => i).some(i => {
      const x = -(pos.getX(i) - a.x) * Math.sin(a.heading) - (pos.getZ(i) - a.z) * Math.cos(a.heading);
      return Math.abs(uv.getX(i) - u) < .00001 && Math.abs(uv.getY(i) - v) < .00001 &&
        pos.getY(i) > a.y + 3.25 && (site === 'ohiradai' ? x > 0 : x < 0);
    }), site);
  }
  assert.equal(geometry.get('shop')?.getAttribute('position').count, 8, 'two drink machines');
  const height = (pt: Vector3, key: CityMaterialKey) => {
    const hit = new Raycaster(pt, new Vector3(0, -1, 0)).intersectObject(new Mesh(geometry.get(key)!, material))[0];
    assert.ok(hit, key + ' at ' + pt.toArray().join(', '));
    return hit.point.y - a.y;
  };
  assert.ok(Math.abs(height(onRoad(0, a.width + .43), 'ground')) < .05);
  const entry = height(onRoad(0, 10), 'ground');
  assert.ok(entry > 0 && entry < .55);
  let last = entry;
  for (let i = 0; i < 30; i++) {
    const pt = onRoad(0, 13.15 + i * .3 + Math.floor(i / 15));
    const y = height(pt, 'stone');
    assert.ok(y <= last + .001 && last - y < .19, 'continuous descent at step ' + i);
    assert.ok(field.heightAt(pt.x, pt.z)! < a.y + y, 'steps above terrain at ' + i);
    last = y;
  }
  for (const pt of [onRail(10, 0), onRail(10, 10.25), onRail(30, 6)]) {
    const apron = height(pt, 'stone');
    assert.ok(apron < -4.5 && apron > -5 && Math.abs(last - apron) < .19);
    assert.ok(field.heightAt(pt.x, pt.z)! < a.y + apron);
  }
  assert.ok(height(onRail(8, 4.5), 'metal') > -2.3, 'a coach on the track nearest the stair');
  assert.ok(height(onRail(8, 8.32), 'metal') < -5.5, 'an open rail on the adjacent track');
});
