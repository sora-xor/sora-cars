import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createDrivingEffects, PUFF_SLOTS, SMOKE, SPRAY, SPRAY_DAY_TAIL } from '../src/game/three/driving-effects';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { FRONT_SPRAY } from '../src/game/three/real/tyre-droplets';

test('front spray follows the steered wheel without evicting the rear wake or leaking into Pixel', t => {
  const before = getPicture();
  setPicture('real');
  const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
  t.after(() => { effects.dispose(); setPicture(before); });
  const mesh = scene.getObjectByName('Tyre smoke in world space') as THREE.Mesh;
  const birth = mesh.geometry.getAttribute('particleBirth'), motion = mesh.geometry.getAttribute('motion');
  const road = mesh.geometry.getAttribute('sprayRoad'), origin = mesh.geometry.getAttribute('origin');
  const rear = PUFF_SLOTS.smoke + PUFF_SLOTS.spray + PUFF_SLOTS.exhaust, front = PUFF_SLOTS.smoke;
  const car = {
    frontTyres: [new THREE.Vector3(-.72, .14, 1.4), new THREE.Vector3(.72, .14, 1.4)],
    rearTyres: [new THREE.Vector3(-.69, -.11, -1.1), new THREE.Vector3(.69, -.11, -1.1)],
    steer: 0, heading: 0, grade: .1, speed: 32, slip: 0, braking: false, visible: true,
  };
  effects.setRealSpray(true, new THREE.Color(), .04);
  effects.update([car], 0, true, false);
  assert.ok(motion.getW(front) < FRONT_SPRAY.seed && motion.getW(rear) > FRONT_SPRAY.seed);
  assert.ok(motion.getX(front) < 0 && motion.getX(front + 1) > 0);
  assert.ok(Math.abs(origin.getZ(front) - 1.4) < 1e-6 && Math.abs(origin.getZ(rear) + 1.1) < 1e-6);
  car.steer = .16;
  for (const tyre of [...car.frontTyres, ...car.rearTyres]) { tyre.z += 1.6; tyre.y += .16; }
  effects.update([car], .05, true, false);
  assert.ok(motion.getX(front + 2) < motion.getX(front));
  assert.equal(motion.getX(rear + 2), motion.getX(rear));
  assert.equal(birth.getX(front + 2), birth.getX(rear + 2));
  assert.ok(Math.abs(origin.getZ(front + 2) - (1.4 + SPRAY.interval * 32)) < 1e-5);
  assert.ok(Math.abs(road.getX(front + 2) - .1) < 1e-6);
  assert.ok(PUFF_SLOTS.spray * SPRAY.interval / (8 * 2) >= FRONT_SPRAY.life);
  setPicture('pixel');
  effects.setPainted(true, true);
  assert.equal(birth.getX(front + 2), -100);
});

test('the brake lamps colour the mist at night and only warm it by day', t => {
  const picture = getPicture();
  setPicture('real');
  t.after(() => setPicture(picture));
  const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
  t.after(() => effects.dispose());
  const mist = scene.getObjectByName('Tyre smoke in world space') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  const tail = (level: number) => {
    effects.setRealSpray(true, new THREE.Color().setRGB(level, level, level), .04);
    return (mist.material.uniforms.sprayLight!.value as THREE.Vector4).w;
  };
  assert.equal(tail(.05), .04, 'all of it at night');
  assert.ok(Math.abs(tail(.55) - .04 * SPRAY_DAY_TAIL) < 1e-9);
  assert.ok(tail(.25) < tail(.1) && tail(.25) > tail(.5), 'and it fades with the dawn');
});

test('sliding tyre tracks carry their own travel direction independently of the outward spray', t => {
  const picture = getPicture();
  setPicture('real');
  t.after(() => setPicture(picture));
  const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
  t.after(() => effects.dispose());
  const tyres = [new THREE.Vector3(-.7,0,0),new THREE.Vector3(.7,0,0)];
  const car = { rearTyres: tyres, heading: 0, speed: 35, slip: .3, braking: false, visible: true };
  const mist = scene.getObjectByName('Tyre smoke in world space') as THREE.Mesh;
  const road = mist.geometry.getAttribute('sprayRoad'), fan = mist.geometry.getAttribute('motion');
  const start = PUFF_SLOTS.smoke + PUFF_SLOTS.spray + PUFF_SLOTS.exhaust;
  effects.setRealSpray(true, new THREE.Color(), 1);
  effects.update([car], 0, true, false);
  const dt = 1.2 * SPRAY.interval;
  for (const tyre of tyres) tyre.addScaledVector(new THREE.Vector3(.6,0,.8), car.speed * dt);
  effects.update([car], dt, true, false);
  for (let i = start; i < start + 2; i++) {
    assert.equal(road.getZ(i), 0);
    assert.equal(road.getW(i), 1);
    assert.ok(Math.abs(road.getZ(i+2) - .6) < 1e-6);
    assert.ok(Math.abs(road.getW(i+2) - .8) < 1e-6);
  }
  assert.ok(fan.getX(start+2) < 0 && fan.getX(start+3) > 0);
  // A camera cut or teleport must not supply a false cross-track direction.
  for (const tyre of tyres) tyre.x -= 100;
  effects.update([car], 2 * dt, true, false);
  assert.equal(road.getZ(start+4), 0);
  assert.equal(road.getW(start+4), 1);
});

for (const picture of ['pixel', 'real'] as const) test(`skid marks and smoke upload all changed data across skipped draws, ring wraps and seeks (${picture})`, t => {
  const before = getPicture();
  setPicture(picture);
  t.after(() => setPicture(before));
  const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
  const marks = scene.getObjectByName('World-space tyre rubber') as THREE.Mesh;
  const smoke = scene.getObjectByName('Tyre smoke in world space') as THREE.Mesh;
  const birth = marks.geometry.getAttribute('birth') as THREE.BufferAttribute;
  const attributes = [marks, smoke].flatMap(mesh => Object.values(mesh.geometry.attributes))
    .filter((attribute): attribute is THREE.BufferAttribute => attribute instanceof THREE.BufferAttribute && attribute.usage === THREE.DynamicDrawUsage);
  const gpu = attributes.map(attribute => ({ array: new Float32Array(attribute.array), version: attribute.version }));
  const cars = Array.from({ length: 8 }, () => ({ rearTyres: [new THREE.Vector3(), new THREE.Vector3()],
    heading: 0, speed: 25, slip: .2, braking: false, visible: true }));
  const draw = (time: number) => {
    let uploaded = 0;
    attributes.forEach((attribute, i) => {
      const stored = gpu[i]!;
      if (stored.version !== attribute.version) {
        const source = attribute.array as Float32Array;
        for (const { start, count } of attribute.updateRanges) {
          stored.array.set(source.subarray(start, start + count), start);
          uploaded += count;
        }
        stored.version = attribute.version;
        attribute.clearUpdateRanges();
      }
      assert.deepEqual(stored.array, attribute.array);
    });
    // The draw range must include every unexpired mark whether the oldest mark is before or after the ring's end.
    const { start, count } = marks.geometry.drawRange;
    for (let vertex = 0; vertex < birth.count; vertex += 6) {
      if (birth.getX(vertex) >= 0 && Math.fround(time) - birth.getX(vertex) < 9) {
        assert.ok(vertex >= start && vertex + 6 <= start + count);
      }
    }
    return uploaded;
  };
  const step = (time: number, position: number) => {
    for (const car of cars) for (const [side, tyre] of car.rearTyres.entries()) tyre.set(side, 0, position);
    effects.update(cars, time, false, false);
  };
  step(0, 0); draw(0);
  step(.03, 1);
  assert.equal(draw(.03), 16 * 6 * (picture === 'real' ? 5 : 4), 'only the new tyre mark components transfer');
  for (let frame = 2; frame < 420; frame++) {
    const time = frame / 30;
    step(time, frame);
    if (frame % 23 === 0) draw(time);
  }
  for (const car of cars) car.slip = 0;
  for (let frame = 420; frame < 710; frame++) step(frame / 30, frame);
  draw(709 / 30);
  assert.equal(marks.geometry.drawRange.count, 0, 'fully faded marks leave the draw');
  for (const car of cars) car.slip = .2;
  step(1, 0); step(1.1, 1); draw(1.1);
  assert.equal(marks.geometry.drawRange.count, 16 * 6);
  effects.dispose();
});

test('a tyre sliding on a dry road leaves one evenly spaced trail of smoke at any frame rate', t => {
  const picture = getPicture();
  setPicture('real');
  t.after(() => setPicture(picture));
  const start = PUFF_SLOTS.smoke + PUFF_SLOTS.spray + PUFF_SLOTS.exhaust;
  const trail = (rate: number, wet = false) => {
    const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
    t.after(() => effects.dispose());
    const tyres = [new THREE.Vector3(-.7, 0, 0), new THREE.Vector3(.7, 0, 0)];
    const car = { rearTyres: tyres, heading: 0, speed: 30, slip: .3, braking: false, visible: true };
    const mesh = scene.getObjectByName('Tyre smoke in world space') as THREE.Mesh;
    const birth = mesh.geometry.getAttribute('particleBirth'), motion = mesh.geometry.getAttribute('motion'), origin = mesh.geometry.getAttribute('origin');
    effects.setRealSpray(true, new THREE.Color(), 1);
    for (let f = 0; f <= rate / 2; f++) {
      for (const tyre of tyres) tyre.z = 30 * f / rate;
      effects.update([car], f / rate, wet, false, wet ? 1 : 0);
    }
    const left: { z: number; seed: number }[] = [];
    for (let i = start; i < start + PUFF_SLOTS.plume; i++) if (birth.getX(i) >= 0 && motion.getW(i) < SMOKE.seed && origin.getX(i) < 0) left.push({ z: origin.getZ(i), seed: motion.getW(i) });
    const soft = Array.from({ length: PUFF_SLOTS.smoke }, (_, i) => birth.getX(i)).filter(b => b >= 0).length;
    return { left, soft };
  };
  for (const rate of [30, 60, 144]) {
    const { left, soft } = trail(rate);
    assert.equal(soft, 0, 'no separate balls beside the trail');
    assert.ok(Math.abs(left.length - .5 / SMOKE.interval) <= 1.5, `${rate} Hz leaves ${left.length}`);
    for (let i = 2; i < left.length; i++) assert.ok(Math.abs(left[i]!.z - left[i - 1]!.z - 30 * SMOKE.interval) < .02, `${rate} Hz: a gap at ${i}`);
  }
  assert.equal(trail(60, true).left.length, 0, 'a wet road throws water, not smoke');
  assert.ok(PUFF_SLOTS.plume * SMOKE.interval / (2 * SMOKE.life) >= 3, 'three cars can slide at once');
});

test('a skid mark builds up, joins without a step and has no square ends', t => {
  const picture = getPicture();
  setPicture('real');
  t.after(() => setPicture(picture));
  const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
  t.after(() => effects.dispose());
  const tyre = new THREE.Vector3(), car = { rearTyres: [tyre], heading: 0, speed: 30, slip: .3, braking: false, visible: true };
  for (let f = 0; f <= 40; f++) { tyre.z = f / 2; effects.update([car], f / 60, false, true); }
  const marks = scene.getObjectByName('World-space tyre rubber') as THREE.Mesh, heat = marks.geometry.getAttribute('heat');
  const trailing = (q: number) => heat.getX(q * 6), leading = (q: number) => heat.getX(q * 6 + 1);
  assert.equal(trailing(0), 0, 'it starts bare');
  assert.equal(leading(39), 0, 'and ends bare');
  for (let q = 1; q < 40; q++) {
    assert.equal(leading(q - 1), trailing(q), `one level where stretch ${q} joins`);
    assert.ok(trailing(q) >= trailing(q - 1));
  }
  assert.ok(trailing(30) > .99);
});

test('a soaked road takes no rubber in the real picture, even once the rain has stopped', t => {
  const picture = getPicture();
  setPicture('real');
  t.after(() => setPicture(picture));
  const marked = (wetness: number) => {
    const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
    const tyre = new THREE.Vector3(), car = { rearTyres: [tyre], heading: 0, speed: 30, slip: .3, braking: false, visible: true };
    for (let f = 0; f <= 20; f++) { tyre.z = f / 2; effects.update([car], f / 60, false, true, wetness); }
    const count = (scene.getObjectByName('World-space tyre rubber') as THREE.Mesh).geometry.drawRange.count;
    effects.dispose();
    return count;
  };
  assert.equal(marked(0), 20 * 6);
  assert.equal(marked(1), 0);
});
