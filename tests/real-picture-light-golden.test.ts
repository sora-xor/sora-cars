import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { GOLDEN_SUN, realLightFrame, SKY_HOLD, type RealLightInput } from '../src/game/three/real/light-moods';
import { RealLighting } from '../src/game/three/real/light';

const deg = Math.PI / 180;
// A late route's golden hour as world.ts hands it over: daylight 1, its key's stand-in sun 30 degrees up.
const golden: RealLightInput = { daylight: 1, sunElevation: 30 * deg, night: 'mountain', weather: 0, golden: 1, dawn: 0, lampsOn: 0 };

test('a golden hour lights the photograph from a low warm sun, the camera opened up for it', () => {
  const low = realLightFrame(golden), noon = realLightFrame({ ...golden, golden: 0 });
  assert.ok(Math.abs(low.skyElevation - GOLDEN_SUN) < 1e-9, 'the sky draws the golden sun, not world.ts\'s 30 degrees');
  assert.ok(GOLDEN_SUN < 6 * deg && GOLDEN_SUN >= 1 * deg);
  // Through the low sun's long air the key turns orange: red well over blue, far more than at 30 degrees.
  const warmth = (c: readonly number[]) => c[0]! / c[2]!;
  assert.ok(warmth(low.keyColour) > 3, `low key r/b ${warmth(low.keyColour)}`);
  assert.ok(warmth(low.keyColour) > 2 * warmth(noon.keyColour));
  // A little more exposure, metered for the sky and the sunlit faces (a stop washed the sky white: pass 2), its air
  // clearer and its shade lit blue by more of the sky's fill; dawn keeps its own exposure (round 27 pass 5: but for the
  // little its grad's hold opens the camera, a twentieth of a stop).
  assert.ok(low.exposure / noon.exposure > 1.2 && low.exposure / noon.exposure < 1.5);
  assert.ok(low.fogDensity < 0.7 * noon.fogDensity && low.fillIntensity > 2 * noon.fillIntensity);
  const dawn = realLightFrame({ ...golden, golden: 0, dawn: 1 });
  assert.ok(dawn.exposure >= noon.exposure && dawn.exposure < 1.1 * noon.exposure, `dawn ${dawn.exposure} noon ${noon.exposure}`);
});

test('a golden hour\'s lamps glow at the lens and throw no light; its shade takes the sky\'s blue and the ground\'s warm bounce', () => {
  const low = realLightFrame(golden), noon = realLightFrame({ ...golden, golden: 0 });
  // Pass 2 threw a fifth of the night's light: the head lamps' pool lay milky round the car on a sunlit road.
  assert.equal(low.lampIntensity, 0, 'no pools, spill or crowns lit by the lamps in the sun');
  assert.equal(low.headLamps, 0, 'no head-lamp pool');
  assert.ok(low.lampLens > 50 && low.lampHalo > 0, 'the lamps still glow at the lens');
  assert.equal(low.skyHold, 0, 'the sky keeps its exposure (no grad)');
  // The shade: a sunset's sky light against a normalised key (pass 2's crushed 9-14% of Irohazaka under 2%).
  assert.ok(low.fillIntensity > 0.4 * low.keyIntensity, `fill ${low.fillIntensity} against key ${low.keyIntensity}`);
  assert.ok(low.fillIntensity > 10 * noon.fillIntensity);
  assert.ok(low.fillSky[2] > 1.4 * low.fillSky[0], 'a blue sky above the shade');
  assert.ok(low.fillGround[0] > 3 * low.fillGround[2], `the sunlit ground's amber below: ${low.fillGround}`);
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

test('the blue hour opens the camera as the set sun sinks; rain by day darkens it and switches the lamps on', () => {
  const city: RealLightInput = { daylight: 1, sunElevation: 30 * deg, night: 'city', weather: 0, golden: 0, dawn: 0, lampsOn: 1 };
  // Just after sunset the dusk key's own camera (round 27 pass 5: pass 2-4 opened it a stop and a half there, the street
  // lit like late afternoon); four and a half degrees down twice that and more, its lamps' pools held (below).
  const sunset = realLightFrame({ ...city, daylight: 0.6 }), deep = realLightFrame({ ...city, daylight: 0.32 });
  assert.ok(deep.skyElevation < -4.5 * deg && sunset.skyElevation < -1 * deg && sunset.skyElevation > -2.5 * deg);
  assert.ok(deep.exposure > 1.8 * sunset.exposure, `deep blue hour ${deep.exposure}`);
  assert.ok(sunset.exposure > 1 && sunset.exposure < 1.4, `just after sunset ${sunset.exposure}`);
  assert.ok(deep.lampIntensity * deep.exposure <= 1.6 * realLightFrame({ ...city, daylight: 0 }).lampIntensity + 1e-6);
  const day = realLightFrame(city), wet = realLightFrame({ ...city, weather: 1 });
  assert.ok(wet.exposure < 0.7 * day.exposure);
  assert.equal(day.lampIntensity, 0);
  assert.ok(wet.lampIntensity > 100 && wet.lampLevel > 0.3 && wet.lampHalo > 0);
  // The head lamps on, their beam lost in the daylight (pass 2's third of the night beam left a pool round the car).
  assert.ok(wet.headLamps > 0 && wet.headLamps < 0.05, `wet day head lamps ${wet.headLamps}`);
});

test('dusk and twilight hold the sky back under a grad and thin its altocumulus over the horizon; never by day or night', () => {
  const city: RealLightInput = { daylight: 1, sunElevation: 30 * deg, night: 'city', weather: 0, golden: 0, dawn: 0, lampsOn: 1 };
  const dusk = realLightFrame({ ...city, daylight: 0.45 }), sunset = realLightFrame({ ...city, daylight: 0.6 });
  const deep = realLightFrame({ ...city, daylight: 0.32 });
  // Round 27 pass 5: half of SKY_HOLD just after sunset, all of it from 4.5 degrees down (as night falls, less).
  assert.ok(deep.skyHold > 0.75 * SKY_HOLD && SKY_HOLD >= 1 && SKY_HOLD <= 1.5, `deep hold ${deep.skyHold}`);
  assert.ok(Math.abs(sunset.skyHold - SKY_HOLD / 2) < 1e-6, `sunset hold ${sunset.skyHold}`);
  assert.ok(dusk.skyHold > sunset.skyHold && dusk.skyHold < deep.skyHold, `dusk hold ${dusk.skyHold}`);
  assert.ok(dusk.altoHorizon < 0.5 && sunset.altoHorizon < 0.5, 'the horizon band shows under the altocumulus');
  for (const frame of [realLightFrame(city), realLightFrame(golden), realLightFrame({ ...city, daylight: 0, sunElevation: -0.5 })]) {
    assert.equal(frame.skyHold, 0); assert.equal(frame.altoHorizon, 1);
  }
});
