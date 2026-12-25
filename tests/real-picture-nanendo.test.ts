import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { nanendo } from '../src/game/three/period-city/nanendo';

test('Nan’endō fits the hilltop, with a swept hip on every side and nine lit pendants', () => {
  const b = new CityMeshBuilder(0, 0);
  b.animation = [.41, 2];
  nanendo(b);
  assert.deepEqual(b.animation, [.41, 2]);
  assert.ok(b.triangles < 6400, `${b.triangles} triangles`);
  const meshes = b.finish();
  for (const [key, mesh] of meshes) {
    const { min, max } = mesh.boundingBox!;
    assert.ok(min.x >= -13.5 && max.x <= 13.5 && min.z >= -1 && max.z <= 25, key);
    assert.ok(min.y >= -.3 && max.y <= 24, key);
    if (key === 'metal') assert.ok(max.y > 22);
  }
  const lights = meshes.get('lamp')!, uv = lights.getAttribute('uv');
  assert.equal(b.beacons.length, 9 * 7);
  for (let i = 0; i < uv.count; i++) assert.equal(uv.getY(i), 3);
  const material = new MeshBasicMaterial(), lamp = new Mesh(lights, material);
  for (let i = 0; i < b.beacons.length; i += 7) {
    const centre = new Vector3().fromArray(b.beacons, i);
    const ray = new Raycaster(centre.clone().add(new Vector3(0, 0, -1)), new Vector3(0, 0, 1));
    const hit = ray.intersectObject(lamp)[0]!;
    assert.ok(hit.point.distanceTo(centre) < .43);
  }
  const roof = new Mesh(meshes.get('roof')!, material);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const height = (u: number) => {
      const x = 11.75 * Math.sin(a) + u * Math.cos(a), z = 12.4 - 11.75 * Math.cos(a) + u * Math.sin(a);
      const ray = new Raycaster(new Vector3(x, 24, z), new Vector3(0, -1, 0));
      return ray.intersectObject(roof)[0]!.point.y;
    };
    const middle = height(0);
    assert.ok(middle > 10 && middle < 10.5);
    assert.ok(height(-4.75) > middle + .6 && height(4.75) > middle + .6);
  }
  material.dispose();
  for (const mesh of meshes.values()) mesh.dispose();
});

test('the stair climbs from grade to an open middle bay under the porch', () => {
  const b = new CityMeshBuilder(0, 0);
  nanendo(b);
  const meshes = b.finish(), material = new MeshBasicMaterial();
  const hall = [...meshes.values()].map(geometry => new Mesh(geometry, material));
  for (let i = 0; i <= 9; i++) {
    const down = new Raycaster(new Vector3(0, 3, (i + .5) * .36), new Vector3(0, -1, 0));
    const tread = down.intersectObjects(hall)[0]!;
    assert.ok(Math.abs(tread.point.y - .16 * Math.min(9, i + 1)) < .001);
  }
  for (const x of [-1.8, 0, 1.8]) {
    const through = new Raycaster(new Vector3(x, 3, -1), new Vector3(0, 0, 1));
    const screens = through.intersectObjects(hall)[0]!;
    assert.ok(screens.point.z > 5.6 && screens.point.z < 5.9);
  }
  material.dispose();
  for (const mesh of meshes.values()) mesh.dispose();
});
