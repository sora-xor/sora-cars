import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { daimyoHall } from '../src/game/three/period-city/daimyo-hall';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder, type Vec3, WINDOW_KIND } from '../src/game/three/period-city/geometry';

test('The old Daimyō Hotel stays inside the hillside lot and keeps its spring and summer planting separate', () => {
  for (const summer of [false, true]) {
    const b = new CityMeshBuilder(0, 0);
    b.animation = [.4, 1]; b.window = [.42, WINDOW_KIND.home]; b.shoji = true;
    daimyoHall(b, summer);
    assert.deepEqual(b.animation, [.4, 1]);
    assert.deepEqual(b.window, [.42, WINDOW_KIND.home]);
    assert.equal(b.shoji, true);
    assert.ok(b.triangles < 8000);
    const geometry = b.finish(), kinds = b.flora.filter((_, i) => i % FLORA_STRIDE === 0);
    assert.equal(kinds.filter(k => k === FLORA_KIND.sakura).length, summer ? 0 : 1);
    assert.equal(geometry.has('flower'), !summer);
    assert.ok(kinds.includes(FLORA_KIND.pine));
    assert.ok(geometry.get('roof')!.boundingBox!.max.y > 23);
    assert.equal(geometry.get('stone')!.boundingBox!.min.y, -3);
    for (const piece of geometry.values()) {
      const { min, max } = piece.boundingBox!;
      assert.ok(min.x >= -35 && max.x <= 35 && min.z >= -2.5 && max.z <= 44 && min.y >= -3);
      for (const key of ['position', 'normal', 'color']) assert.ok(piece.getAttribute(key).array.every(Number.isFinite));
      piece.dispose();
    }
  }
});

test('The uphill approach reveals the entrance gable and windows over three continuous flights of steps', () => {
  const b = new CityMeshBuilder(0, 0);
  daimyoHall(b, false);
  const geometry = b.finish(), material = new MeshBasicMaterial();
  const meshes = [...geometry.values()].map(piece => new Mesh(piece, material));
  const hit = (eye: Vec3, target: Vec3) => {
    const origin = new Vector3(...eye);
    const first = new Raycaster(origin, new Vector3(...target).sub(origin).normalize()).intersectObjects(meshes)[0];
    assert.ok(first?.object instanceof Mesh);
    return { piece: first.object.geometry, point: first.point };
  };
  const road: Vec3 = [55, 1, -9.8];
  // The daylit stroke at the top of the city plaque, both gables and one bay behind the stair.
  const plaque = hit(road, [23.54, 3.27, 1.31]);
  assert.equal(plaque.piece, geometry.get('floodlit'));
  assert.ok(plaque.point.x > 23);
  assert.equal(hit(road, [-4, 13.5, 8.59]).piece, geometry.get('floodlit'));
  assert.equal(hit(road, [-2, 20, 10.18]).piece, geometry.get('floodlit'));
  assert.equal(hit(road, [3, 14, 13.9]).piece, geometry.get('glass'));
  const stair = (x: number) => hit([x, 10, 4], [x, 0, 4]).point.y;
  let previous = stair(-.97), steps = 0, landings = 0, length = 0;
  for (let x = -.72; x < 20; x += .25) {
    const y = stair(x), drop = previous - y;
    if (drop > .01) {
      assert.ok(drop > .17 && drop < .18);
      if (length > 1) landings++;
      steps++; length = 0;
    } else {
      assert.ok(Math.abs(drop) < .001);
      length += .25;
    }
    previous = y;
  }
  assert.equal(steps, 48);
  assert.equal(landings, 2);
  for (const piece of geometry.values()) piece.dispose();
  material.dispose();
});
