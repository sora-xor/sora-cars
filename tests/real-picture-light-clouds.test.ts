import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { cloudSunlight, realLightFrame, type RealLightInput } from '../src/game/three/real/light-moods';
import { gaussianPrefilter, RealSky } from '../src/game/three/real/light-sky';
import { CLOUD_LUT, SKY_GLSL } from '../src/game/three/real/light-sky-glsl';

const deg = Math.PI / 180;
const day: RealLightInput = { daylight: 1, sunElevation: .5, night: 'city', weather: 0, golden: 0, dawn: 0, lampsOn: 0 };
const dusk: RealLightInput = { ...day, daylight: .45, sunElevation: -3 * deg, lampsOn: 1 };
const light = new THREE.Vector3(.4, .8, .2).normalize();

test('round 27 light: a cloud layer takes the sun after the air\'s slant to its height, then the Earth\'s shadow', () => {
  const noon = cloudSunlight(50 * deg, 1500);
  assert.ok(noon.every(c => c > .7 && c <= 1), `white by day: ${noon}`);
  assert.ok(Math.max(...noon) / Math.min(...noon) < 1.35, 'about neutral by day');
  const low = cloudSunlight(2 * deg, 4500);
  assert.ok(low[0] > low[1] && low[1] > low[2], `reddened under a low sun: ${low}`);
  // Kyoto's start (1.24 degrees under the horizon): the altocumulus still lit (orange), the cumulus already in shadow.
  const alto = cloudSunlight(-1.24 * deg, 4500), cumulus = cloudSunlight(-1.24 * deg, 1500);
  assert.ok(alto[0] > .05, `4.5 km still sunlit: ${alto}`);
  assert.ok(alto[0] > 4 * alto[2], 'and red');
  assert.ok(cumulus[0] < alto[0] * .1, `1.5 km in the Earth's shadow: ${cumulus}`);
  // Four degrees under: every layer up to 10 km in shadow.
  assert.deepEqual(cloudSunlight(-4.5 * deg, 10000).map(c => c < 1e-3), [true, true, true]);
});

test('round 27 light: the low sun\'s mackerel sky and cirrus; none under the rain\'s deck', () => {
  const noon = realLightFrame(day), evening = realLightFrame(dusk);
  assert.ok(evening.alto > noon.alto + .3, `dusk altocumulus ${evening.alto} over noon's ${noon.alto}`);
  assert.ok(evening.cirrus > noon.cirrus, 'and more cirrus');
  const golden = realLightFrame({ ...day, golden: 1, sunElevation: .3 });
  assert.ok(golden.alto > noon.alto + .3, 'a golden hour has the mackerel sky too');
  const rain = realLightFrame({ ...day, daylight: 0, sunElevation: -.5, weather: 1, lampsOn: 1 });
  assert.equal(rain.alto, 0); assert.equal(rain.cirrus, 0);
});

test('round 27 light: the sky shader keeps every octave under the cube\'s texel and no reserved words', () => {
  assert.match(SKY_GLSL, /float skyFbm\(vec2 p, float lod, float seed\)/);
  assert.match(SKY_GLSL, /smoothstep\(\.25, \.6, lod\)/, 'octaves fade by the texel footprint');
  // GLSL ES 3 reserves `patch`, `sample`, `filter` ... (a compile failure here showed as a black sky).
  for (const word of ['patch', 'sample', 'filter', 'input', 'output', 'common', 'partition', 'active'])
    assert.doesNotMatch(SKY_GLSL, new RegExp(`\\b(float|vec[234]|int)\\s+${word}\\b`), word);
  assert.doesNotMatch(SKY_GLSL, /`/, 'no backtick inside the template');
});

/** A sky whose GPU steps are recorded (no WebGL here). */
function recordingSky(calls: string[]): RealSky {
  const sky = new RealSky({ domElement: {} } as unknown as THREE.WebGLRenderer);
  const s = sky as unknown as Record<string, unknown>;
  s.drawCube = (_index: number, sun: number) => { (s.beginCube as (sun: number) => void).call(sky, sun); calls.push('cube'); };
  s.drawEnvironmentSource = () => { calls.push('source'); };
  s.drawFace = (_index: number, face: number, from: number, to: number) => { calls.push(`${face}:${from}-${to}`); };
  s.drawEnvironmentFace = () => { calls.push('envface'); };
  s.filterEnvironment = () => { calls.push('filter'); s.environmentTarget ??= { texture: new THREE.Texture(), dispose() {} }; };
  return sky;
}

test('round 27 light: the clouds drift by redrawing the hidden sky a strip a frame, then swapping; still when nothing moves', () => {
  const calls: string[] = [];
  const sky = recordingSky(calls);
  try {
    const frame = realLightFrame(dusk);
    sky.drift = 6; sky.clock = 100;
    sky.update(frame, light, 1, false, 0); sky.render();
    calls.length = 0;
    // A still clock and camera: nothing to draw.
    for (let i = 0; i < 4; i++) assert.equal(sky.render(), false);
    assert.deepEqual(calls, [], 'a paused race or a capture redraws nothing');
    const front = sky.background;
    // The clock moves: the first redraw after a new state draws the hidden cube whole, half a face a frame.
    sky.clock = 101;
    let swapped = false, frames = 0;
    for (; frames < 40 && !swapped; frames++) { const before: number = calls.length; swapped = sky.render(); assert.equal(calls.length - before, 1); }
    assert.ok(swapped, 'the redraw swapped in');
    assert.equal(frames, 12, 'twelve half faces: the hidden cube still held the old state\'s land');
    assert.notEqual(sky.background, front, 'the redrawn cube is seen');
    assert.ok(!(calls as string[]).includes('filter') && !(calls as string[]).includes('envface'), 'the environment keeps its light');
    // The next redraws leave the land (below the horizon) alone: the +Y face in halves and the side faces' upper rows.
    calls.length = 0; sky.clock = 102; swapped = false; frames = 0;
    for (; frames < 40 && !swapped; frames++) swapped = sky.render();
    assert.ok(swapped);
    assert.deepEqual(calls, ['2:0-0.5', '2:0.5-1', '0:0.44-1', '1:0.44-1', '4:0.44-1', '5:0.44-1']);
    // The camera driving under the clouds moves them too.
    calls.length = 0; sky.origin.set(30, -12);
    assert.equal(sky.render(), false); assert.equal(calls.length, 1, 'a moving camera redraws');
    // No drift option, or a closed deck (the rain's night): nothing.
    calls.length = 0; sky.drift = 0; sky.clock = 103;
    for (let i = 0; i < 8; i++) sky.render();
    assert.deepEqual(calls, []);
    sky.drift = 6;
    sky.update(realLightFrame({ ...day, daylight: 0, sunElevation: -.5, weather: 1, lampsOn: 1 }), light, 0, true, 50);
    sky.render(); calls.length = 0; sky.clock = 104;
    for (let i = 0; i < 8; i++) sky.render();
    assert.deepEqual(calls, [], 'a closed deck is left still');
  } finally { sky.dispose(); }
});

test('round 27 light: the sky\'s PMREM is prefiltered by three\'s Gaussian chain, not 256-sample GGX', () => {
  // three's own generator has the internals the chain uses.
  const real = new THREE.PMREMGenerator({} as unknown as THREE.WebGLRenderer);
  assert.equal(gaussianPrefilter(real), true);
  // The chain on a 256 cube's levels: each level the last one blurred, adding up to r0.15x's sigmas.
  const blurs: [number, number, number][] = [];
  const renderer = { autoClear: true };
  const fake = {
    _applyPMREM() { throw new Error('GGX'); }, _blur(_t: unknown, lodIn: number, lodOut: number, sigma: number) { blurs.push([lodIn, lodOut, sigma]); },
    _lodMeshes: new Array(11), _lodMax: 8, _sizeLods: [256, 128, 64, 32, 16, 16, 16, 16, 16, 16, 16], _renderer: renderer,
  };
  assert.equal(gaussianPrefilter(fake as unknown as THREE.PMREMGenerator), true);
  (fake._applyPMREM as unknown as (t: unknown) => void).call(fake, {});
  assert.equal(blurs.length, 10);
  assert.deepEqual(blurs.map(b => [b[0], b[1]]), Array.from({ length: 10 }, (_, i) => [i, i + 1]));
  const total = Math.sqrt(blurs.reduce((s, b) => s + b[2] ** 2, 0));
  assert.ok(Math.abs(total - .582) < 1e-6, `the roughest level's blur ${total}`);
  assert.ok(Math.abs(Math.hypot(...blurs.slice(0, 4).map(b => b[2])) - 1 / 16) < 1e-9, 'the 16-texel level: 1/16');
  assert.equal(renderer.autoClear, true, 'auto clear put back');
  // Unknown internals: left as three made them.
  assert.equal(gaussianPrefilter({} as unknown as THREE.PMREMGenerator), false);
});

test('round 27 light pass 3: the grad holds back the visible sky only; the environment\'s light is the sky\'s own', () => {
  const sky = new RealSky({ domElement: {} } as unknown as THREE.WebGLRenderer);
  const s = sky as unknown as Record<string, unknown>;
  const seen: string[] = [];
  s.drawing = (draw: (renderer: unknown) => void) => draw({ setRenderTarget() {}, render() { seen.push(`face ${sky.uniforms.skyHold.value}`); } });
  (s.cubeCamera as { update: () => void }).update = () => { seen.push(`cube ${sky.uniforms.skyHold.value}`); };
  (s.environmentCamera as { update: () => void }).update = () => { seen.push(`env ${sky.uniforms.skyHold.value}`); };
  s.filterEnvironment = () => { s.environmentTarget ??= { texture: new THREE.Texture(), dispose() {} }; };
  try {
    const frame = realLightFrame(dusk);
    sky.hold = 1.5;
    sky.update(frame, light, 0, true, 0); sky.render();
    assert.deepEqual(seen, ['cube 1.5', 'env 0']);
    // A new hold alone redraws the background's faces (spread over frames), held; the environment is kept (round 27
    // pass 4: it never reads the hold).
    seen.length = 0; sky.hold = 1;
    assert.equal(sky.update(frame, light, 0, false, 10), true);
    for (let i = 0; i < 20; i++) sky.render();
    assert.deepEqual(seen, new Array(6).fill('face 1'));
  } finally { sky.dispose(); }
});

test('round 27 light pass 3: each cloud takes the sun at its own elevation, so the clouds over the set sun glow on', () => {
  const sky = new RealSky({ domElement: {} } as unknown as THREE.WebGLRenderer);
  try {
    const lut = sky.uniforms.skyCloudLut.value as THREE.DataTexture;
    const { width, from, to } = CLOUD_LUT;
    assert.equal(lut.image.width, width); assert.equal(lut.image.height, 3);
    const data = lut.image.data as Uint16Array;
    const at = (row: number, elevation: number) => {
      const i = Math.round((elevation - from) / (to - from) * (width - 1));
      return THREE.DataUtils.fromHalfFloat(data[(row * width + i) * 4]!);
    };
    // Aizu's dusk, the sun 2.5 degrees down: the altocumulus overhead is in the Earth's shadow, 200 km toward the sun
    // (its sun 1.8 degrees higher) lit red.
    const overhead = -2.5 * deg, toward = overhead + 200 / 6360;
    assert.ok(at(1, overhead) < 0.01, `overhead ${at(1, overhead)}`);
    assert.ok(at(1, toward) > 0.05, `toward the sun ${at(1, toward)}`);
    assert.ok(Math.abs(at(1, toward) - cloudSunlight(toward, 4500)[0]) < 0.02, 'the lookup is the layer\'s light');
    // Drawn by the sun's own elevation through dusk; under the moon, the uniforms (the moon's light).
    sky.update(realLightFrame(dusk), new THREE.Vector3(Math.cos(-3 * deg), Math.sin(-3 * deg), 0), 0, true, 0);
    assert.ok(sky.uniforms.skyCloudSun.value.x > 0 && Math.abs(sky.uniforms.skyCloudSun.value.y + 3 * deg) < 1e-6);
    sky.update(realLightFrame({ ...day, daylight: 0.1, sunElevation: 0.6 }), light, 0, true, 1);
    assert.equal(sky.uniforms.skyCloudSun.value.x, 0);
  } finally { sky.dispose(); }
});

test('round 27 light pass 3: a raining deck by day hangs in deeper banks down toward the far roofs', () => {
  // (No WebGL here: the shader's deck, by its source.) Rain by day deepens the banks' swing from .28 to .7 of the deck's
  // mean and brings them down to about 6 degrees; the night's lit murk is the night's own.
  assert.match(SKY_GLSL, /float wetDay = skyLayers\.z \* \(1\. - night\);/);
  assert.match(SKY_GLSL, /1\. \+ mix\(\.28, \.7, wetDay\) \* \(1\. - 2\. \* bank\)/);
  assert.match(SKY_GLSL, /smoothstep\(\.02, mix\(\.25, \.1, wetDay\), eh\)/);
});
