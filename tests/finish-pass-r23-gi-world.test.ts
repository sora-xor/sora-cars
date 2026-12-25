import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { publishedStreetBundle } from './helpers/published-street';
import { PeriodCity } from '../src/game/three/period-city';
import { buildLot, wallSpill, wallSpillReach } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, spillReach, WINDOW_KIND, type CityMaterialKey, type WallSpill } from '../src/game/three/period-city/geometry';
import { poseAt, type PeriodDistrict, type PeriodLot, type PeriodTypology } from '../src/game/three/period-city/layout';
import { wallGi } from '../src/game/three/period-city/materials';
import { clearGiEmitters, courseGiLampHeads, decorateWorldGi, GI_EMITTERS, GI_LAMPS, GI_SHOPS, GiEmitterSelection, giFade, setGiEmitter, WORLD_GI_GLSL, worldGi, worldGiFragment,
  type GiCandidate } from '../src/game/three/world-gi';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
function lot(typology: PeriodTypology, district: PeriodDistrict, seed: number, w: number, storeys: number, depth = 11): PeriodLot {
  return { id: `${typology}-${seed}`, seed, typology, district, row: 1, side: 1, p: 0, x: 0, z: 0, yaw: 0, clearance: 3.5, width: w, depth, storeys, base: 0, rise: 0,
    footprint: { x: 0, z: depth / 2, yaw: 0, halfX: w / 2, halfZ: depth / 2 } };
}
function build(lots: readonly PeriodLot[], reach: number, worldGiEnabled = true): Map<CityMaterialKey, THREE.BufferGeometry> {
  const was = wallSpillReach.value;
  wallSpillReach.value = reach;
  try {
    const builder = new CityMeshBuilder(0, 0, worldGiEnabled);
    for (const item of lots) buildLot(builder, item, []);
    return builder.finish();
  } finally { wallSpillReach.value = was; }
}
const array = (geometry: THREE.BufferGeometry | undefined, name: string) => Array.from(geometry?.getAttribute(name)?.array ?? []);
const LOTS = [
  ...Array.from({ length: 4 }, (_, k) => lot('zakkyo', 'kanda', 3200 + k * 17, 9.5, 6)),
  ...Array.from({ length: 4 }, (_, k) => lot('office', 'office', 4100 + k * 13, 22, 8, 18)),
  ...Array.from({ length: 4 }, (_, k) => lot('mansion', 'residential', 5200 + k * 19, 16, 5, 12)),
  ...Array.from({ length: 4 }, (_, k) => lot('shophouse', 'kanda', 3000 + k * 17, 6, 2)),
];

test('round twenty-three GI world: the defaults, and nothing lit until the race sets the levels', async () => {
  assert.equal(GI_SHOPS, 8); assert.equal(GI_LAMPS, 4); assert.equal(GI_EMITTERS, 12);
  // The levels and emitters start empty: a material compiled before the first frame shades as before the round.
  assert.deepEqual(worldGi.level.value.toArray(), [0, 0, 0, 0]);
  assert.equal(worldGi.emitters.value, null, 'a cold daylight start needs no emitter texture upload');
  // The fill is the night sky's bounce: blue, about twice its red and green, and dim.
  const fill = worldGi.fill.value;
  assert.ok(fill.z > 1.8 * Math.max(fill.x, fill.y) && Math.min(fill.x, fill.y) > .4 * fill.z && fill.z < .5, 'a dim blue-violet fill');
  assert.equal(wallSpillReach.value, .6);
  assert.ok(wallGi.value.x > .2 && wallGi.value.x < .6 && wallGi.value.y > 0 && wallGi.value.z > 0 && wallGi.value.w >= 0 && wallGi.value.w <= 1);
  const world = await source('game/three/world.ts');
  assert.match(world, /\n  giWorld = 1;/);
  assert.match(world, /readonly giParts = \{ fill: 1, shops: 1, lamps: 1, windows: 1 \};/);
  assert.match(world, /giShopSpots = GI_SHOP_SPOTS;/);
  assert.match(world, /light\.visible = this\.giShopSpots > 0;/);
  // The race's own switch scales every level, and the bounce light waits for dusk: by day nothing is lit.
  assert.match(world, /const master = this\.periodCity\.active && Number\.isFinite\(this\.giWorld\) \? Math\.max\(0, this\.giWorld\) : 0;/);
  assert.match(world, /const night = THREE\.MathUtils\.smoothstep\(this\.periodCity\.night, GI_NIGHT\[0\], GI_NIGHT\[1\]\);/);
  assert.match(world, /const GI_NIGHT = \[\.3, \.65\] as const;/);
  assert.match(world, /\.multiplyScalar\(night \* master\);\s+if \(!\(worldGi\.level\.value\.x > 0 \|\| worldGi\.level\.value\.w > 0\)\) return;/);
  // The shop fronts keep their spot lights.
  assert.match(world, /const GI_SHOP_SPOTS = 1;/);
});

test('round twenty-three GI world: every term of the bounce light is a product of a live level (0 is the frame before the round)', async () => {
  // Each kind's gather returns nothing at level 0 and is times its level otherwise; each loops over its own slots only.
  assert.match(WORLD_GI_GLSL, /if \(soraGiLevel\.x <= 0\.\) return sum;\s+for \(int i = 0; i < 8; i\+\+\) sum \+= soraGiEmitter\(i, world, normal, wrap\);\s+return sum \* soraGiLevel\.x;/);
  assert.match(WORLD_GI_GLSL, /if \(soraGiLevel\.w <= 0\.\) return sum;\s+for \(int i = 8; i < 12; i\+\+\) sum \+= soraGiEmitter\(i, world, normal, wrap\);\s+return sum \* soraGiLevel\.w;/);
  assert.match(WORLD_GI_GLSL, /return texelFetch\(soraGiEmitters, ivec2\(i, 1\), 0\)\.rgb \* \(fall \* facing \* side\);/);
  // An emitter out of reach (or an empty slot, reach 0) gives nothing before any other work.
  assert.match(WORLD_GI_GLSL, /float d2 = dot\(to, to\), r2 = at\.w \* at\.w;\s+if \(d2 >= r2\) return vec3\(0\.\);/);
  assert.match(WORLD_GI_GLSL, /uniform highp sampler2D soraGiEmitters;/);
  // A decorated material adds albedo times the fill level, and compiles in only the gathers it takes.
  const fillOnly = worldGiFragment({ fill: 2, key: 'x' });
  assert.match(fillOnly, /totalEmissiveRadiance \+= soraGiAlbedo \* soraGiFill \* \(soraGiLevel\.y \* 2\.0000\);/);
  assert.ok(!fillOnly.includes('soraGiShops(') && !fillOnly.includes('soraGiLamps(') && !fillOnly.includes('viewMatrix'));
  assert.equal((fillOnly.match(/totalEmissiveRadiance \+=/g) ?? []).length, 1);
  const shops = worldGiFragment({ shops: 1, wrap: .4, floor: .05, key: 'x' });
  assert.match(shops, /max\(soraGiAlbedo, vec3\(0\.0500\)\) \* \(soraGiShops\(soraGiWorld, soraGiNormal, 0\.4000\) \* 1\.0000\);/);
  assert.ok(!shops.includes('soraGiLamps(') && !shops.includes('soraGiFill'));
  const both = worldGiFragment({ fill: 1, shops: 1, lamps: .5, key: 'x' });
  assert.match(both, /soraGiShops\(soraGiWorld, soraGiNormal, 0\.2500\) \* 1\.0000 \+ soraGiLamps\(soraGiWorld, soraGiNormal, 0\.2500\) \* 0\.5000/);
  assert.equal(worldGiFragment({ key: 'x' }).includes('totalEmissiveRadiance'), false, 'no share, no term');
  // The wall shader: the fill and an opening's spill each carry a level, and it runs no gather (its light is in its geometry).
  const materials = await source('game/three/period-city/materials.ts');
  assert.match(materials, /cityGiPigment = diffuseColor\.rgb \* vColor\.rgb;\s+diffuseColor\.rgb = mix\(/, 'the saved daytime pigment includes the lot colour before its night tint');
  assert.match(materials, /totalEmissiveRadiance \+= diffuseColor\.rgb \* cityGiLift \* soraGiFill \* soraGiLevel\.y;/);
  assert.match(materials, /if \(vCitySpill\.z > \.5 && soraGiLevel\.z > 0\.\)/);
  assert.match(materials, /\* soraGiLevel\.z \* \(cityGiKind > 1\.5 && cityGiKind < 2\.5 \? cityWallGi\.z : cityWallGi\.y\) \* cityWindows\.y \* \.5\);/);
  assert.match(materials, /totalEmissiveRadiance \+= mix\(diffuseColor\.rgb, cityGiPigment, cityWallGi\.w\) \* cityGiSpilled;/);
  const wall = materials.slice(materials.indexOf('function pigmented('), materials.indexOf('function glassMaterial('));
  assert.ok(!wall.includes('soraGiShops(') && !wall.includes('soraGiLamps('));
  // The wall's lit test is the glass shader's own, so the wall glows only while its pane does.
  const lit = /float share = lobby > \.5 \? min\(1\., cityWindows\.w \* cityLobbyShare\) : kind > 1\.5 \? cityWindows\.w : kind > \.5 \? min\(1\., cityWindows\.x \* 1\.2\) : cityWindows\.x;/g;
  assert.equal((materials.match(lit) ?? []).length, 2);
  // Which surfaces gather: the pavement, gutter, ground, stone and rails the shops; stone and soil and the crowns the lamps.
  const world = await source('game/three/world.ts'), roadside = await source('game/three/infrastructure.ts');
  assert.match(roadside, /decorateWorldGi\(concrete, \{ fill: 1\.2, shops: 1, floor: \.06, key: 'kerb-v5' \}\);/);
  assert.match(world, /decorateWorldGi\(material, \{ lamps: \.3, wrap: 1, floor: \.03, key: 'leaf-v2' \}\);/);
  assert.match(materials, /decorateWorldGi\(roof, \{ fill: 1\.6, key: 'roof-v2' \}\);/);
});

test('round twenty-three GI world: decorating a material chains its shader hook and keys its program', () => {
  const material = new THREE.MeshStandardMaterial();
  let ran = 0;
  material.onBeforeCompile = shader => { ran++; shader.fragmentShader = shader.fragmentShader.replace('// own', '// own hook ran'); };
  material.customProgramCacheKey = () => 'own-key';
  decorateWorldGi(material, { fill: 1.5, shops: 1, key: 'test-v1' });
  assert.equal(material.customProgramCacheKey(), 'own-key:sora-world-gi-test-v1');
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: '', fragmentShader: '// own\nvoid main() {\n#include <lights_fragment_end>\n}' };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  assert.equal(ran, 1);
  assert.ok(shader.fragmentShader.includes('// own hook ran'));
  assert.equal(shader.uniforms.soraGiLevel, worldGi.level); assert.equal(shader.uniforms.soraGiEmitters, worldGi.emitters);
  assert.equal(shader.uniforms.soraGiFill, worldGi.fill);
  assert.ok(shader.fragmentShader.indexOf('vec3 soraGiShops(') < shader.fragmentShader.indexOf('void main() {'));
  assert.ok(shader.fragmentShader.indexOf('#include <lights_fragment_end>') < shader.fragmentShader.indexOf('soraGiShops(soraGiWorld'));
  // A material with no hook of its own keeps three's default key as the prefix; an unknown layout is refused.
  const plain = new THREE.MeshStandardMaterial();
  decorateWorldGi(plain, { fill: 1, key: 'plain-v1' });
  assert.ok(plain.customProgramCacheKey().endsWith(':sora-world-gi-plain-v1'));
  assert.throws(() => plain.onBeforeCompile({ uniforms: {}, vertexShader: '', fragmentShader: 'void main() {}' } as unknown as THREE.WebGLProgramParametersWithUniforms,
    null as unknown as THREE.WebGLRenderer), /Unsupported material shader layout/);
});

test('round twenty-three GI world: the emitters nearest the camera, each fading in from nothing', () => {
  const street: GiCandidate[] = Array.from({ length: 30 }, (_, i) => ({ x: i % 2 ? 6 : -6, y: 3, z: i * 5 }));
  const at = (z: number) => ({ x: 0, y: 3, z });
  const selectGiEmitters = (candidates: readonly GiCandidate[], reference: GiCandidate, count: number, range: number) => {
    const selection = new GiEmitterSelection(count);
    return selection.picks.slice(0, selection.select(candidates, reference, range));
  };
  const picks = selectGiEmitters(street, at(40), 10, 80);
  assert.equal(picks.length, 10);
  for (let i = 1; i < picks.length; i++) assert.ok(picks[i]!.distance >= picks[i - 1]!.distance, 'nearest first');
  assert.ok(picks[0]!.weight === 1 && picks.at(-1)!.weight < .35, 'full near the camera, faint at the edge of the set');
  // The edge is the nearest candidate left out: nothing picked lies beyond it, and a pick at the edge has no light.
  const distances = street.map(c => Math.hypot(c.x, c.z - 40)).sort((a, b) => a - b);
  assert.ok(picks.every(pick => pick.distance <= distances[10]!));
  assert.equal(giFade(distances[10]!, distances[10]!), 0);
  // Driving on, no emitter's light steps: a centimetre of travel moves every weight by under a hundredth.
  for (let z = 0; z < 120; z += .37) {
    const before = new Map(selectGiEmitters(street, at(z), 10, 80).map(pick => [pick.index, pick.weight]));
    const after = new Map(selectGiEmitters(street, at(z + .01), 10, 80).map(pick => [pick.index, pick.weight]));
    for (const index of new Set([...before.keys(), ...after.keys()]))
      assert.ok(Math.abs((before.get(index) ?? 0) - (after.get(index) ?? 0)) < .01, `emitter ${index} steps at z ${z}`);
  }
  // Few candidates: the range is the edge. Ties keep the candidates' order. No slots or no range: nothing.
  const two = selectGiEmitters([{ x: 0, y: 0, z: 10 }, { x: 0, y: 0, z: 70 }, { x: 0, y: 0, z: 90 }], { x: 0, y: 0, z: 0 }, 4, 80);
  assert.deepEqual(two.map(pick => pick.index), [0, 1]);
  assert.equal(two[0]!.weight, 1); assert.ok(two[1]!.weight > 0 && two[1]!.weight < 1);
  assert.deepEqual(selectGiEmitters([{ x: 1, y: 0, z: 0 }, { x: -1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }], { x: 0, y: 0, z: 0 }, 2, 5).map(pick => pick.index), [0, 1]);
  assert.equal(selectGiEmitters(street, at(0), 0, 80).length, 0);
  assert.equal(selectGiEmitters(street, at(0), 4, 0).length, 0);
  // Shops and lamps keep their full record pools across busy streets and empty stretches.
  const shops = new GiEmitterSelection(GI_SHOPS), lamps = new GiEmitterSelection(GI_LAMPS);
  const shopRecords = shops.picks.slice(), lampRecords = lamps.picks.slice();
  for (const candidates of [street, [], street]) {
    assert.equal(shops.select(candidates, at(40), 80), Math.min(candidates.length, GI_SHOPS));
    assert.equal(lamps.select(candidates, at(40), 80), Math.min(candidates.length, GI_LAMPS));
    assert.ok(shopRecords.every((record, i) => record === shops.picks[i]));
    assert.ok(lampRecords.every((record, i) => record === lamps.picks[i]));
  }
  // The fade: 1 within three quarters of the edge, falling steadily to 0 at it.
  assert.equal(giFade(0, 20), 1); assert.equal(giFade(15, 20), 1); assert.equal(giFade(20, 20), 0); assert.equal(giFade(25, 20), 0);
  assert.equal(giFade(5, 0), 0); assert.equal(giFade(Number.NaN, 20), 0);
  for (let d = 15; d < 20; d += .25) assert.ok(giFade(d + .25, 20) <= giFade(d, 20));
});

test('course lamp weights stay continuous across the 4940 m Irohazaka stream boundary', async () => {
  const track = publishedStreetBundle('irohazaka-1986').track;
  const poses = track.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, y: s.elevationMm / 1000,
    z: s.northMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6, width: s.halfWidthMm / 1000 }));
  const course = { length: track.lengthMm / 1000, circuit: false, poses };
  const heads = courseGiLampHeads(course, p => poseAt(course, p));
  // The spatial index must put its lights on the rendered arms even on a bend.
  const station = poseAt(course, 224 * 22), lamp = new THREE.Object3D();
  for (const side of [-1, 1]) {
    lamp.position.set(station.x + Math.cos(station.heading) * side * (station.width + 1.8), station.y,
      station.z - Math.sin(station.heading) * side * (station.width + 1.8));
    lamp.rotation.y = station.heading + side * Math.PI / 2;
    const renderedHead = lamp.localToWorld(new THREE.Vector3(0, 6.58, -1.28));
    assert.ok(heads.some(head => head.distanceTo(renderedHead) < 1e-8));
  }
  const lamps = new GiEmitterSelection(GI_LAMPS);
  const weights = (p: number) => {
    const at = poseAt(course, p), camera = { x: at.x + 7 * Math.sin(at.heading), y: at.y + 3, z: at.z + 7 * Math.cos(at.heading) };
    const n = lamps.select(heads, camera, 80, true);
    assert.equal(n, GI_LAMPS);
    const actual = new Map(lamps.picks.slice(0, n).map(pick => [pick.index, pick.weight]));
    // The X index agrees with a brute force search over every leg, including unstreamed stations.
    lamps.select(heads, camera, 80);
    assert.deepEqual(new Map(lamps.picks.slice(0, n).map(pick => [pick.index, pick.weight])), actual);
    return actual;
  };
  const before = weights(4939.999), after = weights(4940.001);
  assert.ok([...before.values()].some(weight => weight > 0 && weight < 1));
  for (const id of new Set([...before.keys(), ...after.keys()])) assert.ok(Math.abs((before.get(id) ?? 0) - (after.get(id) ?? 0)) < .001);
  const world = await source('game/three/world.ts');
  assert.match(world, /giLampPicks\.select\(this\.giLampHeads, reference/);
  assert.match(world, /giLampHeads = this\.periodCity\.active \? courseGiLampHeads\(course, p => poseAt\(course, p\), this\.lampStation, posts\)/);
});

test('gather programs share one texture revision per change and skip daylight uploads', () => {
  const compile = (share: { shops?: number; lamps?: number; fill?: number }) => {
    const material = new THREE.MeshStandardMaterial();
    decorateWorldGi(material, { ...share, key: 'upload-test' });
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, fragmentShader: 'void main() {\n#include <lights_fragment_end>\n}' };
    material.onBeforeCompile(shader as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    return shader.uniforms.soraGiEmitters;
  };
  const first = compile({ shops: 1 })!, second = compile({ lamps: 1 })!;
  assert.equal(compile({ fill: 1 }), undefined);
  assert.equal(first, second);
  const boundTexture = (uniform: THREE.IUniform): THREE.DataTexture | null => uniform.value;
  const previous = worldGi.level.value.clone(), at = new THREE.Vector3(3, 1, 2), aim = new THREE.Vector3(0, -1, 0);
  const amber = new THREE.Color(1, .5, .25);
  try {
    worldGi.level.value.set(0, 0, 0, 0);
    setGiEmitter(0, at, 8, amber, 1, aim, .5);
    assert.equal(boundTexture(first), null);
    worldGi.level.value.x = 1;
    const texture = boundTexture(first)!, version = texture.version;
    assert.equal(texture.type, THREE.FloatType);
    assert.deepEqual([texture.image.width, texture.image.height], [GI_EMITTERS, 3]);
    assert.equal(boundTexture(second), texture);
    assert.equal(texture.version, version);
    setGiEmitter(0, at, 8, amber, 1, aim, .5);
    assert.equal(boundTexture(first)!.version, version, 'identical values stay on the GPU');
    setGiEmitter(0, at, 8, amber, .5, aim, .5);
    setGiEmitter(1, at, 7, amber, .75, aim, .5);
    assert.equal(boundTexture(second)!.version, version + 1);
    assert.equal(boundTexture(first)!.version, version + 1, 'other programs and cube faces reuse the uploaded version');
    worldGi.level.value.x = 0;
    clearGiEmitters();
    assert.equal(boundTexture(second), null);
    assert.equal(texture.version, version + 1);
    worldGi.level.value.w = 1;
    assert.equal(boundTexture(second)!.version, version + 2, 'dusk publishes pending edits once');
  } finally { clearGiEmitters(); worldGi.level.value.copy(previous); }
});

test('round twenty-three GI world: writing and emptying the emitter slots', () => {
  worldGi.level.value.x = 1;
  const texel = (row: number, slot: number) => {
    const data = worldGi.emitters.value!.image.data as Float32Array, offset = (row * GI_EMITTERS + slot) * 4;
    return Array.from(data.subarray(offset, offset + 4));
  };
  const colour = new THREE.Color(1, .5, .25);
  setGiEmitter(2, { x: 1, y: 2, z: 3 }, 7.5, colour, 2, { x: 0, y: 0, z: -1 }, 1);
  assert.deepEqual(texel(0, 2), [1, 2, 3, 7.5]);
  assert.deepEqual(texel(1, 2), [2, 1, .5, 0]);
  assert.deepEqual(texel(2, 2), [0, 0, -1, 1]);
  setGiEmitter(9, { x: 4, y: 5, z: 6 }, 11, colour, 3, { x: 0, y: -1, z: 0 }, 2);
  assert.equal(texel(0, 9)[3], 11); assert.equal(texel(2, 9)[3], 1, 'the spread is clamped');
  // No light or no reach: the slot is empty (reach 0, no tint), so the gather skips it.
  setGiEmitter(4, { x: 0, y: 0, z: 0 }, 9, colour, 0, { x: 0, y: -1, z: 0 }, 0);
  assert.equal(texel(0, 4)[3], 0); assert.deepEqual(texel(1, 4), [0, 0, 0, 0]);
  // A slot out of range is ignored.
  setGiEmitter(GI_EMITTERS, { x: 9, y: 9, z: 9 }, 9, colour, 1, { x: 0, y: -1, z: 0 }, 0);
  setGiEmitter(-1, { x: 9, y: 9, z: 9 }, 9, colour, 1, { x: 0, y: -1, z: 0 }, 0);
  // Emptying a range leaves the other kind's slots alone.
  clearGiEmitters(0, GI_SHOPS);
  assert.equal(texel(0, 2)[3], 0); assert.equal(texel(0, 9)[3], 11);
  clearGiEmitters();
  for (let i = 0; i < GI_EMITTERS; i++) { assert.equal(texel(0, i)[3], 0); assert.deepEqual(texel(1, i), [0, 0, 0, 0]); }
  worldGi.level.value.x = 0;
});

test('round twenty-three GI world: a wall corner\'s place in an opening\'s spill', () => {
  const spill: WallSpill = { seed: .3, kind: WINDOW_KIND.home, x0: 2, x1: 3, y0: 4, y1: 5.5, left: .9, right: .4, down: .9, up: 0 };
  // Inside the opening (a reveal, the sill's top): the full spill.
  assert.deepEqual(spillReach(spill, 2, 4), [0, 0]); assert.deepEqual(spillReach(spill, 2.5, 5), [0, 0]); assert.deepEqual(spillReach(spill, 3, 5.5), [0, 0]);
  // Outside: the distance in reaches on that side, 1 at the reach and on beyond it unclamped (a face that runs past the
  // reach interpolates the true distance); a side with no reach is far outside from its edge.
  assert.deepEqual(spillReach(spill, 1.55, 4.5).map(v => +v.toFixed(6)), [.5, 0]);
  assert.deepEqual(spillReach(spill, 3.2, 3.1).map(v => +v.toFixed(6)), [.5, 1]);
  assert.deepEqual(spillReach(spill, .2, 2.2).map(v => +v.toFixed(6)), [2, 2]);
  assert.ok(spillReach(spill, 2.5, 5.6)[1] >= 100 && spillReach(spill, 2.5, 5.6)[0] === 0);
  // A window's reach is the round's on every side, or the room its neighbours leave it if nearer.
  const was = wallSpillReach.value;
  try {
    wallSpillReach.value = .9;
    assert.deepEqual(wallSpill(.3, 1, 2, 3, 4, 5.5), { seed: .3, kind: 1, x0: 2, x1: 3, y0: 4, y1: 5.5, left: .9, right: .9, down: .9, up: .9 });
    const roomed = wallSpill(.3, 1, 2, 3, 4, 5.5, { x0: 1.8, x1: 5, y0: 4, y1: 6 });
    assert.deepEqual([roomed.left, roomed.right, roomed.down, roomed.up].map(v => +v.toFixed(6)), [.2, .9, 0, .5]);
  } finally { wallSpillReach.value = was; }
});

/** The area of a geometry's triangles that lie in the plane z = 0 (the test lots' facade). */
function facadeArea(geometry: THREE.BufferGeometry): number {
  const position = geometry.getAttribute('position'), index = geometry.getIndex()!;
  let area = 0;
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (Math.abs(position.getZ(a)) > 1e-6 || Math.abs(position.getZ(b)) > 1e-6 || Math.abs(position.getZ(c)) > 1e-6) continue;
    area += Math.abs((position.getX(b) - position.getX(a)) * (position.getY(c) - position.getY(a))
      - (position.getX(c) - position.getX(a)) * (position.getY(b) - position.getY(a))) / 2;
  }
  return area;
}

test('the master switch rebuilds visible and retained chunks when crossing zero', async () => {
  const group = new THREE.Group();
  const chunks = new Map<number, { group: THREE.Group }>();
  let rebuilt = 0, disposed = 0;
  const addChunk = (key: number, visible: boolean) => {
    const geometry = new THREE.BufferGeometry();
    geometry.addEventListener('dispose', () => disposed++);
    const chunk = new THREE.Group(); chunk.visible = visible; chunk.add(new THREE.Mesh(geometry));
    group.add(chunk); chunks.set(key, { group: chunk });
  };
  // Exercise the live toggle and the city's real rebuild/dispose methods without constructing a GPU renderer.
  const city: PeriodCity = Object.assign(Object.create(PeriodCity.prototype), { buildWithWorldGi: true, progress: 150,
    group, chunks, update(p: number, immediate: boolean) { assert.deepEqual([p, immediate], [150, true]); rebuilt++; addChunk(0, true); } });
  addChunk(3, true); addChunk(4, false);
  city.worldGiEnabled = true;
  assert.deepEqual([disposed, rebuilt], [0, 0]);
  city.worldGiEnabled = false;
  assert.deepEqual([disposed, rebuilt, chunks.size], [2, 1, 1]);
  city.worldGiEnabled = false;
  assert.deepEqual([disposed, rebuilt], [2, 1]);
  city.worldGiEnabled = true;
  assert.deepEqual([disposed, rebuilt], [3, 2]);
  const world = await source('game/three/world.ts'), citySource = await source('game/three/period-city/index.ts');
  assert.match(world, /periodCity\.worldGiEnabled = Number\.isFinite\(this\.giWorld\) && this\.giWorld > 0;\s+this\.periodCity\.update/);
  assert.match(citySource, /new CityMeshBuilder\(origin\.x, origin\.z, this\.buildWithWorldGi\)/);
});

test('round twenty-three GI world: with no reach the facades are built as before; with it each window builds its own wall', () => {
  const off = build(LOTS, .6, false), noReach = build(LOTS, 0), on = build(LOTS, .6);
  const wall = off.get('wall')!, original = noReach.get('wall')!;
  assert.equal(wall.hasAttribute('citySpill'), false);
  assert.equal(original.hasAttribute('citySpill'), false);
  assert.equal(wall.getIndex()!.count / 3, 10680, 'round 22 wall strips on these 16 lots (7b75fd5f)');
  assert.deepEqual(wall.getIndex()!.array, original.getIndex()!.array);
  for (const name of Object.keys(original.attributes)) assert.deepEqual(wall.getAttribute(name).array, original.getAttribute(name).array);
  // On: every other material is built exactly as with it off (the same draws, the same faces).
  for (const key of ['glass', 'metal', 'sign', 'roof', 'stone', 'shop', 'lamp', 'neon', 'flag', 'awning'] as const) {
    assert.deepEqual(array(on.get(key), 'position'), array(off.get(key), 'position'), key);
    assert.deepEqual(array(on.get(key), 'cityWindow'), array(off.get(key), 'cityWindow'), key);
  }
  // The walls: more faces (a window's room is up to eight where a strip was one), all in the planes the old ones lay in
  // (nothing stands proud of the facade), and covering the same facade area: the rooms tile what the strips covered.
  const offWall = off.get('wall')!, onWall = on.get('wall')!;
  assert.ok(onWall.getAttribute('position').count > offWall.getAttribute('position').count + 4 * 4 * 20);
  const depths = (geometry: THREE.BufferGeometry) => [...new Set(array(geometry, 'position').filter((_, i) => i % 3 === 2).map(z => +z.toFixed(4)))].sort();
  assert.deepEqual(depths(onWall), depths(offWall));
  assert.ok(Math.abs(facadeArea(onWall) - facadeArea(offWall)) < 1e-3 * facadeArea(offWall),
    `facade wall ${facadeArea(onWall).toFixed(3)} m2 with rooms, ${facadeArea(offWall).toFixed(3)} m2 with strips`);
  const spill = array(onWall, 'citySpill');
  let lit = 0, full = 0, beyond = 0;
  for (let v = 0; v < spill.length / 4; v++) {
    const [along, up, kind, seed] = spill.slice(v * 4, v * 4 + 4) as [number, number, number, number];
    if (kind === 0) { assert.ok(along === 0 && up === 0 && seed === 0); continue; }
    lit++;
    assert.ok(kind >= 1 && kind !== WINDOW_KIND.dark + 1 && seed >= 0 && seed < 1, 'a lit kind and its seed');
    assert.ok(along >= 0 && up >= 0);
    if (along === 0 && up === 0) full++;
    if (Math.hypot(along, up) >= 1) beyond++;
  }
  assert.ok(lit > 4 * 8 * 20 && full > lit / 8 && beyond > lit / 8, `${lit} lit corners, ${full} at an opening's edge, ${beyond} at or past the reach`);
  for (const map of [off, noReach, on]) for (const geometry of map.values()) geometry.dispose();
});
