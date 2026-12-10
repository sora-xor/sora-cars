import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { RealLighting, realSunAzimuth, REAL_DAWN_AZIMUTH } from '../src/game/three/real/light';
import { DAWN_SUN, realLightFrame, type RealLightInput } from '../src/game/three/real/light-moods';
import { RealSky } from '../src/game/three/real/light-sky';
import { RealRain } from '../src/game/three/real/rain';

const deg = Math.PI / 180;
// Tokyo's last chapter as world.ts hands it over: daylight 1, its key's stand-in sun 11 degrees up, the dawn full.
const sunrise: RealLightInput = { daylight: 1, sunElevation: .19, night: 'city', weather: 0, golden: 0, dawn: 1, lampsOn: 0 };
const morning: RealLightInput = { ...sunrise, dawn: 0 };

test('round 27 light pass 5: a sunrise draws a low sun under a graded mackerel sky, its key warm, its shade violet', () => {
  const rise = realLightFrame(sunrise), day = realLightFrame(morning);
  // Pass 4 drew world.ts's 11-degree sun: a mid-morning blue sky with white cumulus over Tokyo's sunrise chapter.
  assert.ok(Math.abs(rise.skyElevation - DAWN_SUN) < 1e-12, `sky sun ${rise.skyElevation / deg} degrees`);
  assert.ok(DAWN_SUN > 0 && DAWN_SUN < 4 * deg);
  assert.equal(rise.cloud, 0, 'no cumulus');
  assert.equal(rise.alto, 1, 'a full field of altocumulus');
  assert.equal(rise.skyGrade, 1, 'the sky graded rose and violet');
  assert.ok(rise.skyHold > 0 && rise.skyHold < .5, `a light hold, not the twilight's navy: ${rise.skyHold}`);
  assert.equal(day.skyGrade, 0); assert.equal(day.skyHold, 0);
  // The key amber through the long air; the shade a cool violet sky (blue over red over green).
  assert.ok(rise.keyColour[0]! > 3 * rise.keyColour[2]!, `key ${rise.keyColour}`);
  assert.ok(rise.fillSky[2]! > rise.fillSky[0]! && rise.fillSky[0]! > rise.fillSky[1]!, `fill ${rise.fillSky}`);
  assert.ok(rise.fillIntensity > 5 * day.fillIntensity);
  // The lamps going off: their glow at the lens only; most rooms and shop fronts still lit.
  assert.equal(rise.lampIntensity, 0);
  assert.ok(rise.lampLens > 0);
  assert.ok(rise.windowsUpper > day.windowsUpper && rise.shopIntensity > day.shopIntensity);
  // Under rain the deck hides the sun: no grade, the overcast's cloud.
  const wet = realLightFrame({ ...sunrise, weather: 1 });
  assert.equal(wet.skyGrade, 0);
  assert.ok(wet.cloud > .5);
});

test('round 27 light pass 5: Tokyo\'s sunrise stands at the end of its 0.6 road, eased in with world.ts\'s dawn', () => {
  const world = 3.107, own = REAL_DAWN_AZIMUTH['tokyo-1986']!;
  const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  // The lap-0.6 camera looks along -2.72 rad; world.ts's sun stands 26 degrees left of it, Tokyo's own 10.
  assert.ok(angle(own, -2.72) < 12 * deg && angle(world, -2.72) > 20 * deg);
  assert.ok(angle(realSunAzimuth('tokyo-1986', world, DAWN_SUN, 1), own) < 1e-9);
  assert.ok(angle(realSunAzimuth('tokyo-1986', world, DAWN_SUN, .5), own) - angle(world, own) / 2 < 1e-9);
  assert.equal(realSunAzimuth('tokyo-1986', world, .3, 0), world, 'the day keeps world.ts\'s bearing');
  assert.equal(realSunAzimuth('kyoto-1986', world, DAWN_SUN, 1), world, 'routes without a sunrise bearing keep world.ts\'s');
});

test('round 27 light pass 5: the key aimed at a sunrise turns to the sky\'s bearing as well as down to its elevation', () => {
  const keyLight = new THREE.DirectionalLight();
  keyLight.shadow.camera.left = -40; keyLight.shadow.camera.right = 40; keyLight.shadow.camera.top = 40; keyLight.shadow.camera.bottom = -40;
  keyLight.shadow.mapSize.set(1536, 1536);
  const world = new THREE.Vector3(Math.cos(25 * deg) * Math.cos(3.107), Math.sin(25 * deg), Math.cos(25 * deg) * Math.sin(3.107));
  keyLight.position.copy(world).multiplyScalar(68);
  const aim = (RealLighting.prototype as unknown as { aimKey: (...a: unknown[]) => void }).aimKey;
  aim.call({ keyAim: new THREE.Vector3() }, keyLight, world, DAWN_SUN, 1, -2.9);
  const to = keyLight.position.clone().sub(keyLight.target.position).normalize();
  assert.ok(Math.abs(Math.asin(to.y) - 10 * deg) < 1e-6, `elevation ${Math.asin(to.y) / deg}`);
  assert.ok(Math.abs(Math.atan2(to.z, to.x) - -2.9) < 1e-6, `azimuth ${Math.atan2(to.z, to.x)}`);
});

test('round 27 light pass 5: the sunrise\'s grade is drawn into the visible sky only, and a new grade redraws it alone', () => {
  const sky = new RealSky({ domElement: {} } as unknown as THREE.WebGLRenderer);
  const s = sky as unknown as Record<string, unknown>;
  const seen: string[] = [];
  const grade = () => sky.uniforms.skyGrade.value;
  s.drawing = (draw: (renderer: unknown) => void) => draw({ setRenderTarget() {}, render() { seen.push(`face ${grade()}`); } });
  (s.cubeCamera as { update: () => void }).update = () => { seen.push(`cube ${grade()}`); };
  (s.environmentCamera as { update: () => void }).update = () => { seen.push(`env ${grade()}`); };
  s.filterEnvironment = () => { s.environmentTarget ??= { texture: new THREE.Texture(), dispose() {} }; };
  const light = new THREE.Vector3(-.98, .03, -.2).normalize();
  try {
    const rise = realLightFrame(sunrise);
    sky.update(rise, light, 0, true, 0); sky.render();
    assert.deepEqual(seen, ['cube 1', 'env 0'], 'the environment\'s light is the sky\'s own');
    // The grade alone changed: only the background's faces are redrawn (spread over frames).
    seen.length = 0;
    assert.equal(sky.update({ ...rise, skyGrade: .5 }, light, 0, false, 10), true);
    for (let i = 0; i < 20; i++) sky.render();
    assert.deepEqual(seen, new Array(6).fill('face 0.5'));
  } finally { sky.dispose(); }
});

test('round 27 light pass 5: a rebuilt world\'s rain starts over as a fresh load\'s, its wind drift forgotten', () => {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, .1, 2000);
  const wind = new THREE.Vector3(3, 0, -1.5), ambient = new THREE.Color(.2, .2, .25);
  // world.ts's frames: the first of a world is a reset (its dt 1), then sixtieths of a second.
  const run = (rain: RealRain, frames: number, from: number) => {
    for (let i = 0; i < frames; i++) {
      camera.position.set(0, 2.5, -(from + i) * .5); camera.updateMatrixWorld();
      rain.update(camera, 1920, 1080, (from + i) / 60, i === 0 ? 1 : 1 / 60, 1, wind, [], ambient, .002, 1, false, i === 0);
    }
  };
  const fresh = new RealRain(), rebuilt = new RealRain();
  try {
    run(rebuilt, 240, 0);
    assert.ok(rebuilt.uniforms.rainWind.value.length() > 5, 'four seconds of drift');
    // The world rebuilt (world.ts's progress forgotten: its next frame a reset), against a fresh load of the same.
    run(rebuilt, 30, 500); run(fresh, 30, 500);
    assert.ok(rebuilt.uniforms.rainWind.value.distanceTo(fresh.uniforms.rainWind.value) < 1e-9,
      `drift ${rebuilt.uniforms.rainWind.value.toArray()} against ${fresh.uniforms.rainWind.value.toArray()}`);
    assert.ok(rebuilt.uniforms.rainCameraVelocity.value.distanceTo(fresh.uniforms.rainCameraVelocity.value) < 1e-9);
    // Switched away and back (the rig's release resets it): the drift gone.
    run(rebuilt, 60, 600); rebuilt.reset();
    assert.equal(rebuilt.uniforms.rainWind.value.length(), 0);
  } finally { fresh.dispose(); rebuilt.dispose(); }
});
