import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { fujiyaHotel } from '../src/game/three/period-city/fujiya';
import { COURT, FUJIYA_EXIT, FUJIYA_GATE } from '../src/game/three/period-city/fujiya-plan';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { hakoneGround } from '../src/game/three/period-city/hakone-ground';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(0), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = illustratedApproach(arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), 0);
setTerrainRelief(plan.bankAt);
const field = hakoneGround(createArcadeGroundField(course.poses, () => ({ edge: Infinity, flat: false }), 104), course);
const layout = createPeriodCityLayout(course, { ...plan, groundHeightAt: field.heightAt, real: true });
setTerrainRelief(null);
const site = layout.landmarks.find(l => l.kind === 'fujiya')!;
const at = poseAt(course, FUJIYA_GATE), c = Math.cos(at.heading), s = Math.sin(at.heading);
const point = (x: number, y: number, z: number) => new Vector3(at.x - s * x + c * z, at.y + y, at.z - c * x - s * z);

test('the reconstructed Fujiya has separate entrance and exit on the two legs of Route 1', () => {
  const old = arcadePeriodScenery(0).landmarks.find(l => l.kind === 'fujiya')!;
  assert.equal(old.p, 6280);
  assert.equal(old.approach, undefined);
  assert.equal(site.p, FUJIYA_GATE);
  assert.equal(site.side, 1);
  assert.equal(site.approach, 9);
  assert.ok(plan.street?.approaches?.some(p => p.p === FUJIYA_EXIT && p.approach === 7 && p.side === 1));
  assert.ok(!layout.lots.some(l => l.side === 1 && l.p >= 6236 && l.p < 6416));
  assert.equal(at.width, 4);
  assert.equal(poseAt(course, FUJIYA_EXIT).width, 4);
});

test('the gates, gardens and hotel stay off the asphalt and both drives meet the raised court', t => {
  const b = new CityMeshBuilder(0, 0);
  fujiyaHotel(b, layout, site);
  const shapes = b.finish(), material = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => { material.dispose(); for (const g of shapes.values()) g.dispose(); });
  assert.ok(shapes.has('sign') && shapes.has('roof') && shapes.has('glass'));
  for (const [name, g] of shapes) {
    const v = g.getAttribute('position');
    for (let i = 0; i < v.count; i++)
      assert.ok(roadPlantingClear(course, v.getX(i), v.getZ(i), .015), name + ' crosses the road');
  }
  assert.ok(b.flora.length > 80 * FLORA_STRIDE);
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const margin = b.flora[i] === FLORA_KIND.bush ? 1.5 : 4;
    assert.ok(roadPlantingClear(course, b.flora[i + 1]!, b.flora[i + 3]!, margin));
  }
  const slab = new Mesh(shapes.get('ground')!, material);
  const solids = (['wall', 'stone', 'metal', 'floodlit', 'roof'] as const).map(name =>
    new Mesh(shapes.get(name)!, material));
  const down = new Vector3(0, -1, 0);
  const check = (x: number, z: number) => {
    const location = point(x, 9, z), ground = field.heightAt(location.x, location.z);
    const height = new Raycaster(location, down).intersectObject(slab)[0]?.point.y;
    const name = ' at ' + x + ', ' + z;
    assert.ok(height !== undefined && ground !== null && height > ground, 'broken paving' + name);
    const ray = new Raycaster(point(x, height - at.y + 3.1, z), down, 0, 3.09);
    assert.equal(ray.intersectObjects(solids).length, 0, 'obstruction' + name);
    return height - at.y;
  };
  for (const off of [-1.4, 0, 1.4]) {
    let y = check(off, 4.24);
    assert.ok(Math.abs(y) < .18);
    for (let i = 1; i <= 156; i++) {
      const h = check(off, 4.24 + i * .25);
      assert.ok(Math.abs(h - y) < .07, 'step on the ramp');
      y = h;
    }
    assert.ok(Math.abs(y - COURT) < .01);
    for (let x = -49.4; x < 0; x += .5)
      assert.ok(Math.abs(check(x, 41 + off) - COURT) < .28);
  }
});
