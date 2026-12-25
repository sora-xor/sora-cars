import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { BODY_IDS } from '../src/game/car-builds';
import { CockpitCamera } from '../src/game/three/real/cockpit';
import { realFrame, type RealFrame } from '../src/game/three/real/frame';
import { createSprayContact } from '../src/game/three/real/spray-contact';

function pair() {
  const self = new THREE.Group(), leader = new THREE.Group();
  const view = new CockpitCamera();
  const frame: RealFrame = { ...realFrame, cars: [leader,self], playerSlot: 1, cockpit: view,
    view: 'cockpit', rain: 1, wetness: 1 };
  const motion = { speed: 31, slip: 0, braking: false, retired: false }, driver = { ...motion };
  const field = createSprayContact();
  leader.position.set(.4,0,6.2);
  const draw = (drop = 0, on = true) => {
    field.update(frame,[motion,driver],drop,on);
    return field.bands[0]!.w + field.bands[1]!.w;
  };
  return { field, draw, leader, self, view, frame, motion, driver };
}

test('the two wakes strike the lower glass, cross over during a pass and fade with height', () => {
  const { field, draw, leader, view } = pair();
  const [right,left] = field.bands;
  assert.equal(right.w + left.w,0);
  for (const body of BODY_IDS) {
    view.body = body;
    leader.position.x = .4;
    draw();
    assert.ok(right.w > left.w && right.w > .5,body);
    assert.ok(right.x < 0 && left.x > 0 && right.y > .17 && right.y < .31,body);
    const expected = right.clone();
    leader.position.x = -.4;
    draw();
    assert.ok(left.w > right.w && Math.abs(left.w - expected.w) < 1e-6,body);
    leader.position.x = 6;
    assert.equal(draw(),0,body);
  }
  leader.position.set(0,-3,6.2);
  assert.equal(draw(),0);
  leader.position.y = 4;
  assert.equal(draw(),0);
});

test('faster tyres throw a longer plume, but a driver dropping back cannot collect water travelling faster', () => {
  const { driver, motion, leader, draw, frame } = pair();
  const full = draw();
  motion.speed = 21;
  const slow = draw();
  assert.ok(slow > 0 && slow < .5 * full);
  leader.position.z = 19;
  assert.equal(draw(),0);
  motion.speed = driver.speed = 47;
  assert.ok(draw() > .2);
  leader.position.z = 6.2;
  driver.speed = 8;
  assert.equal(draw(),0);
  driver.speed = motion.speed = 31;
  frame.rain = 0;
  assert.ok(Math.abs(draw()/full - .12) < 1e-6);
  frame.wetness = .5;
  assert.equal(draw(),0);
});

test('contact follows actual axle spacing, slip, ride height and current pose after a cut', () => {
  const { leader, self, field, draw, frame, motion } = pair();
  const [band] = field.bands;
  const level = draw();
  const sheet = band.y;
  draw(-.05);
  assert.ok(band.y > sheet);
  leader.userData.rearTyreContacts = [[-.7,0,-1.5],[.7,0,-1.5]];
  draw();
  assert.ok(band.y < sheet);
  leader.userData.rearTyreContacts = [[-.7,0,-1.13],[.7,0,-1.13]];
  motion.slip = -.14;
  assert.ok(Math.abs(draw()-level) > .1);
  motion.slip = 0;
  frame.time += 3;
  frame.reset = true;
  self.position.set(200,8,-231);
  self.rotation.set(-.09,.82,.03);
  leader.quaternion.copy(self.quaternion);
  leader.position.applyQuaternion(self.quaternion).add(self.position);
  // matrixWorld still holds the old pose at this point in the live frame.
  assert.ok(Math.abs(draw()-level) < 1e-6);
  assert.ok(Math.abs(band.y-sheet) < 1e-6);
  assert.equal(field.bands[0],band);
});

test('no wake from behind, stationary or retired cars and no stale water after a camera switch', () => {
  const { draw, leader, field, motion, frame, view } = pair();
  assert.ok(draw() > 0);
  leader.position.z = -4;
  assert.equal(draw(),0);
  leader.position.z = 5;
  motion.speed = 0;
  assert.equal(draw(),0);
  motion.speed = 33;
  motion.retired = true;
  assert.equal(draw(),0);
  motion.retired = false;
  leader.visible = false;
  assert.equal(draw(),0);
  leader.visible = true;
  assert.ok(draw() > 0);
  assert.equal(draw(0,false),0);
  view.still = true;
  assert.equal(draw(),0);
  view.still = false;
  frame.view = 'chase';
  assert.equal(draw(),0);
  assert.ok(field.bands.every(b => b.z > 0 && b.w === 0));
});
