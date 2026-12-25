import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { acrossGorge, hakoneGround } from '../src/game/three/period-city/hakone-ground';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { naraya } from '../src/game/three/period-city/naraya';
import { COURT, NARAYA } from '../src/game/three/period-city/naraya-plan';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { yumotoGround } from '../src/game/three/period-city/yumoto-plan';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(0), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = illustratedApproach(arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), 0);
setTerrainRelief(plan.bankAt);
const field = hakoneGround(createArcadeGroundField(course.poses, (p, side) =>
  acrossGorge(plan.crossings, p) ? { flat: true, edge: 0 } : yumotoGround(p, side), 104), course);
const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: field.heightAt });
setTerrainRelief(null);
const at = poseAt(course, NARAYA), c = Math.cos(at.heading), s = Math.sin(at.heading);
function position(x: number, z: number, h: number) {
  return new Vector3(at.x + s * x - c * z, at.y + h, at.z + c * x + s * z);
}

test('the valley-side Naraya plot spans a single chunk boundary beyond the finish, only on period Hakone', t => {
  assert.equal(at.width, 4);
  assert.ok(plan.street?.approaches?.some(p => p.p === NARAYA && p.side === -1 && p.approach === 8));
  assert.ok(!arcadePeriodScenery(0).street?.approaches?.some(p => p.p === NARAYA));
  assert.ok(!layout.lots.some(l => l.p > 6180 && l.p < 6290 && l.side === -1));
  const b = new CityMeshBuilder(0, 0);
  naraya(b, { ...layout, street: { ...layout.street, hakone1986: undefined } }, 6120, 6350);
  naraya(b, layout, 6120, NARAYA);
  naraya(b, layout, NARAYA + .01, 6350);
  assert.equal(b.triangles, 0);
  naraya(b, layout, NARAYA, NARAYA + .01);
  assert.ok(b.flora.length > 55 * FLORA_STRIDE);
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const bush = b.flora[i] === FLORA_KIND.bush;
    assert.ok(roadPlantingClear(course, b.flora[i + 1]!, b.flora[i + 3]!, bush ? 1 : 4));
  }
  const shapes = b.finish();
  t.after(() => { for (const shape of shapes.values()) shape.dispose(); });
  for (const [name, shape] of shapes) {
    const v = shape.getAttribute('position');
    for (let i = 0; i < v.count; i++)
      assert.ok(roadPlantingClear(course, v.getX(i), v.getZ(i), .05), name + ' overlaps the road');
  }
});

test('the gate, downhill approach and carriage court stay clear to the covered entrance', t => {
  const b = new CityMeshBuilder(0, 0), mat = new MeshBasicMaterial({ side: DoubleSide });
  naraya(b, layout, 6170, 6308);
  const shapes = b.finish();
  t.after(() => { mat.dispose(); for (const shape of shapes.values()) shape.dispose(); });
  const surface = new Mesh(shapes.get('ground')!, mat), roof = new Mesh(shapes.get('roof')!, mat);
  const solids = (['stone', 'wall', 'granite', 'floodlit', 'sign', 'metal'] as const)
    .map(name => new Mesh(shapes.get(name)!, mat));
  const down = new Vector3(0, -1, 0);
  for (const x of [-1.5, 0, 1.5]) {
    let previous = at.y;
    for (let z = 4.6; z < 27; z += .25) {
      const start = position(x, z, 4);
      const ray = new Raycaster(start, down);
      const y = ray.intersectObject(surface)[0]?.point.y;
      assert.ok(y !== undefined && Math.abs(y - previous) < .15, 'step or gap at ' + x + ', ' + z);
      const ground = field.heightAt(start.x, start.z);
      assert.ok(ground === null || ground < y, 'ground through the drive at ' + x + ', ' + z);
      assert.equal(ray.intersectObjects(solids).length, 0, 'blocked drive at ' + x + ', ' + z);
      previous = y;
    }
    assert.ok(Math.abs(previous - at.y - COURT) < .01);
  }
  for (const [x, z] of [[-19, 27], [15, 27], [2, 34], [2, 28]] as const)
    assert.ok(new Raycaster(position(x, z, 15), down).intersectObject(roof).length);
});
