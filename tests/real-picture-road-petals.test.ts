import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { hasRoadBlossom, RoadPetals } from '../src/game/three/real/road-petals';

const pass = {
  key: 2, circuit: false, length: 300,
  poses: Array.from({ length: 61 }, (_, i) => ({ p: 5 * i, x: 0, y: .5 * i, z: 5 * i, heading: 0, width: 5 })),
};

test('spring drifts belong to Sakura Pass, never a summer or street race', () => {
  assert.equal(hasRoadBlossom(pass), true);
  assert.equal(hasRoadBlossom({ ...pass, key: 0 }), false);
  assert.equal(hasRoadBlossom({ ...pass, key: { id: 'irohazaka-1986' } }), false);
  assert.equal(hasRoadBlossom({ ...pass, storySummer: true }), false);
});

test('petal drifts stay on the slope, cluster at the verge, and survive a replay seek', () => {
  const petals = new RoadPetals(pass), mesh = petals.mesh;
  const eye = new THREE.Vector3(0, 11, 95);
  petals.update(eye);
  const start = mesh.instanceMatrix.array.slice(0, mesh.count * 16);
  const transform = new THREE.Matrix4();
  let verge = 0, loose = 0;
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, transform);
    const { x, y, z } = new THREE.Vector3().setFromMatrixPosition(transform);
    assert.ok(Math.abs(y - (.1 * z + .003)) < .0001);
    assert.ok(Math.abs(x) < 5);
    if (Math.abs(x) > 3) verge++;
    else loose++;
  }
  assert.ok(loose > 0 && verge > loose * 2);
  petals.update(new THREE.Vector3(0, 28, 253));
  petals.update(eye);
  assert.deepEqual(mesh.instanceMatrix.array.slice(0, mesh.count * 16), start);
  mesh.geometry.dispose();
  assert.ok(!Array.isArray(mesh.material));
  mesh.material.dispose();
});
