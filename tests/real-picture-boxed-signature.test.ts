import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { createBoxedSignature, markStaticCaster } from '../src/game/three/real/shadows';

/** LIGHT's key over a street: a 104 m box, the light 120 m up and to the side of its target. */
function street() {
  const scene = new THREE.Scene();
  const light = new THREE.DirectionalLight();
  light.castShadow = true;
  Object.assign(light.shadow.camera, { left: -52, right: 52, top: 64, bottom: -40, near: 1, far: 190 });
  light.position.set(40, 110, 30); light.target.position.set(0, 0, 0);
  scene.add(light, light.target);
  const near = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 2)); near.position.set(5, 2, 5);
  const far = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 2)); far.position.set(400, 2, 0);
  const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.8, 5), new THREE.MeshStandardMaterial(), 200);
  for (const object of [near, far, rails]) { object.castShadow = true; markStaticCaster(object); scene.add(object); }
  /** world.ts's recycle: one rail every 5 m from `start` on, 98 of them. */
  const fill = (start: number) => {
    const m = new THREE.Matrix4();
    for (let i = 0; i < 98; i++) rails.setMatrixAt(i, m.makeTranslation(0, 0.4, (start + i) * 5));
    rails.count = 98; rails.instanceMatrix.needsUpdate = true;
  };
  fill(-14);
  scene.updateMatrixWorld(true);
  return { scene, light, near, far, rails, fill, casters: [near, far, rails] as THREE.Object3D[] };
}

test('second pass: the static map\'s signature counts only what reaches the light\'s box', () => {
  const s = street(), signature = createBoxedSignature();
  const base = signature(s.casters, s.scene, s.light);
  assert.equal(signature(s.casters, s.scene, s.light), base, 'nothing changed');
  // A far chunk shown or hidden (the city streaming): nothing the map can show.
  s.far.visible = false;
  assert.equal(signature(s.casters, s.scene, s.light), base, 'outside the box');
  // The rails recycled one station on: the instances near the car are the same (the dropped one at -70 m and the new
  // one at +420 m lie outside the box), so the map is unchanged.
  s.fill(-13);
  assert.equal(signature(s.casters, s.scene, s.light), base, 'a refill that shifts instances far off');
  // The same instances in another order.
  const a = s.rails.instanceMatrix.array as Float32Array, copy = a.slice(0, 98 * 16);
  for (let i = 0; i < 98; i++) a.set(copy.subarray((97 - i) * 16, (98 - i) * 16), i * 16);
  s.rails.instanceMatrix.needsUpdate = true;
  assert.equal(signature(s.casters, s.scene, s.light), base, 'order-free');
  // What the box holds still counts: a rail near the car moved, the near building hidden or moved, its cast off.
  const m = new THREE.Matrix4();
  s.rails.getMatrixAt(90, m); m.elements[12] += 1; s.rails.setMatrixAt(90, m); s.rails.instanceMatrix.needsUpdate = true;
  // Third pass (review 4): no guard. After the reversal above, index 90 holds the rail at z = -30, inside the box.
  assert.equal(new THREE.Vector3().setFromMatrixPosition(m).z, -30, 'the moved rail lies inside the box');
  assert.notEqual(signature(s.casters, s.scene, s.light), base, 'a rail inside the box moved');
  s.fill(-13);
  const again = signature(s.casters, s.scene, s.light);
  s.near.visible = false;
  assert.notEqual(signature(s.casters, s.scene, s.light), again, 'a caster inside the box hidden');
  s.near.visible = true;
  assert.equal(signature(s.casters, s.scene, s.light), again);
  s.near.castShadow = false;
  assert.notEqual(signature(s.casters, s.scene, s.light), again, 'cast turned off');
  s.near.castShadow = true;
  s.near.position.x += 1; s.near.updateMatrixWorld();
  assert.notEqual(signature(s.casters, s.scene, s.light), again, 'moved');
  // The list in another order (the census's as chunks stream) sums the same.
  assert.equal(signature([...s.casters].reverse(), s.scene, s.light), signature(s.casters, s.scene, s.light));
  // The light's frame stepped: the box moves with it, the far building may come in.
  s.light.position.x += 390; s.light.target.position.x += 390; s.scene.updateMatrixWorld(true);
  s.far.visible = true;
  const stepped = signature(s.casters, s.scene, s.light);
  s.far.visible = false;
  assert.notEqual(signature(s.casters, s.scene, s.light), stepped, 'now inside the stepped box');
});

test('second pass: an unchanged frame re-judges no caster (four numbers read a caster, no instance walked)', () => {
  const s = street(), signature = createBoxedSignature();
  const base = signature(s.casters, s.scene, s.light);
  const native = THREE.Matrix4.prototype.multiplyMatrices, nativeApply = THREE.Vector3.prototype.applyMatrix4;
  let multiplies = 0, applies = 0;
  THREE.Matrix4.prototype.multiplyMatrices = function (a, b) { multiplies++; return native.call(this, a, b); };
  THREE.Vector3.prototype.applyMatrix4 = function (m) { applies++; return nativeApply.call(this, m); };
  try {
    for (let i = 0; i < 3; i++) assert.equal(signature(s.casters, s.scene, s.light), base);
    assert.equal(multiplies, 0, 'no batch instance re-walked');
    assert.equal(applies, 0, 'no caster re-placed in the box');
    s.fill(-13);
    signature(s.casters, s.scene, s.light);
    assert.ok(multiplies > 0, 'a rewritten batch is walked again');
  } finally {
    THREE.Matrix4.prototype.multiplyMatrices = native; THREE.Vector3.prototype.applyMatrix4 = nativeApply;
  }
  const source = readFileSync(new URL('../src/game/three/real/shadows.ts', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('export function createBoxedSignature'), source.indexOf('export function staticShadowFrames'));
  assert.ok(!/\.some\(|for \(const k of \[/.test(body), 'no closure or array made per frame');
});

test('second pass: the real pass judges its static map by the boxed signature', () => {
  const pass = readFileSync(new URL('../src/game/three/real/pass.ts', import.meta.url), 'utf8');
  assert.ok(pass.includes('boxedSignature = createBoxedSignature()'));
  assert.ok(pass.includes('const signature = boxedSignature(census.staticCasters, scene, light);'));
  assert.ok(!pass.includes('staticCasterSignature('));
});

test('second pass: the frame key and the published lamps keep their arrays (written by index, no store dropped)', async () => {
  const { shadowFrameKey } = await import('../src/game/three/real/shadows');
  const { publishRealFrame, realFrame } = await import('../src/game/three/real/frame');
  const s = street(), key: number[] = [];
  shadowFrameKey(s.light, key);
  assert.equal(key.length, 15);
  key.push(99);
  assert.deepEqual(shadowFrameKey(s.light, key), shadowFrameKey(s.light), 'the same key, its length set');
  const lens = (x: number) => ({ lens: new THREE.Vector3(x, 0, 0) });
  const values = { camera: null, view: 'chase' as const, time: 0, cars: [], playerSlot: 0, rain: 0, wetness: 0, night: 1, reset: false };
  publishRealFrame(values, [lens(1), lens(2), lens(3)], new THREE.Color(1, 1, 1), 2);
  const list = realFrame.lamps;
  publishRealFrame(values, [lens(4)], new THREE.Color(1, 1, 1), 2);
  assert.equal(realFrame.lamps, list);
  assert.deepEqual(realFrame.lamps.map(l => l.position.x), [4]);
  const source = readFileSync(new URL('../src/game/three/real/shadows.ts', import.meta.url), 'utf8')
    + readFileSync(new URL('../src/game/three/real/frame.ts', import.meta.url), 'utf8');
  const key0 = source.indexOf('export function shadowFrameKey'), pub = source.indexOf('export function publishRealFrame');
  assert.ok(!/out\.length = 0/.test(source.slice(key0, source.indexOf('\n}\n', key0))), 'the frame key is not emptied');
  assert.ok(!/lamps\.length = 0/.test(source.slice(pub, source.indexOf('\n}\n', pub))), 'the lamps are not emptied');
});
