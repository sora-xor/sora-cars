import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { placeFloraTrees, realFloraTrees } from '../src/game/three/real/nature-trees';
import { createUnderstoryField } from '../src/game/three/undergrowth';

test('a city tree pair follows the nearest trunk through a chunk seam and returns to its original model', t => {
  const trees = realFloraTrees([4, 58].map(x => ({
    species: 'oak', variant: 1, matrix: new THREE.Matrix4().makeTranslation(x, 0, -5), colour: new THREE.Color(.8, .7, .5),
  })));
  t.after(() => trees.forEach(mesh => mesh.dispose()));
  assert.equal(trees.length, 2);
  const origin = new THREE.Vector3(600, 0, 120);
  const move = (x: number) => placeFloraTrees(trees, origin, new THREE.Vector3(600 + x, 2, 115));
  const full = trees.map(t => t.geometry), original = trees.map(t => t.instanceMatrix.array.slice());
  const tris = () => trees.reduce((sum, m) => sum + m.geometry.index!.count * m.count / 3, 0);
  const close = tris();
  move(58);
  assert.equal(tris(), close);
  move(89);
  assert.equal(tris(), close, 'a two-metre sway must not change the crown');
  move(100);
  const middle = tris();
  assert.ok(middle < close);
  move(89);
  assert.equal(tris(), middle);
  move(180);
  assert.ok(tris() < middle);
  move(4);
  trees.forEach((mesh, i) => {
    assert.equal(mesh.geometry, full[i]);
    assert.deepEqual(mesh.instanceMatrix.array, original[i]);
    assert.equal(mesh.count, 2);
    assert.ok(mesh.boundingSphere!.containsPoint(new THREE.Vector3(4, mesh.boundingSphere!.center.y, -5)));
  });
});

test('cover retains shadows and nearby roots, thins in the distance and restores every instance after reversing', t => {
  const geometry = new THREE.BoxGeometry(.4, .2, .4);
  const material = new THREE.MeshStandardMaterial(), depth = new THREE.MeshDepthMaterial();
  const field = createUnderstoryField(Array(7).fill({ geometry, material, depth }), 2500);
  t.after(() => { field.dispose(); geometry.dispose(); material.dispose(); depth.dispose(); });
  const patch = { seed: 10, x: 4, y: 1, z: 0, heading: .1, width: 20, depth: 24 };
  field.setPatches([patch, { ...patch, seed: 11, castShadow: true }]);
  const meshes = field.group.children as THREE.InstancedMesh[];
  const snapshot = (shadow: boolean) => meshes.filter(mesh => mesh.castShadow === shadow).map(mesh => ({
    matrices: mesh.instanceMatrix.array.slice(0, mesh.count * 16),
    colours: mesh.instanceColor!.array.slice(0, mesh.count * 3),
  }));
  const plants = () => meshes.reduce((n, mesh) => n + mesh.count, 0);
  const all = plants(), full = snapshot(false), casters = snapshot(true);
  const near = new THREE.Vector3(), far = new THREE.Vector3(143, 0, 0);
  field.placeCover(far, far);
  assert.ok(plants() < all * .7 && plants() > field.stats.shadowPlants);
  assert.deepEqual(snapshot(true), casters);
  const versions = () => meshes.map(mesh => mesh.instanceMatrix.version);
  const fixed = versions();
  field.placeCover(far, far);
  assert.deepEqual(versions(), fixed);
  field.placeCover(far, near);
  assert.deepEqual(snapshot(false), full, 'the local probe retains the bank around the player');
  field.placeCover(far, far);
  field.placeCover(near, far);
  assert.deepEqual(snapshot(false), full);
  field.setPatches([]);
  field.placeCover(near, near);
  assert.equal(plants(), 0);
});

test('the sun keeps off-camera casters and windblown fronds without drawing the entire bank', t => {
  const geometry = new THREE.BoxGeometry(.4, .2, .4);
  const material = new THREE.MeshStandardMaterial(), depth = new THREE.MeshDepthMaterial();
  const field = createUnderstoryField(Array(7).fill({ geometry, material, depth }), 2500);
  t.after(() => { field.dispose(); geometry.dispose(); material.dispose(); depth.dispose(); });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, .1, 80);
  const sun = new THREE.DirectionalLight(), lens = sun.shadow.camera;
  scene.add(field.group, sun, sun.target, camera);
  sun.position.set(0, 20, 10);
  sun.target.position.set(0, 0, 10);
  lens.up.set(0, 0, -1);
  Object.assign(lens, { left: -5, right: 5, top: 8, bottom: -8, near: 1, far: 30 });
  lens.updateProjectionMatrix();
  scene.updateMatrixWorld(true);
  const patch = { seed: 18, x: 0, y: 0, z: 10, heading: 0, width: 7, depth: 6, castShadow: true };
  field.setPatches([patch, { ...patch, seed: 5, z: -13 }, { ...patch, seed: 9, x: 5.85, density: 4 },
    { ...patch, seed: 2, x: 26, width: 19, depth: 21 }]);
  const renderer = {} as THREE.WebGLRenderer, group = null as unknown as THREE.Group;
  const meshes = field.group.children as THREE.InstancedMesh[];
  const place = () => field.placeCover(camera.position, camera.position, camera, sun);
  place();
  const versions = meshes.map(mesh => mesh.instanceMatrix.version);
  place();
  assert.deepEqual(meshes.map(mesh => mesh.instanceMatrix.version), versions);
  let trimmed = 0, offscreen = 0, wind = 0;
  const shadow = sun.shadow.getFrustum();
  for (const mesh of meshes) {
    if (!mesh.visible || !mesh.castShadow) continue;
    const count = mesh.count;
    mesh.onBeforeRender(renderer, scene, camera, geometry, material, group);
    const visible = mesh.count;
    mesh.onAfterRender(renderer, scene, camera, geometry, material, group);
    const args = [renderer, scene, camera, lens, geometry, depth, group] as const;
    mesh.onBeforeShadow(...args);
    for (let slot = 0; slot < count; slot++) {
      const matrix = new THREE.Matrix4();
      mesh.getMatrixAt(slot, matrix);
      const sphere = geometry.boundingSphere!.clone().applyMatrix4(matrix);
      const still = shadow.intersectsSphere(sphere);
      sphere.radius += .32;
      if (shadow.intersectsSphere(sphere)) {
        assert.ok(slot < mesh.count);
        if (slot >= visible) offscreen++;
        if (!still) wind++;
      }
    }
    trimmed += count - mesh.count;
    mesh.onAfterShadow(...args);
    assert.equal(mesh.count, count);
    // A light moving after placement must never read the old crop.
    const projection = lens.projectionMatrix.clone();
    lens.projectionMatrix.elements[12] += .1;
    mesh.onBeforeShadow(...args);
    assert.equal(mesh.count, count);
    mesh.onAfterShadow(...args);
    lens.projectionMatrix.copy(projection);
  }
  assert.ok(wind && offscreen && trimmed > field.stats.shadowPlants / 2);
  assert.deepEqual(meshes.map(mesh => mesh.instanceMatrix.version), versions);
});

test('the forward view trims hidden fronds but the mirror and shadows still have every nearby root', t => {
  const geometry = new THREE.BoxGeometry(.4, .2, .4);
  const material = new THREE.MeshStandardMaterial(), depth = new THREE.MeshDepthMaterial();
  const field = createUnderstoryField(Array(7).fill({geometry, material, depth}), 1000);
  t.after(() => { field.dispose(); geometry.dispose(); material.dispose(); depth.dispose(); });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, .1, 80), mirror = camera.clone();
  scene.add(field.group);
  const renderer = {} as THREE.WebGLRenderer;
  const patch = { seed: 18, x: 0, y: 0, z: 15, heading: 0, width: 7, depth: 6 };
  field.setPatches([patch, {...patch, castShadow: true}, {...patch, seed: 31, z: -15, castShadow: true}]);
  const meshes = field.group.children as THREE.InstancedMesh[];
  const total = () => meshes.reduce((sum,m) => sum + m.count, 0);
  const before = total();
  assert.ok(before > 0);
  for (const direction of [1, -1, 1]) {
    camera.lookAt(0, 0, direction);
    camera.updateMatrixWorld();
    field.placeCover(camera.position, camera.position, camera);
    let visible = 0;
    for (const m of meshes) {
      const args = [renderer, scene, camera, geometry, material, null as unknown as THREE.Group] as const;
      const original = m.count;
      m.onBeforeRender(...args);
      for (let i=0; i<m.count; i++) assert.ok(m.instanceMatrix.array[16*i+14]! * direction > 0);
      visible += m.count;
      m.onAfterRender(...args);
      assert.equal(m.count, original);
      m.onBeforeRender(renderer, scene, mirror, geometry, material, args[5]);
      assert.equal(m.count, original);
      m.onAfterRender(renderer, scene, mirror, geometry, material, args[5]);
    }
    assert.ok(visible > 0 && visible < before);
    assert.equal(total(), before);
  }
});

test('reflection faces retain edge plants, colours and off-camera roots without rewriting the main buffers', t => {
  const geometry = new THREE.BoxGeometry(.4, .2, .4);
  const material = new THREE.MeshStandardMaterial(), depth = new THREE.MeshDepthMaterial();
  const field = createUnderstoryField(Array(7).fill({geometry, material, depth}), 1000);
  t.after(() => { field.dispose(); geometry.dispose(); material.dispose(); depth.dispose(); });
  const camera = new THREE.PerspectiveCamera(55, 1, .1, 80);
  const face = new THREE.PerspectiveCamera(-90, 1, .1, 80);
  const patch = { seed: 5, x: 0, y: 0, z: 16, heading: 0, width: 6, depth: 6 };
  field.setPatches([patch, {...patch, x: 16, castShadow: true}, {...patch, seed: 8, z: -16, castShadow: true}]);
  field.group.position.x = 2;
  field.group.updateMatrixWorld();
  field.placeCover(camera.position, camera.position, camera);
  const children = field.group.children as THREE.InstancedMesh[];
  const state = () => children.map(m => [m.count, m.instanceMatrix.version, m.instanceColor!.version]);
  const original = state(), view = new THREE.Frustum(), projection = new THREE.Matrix4();
  for (const sign of [1,-1,1]) {
    face.lookAt(0,0,sign);
    face.updateMatrixWorld();
    projection.multiplyMatrices(face.projectionMatrix,face.matrixWorldInverse);
    view.setFromProjectionMatrix(projection);
    let n = 0;
    field.renderReflectionFace(face, () => {
      for (const [i, m] of children.entries()) {
        const copy = field.group.children[i] as THREE.InstancedMesh;
        assert.notEqual(copy, m);
        const matrix = new THREE.Matrix4(), tint = new THREE.Color();
        let expected = 0;
        for (let slot = 0; slot < m.count; slot++) {
          m.getMatrixAt(slot,matrix);
          const bounds = geometry.boundingSphere!.clone().applyMatrix4(matrix).applyMatrix4(m.matrixWorld);
          bounds.radius += .32;
          if (!view.intersectsSphere(bounds)) continue;
          m.getColorAt(slot,tint);
          assert.deepEqual(new THREE.Matrix4().fromArray(copy.instanceMatrix.array,16*expected),matrix);
          assert.deepEqual(new THREE.Color().fromArray(copy.instanceColor!.array,3*expected),tint);
          expected++;
        }
        assert.equal(copy.count,expected);
        assert.equal(copy.visible,expected>0);
        n += copy.count;
      }
    });
    assert.ok(n > 0 && n < field.stats.plants);
    assert.equal(field.group.children,children);
    assert.deepEqual(state(),original);
  }
  assert.throws(() => field.renderReflectionFace(face, () => { throw new Error('capture'); }), /capture/);
  assert.equal(field.group.children,children);
  assert.deepEqual(state(),original);
});
