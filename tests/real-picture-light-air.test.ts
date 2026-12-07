import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { airTransmittance, installRealFog, MIST_HEIGHT, RealFog, realFogInstalled, realFogUniforms } from '../src/game/three/real/light-fog';
import { realLightFrame, type RealLightInput } from '../src/game/three/real/light-moods';

const night: RealLightInput = { daylight: 0, sunElevation: 0.6, night: 'city', weather: 0, golden: 0, dawn: 0, lampsOn: 1 };

test('the air: haze alone without mist, the mist thins with height and fills the hollows without blowing up', () => {
  // No mist: three's own exp2 fog exactly.
  for (const d of [10, 100, 400]) assert.ok(Math.abs(airTransmittance(0.004, 0, d, 0) - Math.exp(-((0.004 * d) ** 2))) < 1e-12);
  // Along the road (no rise) the mist takes more than the haze alone; a tower's top 60 m up keeps more than its foot.
  const foot = airTransmittance(0.004, 0.002, 300, 0), top = airTransmittance(0.004, 0.002, 300, 60);
  assert.ok(foot < airTransmittance(0.004, 0, 300, 0));
  assert.ok(top > foot * 1.3, `top ${top} foot ${foot}`);
  // Looking down into a valley the mist is thicker; a deep one is clamped (finite, never below 0).
  const valley = airTransmittance(0, 0.004, 200, -2 * MIST_HEIGHT), abyss = airTransmittance(0, 0.004, 200, -400);
  assert.ok(valley < airTransmittance(0, 0.004, 200, 0));
  assert.ok(Number.isFinite(abyss) && abyss > 0 && abyss <= valley);
  // Continuous where the level-ray series takes over (|rise| = a thousandth of the scale height).
  const edge = MIST_HEIGHT * 1e-3;
  for (const s of [1, -1]) assert.ok(Math.abs(airTransmittance(0, 0.003, 150, s * edge * 0.999999) - airTransmittance(0, 0.003, 150, s * edge * 1.000001)) < 1e-7);
});

test('the air: the fog chunks gain one branch, chosen by a sentinel no stock fog uses', () => {
  const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
  const exp2 = chunk.fog_fragment!.match(/#ifdef FOG_EXP2[\s\S]*?#else/)![0];
  installRealFog();
  installRealFog();
  assert.ok(realFogInstalled());
  assert.equal(chunk.fog_fragment!.split('fogFar < 0.0').length, 2, 'patched once');
  assert.ok(chunk.fog_fragment!.includes(exp2), 'the exp2 branch is untouched');
  assert.ok(chunk.fog_fragment!.includes('smoothstep( fogNear, fogFar, vFogDepth )'), 'the linear branch is kept');
  assert.ok(chunk.fog_vertex!.includes('vSoraFogHeight') && chunk.fog_pars_vertex!.includes('vSoraFogHeight')
    && chunk.fog_pars_fragment!.includes('vSoraFogHeight'));
  const fog = new RealFog();
  fog.haze = 0.005; fog.mist = 0;
  assert.ok(fog.far < 0, 'the sentinel holds with no mist');
  fog.mist = 0.002;
  assert.equal(fog.mist, 0.002); assert.equal(fog.near, 0.005);
  // The shader reads the mist at the camera's own height: the chase view's, the bumper's (denser), the aerial view's.
  fog.cameraHeight = 2.5;
  assert.ok(Math.abs(-fog.far - 0.002 * Math.exp(-2.5 / MIST_HEIGHT)) < 1e-12);
  fog.cameraHeight = 0.5; const bumper = -fog.far;
  fog.cameraHeight = 42; const aerial = -fog.far;
  assert.ok(bumper > 0.002 * Math.exp(-2.5 / MIST_HEIGHT) && aerial < 0.002 * Math.exp(-6) && aerial > 0);
  fog.cameraHeight = NaN;
  assert.equal(fog.cameraHeight, 2.5, 'an unknown height falls back to the chase camera');
  assert.ok(airTransmittance(0, 0.003, 100, 0, 0.5) < airTransmittance(0, 0.003, 100, 0, 2.5));
});

test('the air toward the light: one colour mix in the real branch only, its uniforms shared by every built-in program', () => {
  installRealFog();
  const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
  // The stock mix is replaced by one that reads the direction-mixed colour; the exp2 fog keeps fogColor.
  assert.equal(chunk.fog_fragment!.split('gl_FragColor.rgb = mix( gl_FragColor.rgb, soraFogColour, fogFactor );').length, 2);
  assert.ok(!chunk.fog_fragment!.includes('mix( gl_FragColor.rgb, fogColor, fogFactor )'));
  assert.match(chunk.fog_fragment!, /#ifndef FOG_EXP2\s+if \( soraAir && soraFogToward\.w > 0\.5 \)/);
  assert.ok(chunk.fog_pars_fragment!.includes('uniform vec4 soraFogToward;') && chunk.fog_vertex!.includes('vSoraFogRay'));
  for (const name of ['standard', 'physical', 'lambert', 'phong', 'basic'] as const) {
    const lib = THREE.ShaderLib[name]!;
    assert.equal(lib.uniforms.soraFogToward, realFogUniforms.soraFogToward, name);
    // A program's clone of the built-in uniforms reads the one shared value (light.ts sets it once a frame).
    assert.equal(THREE.UniformsUtils.clone(lib.uniforms).soraFogToward!.value, realFogUniforms.soraFogToward.value, name);
  }
  const merged = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]) as Record<string, THREE.IUniform>;
  assert.equal(merged.soraFogLight!.value, realFogUniforms.soraFogLight.value, 'a shader material merging the fog uniforms');
  // Off until light.ts sets it (w 0): a page that never draws the real picture keeps one colour.
  assert.equal(realFogUniforms.soraFogToward.value.w, 0);
});

test('the air at dawn: a city street keeps half its mist again, the valleys three times (critique 2\'s C3)', () => {
  const base = { daylight: 1, sunElevation: 0.19, weather: 0, golden: 0, lampsOn: 0 } as const;
  const city = (dawn: number) => realLightFrame({ ...base, night: 'city', dawn }).mist;
  const valley = (dawn: number) => realLightFrame({ ...base, night: 'mountain', dawn }).mist;
  assert.ok(Math.abs(city(1) / city(0) - 1.5) < 1e-9 && Math.abs(valley(1) / valley(0) - 3) < 1e-9);
});

test('the air per mood: Tokyo rain lays a little spray mist, dawn the most, every value finite', () => {
  const rain = realLightFrame(night), dawn = realLightFrame({ ...night, daylight: 1, dawn: 1, night: 'mountain' });
  const day = realLightFrame({ ...night, daylight: 1 });
  assert.ok(rain.mist > 0 && rain.mist < 0.005);
  assert.ok(dawn.mist > day.mist * 2);
  for (const frame of [rain, dawn, day]) assert.ok(Number.isFinite(frame.mist) && frame.mist >= 0);
});
