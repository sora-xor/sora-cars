import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { setPicture } from '../src/game/three/graphics';
import { realGroundSlope, setRealGroundSlope } from '../src/game/three/real/ground-detail';
import { airLeafShare, LEAF_RUNG_SHARE, litterOptions, roadLeafUniforms, roadLeavesLaid, updateRealLitter } from '../src/game/three/real/nature-litter';
import { QUALITY_LADDER } from '../src/game/three/real/scale';
import { setParkedRung } from '../src/game/three/real/parked-spots';
import {
  LEAF_CHUNK, LEAF_PER_CHUNK, LEAF_STRIDE, leafAcross, leafBend, planLeafChunk, RoadLeaves, TAIL_LAG, type LeafSite,
} from '../src/game/three/real/nature-leaves';

// Round 27, fourth pass: the whole fallen leaves on the autumn roads (real/nature-leaves.ts).

/** A straight road along +z (heading 0: across is +x), `grade` metres up per metre, leaves on [from, to). */
function straight(half = 3.5, grade = 0, ranges: [number, number][] = [[0, 1000]], oneWay = false): LeafSite {
  return { length: 1000, circuit: false, from: 0, to: 1000, ranges, oneWay,
    pose: p => ({ x: 0, y: grade * p, z: p, heading: 0, width: half }) };
}
/** A ring road of `radius` m (a circuit), its +x side the outside, leaves all round. */
function ring(radius: number, half = 3.5): LeafSite {
  const length = 2 * Math.PI * radius;
  return { length, circuit: true, from: 0, to: length, ranges: [[0, length]],
    pose: p => { const a = p / radius; return { x: radius * Math.cos(a) - radius, y: 0, z: radius * Math.sin(a), heading: -a, width: half }; } };
}
/** Every leaf of chunks [first, last): its fields. */
function leaves(site: LeafSite, first: number, last: number) {
  const out = new Float32Array(LEAF_PER_CHUNK * LEAF_STRIDE), all: { x: number; y: number; z: number; n: number[]; size: number; kind: number }[] = [];
  for (let c = first; c < last; c++) {
    const n = planLeafChunk(site, c, out);
    assert.ok(n <= LEAF_PER_CHUNK);
    for (let i = 0; i < n; i++) {
      const o = i * LEAF_STRIDE;
      all.push({ x: out[o]!, y: out[o + 1]!, z: out[o + 2]!, n: [out[o + 3]!, out[o + 4]!, out[o + 5]!], size: out[o + 7]!, kind: out[o + 8]! });
    }
  }
  return all;
}

test('leaves: few in the wheel tracks, more between the lanes and on the lanes\' crowns, most toward the edges', () => {
  // The one-way mountain road (ROAD paints one wide lane each side of the middle): its lanes' middles at .4725 half.
  const half = 3.6, lane = .4725 * half;
  assert.ok(leafAcross(lane - .82, half, true) < .4 * leafAcross(0, half, true), 'a wheel track against the middle of the road');
  assert.ok(leafAcross(lane - .82, half, true) < .4 * leafAcross(lane, half, true), 'a wheel track against its lane\'s crown');
  assert.ok(leafAcross(half - .05, half, true) > leafAcross(lane, half, true), 'the edge against the crown');
  // Two lanes a side: the outer lane's inner wheel track against its crown.
  const outer = .5 * (.48 + .945) * 3.5;
  assert.ok(leafAcross(outer - .82, 3.5) < .4 * leafAcross(outer, 3.5));
});

test('leaves: laid only on the autumn stretches, the same leaves every time, flat on the road, the walkway and the slope', () => {
  const site = straight(3.5, 0, [[30, 60]]);
  assert.equal(leaves(site, 0, 1).length, 0, 'nothing short of the stretch');
  const first = leaves(site, 6, 7), again = leaves(site, 6, 7);
  assert.ok(first.length > 50, `${first.length} leaves on 6 m of the stretch`);
  assert.deepEqual(first, again, 'deterministic');
  for (const leaf of first) {
    assert.ok(leaf.z >= 36 - .2 && leaf.z < 42 + .2, `within its stretch (${leaf.z})`);
    const a = Math.abs(leaf.x);
    if (a <= 3.5 + .25) assert.ok(leaf.y > .01 && leaf.y < .03, `on the road (${leaf.y} at ${a})`);
    else if (a < 3.5 + 1.6) assert.ok(leaf.y > .19 && leaf.y < .21, `on the walkway (${leaf.y} at ${a})`);
    assert.ok(leaf.size > .04 && leaf.size <= .095 * 1.5 + 1e-6, `a leaf a hand across, a few half as large again (${leaf.size})`);
  }
  // On a 10% grade each leaf lies on the road at its own place, tilted as the road is.
  const hill = leaves(straight(3.5, .1), 10, 12);
  for (const leaf of hill) if (Math.abs(leaf.x) <= 3.75) {
    assert.ok(Math.abs(leaf.y - .1 * leaf.z - .013) < .012, `on the slope (${leaf.y} at z ${leaf.z})`);
    assert.ok(Math.abs(leaf.n[2]! + .1 / Math.hypot(1, .1)) < 1e-3 && leaf.n[1]! > .99, 'the road\'s normal');
  }
});

test('leaves: a drift against each kerb, thin in the wheel tracks, and deepest on the inside of a hairpin', () => {
  const half = 3.6, lane = .4725 * half, site = straight(half, 0, [[0, 1000]], true), all = leaves(site, 0, 60);
  const per = (from: number, to: number) => all.filter(l => Math.abs(l.x) >= from && Math.abs(l.x) < to).length / (to - from);
  const kerb = per(half - .35, half + .25), crown = per(lane - .15, lane + .15), track = per(lane - .82 - .15, lane - .82 + .15);
  assert.ok(kerb > 4 * crown, `the gutter's drift (${kerb.toFixed(0)}/m across) against a lane's crown (${crown.toFixed(0)})`);
  assert.ok(track < .5 * crown, `a wheel track (${track.toFixed(0)}) against the crown`);
  // A hairpin 12 m round: its inner side (-x here) carries the deeper drift.
  const bend = leafBend(ring(12), 5);
  assert.equal(bend.inner, -1);
  assert.ok(Math.abs(bend.radius - 12) < .5, `radius ${bend.radius}`);
  const pin = ring(12), chunks = Math.ceil(pin.length / LEAF_CHUNK), round = leaves(pin, 0, chunks);
  const fromCentre = (l: { x: number; z: number }) => Math.hypot(l.x + 12, l.z);
  const inside = round.filter(l => fromCentre(l) < 12 - 3.6 + 2 && fromCentre(l) > 12 - 3.6 - .3).length;
  const outside = round.filter(l => fromCentre(l) > 12 + 3.6 - 2 && fromCentre(l) < 12 + 3.6 + .3).length;
  assert.ok(inside > 1.5 * outside, `the inside's drift (${inside}) against the outside's (${outside})`);
});

test('leaves (fifth pass): the open carriageway strewn twice as thick, in heaps, a third of them larger, more under a wood and blown on from the drifts, the wheel tracks still swept', () => {
  const metres = 600, chunks = metres / LEAF_CHUNK;
  for (const [half, oneWay] of [[3.6, true], [3.5, false]] as const) {
    const all = leaves(straight(half, 0, [[0, 1000]], oneWay), 0, chunks);
    const open = all.filter(l => Math.abs(l.x) < half - .8);
    // The fourth pass laid 9.5 (one-way) and 10.0 (two-way) leaves a metre of road on the open carriageway.
    const perMetre = open.length / metres, before = oneWay ? 9.5 : 10;
    assert.ok(perMetre > 1.8 * before && perMetre < 2.6 * before, `${perMetre.toFixed(1)} leaves a metre between the drifts (before ${before})`);
    // Heaps: counts in half-metre cells vary well beyond even noise's (variance over mean 1).
    const cells = new Map<string, number>();
    for (const l of open) { const key = `${Math.floor(l.x / .5)},${Math.floor(l.z / .5)}`; cells.set(key, (cells.get(key) ?? 0) + 1); }
    const total = Math.floor(2 * (half - .8) / .5) * (metres / .5);
    let sum = 0, sq = 0; for (const v of cells.values()) { sum += v; sq += v * v; }
    const mean = sum / total;
    assert.ok((sq / total - mean * mean) / mean > 1.4, 'in heaps');
    // A share larger, to half as large again, never more.
    const large = open.filter(l => l.size > .095 + 1e-6).length / open.length;
    assert.ok(large > .08 && large < .3, `${(large * 100).toFixed(0)}% larger`);
    // The wheel tracks nearly clean against the crown between them.
    const lane = oneWay ? .4725 * half : .5 * (.48 + .945) * half;
    const per = (a: number, b: number) => all.filter(l => Math.abs(l.x) >= a && Math.abs(l.x) < b).length / (b - a);
    assert.ok(per(lane - .97, lane - .67) < .2 * per(lane - .15, lane + .15), 'the tracks swept');
  }
  // Under a wood each side (the densest crowns) thicker still.
  const wood = { ...straight(3.6, 0, [[0, 1000]], true), cover: () => 'wood' as const };
  const inWood = leaves(wood, 0, chunks).filter(l => Math.abs(l.x) < 3.6 - .8).length / metres;
  assert.ok(inWood > 1.25 * leaves(straight(3.6, 0, [[0, 1000]], true), 0, chunks).filter(l => Math.abs(l.x) < 3.6 - .8).length / metres, 'under a wood');
  // Blown on from the drift: the lane's outer metre and a half carries more where the drift lay thick TAIL_LAG metres back.
  const site = straight(3.6, 0, [[0, 1000]], true), out = new Float32Array(LEAF_PER_CHUNK * LEAF_STRIDE);
  const band = (from: number, to: number) => { let n = 0; for (let c = Math.floor(from / LEAF_CHUNK); c < Math.ceil(to / LEAF_CHUNK); c++) { const count = planLeafChunk(site, c, out); for (let i = 0; i < count; i++) { const x = out[i * LEAF_STRIDE]!, z = out[i * LEAF_STRIDE + 2]!; if (x > 3.6 - 2 && x < 3.6 - .5 && z >= from && z < to) n++; } } return n; };
  // The drift's own depth along the +x kerb (counted against the kerb) and the tail a lag on, in 3 m bins.
  const pairs: [number, number][] = [];
  for (let z = 6; z < 594; z += 3) {
    let drift = 0; for (let c = Math.floor((z - TAIL_LAG) / LEAF_CHUNK); c <= Math.floor((z - TAIL_LAG + 3) / LEAF_CHUNK); c++) { const count = planLeafChunk(site, c, out); for (let i = 0; i < count; i++) { const x = out[i * LEAF_STRIDE]!, lz = out[i * LEAF_STRIDE + 2]!; if (x > 3.6 && x < 3.85 && lz >= z - TAIL_LAG && lz < z - TAIL_LAG + 3) drift++; } }
    pairs.push([drift, band(z, z + 3)]);
  }
  pairs.sort((a, b) => a[0] - b[0]);
  const third = Math.floor(pairs.length / 3), thin = pairs.slice(0, third), thick = pairs.slice(-third);
  const meanOf = (list: [number, number][]) => list.reduce((sum, [, n]) => sum + n, 0) / list.length;
  assert.ok(meanOf(thick) > 1.5 * meanOf(thin), `downwind of the thick drifts ${meanOf(thick).toFixed(1)} against the thin ${meanOf(thin).toFixed(1)}`);
});

test('autumn drifts carry a scarlet fringe on the lane side as well as a pocket against the kerb', () => {
  const half = 3.6, site = straight(half, 0, [[0, 1000]], true);
  const plan = new Float32Array(LEAF_PER_CHUNK * LEAF_STRIDE);
  let all = 0, red = 0, shoulder = 0, gutter = 0;
  for (let chunk = 0; chunk < 60; chunk++) {
    const count = planLeafChunk(site, chunk, plan);
    for (let i = 0; i < count; i++) {
      const offset = i * LEAF_STRIDE, x = Math.abs(plan[offset]!);
      if (x < half - .8 || x > half + .25) continue;
      all++;
      if (plan[offset + 11]! < .1 * plan[offset + 10]!) red++;
      if (x < half - .3) shoulder++;
      if (x > half) gutter++;
    }
  }
  assert.ok(red > .5 * all && red < .8 * all, 'scarlet with scattered orange and gold');
  assert.ok(shoulder > .3 * all && gutter > .2 * all, 'both sides of the white stripe');
});

test('leaves: laid round the camera, the same on a circuit\'s second lap, across its start, and none without a course', () => {
  const site = ring(100), leavesOf = (layer: RoadLeaves) => {
    const m = new THREE.Matrix4(), e = m.elements, points: number[][] = [], mesh = layer.mesh!;
    for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); if (e[0] !== 0) points.push([e[12]!, e[14]!]); }
    return points;
  };
  const layer = new RoadLeaves();
  // A world whose course has no leaves (every pixel and clean world) makes no mesh and no material.
  layer.setCourse(null);
  layer.place(10);
  assert.equal(layer.mesh, null);
  assert.equal(layer.group.children.length, 0);
  layer.setCourse(site);
  assert.equal(roadLeavesLaid.value, true);
  assert.equal(layer.group.children.length, 1);
  layer.place(200);
  const lapOne = leavesOf(layer);
  assert.ok(lapOne.length > 2000, `${lapOne.length} leaves round the camera`);
  assert.equal(layer.mesh!.visible, true);
  layer.place(200 + site.length * 3);
  assert.equal(leavesOf(layer).length, lapOne.length, 'lap four keeps them');
  // Just past the start: the leaves behind the camera lie at the end of the loop.
  layer.place(site.length + 5);
  const behind = leavesOf(layer).filter(([x, z]) => z < 0 && z > -40 && x > -40).length;
  assert.ok(behind > 100, `${behind} leaves behind the start`);
  layer.setCourse(null);
  assert.equal(roadLeavesLaid.value, false);
  layer.place(10);
  assert.equal(layer.mesh!.visible, false);
  assert.equal(leavesOf(layer).length, 0);
});

test('leaves: lit as the road, stuck flat, dark and glossy at the foot of the soaked band in the rain; the city\'s squares give way', async () => {
  setPicture('real');
  const compile = (material: THREE.Material) => {
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader, defines: {} };
    material.onBeforeCompile(shader as never, undefined as never);
    return shader;
  };
  // The cars' contact shade (vehicle-ambient.ts) reads a world position the leaves must take through their own matrices.
  const ambient = await readFile(new URL('../src/game/three/vehicle-ambient.ts', import.meta.url), 'utf8');
  assert.ok(ambient.includes("soraRoadWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;"), 'the line the leaves rewrite');
  const layer = new RoadLeaves();
  let lit = 0;
  layer.decorate(material => {
    lit++;
    const previous = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nsoraRoadWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    };
  });
  layer.decorate(() => { lit++; });
  assert.equal(lit, 0, 'kept until the material is made');
  layer.setCourse(straight());
  assert.equal(lit, 1, 'decorated once');
  const shader = compile(layer.mesh!.material as THREE.Material);
  assert.match(shader.vertexShader, /soraRoadWorldPosition = \(modelMatrix \* instanceMatrix \* vec4\(transformed, 1\.0\)\)\.xyz;/);
  // Dry, each curls off flat; wet, it lies stuck flat.
  assert.match(shader.vertexShader, /\* \(1\. - natureWet\)/);
  // Far off fewer and larger, shrinking away, never gone at once.
  assert.match(shader.vertexShader, /leafKeep = natureRoadLeaves \/ \(leafGrow \* leafGrow\)/);
  assert.match(shader.fragmentShader, /roughnessFactor = mix\(roughnessFactor, \.22, natureWet\)/);
  assert.match(shader.fragmentShader, /\(1\. - \.45 \* natureWet\)/);
  // The gloss at the soaked film's band foot (.9), so ROAD's long lamp columns run on over the leaves at half strength.
  assert.match(shader.fragmentShader, /soraRealGloss = clamp\(float\(\.9 \* smoothstep\(\.2, \.85, natureWet\)\)/);
  assert.ok(shader.uniforms.natureWet && shader.uniforms.natureRoadLeaves && shader.uniforms.natureRoadLeafTone);

  // The period city's leaf squares fold away while the whole leaves lie, and come back with them off.
  const { decorateRealLitter } = await import('../src/game/three/real/nature-litter');
  const city = new THREE.MeshStandardMaterial();
  city.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vLeaf;\nvoid main() {');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec2 vLeaf; vec2 mapleLeaf(vec2 p) { return p; }\nvoid main() {');
  };
  assert.equal(decorateRealLitter(city), true);
  const squares = compile(city);
  assert.match(squares.vertexShader, /transformed \*= natureCityLeaves;/);
  roadLeavesLaid.value = true; updateRealLitter();
  assert.equal(squares.uniforms.natureCityLeaves!.value, 0, 'hidden while the leaves lie');
  litterOptions.roadLeaves = 0; updateRealLitter();
  assert.equal(squares.uniforms.natureCityLeaves!.value, 1, 'back with them off');
  litterOptions.roadLeaves = 1; roadLeavesLaid.value = false; updateRealLitter();
  assert.equal(squares.uniforms.natureCityLeaves!.value, 1, 'back on a course without them');
  setPicture('pixel');
});

test('leaves: the world lays them with the verges on the period city\'s autumn stretches and lights them as its road', async () => {
  const world = await readFile(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.match(world, /if \(isRealPicture\(\)\) this\.groundCover\.leaves\.decorate\(material => \{ this\.vehicleAmbient\.decorate\(material\); this\.streetPools\.decorate\(material\); \}\);/);
  assert.match(world, /litter: scene\?\.street\?\.litter, oneWay: realRoadOneWay\(/);
  const ground = await readFile(new URL('../src/game/three/real/nature-ground.ts', import.meta.url), 'utf8');
  assert.match(ground, /this\.group\.add\(this\.leaves\.group, this\.air\.group\)/);
  assert.match(ground, /const leaves = site && site\.season === 'autumn' && site\.litter\?\.length \? \{ \.\.\.site, ranges: site\.litter \} : null;\n {4}this\.leaves\.setCourse\(leaves\);\n {4}this\.air\.setCourse\(leaves\);/);
  assert.match(ground, /place\(progress: number, camera: THREE\.Vector3, time = 0, cars: readonly AirCar\[\] = \[\]\): void \{\n {4}this\.leaves\.place\(progress\);\n {4}this\.air\.update\(progress, camera, time, cars\);/);
});

test('leaves: the quality ladder\'s rungs from the one that drops the soaked film\'s pockets keep half the leaves', () => {
  const { glsl, uniforms } = realGroundSlope();
  const rung = { value: 1 };
  setRealGroundSlope('vec2 soraRealGroundSlope(vec3 world, float footprint, float gloss) { return vec2(0.); }', { soraRealPocketRung: rung });
  try {
    updateRealLitter();
    assert.equal(roadLeafUniforms.natureRoadLeaves.value, 1, 'every leaf at the full frame');
    rung.value = 0; updateRealLitter();
    assert.equal(roadLeafUniforms.natureRoadLeaves.value, LEAF_RUNG_SHARE);
    assert.ok(LEAF_RUNG_SHARE <= .5);
  } finally {
    setRealGroundSlope(glsl, uniforms);
    updateRealLitter();
  }
});

test('leaves: the ladder halves the leaves from its first rung, with the parked cars (sixth pass, FRAME\'s proposal)', () => {
  const { glsl, uniforms } = realGroundSlope();
  const pockets = { value: 1 };
  setRealGroundSlope('vec2 soraRealGroundSlope(vec3 world, float footprint, float gloss) { return vec2(0.); }', { soraRealPocketRung: pockets });
  try {
    setParkedRung(QUALITY_LADDER[0]!); updateRealLitter();
    assert.equal(roadLeafUniforms.natureRoadLeaves.value, 1, 'every leaf at the full frame');
    assert.equal(airLeafShare.value, 1);
    // Rung 1: the occlusion and the parked cars go; the soaked film's pockets stay.
    assert.equal(QUALITY_LADDER[1]!.parked, false); assert.notEqual(QUALITY_LADDER[1]!.pockets, false);
    setParkedRung(QUALITY_LADDER[1]!); updateRealLitter();
    assert.equal(roadLeafUniforms.natureRoadLeaves.value, LEAF_RUNG_SHARE, 'half the road\'s leaves from rung 1');
    assert.equal(airLeafShare.value, LEAF_RUNG_SHARE, 'and half those in the air');
    // Rung 2 on (the pockets gone too): still half, never less.
    pockets.value = 0; setParkedRung(QUALITY_LADDER[2]!); updateRealLitter();
    assert.equal(roadLeafUniforms.natureRoadLeaves.value, LEAF_RUNG_SHARE);
  } finally {
    setParkedRung(QUALITY_LADDER[0]!);
    setRealGroundSlope(glsl, uniforms);
    updateRealLitter();
  }
});

test('fallen leaves: what grows each side of the road is asked once a station, not again for every leaf (sixth pass)', () => {
  let asked = 0;
  const site: LeafSite = { ...straight(), cover: (p, side) => { asked++; return side < 0 || p > 500 ? 'wood' : 'open'; } };
  const out = new Float32Array(LEAF_PER_CHUNK * LEAF_STRIDE);
  const n = planLeafChunk(site, 20, out), stations = Math.round(LEAF_CHUNK / .25); // STEP in nature-leaves.ts
  assert.ok(n > 200, `${n} leaves`);
  assert.ok(asked <= 2 * stations, `${asked} questions for ${stations} stations`);
});
