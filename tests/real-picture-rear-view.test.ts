import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { realFrame, type RealFrame } from '../src/game/three/real/frame';
import { realQualityRung } from '../src/game/three/real/scale';
import { RearView } from '../src/game/three/real/rear-view';
import { REAL_LATE_LAYER } from '../src/game/three/real/late';
import { createLocalCarReflections } from '../src/game/three/reflections';

function fixture() {
  // One mesh holds the left and right plates. The lens centres are out of
  // sight in portrait even though the shared bounding box spans the view.
  const group = new THREE.Group(), geometry = new THREE.BufferGeometry();
  const corners = [-.94, -.78, .78, .94].flatMap(x => [x,.84,.5, x,.94,.5]);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  const mirror = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ name: 'Mirror' }));
  const car = new THREE.Group();
  group.add(mirror);
  car.add(group);
  car.position.set(724, 12, -950);
  car.rotation.set(-.16, 2.14, .02, 'YXZ');
  car.updateMatrixWorld(true);
  const camera = new THREE.PerspectiveCamera(64, 16/9, .205, 500);
  camera.position.set(-.37, 1.02, -.13).applyMatrix4(car.matrixWorld);
  camera.quaternion.copy(car.quaternion);
  camera.rotateY(Math.PI);
  camera.updateMatrixWorld(true);
  const other = new THREE.Group();
  const frame: RealFrame = { ...realFrame, camera, cars: [other, car], playerSlot: 1, reset: false, view: 'cockpit' };
  return { car, group, other, camera, frame };
}

test('one rear camera follows yaw and grade and feeds the right and left glass without swapping lanes', () => {
  const { frame, car } = fixture(), rear = new RearView();
  const image = rear.prepare(frame, 2, (camera, target, owner) => {
    assert.equal(owner, car);
    assert.deepEqual(camera.position, frame.camera!.position);
    assert.equal(target.texture.type, THREE.HalfFloatType);
    assert.ok(target.depthBuffer && target.texture.generateMipmaps);
    assert.ok(camera.layers.isEnabled(REAL_LATE_LAYER), 'glow, water and wet tracks');
    for (const side of [-1, 1]) {
      const project = (y: number) => new THREE.Vector3(2.5*side, y, -10).applyMatrix4(car.matrixWorld).project(camera);
      const wheels = project(.33), roof = project(1.35);
      // Positive body X (the left lane) lands at high U. The inserts read
      // high U at screen left, giving the driver a mirror, not a rotated view.
      assert.ok(side*wheels.x > .2 && side*wheels.x < .5);
      assert.ok(-1 < wheels.y && wheels.y < 0 && roof.y > 0);
      assert.ok(wheels.z > -1 && wheels.z < 1);
    }
  });
  assert.ok(image);
  rear.dispose();
});

test('rear clock holds still on pause, refreshes on seeks and cuts, and skips hidden glass', () => {
  const { frame, group, camera } = fixture(), rear = new RearView();
  let draws = 0, releases = 0;
  const capture = (time: number) => rear.prepare(frame, time, (_, target) => {
    if (++draws === 1) target.addEventListener('dispose', () => { ++releases; });
  });
  const first = capture(4);
  assert.ok(first);
  assert.equal(capture(4), first);
  assert.equal(capture(4 + 1/60), first);
  assert.equal(draws, 1);
  assert.equal(capture(4 + 1/30), first);
  assert.equal(draws, 2);
  capture(2);
  frame.reset = true;
  capture(2);
  frame.reset = false;
  assert.equal(draws, 4);
  group.visible = false;
  assert.equal(capture(2), null);
  group.visible = true;
  camera.aspect = .5;
  camera.updateProjectionMatrix();
  assert.equal(capture(2), null);
  camera.aspect = 16/9;
  camera.updateProjectionMatrix();
  frame.view = 'chase';
  assert.equal(capture(3), null);
  assert.equal(draws, 4);
  frame.view = 'cockpit';
  assert.equal(capture(3), first);
  assert.equal(draws, 5);
  rear.dispose();
  assert.equal(releases, 1);
});

test('a failed mirror render restores shadow state, traffic, the target and the rain footprint', () => {
  const { frame, car, other } = fixture();
  const scene = new THREE.Scene(), rain = new THREE.Vector2(1366, 768);
  const original = new THREE.WebGLRenderTarget();
  let target: THREE.WebGLRenderTarget | null = original;
  let fail = true;
  let forestSelected = false;
  const renderer = new Proxy({
    xr: { enabled: false }, shadowMap: { autoUpdate: true, needsUpdate: true },
    capabilities: { maxSamples: 4 }, coordinateSystem: THREE.WebGLCoordinateSystem,
    getRenderTarget: () => target, setRenderTarget: (next: THREE.WebGLRenderTarget) => { target = next; },
    render() {
      assert.ok(forestSelected);
      assert.equal(car.visible, false);
      assert.equal(other.visible, true);
      assert.notEqual(target, original);
      assert.ok(!renderer.shadowMap.autoUpdate && !renderer.shadowMap.needsUpdate);
      assert.deepEqual(rain.toArray(), [target!.width, target!.height]);
      if (fail) throw Error('interrupted');
    },
  }, { get: (o, k) => k in o ? Reflect.get(o, k) : () => undefined }) as unknown as THREE.WebGLRenderer;
  const probe = createLocalCarReflections(renderer, { forest: {
    beginView: () => { forestSelected = true; }, endView: () => { forestSelected = false; },
  } });
  try {
    assert.throws(() => probe.rear(scene, frame, 1, rain), /interrupted/);
    assert.equal(forestSelected, false);
    assert.equal(target, original);
    assert.ok(car.visible && other.visible && renderer.shadowMap.autoUpdate && renderer.shadowMap.needsUpdate);
    assert.deepEqual(rain.toArray(), [1366,768]);
    fail = false;
    assert.ok(probe.rear(scene, frame, 1, rain));
    assert.equal(forestSelected, false);
    assert.equal(target, original);
  } finally { probe.dispose(); original.dispose(); }
});

test('the lower quality rung reduces mirror pixels and draws while retaining its field of view', () => {
  const { frame } = fixture(), rear = new RearView(), original = realQualityRung.current;
  const sizes: number[][] = [];
  const capture = (time: number) => rear.prepare(frame, time, (camera, target) => {
    sizes.push([target.width, target.height]);
    assert.equal(camera.aspect, target.width / target.height);
  });
  try {
    capture(0);
    realQualityRung.current = { ...original, scale: .7 };
    capture(1 / 30);
    capture(1 / 20);
    realQualityRung.current = original;
    capture(1 / 20 + 1 / 30);
    assert.deepEqual(sizes, [[512,224],[320,140],[512,224]]);
  } finally { realQualityRung.current = original; rear.dispose(); }
});

test('the coupe interior mirror keeps working if both door mirrors are missing', () => {
  const { frame, group, camera, car } = fixture(), rear = new RearView();
  group.visible = false;
  const panel = new THREE.Mesh();
  panel.name = 'Detailed coupe Interior';
  car.add(panel);
  car.updateMatrixWorld(true);
  camera.aspect = 2;
  camera.updateProjectionMatrix();
  assert.ok(rear.prepare(frame, 1, () => {}));
  panel.visible = false;
  assert.equal(rear.prepare(frame, 2, () => {}), null);
  rear.dispose();
});

test('entering the cockpit after body damage still finds the surviving mirror', () => {
  const { frame, group } = fixture(), rear = new RearView();
  const mesh = group.children[0] as THREE.Mesh;
  const material = mesh.material as THREE.MeshStandardMaterial;
  mesh.material = [material];
  mesh.geometry.addGroup(0, 4, 0);
  assert.ok(rear.prepare(frame, 3, () => {}));
  mesh.geometry.clearGroups();
  assert.equal(rear.prepare(frame, 4, () => {}), null);
  mesh.material = material;
  assert.ok(rear.prepare(frame, 5, () => {}));
  rear.dispose();
});
