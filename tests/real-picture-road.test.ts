import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { decorateRealAsphalt, decorateRealCover, REAL_COVERS, REAL_ROAD_DEFAULTS, realRoadOptions, updateRealGround } from '../src/game/three/real/road';
import { REAL_GROUND_GLSL, realGroundUniforms, shareRealGroundUniforms } from '../src/game/three/real/road-glsl';
import { configureReal, realOptionDefaults } from '../src/game/three/real/options';
import { StreetPoolField } from '../src/game/three/street-pools';
import { realGlossFragment } from '../src/game/three/real/gloss';
import { realGroundSlope } from '../src/game/three/real/ground-detail';
import { useRealLight } from '../src/game/three/real/frame';
import { decorateRoadFinish } from '../src/game/three/road-finish';
import { decorateKerb } from '../src/game/three/paving-joints';

const renderer = {} as THREE.WebGLRenderer;
function program() {
  return { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    uniforms: {} } as unknown as Parameters<THREE.Material['onBeforeCompile']>[0];
}
const count = (source: string, text: string) => source.split(text).length - 1;

test('the real asphalt composes after the road finish and hands its gloss to PIPELINE\'s helper', () => {
  const arm = new THREE.Texture();
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), normalMap: new THREE.Texture(), roughnessMap: arm, aoMap: arm, metalnessMap: arm });
  const finish = decorateRoadFinish(material);
  finish.setEnabled(false);
  const before = material.customProgramCacheKey();
  decorateRealAsphalt(material);
  assert.notEqual(material.customProgramCacheKey(), before);
  assert.ok(material.customProgramCacheKey().endsWith(':sora-real-asphalt-v1'));
  const shader = program(); material.onBeforeCompile(shader, renderer);
  const f = shader.fragmentShader, v = shader.vertexShader;
  for (const chunk of ['map_fragment', 'normal_fragment_maps', 'roughnessmap_fragment', 'lights_physical_fragment', 'lights_fragment_begin',
    'lights_fragment_end', 'opaque_fragment', 'dithering_fragment']) assert.equal(count(f, `#include <${chunk}>`), 1, chunk);
  // decorateRealGloss is a no-op outside the real picture (as here); applied to this source it writes the gloss after
  // the road finish's metadata alpha, and the variable names do not collide.
  const composed = realGlossFragment(f, 'soraRealGroundGloss');
  const finishAlpha = composed.indexOf('gl_FragColor.a = .875;'), gloss = composed.indexOf('gl_FragColor.a = 1.0 - soraRealGloss;');
  assert.ok(finishAlpha > 0 && gloss > finishAlpha, 'gloss alpha is written after every other alpha');
  assert.equal(count(composed, 'float soraRealGloss'), 1);
  assert.equal(count(composed, 'uniform float soraRealSsrOn'), 1);
  assert.equal(count(f, 'gl_FragColor.a = 1.'), 0, 'the asphalt itself leaves the alpha to the helper');
  // The ground state is set before the physical material reads it.
  assert.ok(f.indexOf('roughnessFactor = sRough;') < f.indexOf('#include <lights_physical_fragment>'));
  assert.ok(f.indexOf('material.specularColor = vec3(mix(.04, soraRealFilmF0') < f.indexOf('#include <lights_fragment_begin>'));
  // Road space and the scan at its authored 3 m.
  assert.ok(v.includes('attribute float roadWidth;') && v.includes('soraRealRoad = vec3(uv * 6.'));
  assert.ok(v.includes('uv.y * 2.'), 'the 3 m scan along a 6 m ribbon UV');
  for (const name of Object.keys(realGroundUniforms)) assert.equal(shader.uniforms[name], realGroundUniforms[name as keyof typeof realGroundUniforms]);
  assert.ok(shader.uniforms.soraRealManhole && shader.uniforms.soraRealGrate, 'decals bound');
  assert.equal(material.transparent, false);
  // The water's slope comes from the final gloss through the function PIPELINE's reflections call (one mask, not two).
  assert.ok(f.indexOf('soraRealGroundGloss = (1. - sRough)') < f.indexOf('sSlope += soraRealWaterSlope(sRings, sW.xz, sFoot, soraRealGroundGloss);'));
});

test('ground covers wet only what faces up and keep their own film roughness', () => {
  // As infrastructure.ts composes it: decorateKerb's joints, then the real cover.
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  decorateKerb(material);
  decorateRealCover(material, REAL_COVERS.kerb);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  // The real kerb draws its own wet flags in place of decorateKerb's tone.
  assert.ok(shader.fragmentShader.includes('diffuseColor.rgb *= mix(1., soraTone, soraPavingStrength * 0.);'));
  assert.ok(shader.fragmentShader.includes('cFilm = max(cFilm, sPuddle);'));
  assert.ok(shader.fragmentShader.includes('vec2 cSlope = cSlabSlope + soraRealGroundSlope(cW, cFoot, soraRealGroundGloss);'));
  assert.ok(shader.fragmentShader.includes('float cUp = smoothstep(.55, .85, cGeo.y);'));
  assert.ok(shader.fragmentShader.includes(`roughnessFactor = mix(${REAL_COVERS.kerb.dry.toFixed(3)}, ${REAL_COVERS.kerb.wet.toFixed(3)}, cFilm);`));
  assert.ok(shader.fragmentShader.includes('soraRealGroundGloss = (1. - roughnessFactor) * cUp;'));
  assert.ok(material.customProgramCacheKey().includes('sora-real-cover-kerb'));
  for (const cover of Object.values(REAL_COVERS)) {
    assert.ok(cover.wet < cover.dry, `${cover.key}: a film is smoother than the dry surface`);
    assert.ok(cover.darken > 0 && cover.darken < 1);
  }
});

test('the ground uniforms follow the game and the live options, clamped', () => {
  realRoadOptions();
  assert.deepEqual(realOptionDefaults().road, REAL_ROAD_DEFAULTS);
  updateRealGround(.85, 0, 12.5);
  assert.equal(realGroundUniforms.soraRealWet.value, .85);
  assert.equal(realGroundUniforms.soraRealRain.value, 0);
  assert.equal(realGroundUniforms.soraRealTime.value, 12.5);
  // Where it rains the road is soaked.
  updateRealGround(.4, 1, 12.5);
  assert.deepEqual([realGroundUniforms.soraRealWet.value, realGroundUniforms.soraRealRain.value], [1, 1]);
  updateRealGround(Number.NaN, 4, Number.POSITIVE_INFINITY);
  assert.deepEqual([realGroundUniforms.soraRealWet.value, realGroundUniforms.soraRealRain.value, realGroundUniforms.soraRealTime.value], [1, 1, 0]);
  updateRealGround(Number.NaN, Number.NaN, 0);
  assert.deepEqual([realGroundUniforms.soraRealWet.value, realGroundUniforms.soraRealRain.value], [0, 0]);
  // LIGHT's rain in the picture (its object registered with the pipeline) wets the road on a dry race.
  const light = { exposure: 1, white: new THREE.Vector3(1, 1, 1), bloom: 1, haze: new THREE.Color(), rain: .6 };
  useRealLight(light);
  updateRealGround(.3, 0, 0);
  assert.equal(realGroundUniforms.soraRealRain.value, .6);
  assert.equal(realGroundUniforms.soraRealWet.value, 1);
  // Even a drizzle in the picture soaks a road the dawn has half dried.
  light.rain = .2;
  updateRealGround(.2, 0, 0);
  assert.ok(realGroundUniforms.soraRealWet.value > .7);
  light.rain = 0;
  updateRealGround(.3, 0, 0);
  assert.equal(realGroundUniforms.soraRealWet.value, .3);
  configureReal('road', { wetBias: -.5, puddles: 0, ripples: .5 });
  updateRealGround(.85, 0, 1);
  assert.ok(Math.abs(realGroundUniforms.soraRealWet.value - .35) < 1e-9);
  assert.equal(realGroundUniforms.soraRealPuddleGain.value, 0);
  assert.equal(realGroundUniforms.soraRealRippleGain.value, .5);
  configureReal('road', { wetBias: 0, puddles: 1, ripples: 1 });
  assert.throws(() => configureReal('road', { puddle: 1 }), /Unknown real picture option road.puddle/);
  // Time wraps well inside float precision.
  updateRealGround(1, 1, 5000);
  assert.ok(realGroundUniforms.soraRealTime.value < 4096);
});

test('the shared reflection GLSL exposes the slope PIPELINE bends its rays by', () => {
  for (const fn of ['vec2 soraRealGroundSlope(vec3 world, float footprint, float gloss)', 'vec3 soraRealRipples(vec2 xz, float footprint)',
    'vec2 soraRealWaterSlope(vec3 rings, vec2 xz, float footprint, float gloss)',
    'vec2 soraRealUndulationSlope(vec2 xz, float footprint)']) assert.ok(REAL_GROUND_GLSL.includes(fn), fn);
  // No uniform shares a name with a function (GLSL would reject the program).
  const uniforms = [...REAL_GROUND_GLSL.matchAll(/uniform float (\w+);/g)].map(m => m[1]!);
  const functions = [...REAL_GROUND_GLSL.matchAll(/^\w+ (\w+)\(/gm)].map(m => m[1]!);
  assert.equal(uniforms.filter(u => functions.includes(u)).length, 0);
  assert.deepEqual(uniforms.sort(), Object.keys(realGroundUniforms).sort());
  const shader = { uniforms: {} as Record<string, THREE.IUniform> };
  shareRealGroundUniforms(shader);
  assert.equal(shader.uniforms.soraRealWet, realGroundUniforms.soraRealWet);
  // Registered with PIPELINE's reflection pass (two-argument form) when the road's options are first used.
  realRoadOptions();
  assert.equal(realGroundSlope().glsl, REAL_GROUND_GLSL);
  assert.ok(/vec2 soraRealGroundSlope\(vec3 world, float footprint\) \{/.test(REAL_GROUND_GLSL));
  assert.equal(realGroundSlope().uniforms, realGroundUniforms);
});

test('street pools keep their pixel and clean programs outside the real picture', () => {
  const field = new StreetPoolField(), material = new THREE.MeshStandardMaterial();
  field.enabled = true;
  field.decorate(material);
  assert.equal(material.customProgramCacheKey().endsWith(':sora-street-pools-diffuse-1'), true);
  const shader = program(); material.onBeforeCompile(shader, renderer);
  assert.ok(shader.fragmentShader.includes('vec3 poolIrradiance = vec3(0.);'), 'the diffuse gather, as before');
  field.dispose();
});
