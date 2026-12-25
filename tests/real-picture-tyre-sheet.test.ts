import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import * as THREE from 'three';
import { createDrivingEffects, SPRAY } from '../src/game/three/driving-effects';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { carsOptions } from '../src/game/three/real/car-layer';
import { REAL_LATE_LAYER } from '../src/game/three/real/late';

function setup(t: TestContext) {
  const picture = getPicture(), plume = carsOptions.plume;
  setPicture('real');
  carsOptions.plume = 1;
  const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
  t.after(() => { effects.dispose(); setPicture(picture); carsOptions.plume = plume; });
  const rearTyres = [new THREE.Vector3(-.7, 0, 0), new THREE.Vector3(.7, 0, 0)];
  const frontTyres = [new THREE.Vector3(.71, .1, 2.5), new THREE.Vector3(-.71, .1, 2.5)];
  const car = { rearTyres, frontTyres, speed: 32, grade: .04, heading: 0, steer: .08, slip: 0, braking: true, visible: true };
  effects.setRealSpray(true, new THREE.Color(), .04);
  effects.update([car], 0, true, false);
  const sheet = scene.getObjectByName('Tyre contact sheets') as THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  return { car, effects, sheet, geometry: sheet.geometry };
}

function sample(geometry: THREE.InstancedBufferGeometry, name: 'pastContact' | 'pastOutlet', tyre: number, age: number) {
  const history = geometry.getAttribute(name);
  return new THREE.Vector4().fromArray(history.array, tyre * history.itemSize + age * 4);
}

test('contact spray follows the tread between mist births and preserves the wheel phase on a cut', t => {
  const { car, effects, sheet, geometry } = setup(t);
  assert.equal(sheet.layers.mask, 1 << REAL_LATE_LAYER);
  assert.equal(sheet.material.depthWrite, false);
  assert.equal(geometry.instanceCount, 4);
  const vertices = geometry.getAttribute('position');
  const indices = geometry.getIndex()!;
  assert.equal(Math.max(...indices.array), vertices.count - 1);
  assert.ok(vertices.getZ(indices.getX(0)) < 0, 'the reflection draws before the airborne streams');
  const contact = geometry.getAttribute('contact'), path = geometry.getAttribute('path');
  const phase = contact.getW(3), dt = SPRAY.interval / 3;
  for (const tyre of [...car.rearTyres, ...car.frontTyres]) tyre.add(new THREE.Vector3(.3, .02, .4));
  effects.update([car], dt, true, false);
  assert.equal(contact.getW(3), phase);
  assert.ok(Math.abs(contact.getY(3) - .12) < 1e-6 && Math.abs(contact.getZ(3) - 2.9) < 1e-6);
  assert.ok(Math.abs(path.getX(3) - .6) < 1e-6 && Math.abs(path.getY(3) - .8) < 1e-6);
  assert.ok(Math.abs(path.getW(3) - car.grade) < 1e-6);
  for (const tyre of [...car.rearTyres, ...car.frontTyres]) tyre.x += 50;
  effects.update([car], 2 * dt, true, false);
  assert.equal(path.getX(3), 0);
  assert.equal(path.getY(3), 1);
  assert.equal(contact.getW(3), phase);
  // All four samples start on the new road tangent, even when the cut
  // lands between two fixed launch times.
  for (let age = 0; age < 4; age++) {
    const launch = sample(geometry, 'pastContact', 3, age);
    assert.equal(launch.x, contact.getX(3));
    assert.ok(Math.abs(launch.y - contact.getY(3) - (launch.z - contact.getZ(3)) * car.grade) < 1e-6);
  }
});

test('steering reversal and brake release leave earlier pressure, heading and ejection velocity intact', t => {
  const { car, effects, geometry } = setup(t);
  const tyres = [...car.rearTyres, ...car.frontTyres];
  effects.reset();
  for (let i = 0; i <= 2; i++) {
    const time = i / 10;
    car.speed = 34 - 10 * time;
    car.heading = .4 * time;
    if (i) for (const tyre of tyres) tyre.z += .1 * (car.speed + .5);
    effects.update([car], time, true, false);
  }
  const flow = geometry.getAttribute('flow');
  const pressure = Math.abs(flow.getX(3)), fan = flow.getY(3);
  const z = geometry.getAttribute('contact').getZ(3);
  car.steer = -.19;
  car.heading = -.02;
  car.braking = false;
  for (const tyre of tyres) tyre.add(new THREE.Vector3(.32, 0, 1.57));
  effects.update([car], .25, true, false);
  // At 250 ms the 30 Hz front samples are at 233, 200, 167 and 133 ms.
  const earlier = sample(geometry, 'pastContact', 3, 1);
  const launch = sample(geometry, 'pastOutlet', 3, 1);
  assert.equal(earlier.z, z);
  assert.equal(earlier.w, pressure);
  assert.equal(launch.x, 0);
  assert.equal(launch.y, 32);
  assert.equal(launch.w, fan);
  assert.ok(Math.abs(flow.getX(3)) < pressure && flow.getY(3) < fan);
  assert.ok(sample(geometry, 'pastOutlet', 3, 0).x > 1);
});

test('both axles sample the same launch times at 10, 20, 30 and 120 Hz', t => {
  const { car, effects, geometry } = setup(t);
  car.steer = 0;
  car.braking = false;
  const tyres = [...car.rearTyres, ...car.frontTyres], start = tyres.map(p => p.clone());
  function drive(fps: number) {
    effects.reset();
    for (let i = 0; i <= .4 * fps; ++i) {
      const d = car.speed * i / fps;
      tyres.forEach((tyre, k) => tyre.set(start[k]!.x, start[k]!.y + d * car.grade, start[k]!.z + d));
      effects.update([car], i / fps, true, false);
    }
    const snapshots: number[] = [];
    for (const tyre of [0, 3]) for (let age = 0; age < 4; age++) {
      const launch = sample(geometry, 'pastContact', tyre, age);
      const stamp = .4 - age / (tyre === 0 ? 20 : 30);
      assert.ok(Math.abs(launch.z - start[tyre]!.z - car.speed * stamp) < 1e-6);
      snapshots.push(...launch.toArray(), ...sample(geometry, 'pastOutlet', tyre, age).toArray());
    }
    return snapshots;
  }
  const reference = drive(120);
  for (const fps of [10, 20, 30]) assert.deepEqual(drive(fps), reference);
});

test('on both locks the outside front shoulder fans out more under sustained deceleration', t => {
  const { car, effects, geometry } = setup(t);
  const flow = geometry.getAttribute('flow');
  function turn(direction: number, loss: number, fps: number) {
    effects.reset();
    for (let i = 0; i <= fps / 2; i++) {
      car.steer = direction * .08;
      car.heading = direction * .34 * i / fps;
      car.speed = 32 + loss * (.5 - i / fps);
      effects.update([car], i / fps, true, false);
    }
    const outer = direction > 0 ? 3 : 2, inner = 5 - outer;
    assert.equal(flow.getZ(outer), 1);
    assert.equal(Math.sign(flow.getX(outer)), -direction);
    assert.ok(flow.getW(outer) > flow.getW(inner));
    return flow.getY(outer);
  }
  const hard = turn(1, 9, 30);
  assert.ok(hard > turn(1, 0, 30));
  assert.equal(hard, turn(-1, 9, 120));
});

test('contact geometry is bounded and drops stale emitters on dry roads, pause toggles, distance and resets', t => {
  const { car, effects, sheet, geometry } = setup(t);
  effects.update(Array(16).fill(car), .1, true, false);
  assert.equal(geometry.instanceCount, 32);
  effects.update([car], .2, true, false);
  effects.update([car], .2, true, false);
  assert.equal(geometry.instanceCount, 4);
  effects.update([car], .2, true, true);
  assert.equal(sheet.visible, false);
  effects.update([car], .2, true, false);
  assert.equal(sheet.visible, true);
  assert.equal(geometry.instanceCount, 4);
  effects.update([car], .3, true, false, 1, { x: 42, z: 0 });
  assert.equal(geometry.instanceCount, 0);
  // Still in range of distant mist. A wheel returning to the nearer
  // sheet's range must not resurrect its last visible fan.
  car.steer = -.2;
  effects.update([car], .315, true, false);
  assert.equal(sample(geometry, 'pastOutlet', 3, 3).w, geometry.getAttribute('flow').getY(3));
  effects.update([car], .4, false, false);
  assert.equal(sheet.visible, false);
  effects.update([car], .5, true, false);
  assert.equal(sheet.visible, true);
  effects.reset();
  assert.equal(geometry.instanceCount, 0);
  assert.equal(sheet.visible, false);
  car.steer = 0;
  car.braking = false;
  effects.update([car], .501, true, false);
  assert.equal(sample(geometry, 'pastContact', 3, 3).w, 1);
  setPicture('pixel');
  effects.setPainted(true, true);
  effects.update([car], .6, true, false);
  assert.equal(sheet.visible, false);
});
