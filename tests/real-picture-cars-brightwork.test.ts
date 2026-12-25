import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { coupeBrightwork, TAILPIPE } from '../src/game/three/real/car-brightwork';

test('stock trim shares geometry across cars and stays inside the detailed coupe silhouette', () => {
  const trim = coupeBrightwork();
  assert.equal(coupeBrightwork(), trim);
  const bounds = new THREE.Box3(new THREE.Vector3(-.63, .18, -2.09), new THREE.Vector3(.63, .93, -1.86));
  for (const geometry of [trim.lip, trim.outlet]) {
    geometry.computeBoundingBox();
    assert.ok(bounds.containsBox(geometry.boundingBox!));
    const position = geometry.getAttribute('position');
    assert.equal(geometry.getAttribute('color').count, position.count);
    assert.equal(geometry.getAttribute('normal').count, position.count);
    assert.ok(geometry.index!.count / 3 <= 256);
  }
});

test('the chase camera sees the hatch edge, the rolled rim and the open exhaust bore', () => {
  const { lip, outlet } = coupeBrightwork();
  const surface = new THREE.MeshBasicMaterial();
  const hatch = new THREE.Mesh(lip, surface), pipe = new THREE.Mesh(outlet, surface);
  function hits(mesh: THREE.Mesh, x: number, y: number, z: number, slope: number) {
    const eye = new THREE.Vector3(x, y + slope, z - 1);
    return new THREE.Raycaster(eye, new THREE.Vector3(0, -slope, 1).normalize()).intersectObject(mesh).length > 0;
  }
  const [x, y, z] = TAILPIPE;
  for (const slope of [0, .35]) {
    for (const side of [-.5, 0, .5]) assert.ok(hits(hatch, side, .913, -1.92, slope));
    assert.ok(hits(pipe, x + .043, y, z, slope));
    assert.equal(hits(pipe, x, y, z, slope), false);
  }
  surface.dispose();
});
