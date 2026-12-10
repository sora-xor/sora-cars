import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { CONE_SIGMA, CONE_SKIRT_AIR, RealLampCones } from '../src/game/three/real/light-cones';
import { MAX_HALOS } from '../src/game/three/real/light-halos';
import { lightOptions } from '../src/game/three/real/light';
import { realLightFrame, type RealLightInput } from '../src/game/three/real/light-moods';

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

test('the rainy night\'s sky: a violet-blue deck lit from below in a warmer, pinker city glow', () => {
  const f = realLightFrame({ daylight: 0, sunElevation: -.5, night: 'city', weather: 1, golden: 0, dawn: 0, lampsOn: 1 });
  const [r, g, b] = f.overcast, [gr, gg, gb] = f.cityGlow;
  assert.ok(b > 1.7 * r && b > 1.5 * g, `deck ${f.overcast}`);
  assert.ok(gr > gg && gb > gg, `glow ${f.cityGlow}`);
});
