import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import * as THREE from 'three';
import { SURFACE_DEFAULTS } from '../src/game/three/pixel-art/surfaces';
import { terrainCanopy, terrainCanopyAt, type TerrainPose } from '../src/game/three/terrain';
import { createArcadeGround, createArcadeGroundField, type ArcadeGroundPose } from '../src/game/three/arcade-ground';
import { FarLand, farLandMist, farLandRelief } from '../src/game/three/period-city/far-land';
import { streetScene } from '../src/game/three/period-city/street-scenes';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');

/** A straight road north along +Z, poses every 2.5 m. */
const straight = (length = 400, width = 4): TerrainPose[] =>
  Array.from({ length: length / 2.5 + 1 }, (_, i) => ({ p: i * 2.5, x: 0, y: 0, z: i * 2.5, heading: 0, width }));

test('round twenty-five water: light columns and the near water’s calm default on, and 0 is master’s water', async () => {
  assert.equal(SURFACE_DEFAULTS.waterColumns, 1);
  assert.equal(SURFACE_DEFAULTS.waterCalm, .6);
  assert.ok(SURFACE_DEFAULTS.waterColumnReach > 0 && SURFACE_DEFAULTS.waterColumnLight > 0);
  // The round-seventeen glints keep their defaults; the calm only scales their share.
  assert.equal(SURFACE_DEFAULTS.waterGlint, .24);
  const surfaces = await source('game/three/pixel-art/surfaces.ts');
  assert.ok(surfaces.includes('uniform vec4 waterColumns;'));
  // At waterCalm 0 the share is exactly the round-seventeen share (times 1).
  assert.ok(surfaces.includes('float glintShare = waterGlint.x * (1. - waterColumns.w * (1. - smoothstep(25., 160., depth)));'));
  assert.ok(surfaces.includes('row, 9019)) < glintShare) {'));
  // The columns run on water cells only and not at all at waterColumns 0; brighter than the mirror, never darker.
  const block = surfaces.slice(surfaces.indexOf('if (water && waterColumns.x > 0.) {'), surfaces.indexOf('// Lane paint is never painted over by reflections.'));
  assert.ok(block.length > 200, 'the column block sits before the lane-paint mask');
  assert.ok(block.includes('reflection = max(reflection, hue * glow);'));
  // In the painted sky only points (a far city's lights) drop columns, never the evening sky's broad glow.
  assert.ok(block.includes('if (texelFetch(resolvedData, source, 0).w >= .5) {') && block.includes('if (l < 2. * beside) continue;'));
  // The live control: clamped, the reach at least a row.
  assert.ok(surfaces.includes('compositeUniforms.waterColumns.value.set(Math.max(0, o.waterColumns), Math.max(1, o.waterColumnReach),'));
  assert.ok(surfaces.includes('waterColumns: { value: new THREE.Vector4(0, 90, .9, 0) }'), 'off until configured');
});

test('round twenty-five canopy: the verge stays bare, the wood beyond it is under crowns', () => {
  assert.equal(terrainCanopy.value, 1);
  assert.equal(terrainCanopyAt(0), 0);
  assert.equal(terrainCanopyAt(24), 0);
  assert.equal(terrainCanopyAt(42), 1);
  assert.equal(terrainCanopyAt(120), 1);
  assert.equal(terrainCanopyAt(Number.NaN), 0);
  let last = 0;
  for (let d = 0; d <= 60; d += .5) { const c = terrainCanopyAt(d); assert.ok(c >= last - 1e-12, `monotonic at ${d}`); last = c; }
});

test('the banks, the switchback hillside and the Arcade ground carry the canopy share per vertex', async t => {
  // The ground scans load through Vite's asset base (import.meta.env), as tests/slope-lawn.test.ts does.
  const { module: { createTerrain, createSlopeTerrain } } = await runnerImport<typeof import('../src/game/three/terrain')>(
    fileURLToPath(new URL('../src/game/three/terrain.ts', import.meta.url)));
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const bank = createTerrain(straight(), 0);
  const mesh = bank.children[0] as THREE.Mesh;
  const canopy = mesh.geometry.getAttribute('terrainCanopy');
  assert.ok(canopy, 'forest banks carry terrainCanopy');
  assert.equal(canopy.count, mesh.geometry.getAttribute('position').count);
  const values = Array.from({ length: canopy.count }, (_, i) => canopy.getX(i));
  assert.equal(Math.min(...values), 0, 'the bank’s first clearance (18 m) is bare');
  assert.equal(Math.max(...values), 1, 'its outer columns are under the wood');

  const slope = createSlopeTerrain(straight(), [], undefined, 0);
  const hill = slope.group.children[0] as THREE.Mesh;
  const share = hill.geometry.getAttribute('terrainCanopy'), position = hill.geometry.getAttribute('position');
  assert.ok(share && share.count === position.count);
  for (let i = 0; i < share.count; i++) {
    const beyond = Math.abs(position.getX(i)) - 4, alongside = position.getZ(i) > 10 && position.getZ(i) < 390;
    if (alongside && beyond < 20) assert.equal(share.getX(i), 0, `bare beside the road at ${beyond.toFixed(1)} m`);
  }
  assert.ok(Array.from({ length: share.count }, (_, i) => share.getX(i)).some(v => v === 1), 'the hillside away from the road is wooded');

  const poses: ArcadeGroundPose[] = straight(300, 4);
  const field = createArcadeGroundField(poses, () => ({ edge: Infinity, flat: false }));
  assert.ok(Number.isFinite(field.sample(60, 100).beyond), 'the field says how far past the road a point lies');
  const strip = new THREE.MeshBasicMaterial(), bankMaterial = new THREE.MeshBasicMaterial();
  const ground = createArcadeGround(poses, field, { strip, bank: bankMaterial });
  for (const child of ground.children as THREE.Mesh[]) {
    const c = child.geometry.getAttribute('terrainCanopy');
    assert.ok(c, child.name);
    const v = Array.from({ length: c.count }, (_, i) => c.getX(i));
    if (child.material === strip) assert.ok(v.every(x => x === 0), 'no canopy on the level strip');
  }
  assert.ok((ground.children as THREE.Mesh[]).some(child => child.material === bankMaterial
    && Array.from({ length: child.geometry.getAttribute('terrainCanopy').count }, (_, i) => child.geometry.getAttribute('terrainCanopy').getX(i)).some(x => x === 1)));
});

test('the canopy is drawn only where its share and the live control are both above 0', async () => {
  const terrain = await source('game/three/terrain.ts');
  assert.ok(terrain.includes('if (soraCanopy > 0. && vSoraCanopy.w > 0.) {'));
  assert.ok(terrain.includes('shader.uniforms.soraCanopy = terrainCanopy;'));
  // An autumn hillside's open lawn keeps its straw.
  assert.ok(terrain.includes("' * (1. - smoothstep(.25, .75, vTerrainLawn))'"));
});

test('round twenty-five far land: relief is positive in a valley, negative on a crest, zero on the flat', () => {
  const rows = 9, cols = 9, flat = new Array(rows * cols).fill(500);
  assert.ok(farLandRelief(flat, rows, cols, 2).every(v => Math.abs(v) < 1e-9));
  const valley = flat.map((h, i) => i % cols === 4 ? h - 100 : h);
  const r = farLandRelief(valley, rows, cols, 2);
  assert.ok(r[4 * cols + 4]! > 50, 'the valley floor lies below the land round it');
  const crest = flat.map((h, i) => i % cols === 4 ? h + 100 : h);
  assert.ok(farLandRelief(crest, rows, cols, 2)[4 * cols + 4]! < -50, 'the crest stands above it');
});

test('every far land carries its valley depth, and farLandMist 0, 0 is master’s haze', async () => {
  assert.deepEqual(farLandMist.value.toArray(), [1, 1, 1500, 0]);
  const plan = streetScene('irohazaka-1986')!.distant.find(item => item.land)!.land!;
  const land = new FarLand(plan), mesh = land.group.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  const valley = mesh.geometry.getAttribute('landValley');
  assert.ok(valley && valley.count === mesh.geometry.getAttribute('position').count);
  const values = Array.from({ length: valley.count }, (_, i) => valley.getX(i));
  assert.ok(values.every(v => v >= -1 && v <= 1));
  assert.ok(values.some(v => v > .3) && values.some(v => v < -.3), 'Irohazaka has valleys and crests');
  assert.equal(mesh.material.uniforms.farMist, farLandMist, 'one live control for every far land');
  const shader = mesh.material.fragmentShader;
  assert.ok(shader.includes('float haze = vHaze;') && shader.includes('if (farMist.x > 0. || farMist.y > 0.) {'));
  assert.ok(shader.includes('gl_FragColor = vec4(mix(land, mix(hazeColour, hazeSunward, vSunward), haze), 1.);'));
  land.dispose();
});
