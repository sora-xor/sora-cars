import assert from 'node:assert/strict';
import { test } from 'node:test';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { kanreiWall } from '../src/game/three/period-city/kanrei-domon';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { buildRoadStructures } from '../src/game/three/period-city/road-structures';

const drive = localArcadeCourse(0);
const course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const layout = createPeriodCityLayout(course, {
  ...illustratedApproach(arcadePeriodScenery(0), 0), real: true, groundHeightAt: () => 0,
});
const g = layout.street.galleries!.find(g => g.kind === 'rock-shed')!;

test('the Kanrei-dōmon fittings clear every road span and the services continue across a chunk join', () => {
  const seam = Math.ceil(g.from / layout.chunkLength) * layout.chunkLength;
  const at = poseAt(course, seam);
  const joins = [new Set<string>(), new Set<string>()];
  for (let p = g.from; p < g.to; p += 5) {
    const a = poseAt(course, p), b = new CityMeshBuilder(at.x, at.z);
    kanreiWall(b, a, poseAt(course, p + 5), a.width + 2.3, 7.4);
    for (const [key, geometry] of b.finish()) {
      const v = geometry.getAttribute('position');
      for (let i = 0; i < v.count; i++) {
        const x = v.getX(i), y = v.getY(i), z = v.getZ(i);
        assert.ok(roadPlantingClear(course, x + at.x, z + at.z, 1.3));
        assert.ok(Number.isFinite(y));
        if (key === 'metal' && Math.abs(x * Math.sin(at.heading) + z * Math.cos(at.heading)) < .001)
          joins[p < seam ? 0 : 1].add([x, y, z].join(','));
      }
      geometry.dispose();
    }
  }
  assert.ok(joins[0].size > 6);
  assert.deepEqual(joins[0], joins[1]);
});

test('the extra Kanrei-dōmon detail belongs to Real Hakone alone', () => {
  const mode = getPicture();
  const count = (plan = layout) => {
    const b = new CityMeshBuilder(0, 0);
    buildRoadStructures(b, plan, g.from - 1, g.to + 1);
    return b.triangles;
  };
  try {
    setPicture('clean');
    const plain = count();
    setPicture('pixel');
    assert.equal(count(), plain);
    setPicture('real');
    assert.equal(count({ ...layout, street: { ...layout.street, riverside: 'nikko' } }), plain);
    assert.ok(count() > plain);
  } finally {
    setPicture(mode);
  }
});
