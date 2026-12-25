import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGround, createArcadeGroundField } from '../src/game/three/arcade-ground';
import { daiyaBanks, daiyaGround, NIKKO_BASHI } from '../src/game/three/period-city/daiya-plan';
import { kanayaGround } from '../src/game/three/period-city/kanaya-plan';
import { arcadePeriodScenery, poseAt } from '../src/game/three/period-city/layout';
import { setTerrainRelief } from '../src/game/three/terrain';

test('the rendered hillside clears the full path from Nikkō-bashi to the south landing of Shinkyō', t => {
  const drive = localArcadeCourse(2);
  const course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
  const plan = arcadePeriodScenery(2, drive.roadRevision, drive.periodWidths);
  setTerrainRelief(plan.bankAt);
  const base = kanayaGround(createArcadeGroundField(course.poses, () => ({ flat: false, edge: Infinity })), course);
  setTerrainRelief(null);
  const field = daiyaGround(base, course);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const ground = createArcadeGround(course.poses.filter(p => p.p > 1700 && p.p < 1850), field, { strip: material, bank: material });
  t.after(() => {
    ground.traverse(child => { if (child instanceof Mesh) child.geometry.dispose(); });
    material.dispose();
  });
  const a = poseAt(course, NIKKO_BASHI), c = Math.cos(a.heading), s = Math.sin(a.heading);
  const eye = (x: number, z: number) => new Vector3(a.x + x * c + z * s, a.y + 10, a.z - x * s + z * c);
  const down = new Vector3(0, -1, 0);
  // The terrain is sampled on a much coarser grid than the paving. Test
  // the actual triangle planes, including both edges of each stone slab.
  for (let x = 8; x <= 110; x += .5) {
    const { south, north } = daiyaBanks(x);
    const top = x <= 50 ? .164 : .13;
    for (const distance of x <= 50 ? [.23, 1.5, 2.5, 3.55] : [0, 1.5, 2.5]) {
      const p = eye(x, south - distance);
      const hit = new Raycaster(p, down).intersectObject(ground, true)[0];
      assert.ok(hit && hit.point.y < a.y + top - .03, 'paving buried or missing bank at ' + [x, distance]);
    }
    const water = eye(x, (south + north) / 2), far = eye(x, south - 14);
    assert.equal(field.heightAt(water.x, water.z), null);
    assert.deepEqual(field.sample(far.x, far.z), base.sample(far.x, far.z));
  }
});
