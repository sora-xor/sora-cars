import assert from 'node:assert/strict';
import test from 'node:test';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { riversideGardens } from '../src/game/three/period-city/river-gardens';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { REAR_BRIDGE, valleyBridge } from '../src/game/three/period-city/valley-bridge';

function district(id: number, storySummer = false) {
  const drive = localArcadeCourse(id);
  return createPeriodCityLayout({ length: drive.finish, circuit: false, poses: courseDrawing(drive), storySummer }, {
    ...illustratedApproach(arcadePeriodScenery(id), id), real: true, groundHeightAt: () => 0,
  });
}

test('Hakone baths and seasonal Nikkō gardens stay on the sidewalk in both directions', () => {
  for (const [id, summer] of [[0, false], [2, false], [2, true]] as const) {
    const layout = district(id, summer);
    const b = new CityMeshBuilder(0, 0);
    riversideGardens(b, layout, -100, 240, id === 2);
    const meshes = b.finish();
    assert.ok(meshes.has('granite'));
    assert.equal(meshes.has('steam'), id === 0);
    assert.equal(meshes.has('flower'), id === 2 && !summer);
    for (const [key, geometry] of meshes) {
      const p = geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        assert.ok(Number.isFinite(p.getY(i)));
        assert.ok(roadPlantingClear(layout.course, p.getX(i), p.getZ(i), 0), key);
      }
      geometry.dispose();
    }
  }
});

test('the skewed rear bridge and both landings clear the actual outside bend', () => {
  const layout = district(2);
  const b = new CityMeshBuilder(0, 0);
  valleyBridge(b, layout, -100, 0, REAR_BRIDGE, 1);
  const meshes = b.finish();
  assert.ok(meshes.has('granite') && meshes.has('floodlit'));
  for (const [key, geometry] of meshes) {
    const p = geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++)
      assert.ok(roadPlantingClear(layout.course, p.getX(i), p.getZ(i), 1.25), key);
    geometry.dispose();
  }
});
