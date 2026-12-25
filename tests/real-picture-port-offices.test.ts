import assert from 'node:assert/strict';
import test from 'node:test';
import { courseDrawing } from '../src/game/drive/course';
import { arcadeCourse, localArcadeCourse } from '../src/game/drive/setup';
import { basinShore } from '../src/game/three/real/port-cranes';
import { portSkyline } from '../src/game/three/real/port-skyline';

test('port office floors wrap round both corners, with a separate skyline behind the launch basin', t => {
  const course = localArcadeCourse(1);
  const { mesh } = portSkyline(courseDrawing(course), course.roadRevision);
  t.after(() => { mesh.geometry.dispose(); mesh.material.dispose(); });
  const { position, bay } = mesh.geometry.attributes;
  const offices = new Map<number, number[]>(), setbacks = new Set<number>();
  for (let i = 0; i < bay.count; i += 4) {
    if (bay.getZ(i) >= -9) continue;
    const id = Math.floor(-bay.getZ(i));
    const faces = offices.get(id) ?? [];
    faces.push(i);
    offices.set(id, faces);
    for (let j = i; j < i + 4; j++) assert.equal(bay.getZ(j), bay.getZ(i));
    assert.ok(Number.isInteger(bay.getX(i+2)) && bay.getX(i+2) > 0);
    assert.ok(Number.isInteger(bay.getY(i+2)) && bay.getY(i+2) > 0);
    const depth = position.getZ(i) - basinShore.y;
    if (Math.abs(position.getX(i) - basinShore.x) < Math.abs(basinShore.z)
      && depth > 0 && depth < 144 && -bay.getZ(i) === id) {
      setbacks.add(depth < 50 ? 0 : depth < 110 ? 1 : 2);
    }
  }
  assert.deepEqual(setbacks, new Set([0, 1, 2]));
  const corner = (i: number) => [position.getX(i), position.getY(i), position.getZ(i), bay.getY(i)];
  for (const faces of offices.values()) {
    assert.equal(faces.length, 3);
    const [front, left, right] = faces;
    assert.equal(bay.getZ(front) - bay.getZ(left), .25);
    assert.equal(bay.getZ(front) - bay.getZ(right), .25);
    assert.deepEqual(corner(front+1), corner(left+1));
    assert.deepEqual(corner(front+2), corner(right+1));
  }
});

test('the two yard crane tips clear the office roofline from both Sakuragichō grids', t => {
  for (const course of [arcadeCourse(1), localArcadeCourse(1)]) {
    const road = courseDrawing(course);
    const start = road.find(p => p.p === 0)!;
    const { mesh } = portSkyline(road, course.roadRevision);
    t.after(() => { mesh.geometry.dispose(); mesh.material.dispose(); });
    const { position, bay, light } = mesh.geometry.attributes;
    let office = 0, east = 0, west = 0;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i), depth = z - basinShore.y;
      if (depth < 0 || depth > 144 || Math.abs(x - basinShore.x) > Math.abs(basinShore.z)) continue;
      // Compare elevation angles from the road. A shorter office in the
      // first row can also obscure a taller structure on the inland rail.
      const slope = (position.getY(i) - start.y) / Math.hypot(x - start.x, z - start.z);
      if (bay.getZ(i) < -9) office = Math.max(office, slope);
      // Red obstruction lights in the rail corridor between the two rows.
      if (depth < 41 || depth > 70 || light.getX(i) < 1 || light.getY(i) > .1) continue;
      if (x > basinShore.x) east = Math.max(east, slope);
      else west = Math.max(west, slope);
    }
    assert.ok(office > 0);
    assert.ok(east > office && west > office, 'both booms project above the opposite shore');
  }
});

test('the inland towers recede behind the station and leave both crane warning lights against open sky', t => {
  const course = localArcadeCourse(1);
  const road = courseDrawing(course), grid = road.find(p => p.p === 0)!;
  const { mesh } = portSkyline(road, course.roadRevision);
  t.after(() => { mesh.geometry.dispose(); mesh.material.dispose(); });
  const { position, bay, light } = mesh.geometry.attributes;
  const towers = [], tips = [];
  for (let i = 0; i < position.count; i += 4) {
    // Skip the distant ring, whose western edge passes the same Z.
    if (bay.getZ(i) >= 0) continue;
    const z = position.getZ(i), depth = z - basinShore.y;
    const x = position.getX(i), y = position.getY(i + 1);
    const slope = (y - grid.y) / (z - grid.z);
    if (depth > 41 && depth < 70 && y > 65 && light.getX(i) > 1 && light.getY(i) < .1) {
      tips.push({ bearing: (x - grid.x) / (z - grid.z), slope });
    }
    // Compare front walls in angular coordinates. A neighbouring tower
    // can stand above a jib if it is clear of the warning light.
    if (depth <= 144 || depth > 320 || bay.getZ(i) >= -9 || !Number.isInteger(bay.getZ(i))) continue;
    towers.push({ left: (x - grid.x) / (z - grid.z), right: (position.getX(i + 2) - grid.x) / (z - grid.z), slope, z });
  }
  assert.ok(new Set(towers.map(tower => tower.z)).size >= 6, 'staggered frontages');
  assert.ok(tips.length >= 2);
  for (const tip of tips) {
    const behind = towers.filter(tower => tower.left < tip.bearing && tip.bearing < tower.right);
    assert.ok(behind.length && behind.every(tower => tower.slope < tip.slope - .02));
  }
});
