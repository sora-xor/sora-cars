import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { censusOf, SceneCensus } from '../src/game/three/real/scene-census';
import { markStaticCaster } from '../src/game/three/real/shadows';

const LATE = 4, LATE_BIT = 1 << LATE;

/** A small street: lights (one not casting), static casters (one a group, which is no caster), late objects (one nested). */
function street() {
  const scene = new THREE.Scene();
  const key = new THREE.DirectionalLight(); key.castShadow = true;
  const fill = new THREE.PointLight();
  const block = new THREE.Group();
  const wall = new THREE.Mesh(), sign = new THREE.Mesh(), wires = new THREE.Line(), group = new THREE.Group();
  for (const object of [wall, wires, group]) markStaticCaster(object);
  block.add(wall, sign, wires, group);
  const rain = new THREE.Points(); rain.layers.enable(LATE);
  const spray = new THREE.Group(); spray.layers.enable(LATE);
  const drop = new THREE.Mesh(); drop.layers.enable(LATE); spray.add(drop);
  const carrier = new THREE.Group(); carrier.add(spray);
  scene.add(key, fill, block, rain, carrier);
  return { scene, key, fill, block, wall, sign, wires, group, rain, spray, drop, carrier };
}

test('the census finds the casting lights, the static casters and the outermost late objects (review 2 #11)', () => {
  const s = street(), census = new SceneCensus(LATE_BIT);
  census.full(s.scene);
  assert.deepEqual(census.lights, [s.key], 'only lights that cast');
  assert.deepEqual(census.staticCasters, [s.wall, s.wires], 'meshes, lines and points on the static layer, in tree order');
  assert.deepEqual(census.lateRoots, [s.rain, s.spray], 'the outermost late objects, at any depth');
  const scene = new THREE.Scene(); scene.layers.enable(LATE); scene.add(new THREE.Mesh());
  census.full(scene);
  assert.deepEqual(census.lateRoots, [scene]);
});

test('a frame walks only its share; the lists change only when a walk completes', () => {
  const s = street();
  // Many plain objects: the walk needs several frames.
  for (let i = 0; i < 40; i++) s.block.add(new THREE.Object3D());
  const census = new SceneCensus(LATE_BIT, 10, 5);
  census.full(s.scene);
  const before = { lights: census.lights, casters: census.staticCasters, late: census.lateRoots };
  const total = 1 + 5 + 4 + 40 + 1 + 3 + 1; // scene, its five children, the block's four, the 40, spray's drop, ...
  assert.ok(total > census.stepSize);
  // A caster added mid-walk is found by the next complete walk, a removed one is gone from it.
  const added = new THREE.Mesh(); markStaticCaster(added);
  let steps = 0, completed = false;
  while (!completed) {
    completed = census.step(s.scene);
    steps++;
    if (steps === 1) { s.scene.add(added); s.block.remove(s.wires); }
    if (!completed) assert.equal(census.staticCasters, before.casters, 'the published list holds until the walk ends');
    assert.ok(steps < 100);
  }
  assert.ok(steps > 1, 'more than one frame');
  // The walk began before the change; the next one sees it.
  while (!census.step(s.scene)) { /* walk on */ }
  assert.deepEqual(census.staticCasters, [s.wall, added]);
  assert.deepEqual(census.lights, [s.key]);
  assert.deepEqual(census.lateRoots, [s.rain, s.spray]);
  // A new scene is walked whole at once.
  const other = street();
  assert.equal(census.step(other.scene), true);
  assert.deepEqual(census.lights, [other.key]);
});

test('the real pass walks its scene a share at a time, never whole on a timer', () => {
  const pass = readFileSync(new URL('../src/game/three/real/pass.ts', import.meta.url), 'utf8');
  // One whole walk is allowed: the printed fronts' first draw, once per world, before the first frame shows.
  const once = /if \(primeFronts && !compiling\) \{\s*primeFronts = false;[^}]*?scene\.traverse\(/;
  assert.match(pass, once);
  assert.ok(!pass.replace(once, '').includes('scene.traverse('), 'no other whole-scene traverse');
  assert.ok(!/frame % 120/.test(pass), 'no periodic rescan');
  assert.ok(pass.includes('census.step(scene)'));
});

test('second pass: the census keeps every light, the inhabitants and the casting meshes, and is published per scene', () => {
  const s = street();
  const people = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 4);
  people.userData.pixelInhabitant = true; s.block.add(people);
  s.wall.castShadow = true; s.sign.castShadow = false;
  const census = new SceneCensus(LATE_BIT);
  assert.equal(censusOf(s.scene), null);
  census.full(s.scene);
  assert.equal(censusOf(s.scene), census, 'published for its scene');
  assert.deepEqual(census.allLights, [s.key, s.fill], 'casting or not, in tree order');
  assert.deepEqual(census.inhabitants, [people]);
  assert.deepEqual(census.casterMeshes, [s.wall, people], 'meshes that cast, and instanced batches (LIGHT holds some uncast)');
  assert.equal(census.begun, 1); assert.equal(census.walks, 1);
  // A walk begun after a change sees it: walks passes the count read at the change.
  const begunThen = census.begun;
  census.full(s.scene);
  assert.ok(census.walks > begunThen);
  const other = new THREE.Scene();
  census.full(other);
  assert.equal(censusOf(s.scene), null, 'a census follows its scene');
  assert.equal(censusOf(other), census);
  census.release();
  assert.equal(censusOf(other), null);
});

test('second pass: the car layer plans from the census without walking the scene; the plan is the same', async () => {
  const { hidePlan } = await import('../src/game/three/real/car-layer');
  const s = street();
  const people = new THREE.Mesh(); people.userData.pixelInhabitant = true; s.block.add(people);
  const car = new THREE.Group(); s.scene.add(car);
  const census = new SceneCensus(LATE_BIT); census.full(s.scene);
  const walked = hidePlan(s.scene, [car], true);
  let walks = 0;
  const traverse = s.scene.traverse;
  s.scene.traverse = function (this: THREE.Scene, callback: (object: THREE.Object3D) => void) { walks++; return traverse.call(this, callback); } as typeof traverse;
  const planned = hidePlan(s.scene, [car], true, census);
  assert.equal(walks, 0, 'no walk of the whole scene');
  assert.deepEqual(planned.lights, walked.lights);
  assert.deepEqual(planned.inhabitants, walked.inhabitants);
  assert.deepEqual(planned.hide, walked.hide);
  const layer = readFileSync(new URL('../src/game/three/real/car-layer.ts', import.meta.url), 'utf8');
  assert.ok(layer.includes('const census = compile ? null : censusOf(scene)') && layer.includes('withInhabitants > 0, census);'),
    'the layer reads the census outside preparation');
});

test('second pass: LIGHT marks a streamed chunk from the census once a walk begun after it completes, without a walk', async () => {
  const { StaticShadowCasters } = await import('../src/game/three/real/light-casters');
  const { periodCityAttachments } = await import('../src/game/three/period-city/attachments');
  const { isStaticCaster } = await import('../src/game/three/real/shadows');
  const scene = new THREE.Scene(), light = new THREE.DirectionalLight();
  light.castShadow = true; light.shadow.mapSize.set(1536, 1536);
  Object.assign(light.shadow.camera, { left: -48, right: 48, top: 60, bottom: -36, near: 1, far: 190 });
  scene.add(light, light.target);
  const box = (name: string) => { const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); m.name = name; m.castShadow = true; return m; };
  const city = new THREE.Group(), wall = box('Period city 38 wall');
  city.add(wall);
  for (let i = 0; i < 60; i++) city.add(new THREE.Object3D());
  scene.add(city);
  const casters = new StaticShadowCasters(), layers = new THREE.Camera().layers.mask;
  // No census yet (the first frame): marked at once, as before.
  casters.update(scene, light, [], 8, .002, false, layers);
  assert.ok(isStaticCaster(wall));
  const census = new SceneCensus(LATE_BIT, 4, 8);
  census.full(scene);
  let walks = 0;
  const traverse = scene.traverse;
  scene.traverse = function (this: THREE.Scene, callback: (object: THREE.Object3D) => void) { walks++; return traverse.call(this, callback); } as typeof traverse;
  const roof = box('Period city 39 roof');
  city.add(roof); periodCityAttachments.value++;
  light.shadow.needsUpdate = false;
  let frames = 0;
  while (!isStaticCaster(roof) && frames < 100) {
    casters.update(scene, light, [], 8, .002, false, layers);
    census.step(scene);
    frames++;
  }
  assert.ok(isStaticCaster(roof), 'marked once the census found it');
  assert.ok(frames > 1, 'not in the frame it streamed in');
  assert.equal(walks, 0, 'no walk of the whole scene');
  assert.ok(light.shadow.needsUpdate, 'the cache redraws with the new set');
  const passes = casters.passes;
  for (let i = 0; i < 40; i++) { casters.update(scene, light, [], 8, .002, false, layers); census.step(scene); }
  assert.equal(casters.passes, passes, 'nothing changed: no new marks');
  census.release();
});

test('second pass: a walk keeps its arrays\' stores (written by index, trimmed once a walk completes)', () => {
  const scene = new THREE.Scene(), light = new THREE.DirectionalLight();
  light.castShadow = true;
  const meshes = Array.from({ length: 40 }, () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry());
    mesh.castShadow = true; markStaticCaster(mesh);
    return mesh;
  });
  scene.add(light, ...meshes);
  const census = new SceneCensus(1 << 4, 1, 1);
  census.full(scene);
  assert.equal(census.staticCasters.length, 40);
  census.full(scene);
  // The lists shrink to exactly what remains (no stale entries past the walk's count) and grow back.
  for (const mesh of meshes.slice(10)) scene.remove(mesh);
  census.full(scene);
  assert.deepEqual(census.staticCasters, meshes.slice(0, 10));
  assert.deepEqual(census.casterMeshes, meshes.slice(0, 10));
  assert.deepEqual(census.lights, [light]);
  census.full(scene);
  assert.deepEqual(census.staticCasters, meshes.slice(0, 10));
  scene.add(...meshes.slice(10));
  for (let i = 0; i < 200 && !census.step(scene); i++);
  for (let i = 0; i < 200 && !census.step(scene); i++);
  assert.deepEqual(census.staticCasters, meshes);
  census.release();
  const source = readFileSync(new URL('../src/game/three/real/scene-census.ts', import.meta.url), 'utf8');
  const walk = source.slice(source.indexOf('private begin('), source.indexOf('\n}\n', source.indexOf('private advance(')));
  assert.ok(!/\.length = 0|\.push\(|\.pop\(/.test(walk), 'no array emptied, pushed or popped in the walk');
});

test('second pass: levelForView walks its levels by index (no iterator a draw)', () => {
  const source = readFileSync(new URL('../src/game/three/detail-levels.ts', import.meta.url), 'utf8');
  const start = source.indexOf('export function levelForView'), body = source.slice(start, source.indexOf('\n}\n', start));
  assert.ok(!/for \(const \w+ of levels\)/.test(body));
});

test('sixth pass: the census walks a 90th of the scene a frame, and a 30th from a reader\'s wait until a walk begun after it ends', () => {
  // Round 27 sixth pass: at least 512 objects a frame walked Tokyo's 15.7k in 31 frames, 0.08 ms of every frame, though
  // its readers (LIGHT's marks, the car layer's plan) wait only after a change. Now 175 a frame (a walk in 1.5 s, as the
  // census was meant to); a reader that starts waiting (reads `begun`) drops the walk under way, and the walks go at a
  // 30th until one begun after the read completes: the wait is one walk of 30 frames, not up to two of 31.
  const scene = new THREE.Scene();
  for (let i = 0; i < 15699; i++) scene.add(new THREE.Object3D());
  const census = new SceneCensus(LATE_BIT);
  census.full(scene);
  assert.equal(census.stepSize, 175, 'a 90th of the 15.7k objects a frame while no one waits');
  let steps = 0;
  while (!census.step(scene)) steps++;
  assert.equal(steps + 1, 90, 'a walk in 90 frames');
  for (let i = 0; i < 40; i++) census.step(scene); // A walk under way.
  const waited = census.begun;
  assert.equal(census.stepSize, 524, 'a 30th while a reader waits');
  steps = 0;
  while (!(census.walks > waited)) { census.step(scene); steps++; assert.ok(steps < 200); }
  assert.equal(steps, 30, 'one walk begun after the read, at the hurried pace');
  assert.equal(census.stepSize, 175, 'and back to the slow pace');
  // Readers that start waiting every frame (the car layer's plan, stale while the city streams chunks in) do not drop
  // the hurried walk another reader waits for: walks still complete, one in 30 frames.
  const before = census.walks;
  let longest = 0, since = 0;
  for (let i = 0; i < 300; i++) {
    const waitedNow = census.begun, walks = census.walks;
    census.step(scene);
    since = census.walks > walks ? 0 : since + 1;
    longest = Math.max(longest, since);
    assert.ok(waitedNow >= walks);
  }
  assert.ok(census.walks - before >= 9, `walks completed while read every frame: ${census.walks - before}`);
  assert.ok(longest <= 31, `the longest wait for a walk: ${longest} frames`);
  census.release();
});
