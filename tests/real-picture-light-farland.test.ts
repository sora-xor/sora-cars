import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FOREST_SHARE, realFarLand, realFarLandOn, type FarLandUniforms } from '../src/game/three/real/light-farland';
import { realFogUniforms } from '../src/game/three/real/light-fog';
import { realLight } from '../src/game/three/real/light-state';

const luminance = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const uniforms = (): FarLandUniforms => ({
  landTint: { value: new THREE.Color('#d8c4c0') }, hazeColour: { value: new THREE.Color('#7a6c9c') },
  hazeSunward: { value: new THREE.Color('#7a6c9c') }, farDayGain: { value: 2.5 },
  farRidgeAway: { value: new THREE.Color('#3f3a72') }, farRidgeToward: { value: new THREE.Color('#4c3866') },
  farSnow: { value: new THREE.Color('#d6d2e4') },
});

test('the far land keeps the repaints\' paint until LIGHT has published its air, or with the switch off', () => {
  const u = uniforms(), frame = realLight.frame;
  realLight.frame = 0; realLight.fog.setRGB(.2, .25, .3);
  assert.equal(realFarLand(u), false);
  assert.equal(u.hazeColour.value.getHexString(), '7a6c9c');
  realLight.frame = 1; realFarLandOn.value = false;
  assert.equal(realFarLand(u), false);
  realFarLandOn.value = true; realLight.frame = frame;
});

test('the far land in the real air: it fades into the scene\'s haze, its forest at a forest\'s share of it, never violet', () => {
  const u = uniforms(), frame = realLight.frame;
  realLight.frame = 7; realLight.fog.setRGB(.2, .25, .3);
  realFogUniforms.soraFogToward.value.set(.9, .6, .3, 1);
  assert.equal(realFarLand(u), true);
  assert.deepEqual(u.hazeColour.value.toArray(), realLight.fog.toArray());
  // Toward the light a third of the way to C3's warm haze (the far land's sunward side is broad).
  const sun = u.hazeSunward.value;
  assert.ok(Math.abs(sun.r - (.2 + (.9 - .2) / 3)) < 1e-6 && Math.abs(sun.b - (.3 + (.3 - .3) / 3)) < 1e-6);
  // The land's own palette under a neutral light; the ridges the forest's own green (G above R and B), at its share.
  assert.ok(u.landTint.value.r === u.landTint.value.g && u.landTint.value.g === u.landTint.value.b);
  assert.equal(u.farDayGain.value, 1);
  const ridge = u.farRidgeAway.value;
  assert.ok(ridge.g > ridge.r && ridge.g > ridge.b, 'dark green, not blue-violet');
  assert.ok(Math.abs(luminance(ridge) / luminance(realLight.fog) - FOREST_SHARE) < 1e-6);
  assert.ok(luminance(u.farRidgeToward.value) > luminance(ridge));
  assert.ok(luminance(u.farSnow.value) > luminance(realLight.fog), 'snow brighter than the haze');
  realFogUniforms.soraFogToward.value.set(0, 0, 0, 0);
  realFarLand(u);
  assert.deepEqual(u.hazeSunward.value.toArray(), realLight.fog.toArray(), 'no toward haze: one colour');
  realLight.frame = frame;
});
