import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { broadcastCabin, hullRadius, silkEnvelope } from '../src/game/three/real/airship';
import { hairpinCorrection, pagodaApproach, streetLens } from '../src/game/three/real/chase';
import { publishRealFrame, realFrame, releaseRealFrame } from '../src/game/three/real/frame';
import { outputFragment } from '../src/game/three/real/pipeline-glsl';

test('the airship has a closed envelope, room for both roundels and a distinct row of cabin windows', () => {
  const hull = silkEnvelope(), { body, windows } = broadcastCabin();
  try {
    const p = hull.getAttribute('position'), c = hull.getAttribute('color');
    assert.equal(c.count, p.count);
    assert.ok(hull.getIndex()!.count < 20000);
    const ring = hull.parameters.points.length;
    for (let i = 0; i < ring; i++) {
      const start = new THREE.Vector3().fromBufferAttribute(p, i);
      const end = new THREE.Vector3().fromBufferAttribute(p, i + p.count - ring);
      assert.ok(start.distanceTo(end) < 1e-4);
    }
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getZ(i), p.getY(i));
      assert.ok(r <= hullRadius(p.getX(i)) + 1e-4);
      if (Math.abs(p.getX(i)) < 5.45) assert.ok(r > 7);
    }
    body.computeBoundingBox(); windows.computeBoundingBox();
    assert.ok(body.boundingBox!.max.y > -hullRadius(1));
    assert.ok(body.boundingBox!.min.y < windows.boundingBox!.min.y);
    assert.ok(windows.boundingBox!.max.z > 1.52 && windows.boundingBox!.min.z < -1.52);
    assert.equal(windows.getIndex()!.count, 5 * 36);
  } finally { hull.dispose(); body.dispose(); windows.dispose(); }
});

test('the chase camera eases inside either rail without a jump on a hairpin', () => {
  for (const width of [3.4, 4, 5.3]) {
    let last = 0;
    for (let x = 0; x <= 12; x += .02) {
      const eye = x + hairpinCorrection(x, width);
      assert.ok(Math.abs(eye + (-x + hairpinCorrection(-x, width))) < 1e-8);
      if (x < width - 1.65) assert.equal(eye, x);
      assert.ok(eye >= last - 1e-9 && eye - last < .020001);
      assert.ok(eye < width - .6);
      last = eye;
    }
  }
});

test('the Kyoto lens keeps both galleries in view as speed and heading change', () => {
  for (const speed of [0, .5, 1]) {
    const straight = streetLens(speed, 0, 0, 0, 'kyoto-1986');
    const projected = 1.74 / ((straight.distance - 2) * 2 * Math.tan(straight.fov * Math.PI / 360) * 16 / 9);
    assert.ok(projected > .13 && projected < .18);
    assert.ok(straight.shoulder < streetLens(speed, 0, 0).shoulder);
    for (const angle of [.04, .55, 1.4]) {
      const left = streetLens(speed, angle, 0, 3, 'kyoto-1986');
      const right = streetLens(speed, 2 * Math.PI - angle, 0, -3, 'kyoto-1986');
      assert.ok(Math.abs(left.turn + right.turn) < 1e-12 && left.turn < .8);
      assert.ok(left.follow > 0 && left.aim > 0);
    }
  }
});

test('Street framing follows the bend continuously and opens on the pond without a snap', () => {
  for (const speed of [0, .5, 1]) {
    for (const angle of [0, .35, -.35, 1, -1]) {
      const a = streetLens(speed, angle, 0), b = streetLens(speed, angle + 2 * Math.PI, 0);
      assert.ok(Math.abs(a.turn - b.turn) < 1e-12);
      assert.ok(Math.abs(a.turn) < 1.1);
      // The coupe's rear bumper on a level road, between boost events.
      const projected = 1.74 / ((a.distance - 2) * 2 * Math.tan(a.fov * Math.PI / 360) * 16 / 9);
      assert.ok(projected > .13 && projected < .18);
    }
    const pond = streetLens(speed, 0, 1), standard = streetLens(speed, 0, 0);
    assert.ok(pond.shoulder < standard.shoulder && pond.fov > standard.fov);
    for (let p = 924; p < 1301; p++) {
      const a = streetLens(speed, 0, pagodaApproach(p)), b = streetLens(speed, 0, pagodaApproach(p + 1));
      assert.ok(Math.abs(a.pan - b.pan) < .04 && Math.abs(a.fov - b.fov) < .04);
    }
  }
});

test('the Tokyo chase shows both pavements without losing the player at speed', () => {
  for (const speed of [0, .25, .5, .75, 1]) {
    const narrow = streetLens(speed, 0, 0);
    const city = streetLens(speed, 0, 0, 0, 'tokyo-1986');
    const visibleWidth = (lens: typeof city, ahead: number) =>
      (lens.distance + ahead) * 2 * Math.tan(lens.fov * Math.PI / 360) * 16 / 9;
    assert.ok(visibleWidth(city, 10) > 1.06 * visibleWidth(narrow, 10));
    const width = 1.74 / visibleWidth(city, -2);
    assert.ok(width > .13 && width < .17);
    assert.ok(city.height > narrow.height && city.tilt < 0);
    assert.equal(narrow.tilt, 0);
  }
});

test('on either outside lane the wide chase keeps the bumper near centre as the rail closes in', () => {
  for (const lateral of [-3.4, 3.4]) {
    const lens = streetLens(0, 0, 0, lateral);
    // When the rail limits shoulder travel to zero, the camera looks 19 m ahead.
    const camera = lateral * (.9 + lens.follow);
    const target = lateral * (.5 + lens.aim);
    const pan = Math.atan2(target - camera, lens.distance + 19);
    const bumper = Math.atan2(lateral - camera, lens.distance - 2);
    const displacement = Math.tan(bumper - pan) / (2 * Math.tan(lens.fov * Math.PI / 360) * 16 / 9);
    assert.ok(Math.abs(displacement) < .03);
    assert.ok(Math.abs(camera) < Math.abs(lateral));
    assert.deepEqual(streetLens(0, 0, 1, lateral), streetLens(0, 0, 1));
  }
  assert.deepEqual(streetLens(.8, .3, 0, 1.5), streetLens(.8, .3, 0));
});

test('the world owns the sky and the grade drops previous route information between races', () => {
  const camera = new THREE.PerspectiveCamera();
  const frame = { camera, view: 'chase' as const, time: 1, cars: [], playerSlot: 0, rain: 0, wetness: 0, night: 0, reset: true };
  try {
    publishRealFrame({ ...frame, route: 'tokyo-1986', daylight: .55, openRoad: .4 }, [], new THREE.Color(), 0);
    assert.equal(realFrame.daylight, .55);
    assert.equal(realFrame.route, 'tokyo-1986');
    publishRealFrame(frame, [], new THREE.Color(), 0);
    assert.equal(realFrame.route, undefined);
    assert.equal(realFrame.daylight, undefined);
    assert.equal(realFrame.openRoad, 0);
    assert.doesNotMatch(outputFragment(''), /cloudPrint|eveningLight/);
  } finally { releaseRealFrame(camera); }
  assert.equal(realFrame.camera, null);
});
