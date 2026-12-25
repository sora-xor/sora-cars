import assert from 'node:assert/strict';
import test from 'node:test';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { portSkyline } from '../src/game/three/real/port-skyline';

test('quay equipment sits on the office below it and keeps the lighter 16-bit port batch', t => {
  const course = localArcadeCourse(1);
  const { mesh } = portSkyline(courseDrawing(course), course.roadRevision);
  t.after(() => { mesh.geometry.dispose(); mesh.material.dispose(); });
  const { position, bay } = mesh.geometry.attributes;
  assert.ok(mesh.geometry.index!.array instanceof Uint16Array);
  const racks = new Set<number>(), heights = new Set<number>();
  let front = -1, roofs = 0, standards = 0;
  for (let i = 0; i < position.count; i += 4) {
    const tag = bay.getZ(i);
    if (tag < -9 && Number.isInteger(tag)) front = i;
    if (tag <= -7 && tag > -7.5) {
      assert.ok(front >= 0);
      assert.equal(position.getY(i), position.getY(front + 1));
      assert.equal(position.getY(i + 3), position.getY(i));
      const pitch = (j: number) => Math.hypot(position.getX(j) - position.getX(j + 3), position.getZ(j) - position.getZ(j + 3));
      assert.ok(Math.abs(pitch(i) / pitch(front) - .88) < .001);
      assert.equal(bay.getX(i), 0);
      assert.equal(bay.getX(i + 2), 1);
      assert.ok(Math.abs(bay.getY(i + 1) - position.getY(i + 1) + position.getY(i)) < .001);
      racks.add(tag);
      heights.add(Math.round(10 * bay.getY(i + 1)));
      roofs++;
      front = -1;
    }
    if (tag === -1.25) {
      assert.equal(bay.getY(i + 2), 0);
      assert.ok(Math.abs(position.getY(i + 2) - position.getY(i) - bay.getY(i)) < .001);
      standards++;
    }
  }
  assert.equal(roofs, 23 + 16 + 29);
  assert.equal(racks.size, 4);
  assert.ok(heights.size > 16);
  // Two crossed planes per lamp on sixteen working piers and two city quays.
  assert.equal(standards, 2 * (16 * 7 + 13 * 4 + 4 * (23 + 16)));
});
