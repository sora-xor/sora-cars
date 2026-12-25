import assert from 'node:assert/strict';
import test from 'node:test';
import type { PeriodCityCourse, PeriodDistrict } from '../src/game/three/period-city/layout';

/**
 * Round 27 ROAD, fourth pass: the period paint and furniture planner (real/road-marks.ts) on synthetic courses. A course
 * is built from straight and turning runs; districts are given by progress.
 */
type Run = readonly [length: number, turn: number];
function course(runs: readonly Run[], width = 4.2, circuit = false): PeriodCityCourse {
  const poses: { p: number; x: number; y: number; z: number; heading: number; width: number }[] = [];
  let p = 0, x = 0, z = 0, heading = 0;
  poses.push({ p, x, y: 0, z, heading, width });
  for (const [length, turn] of runs) {
    const steps = Math.max(1, Math.round(length / 2));
    for (let i = 0; i < steps; i++) {
      const d = length / steps;
      heading += turn / steps;
      x += Math.sin(heading) * d; z += Math.cos(heading) * d; p += d;
      poses.push({ p, x, y: 0, z, heading, width });
    }
  }
  return { length: p, circuit, poses };
}
const town = (): PeriodDistrict => 'town';

test('gold pairs stay continuous on the three illustrated approaches and leave the rest of the plan alone', async () => {
  const { planRoadMarks, CENTRE, MARK_BUCKET } = await import('../src/game/three/real/road-marks');
  const input = { course: course([[6800, 0]]), districtAt: town, crossings: [1230, 3836, 6062], bridges: [], oneWay: false };
  const plain = planRoadMarks(input);
  for (const [route, from, to] of [
    ['nara-1986', 1045, 1445], ['kyoto-1986', 5488, 6528], ['aizu-wakamatsu-1986', 3325, 4485],
  ] as const) {
    const plan = planRoadMarks({ ...input, route });
    const expected = plain.zones.slice();
    for (let k = 0; k < plan.buckets; k++) {
      const p = (k + .5) * MARK_BUCKET;
      if (p >= from && p < to) expected[k * 4] = CENTRE.double;
    }
    assert.deepEqual(plan.zones, expected, route);
    assert.deepEqual(plan.marks, plain.marks);
    assert.deepEqual(plan.furniture, plain.furniture);
    assert.deepEqual(planRoadMarks({ ...input, route, oneWay: true }).zones, plain.zones);
  }
});

test('fourth pass: 止まれ and its stop bar before a town corner, in each approach, never at the corner itself', async () => {
  const { planRoadMarks, WORD } = await import('../src/game/three/real/road-marks');
  const c = course([[600, 0], [24, Math.PI / 2], [600, 0]]);
  const plan = planRoadMarks({ course: c, districtAt: town, crossings: [], bridges: [], oneWay: false });
  const corner = plan.corners.find(k => k.kind === 'corner');
  assert.ok(corner, 'the 90-degree turn in town is a corner');
  const stops = plan.marks.filter(m => m.word === WORD.stop);
  assert.deepEqual(stops.map(m => m.travel).sort(), [-1, 1], 'one in each approach');
  for (const m of stops) {
    // The lettering lies before the corner along its own traffic, 13-20 m out; it reads toward the corner.
    const before = m.travel * (corner.p - m.p);
    assert.ok(before > 13 && before < 20, `止まれ ${before.toFixed(1)} m before the corner`);
    assert.equal(m.side, m.travel, 'on its own side of a two-way road');
  }
  // Deterministic: the same course gives the same plan.
  assert.deepEqual(planRoadMarks({ course: c, districtAt: town, crossings: [], bridges: [], oneWay: false }).marks, plan.marks);
});

test('fourth pass: no lettering near a hairpin apex, no bus stop on a bridge, 30 on the mountain and 40 in town', async () => {
  const { planRoadMarks, WORD, BUS_BOX } = await import('../src/game/three/real/road-marks');
  // Town for the first 1200 m, then a mountain road with a hairpin at about 1800 m.
  const c = course([[1500, 0], [300, 0], [30, Math.PI], [900, 0]]);
  const districtAt = (p: number): PeriodDistrict => p < 1200 ? 'town' : 'forest';
  const bridge = { p: 600, half: 30 };
  const plan = planRoadMarks({ course: c, districtAt, crossings: [], bridges: [bridge], oneWay: false });
  const hairpin = plan.corners.find(k => k.kind === 'hairpin');
  assert.ok(hairpin && hairpin.p > 1790 && hairpin.p < 1850, 'the 180-degree turn is one hairpin');
  for (const m of plan.marks) assert.ok(Math.abs(m.p - hairpin.p) > 40, `lettering at ${m.p} keeps off the apex`);
  for (const m of plan.marks.filter(m => m.word === WORD.bus)) {
    const [a, b] = m.travel > 0 ? [m.p + BUS_BOX.from, m.p + BUS_BOX.to] : [m.p - BUS_BOX.to, m.p - BUS_BOX.from];
    assert.ok(b < bridge.p - bridge.half - 4 || a > bridge.p + bridge.half + 4, `bus box ${a}-${b} off the bridge`);
  }
  const speeds = plan.marks.filter(m => m.word === WORD.forty || m.word === WORD.thirty);
  assert.ok(speeds.some(m => m.word === WORD.forty && m.p < 1150), '40 in town');
  assert.ok(speeds.some(m => m.word === WORD.thirty && m.p > 1250), '30 on the mountain');
  for (const m of speeds) assert.equal(m.word, districtAt(m.p) === 'town' ? WORD.forty : WORD.thirty, `the limit at ${m.p}`);
  // The mountain's furniture: delineators on both rails, chevrons round the hairpin's outside (the turn is left, so the
  // right side), a mirror at the peak where the city stands none, and kilometre posts.
  const kinds = new Set(plan.furniture.map(f => f.kind));
  for (const kind of ['delineator', 'chevron', 'mirror', 'km-post'] as const) assert.ok(kinds.has(kind), kind);
  for (const f of plan.furniture.filter(f => f.kind === 'chevron')) assert.equal(f.side, -1, 'chevrons on the outside');
  const cityMirrors = planRoadMarks({ course: c, districtAt, crossings: [], bridges: [bridge], oneWay: false, cityMirrors: () => true });
  assert.ok(!cityMirrors.furniture.some(f => f.kind === 'mirror'), 'no second mirror where the period city stands one');
});

test('fourth pass: a one-way road letters both lanes for the one traffic; the zone row carries the shopping edge and cat\'s-eyes', async () => {
  const { planRoadMarks, roadMarkRows, WORD, MARK_BUCKET } = await import('../src/game/three/real/road-marks');
  const c = course([[2000, 0]]);
  const districtAt = (p: number, side: -1 | 1): PeriodDistrict => p < 1000 ? side > 0 ? 'kanda' : 'office' : 'forest';
  const oneWay = planRoadMarks({ course: c, districtAt, crossings: [], bridges: [], oneWay: true });
  for (const m of oneWay.marks) assert.equal(m.travel, 1, 'all one way');
  const speed = oneWay.marks.filter(m => m.word === WORD.thirty);
  assert.ok(speed.length >= 2 && speed.some(m => m.side < 0) && speed.some(m => m.side > 0), 'both lanes lettered');
  const plan = planRoadMarks({ course: c, districtAt, crossings: [], bridges: [], oneWay: false });
  const rows = roadMarkRows(plan), n = plan.buckets;
  const zone = (p: number) => Array.from(rows.slice((2 * n + Math.floor(p / MARK_BUCKET)) * 4, (2 * n + Math.floor(p / MARK_BUCKET)) * 4 + 4));
  assert.equal(zone(500)[1], 1, 'the left side (kanda) shops: its edge painted yellow, the right (offices) not');
  assert.equal(zone(500)[2], 0, 'no cat\'s-eyes in town');
  assert.equal(zone(1500)[2], 1, 'cat\'s-eyes on the mountain');
  // A lettered bucket holds its mark's start, word and traffic on its side's row.
  const m = plan.marks[0]!, k = Math.floor((m.p + m.travel) / MARK_BUCKET), row = m.side > 0 ? 0 : 1;
  assert.deepEqual(Array.from(rows.slice((row * n + k) * 4, (row * n + k) * 4 + 3)), [m.p, m.word + 1, m.travel]);
});

test('fourth pass: the furniture is one static shadow-casting mesh per course, its atlas released with the next course', async () => {
  const { planRoadMarks } = await import('../src/game/three/real/road-marks');
  const { buildRealRoadFurniture } = await import('../src/game/three/real/road-furniture');
  const { isStaticCaster } = await import('../src/game/three/real/shadows');
  const c = course([[1500, 0], [300, 0], [30, Math.PI], [900, 0]]);
  const plan = planRoadMarks({ course: c, districtAt: p => p < 1200 ? 'town' : 'forest', crossings: [], bridges: [], oneWay: false });
  const first = buildRealRoadFurniture(plan, c);
  assert.ok(first && first.castShadow && isStaticCaster(first), 'a static caster');
  assert.ok(first.geometry.getAttribute('position').count > 1000);
  const atlas = first.material instanceof Array ? null : (first.material as import('three').MeshStandardMaterial).map;
  let released = false;
  atlas?.addEventListener('dispose', () => { released = true; });
  buildRealRoadFurniture(plan, c);
  assert.ok(released, 'the previous course\'s atlas is disposed');
});

test('Iroha keeps the approach arrows clear of kana boards and the mirror', async () => {
  const { planRoadMarks } = await import('../src/game/three/real/road-marks');
  const route = { route: 'irohazaka-1986', course: course([[200, 0], [34, Math.PI], [200, 0]]),
    districtAt: () => 'forest' as const, crossings: [], bridges: [], oneWay: true };
  const plan = planRoadMarks(route), apex = plan.corners[0]!.p;
  const arrows = plan.furniture.filter(item => item.kind === 'chevron');
  assert.deepEqual(arrows.map(f => f.p - apex), [-15, -5, 10]);
  assert.ok(arrows.every(f => f.side === -1 && f.compact));
  const marked = planRoadMarks({ ...route, markers: [{ p: apex - 14, side: -1 }] });
  assert.equal(marked.furniture.filter(f => f.kind === 'chevron').length, 2);
});

test('chevrons keep their full atlas colour and only mirror the print for the other direction', async () => {
  const { planRoadMarks } = await import('../src/game/three/real/road-marks');
  const { buildRealRoadFurniture } = await import('../src/game/three/real/road-furniture');
  const c = course([[120, 0]]);
  const plan = planRoadMarks({ course: c, districtAt: null, crossings: [], bridges: [], oneWay: false });
  for (const travel of [-1, 1] as const) {
    const mesh = buildRealRoadFurniture({ ...plan, furniture: [{ kind: 'chevron', p: 60, side: 1, travel }] }, c)!;
    const uv = mesh.geometry.getAttribute('uv'), color = mesh.geometry.getAttribute('color');
    const front = Array.from({ length: uv.count }, (_, i) => i).filter(i => uv.getX(i) >= .75);
    assert.equal(front.length, 6, 'one printed face');
    for (const i of front) assert.deepEqual([color.getX(i), color.getY(i), color.getZ(i)], [1, 1, 1]);
    assert.equal(Math.sign(uv.getX(front[1]!) - uv.getX(front[0]!)), travel);
    assert.ok(color.getX(front[5]! + 1) < .1, 'the back stays charcoal');
    mesh.geometry.dispose();
  }
});

test('delineators sit on the post grid, including a circuit with a fractional rail spacing', async () => {
  const { planRoadMarks } = await import('../src/game/three/real/road-marks');
  const { buildRealRoadFurniture } = await import('../src/game/three/real/road-furniture');
  for (const loop of [false, true]) {
    const c = course([[103, 0]], 4.2, loop);
    const plan = planRoadMarks({ course: c, districtAt: null, crossings: [], bridges: [], oneWay: false });
    const mesh = buildRealRoadFurniture({ ...plan, furniture: [{ kind: 'delineator', p: 80, side: 1, travel: 1 }] }, c)!;
    mesh.geometry.computeBoundingBox();
    const bounds = mesh.geometry.boundingBox!;
    assert.ok(Math.abs((bounds.min.x + bounds.max.x) / 2 - 4.8) < 1e-4);
    assert.ok(Math.abs((bounds.min.z + bounds.max.z) / 2 - (loop ? 16 * 103 / 21 : 80)) < 1e-4);
    assert.ok(bounds.min.y <= .855 && bounds.max.y > 1, 'foot touches the post and lens clears the beam');
    mesh.geometry.dispose();
  }
});

test('fourth pass: the pipe rails are static shadow casters, refilled only when the world\'s window steps', async () => {
  const THREE = await import('three');
  const { PedestrianRails } = await import('../src/game/three/infrastructure');
  const { isStaticCaster } = await import('../src/game/three/real/shadows');
  const rails = new PedestrianRails(8, () => {});
  assert.ok(isStaticCaster(rails.rails) && isStaticCaster(rails.posts), 'in the cached static map, not the moving one');
  const fill = (course: object, key: number, from: number) => {
    const filled = rails.begin(course, key);
    for (let i = 0; i < 3; i++) rails.add(new THREE.Vector3(0, .7, from - 5 * i), new THREE.Vector3(0, .7, from - 5 * i - 5), 0);
    rails.end();
    return filled;
  };
  const a = {}, b = {};
  assert.equal(fill(a, 4, 0), true, 'the first frame fills');
  const version = rails.rails.instanceMatrix.version, m = new THREE.Matrix4(), at = new THREE.Vector3();
  // The car moves on inside the step: the runs stay where they were filled, the batch untouched.
  assert.equal(fill(a, 4, -2), false);
  assert.equal(rails.rails.instanceMatrix.version, version);
  rails.rails.getMatrixAt(0, m); assert.ok(Math.abs(at.setFromMatrixPosition(m).z + 2.5) < 1e-6);
  assert.equal(rails.rails.count, 3);
  // A step of the window, or another course, refills.
  assert.equal(fill(a, 5, -100), true);
  rails.rails.getMatrixAt(0, m); assert.ok(Math.abs(at.setFromMatrixPosition(m).z + 102.5) < 1e-6);
  assert.equal(fill(b, 5, 0), true);
  assert.ok(rails.rails.instanceMatrix.version > version);
  const world = (await import('node:fs')).readFileSync(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.ok(world.includes('pipes?.begin(course, Math.floor(railStart / 20));'), 'the world holds a 100 m window');
});

test('fourth pass: a bridge\'s expansion joints stand at its deck ends in the marks table, and the asphalt reads them', async () => {
  const { planRoadMarks, roadMarkRows, MARK_BUCKET } = await import('../src/game/three/real/road-marks');
  const c = course([[1500, 0]]);
  const plan = planRoadMarks({ course: c, districtAt: () => 'town', crossings: [], bridges: [{ p: 700, half: 20 }], oneWay: false });
  const rows = roadMarkRows(plan), n = plan.buckets;
  const joints = new Set<number>();
  for (let k = 0; k < n; k++) if (rows[k * 4 + 3]) joints.add(rows[k * 4 + 3]! - 1);
  assert.deepEqual([...joints].sort((a, b) => a - b), [676, 724], 'the deck ends (the channel and 4 m of abutment each side)');
  for (const e of joints) for (const d of [-.3, .3]) assert.equal(rows[Math.floor((e + d) / MARK_BUCKET) * 4 + 3], e + 1, 'in every bucket the joint touches');
  const none = roadMarkRows(planRoadMarks({ course: c, districtAt: () => 'town', crossings: [], bridges: [], oneWay: false }));
  for (let k = 0; k < n; k++) assert.equal(none[k * 4 + 3], 0, 'no bridge, no joint');
  const road = (await import('node:fs')).readFileSync(new URL('../src/game/three/real/road.ts', import.meta.url), 'utf8');
  assert.ok(road.includes('sJointP = texelFetch(soraRealCrossings, ivec2(sBucket, 2), 0).a - 1.;'));
});
