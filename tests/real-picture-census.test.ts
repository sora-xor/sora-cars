import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { SceneCensus } from '../src/game/three/real/scene-census';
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
  assert.ok(!pass.includes('scene.traverse('), 'no whole-scene traverse');
  assert.ok(!/frame % 120/.test(pass), 'no periodic rescan');
  assert.ok(pass.includes('census.step(scene)'));
});
