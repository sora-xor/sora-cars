import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { SURFACE_DEFAULTS } from '../src/game/three/pixel-art/surfaces';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');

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
