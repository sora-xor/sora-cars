import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import * as THREE from 'three';
import { SURFACE_DEFAULTS } from '../src/game/three/pixel-art/surfaces';
import { terrainCanopy, terrainCanopyAt, type TerrainPose } from '../src/game/three/terrain';
import { createArcadeGround, createArcadeGroundField, type ArcadeGroundPose } from '../src/game/three/arcade-ground';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');

/** A straight road north along +Z, poses every 2.5 m. */
const straight = (length = 400, width = 4): TerrainPose[] =>
  Array.from({ length: length / 2.5 + 1 }, (_, i) => ({ p: i * 2.5, x: 0, y: 0, z: i * 2.5, heading: 0, width }));

test('round twenty-five water: light columns and the near water’s calm, off by default (master’s water)', async () => {
  // Under 1% of a full frame at their tuned values (1 and 0.6), so not kept on (docs/graphics-r25/nature.md).
  assert.equal(SURFACE_DEFAULTS.waterColumns, 0);
  assert.equal(SURFACE_DEFAULTS.waterCalm, 0);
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
  assert.ok(block.includes('if (texelFetch(resolvedData, bank, 0).w >= .5) {') && block.includes('if (l < 2. * beside) continue;'));
  // A rail, pier or car in front of the water is not its shore: only the sky or something beyond the water is.
  assert.ok(block.includes('if (beyond.w >= .5 || beyond.x > depth) { shore = y; break; }'));
  // Still dashes under still lights: nothing in the block reads the clock or the frame.
  assert.ok(!/artTime|frameIndex|uTime/.test(block), 'the columns do not depend on time');
  // WebGL 2 loops with constant bounds; the reach only breaks out early.
  assert.ok(block.includes('for (int k = 1; k <= 240; k++) {') && block.includes('for (int k = 0; k < 40; k++) {'));
  // The live control: clamped, the reach at least a row.
  assert.ok(surfaces.includes('compositeUniforms.waterColumns.value.set(Math.max(0, o.waterColumns), Math.max(1, o.waterColumnReach),'));
  assert.ok(surfaces.includes('waterColumns: { value: new THREE.Vector4(0, 90, .4, 0) }'), 'off until configured');
});

test('round twenty-five willows: thin strands in bunches, drawn on their own random stream after the original', async () => {
  const flora = await source('game/three/period-city/flora.ts');
  assert.ok(flora.includes('export const WILLOW_STRANDS_R25 = true;'));
  // The original strands still draw first and consume the atlas's shared stream, so every later cell is unchanged.
  const original = flora.indexOf('for (let i = 2; i < 4; i++) willowStrands(g, random, i * 256, 256, 256);');
  const bunches = flora.indexOf('if (WILLOW_STRANDS_R25) { const own = seeded(2509); for (let i = 2; i < 4; i++) willowBunches(g, own, i * 256, 256, 256); }');
  const susuki = flora.indexOf('for (let i = 0; i < 2; i++) susukiClump(g, random, i * 512, 512, 512);');
  assert.ok(original > 0 && bunches > original && susuki > bunches);
  // The new strands clear only their own cells.
  const body = flora.slice(flora.indexOf('function willowBunches('), flora.indexOf('function willowBunches(') + 1200);
  assert.ok(body.includes('g.clearRect(x0, y0, size, size);') && body.includes('for (let s = 0; s < 15; s++)'));
});

test('round twenty-five canopy: the verge stays bare, the wood beyond it is under crowns', () => {
  assert.equal(terrainCanopy.value, 1);
  assert.equal(terrainCanopyAt(0), 0);
  assert.equal(terrainCanopyAt(18), 0, 'bare where the Arcade banks begin');
  assert.equal(terrainCanopyAt(34), 1);
  assert.equal(terrainCanopyAt(120), 1);
  assert.equal(terrainCanopyAt(Number.NaN), 0);
  let last = 0;
  for (let d = 0; d <= 60; d += .5) { const c = terrainCanopyAt(d); assert.ok(c >= last - 1e-12, `monotonic at ${d}`); last = c; }
});

test('the banks and the Arcade ground carry the canopy share per vertex', async t => {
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

  // The switchback hillsides keep their lawns and litter: no canopy share there.
  const slope = createSlopeTerrain(straight(), [], undefined, 0);
  assert.equal((slope.group.children[0] as THREE.Mesh).geometry.getAttribute('terrainCanopy'), undefined);
  const shapes = createArcadeGroundField(straight(300, 4), () => ({ edge: Infinity, flat: false }));
  assert.ok('beyond' in shapes.sample(1e6, 1e6) && 'beyond' in shapes.sample(60, 100), 'one result shape at every return');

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

test('the canopy is a painted crown tile in world space, weighted by its share, under a uniform branch only', async () => {
  const terrain = await source('game/three/terrain.ts');
  // A uniform condition only: the tile's mip levels are taken by the whole 2x2 quad.
  assert.ok(terrain.includes('if (soraCanopy > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, soraCanopyColour(vSoraCanopy.xyz), soraCanopy * vSoraCanopy.w);'));
  // No view-dependent marching and no screen derivatives: the tile is looked up by world position, weighted by the
  // smooth vertex normal (it cannot slide or smear with the view, nor show the triangles' edges).
  const header = terrain.slice(terrain.indexOf('const CANOPY_HEADER'), terrain.indexOf('/** The canopy over the ground'));
  assert.ok(header.includes('texture2D(soraCanopyMap, w.zy /') && header.includes('pow(abs(vSoraCanopyNormal), vec3(4.))'));
  assert.ok(!header.includes('cameraPosition') && !/for \(int/.test(header) && !/dFd[xy]/.test(header));
  // Each crown's leaf clumps are drawn once for all its wrapped copies (no seam at the tile's edges).
  const tile = terrain.slice(terrain.indexOf('function canopyTile('), terrain.indexOf('const CANOPY_HEADER'));
  const loop = tile.slice(tile.indexOf('for (const c of crowns)'));
  assert.ok(loop.length > 100 && !loop.includes('random()'), 'nothing random inside the wrap loop');
});

test('canopy code only on the canopied ground; the autumn city banks get the autumn crowns', async t => {
  const { module: terrain } = await runnerImport<typeof import('../src/game/three/terrain')>(
    fileURLToPath(new URL('../src/game/three/terrain.ts', import.meta.url)));
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const compile = (material: THREE.Material) => {
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader } as unknown as THREE.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, undefined as unknown as THREE.WebGLRenderer);
    return { shader, key: material.customProgramCacheKey() };
  };
  const slope = compile((terrain.createSlopeTerrain(straight(), [], undefined, 0).group.children[0] as THREE.Mesh).material as THREE.Material);
  assert.ok(!slope.shader.vertexShader.includes('terrainCanopy') && !slope.shader.fragmentShader.includes('soraCanopy'), 'no canopy code on the hillsides');
  assert.ok(!slope.key.includes('canopy'));
  const summer = compile((terrain.createTerrain(straight(), 0).children[0] as THREE.Mesh).material as THREE.Material);
  const autumn = compile((terrain.createTerrain(straight(), 2, undefined, 'autumn').children[0] as THREE.Mesh).material as THREE.Material);
  const arcade = compile(terrain.terrainGroundMaterial());
  for (const { shader, key } of [summer, autumn, arcade]) {
    assert.ok(shader.vertexShader.includes('attribute float terrainCanopy;') && shader.fragmentShader.includes('soraCanopyColour('));
    assert.ok(key.endsWith('-canopy') && shader.uniforms.soraCanopy === terrain.terrainCanopy);
  }
  // The season is the tile only (a uniform): one program, two tiles, each built once.
  assert.equal(summer.key, autumn.key);
  assert.notEqual(autumn.shader.uniforms.soraCanopyMap!.value, summer.shader.uniforms.soraCanopyMap!.value);
  assert.equal(arcade.shader.uniforms.soraCanopyMap!.value, summer.shader.uniforms.soraCanopyMap!.value);
  // The autumn city routes' wooded hills (Iimoriyama, Keage) pass the autumn season.
  const world = await source('game/three/world.ts');
  assert.ok(world.includes("!course.storySummer && scene?.trees?.kind === 'momiji' ? 'autumn' : 'summer', 'town'));"));
});
