import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { createBoxedSignature, markStaticCaster, REAL_STATIC_CASTER_LAYER } from '../src/game/three/real/shadows';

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

/** The street with `n` more static buildings far outside the light's box (the rest of the city's chunks). */
function city(n: number) {
  const s = street(), fars: THREE.Mesh[] = [];
  for (let i = 0; i < n; i++) {
    const far = new THREE.Mesh(s.near.geometry); far.position.set(400 + i * 10, 2, 0);
    far.castShadow = true; markStaticCaster(far); s.scene.add(far); fars.push(far);
  }
  // A far chunk's batch of lamps (its own bounding sphere computed, as three's culling does on its first test).
  const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 5, 0.2), new THREE.MeshStandardMaterial(), 16);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 16; i++) lamps.setMatrixAt(i, m.makeTranslation(400 + i * 12, 2.5, 6));
  lamps.castShadow = true; markStaticCaster(lamps); s.scene.add(lamps);
  s.scene.updateMatrixWorld(true);
  lamps.computeBoundingSphere();
  return { ...s, fars, lamps, all: [...s.casters, ...fars, lamps] as THREE.Object3D[] };
}

test('sixth pass: a frame with nothing changed reads only the casters near the light\'s box', () => {
  // Round 27 sixth pass: at dawn 1791 static casters were read every frame (a WeakMap entry, the matrix, the cast, the
  // parents: 0.38 ms) though about 300 can reach the light's box. Now only the casters within a margin of the box (a
  // batch by its instances or its own sphere) and those never culled are read; the others wait for the next judgement.
  const s = city(40), signature = createBoxedSignature();
  const base = signature(s.all, s.scene, s.light);
  let reads = 0;
  for (const far of [...s.fars, s.lamps]) for (const key of ['geometry', 'castShadow', 'matrixWorld', 'parent', 'visible', 'layers', 'instanceMatrix', 'count'] as const) {
    let value = (far as unknown as Record<string, unknown>)[key];
    Object.defineProperty(far, key, { get() { reads++; return value; }, set(v) { value = v; }, configurable: true });
  }
  for (let i = 0; i < 3; i++) assert.equal(signature(s.all, s.scene, s.light), base);
  assert.equal(reads, 0, 'no caster far outside the box is read while nothing changes, a far batch neither');
  // A batch near the box is read every frame: its refill near the car still counts.
  const m = new THREE.Matrix4();
  s.rails.getMatrixAt(10, m); m.elements[12] += 1; s.rails.setMatrixAt(10, m); s.rails.instanceMatrix.needsUpdate = true;
  assert.notEqual(signature(s.all, s.scene, s.light), base, 'a rail near the car moved');
});

test('sixth pass: the casters held back from the moving map are those the cached map can hold; the rest cast with the moving ones', () => {
  const s = city(4), signature = createBoxedSignature();
  const base = signature(s.all, s.scene, s.light);
  assert.deepEqual(new Set(signature.held), new Set([s.near, s.rails]), 'the near building and the rails, not the far ones');
  assert.equal(signature.settled, true, 'the first frame judges every caster');
  signature(s.all, s.scene, s.light);
  assert.equal(signature.settled, false, 'an unchanged frame judges only the held ones');
  // A far building moved into the box with the light's frame unchanged (no static caster does this; a chunk relay
  // could): not held back, three draws it into the moving map, so its shadow is there at once.
  const far = s.fars[0]!;
  far.position.set(0, 2, 10); far.updateMatrixWorld();
  assert.equal(signature(s.all, s.scene, s.light), base, 'not judged yet');
  assert.ok(!signature.held.includes(far), 'so it is not held back');
  // When the cached map is drawn every caster is judged first: then it is held back and counted.
  const settled = signature.settle(s.all, s.scene, s.light);
  assert.notEqual(settled, base);
  assert.ok(signature.held.includes(far));
  assert.equal(signature(s.all, s.scene, s.light), settled, 'and the next frame agrees');
  // A caster never culled is held back wherever it stands (three would draw it into the moving map every frame); its
  // frustumCulled is read when it is placed (found, or moved).
  s.fars[1]!.frustumCulled = false; s.fars[1]!.position.x += 1; s.fars[1]!.updateMatrixWorld();
  signature.settle(s.all, s.scene, s.light);
  assert.ok(signature.held.includes(s.fars[1]!));
  // The far batch refilled with lamps beside the car: not read until the next judgement, so not held back (three draws
  // it into the moving map); then held and counted.
  const before = signature.settle(s.all, s.scene, s.light), m = new THREE.Matrix4();
  for (let i = 0; i < 16; i++) s.lamps.setMatrixAt(i, m.makeTranslation(i * 3 - 24, 2.5, 6));
  s.lamps.instanceMatrix.needsUpdate = true; s.lamps.computeBoundingSphere();
  assert.equal(signature(s.all, s.scene, s.light), before);
  assert.ok(!signature.held.includes(s.lamps));
  assert.notEqual(signature.settle(s.all, s.scene, s.light), before);
  assert.ok(signature.held.includes(s.lamps));
  // A batch three has not bounded yet may be drawn whole wherever it stands: held.
  const fresh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 2);
  fresh.setMatrixAt(0, m.makeTranslation(900, 0, 0)); fresh.setMatrixAt(1, m.makeTranslation(950, 0, 0));
  fresh.castShadow = true; markStaticCaster(fresh); s.scene.add(fresh); fresh.updateMatrixWorld();
  signature.settle([...s.all, fresh], s.scene, s.light);
  assert.ok(signature.held.includes(fresh));
  // LIGHT's held tree copies (on the static layer alone, never culled) are drawn only into the cached map: never held
  // back, and read every frame only when near the box.
  const copy = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 1);
  copy.setMatrixAt(0, m.makeTranslation(700, 0, 0)); copy.frustumCulled = false; copy.castShadow = true;
  copy.layers.set(REAL_STATIC_CASTER_LAYER); s.scene.add(copy); copy.updateMatrixWorld();
  const withCopy = [...s.all, copy], away = signature.settle(withCopy, s.scene, s.light);
  assert.ok(!signature.held.includes(copy));
  copy.setMatrixAt(0, m.makeTranslation(0, 0, 10)); copy.instanceMatrix.needsUpdate = true;
  assert.equal(signature(withCopy, s.scene, s.light), away, 'far from the box: not read until judged');
  const beside = signature.settle(withCopy, s.scene, s.light);
  assert.notEqual(beside, away);
  assert.ok(!signature.held.includes(copy), 'never held back');
  copy.setMatrixAt(0, m.makeTranslation(1, 0, 10)); copy.instanceMatrix.needsUpdate = true;
  assert.notEqual(signature(withCopy, s.scene, s.light), beside, 'near the box: read every frame');
  // A new list (the census's walk completed) is judged whole; the same casters again are not.
  signature([...s.all].reverse(), s.scene, s.light);
  assert.equal(signature.settled, true);
  signature([...s.all].reverse(), s.scene, s.light);
  assert.equal(signature.settled, false, 'a list with the same casters in the same order');
});

test('sixth pass: a batched mesh (the period city\'s flora) is placed by its own sphere, as three culls it', () => {
  // Irohazaka: three's moving map drew three "Period flora leaves" (THREE.BatchedMesh, its geometry sphere a template's
  // at the origin, its own over its instances near the car) that the signature had placed 1 km off and not held back.
  const s = street(), signature = createBoxedSignature();
  // The template stands 500 m off in its own frame; each instance's matrix brings it beside the street. Its buffers are
  // sized to it, as flora.ts sizes them (the geometry's sphere is then the template's).
  const template = new THREE.SphereGeometry(1.2, 6, 4).translate(0, 0, 500);
  const flora = new THREE.BatchedMesh(4, template.getAttribute('position').count, template.index!.count, new THREE.MeshStandardMaterial());
  const crown = flora.addGeometry(template);
  const m = new THREE.Matrix4();
  for (const [x, z] of [[-6, 10], [4, 20], [8, -12]] as const) flora.setMatrixAt(flora.addInstance(crown), m.makeTranslation(x, 3, z - 500));
  flora.computeBoundingSphere(); flora.castShadow = true; markStaticCaster(flora);
  s.scene.add(flora); flora.updateMatrixWorld();
  const without = signature.settle(s.casters, s.scene, s.light);
  const casters = [...s.casters, flora];
  assert.notEqual(signature.settle(casters, s.scene, s.light), without, 'its instances lie in the box: it counts');
  assert.ok(signature.held.includes(flora), 'near the box: held back from the moving map');
  // Far off (a grove 600 m away): neither.
  flora.position.set(600, 0, 0); flora.updateMatrixWorld();
  assert.equal(signature.settle(casters, s.scene, s.light), without);
  assert.ok(!signature.held.includes(flora));
});

test('final sweep: a batched mesh whose own sphere changes in place (the parked cars\' batches) is judged again', () => {
  // Nara and arcade 0 (FRAME's final sweep): CARS' parked batches keep their matrix for life and write their bounds in
  // place round the cars shown (parked-cars.ts `bound`). A fresh page judged them before a car was shown, kept that
  // empty sphere, never held them back, and three drew them into the moving map every frame; a rebuilt world did not.
  const s = street(), signature = createBoxedSignature();
  const body = new THREE.BoxGeometry(1.6, 1.3, 4);
  const batch = new THREE.BatchedMesh(3, body.getAttribute('position').count, body.index!.count, new THREE.MeshStandardMaterial());
  const id = batch.addGeometry(body);
  const m = new THREE.Matrix4(), one = new THREE.Sphere();
  // Two spots beside the street, one 900 m off.
  for (const [x, z] of [[6, 12], [6, 30], [900, 0]] as const) {
    const slot = batch.addInstance(id);
    batch.setMatrixAt(slot, m.makeTranslation(x, 0.65, z)); batch.setVisibleAt(slot, false);
  }
  batch.boundingBox = new THREE.Box3(); batch.boundingSphere = new THREE.Sphere();
  const bound = () => {
    const sphere = batch.boundingSphere!;
    sphere.makeEmpty();
    for (let slot = 0; slot < 3; slot++) {
      if (!batch.getVisibleAt(slot)) continue;
      batch.getMatrixAt(slot, m);
      sphere.union(batch.getBoundingSphereAt(id, one)!.applyMatrix4(m));
    }
    batch.visible = !sphere.isEmpty();
  };
  bound();
  batch.castShadow = true; batch.matrixAutoUpdate = false; markStaticCaster(batch);
  s.scene.add(batch); batch.updateMatrixWorld();
  const casters = [...s.casters, batch];
  const elements = Array.from(batch.matrixWorld.elements);
  const none = signature.settle(casters, s.scene, s.light);
  assert.equal(none, signature.settle(s.casters, s.scene, s.light), 'no car shown: it adds nothing');
  assert.equal(signature.settle(casters, s.scene, s.light), none);
  assert.ok(!signature.held.includes(batch), 'no car shown (an empty sphere): not held back');
  // A car arrives beside the street: the sphere changes in place, the matrix does not. The page stands still (the
  // light's frame and the list are as they were), so only the every-frame read can find it.
  batch.setVisibleAt(0, true); bound();
  assert.deepEqual(Array.from(batch.matrixWorld.elements), elements);
  const first = signature(casters, s.scene, s.light);
  assert.notEqual(first, none, 'a car shown inside the box: the cached map is drawn again, on a standing page too');
  assert.equal(signature.settle(casters, s.scene, s.light), first, 'the whole judgement before the map is drawn agrees');
  assert.ok(signature.held.includes(batch), 'and the batch is held back from the moving map');
  // A second car on a frame between judgements (the batch is near the box, so it is read every frame).
  batch.setVisibleAt(1, true); bound();
  const second = signature(casters, s.scene, s.light);
  assert.notEqual(second, first, 'another car shown: the cached map is drawn again, on that frame');
  assert.equal(signature(casters, s.scene, s.light), second, 'nothing changed: the same signature');
  // The first car leaves the view: its shadow leaves the cached map.
  batch.setVisibleAt(0, false); bound();
  assert.notEqual(signature(casters, s.scene, s.light), second, 'a car hidden: the cached map is drawn again');
  // Only the far car is shown: outside the box, it adds nothing and three culls it from the moving map.
  batch.setVisibleAt(1, false); batch.setVisibleAt(2, true); bound();
  assert.equal(signature.settle(casters, s.scene, s.light), none, 'the car far off: outside the box');
  assert.ok(!signature.held.includes(batch), 'not held back');
});

test('sixth pass: the real pass holds back the boxed signature\'s list and judges every caster before it draws the cached map', () => {
  const pass = readFileSync(new URL('../src/game/three/real/pass.ts', import.meta.url), 'utf8');
  assert.match(pass, /const staticCasters = boxedSignature\.held;/);
  assert.match(pass, /if \(!boxedSignature\.settled\) staticFrames\.due\(light, boxedSignature\.settle\(census\.staticCasters, scene, light\)\);/);
  const source = readFileSync(new URL('../src/game/three/real/shadows.ts', import.meta.url), 'utf8');
  const due = source.slice(source.indexOf('export function staticShadowFrames'), source.indexOf('const MERGE_FRAGMENT'));
  assert.ok(!/\.slice\(\)|\.some\(/.test(due), 'a moved frame is kept in its array (no copy, no closure)');
});
