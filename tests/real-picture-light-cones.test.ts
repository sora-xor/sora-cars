import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { CONE_SIGMA, CONE_SKIRT_AIR, RealLampCones } from '../src/game/three/real/light-cones';
import { MAX_HALOS } from '../src/game/three/real/light-halos';
import { lightOptions } from '../src/game/three/real/light';
import { realLightFrame, type RealLightInput } from '../src/game/three/real/light-moods';
import { realLight } from '../src/game/three/real/light-state';

test('the published light names the key and the fill for the car layer', () => {
  assert.ok(realLight.key.colour instanceof THREE.Color && realLight.key.direction instanceof THREE.Vector3);
  assert.equal(typeof realLight.key.intensity, 'number');
  assert.ok(realLight.fill.sky instanceof THREE.Color && realLight.fill.ground instanceof THREE.Color);
  assert.equal(typeof realLight.fill.intensity, 'number');
});

test('lamp cones: the wet air scatters the lamp\'s intensity over 4 pi, the pool\'s cone over a quarter of its skirt', () => {
  const cones = new RealLampCones();
  const heads = Array.from({ length: MAX_HALOS + 5 }, (_, i) => new THREE.Vector3(i, 8, -i * 20));
  cones.update(heads, new THREE.Color(1, .6, .3), 420, CONE_SIGMA * 1.4, 34 * Math.PI / 180, 0.3, 0.22, 0.005, 0.001);
  const u = cones.uniforms;
  assert.ok(Math.abs(u.coneGain.value - CONE_SIGMA * 1.4 / (4 * Math.PI) * 420) < 1e-9);
  assert.ok(Math.abs(u.coneTan.value - Math.tan(34 * Math.PI / 180)) < 1e-9);
  assert.ok(Math.abs(u.coneSkirt.value - 0.3 * CONE_SKIRT_AIR) < 1e-9);
  assert.ok(Math.abs(Math.cos(Math.atan(u.coneSkirtTan.value)) - 0.22) < 1e-9);
  assert.equal(u.coneColour.value.getHex(), new THREE.Color(1, .6, .3).getHex());
  const geometry = cones.mesh.geometry as THREE.InstancedBufferGeometry;
  assert.equal(geometry.instanceCount, MAX_HALOS);
  // Nothing allocated per frame: the same buffer, refilled.
  const before = geometry.getAttribute('coneAt');
  cones.update(heads.slice(0, 3), new THREE.Color(), 0, 0, 0.6, 0, 0.3, 0, 0);
  assert.equal(geometry.getAttribute('coneAt'), before);
  assert.equal(geometry.instanceCount, 3);
  assert.equal(u.coneGain.value, 0);
  cones.dispose();
});

test('lamp cones: on by default, and the rain\'s wet air lights them several times the dry dusk\'s', () => {
  assert.equal(lightOptions.cones, 1);
  const night: RealLightInput = { daylight: 0, sunElevation: -.5, night: 'city', weather: 1, golden: 0, dawn: 0, lampsOn: 1 };
  const rain = realLightFrame(night), dusk = realLightFrame({ ...night, daylight: .45, weather: 0 });
  assert.ok(rain.lampHalo > 2.5 * dusk.lampHalo, `rain ${rain.lampHalo} dusk ${dusk.lampHalo}`);
});

test('the rainy night\'s sky: a blue deck lit low by a sodium city glow, bright enough to read', () => {
  const f = realLightFrame({ daylight: 0, sunElevation: -.5, night: 'city', weather: 1, golden: 0, dawn: 0, lampsOn: 1 });
  const [r, g, b] = f.overcast, [gr, gg, gb] = f.cityGlow;
  assert.ok(b > 1.7 * r && b > 1.5 * g, `deck ${f.overcast}`);
  // Round 27 pass 4: sodium orange (pass 2's orange-pink with the blue deck read as a lilac sheet).
  assert.ok(gr > 1.5 * gg && gg > 2 * gb, `glow ${f.cityGlow}`);
  // Lit: the deck's blue brighter than round 26's near-black (.046, .054, .076), the glow's red about its red.
  assert.ok(b > 0.1 && gr > 0.04, `deck ${f.overcast} glow ${f.cityGlow}`);
});

test('rain reads only the first lightCount of the reused light pool (no slice a frame)', async () => {
  const { RealRain } = await import('../src/game/three/real/rain');
  const rain = new RealRain();
  const pool = Array.from({ length: 6 }, (_, i) => ({ position: new THREE.Vector3(i, 8, 0), colour: new THREE.Color(1, .7, .4),
    intensity: 400, direction: new THREE.Vector3(0, -1, 0), cone: .5 }));
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, .1, 1000);
  rain.update(camera, 1920, 1080, 0, 1 / 60, 1, new THREE.Vector3(), pool, new THREE.Color(), 0, 1, false, true, 2);
  assert.equal(rain.uniforms.rainLightCount.value, 2);
  rain.update(camera, 1920, 1080, 0, 1 / 60, 1, new THREE.Vector3(), pool, new THREE.Color(), 0, 1, false, true);
  assert.equal(rain.uniforms.rainLightCount.value, 6);
  rain.dispose();
});
