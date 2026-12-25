import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { shirogake } from '../src/game/three/period-city/shirogake';

test('Shirogake holds the same rock and planting sites as the azaleas fade', () => {
  const spring = new CityMeshBuilder(0, 0), summer = new CityMeshBuilder(0, 0);
  shirogake(spring, false);
  shirogake(summer, true);
  const bloom = spring.finish(), green = summer.finish();
  assert.ok(bloom.has('flower') && !green.has('flower'));
  assert.deepEqual(bloom.get('granite')!.getAttribute('position').array,
    green.get('granite')!.getAttribute('position').array);
  assert.ok(spring.triangles < 5000 && spring.flora.length < 325 * FLORA_STRIDE);
  assert.equal(spring.flora.length, summer.flora.length);
  for (let i = 0; i < spring.flora.length; i += FLORA_STRIDE) {
    assert.deepEqual(spring.flora.slice(i, i + 6), summer.flora.slice(i, i + 6));
    assert.equal(spring.flora[i + 9], summer.flora[i + 9]);
  }
  for (const g of [...bloom.values(), ...green.values()]) {
    const { min, max } = g.boundingBox!;
    assert.ok(min.x >= -38 && max.x <= 38 && min.z >= 0 && max.z <= 32);
    g.dispose();
  }
});

test('The central spur is visible on approach and the lower seams stay closed', () => {
  const b = new CityMeshBuilder(0, 0);
  shirogake(b, true);
  const geometry = b.finish(), bluff = geometry.get('granite')!;
  const { min, max } = bluff.boundingBox!;
  assert.ok(min.y <= -4 && max.y >= 18 && max.y <= 25);
  const material = new MeshBasicMaterial(), rock = new Mesh(bluff, material);
  for (const distance of [20, 35, 50, 80]) {
    const eye = new Vector3(-distance, 2.2 - .0375 * distance, -10);
    // Aim from the foot toward successively higher beds as they recede.
    for (const y of [2, 7, 11, 14, 19]) {
      const ray = new Raycaster(eye, new Vector3(2, y, 5 + .29 * y).sub(eye).normalize());
      const hit = ray.intersectObject(rock)[0]?.point;
      assert.ok(hit && Math.abs(hit.x) < 7 && hit.z < 10, `spur at ${distance} m, height ${y}`);
    }
  }
  for (let x = -32.25; x < 33; x += .5) {
    const ray = new Raycaster(new Vector3(x, 3 + .0375 * x, -10), new Vector3(0, 0, 1));
    assert.ok(ray.intersectObject(rock).length, `open seam at x = ${x}`);
  }
  for (const g of geometry.values()) g.dispose();
  material.dispose();
});
