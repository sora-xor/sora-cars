import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { naraBell } from '../src/game/three/period-city/nara-bell';

test('the deer park belfry leaves the bell visible through its open timber frame', () => {
  const b = new CityMeshBuilder(0, 0);
  b.animation = [.73, 1];
  naraBell(b);
  assert.deepEqual(b.animation, [.73, 1]);
  assert.ok(b.triangles < 3500, `${b.triangles} triangles`);
  const meshes = b.finish(), material = new MeshBasicMaterial();
  const hall = [...meshes.values()].map(g => new Mesh(g, material));
  for (const g of meshes.values()) {
    const { min, max } = g.boundingBox!;
    assert.ok(min.x >= -6.6 && max.x <= 6.6 && min.z >= 0 && max.z <= 12);
    assert.ok(min.y >= -.65 && max.y <= 11.3);
  }
  assert.ok(meshes.get('roof')!.boundingBox!.max.y > 10.8);
  assert.equal(b.beacons.length, 14);
  const uv = meshes.get('lamp')!.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) assert.equal(uv.getY(i), 3);

  // Trace from both directions along the path to the raised bronze panel.
  const bell = new Vector3(-.63, 2.76, 6);
  for (const x of [-7, 0, 7]) {
    const eye = new Vector3(x, .9, -10);
    const hit = new Raycaster(eye, bell.clone().sub(eye).normalize()).intersectObjects<Mesh>(hall)[0]!;
    assert.equal(hit.object.geometry, meshes.get('metal'));
    assert.ok(hit.point.distanceTo(bell) < 1.46);
  }
  // The open mouth hangs well above the deck and the log stops short of it.
  const below = new Raycaster(new Vector3(-.63, .3, 6), new Vector3(0, 1, 0)).intersectObjects(hall)[0]!;
  assert.ok(below.point.y > 4);
  const gap = new Raycaster(new Vector3(.84, 2.76, 6), new Vector3(1, 0, 0)).intersectObjects<Mesh>(hall)[0]!;
  assert.equal(gap.object.geometry, meshes.get('wall'));
  assert.ok(gap.distance > .05 && gap.distance < .2);
  material.dispose();
  for (const geometry of meshes.values()) geometry.dispose();
});
