import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { materialTextures, releaseRendererHolds } from '../src/game/three/shader-warmup';

const world = readFileSync(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');

test('round 27: the course warm-up compiles the hazard tree before a hazard comes into range', () => {
  // The moving night replay at Tokyo stalled 53-389 ms when the first hazard tree came within 410 m: in the real picture
  // no other tree wears its materials, so three built them on its first draw. One hidden instance joins the scene when
  // the detailed scenery arrives, before the warm-up (three's compile reaches hidden objects).
  const arrival = world.slice(world.indexOf('this.treeBatch = new TreeBatch('), world.indexOf('this.sceneryPlaced();'));
  assert.match(arrival, /const warmTree = assets\.createHazardTree\(0\); warmTree\.visible = false; warmTree\.userData\.soraWarm = true; this\.scene\.add\(warmTree\);/);
  // Its materials are finished in every picture as a pixel world finishes the first street tree's (the switch proof:
  // a real world built after a pixel one compiled them with the pixel world's caps, a fresh real page without).
  assert.ok(arrival.includes('for (const root of [this.trees[0], warmTree]) root?.traverse(object => {'));
});

test('round 27: the warm-up uploads the textures of hidden objects kept for it, wherever they stand', () => {
  // Its 10 textures (13.7 MB) otherwise uploaded in the frame the first hazard tree appeared (10 ms of CPU).
  const scene = new THREE.Scene(), map = new THREE.Texture(), far = new THREE.Texture();
  const kept = new THREE.Group(); kept.visible = false; kept.userData.soraWarm = true;
  kept.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map })));
  const hidden = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: far })); hidden.visible = false;
  kept.position.set(5000, 0, 0); hidden.position.set(1, 0, 0);
  scene.add(kept, hidden); scene.updateMatrixWorld(true);
  const textures = materialTextures(scene, new THREE.Sphere(new THREE.Vector3(), 50));
  assert.ok(textures.includes(map), 'kept for the warm-up: counts though hidden and far');
  assert.ok(!textures.includes(far), 'other hidden objects still do not');
});

test('review 2 #8: a disposed world\'s renderer is let go by the shared materials, geometries, textures and batches', () => {
  // three's own listener: it holds its renderer and removes itself when the object is disposed.
  const renderer = { name: 'disposed renderer' };
  const hold = (object: THREE.EventDispatcher<{ dispose: object }>) => {
    const listener = function (this: unknown) { void renderer; object.removeEventListener('dispose', listener); };
    object.addEventListener('dispose', listener);
  };
  const map = new THREE.Texture(), uniformMap = new THREE.Texture();
  const material = new THREE.MeshStandardMaterial({ map }), shader = new THREE.ShaderMaterial({ uniforms: { lut: { value: uniformMap } } });
  const geometry = new THREE.BoxGeometry();
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(geometry, material), other = new THREE.Mesh(geometry, shader);
  const batch = new THREE.InstancedMesh(geometry, material, 4);
  const hidden = new THREE.Group(); hidden.visible = false; hidden.add(other);
  scene.add(mesh, batch, hidden);
  const held = [map, uniformMap, material, shader, geometry, batch] as THREE.EventDispatcher<{ dispose: object }>[];
  for (const object of held) hold(object);
  let disposals = 0; geometry.addEventListener('dispose', () => { disposals++; });
  releaseRendererHolds(scene);
  for (const object of held) {
    const listeners = (object as unknown as { _listeners?: Record<string, unknown[]> })._listeners?.dispose ?? [];
    assert.ok(listeners.length <= (object === geometry ? 1 : 0), `${(object as { type?: string }).type ?? 'texture'}: three's listener released`);
  }
  assert.equal(disposals, 1, 'shared once, disposed once');
  // The objects stay usable (a later renderer uploads and compiles its own).
  assert.equal(mesh.material, material); assert.equal(material.map, map);
});

