import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createPaintedSky } from '../src/poc/painted-sky';

const sun = new THREE.Vector3(0, .2, 1).normalize();

test('round twenty: capture controls for the lit groups and deck glow stay independent through hour changes', t => {
  const sky = createPaintedSky();
  t.after(() => sky.dispose());
  const { uniforms } = sky.mesh.material as THREE.ShaderMaterial;
  const groups = uniforms.skyRaceLitGroups, glow = uniforms.skyRaceDeckGlow;
  assert.equal(groups, sky.raceLitGroups);
  assert.equal(glow, sky.raceDeckGlow);
  assert.equal(groups.value, 1);
  assert.equal(glow.value, 1);
  groups.value = 0;
  sky.setRacingSky(.45, sun, 0);
  assert.equal(groups.value, 0);
  assert.equal(glow.value, 1);
  glow.value = 0;
  sky.setRacingSky(1, sun, 1);
  sky.setRacingDawn(1);
  assert.equal(groups.value, 0);
  assert.equal(glow.value, 0);
  assert.equal(uniforms.skyRacePopcornFill.value, .7);
});

test('round twenty: only dusk and a low morning sun light the deck', t => {
  const sky = createPaintedSky();
  t.after(() => sky.dispose());
  const { uniforms } = sky.mesh.material as THREE.ShaderMaterial;
  const deckHour = () => uniforms.skyRaceDay.value * (uniforms.skyRaceCloud.value as THREE.Vector4).w;
  // The dusk key sits above the horizon even when the sun has set behind Aizu's mountains.
  const duskKey = new THREE.Vector3(52, 24, 38).normalize();
  sky.setRacingSky(.45, duskKey, 0, { lowSun: true });
  assert.ok(deckHour() > 0, 'Aizu afterglow');
  sky.setRacingSky(0, duskKey, 0, { lowSun: true });
  assert.equal(uniforms.skyRaceDay.value, 0);
  assert.equal(deckHour(), 0, 'night');
  sky.setRacingSky(1, sun, 0);
  assert.equal(deckHour(), 0, 'daylight without sunrise');
  sky.setRacingSky(1, sun, 1);
  assert.ok(deckHour() > 0, 'Nikkō sunrise, at the same daylight');
  sky.setRacingSky(1, new THREE.Vector3(0, 1, 0), 1);
  assert.equal(deckHour(), 0, 'a sun high overhead');
  sky.setRacingSky(.96, sun, .8, { lowSun: true });
  assert.equal(deckHour(), 0, 'Sarusawa golden afternoon carries a sunrise parameter');
  sky.setRacingSky(.96, sun, .8);
  assert.ok(deckHour() > 0, 'changing route at the same hour re-evaluates the morning light');
});

test('round twenty: zero bypasses the new lighting and the sky keeps the two existing lobe searches', t => {
  const sky = createPaintedSky();
  t.after(() => sky.dispose());
  const { fragmentShader } = sky.mesh.material as THREE.ShaderMaterial;
  const glsl = fragmentShader.replace(/\/\/[^\n]*/g, '');
  // Zero, night, and turning off the existing per-cluster style all preserve the previous body and rim.
  assert.ok(glsl.includes('float groups = clamp(skyRaceLitGroups, 0., 1.) * skyRaceDay * skyRaceStyle.x;'));
  assert.ok(glsl.includes('if (groups > 0.) {'));
  assert.ok(glsl.includes('warmth = mix(warmth, sunlit, groups);'));
  assert.match(glsl, /rim \*= mix\(1\., [^;]+, groups\);/);
  // The shorter light interval fades from four art cells (1/4 interval per cell) to two.
  assert.ok(glsl.includes('float footprint = cellAngle * 76.;'));
  assert.match(glsl, /float sunlit = [^;]+\* \(1\. - smoothstep\(\.25, \.5, footprint\)\);/);
  // The independent deck control also vanishes outside the hour window checked above.
  assert.ok(glsl.includes('float deckLight = clamp(skyRaceDeckGlow, 0., 1.) * skyRaceDay * skyRaceCloud.w'));
  // One definition and the two samples for the body and its underside.
  assert.equal(glsl.match(/\bpopcornField\s*\(/g)?.length, 3);
});
