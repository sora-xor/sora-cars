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

test('B3: the real picture\'s street people keep a third of the night lift; the pixel and clean pictures keep it whole', async () => {
  const { setPicture } = await import('../src/game/three/graphics');
  const { PeriodPeople, PEOPLE_LOOK, REAL_PEOPLE_NIGHT_LIFT } = await import('../src/game/three/period-city/people');
  const ladder = ['ladder-a.png', 'ladder-b.png'];
  /** The lift the shader multiplies the figure's own colour by after dark (spriteShade.w). */
  const lift = (people: InstanceType<typeof PeriodPeople>) => {
    const shader = program(); (people.mesh.material as THREE.Material).onBeforeCompile(shader, renderer);
    assert.ok(shader.fragmentShader.includes('totalEmissiveRadiance += diffuseColor.rgb * spriteNight * (spriteLook.x < .5 ? vec3(.1) : spriteShade.w * vec3(.92, .86, 1.3));'));
    return (shader.uniforms.spriteShade!.value as THREE.Vector4).w;
  };
  assert.equal(REAL_PEOPLE_NIGHT_LIFT, 1 / 3);
  try {
    for (const picture of ['pixel', 'clean'] as const) {
      setPicture(picture);
      const people = new PeriodPeople(undefined, undefined, ladder);
      assert.equal(people.nightLift, 1);
      assert.equal(lift(people), PEOPLE_LOOK.lift, `${picture}: the merged lift`);
    }
    setPicture('real');
    const real = new PeriodPeople(undefined, undefined, ladder);
    assert.equal(real.options().lift, PEOPLE_LOOK.lift, 'the look itself is unchanged');
    assert.ok(Math.abs(lift(real) - PEOPLE_LOOK.lift / 3) < 1e-9, 'a third of it drawn');
    await real.configure({ lift: .6 });
    assert.ok(Math.abs(lift(real) - .2) < 1e-9, 'a changed look keeps the share');
    // Live, for A/B captures: the whole lift back.
    real.nightLift = 1; await real.configure({});
    assert.equal(lift(real), .6);
  } finally { setPicture('pixel'); }
});
