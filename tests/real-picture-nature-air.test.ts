import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { AIR_CLEAR, AIR_FALLING, AIR_SLOTS, AirLeaves, SWIRL_LIFE } from '../src/game/three/real/nature-air';
import { leafDrift, leafFall, type LeafSite } from '../src/game/three/real/nature-leaves';
import { airLeafShare } from '../src/game/three/real/nature-litter';

// Round 27, fifth pass: the leaves in the air on the autumn routes (real/nature-air.ts).

/** A straight road along +z (across is +x), a wood each side, leaves on [0, 1000). */
function straight(half = 3.6): LeafSite {
  return { length: 1000, circuit: false, from: 0, to: 1000, ranges: [[0, 1000]], oneWay: true, cover: () => 'wood',
    pose: p => ({ x: 0, y: 0, z: p, heading: 0, width: half }) };
}
/** The leaves drawn: their positions and sizes. */
function drawn(air: AirLeaves) {
  const mesh = air.mesh!, m = new THREE.Matrix4(), position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3();
  return Array.from({ length: air.leaves }, (_, i) => { mesh.getMatrixAt(i, m); m.decompose(position, quaternion, scale); return { ...position, size: scale.x }; });
}

test('air: none without a course; falling under the crowns, the same leaves at a moment however the clock got there', () => {
  const air = new AirLeaves();
  air.setCourse(null);
  air.update(100, new THREE.Vector3(0, 3, 90), 5);
  assert.equal(air.mesh, null, 'no mesh, no material on a course without leaves');
  air.setCourse(straight());
  // Made and drawn (with no leaf) at once, so the course's warm-up compiles it.
  assert.equal(air.mesh!.visible, true);
  assert.equal(air.leaves, 0);
  // Always drawn whole, whatever the clock (the switch proof's triangles): every slot, the empty ones folded to a point.
  assert.equal(air.mesh!.count, AIR_SLOTS);
  const camera = new THREE.Vector3(0, 3, 93);
  air.update(100, camera, 40);
  const now = drawn(air);
  assert.ok(now.length > 15 && now.length <= AIR_FALLING, `${now.length} leaves in the air`);
  for (const leaf of now) {
    assert.ok(leaf.y >= 0 && leaf.y < 9, `under the crowns (${leaf.y})`);
    assert.ok(leaf.z > 100 - 12 && leaf.z < 100 + 50, `round the camera (${leaf.z})`);
    assert.ok(leaf.size > 0 && leaf.size <= .146, 'a leaf, half as large again as on the road');
  }
  // Another world, its clock run frame by frame to the same moment: the same leaves (time-based, no history).
  const other = new AirLeaves();
  other.setCourse(straight());
  for (let t = 30; t < 40; t += 1 / 60) other.update(100, camera, t);
  other.update(100, camera, 40);
  assert.deepEqual(drawn(other), now);
  // They move with the clock: half a second on, the same leaves have sunk.
  air.update(100, camera, 40.5);
  const later = drawn(air);
  assert.ok(later.length > 10 && later.some((leaf, i) => now[i] && leaf.y < now[i]!.y - .2), 'sinking');
  assert.equal(air.mesh!.count, AIR_SLOTS);
  const matrices = air.mesh!.instanceMatrix.array;
  for (let i = air.leaves * 16; i < AIR_SLOTS * 16; i++) assert.equal(matrices[i], 0, 'an empty slot is a point');
});

test('air: none in the cabin camera\'s face, fewer on the ladder\'s lower rungs and with the option off', () => {
  const air = new AirLeaves();
  air.setCourse(straight());
  let nearest = Infinity, total = 0;
  for (let t = 0; t < 60; t += .25) {
    // The bumper camera 0.9 m over the road, looking along it.
    const camera = new THREE.Vector3(.8, .9, 104);
    air.update(102, camera, t);
    for (const leaf of drawn(air)) { nearest = Math.min(nearest, Math.hypot(leaf.x - camera.x, leaf.y - camera.y, leaf.z - camera.z)); total++; }
  }
  assert.ok(nearest >= AIR_CLEAR, `the nearest leaf ${nearest.toFixed(2)} m from the camera`);
  airLeafShare.value = .5;
  let half = 0;
  try {
    for (let t = 0; t < 60; t += .25) { air.update(102, new THREE.Vector3(.8, .9, 104), t); half += air.leaves; }
  } finally { airLeafShare.value = 1; }
  assert.ok(half < .7 * total && half > .3 * total, `${half} on the rung against ${total}`);
  airLeafShare.value = 0;
  try { air.update(102, new THREE.Vector3(.8, .9, 104), 3); assert.equal(air.mesh!.visible, false); } finally { airLeafShare.value = 1; }
});

test('air: a car crossing a deep drift at speed lifts a swirl that settles within two seconds; slow or in the lane, none', () => {
  const half = 3.6, site = straight(half);
  // A stretch where the +x kerb's drift lies deep.
  let p = 50;
  while (leafFall(p - 1.5) * leafDrift(p - 1.5, 1) < .6 && p < 900) p += .5;
  assert.ok(p < 900, 'a deep drift');
  const run = (lateral: number, speed: number) => {
    const air = new AirLeaves();
    air.setCourse(site);
    const camera = new THREE.Vector3(0, 2.7, p - 12), calm = new AirLeaves();
    calm.setCourse(site);
    let most = 0;
    // The car runs .4 s over the drift, then the field stops beyond the window: the swirl falls back.
    for (let t = 10; t < 10.4; t += 1 / 60) {
      const car = { p: p + (t - 10.2) * speed, lateral };
      air.update(p - 5, camera, t, [car]); calm.update(p - 5, camera, t, []);
      most = Math.max(most, air.leaves - calm.leaves);
    }
    let after = 0;
    for (let t = 10.4; t < 10.4 + SWIRL_LIFE + .1; t += 1 / 60) {
      air.update(p - 5, camera, t, [{ p: 2000, lateral }]); calm.update(p - 5, camera, t, []);
      after = air.leaves - calm.leaves;
    }
    return { most, after };
  };
  const fast = run(half - .5, 28);
  assert.ok(fast.most >= 6, `${fast.most} leaves lifted`);
  assert.equal(fast.after, 0, 'settled and gone');
  assert.equal(run(half - .5, 8).most, 0, 'too slow');
  assert.equal(run(.5, 28).most, 0, 'in the lane, off the drift');
  assert.ok(AIR_SLOTS >= AIR_FALLING + 24);
});
