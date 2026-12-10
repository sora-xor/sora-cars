import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { realSunAzimuth, REAL_SUN_AZIMUTH } from '../src/game/three/real/light';
import { realLightFrame, type RealLightInput } from '../src/game/three/real/light-moods';
import { RealSky, SKY_FADE_FRAMES } from '../src/game/three/real/light-sky';

/** A sky whose GPU steps are recorded instead of drawn (nothing here has a WebGL context). */
function recordingSky(sky: RealSky, calls: string[]): void {
  const s = sky as unknown as Record<string, unknown>;
  s.drawCube = (index: number, sun: number) => { (s.beginCube as (sun: number) => void).call(sky, sun); calls.push(`cube ${index}`); };
  s.drawEnvironmentSource = () => { calls.push('source'); };
  s.drawFace = (index: number) => { calls.push(`face ${index}`); };
  s.drawEnvironmentFace = () => { calls.push('envface'); };
  s.filterEnvironment = () => { calls.push('filter'); s.environmentTarget ??= { texture: new THREE.Texture(), dispose() {} }; };
  s.blendEnvironment = (share: number) => { calls.push(`blend ${share.toFixed(3)}`); };
}
const day: RealLightInput = { daylight: 1, sunElevation: .5, night: 'city', weather: 0, golden: 0, dawn: 0, lampsOn: 0 };
const light = new THREE.Vector3(.4, .8, .2).normalize();
const uniforms = (sky: RealSky) => (sky as unknown as { fadeUniforms: { fadeFrom: { value: THREE.Texture | null }; fadeShare: { value: number } } }).fadeUniforms;

/** Runs the sky until a rebuild swaps in (at most 60 frames); returns the frames it took. */
function rebuild(sky: RealSky, weather: number, time: number): number {
  const frame = realLightFrame({ ...day, weather });
  for (let i = 0; i < 60; i++) { sky.update(frame, light, 1, false, time + i / 60); if (sky.render()) return i + 1; }
  throw new Error('no swap');
}

test('round 27 light pass 4: a finished rebuild fades in over SKY_FADE_FRAMES frames, the old sky drawn over it fading out', () => {
  const calls: string[] = [];
  const sky = new RealSky({ domElement: {} } as unknown as THREE.WebGLRenderer);
  recordingSky(sky, calls);
  try {
    sky.update(realLightFrame(day), light, 1, false, 0);
    sky.render();
    assert.equal(sky.fadeMesh.visible, false, 'the first sky is drawn at once, nothing fading');
    const before = sky.background.texture;
    rebuild(sky, 1, 10);
    assert.notEqual(sky.background.texture, before, 'the rebuild is the background');
    assert.equal(sky.fading, true);
    assert.equal(sky.fadeMesh.visible, true, 'the old sky drawn over it');
    assert.equal(uniforms(sky).fadeFrom.value, before, 'the overlay shows the old cube');
    assert.ok(Math.abs(uniforms(sky).fadeShare.value - 1 / SKY_FADE_FRAMES) < 1e-9, 'one frame\'s worth in');
    assert.equal(calls.at(-1), `blend ${(1 / SKY_FADE_FRAMES).toFixed(3)}`, 'the environment blended to the same share');
    // Each frame a twelfth more, the environment with it; the overlay gone at the end.
    const shares: number[] = [];
    for (let i = 0; i < SKY_FADE_FRAMES + 2 && sky.fading; i++) { calls.length = 0; sky.render(); shares.push(Number(calls[0]!.slice(6))); }
    assert.equal(shares.length, SKY_FADE_FRAMES - 1, 'over SKY_FADE_FRAMES frames in all');
    shares.forEach((share, i) => assert.ok(Math.abs(share - (i + 2) / SKY_FADE_FRAMES) < 1e-3, `frame ${i + 2}: ${share}`));
    assert.equal(sky.fadeMesh.visible, false);
    assert.equal(uniforms(sky).fadeFrom.value, null);
  } finally { sky.dispose(); }
});

test('round 27 light pass 4: a rebuild finished during a fade waits for it, drawing into neither the seen nor the fading cube', () => {
  const calls: string[] = [];
  const sky = new RealSky({ domElement: {} } as unknown as THREE.WebGLRenderer);
  recordingSky(sky, calls);
  try {
    sky.update(realLightFrame(day), light, 1, false, 0);
    sky.render();
    rebuild(sky, 1, 10);
    const cubes = (sky as unknown as { cubes: THREE.WebGLCubeRenderTarget[] }).cubes;
    const seen = cubes.indexOf(sky.background), fading = cubes.findIndex(cube => cube.texture === uniforms(sky).fadeFrom.value);
    assert.ok(seen >= 0 && fading >= 0 && seen !== fading);
    calls.length = 0;
    // The weather turns back at once: its faces go to the third cube, and it swaps only once the fade has ended.
    const frame = realLightFrame(day);
    let swapped = -1;
    for (let i = 0; i < 60 && swapped < 0; i++) {
      sky.update(frame, light, 1, false, 20 + i / 60);
      const fadingNow = sky.fading;
      if (sky.render()) { swapped = i; assert.equal(fadingNow, false, 'no swap while the last one fades'); }
    }
    assert.ok(swapped >= SKY_FADE_FRAMES - 1, `the swap waited (${swapped})`);
    const faces = calls.filter(call => call.startsWith('face ')).map(call => Number(call.slice(5)));
    assert.ok(faces.length > 0 && faces.every(index => index !== seen && index !== fading), `faces drawn into ${faces}`);
  } finally { sky.dispose(); }
});

test('round 27 light pass 4: skyFade 0 swaps at once; stopFade ends a fade with the new sky seen', () => {
  const calls: string[] = [];
  const sky = new RealSky({ domElement: {} } as unknown as THREE.WebGLRenderer);
  recordingSky(sky, calls);
  try {
    sky.update(realLightFrame(day), light, 1, false, 0);
    sky.render();
    sky.fade = false;
    rebuild(sky, 1, 10);
    assert.equal(sky.fading, false);
    assert.equal(sky.fadeMesh.visible, false);
    assert.equal(calls.at(-1), 'blend 1.000', 'the environment is the new one at once');
    sky.fade = true;
    rebuild(sky, 0, 20);
    assert.equal(sky.fading, true);
    calls.length = 0;
    sky.stopFade();
    assert.equal(sky.fading, false);
    assert.equal(sky.fadeMesh.visible, false);
    assert.deepEqual(calls, ['blend 1.000']);
  } finally { sky.dispose(); }
});

test('round 27 light pass 4: golden hour weights the pipeline\'s ambient occlusion down; other moods keep it', () => {
  const golden = realLightFrame({ ...day, daylight: .9, sunElevation: .06, golden: 1, night: 'mountain' });
  const noon = realLightFrame(day), night = realLightFrame({ ...day, daylight: 0, sunElevation: -.3, lampsOn: 1 });
  assert.ok(golden.ao < .5 && golden.ao > 0, `golden ${golden.ao}`);
  assert.equal(noon.ao, 1);
  assert.equal(night.ao, 1);
  // The pipeline reads it: its AO intensity is the option's times the light's weight.
  const pass = readFileSync(new URL('../src/game/three/real/pass.ts', import.meta.url), 'utf8');
  assert.match(pass, /pipelineOptions\.aoIntensity \* \(realLight\(\)\.ao \?\? 1\)/);
});

test('round 27 light pass 4: blue hour raises the sky\'s fill and cuts the landmarks\' floodlights; night keeps both', () => {
  const dusk: RealLightInput = { daylight: .25, sunElevation: -.06, night: 'mountain', weather: 0, golden: 0, dawn: 0, lampsOn: 1 };
  // The photograph's sun follows the daylight: blue hour with it 2 degrees under or more.
  const at = (daylight: number) => realLightFrame({ ...dusk, daylight });
  const daylights = Array.from({ length: 80 }, (_, i) => .6 - i * .0075);
  const blue = at(daylights.find(d => at(d).skyElevation < -.035)!);
  const night = realLightFrame({ ...dusk, daylight: 0, sunElevation: -.3 });
  // The fill: through blue hour the world's fill stays near the night's (the keys alone set it to a fifth to a third of
  // it, while the sky is still lit).
  assert.ok(blue.giFillShare > .4 * night.giFillShare, `fill share ${blue.giFillShare} vs the night's ${night.giFillShare}`);
  // The floodlights: cut at blue hour (to a quarter at its full), the whole of the signs' level at night.
  assert.ok(blue.flood < blue.signs * 1.1 * .7, `blue hour flood ${blue.flood} (signs ${blue.signs})`);
  assert.ok(Math.abs(night.flood - night.signs * 1.1) < 1e-9, `night flood ${night.flood}`);
});

test('round 27 light pass 4: Aizu\'s real sky sets its sun ahead of the dusk straight, then eases back to world.ts\'s bearing', () => {
  const world = Math.atan2(-38, -52) + .4, aizu = REAL_SUN_AZIMUTH['aizu-wakamatsu-1986']!;
  const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  // Just set (chapter 0): the route's own bearing; 2.5 degrees under (chapter 0.5): world.ts's; between, a smooth turn.
  assert.ok(angle(realSunAzimuth('aizu-wakamatsu-1986', world, -.006), aizu) < 1e-6);
  assert.ok(angle(realSunAzimuth('aizu-wakamatsu-1986', world, -.043), world) < 1e-6);
  const mid = realSunAzimuth('aizu-wakamatsu-1986', world, -.0275);
  assert.ok(angle(mid, world) > .1 && angle(mid, aizu) > .1);
  // Other routes, and the arcade (no route), keep world.ts's.
  assert.equal(realSunAzimuth('kyoto-1986', world, -.006), world);
  assert.equal(realSunAzimuth(undefined, world, -.006), world);
});

test('round 27 light pass 4: the rainy city night\'s sky is a blue deck, its sodium glow kept low and out of the haze', () => {
  const calls: string[] = [];
  const sky = new RealSky({ domElement: {} } as unknown as THREE.WebGLRenderer);
  recordingSky(sky, calls);
  try {
    const night = realLightFrame({ daylight: 0, sunElevation: -.3, night: 'city', weather: 1, golden: 0, dawn: 0, lampsOn: 1 });
    sky.update(night, light, 1, false, 0);
    // The deck blue (the owner's photograph: (28, 36, 45) at the zenith), the glow sodium.
    assert.ok(night.overcast[2] > 3 * night.overcast[0], `deck ${night.overcast}`);
    assert.ok(night.cityGlow[0] > 3 * night.cityGlow[2], `glow ${night.cityGlow}`);
    // The haze the far street dissolves into: no redder than it is blue (pass 3's carried a lilac, R 1.4 times B).
    const haze = sky.horizon(night);
    assert.ok(haze[0] <= 1.1 * haze[2], `haze ${haze}`);
  } finally { sky.dispose(); }
});
