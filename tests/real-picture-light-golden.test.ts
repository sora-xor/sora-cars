import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { GOLDEN_SUN, realLightFrame, type RealLightInput } from '../src/game/three/real/light-moods';
import { RealLighting } from '../src/game/three/real/light';

const deg = Math.PI / 180;
// A late route's golden hour as world.ts hands it over: daylight 1, its key's stand-in sun 30 degrees up.
const golden: RealLightInput = { daylight: 1, sunElevation: 30 * deg, night: 'mountain', weather: 0, golden: 1, dawn: 0, lampsOn: 0 };

test('a golden hour lights the photograph from a low warm sun, the camera opened up for it', () => {
  const low = realLightFrame(golden), noon = realLightFrame({ ...golden, golden: 0 });
  assert.ok(Math.abs(low.skyElevation - GOLDEN_SUN) < 1e-9, 'the sky draws the golden sun, not world.ts\'s 30 degrees');
  assert.ok(GOLDEN_SUN < 10 * deg && GOLDEN_SUN > 2 * deg);
  // Through the low sun's long air the key turns orange: red well over blue, far more than at 30 degrees.
  const warmth = (c: readonly number[]) => c[0]! / c[2]!;
  assert.ok(warmth(low.keyColour) > 3, `low key r/b ${warmth(low.keyColour)}`);
  assert.ok(warmth(low.keyColour) > 2 * warmth(noon.keyColour));
  // A stop more exposure (the sun on level ground gives a third of its 30-degree light); dawn keeps its own.
  assert.ok(Math.abs(low.exposure / noon.exposure - 2) < 1e-9);
  assert.equal(realLightFrame({ ...golden, golden: 0, dawn: 1 }).exposure, noon.exposure);
});

test('the real key is aimed at the golden sun (no lower than 10 degrees) on world.ts\'s azimuth, snapped to its shadow texels', () => {
  const keyLight = new THREE.DirectionalLight();
  keyLight.shadow.camera.left = -40; keyLight.shadow.camera.right = 40; keyLight.shadow.camera.top = 40; keyLight.shadow.camera.bottom = -40;
  keyLight.shadow.mapSize.set(1536, 1536);
  const worldDirection = new THREE.Vector3(Math.cos(30 * deg) * Math.cos(1), Math.sin(30 * deg), Math.cos(30 * deg) * Math.sin(1));
  keyLight.target.position.set(12.3, 0, -45.6);
  keyLight.position.copy(keyLight.target.position).addScaledVector(worldDirection, 68);
  const aim = (RealLighting.prototype as unknown as { aimKey: (...a: unknown[]) => void }).aimKey;
  const self = { keyAim: new THREE.Vector3() };
  aim.call(self, keyLight, worldDirection, GOLDEN_SUN, 1);
  const to = keyLight.position.clone().sub(keyLight.target.position);
  assert.ok(Math.abs(to.length() - 68) < 1e-6, 'the key keeps its distance');
  to.normalize();
  assert.ok(Math.abs(Math.asin(to.y) - 10 * deg) < 1e-6, `elevation ${Math.asin(to.y) / deg}`);
  assert.ok(Math.abs(Math.atan2(to.z, to.x) - 1) < 1e-6, 'azimuth is world.ts\'s');
  assert.ok(keyLight.target.position.distanceTo(new THREE.Vector3(12.3, 0, -45.6)) < 80 / 1536, 'the target moves under a texel');
  // Half the golden share goes half way from world.ts's elevation; a key already there is left alone.
  keyLight.target.position.set(0, 0, 0);
  keyLight.position.copy(worldDirection).multiplyScalar(68);
  aim.call(self, keyLight, worldDirection, GOLDEN_SUN, 0.5);
  assert.ok(Math.abs(Math.asin(keyLight.position.clone().normalize().y) - 20 * deg) < 1e-3);
  const before = keyLight.position.clone();
  aim.call(self, keyLight, worldDirection, 30 * deg, 1);
  assert.ok(keyLight.position.equals(before));
});
