import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { akechidairaFront } from '../src/game/three/period-city/akechidaira-front';
import { BEACON_STRIDE } from '../src/game/three/period-city/far-lights';
import { CityMeshBuilder, WINDOW_KIND } from '../src/game/three/period-city/geometry';

test('the drive-in stays on its platform and leaves the approach to the ropeway open', () => {
  const b = new CityMeshBuilder(0, 0);
  b.animation = [.73, 1];
  b.window = [.3, WINDOW_KIND.home];
  b.print = [.1, .2, .3, .4];
  akechidairaFront(b);
  assert.deepEqual(b.animation, [.73, 1]);
  assert.deepEqual(b.window, [.3, WINDOW_KIND.home]);
  assert.deepEqual(b.print, [.1, .2, .3, .4]);
  assert.ok(b.triangles < 4800, `${b.triangles} triangles`);

  const facade = b.finish(), material = new MeshBasicMaterial();
  const meshes = [...facade.values()].map(g => new Mesh(g, material));
  for (const g of facade.values()) {
    const { min, max } = g.boundingBox!;
    assert.ok(min.x >= -17.6 && max.x <= 17.6 && min.z >= -11 && max.z <= 8.8);
    assert.ok(min.y >= .129 && max.y <= 18);
  }
  assert.equal(b.beacons.length, 11 * BEACON_STRIDE);
  const lights = facade.get('lamp')!.getAttribute('uv');
  for (let i = 0; i < lights.count; i++) assert.equal(lights.getY(i), 3);

  // Sightlines through the added detailing to the extents of the two
  // original signs and to both pairs of sliding glass doors.
  for (const eye of [new Vector3(-4, .2, -60), new Vector3(0, 1.4, -80), new Vector3(4, 2, -130)]) {
    const visible = (x: number, y: number, z: number) => {
      const delta = new Vector3(x, y, z).sub(eye);
      const ray = new Raycaster(eye, delta.clone().normalize(), 0, delta.length() - .001);
      const hit = ray.intersectObjects(meshes)[0];
      assert.ok(!hit, `Occlusion at ${hit?.point.toArray()} on the way to ${x},${y},${z}`);
    };
    for (const x of [-9.08, -4.5, .08]) for (const y of [8.14, 9, 10.3]) visible(x, y, -8.73);
    for (const x of [8.7, 12.5, 16.25]) for (const y of [3.43, 4, 5.15]) visible(x, y, -6.08);
    for (const x of [-6.6, -5.4, -3.6, -2.4]) visible(x, 1.5, -8.04);

    // Both edges of the dial must clear the projection of the sign lights.
    for (const y of [11.75, 14.33]) {
      const dial = new Vector3(-4.5, y, -3.86);
      const hit = new Raycaster(eye, dial.clone().sub(eye).normalize()).intersectObjects<Mesh>(meshes)[0]!;
      assert.ok(hit.object.geometry === facade.get('lamp'));
      assert.ok(hit.point.distanceTo(dial) < .01);
    }
  }
  material.dispose();
  for (const geometry of facade.values()) geometry.dispose();
});
