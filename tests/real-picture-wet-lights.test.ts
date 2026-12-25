import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import type { CarModel } from '../src/game/three/car';
import { createDrivingEffects, PLUME, PUFF_SLOTS } from '../src/game/three/driving-effects';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { placeHeadlights } from '../src/game/three/headlight-pose';
import { RealRain } from '../src/game/three/real/rain';
import { carLayerInputs, carsOptions, lampRadiance } from '../src/game/three/real/car-layer';
import { TAIL_REFLECT, TailStreaks } from '../src/game/three/tail-streaks';
import { createWetLights } from '../src/game/three/real/wet-lights';

test('A fast car runs inside a cloud of spray, and the driver still sees over their own', async () => {
  const source = await readFile(new URL('../src/game/three/driving-effects.ts', import.meta.url), 'utf8');
  // The gain is for the rear wheels' plume only, grows with speed, and starts beyond the chase camera's own car.
  assert.match(source, /if \(!smoke && !front\) sprayPace \*= 1\. \+ \$\{PLUME\.cloud\.toFixed\(2\)\} \* pace \* pace \* smoothstep\(4\., 9\.5, -view\.z\);/);
  const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const gain = (speed: number, distance: number) => 1 + PLUME.cloud * ease(13, 46, speed) ** 2 * ease(4, 9.5, distance);
  assert.equal(gain(50, 15), 1 + PLUME.cloud);
  assert.ok(gain(14, 15) < 1.01, 'a slow corner keeps its thin mist');
  assert.equal(gain(50, 3.9), 1, 'nothing is added beside the lens');
  assert.ok(gain(33, 15) > 1.5 && gain(33, 15) < 2.5);
});

test('water sees the live headlights and a car in the beam limits their reach', () => {
  const { update, uniforms: u } = createWetLights();
  const player = new THREE.Group(), rival = new THREE.Group(), far = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  const frame = { camera, night: 1, cars: [player, rival, far], playerSlot: 0 };
  const head = { x: .61, y: .79, z: 1.87, halfWidth: .09 };
  const mounts = { mountsOf(group: THREE.Object3D) { assert.equal(group, rival); return { head, tail: head }; } };
  const lights = [-1, 1].map(() => new THREE.SpotLight(0xffffff, 1500, 32));
  placeHeadlights(lights, player.position, 0, 0, 0xffedc3);
  player.visible = false; // The bonnet camera still lights the water.
  rival.position.z = 11;
  rival.userData.build = { headlights: 'yellow' };
  far.position.z = 80;
  const motion = [{ speed: 28 }, { speed: 35, slip: .24 }];
  update(lights, frame, mounts, motion);
  assert.equal(u.wetPairCount.value, 2);
  assert.ok(u.wetBeamVelocity.value[0]!.distanceTo(new THREE.Vector3(0, 0, 28)) < 1e-6);
  const travel = new THREE.Vector3(-Math.sin(.24), 0, Math.cos(.24)).multiplyScalar(35);
  assert.ok(u.wetBeamVelocity.value[1]!.distanceTo(travel) < 1e-6);
  assert.deepEqual(u.wetCentre.value[0]!.toArray(), [0, .68, 2, .66]);
  assert.ok(Math.abs(u.wetSide.value[0]!.w - 7.6) < 1e-5);
  assert.equal(u.wetCentre.value[1]!.w, head.x);
  assert.ok(u.wetBulb.value[1]!.z < u.wetBulb.value[0]!.z);
  rival.position.x = 3;
  update(lights, frame, mounts);
  assert.equal(u.wetSide.value[0]!.w, 32);
  assert.equal(u.wetBeamVelocity.value[1]!.length(), 0, 'no motion from a previous occupant of the slot');
  placeHeadlights(lights, player.position, Math.PI / 2, -.18, 0xffedc3);
  frame.night = 0;
  update(lights, frame, mounts);
  assert.equal(u.wetPairCount.value, 1);
  assert.ok(Math.abs(u.wetAxis.value[0]!.y - Math.sin(.18)) < 1e-6);
  lights[0]!.visible = false;
  update(lights, frame, mounts);
  assert.equal(u.wetPairCount.value, 0);
});

test('the lens, wake and reflection use the same lamp positions and the current brake state of each visible car', t => {
  const picture = getPicture(), level = carLayerInputs.lampLevel, rain = carLayerInputs.rain;
  setPicture('real');
  carLayerInputs.lampLevel = carLayerInputs.rain = 1;
  const tracks = new TailStreaks(8), water = createWetLights(), u = water.uniforms;
  t.after(() => {
    tracks.dispose();
    carLayerInputs.lampLevel = level;
    carLayerInputs.rain = rain;
    setPicture(picture);
  });
  const cars: CarModel[] = Array.from({ length: 4 }, () => ({
    group: new THREE.Group(), setAppearance() {}, setOpacity() {}, animate() {},
  }));
  const motion = cars.map(() => ({ braking: false, speed: 36, slip: .13 }));
  const camera = new THREE.Vector3(0, 2, -9), glow = new THREE.Matrix4();
  const update = (wetness = 1) => {
    tracks.update(cars, wetness, camera);
    tracks.glow.getMatrixAt(0, glow);
    return glow.elements[10]!;
  };
  cars[0]!.group.visible = false;
  const rival = cars[1]!.group;
  rival.position.set(-1, .4, 5);
  rival.rotation.set(.15, .22, 0, 'YXZ');
  cars[2]!.group.position.set(2, 0, 0);
  cars[3]!.group.position.z = 80;
  tracks.setMotion(motion, water);
  const fast = update();
  assert.equal(u.wetTailCount.value, 2);
  const mount = tracks.mountsOf(rival).tail;
  const centre = new THREE.Vector3(0, mount.y, mount.z).applyMatrix4(rival.matrix);
  assert.deepEqual(u.wetTailCentre.value[0]!.toArray(), [...centre.toArray(), mount.x]);
  const side = new THREE.Vector3().copy(u.wetTailSide.value[0]!);
  const lens = new THREE.Vector3().fromBufferAttribute(tracks.mesh.geometry.getAttribute('streakLens'), 0);
  assert.ok(centre.clone().addScaledVector(side, -mount.x).distanceTo(lens) < 1e-5);
  assert.equal(u.wetTailAxis.value[0]!.w, lampRadiance(1, 0, carsOptions));
  const travel = new THREE.Vector3(-Math.sin(.13), 0, Math.cos(.13)).applyQuaternion(rival.quaternion).multiplyScalar(36);
  assert.ok(u.wetTailVelocity.value[0]!.distanceTo(travel) < 1e-6);
  assert.ok(u.wetTailVelocity.value[0]!.distanceTo(u.wetTailVelocity.value[1]!) > .1);
  motion[1]!.braking = true;
  update();
  const brake = lampRadiance(1, 1, carsOptions);
  assert.equal(u.wetTailAxis.value[0]!.w, brake);
  assert.equal(u.wetTailAxis.value[1]!.w, lampRadiance(1, 0, carsOptions));
  rival.userData.tailLamp = { smoked: true };
  motion[1]!.speed = 0;
  assert.ok(update() < fast, 'the suspended mist near the lens recedes as the tyres slow');
  assert.equal(u.wetTailVelocity.value[0]!.length(), 0);
  assert.equal(u.wetTailAxis.value[0]!.w, brake * TAIL_REFLECT.smoked);
  assert.equal(update(0), 1, 'no extra halo from tyre spray on dry roads');
  tracks.update([], 1, camera);
  assert.equal(u.wetTailCount.value, 0);
});

test('spray interpolates both tyre tracks at the same cadence at 20, 30 and 120 Hz', t => {
  const picture = getPicture();
  setPicture('real');
  t.after(() => setPicture(picture));
  const run = (fps: number) => {
    const scene = new THREE.Scene(), rain = new RealRain();
    const effects = createDrivingEffects(scene, rain.wetLights.uniforms);
    const mesh = scene.getObjectByName('Tyre smoke in world space') as THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
    const drops = scene.getObjectByName('Rear tyre droplets') as THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
    const car = { rearTyres: [new THREE.Vector3(.7, 0, 0), new THREE.Vector3(-.7, 0, 0)],
      heading: 0, speed: 42, grade: .08, slip: 0, braking: false, visible: true };
    assert.equal(mesh.material.uniforms.wetCentre, rain.uniforms.wetCentre);
    assert.equal(mesh.material.uniforms.wetTailCentre, rain.uniforms.wetTailCentre);
    assert.equal(drops.material.uniforms.wetTailAxis, rain.uniforms.wetTailAxis);
    assert.equal(drops.material.uniforms.wetCameraVelocity, rain.uniforms.rainCameraVelocity);
    effects.setRealSpray(true, new THREE.Color(), 1);
    const start = PUFF_SLOTS.smoke + PUFF_SLOTS.spray + PUFF_SLOTS.exhaust;
    const origin = mesh.geometry.getAttribute('origin'), road = mesh.geometry.getAttribute('sprayRoad');
    const birth = mesh.geometry.getAttribute('particleBirth');
    for (let i = 0; i <= fps / 2; ++i) {
      for (const tyre of car.rearTyres) { tyre.z = i * car.speed / fps; tyre.y = tyre.z * car.grade; }
      effects.update([car], i / fps, true, false, 1);
    }
    const emitted = [];
    for (let slot = start; slot < birth.count; ++slot) {
      const time = birth.getX(slot);
      if (time < 0) continue;
      assert.ok(Math.abs(origin.getZ(slot) - time * car.speed) < 1e-5);
      assert.ok(Math.abs(origin.getY(slot) - (.1 + origin.getZ(slot) * car.grade)) < 1e-5);
      assert.ok(Math.abs(road.getX(slot) - car.grade) < 1e-6);
      assert.equal(road.getY(slot), car.speed);
      emitted.push(time);
    }
    assert.equal(emitted.length, 24);
    assert.ok(drops.visible);
    effects.update([car], .1, true, true, 1);
    assert.equal(drops.visible, false);
    assert.equal(mesh.visible, false);
    assert.ok(birth.getX(start) < -PLUME.life, 'seek clears the wake');
    effects.dispose();
    rain.dispose();
    return emitted;
  };
  assert.deepEqual(run(20), run(120));
  assert.deepEqual(run(30), run(120));
});
