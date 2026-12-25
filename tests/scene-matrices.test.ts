import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { updateRaceMatrices } from '../src/game/three/scene-matrices';

test('the shared scene walk keeps every camera, moving panel and manual transform in the same frame as Three', () => {
  const scene = new THREE.Scene(), rigid = new WeakMap<THREE.Object3D, THREE.Matrix4>(), batches = new WeakSet<THREE.Object3D>();
  const car = new THREE.Group(), wheel = new THREE.Group(), panel = new THREE.Mesh(), lamp = new THREE.Mesh();
  const manual = new THREE.Group(), held = new THREE.Group(), camera = new THREE.PerspectiveCamera();
  scene.add(car, manual);
  car.add(panel, wheel, held);
  wheel.add(lamp);
  held.add(camera);
  manual.matrixAutoUpdate = false;
  manual.matrix.makeRotationZ(.78).setPosition(5, 8, 3);
  manual.add(new THREE.Object3D());
  held.matrixWorldAutoUpdate = false;
  held.matrixWorld.makeTranslation(4, 1, -3);
  camera.position.set(0, 2, .4);
  class MovingBlock extends THREE.Group {
    frames = 0;
    override updateMatrixWorld(force?: boolean) {
      this.frames++;
      super.updateMatrixWorld(force);
    }
  }
  const block = new MovingBlock();
  scene.add(block);
  for (let frame = 0; frame < 12; frame++) {
    const moving = frame % 2 === 0;
    scene.position.setScalar(moving ? 0 : 1);
    scene.matrixWorldAutoUpdate = frame < 6;
    car.visible = frame % 3 === 0;
    car.position.set(frame * .1, .34, -frame);
    car.rotation.y = .17 * frame;
    wheel.rotation.z = moving ? 0 : .8;
    lamp.position.x = moving ? 0 : 1;
    panel.scale.y = moving ? 1 : .91;
    if (frame === 4) wheel.add(panel);
    if (frame === 7) manual.add(panel);
    updateRaceMatrices(scene, rigid, batches, true);
    assert.equal(block.frames, frame * 2 + 1);
    const matrices = new Map<THREE.Object3D, [THREE.Matrix4, THREE.Matrix4]>();
    scene.traverse(o => matrices.set(o, [o.matrix.clone(), o.matrixWorld.clone()]));
    const inverse = camera.matrixWorldInverse.clone();
    scene.updateMatrixWorld(true);
    scene.traverse(o => {
      const [local, world] = matrices.get(o)!;
      assert.ok(local.equals(o.matrix) && world.equals(o.matrixWorld), o.type + ' in frame ' + frame);
    });
    assert.ok(inverse.equals(camera.matrixWorldInverse));
  }
});

test('aligned panels inherit the body without per-part matrix multiplication', t => {
  const scene = new THREE.Scene(), car = new THREE.Group(), body = new THREE.Group(), wheel = new THREE.Group();
  scene.add(car);
  car.position.set(2, 1, -2);
  car.rotation.y = .713;
  car.add(body, wheel);
  wheel.rotation.x = .93;
  for (let i = 0; i < 64; i++) body.add(new THREE.Mesh());
  const multiply = t.mock.method(THREE.Matrix4.prototype, 'multiplyMatrices');
  updateRaceMatrices(scene, new WeakMap(), new WeakSet(), true);
  assert.equal(multiply.mock.callCount(), 1, 'only wheel rotation is relative to a transformed parent');
  for (const panel of body.children) assert.ok(panel.matrixWorld.equals(car.matrixWorld));
});

test('hidden scenery resumes at its latest placement, including dormant LODs and uncached batches', t => {
  const scene = new THREE.Scene(), tree = new THREE.Group(), branch = new THREE.Group();
  tree.add(branch);
  scene.add(tree);
  branch.visible = false;
  branch.position.y = 2;
  scene.updateMatrixWorld(true);
  const rigid = new WeakMap([[tree, tree.matrixWorld.clone()]]), batches = new WeakSet<THREE.Object3D>();
  const update = t.mock.method(branch, 'updateMatrixWorld');
  tree.visible = false;
  tree.position.x = 23;
  updateRaceMatrices(scene, rigid, batches, true);
  assert.equal(update.mock.callCount(), 0);
  tree.visible = true;
  updateRaceMatrices(scene, rigid, batches, true);
  updateRaceMatrices(scene, rigid, batches, true);
  assert.equal(update.mock.callCount(), 1);
  assert.ok(branch.matrixWorld.equals(new THREE.Matrix4().makeTranslation(23, 2, 0)));
  batches.add(tree);
  updateRaceMatrices(scene, rigid, batches, false);
  assert.equal(update.mock.callCount(), 2);
});
