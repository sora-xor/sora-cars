import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { RAIL_DAY, RAIL_STEEL, applyRailFinish, railDayShare, setRailBeam } from '../src/game/three/rail-finish';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
const steel = () => new THREE.MeshStandardMaterial({ ...RAIL_STEEL });
const luminance = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

test('round twenty-two: with no day share the beam mesh is on the posts’ own steel material, as built', () => {
  const posts = steel(), beam = steel(), rails = new THREE.Mesh(new THREE.BufferGeometry(), posts);
  for (const off of [0, -1, Number.NaN, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY]) {
    setRailBeam(rails, posts, beam, off);
    // The same material object, not a copy with equal values: a second material changes three.js's draw order.
    assert.equal(rails.material, posts, `share ${off}`);
  }
  // Day, then night again (or the switch turned off): back on the posts' material, which was never written to.
  setRailBeam(rails, posts, beam, 0.6);
  assert.equal(rails.material, beam);
  setRailBeam(rails, posts, beam, 0);
  assert.equal(rails.material, posts);
  const built = steel();
  assert.deepEqual(posts.color.toArray(), built.color.toArray());
  assert.equal(posts.metalness, built.metalness);
  assert.equal(posts.roughness, built.roughness);
  assert.deepEqual([RAIL_STEEL.color, RAIL_STEEL.metalness, RAIL_STEEL.roughness], ['#727b80', 0.65, 0.55]);
});

test('round twenty-two: by day the beam is a lighter, half-metallic grey as smooth as the steel, and the change is monotonic', () => {
  const posts = steel(), beam = steel(), rails = new THREE.Mesh(new THREE.BufferGeometry(), posts);
  const day = new THREE.Color(RAIL_DAY.color), base = new THREE.Color(RAIL_STEEL.color);
  for (const full of [1, 2]) {
    setRailBeam(rails, posts, beam, full);
    assert.equal(rails.material, beam);
    assert.deepEqual(beam.color.toArray(), day.toArray());
    assert.equal(beam.metalness, RAIL_DAY.metalness);
    assert.equal(beam.roughness, RAIL_DAY.roughness);
  }
  // Still half metal and no rougher than the steel: a matte finish (metalness .3, roughness .7) lost the highlight
  // on the upper fold (Umagaeshi, the maples).
  assert.ok(RAIL_DAY.metalness < RAIL_STEEL.metalness && RAIL_DAY.metalness >= 0.45);
  assert.ok(RAIL_DAY.roughness <= RAIL_STEEL.roughness);
  assert.ok(luminance(day) > luminance(base));
  // Judged on the sheets at this lightness: paler (#a9adb2) the lit fold went near-white cream.
  assert.ok(luminance(day) < 1.75 * luminance(base));
  let last = { metalness: Infinity, roughness: Infinity, light: -Infinity };
  for (let i = 1; i <= 10; i++) {
    setRailBeam(rails, posts, beam, i / 10);
    const now = { metalness: beam.metalness, roughness: beam.roughness, light: luminance(beam.color) };
    assert.ok(now.metalness <= last.metalness && now.roughness <= last.roughness && now.light >= last.light, `step ${i}`);
    last = now;
  }
  // The finish alone: 0 writes the steel's values exactly, whatever was set before.
  applyRailFinish(beam, 1);
  applyRailFinish(beam, 0);
  const built = steel();
  assert.deepEqual(beam.color.toArray(), built.color.toArray());
  assert.equal(beam.metalness, built.metalness);
  assert.equal(beam.roughness, built.roughness);
});

test('round twenty-two: the day share follows the golden hours or a dawn, and is 0 at night and dusk', () => {
  assert.equal(railDayShare(0, 0), 0);
  assert.equal(railDayShare(0.4, 0.1), 0.4);
  assert.equal(railDayShare(0.1, 0.7), 0.7);
  assert.equal(railDayShare(1, 1), 1);
  assert.equal(railDayShare(3, 0), 1);
  assert.equal(railDayShare(-2, -1), 0);
  assert.equal(railDayShare(Number.NaN, 0.25), 0.25);
  assert.equal(railDayShare(Number.NaN, Number.NaN), 0);
});

test('round twenty-two: the world builds the rail as before and drives only the beam, behind railDay', async () => {
  const world = await source('game/three/world.ts');
  // The posts and the beam are built on one steel material, as they were.
  assert.match(world, /const railMaterial = new THREE\.MeshStandardMaterial\(\{ color: '#727b80', roughness: 0\.55, metalness: 0\.65 \}\);/);
  assert.match(world, /this\.posts = new THREE\.InstancedMesh\(new THREE\.BoxGeometry\(0\.12, 0\.85, 0\.13\), railMaterial, 208\);/);
  assert.match(world, /this\.rails = new THREE\.InstancedMesh\(guardrailGeometry\(\), railMaterial, 200\);/);
  assert.match(world, /this\.railBeam = new THREE\.MeshStandardMaterial\(\{ \.\.\.RAIL_STEEL \}\);/);
  assert.match(world, /this\.railBeam\.emissive\.setHex\(iroha \? 0xb4a59a : 0\)/, 'the silver finish resets on leaving Irohazaka');
  // On by default; 0 is the A/B value. Set where the light is, from the golden hours and the sunrise.
  assert.match(world, /\n  railDay = 1;\n/);
  assert.match(world, /setRailBeam\(this\.rails, this\.posts\.material as THREE\.Material, this\.railBeam, this\.railDay \* railDayShare\(golden, sunrise\)\);/);
  assert.equal(world.match(/setRailBeam\(/g)?.length, 1);
});
