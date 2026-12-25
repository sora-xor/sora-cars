import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { prepareStreetInstances, simplifierReady, useStreetInstances } from '../src/game/three/period-city/street-detail';
import { placeWaysideInstances, waysideVisibility } from '../src/game/three/period-city/wayside-visibility';

test('rigid rows trim passed copies without reversing overlapping paint or hiding other views', async t => {
  const bytes = await readFile(new URL('../public/assets/models/roads/chochin.glb', import.meta.url));
  const geom = await decodeModel(new Uint8Array(bytes).buffer), mat = new THREE.MeshStandardMaterial();
  await simplifierReady;
  prepareStreetInstances(geom);
  const placements = [18, -25, -8, -25.25, 17].map((z, i) => ({
    matrix: new THREE.Matrix4().makeTranslation(0, 0, z), paint: ['#ff0000','#ffff00','#00ff00','#00ffff','#0000ff'][i]!,
  }));
  const mesh = new THREE.InstancedMesh(geom, mat, placements.length);
  t.after(() => { mesh.dispose(); geom.dispose(); mat.dispose(); });
  placements.forEach((p, i) => mesh.setMatrixAt(i, p.matrix));
  mesh.computeBoundingSphere();
  const original = mesh.boundingSphere!.clone();
  placeWaysideInstances('chochin', mesh, placements, Math.PI);
  useStreetInstances(mesh);
  assert.ok(mesh.boundingSphere!.equals(original));
  [1, 3, 2, 0, 4].forEach((source, i) => {
    const m = new THREE.Matrix4(), c = new THREE.Color();
    mesh.getMatrixAt(i, m);
    mesh.getColorAt(i, c);
    assert.ok(m.equals(placements[source]!.matrix));
    assert.ok(c.equals(new THREE.Color(placements[source]!.paint)));
  });
  const slots = mesh.instanceMatrix.array.slice();
  const scene = new THREE.Scene(), group = new THREE.Group();
  const r = { getRenderTarget: () => ({ width: 800, height: 600 }) } as THREE.WebGLRenderer;
  const cam = new THREE.PerspectiveCamera(55, 1, .1, 200);
  mesh.onBeforeRender(r, scene, cam, geom, mat, group);
  assert.equal(mesh.count, 3);
  mesh.onAfterRender(r, scene, cam, geom, mat, group);
  assert.equal(mesh.count, 5);
  cam.rotation.y = Math.PI;
  cam.updateMatrixWorld();
  mesh.onBeforeRender(r, scene, cam, geom, mat, group);
  assert.equal(mesh.count, 5);
  mesh.onAfterRender(r, scene, cam, geom, mat, group);
  const sun = new THREE.OrthographicCamera(-4, 4, 4, -4, .1, 60);
  sun.position.z = -15;
  sun.updateMatrixWorld();
  mesh.onBeforeShadow(r, scene, cam, sun, geom, mat, group);
  assert.equal(mesh.count, 2);
  mesh.onAfterShadow(r, scene, cam, sun, geom, mat, group);
  assert.equal(mesh.count, 5);
  assert.deepEqual(mesh.instanceMatrix.array, slots);
  mat.transparent = true;
  placeWaysideInstances('chochin', mesh, placements, Math.PI);
  placements.forEach((p, i) => {
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(i, m);
    assert.ok(m.equals(p.matrix));
  });
});

test('the roadside draw preserves its full bounds and paired tints through a camera cut, zoom and reversal', t => {
  const origin = new THREE.Vector3(400, 0, -800), player = origin.clone().add(new THREE.Vector3(0, 0, 87));
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 5);
  t.after(() => { mesh.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); });
  const depths = [-50, 40, -108, 17, 88];
  depths.forEach((z, i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, z));
    mesh.setColorAt(i, new THREE.Color(i, 0, 0));
  });
  const update = waysideVisibility('nokigawara', mesh, origin)!;
  const bounds = mesh.boundingSphere!.clone();
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, .2, 500);
  camera.position.copy(origin);
  function view() {
    camera.updateMatrixWorld();
    return new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse));
  }
  function check(omitted: number, visible: number[]) {
    assert.equal(omitted, (depths.length - visible.length) * 12);
    assert.equal(mesh.count, visible.length);
    assert.ok(mesh.boundingSphere!.equals(bounds));
    visible.forEach((slot, i) => {
      const m = new THREE.Matrix4(), c = new THREE.Color();
      mesh.getMatrixAt(i, m);
      mesh.getColorAt(i, c);
      assert.equal(c.r, slot);
      assert.equal(m.elements[14], depths[slot]);
    });
  }
  check(update(origin, view()), [0, 3]);
  const version = mesh.instanceMatrix.version;
  check(update(origin, view()), [0, 3]);
  assert.equal(mesh.instanceMatrix.version, version, 'a stationary view does not cause an upload');
  check(update(origin, view(), 1, player), [0, 3, 4]);
  check(update(origin, view(), 2), [0, 2, 3]);
  camera.rotation.y = Math.PI;
  check(update(origin, view()), [1, 3, 4]);
  check(update(origin.clone().addScalar(500)), []);
  check(update(origin, view(), 1, origin, true), [0, 1, 2, 3, 4]);
  const rail = waysideVisibility('kouran', mesh, origin)!;
  check(rail(origin), [0, 1, 2, 3, 4]);
});
