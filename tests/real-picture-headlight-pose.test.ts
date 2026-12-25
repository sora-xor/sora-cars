import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { placeHeadlights } from '../src/game/three/headlight-pose';

test('the two low beams stay on their mounts and aim just above the road through climbs and descents', () => {
  const lights = [new THREE.SpotLight(), new THREE.SpotLight()];
  const car = new THREE.Group();
  car.position.set(18, 103, -37);
  for (const grade of [.12, -.18, 0]) {
    const pitch = -Math.atan(grade), heading = 2.1;
    car.rotation.set(0, heading, 0);
    car.rotateX(pitch);
    placeHeadlights(lights, car.position, heading, pitch, 0xffd27a);
    lights.forEach((light, i) => {
      const x = i ? .66 : -.66;
      const origin = car.worldToLocal(light.position.clone());
      const target = car.worldToLocal(light.target.position.clone());
      assert.ok(origin.distanceTo(new THREE.Vector3(x, .68, 2)) < 1e-10);
      assert.ok(target.distanceTo(new THREE.Vector3(x, .03, 20)) < 1e-10);
      assert.equal(light.color.getHex(), 0xffd27a);
    });
  }
});

test('zero pitch preserves the level lamp positions and targets used by Pixel and Clean', () => {
  const lights = [new THREE.SpotLight(), new THREE.SpotLight()];
  const centre = new THREE.Vector3(-23, 16, 4);
  const heading = -1.83, c = Math.cos(heading), s = Math.sin(heading);
  placeHeadlights(lights, centre, heading, 0, 0xffedc3);
  lights.forEach((light, i) => {
    const x = i ? .66 : -.66;
    const origin = centre.clone().add(new THREE.Vector3(c * x + s * 2, .68, c * 2 - s * x));
    assert.deepEqual(light.position, origin);
    assert.deepEqual(light.target.position, origin.add(new THREE.Vector3(s * 18, -.65, c * 18)));
  });
});
