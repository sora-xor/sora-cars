import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import * as THREE from 'three';
import { createDrivingEffects, PUFF_SLOTS, SPRAY } from '../src/game/three/driving-effects';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { carsOptions } from '../src/game/three/real/car-layer';

const front = PUFF_SLOTS.smoke, rear = front + PUFF_SLOTS.spray + PUFF_SLOTS.exhaust;

function setup(t: TestContext) {
  const picture = getPicture(), plume = carsOptions.plume;
  setPicture('real');
  carsOptions.plume = 1;
  const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
  t.after(() => { effects.dispose(); setPicture(picture); carsOptions.plume = plume; });
  effects.setRealSpray(true, new THREE.Color(), .04);
  const mist = scene.getObjectByName('Tyre smoke in world space') as THREE.Mesh;
  const beads = scene.getObjectByName('Rear tyre droplets') as THREE.Mesh;
  const motion = mist.geometry.getAttribute('motion');
  assert.equal(motion, beads.geometry.getAttribute('motion'));
  // The two axles intentionally list their contact patches in opposite order.
  const car = {
    frontTyres: [new THREE.Vector3(.72, 0, 2.5), new THREE.Vector3(-.72, 0, 2.5)],
    rearTyres: [new THREE.Vector3(-.72, 0, 0), new THREE.Vector3(.72, 0, 0)],
    speed: 34, heading: 0, slip: 0, steer: 0, braking: false, visible: true,
  };
  return { effects, car, motion };
}

test('the outside shoulder throws a wider fan under braking, mirrored across opposite corners', t => {
  const { effects, car, motion } = setup(t);
  car.braking = true;
  for (const direction of [1, -1]) {
    effects.reset();
    car.steer = direction * .09;
    effects.update([car], 0, true, false);
    const outsideRear = rear + (direction > 0 ? 0 : 1), insideRear = rear + (direction > 0 ? 1 : 0);
    const outsideFront = front + (direction > 0 ? 1 : 0), insideFront = front + (direction > 0 ? 0 : 1);
    const pressure = (i: number) => Math.abs(motion.getY(i));
    assert.equal(effects.waterLoad(0)?.turn, direction);
    assert.ok(pressure(outsideFront) > pressure(outsideRear) && pressure(outsideRear) > 1);
    assert.ok(pressure(insideRear) > 0 && pressure(insideRear) < pressure(insideFront));
    assert.ok(-direction * motion.getX(outsideRear) > Math.abs(motion.getX(insideRear)));
    assert.ok(-direction * motion.getX(outsideFront) > Math.abs(motion.getX(insideFront)));
  }
});

test('load follows the travel direction through the yaw seam and settles at the same rate across frame cadences', t => {
  const { effects, car, motion } = setup(t);
  function run(frames: number) {
    effects.reset();
    for (let i = 0; i <= frames; ++i) {
      const time = 8 * SPRAY.interval * i / frames;
      // The car crosses +pi while countersteering. Its trajectory still
      // turns left even though the front wheels point to the right.
      car.heading = THREE.MathUtils.euclideanModulo(2 * Math.PI - .018 + time * .34, Math.PI * 2) - Math.PI;
      car.braking = i > 0;
      car.steer = i ? -.08 : 0;
      // Contact points are supplied in world space. Keep the outside
      // tyre on local -X even as the car faces back along world -Z.
      const sin = Math.sin(car.heading), cos = Math.cos(car.heading);
      for (let k = 0; k < 2; k++) {
        const x = k ? .72 : -.72;
        car.rearTyres[k]!.set(cos * x, 0, -car.speed * time - sin * x);
        car.frontTyres[1 - k]!.set(cos * x + sin * 2.5, 0, -car.speed * time - sin * x + cos * 2.5);
      }
      effects.update([car], time, true, false);
    }
    const load = effects.waterLoad(0)!;
    assert.ok(load.turn > .95 && load.turn < 1 && load.brake > .95 && load.brake < 1);
    const samples = Array.from({ length: 9 }, (_, i) => Math.abs(motion.getY(rear + i * 2)));
    assert.equal(samples[0], 1);
    assert.ok(samples[1]! > 1 && samples[1]! < samples[4]! && samples[4]! < samples[8]!);
    return samples;
  }
  assert.deepEqual(run(3), run(36), 'a frame spanning several releases preserves their individual load');
});

test('hard braking spreads the low sheet at the outside shoulder at the same speed and steering angle', t => {
  const { effects, car, motion } = setup(t);
  const release = 8 * SPRAY.interval;
  function run(fps: number, deceleration: number, direction = 1) {
    effects.reset();
    for (let i = 0; i <= .4 * fps; ++i) {
      const time = i / fps;
      car.braking = i > 0;
      car.steer = .09 * direction;
      car.heading = .33 * time * direction;
      car.speed = 34 + (release - time) * deceleration;
      const distance = (car.speed + .5 * deceleration * time) * time;
      for (const tyre of car.rearTyres) tyre.z = distance;
      for (const tyre of car.frontTyres) tyre.z = distance + 2.5;
      effects.update([car], time, true, false);
    }
    // Compare the local velocities of packets emitted exactly at 34 m/s.
    const heading = .33 * release * direction;
    const outward = (slot: number) => -direction * (Math.cos(heading) * motion.getX(slot) - Math.sin(heading) * motion.getZ(slot));
    const outerRear = rear + 16 + Number(direction < 0), outerFront = front + 16 + Number(direction > 0);
    const innerRear = rear + 16 + Number(direction > 0);
    return {
      hard: effects.waterLoad(0)!.hard,
      rearFan: outward(outerRear), frontFan: outward(outerFront), innerFan: -outward(innerRear),
      rearLoad: Math.abs(motion.getY(outerRear)), frontLoad: Math.abs(motion.getY(outerFront)),
    };
  }
  const gentle = run(30, 2), hard = run(30, 9);
  assert.equal(gentle.hard, 0);
  assert.equal(hard.hard, 1);
  assert.ok(hard.rearFan > gentle.rearFan + 1 && hard.frontFan > gentle.frontFan + 1);
  assert.ok(hard.rearLoad > gentle.rearLoad && hard.frontLoad - gentle.frontLoad > hard.rearLoad - gentle.rearLoad);
  assert.ok(hard.innerFan > 0 && hard.innerFan < hard.rearFan * .3);
  assert.deepEqual(run(60, 9), hard, 'launch angle and pressure are sampled at the release instant');
  assert.deepEqual(run(60, 9, -1), hard, 'the same corner mirrored loads the opposite side');
});

test('speed changes alone, collisions and cuts cannot start a hard braking jet', t => {
  const { effects, car } = setup(t);
  function advance(i: number, speed: number) {
    car.speed = speed;
    effects.update([car], i / 60, true, false);
    return effects.waterLoad(0)!.hard;
  }
  assert.equal(advance(0, 50), 0);
  assert.equal(advance(1, 49.8), 0);
  car.braking = true;
  assert.equal(advance(2, 44), 0, 'impact while brakes are lit');
  // Whole simulation ticks, with a display frame between each pair.
  for (let i = 3; i <= 26; i++) advance(i, 44 - Math.floor((i - 2) / 2) * .31);
  assert.ok(effects.waterLoad(0)!.hard > .95);
  car.braking = false;
  const release = advance(27, 40.28);
  assert.ok(release > .8, 'the water takes a moment to settle');
  assert.equal(advance(38, 40.28), 0);
  car.braking = true;
  for (const tyre of car.rearTyres) tyre.z += 100;
  assert.equal(advance(39, 40.1), 0);
  assert.equal(advance(40, 40.1), 0);
});

test('brake release leaves airborne water alone, and cuts, culling and picture switches clear the current load', t => {
  const { effects, car, motion } = setup(t);
  car.braking = true;
  effects.update([car], 0, true, false);
  const first = motion.getY(rear);
  car.braking = false;
  car.heading = car.slip = .2; // The body yaws without changing the direction of travel.
  effects.update([car], 0, true, false);
  assert.equal(effects.waterLoad(0)?.brake, 1);
  effects.update([car], .05, true, false);
  const load = effects.waterLoad(0)!;
  assert.ok(load.brake > 0 && load.brake < 1);
  assert.equal(load.turn, 0);
  assert.equal(motion.getY(rear), first);
  assert.ok(Math.abs(motion.getY(rear + 2)) > Math.abs(first));
  for (const tyre of car.rearTyres) tyre.z += 120;
  effects.update([car], .1, true, false);
  assert.equal(effects.waterLoad(0)?.brake, 0);
  effects.update([car], .15, true, true);
  assert.equal(effects.waterLoad(0), undefined);
  effects.update([car], .2, true, false);
  assert.ok(effects.waterLoad(0));
  setPicture('pixel');
  effects.setPainted(true, true);
  assert.equal(effects.waterLoad(0), undefined);
});
