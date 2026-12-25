import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import * as THREE from 'three';
import type { CarModel } from '../src/game/three/car';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { carLayerInputs, carsOptions } from '../src/game/three/real/car-layer';
import { TailStreaks, TAIL_REFLECT } from '../src/game/three/tail-streaks';

function lamps(t: TestContext) {
  const picture = getPicture(), level = carLayerInputs.lampLevel;
  const { lampHead, streaks } = carsOptions;
  setPicture('real');
  carLayerInputs.lampLevel = 1;
  const lights = new TailStreaks(4);
  t.after(() => {
    lights.dispose();
    Object.assign(carsOptions, { lampHead, streaks });
    carLayerInputs.lampLevel = level;
    setPicture(picture);
  });
  const group = new THREE.Group();
  const car: CarModel = { group, setAppearance() {}, setOpacity() {}, animate() {} };
  const camera = new THREE.Vector3(0, 2, 8);
  const update = (wetness = 1) => lights.update([car], wetness, camera);
  const lensCode = () => {
    const data = new THREE.Color();
    lights.mesh.getColorAt(0, data);
    return data.g;
  };
  const glow = () => {
    const matrix = new THREE.Matrix4();
    lights.glow.getMatrixAt(0, matrix);
    return matrix;
  };
  return { lights, group, camera, update, lensCode, glow };
}

test('Real headlamp glow and wet streaks follow the visible bulbs and moving mounts', t => {
  const { lights, group, camera, update, lensCode, glow } = lamps(t);
  update();
  assert.equal(lights.mesh.count, 2);
  assert.equal(lights.glow.count, 2);
  const white = lensCode(), original = glow();
  const mounts = lights.mountsOf(group);
  group.userData.build = { headlights: 'yellow' };
  group.position.x += 1;
  camera.x += 1;
  update();
  assert.equal(lights.mountsOf(group), mounts);
  assert.notEqual(lensCode(), white);
  assert.notEqual(glow().elements[5], original.elements[5], 'glow and road both select the yellow lens');
  assert.ok(Math.abs(glow().elements[12] - original.elements[12] - 1) < 1e-5);
  const material = lights.glow.material as THREE.ShaderMaterial;
  assert.ok(material.depthTest && !material.depthWrite);
  assert.equal(material.blendDstAlpha, THREE.OneFactor);
  assert.equal(material.blendSrcAlpha, THREE.ZeroFactor);
  carsOptions.streaks = 0;
  update();
  assert.equal(lights.mesh.count, 0);
  assert.equal(lights.glow.count, 2, 'disabling reflections preserves the lights');
  carsOptions.lampHead = 0;
  update();
  assert.equal(lights.glow.count, 0);
});

test('Real front flares fade away off-axis and stay off on dry roads and in daylight', t => {
  const { lights, camera, group, update, glow } = lamps(t);
  update();
  const peak = glow().elements[0];
  camera.set(8, 2, 4);
  update();
  assert.ok(glow().elements[0] > 0 && glow().elements[0] < peak);
  camera.z = 0;
  update();
  assert.equal(lights.glow.count, 0);
  assert.equal(lights.mesh.count, 0);
  camera.set(0, 2, 8);
  update(0);
  assert.equal(lights.glow.count, 0);
  carLayerInputs.lampLevel = 0;
  update();
  assert.equal(lights.glow.count, 0);
  carLayerInputs.lampLevel = 1;
  group.visible = false;
  update();
  assert.equal(lights.glow.count, 0);
  assert.equal(lights.mesh.count, 0);
});

test('Real rear glow and streaks respond to braking and smoked lenses independently of the front lamps', t => {
  const { lights, group, camera, update, lensCode, glow } = lamps(t);
  camera.z = -8;
  update();
  assert.equal(lights.glow.count, 2);
  const tail = glow().elements[0], tailCode = lensCode();
  group.userData.tailLamp = { braking: true };
  update();
  const brake = glow().elements[0];
  assert.ok(brake > tail);
  assert.notEqual(lensCode(), tailCode);
  group.userData.tailLamp.smoked = true;
  update();
  assert.ok(Math.abs(glow().elements[0] / brake - TAIL_REFLECT.smoked) < 1e-5);
  setPicture('pixel');
  update();
  assert.equal(lights.glow.visible, false);
  assert.equal(lights.mesh.count, 2);
  assert.equal(lensCode(), 1, 'the pixel path retains its neutral instance tint');
});

test('raised headlamps stay centred above lower indicators sharing the same lens material', t => {
  const { lights, group } = lamps(t);
  const lens = new THREE.MeshStandardMaterial({ name: 'LampCovers' });
  const geometry = new THREE.BoxGeometry(.18, .14, .02);
  for (const side of [-1, 1]) {
    const indicator = new THREE.Mesh(geometry, lens);
    indicator.position.set(.73 * side, .4, 2.12);
    const lamp = new THREE.Mesh(geometry, lens);
    lamp.position.set(.61 * side, .82, 1.81);
    lamp.userData.headlampLens = true;
    group.add(lamp, indicator);
  }
  const { head } = lights.mountsOf(group);
  assert.ok(Math.abs(head.y - .82) < 1e-5);
  assert.ok(Math.abs(head.x - .61) < 1e-5);
  assert.ok(Math.abs(head.z - 1.82) < 1e-5);
  geometry.dispose();
  lens.dispose();
});
