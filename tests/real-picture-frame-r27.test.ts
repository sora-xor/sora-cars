import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { materialTextures } from '../src/game/three/shader-warmup';

const world = readFileSync(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');

test('round 27: the course warm-up compiles the hazard tree before a hazard comes into range', () => {
  // The moving night replay at Tokyo stalled 53-389 ms when the first hazard tree came within 410 m: in the real picture
  // no other tree wears its materials, so three built them on its first draw. One hidden instance joins the scene when
  // the detailed scenery arrives, before the warm-up (three's compile reaches hidden objects).
  const arrival = world.slice(world.indexOf('this.detailedHazardTree = assets.createHazardTree;'), world.indexOf('this.sceneryPlaced();'));
  assert.match(arrival, /const warmTree = assets\.createHazardTree\(0\); warmTree\.visible = false; warmTree\.userData\.soraWarm = true; this\.scene\.add\(warmTree\);/);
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
