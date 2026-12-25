import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arcadeDriveCourse, courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { streetGardens } from '../src/game/three/period-city/gardens';
import { arcadePeriodScenery, createPeriodCityLayout, landmarkFootprint, periodCityPlantingClear, periodCityRouteFrame, poseAt }
  from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';

const plan = arcadePeriodScenery(2);
const entrance = plan.landmarks.find(site => site.kind === 'nikko-garden')!;
const crossing = plan.crossings.find(c => c.rail === 'steel')!;

test('Hanaishi has a low residential approach and a conifer stand at the garden gate on both Nikkō roads', () => {
  assert.equal(plan.districtAt(3340, 1), 'residential');
  assert.equal(entrance.side, 1);
  assert.equal(entrance.p - 6, 3570);
  for (const drive of [arcadeDriveCourse(2), localArcadeCourse(2)]) {
    const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
    const layout = createPeriodCityLayout(course, { ...plan, groundHeightAt: () => 0 });
    const houses = layout.lots.filter(l => l.p > 3270 && l.p < 4040);
    assert.ok(houses.length > 20 && houses.every(l => l.storeys <= 2));
    const f = landmarkFootprint(course, entrance), s = Math.sin(f.yaw), c = Math.cos(f.yaw);
    // Keep both the plot and the apron clear of other planting.
    assert.equal(periodCityPlantingClear(layout, f.x + 6 * c - s * 20, f.z - 6 * s - c * 20, .7), false);
    assert.equal(periodCityPlantingClear(layout, f.x + 6 * c - s * 23, f.z - 6 * s - c * 23, .7), false);
    const b = new CityMeshBuilder(f.x, f.z);
    buildOpenGround(b, layout, entrance.p - 1, entrance.p);
    assert.equal(b.triangles, 0);
    buildOpenGround(b, layout, entrance.p, entrance.p + 1);
    let trees = 0;
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      const x = b.flora[i + 1]!, z = b.flora[i + 3]!;
      assert.notEqual(b.flora[i], FLORA_KIND.sakura);
      if (b.flora[i] === FLORA_KIND.cedar) trees++;
      assert.ok(roadPlantingClear(course, f.x + x, f.z + z, 2));
      const depth = s * x + c * z + f.halfZ;
      const lane = 6 - .022 * Math.max(0, depth - 20) ** 2;
      assert.ok(Math.abs(c * x - s * z - lane) > 4, 'driveway blocked');
    }
    assert.ok(trees >= 24);
    const pieces = b.finish();
    for (const key of ['sign', 'glass', 'roof', 'metal', 'granite'] as const) assert.ok(pieces.has(key));
    let apron = false;
    for (const [key, mesh] of pieces) {
      const a = mesh.getAttribute('position');
      for (let i = 0; i < a.count; i++) {
        const x = a.getX(i), z = a.getZ(i);
        const across = c * x - s * z, depth = s * x + c * z + f.halfZ;
        assert.ok(Math.abs(across) <= f.halfX + .001 && depth <= entrance.depth + .001);
        if (depth < -.001) {
          assert.equal(key, 'stone');
          assert.ok(Math.abs(across - 6) <= 3.151 && Math.abs(depth + entrance.clearance - 1.6) < .001);
          apron = true;
        }
        assert.ok(roadPlantingClear(course, f.x + x, f.z + z, depth < -.001 ? 1.5 : 2.5));
      }
      mesh.dispose();
    }
    assert.ok(apron);
  }
});

test('neither the cherry walk nor the shop planters create a blossom avenue through Hanaishi', () => {
  const drive = localArcadeCourse(2), course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
  const frame = periodCityRouteFrame(course, 24);
  const layout = createPeriodCityLayout(course, {
    ...illustratedApproach(plan, 2), real: true,
    groundHeightAt(x, z) {
      const site = frame(x, z);
      return site && poseAt(course, site.p).y - .08;
    },
  });
  const b = new CityMeshBuilder(0, 0);
  streetGardens(b, layout, 3180, 4040);
  assert.ok(b.flora.length);
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) assert.notEqual(b.flora[i], FLORA_KIND.sakura);
  for (const g of b.finish().values()) g.dispose();
});

test('The 29.2 m Tamozawa crossing spans the stream between the villa and garden and leaves the road clear', () => {
  const drive = localArcadeCourse(2), course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
  const layout = createPeriodCityLayout(course, { ...plan, groundHeightAt: () => 0 });
  const at = poseAt(course, crossing.p), b = new CityMeshBuilder(at.x, at.z);
  assert.ok(crossing.p > plan.landmarks.find(l => l.kind === 'tamozawa-gate')!.p && crossing.p < entrance.p);
  assert.equal(crossing.half! * 2, 29.2);
  buildOpenGround(b, layout, crossing.p, crossing.p + 1);
  const pieces = b.finish();
  const water = pieces.get('water')!.getAttribute('position'), rails = pieces.get('metal')!.getAttribute('position');
  // The same water quad runs under the road and out on both sides.
  assert.equal(water.count, 4);
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    assert.ok(roadPlantingClear(course, at.x + b.flora[i + 1]!, at.z + b.flora[i + 3]!, 3));
  }
  for (const v of [water, rails]) {
    const along: number[] = [];
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i), z = v.getZ(i);
      along.push(Math.sin(at.heading) * x + Math.cos(at.heading) * z);
      if (v === rails) assert.ok(roadPlantingClear(course, at.x + x, at.z + z, 1.6));
    }
    assert.ok(Math.abs(Math.max(...along) - Math.min(...along) - 29.2) < .001);
  }
  for (const mesh of pieces.values()) mesh.dispose();
});
