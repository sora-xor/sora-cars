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

test('round 27 light pass 5: Kyoto\'s and Aizu\'s dusks are a deep blue hour, the street carried by its lamps and rooms', () => {
  // Kyoto's start (daylight .55), its line-up deeper on (.425); Aizu's start (.6).
  const kyoto: RealLightInput = { daylight: .55, sunElevation: .5, night: 'city', weather: 0, golden: 0, dawn: 0, lampsOn: 1 };
  const start = realLightFrame(kyoto), deeper = realLightFrame({ ...kyoto, daylight: .425 });
  const aizu = realLightFrame({ ...kyoto, daylight: .6, night: 'mountain' });
  // A later sun: pass 4 drew Kyoto's start 1.2 degrees down and Aizu's .4, the sky cream toward it.
  assert.ok(start.skyElevation < -2 * deg && aizu.skyElevation < -1.5 * deg, `${start.skyElevation / deg} ${aizu.skyElevation / deg}`);
  // The camera at the dusk key's just after sunset (pass 4: 2.1 and 1.85), opening as the sun sinks.
  assert.ok(start.exposure < 1.35 && aizu.exposure < 1.35, `${start.exposure} ${aizu.exposure}`);
  assert.ok(deeper.exposure > 1.8 * start.exposure);
  // The lamps' pools under the clip: never brighter in the picture than at 1.6 (pass 4: 1200 cd-exposure at Kyoto's
  // line-up, the road under each lamp blown cream-white).
  for (const frame of [start, deeper, aizu]) assert.ok(frame.lampIntensity * frame.exposure <= 1.6 * 420 + 1e-6, `${frame.lampIntensity * frame.exposure}`);
  assert.ok(deeper.lampLens >= 380, 'the lamps themselves still glow whole at the lens');
  // The rooms and fronts brighter, the fill a warm mauve, the sky cleared under a graded field of altocumulus.
  const day = realLightFrame({ ...kyoto, daylight: 1 });
  assert.ok(deeper.windowGain > 4 && deeper.diffuser > 4, `rooms ${deeper.windowGain} fronts ${deeper.diffuser}`);
  // (Pass 4's dusk fill was a blue sky's, red .58 of blue: with the graded sky in the cars' reflections the white car
  // read lavender.)
  assert.ok(deeper.fillSky[0] > deeper.fillSky[2] && start.fillSky[0] > .75 * start.fillSky[2], `fill ${start.fillSky} ${deeper.fillSky}`);
  assert.equal(start.cloud, 0); assert.equal(start.alto, 1);
  assert.ok(start.skyGrade > .4 && start.skyGrade <= .5);
  assert.equal(day.skyGrade, 0);
  assert.equal(realLightFrame({ ...kyoto, weather: 1 }).skyGrade, 0, 'no grade under the rain\'s deck');
});

test('round 27 light pass 5: a golden hour\'s shade is lit by the low sun\'s whole sky and the warm ground\'s bounce', () => {
  const golden: RealLightInput = { daylight: 1, sunElevation: .5, night: 'mountain', weather: 0, golden: 1, dawn: 0, lampsOn: 0 };
  const low = realLightFrame(golden), dawn = realLightFrame({ ...golden, golden: 0, dawn: 1, night: 'city' });
  const lum = (c: readonly number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  // The sky's term (all an up-facing road gets from the fill): still cool, no longer the zenith's blue (pass 3: blue
  // twice the red, the road in shade blue-grey without ROAD's bounce).
  assert.ok(low.fillSky[2] > low.fillSky[0] && low.fillSky[2] / low.fillSky[0] < 1.6, `sky ${low.fillSky}`);
  // The ground bounce keeps wall detail, with enough shade for the first lit rooms to stand out.
  const bounce = lum(low.fillGround) / lum(low.keyColour);
  assert.ok(bounce > .35 && bounce < .55 && low.fillGround[0] > low.fillGround[2], `ground ${low.fillGround}`);
  const day = realLightFrame({ ...golden, golden: 0 });
  assert.ok(low.windowsGround > day.windowsGround && low.windowGain > day.windowGain);
  assert.ok(low.shopIntensity > day.shopIntensity && low.keyIntensity < day.keyIntensity);
  // The sunrise's own bounce unchanged.
  assert.ok(Math.abs(lum(dawn.fillGround) - 0.55 * lum(dawn.keyColour)) < 1e-9, `dawn ground ${dawn.fillGround}`);
});

test('round 27 light pass 5: a raining deck by day is held as a grey grad over its bright band, in the visible sky only', () => {
  const wet: RealLightInput = { daylight: 1, sunElevation: .5, night: 'city', weather: 1, golden: 0, dawn: 1, lampsOn: 1 };
  const day = realLightFrame(wet);
  assert.equal(day.deckHold, 1);
  assert.equal(day.skyGrade, 0, 'no colour: a grey grad');
  for (const frame of [realLightFrame({ ...wet, weather: 0 }), realLightFrame({ ...wet, daylight: 0, dawn: 0 })]) assert.equal(frame.deckHold, 0);
  // At dusk in rain the twilight's hold and the deck's together come to the greater of the two.
  const dusk = realLightFrame({ ...wet, daylight: .45, dawn: 0 });
  assert.ok(Math.abs(dusk.skyHold + dusk.deckHold - Math.max(dusk.skyHold, 1 - dusk.night)) < 1e-9, `${dusk.skyHold} ${dusk.deckHold}`);
  const sky = new RealSky({ domElement: {} } as unknown as THREE.WebGLRenderer);
  const s = sky as unknown as Record<string, unknown>;
  const seen: string[] = [];
  const deck = () => sky.uniforms.skyDeck.value;
  s.drawing = (draw: (renderer: unknown) => void) => draw({ setRenderTarget() {}, render() { seen.push(`face ${deck()}`); } });
  (s.cubeCamera as { update: () => void }).update = () => { seen.push(`cube ${deck()}`); };
  (s.environmentCamera as { update: () => void }).update = () => { seen.push(`env ${deck()}`); };
  s.filterEnvironment = () => { s.environmentTarget ??= { texture: new THREE.Texture(), dispose() {} }; };
  const light = new THREE.Vector3(-.98, .03, -.2).normalize();
  try {
    sky.deck = day.deckHold; sky.update(day, light, 0, true, 0); sky.render();
    assert.deepEqual(seen, ['cube 1', 'env 0'], 'the environment\'s light is the deck\'s own');
    // The deck alone changed: only the background's faces are redrawn (spread over frames).
    seen.length = 0; sky.deck = .5;
    assert.equal(sky.update(day, light, 0, false, 10), true);
    for (let i = 0; i < 20; i++) sky.render();
    assert.deepEqual(seen, new Array(6).fill('face 0.5'));
  } finally { sky.dispose(); }
});
