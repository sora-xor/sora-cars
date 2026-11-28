import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { crownThin, crownThinGlsl } from '../src/game/three/autumn-foliage';
import { FLORA_KIND, floraMeshes } from '../src/game/three/period-city/flora';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');

test('round twenty: whole inner sprays of the maple crowns fold away, the outer tips stay, and 0 restores the crowns', async () => {
  assert.equal(crownThin.value, .7);
  const glsl = crownThinGlsl('soraCrownThin');
  // Only inner maple leaves (w .05-.45) under the thinning fold to their stalk; outer maple leaves (w 0) and every other
  // plant (w 1) never do, and at 0 nothing does.
  assert.ok(glsl.includes('if (leafCentre.w > .02 && leafCentre.w < .5 && (leafCentre.w - .05) / .4 < soraCrownThin) transformed = leafCentre.xyz;'));
  const [world, flora, scenery] = await Promise.all([source('game/three/world.ts'), source('game/three/period-city/flora.ts'), source('game/three/scenery.ts')]);
  // Both crown systems take it after the leaf growth, from the one shared uniform.
  assert.ok(world.includes('shader.uniforms.soraCrownThin = crownThin;') && flora.includes('shader.uniforms.soraCrownThin = crownThin;'));
  assert.ok(world.includes("${leafGrowthGlsl('soraLeafGrowth')}${crownThinGlsl('soraCrownThin')}"));
  assert.ok(flora.includes("${leafGrowthGlsl('soraLeafGrowth')}${crownThinGlsl('soraCrownThin')}"));
  // The roadside momiji mark the pad round each twig tip by its spray (a golden-ratio sequence, no draw from the tree's
  // random stream); the cherries' petals stay w 1.
  assert.ok(scenery.includes('const spray = .05 + .4 * ((limb * 3 + twig + 1) * 0.6180339887 % 1);'));
  assert.ok(scenery.includes('maple ? innerLeaf ? spray : 0 : 1'));
});

test('round twenty: a flora maple keeps its outer tips whole and spreads its inner pads over the thinning range', () => {
  for (let variant = 0; variant < 5; variant++) checkMaple(floraMeshes([FLORA_KIND.maple, 0, 0, 0, 0, 1, .5, .2, .1, variant]));
});
function checkMaple(meshes: ReturnType<typeof floraMeshes>): void {
  const leaves = meshes.find(m => m.name.includes('leaves'))!, centre = leaves.geometry.getAttribute('leafCentre');
  const ws: number[] = [];
  for (let i = 0; i < centre.count; i += 4) {
    // A card's four corners carry one tag, so a card folds whole.
    for (let k = 1; k < 4; k++) assert.equal(centre.getW(i + k), centre.getW(i));
    ws.push(centre.getW(i));
  }
  const outer = ws.filter(w => w === 0).length, inner = ws.filter(w => w >= .05 && w <= .45);
  assert.ok(outer > 0 && inner.length > 0 && outer + inner.length === ws.length);
  // Inner cards carry a pad's value, so whole pads fold together; the values spread over the range (no clump at one end).
  const lower = inner.filter(w => (w - .05) / .4 < .5).length / inner.length;
  assert.ok(lower > .3 && lower < .7, `inner pads below the midpoint: ${lower}`);
  for (const mesh of meshes) mesh.geometry.dispose();
}

test('round twenty: the far towers stay near the night violet through the twilight with dimmer lights, the night untouched', async () => {
  const { skylineTwilight } = await import('../src/game/three/period-city/skyline');
  assert.equal(skylineTwilight.value, 1);
  const skyline = await source('game/three/period-city/skyline.ts');
  assert.ok(skyline.includes('this.silhouette.color.lerpColors(this.night, this.dawn, THREE.MathUtils.smoothstep(daylight, .2 + .25 * skylineTwilight.value, 1));'));
  // Their lights take .6 from the twilight on; the night (daylight under .1) keeps them whole.
  const { skylineWindowGain } = await import('../src/game/three/period-city/skyline');
  assert.equal(skylineWindowGain.value, .6);
  assert.ok(skyline.includes('* THREE.MathUtils.lerp(1, skylineWindowGain.value, THREE.MathUtils.smoothstep(daylight, .1, .3)));'));
});
