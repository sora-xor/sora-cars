import assert from 'node:assert/strict';
import test from 'node:test';
import { localArcadeCourse } from '../src/game/drive/setup';
import { courseDrawing } from '../src/game/drive/course';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { gorgeInns } from '../src/game/three/period-city/gorge-inns';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { createPeriodCityLayout, arcadePeriodScenery } from '../src/game/three/period-city/layout';

function district(id: number, storySummer = false) {
  const drive = localArcadeCourse(id);
  return createPeriodCityLayout({ length: drive.finish, circuit: false, poses: courseDrawing(drive), storySummer }, {
    ...illustratedApproach(arcadePeriodScenery(id), id), real: true, groundHeightAt: () => 0,
  });
}

test('the inn row, piers and signs stay off the actual drivable ribbon on both bends', () => {
  for (const id of [0,2]) {
    const layout = district(id);
    const b = new CityMeshBuilder(0,0);
    gorgeInns(b,layout,-100,240);
    const meshes = b.finish();
    assert.ok(meshes.has('painted') && meshes.has('lamp'));
    assert.equal(meshes.has('flower'), id === 2);
    for (const [key, geometry] of meshes) {
      const positions = geometry.getAttribute('position');
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
        assert.ok(Number.isFinite(x + y + z));
        if (key !== 'flower' && !(key === 'metal' && y > 4))
          assert.ok(roadPlantingClear(layout.course, x, z, 0), 'road ' + id + ' ' + key + ' ' + [x,y,z]);
      }
      geometry.dispose();
    }
  }
});

test('spring branches clear in summer, port stays unchanged, and chunk boundaries do not move a house', () => {
  for (const id of [0,1,2]) {
    const layout = district(id,true);
    const draw = (from: number,to: number) => {
      const b = new CityMeshBuilder(0,0);
      gorgeInns(b,layout,from,to);
      const meshes = b.finish();
      assert.equal(meshes.has('flower'), false);
      for (const geometry of meshes.values()) geometry.dispose();
      return b.triangles;
    };
    const total = draw(-100,240);
    assert.equal(total > 0,id !== 1);
    assert.equal(total,draw(-100,88) + draw(88,240));
  }
});
