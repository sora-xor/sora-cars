import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

// Round 26 review, the LOOK fixes of Codex's third critique of the real picture (output/r26/codex/critique3/answer.md),
// each proven on a BEFORE | AFTER | TARGET sheet (output/r26/fix/look/). The pixel and clean pictures do not change.

const renderer = {} as THREE.WebGLRenderer;
function program() {
  return { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} as Record<string, THREE.IUniform> } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
}

test('B2: a soaked road drowns the paint\'s beads and lowers its glow floor; a damp or dry road keeps both', async () => {
  const { decorateRealAsphalt, REAL_ROAD_DEFAULTS } = await import('../src/game/three/real/road');
  const { configureReal } = await import('../src/game/three/real/options');
  // Damp and dry roads as merged; the soaked road's lines fall in and out of the lamps' light (tokyo:0:0.25, 0.62).
  assert.equal(REAL_ROAD_DEFAULTS.paintRetro, 3); assert.equal(REAL_ROAD_DEFAULTS.paintGlow, .5);
  assert.equal(REAL_ROAD_DEFAULTS.paintRetroSoaked, 1); assert.equal(REAL_ROAD_DEFAULTS.paintGlowSoaked, .2);
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateRealAsphalt(material);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  const f = shader.fragmentShader;
  assert.equal(shader.uniforms.soraRealPaintRetroSoaked!.value, 1);
  assert.equal(shader.uniforms.soraRealPaintGlowSoaked!.value, .2);
  // The blend follows the film's own soak (wetness .6 to .95), set with the paint before the lights read it.
  const soak = f.indexOf('float sSoaked = smoothstep(.6, .95, sWet);');
  const retro = f.indexOf('soraRealRetroGain = mix(soraRealPaintRetro, soraRealPaintRetroSoaked, sSoaked);');
  const glow = f.indexOf('soraRealGlowGain = mix(soraRealPaintGlow, soraRealPaintGlowSoaked, sSoaked);');
  assert.ok(soak > 0 && retro > soak && glow > soak, 'blended after the soak is known');
  assert.ok(retro < f.indexOf('#include <lights_physical_fragment>') && glow < f.indexOf('#include <lights_physical_fragment>'));
  // Every light's bead return and the glow floor take the blended gains (not the damp road's values whatever the water).
  const wrapper = f.slice(f.indexOf('void soraRealPaintDirect('), f.indexOf('#define RE_Direct soraRealPaintDirect'));
  assert.ok(wrapper.includes('soraRealRetro * (soraRealRetroGain * exp(-observed'));
  assert.ok(!wrapper.includes('soraRealPaintRetro *'));
  assert.ok(f.includes('reflectedLight.indirectDiffuse += soraRealGlowGain * soraRealPaintMask * BRDF_Lambert(material.diffuseColor);'));
  assert.ok(!f.includes('soraRealPaintGlow * soraRealPaintMask'));
  // Live, for A/B captures: the merged look is paintRetroSoaked 3, paintGlowSoaked .5.
  configureReal('road', { paintRetroSoaked: 3, paintGlowSoaked: .5 });
  assert.equal(shader.uniforms.soraRealPaintRetroSoaked!.value, 3); assert.equal(shader.uniforms.soraRealPaintGlowSoaked!.value, .5);
  configureReal('road', { paintRetroSoaked: 1, paintGlowSoaked: .2 });
});
