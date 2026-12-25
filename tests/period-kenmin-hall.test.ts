import assert from 'node:assert/strict';
import test from 'node:test';
import { SHINKO_1986, shinkoStation } from '../src/game/arcade-geography';
import { arcadeDriveCourse, courseDrawing } from '../src/game/drive/course';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { arcadePeriodScenery, createPeriodCityLayout, landmarkFootprint, periodCityPlantingClear, seeded, type PeriodFootprint }
  from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';

test('Kenmin Hall keeps its diagonal glazed foyer, stepped plaza and 35.5 m stage house within its site', () => {
  const site = arcadePeriodScenery(1).landmarks.find(l => l.kind === 'kenmin-hall')!;
  const b = new CityMeshBuilder(0, 0);
  buildLandmark(b, 'kenmin-hall', seeded(1986));
  const meshes = b.finish(), normals = meshes.get('glass')!.getAttribute('normal');
  let diagonal = 0, top = 0;
  for (let i = 0; i < normals.count; i++) if (normals.getX(i) < -.8 && normals.getZ(i) < -.5) diagonal++;
  assert.ok(diagonal > 100);
  for (const mesh of meshes.values()) {
    mesh.computeBoundingBox();
    const { min, max } = mesh.boundingBox!;
    assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2 && min.z >= 0 && max.z <= site.depth);
    top = Math.max(top, max.y);
    mesh.dispose();
  }
  assert.equal(top, 35.5);
});

function separated(a: PeriodFootprint, b: PeriodFootprint) {
  const extent = (f: PeriodFootprint, yaw: number) =>
    Math.abs(Math.cos(yaw - f.yaw)) * f.halfX + Math.abs(Math.sin(yaw - f.yaw)) * f.halfZ;
  return [a.yaw, b.yaw, a.yaw + Math.PI / 2, b.yaw + Math.PI / 2].some(yaw =>
    Math.abs((a.x - b.x) * Math.cos(yaw) - (a.z - b.z) * Math.sin(yaw)) > extent(a, yaw) + extent(b, yaw));
}

test('Both Harbor Run alignments face the same Kenmin Hall across from Yamashita Park', () => {
  let original: PeriodFootprint | undefined;
  for (const revision of [undefined, SHINKO_1986] as const) {
    const drive = arcadeDriveCourse(1, revision), plan = arcadePeriodScenery(1, revision);
    const course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
    const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: () => 0 });
    const site = plan.landmarks.find(l => l.kind === 'kenmin-hall')!;
    assert.equal(site.side, -1);
    assert.equal(site.p, revision ? shinkoStation(2390) : 2390);
    assert.equal(plan.districtAt(site.p, 1), 'park');
    const f = landmarkFootprint(course, site);
    if (original) assert.ok(Math.hypot(f.x - original.x, f.z - original.z) < 5);
    else original = f;
    assert.ok(layout.lots.every(l => separated(l.footprint, f)));
    assert.ok(plan.landmarks.every(l => l === site || separated(landmarkFootprint(course, l), f)));
    for (let x = -f.halfX; x <= f.halfX; x++) for (let z = -f.halfZ; z <= f.halfZ; z++) {
      const wx = f.x + x * Math.cos(f.yaw) + z * Math.sin(f.yaw), wz = f.z + z * Math.cos(f.yaw) - x * Math.sin(f.yaw);
      assert.ok(roadPlantingClear(course, wx, wz, 2.5));
      if (x === -34 && z === -22) assert.ok(!periodCityPlantingClear(layout, wx, wz, 1));
    }
  }
});
