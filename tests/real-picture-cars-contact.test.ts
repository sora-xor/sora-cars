import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { chaseOpacity } from '../src/game/three/real/chase';
import { CarContactShadows, contactGlossAt, contactShadowAt, DEFAULT_SHADOW_SHAPE, measureShadowShape, mirroredShare, pavementCast, WET_MIRROR, wetMirrorAt } from '../src/game/three/real/car-shadows';

test('the tread lies flat on the road, with a narrow shadow beyond each shoulder', () => {
  const car = { ...DEFAULT_SHADOW_SHAPE, frontX: .72, rearX: .69 };
  for (const side of [-1, 1]) for (const [x, z] of [[car.frontX, car.frontZ], [car.rearX, car.rearZ]]) {
    const mask = (offset: number) => contactGlossAt(side * (x + offset), z + .075, 1, car);
    assert.equal(mask(.075), 1, 'no lamp glint under compressed tread');
    assert.ok(mask(.15) > mask(.25) && mask(.25) > 0, 'a soft shadow outside the contact patch');
    assert.equal(mask(.31), 0, 'the wet road beyond the tyre keeps the full reflection');
  }
  const bike = { ...car, frontX: 0, rearX: 0, halfWidth: .15 };
  assert.equal(contactGlossAt(.19, bike.rearZ, 1, bike), 0, 'narrow rubber on the step-through');
});

test('the overhang admits more skylight between the wheels than along the lower sills', () => {
  const car = DEFAULT_SHADOW_SHAPE;
  for (const z of [car.rear + .25, car.front - .25]) {
    assert.ok(contactShadowAt(0, z) < contactShadowAt(.47, z));
    assert.ok(contactShadowAt(0, z) < contactShadowAt(0, 0));
  }
});

test('the reflected tail lamp clears the rear tyre before reaching full intensity', async () => {
  const { realStreakRise } = await import('../src/game/three/tail-streaks');
  const car = DEFAULT_SHADOW_SHAPE;
  const rearOfTyre = car.rear - (car.rearZ - .30);
  assert.equal(realStreakRise(rearOfTyre), 0);
  assert.ok(realStreakRise(rearOfTyre + .2) > 0);
  assert.equal(realStreakRise(0), 1);
});

test('a passing car releases its road shadow and wet gloss together as it clears the chase camera', () => {
  const follower = new THREE.Group(), parked = new THREE.Group(), shadows = new CarContactShadows(2);
  try {
    const weights = shadows.mesh.geometry.getAttribute('shadowOpacity') as THREE.InstancedBufferAttribute;
    const material = shadows.mesh.material as THREE.ShaderMaterial;
    assert.match(material.vertexShader, /vShadowOpacity = shadowOpacity;/);
    assert.match(material.fragmentShader, /gl_FragColor = vShadowOpacity \* vec4\(occlusion .* shade, gloss\);/);
    const cars = [follower, parked];
    follower.userData.chaseOpacity = chaseOpacity(-1.8, 0, 0);
    shadows.update(cars);
    assert.equal(shadows.mesh.count, 2);
    assert.equal(weights.getX(0), .5);
    assert.equal(weights.getX(1), 1);
    const version = weights.version;
    follower.userData.chaseOpacity = chaseOpacity(-4, 0, 0);
    shadows.update(cars);
    assert.equal(shadows.mesh.count, 1);
    assert.equal(weights.getX(0), 1, 'the parked car inherits the slot at full strength');
    assert.ok(weights.version > version, 'the new weights upload with the new poses');
    follower.userData.chaseOpacity = chaseOpacity(-4, 2.5, 0);
    shadows.update(cars);
    assert.equal(shadows.mesh.count, 2);
    assert.equal(weights.getX(0), 1, 'the adjacent lane stays grounded');
  } finally { shadows.dispose(); }
});

test('moving shadows update only pose and light until a fade or a slot change', () => {
  const cars = Array.from({length:8}, (_,i) => {
    const car = new THREE.Group();
    const track = .6+i/100;
    car.userData.tyreContacts = [[track,0,1],[-track,0,1],[.6,0,-1],[-.6,0,-1]];
    return car;
  });
  const shadows = new CarContactShadows();
  const attrs = ['shadowTyres','shadowBody','shadowTaper','shadowOpacity','shadowCast'].map(
    name=>shadows.mesh.geometry.getAttribute(name) as THREE.InstancedBufferAttribute);
  const versions = () => [...attrs.map(attr=>attr.version),shadows.mesh.instanceMatrix.version];
  try {
    shadows.update(cars);
    assert.deepEqual(versions(),[1,1,1,1,1,1]);
    for (const car of cars) car.matrixWorld.makeTranslation(1,2,3);
    shadows.update(cars);
    assert.deepEqual(versions(),[1,1,1,1,2,2]);
    cars[0]!.userData.chaseOpacity = .3;
    shadows.update(cars);
    assert.deepEqual(versions(),[1,1,1,2,3,3]);
    shadows.update(cars);
    assert.deepEqual(versions(),[1,1,1,2,4,4]);
    cars[0]!.visible = false;
    shadows.update(cars);
    assert.deepEqual(versions(),[2,2,2,3,5,5]);
    assert.equal(attrs[0]!.getX(0),Math.fround(.61));
  } finally { shadows.dispose(); }
});

test('the shadow follows the actual tyre plane on a pitched approach, without a world-space lift', () => {
  const car = new THREE.Group(), shadows = new CarContactShadows(1);
  try {
    car.position.set(5, 1.5, -7);
    car.rotation.set(.13, 1.1, 0, 'YXZ');
    car.updateMatrixWorld();
    shadows.update([car]);
    const pose = new THREE.Matrix4();
    shadows.mesh.getMatrixAt(0, pose);
    const { rearX, rearZ } = DEFAULT_SHADOW_SHAPE;
    for (const x of [-rearX, rearX]) {
      const tyre = new THREE.Vector3(x, 0, rearZ);
      const shadow = tyre.clone().applyMatrix4(pose);
      assert.ok(shadow.distanceTo(tyre.applyMatrix4(car.matrixWorld)) < 1e-6);
    }
  } finally { shadows.dispose(); }
});

test('a low bumper view catches the reflected rubber below each sill, with open road beside the tread', () => {
  const car = DEFAULT_SHADOW_SHAPE;
  for (const side of [-1, 1]) for (const [tx, tz] of [[car.frontX, car.frontZ], [car.rearX, car.rearZ]] as const) {
    const eye = { x: -2 * side, y: .88, z: Math.sign(tz) * 12 };
    // Reflect a point 10 cm above the patch. By the time the ray rises
    // to sill height it has already passed out the far side of the car.
    const fraction = .1 / (eye.y + .1);
    const x = THREE.MathUtils.lerp(side * tx, eye.x, fraction), z = THREE.MathUtils.lerp(tz, eye.z, fraction);
    const wet = wetMirrorAt(x, z, eye, 1, car);
    assert.ok(wet > .65 && wet < 1);
    assert.equal(wetMirrorAt(x, z, eye, 0, car), 0);
    assert.equal(wetMirrorAt(x, z, eye, .5, car), wet * .5);
    assert.equal(wetMirrorAt(x + side * .13, z, eye, 1, car), 0);
    assert.equal(wetMirrorAt(x, z, eye, 1, { ...car, frontX: .36, rearX: .36 }), 0);
  }
});

test('the car hides what the wet film mirrors, not the light the stones scatter', () => {
  assert.ok(mirroredShare(.05) > .9, 'along the road the film returns nearly all of it');
  assert.ok(mirroredShare(1) < .3, 'looking down most of it comes from the stones');
  let last = 1;
  for (let up = 0; up <= 1; up += .05) { const share = mirroredShare(up); assert.ok(share > 0 && share <= last); last = share; }
  // The same mirrored body from a low and from a high camera: the higher one sees more of the road beside it.
  const low = wetMirrorAt(0, -2.3, { x: 0, y: .4, z: -4.5 }), high = wetMirrorAt(0, -2.3, { x: 0, y: 2.4, z: -4.5 });
  assert.ok(low > .5 && high > 0 && high < .75 * low, `${low} ${high}`);
});

test('a wet sill seen edge on softens as the tyre leaves the camera line', () => {
  const across = (x: number) => wetMirrorAt(x, -3.2, { x, y: 2.25, z: -8.5 });
  const outer = WET_MIRROR.halfWidth;
  const inside = across(outer - .13), edge = across(outer - .04);
  assert.ok(inside > .35 && edge > 0 && edge < inside * .6);
  assert.equal(across(outer + .01), 0);
});

test('a wet road returns the street above the bonnet and boot while the roof follows the fitted glazing', () => {
  const car = new THREE.Group(), shadows = new CarContactShadows(1);
  const shell = new THREE.Mesh(new THREE.BoxGeometry(1.64, 1.1, 4.2), new THREE.MeshBasicMaterial());
  const windows = new THREE.Mesh(new THREE.BoxGeometry(1.14, .4, 1.1), new THREE.MeshBasicMaterial({ name: 'Windows' }));
  try {
    shell.position.y = .75;
    windows.position.set(0, 1.045, -.35);
    car.add(shell, windows);
    car.position.set(16, 4, -8); car.rotation.set(.11, .97, -.06);
    car.updateMatrixWorld();
    const shape = measureShadowShape(car);
    assert.ok(shape.taper);
    assert.ok(Math.abs(shape.taper.w - 1.3) < 1e-6);
    assert.ok(shape.taper.z > shape.taper.y && shape.taper.x > 0);
    for (const sign of [-1, 1]) {
      const eye = { x: 0, y: 2.2, z: sign * 8 };
      assert.ok(wetMirrorAt(0, sign * 4, eye, 1, DEFAULT_SHADOW_SHAPE) > .4);
      assert.equal(wetMirrorAt(0, sign * 4, eye, 1, shape), 0);
      assert.ok(wetMirrorAt(0, sign * 2.7, eye, 1, shape) > .6);
    }
    // The hatch reaches farther towards a rear chase view than the bonnet
    // does towards the same camera at the front.
    assert.ok(wetMirrorAt(0, -3.65, { x: 0, y: 2.2, z: -8 }, 1, shape) > 0);
    assert.equal(wetMirrorAt(0, 3.65, { x: 0, y: 2.2, z: 8 }, 1, shape), 0);
    shadows.update([car]);
    const taper = shadows.mesh.geometry.getAttribute('shadowTaper');
    const uploaded = new THREE.Vector4(taper.getX(0), taper.getY(0), taper.getZ(0), taper.getW(0));
    assert.ok(uploaded.sub(shape.taper).length() < 1e-5);
  } finally {
    shadows.dispose(); shell.geometry.dispose(); windows.geometry.dispose();
    shell.material.dispose(); windows.material.dispose();
  }
});

test('a low sun casts away from the light in the car’s road plane, fading in shade and at distance', () => {
  const frame = { camera: new THREE.PerspectiveCamera(), lamps: [], night: 0 };
  const key = { colour: new THREE.Color(), intensity: 1.7, direction: new THREE.Vector3(-.49, .17, .86).normalize() };
  const pose = new THREE.Matrix4(), cast = new THREE.Vector4();
  pavementCast(cast, pose, 1.3, frame, { key, cloud: 0 });
  assert.ok(cast.x > 1 && cast.y < -3 && cast.z > .3 && cast.w === 1);
  const flat = cast.clone();
  pose.makeRotationY(Math.PI / 2);
  pavementCast(cast, pose, 1.3, frame, { key, cloud: 0 });
  assert.ok(Math.abs(cast.x + flat.y) < 1e-6 && Math.abs(cast.y - flat.x) < 1e-6);
  pose.makeRotationX(.29);
  pavementCast(cast, pose, 1.3, frame, { key, cloud: 0 });
  assert.ok(cast.length() < flat.length(), 'an upslope toward the light shortens the projection');
  pavementCast(cast, pose.identity(), 1.3, frame, { key, cloud: 1 });
  assert.equal(cast.z, 0);
  frame.camera.position.z = -70;
  pavementCast(cast, pose, 1.3, frame, { key, cloud: 0 });
  assert.equal(cast.z, 0);
});

test('the low sun on the pass projects the roof across the road with a bounded reach', () => {
  const frame = { camera: new THREE.PerspectiveCamera(), lamps: [], night: 0 };
  const key = { colour: new THREE.Color(), intensity: 1.7, direction: new THREE.Vector3(0,.16,1).normalize() };
  const pose = new THREE.Matrix4(), pass = new THREE.Vector4(), ordinary = new THREE.Vector4();
  const project = (cloud: number) => {
    pavementCast(pass, pose, 1.3, { ...frame, courseStyle: 2 }, { key, cloud });
    pavementCast(ordinary, pose, 1.3, frame, { key, cloud });
  };
  project(0);
  assert.ok(-pass.y > 6.8 && -pass.y < 7.1 && pass.z > ordinary.z);
  assert.ok(-ordinary.y < 4.4 && pass.x === 0);
  project(1);
  assert.equal(pass.z,0);
  pose.makeRotationX(.44);
  project(0);
  assert.ok(pass.equals(ordinary), 'the climb shortens the shadow naturally');
  pose.makeRotationX(-.29);
  project(0);
  assert.equal(pass.z,0,'no projection from under the crest');
});

test('street-lamp casts travel continuously through paired lights, independent of fixture order', () => {
  const lamp = (z: number) => ({ position: new THREE.Vector3(0, 6.6, z), color: new THREE.Color(), intensity: 620 });
  const frame = { camera: new THREE.PerspectiveCamera(), lamps: [lamp(-10), lamp(10)], night: 1 };
  const light = { key: { colour: new THREE.Color(), direction: new THREE.Vector3(0, 1, 0), intensity: 0 }, cloud: 1 };
  const pose = new THREE.Matrix4(), cast = new THREE.Vector4();
  const at = (z: number) => {
    pavementCast(cast, pose.makeTranslation(0, 0, z), 1.3, frame, light);
    return cast.y;
  };
  assert.ok(at(-5) > .4 && at(5) < -.4);
  assert.ok(Math.abs(at(0)) < 1e-9 && cast.z > 0 && cast.w === 0);
  const delta = at(.01) - at(-.01);
  frame.lamps.reverse();
  assert.ok(Math.abs(delta) < .02 && Math.abs(at(.01) - at(-.01) - delta) < 1e-9);
  frame.lamps.length = 0;
  at(0);
  assert.equal(cast.z, 0);
});

test('custom track width controls the sill and the wet silhouette irrespective of mirror width', () => {
  const car = new THREE.Group(), shadows = new CarContactShadows(1);
  const model = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.35, 4.2), new THREE.MeshBasicMaterial());
  try {
    car.add(model); model.position.y = .675;
    car.userData.tyreContacts = [[.69, 0, 1.2], [-.69, 0, 1.2], [.73, 0, -1.1], [-.73, 0, -1.1]];
    car.updateMatrixWorld();
    const coupe = measureShadowShape(car);
    assert.ok(Math.abs(coupe.halfWidth - .86) < 1e-6 && Math.abs(coupe.height - 1.35) < 1e-6);
    assert.equal(contactShadowAt(.73, -1.1, 1, coupe), 1);
    const eye = new THREE.Vector3(6, 2, -7);
    assert.ok(wetMirrorAt(1.8, -3, eye, 1, coupe) > .35, 'the reflected body can fall outside the former 1.42 m strip');
    assert.equal(wetMirrorAt(1.8, -3, eye, 1, { ...coupe, height: .4 }), 0, 'a low body leaves this reflection unobstructed');
    shadows.update([car]);
    const body = shadows.mesh.geometry.getAttribute('shadowBody');
    assert.ok(Math.abs(body.getX(0) - coupe.halfWidth) < 1e-5 && Math.abs(body.getW(0) - coupe.height) < 1e-5);
    car.visible = false;
    shadows.update([car]);
    assert.equal(shadows.mesh.count, 0);
  } finally {
    model.geometry.dispose(); model.material.dispose(); shadows.dispose();
  }
});
