import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { tamozawaVilla } from '../src/game/three/period-city/tamozawa-villa';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(2);
const course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = arcadePeriodScenery(2, drive.roadRevision, drive.periodWidths);
setTerrainRelief(plan.bankAt);
const field = createArcadeGroundField(course.poses, () => ({ flat: false, edge: Infinity }));
const layout = createPeriodCityLayout(course, { ...plan, groundHeightAt: field.heightAt, real: true });
setTerrainRelief(null);
const site = layout.landmarks.find(l => l.kind === 'tamozawa-gate')!;
const centre = poseAt(course, site.p), c = Math.cos(centre.heading), s = Math.sin(centre.heading);
const point = (x: number, y: number, z: number) =>
  new Vector3(centre.x - x * s + z * c, centre.y + y, centre.z - x * c - z * s);

test('Tamozawa follows the road grade and leaves the north gate and path open through the park frontage', t => {
  assert.equal(site.p, 3035);
  assert.equal(site.length, 220);
  assert.equal(arcadePeriodScenery(2).landmarks.find(l => l.kind === 'tamozawa-gate')!.p, 3050);
  assert.ok(layout.street.approaches?.some(a => a.side === 1 && a.p === 3009 && a.approach === 5));
  assert.ok(!layout.lots.some(l => l.side === 1 && Math.abs(l.p - site.p) < site.length / 2 + l.width / 2));
  const b = new CityMeshBuilder(0, 0);
  buildOpenGround(b, layout, 2925, 3145);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const meshes = [...b.finish().values()].map(g => new Mesh(g, material));
  t.after(() => { material.dispose(); for (const m of meshes) m.geometry.dispose(); });
  const down = new Vector3(0, -1, 0);
  const surface = (x: number, z: number) => new Raycaster(point(x, 18, z), down).intersectObjects(meshes)[0]?.point.y;
  for (const x of [-108, -81, -43, -11, 0, 14, 37, 54, 77, 103]) {
    const road = poseAt(course, site.p - x);
    const top = Math.max(...Array.from({ length: 27 }, (_, i) => surface(x, 8 + i * .16) ?? -Infinity));
    assert.ok(top - road.y > 1.84 && top - road.y < 2.28, 'wall height at ' + x + ': ' + (top - road.y));
  }
  for (const x of [24.5, 26, 27.5]) for (const z of [6, 8, 10, 11.7, 14, 16]) {
    const v = point(x, 0, z), ground = field.heightAt(v.x, v.z)!;
    const rise = surface(x, z)! - ground;
    assert.ok(rise > 0 && rise < .4, 'blocked path at ' + [x, z, rise]);
  }
});

test('the single weeping cherry blooms inside the garden and every tree and wall clears Route 120', () => {
  for (const storySummer of [false, true]) {
    const b = new CityMeshBuilder(0, 0);
    tamozawaVilla(b, { ...layout, course: { ...course, storySummer } }, site);
    let blossoms = 0;
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      const x = b.flora[i + 1]!, y = b.flora[i + 2]!, z = b.flora[i + 3]!;
      assert.ok(roadPlantingClear(course, x, z, 2.5));
      assert.ok(Math.abs(y - field.heightAt(x, z)!) < .13);
      if (b.flora[i] === FLORA_KIND.sakura) {
        assert.ok(roadPlantingClear(course, x, z, 65));
        blossoms++;
      }
    }
    assert.equal(blossoms, storySummer ? 0 : 1);
    const shapes = b.finish();
    assert.equal(shapes.has('flower'), !storySummer);
    for (const [key, g] of shapes) {
      const pos = g.getAttribute('position');
      assert.ok(pos.array.every(Number.isFinite));
      for (let i = 0; i < pos.count; i++)
        assert.ok(roadPlantingClear(course, pos.getX(i), pos.getZ(i), .22), key);
      g.dispose();
    }
  }
});
