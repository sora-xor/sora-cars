import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { SceneCensus } from '../src/game/three/real/scene-census';

const LATE_BIT = 1 << 4;

/** A key light, a city group with one wall and enough plain objects that a census walk takes several frames. */
function street() {
  const scene = new THREE.Scene(), light = new THREE.DirectionalLight();
  light.castShadow = true; light.shadow.mapSize.set(1536, 1536);
  Object.assign(light.shadow.camera, { left: -48, right: 48, top: 60, bottom: -36, near: 1, far: 190 });
  scene.add(light, light.target);
  const box = (name: string) => { const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); m.name = name; m.castShadow = true; return m; };
  const city = new THREE.Group(), wall = box('Period city 38 wall');
  city.add(wall);
  for (let i = 0; i < 60; i++) city.add(new THREE.Object3D());
  scene.add(city);
  return { scene, light, city, wall, box };
}

test('third pass: a reset (course start, seek) marks the chunks it built in the same frame, from a whole walk', async () => {
  const { StaticShadowCasters } = await import('../src/game/three/real/light-casters');
  const { periodCityAttachments } = await import('../src/game/three/period-city/attachments');
  const { isStaticCaster } = await import('../src/game/three/real/shadows');
  const s = street(), casters = new StaticShadowCasters(), layers = new THREE.Camera().layers.mask;
  casters.update(s.scene, s.light, [], 8, .002, false, layers);
  const census = new SceneCensus(LATE_BIT, 4, 8);
  census.full(s.scene);
  census.step(s.scene); // A walk under way, begun before the reset.
  assert.equal(census.wholeWanted, false);
  // The reset's frame: world.ts asks for a whole walk, the city builds its window at once, LIGHT marks.
  census.requestWhole();
  const roof = s.box('Period city 39 roof');
  s.city.add(roof); periodCityAttachments.value++;
  casters.update(s.scene, s.light, [], 8, .002, false, layers);
  assert.ok(isStaticCaster(roof), 'marked in the reset\'s own frame (a fresh page\'s world and a rebuilt one agree)');
  // The real pass walks whole on its draw: its static list (held back from the moving map) has the new caster at once.
  assert.equal(census.wholeWanted, true);
  census.full(s.scene);
  assert.equal(census.wholeWanted, false, 'a whole walk answers the request');
  assert.ok(census.staticCasters.includes(roof));
  census.release();
});

test('third pass: a streamed chunk still waiting for its walk is marked at once by a reset that attaches nothing', async () => {
  const { StaticShadowCasters } = await import('../src/game/three/real/light-casters');
  const { periodCityAttachments } = await import('../src/game/three/period-city/attachments');
  const { isStaticCaster } = await import('../src/game/three/real/shadows');
  const s = street(), casters = new StaticShadowCasters(), layers = new THREE.Camera().layers.mask;
  casters.update(s.scene, s.light, [], 8, .002, false, layers);
  const census = new SceneCensus(LATE_BIT, 4, 8);
  census.full(s.scene);
  const roof = s.box('Period city 39 roof');
  s.city.add(roof); periodCityAttachments.value++;
  casters.update(s.scene, s.light, [], 8, .002, false, layers);
  assert.ok(!isStaticCaster(roof), 'a streamed chunk waits for a walk begun after it (second pass)');
  census.requestWhole();
  casters.update(s.scene, s.light, [], 8, .002, false, layers);
  assert.ok(isStaticCaster(roof), 'the reset does not leave the wait to the walk\'s phase');
  census.release();
});

test('fourth pass: a reset during a wait with a second chunk queued (LIGHT\'s re-arm) marks both at once and ends the wait and the re-arm', async () => {
  const { StaticShadowCasters } = await import('../src/game/three/real/light-casters');
  const { periodCityAttachments } = await import('../src/game/three/period-city/attachments');
  const { isStaticCaster } = await import('../src/game/three/real/shadows');
  const s = street(), casters = new StaticShadowCasters(), layers = new THREE.Camera().layers.mask;
  casters.update(s.scene, s.light, [], 8, .002, false, layers);
  const census = new SceneCensus(LATE_BIT, 4, 8);
  census.full(s.scene);
  const stream = (name: string) => { const roof = s.box(name); s.city.add(roof); periodCityAttachments.value++; return roof; };
  try {
    const first = stream('Period city 39 roof');
    casters.update(s.scene, s.light, [], 8, .002, false, layers);
    census.step(s.scene);
    const second = stream('Period city 40 roof'); // Arrives while the first waits: queued, not a restarted wait.
    casters.update(s.scene, s.light, [], 8, .002, false, layers);
    assert.ok(!isStaticCaster(first) && !isStaticCaster(second), 'both wait for their walks');
    census.requestWhole();
    casters.update(s.scene, s.light, [], 8, .002, false, layers);
    assert.ok(isStaticCaster(first) && isStaticCaster(second), 'the reset marks both in its own frame');
    census.full(s.scene);
    // Nothing is left pending: walks with no change mark nothing (a re-arm the reset kept would mark once more).
    s.light.shadow.needsUpdate = false;
    for (let frame = 0; frame < 60; frame++) { census.step(s.scene); casters.update(s.scene, s.light, [], 8, .002, false, layers); }
    assert.equal(s.light.shadow.needsUpdate, false, 'no mark after the reset without a change');
    // A later streamed chunk waits one walk again, as before the reset.
    const third = stream('Period city 41 roof');
    casters.update(s.scene, s.light, [], 8, .002, false, layers);
    assert.ok(!isStaticCaster(third), 'a streamed chunk after the reset waits for its walk');
    for (let frame = 0; frame < 60 && !isStaticCaster(third); frame++) { census.step(s.scene); casters.update(s.scene, s.light, [], 8, .002, false, layers); }
    assert.ok(isStaticCaster(third), 'and is marked once a walk begun after it completes');
    // One mark for it: the re-arm queued before the reset is gone (kept, it would wait one more walk and mark again).
    s.light.shadow.needsUpdate = false;
    for (let frame = 0; frame < 60; frame++) { census.step(s.scene); casters.update(s.scene, s.light, [], 8, .002, false, layers); }
    assert.equal(s.light.shadow.needsUpdate, false, 'no second mark for the chunk streamed after the reset');
  } finally {
    census.release(); casters.update(s.scene, s.light, [], 0, 0, false, layers);
  }
});

test('third pass: world.ts asks for the whole walk on a reset; the pass walks whole when asked; the car layer plans again after its walk', () => {
  const world = readFileSync(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.match(world, /if \(reset\) censusOf\(this\.scene\)\?\.requestWhole\(\);/);
  const pass = readFileSync(new URL('../src/game/three/real/pass.ts', import.meta.url), 'utf8');
  assert.match(pass, /if \(compiling \|\| censusNow \|\| census\.wholeWanted\) \{ census\.full\(scene\);/);
  // A plan made from a walk begun before the change (a streamed chunk) is made again once a walk begun after it ends:
  // until then the new chunk's people and lights were missing from the plan, and stayed missing in a still scene.
  const layer = readFileSync(new URL('../src/game/three/real/car-layer.ts', import.meta.url), 'utf8');
  assert.match(layer, /census !== null && planWait >= 0 && census\.walks > planWait/);
});

test('third pass (review 1): a whole walk that drops the walk under way leaves walks numbered as begun, so a wait is one walk', () => {
  const scene = new THREE.Scene();
  for (let i = 0; i < 80; i++) scene.add(new THREE.Object3D());
  const census = new SceneCensus(LATE_BIT, 4, 8);
  census.full(scene);
  // Walks dropped mid-way by whole walks (a hazard spawned, a held group added, a preparation): five times.
  for (let i = 0; i < 5; i++) { census.step(scene); census.step(scene); census.full(scene); }
  census.step(scene); // A walk under way again.
  const begunThen = census.begun;
  let steps = 0;
  while (!(census.walks > begunThen) && steps < 200) { census.step(scene); steps++; }
  // The walk under way ends, the next (begun after the change) is the one waited for: two walks of 81 objects at most.
  assert.ok(census.walks > begunThen);
  assert.ok(steps <= 2 * Math.ceil(81 / census.stepSize) + 1, `waited ${steps} steps: one walk after the one under way, not one per dropped walk`);
  assert.equal(census.walks, census.begun, 'the last walk completed is the last begun');
});

test('third pass: a history reset restarts the pass\'s frame count (the AO turn, jitter, grain and dither after a cut)', () => {
  // A fresh page's pass counted the live race's frames; a rebuilt one counts from 0. The AO turns its samples by the
  // count, so at Irohazaka 9.4% of the frame's pixels (the crowns) differed by more than 12 between them after a seek.
  const pass = readFileSync(new URL('../src/game/three/real/pass.ts', import.meta.url), 'utf8');
  const reset = pass.slice(pass.indexOf('    resetHistory() {'), pass.indexOf('\n', pass.indexOf('    resetHistory() {')));
  assert.match(reset, /frame = 0/);
});

test('third pass (review 2): the static casters held back from the moving map cast again, a caster listed twice included', async () => {
  const { holdBackStaticCasters, restoreStaticCasters, markStaticCaster } = await import('../src/game/three/real/shadows');
  const wall = new THREE.Mesh(), roof = new THREE.Mesh(), sign = new THREE.Mesh();
  wall.castShadow = roof.castShadow = sign.castShadow = true;
  markStaticCaster(wall); markStaticCaster(roof);
  const listed = [wall, roof, wall, sign], saved: boolean[] = [];
  holdBackStaticCasters(listed, saved);
  assert.deepEqual([wall.castShadow, roof.castShadow, sign.castShadow], [false, false, true], 'the static ones held back');
  restoreStaticCasters(listed, saved);
  assert.deepEqual([wall.castShadow, roof.castShadow, sign.castShadow], [true, true, true], 'every one casts again');
  const pass = readFileSync(new URL('../src/game/three/real/pass.ts', import.meta.url), 'utf8');
  assert.match(pass, /holdBackStaticCasters\(staticCasters, staticCasting\)/);
  assert.match(pass, /restoreStaticCasters\(staticCasters, staticCasting\)/);
});

test('third pass: the real picture\'s shadow stand-ins compile as its shadow pass draws them, with no lights in the state', async () => {
  // The real pass draws its shadow maps inside a render of an empty scene (pass.ts renderShadows): three then builds
  // every depth program with no lights and shadowMapEnabled false. Compiled against the race scene's lights, the
  // warm-up's depth programs (26 of Irohazaka's 36 at GO) were never used, and the shadow pass compiled its own in
  // the countdown's frames and mid-race (a crown species, a parked car, a streamed chunk's flora).
  const { compileFor } = await import('../src/game/three/shader-warmup');
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  scene.add(new THREE.DirectionalLight()); scene.fog = new THREE.Fog(0xffffff, 1, 2);
  const targets: THREE.Scene[] = [];
  const renderer = { compileAsync(_group: THREE.Scene, _camera: THREE.Camera, target: THREE.Scene) { targets.push(target); return Promise.resolve(); } } as unknown as THREE.WebGLRenderer;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshDepthMaterial());
  await compileFor(renderer, scene, camera, [mesh], { fog: false, lights: false });
  await compileFor(renderer, scene, camera, [mesh], { fog: false });
  let lights = 0; targets[0]!.traverse(object => { if ((object as THREE.Light).isLight) lights++; });
  assert.equal(lights, 0, 'no lights in the real shadow pass\'s state');
  assert.equal(targets[0]!.fog, null);
  assert.equal(targets[1], scene, 'the other pictures draw shadows inside the scene\'s own render');
  const world = readFileSync(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.equal(world.split('batch(), { fog: false, lights: !this.realActive })').length - 1, 2, 'the course warm-up and a streamed chunk\'s');
});

test('third pass: the course warm-up holds a hazard sign, whose plaster foot nothing else wears', () => {
  const world = readFileSync(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  const arrival = world.slice(world.indexOf('this.treeBatch = new TreeBatch('), world.indexOf('this.sceneryPlaced();'));
  assert.match(arrival, /const warmSign = createSign\(this\.flag\); warmSign\.visible = false; warmSign\.userData\.soraWarm = true; this\.scene\.add\(warmSign\);/);
  // The hazards themselves are made when they come within 410 m, mid-race.
  assert.match(world, /else if \(hazard\.kind === 'sign'\) mesh = createSign\(this\.flag\);/);
});
