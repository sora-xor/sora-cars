import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { CityMeshBuilder, WALL_LAMP_STRIDE, WALL_PATTERN } from '../src/game/three/period-city/geometry';
import { umagaeshiStop } from '../src/game/three/period-city/umagaeshi-stop';

test('Umagaeshi fits its roadside slab and keeps the bus sign, timetable and lit seating visible', () => {
  const b = new CityMeshBuilder(0, 0);
  b.print = [.3, 0, .63, .8]; b.animation = [.2, 1]; b.pattern = WALL_PATTERN.brick;
  umagaeshiStop(b);
  assert.deepEqual(b.print, [.3, 0, .63, .8]);
  assert.deepEqual(b.animation, [.2, 1]);
  assert.equal(b.pattern, WALL_PATTERN.brick);
  assert.ok(b.triangles < 3800);
  assert.equal(b.wallLamps.length, 2 * WALL_LAMP_STRIDE);
  const geometry = b.finish(), material = new MeshBasicMaterial();
  const meshes = [...geometry.values()].map(piece => new Mesh(piece, material));
  for (const piece of geometry.values()) {
    const { min, max } = piece.boundingBox!;
    assert.ok(min.x >= -4.6 && max.x <= 4.6 && min.z >= 0 && max.z <= 4.5 && min.y >= 0);
  }

  // The approach sees the face of the pole, clear of the eaves and its own rim.
  const hit = (eye: Vector3, target: Vector3) => {
    const first = new Raycaster(eye, target.sub(eye).normalize()).intersectObjects(meshes)[0];
    assert.ok(first?.object instanceof Mesh);
    return { piece: first.object.geometry, point: first.point };
  };
  for (const y of [2.4, 1.68]) {
    const target = new Vector3(-3.86, y, .53);
    assert.equal(hit(new Vector3(-29, 1.25, -13), target).piece, geometry.get('sign'));
  }
  assert.equal(hit(new Vector3(-5, 1.25, -11), new Vector3(.6, 2.45, .565)).piece, geometry.get('sign'));
  for (const x of [-1, 0, 1, 2]) {
    const window = hit(new Vector3(x, 1.4, -10), new Vector3(x, 1.7, 3.86));
    assert.equal(window.piece, geometry.get('lamp'));
    const seat = hit(new Vector3(x, 1.6, 3), new Vector3(x, 0, 3));
    const slab = hit(new Vector3(x, 1.6, 1), new Vector3(x, 0, 1));
    assert.ok(seat.point.y - slab.point.y > .4 && seat.point.y - slab.point.y < .5);
  }
  for (const piece of geometry.values()) piece.dispose();
  material.dispose();
});
