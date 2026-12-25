import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CARS_DEFAULTS } from '../src/game/three/real/car-layer';

// Round 27 (CARS): the cars' finishing work in the real picture.

/** The real picture's tail-streak program text for a picture (the material's own onBeforeCompile on three's basic shader). */
async function streakProgram(picture: 'pixel' | 'clean' | 'real', update = false) {
  const { TailStreaks } = await import('../src/game/three/tail-streaks');
  const { getPicture, setPicture } = await import('../src/game/three/graphics');
  const before = getPicture();
  try {
    setPicture(picture);
    const streaks = new TailStreaks(4);
    const shader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.basic.uniforms),
      vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader,
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    (streaks.mesh.material as THREE.MeshBasicMaterial).onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    if (update) streaks.update([], 1, new THREE.Vector3());
    return { streaks, shader };
  } finally { setPicture(before); }
}

test('the tail-lamp tracks are the target\'s fragmented column by default, the round 26 strokes one switch away', async () => {
  const { realStreakFragments } = await import('../src/game/three/tail-streaks');
  const frag = new THREE.Vector4(), frag2 = new THREE.Vector4(), hot = new THREE.Vector4(), mid = new THREE.Vector4(), near = new THREE.Vector4();
  realStreakFragments(CARS_DEFAULTS, frag, frag2, hot, mid, near);
  assert.equal(frag.x, 1, 'on by default');
  realStreakFragments({ ...CARS_DEFAULTS, streakFragments: 0 }, frag, frag2, hot, mid, near);
  assert.equal(frag.x, 0, 'the round 26 track');
  // Broken options keep every uniform finite and in range (a speck never zero wide, the stretch never zero).
  const broken = Object.fromEntries(Object.keys(CARS_DEFAULTS).map(key => [key, NaN])) as unknown as typeof CARS_DEFAULTS;
  realStreakFragments(broken, frag, frag2, hot, mid, near);
  for (const v of [frag, frag2, hot, mid, near]) for (const c of v.toArray()) assert.ok(Number.isFinite(c));
  assert.ok(frag.y > 0 && frag2.z > 0 && hot.w > 0 && near.y > 0 && near.z > 0);
  // The colour climbs from deep red to a peach-white core: the hot tint carries far more green and blue than the deep
  // red, the orange between them (the target's red pixels (175, 36, 39), its hot ones (248, 160, 105)).
  realStreakFragments(CARS_DEFAULTS, frag, frag2, hot, mid, near);
  assert.ok(mid.z < mid.x && mid.x < hot.x, `green deep ${mid.z} < orange ${mid.x} < hot ${hot.x}`);
  assert.ok(mid.w <= mid.y + .01 && mid.y < hot.y, `blue deep ${mid.w}, orange ${mid.y}, hot ${hot.y}`);
  assert.ok(hot.y < hot.x, 'the core is peach, not pink: less blue than green');
  // The column is narrower than the lens (the target's columns run inside the lamps), brightest right under the lamp.
  assert.ok(near.z < 1 && near.x > 0);
});

test('only the real picture\'s streak program carries the fragmented column, and it reads its uniforms', async () => {
  const real = await streakProgram('real', true);
  try {
    assert.match(real.shader.fragmentShader, /if \(tailFrag\.x > \.5\)/);
    assert.match(real.shader.fragmentShader, /soraFilmContinuity\(soraRealBasin\(vStreakPos\.xz, foot\)\)/);
    assert.match(real.shader.fragmentShader, /soraLightFacets\(vStreakPos\.xz, foot, sheet\)/);
    assert.equal((real.shader.uniforms.tailFrag!.value as THREE.Vector4).x, CARS_DEFAULTS.streakFragments > 0 ? 1 : 0);
    assert.ok((real.shader.uniforms.tailNear!.value as THREE.Vector4).z > 0);
  } finally { real.streaks.dispose(); }
  for (const picture of ['pixel', 'clean'] as const) {
    const old = await streakProgram(picture);
    assert.doesNotMatch(old.shader.fragmentShader, /tailFrag/, `${picture} keeps its program`);
    assert.doesNotMatch(old.shader.fragmentShader, /soraFilmContinuity/);
    assert.equal(old.shader.uniforms.tailFrag, undefined);
    old.streaks.dispose();
  }
});

test('a plate too small for the full lettering keeps its serial in 3 x 5 figures in the real picture\'s chunkier cells', async () => {
  const { plateCompactAt, PLATE_DIGITS } = await import('../src/game/three/pixel-art/cars');
  const { LAYER_PIXEL_OPTIONS } = await import('../src/game/three/real/car-layer');
  assert.equal(LAYER_PIXEL_OPTIONS.carPlateSerial, 2, 'the layer letters small plates');
  // The hero's plate at 360 rows, 1080p: 21 x 13 cells (a frame, a 19 x 11 face). Read its serial back from the cells.
  const w = 21, h = 13, serial = 1354;
  const ink = (x: number, y: number) => plateCompactAt(w, h, x, y, serial, true) === 3;
  const faceLeft = 1 + Math.trunc((19 - 18) / 2), top = h - 2 - Math.trunc((11 - 9) / 2);
  const figure = (at: number) => {
    let bits = 0;
    for (let row = 0; row < 5; row++) for (let col = 0; col < 3; col++) bits = bits * 2 + (ink(faceLeft + at + col, top - 4 - row) ? 1 : 0);
    return bits;
  };
  assert.deepEqual([figure(0), figure(4), figure(11), figure(15)], [1, 3, 5, 4].map(d => PLATE_DIGITS[d]), 'the serial 13-54 reads back');
  assert.ok(ink(faceLeft + 8, top - 6) && ink(faceLeft + 9, top - 6), 'the dash');
  // The frame stays; without the small tier (the pixel picture's carPlateSerial 1) the plate keeps its strokes.
  assert.equal(plateCompactAt(w, h, 0, 5, serial, true), 1);
  let same = true;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (plateCompactAt(w, h, x, y, serial, false) !== plateCompactAt(w, h, x, y, serial)) same = false;
  assert.ok(same, 'the default is the round 22 plate');
  // A plate big enough for the full lettering is not a compact plate either way.
  assert.equal(plateCompactAt(26, 12, 5, 5, serial, true), 0);
});

test('the plate warms and the pane darkens toward the target only at night; the rear screen mirrors the sky only by day', async () => {
  const { layerBodyTone, glassSkyShare, CARS_DEFAULTS, PLATE_WARM, PANE_WARM } = await import('../src/game/three/real/car-layer');
  for (const night of [0, .3, .5, NaN]) {
    const tone = layerBodyTone(night);
    assert.deepEqual([...tone.plateTint, ...tone.paneTint], [1, 1, 1, 1, 1, 1], `night ${night}: untinted`);
  }
  const full = layerBodyTone(1);
  assert.deepEqual(full.plateTint, [...PLATE_WARM], 'the full warm white at night');
  assert.deepEqual(full.paneTint, [...PANE_WARM]);
  assert.ok(PLATE_WARM[0] > 1 && PLATE_WARM[2] < 1 && PANE_WARM[2] < PANE_WARM[1], 'warmer plate (215, 197, 175), less navy pane');
  assert.ok(CARS_DEFAULTS.paneLift < 1, 'the pane near black at night');
  const off = layerBodyTone(1, { ...CARS_DEFAULTS, plateWarm: 0, paneWarm: 0 });
  assert.deepEqual([...off.plateTint, ...off.paneTint], [1, 1, 1, 1, 1, 1], 'off is round 26');
  // The sky in the rear screen: all of it by day, none at night, never NaN.
  assert.equal(glassSkyShare(0), CARS_DEFAULTS.glassSky);
  assert.equal(glassSkyShare(1), 0);
  assert.ok(glassSkyShare(.45) > 0 && glassSkyShare(.45) < CARS_DEFAULTS.glassSky);
  assert.equal(glassSkyShare(NaN, { glassSky: NaN }), 0);
  assert.equal(glassSkyShare(0, { glassSky: 0 }), 0);
});

/** The bead test (LAYER_BEAD_GLSL) on a 1 m square of the car's surface, 2 mm a sample, at each cell size: 1 a bead. */
async function beadHits(glsl: string, sizes: number[], share: number): Promise<Uint8Array[]> {
  const { launchChromium } = await import('../scripts/lib/browser-launch.mjs');
  const browser = await launchChromium({ headless: true });
  try {
    const page = await browser.newPage();
    const fragment = `#version 300 es
precision highp float;
uniform float size, share;
out vec4 outHit;
${glsl}
void main() { outHit = vec4(layerBeadHit(vec3(gl_FragCoord.xy * .002, .4), vec3(0., 0., -1.), size, share, .03) ? 1. : 0., 0., 0., 1.); }`;
    const hits = await page.evaluate(`((args) => {
      const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 512;
      const gl = canvas.getContext('webgl2');
      const shader = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      const p = gl.createProgram();
      gl.attachShader(p, shader(gl.VERTEX_SHADER, '#version 300 es\\nvoid main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }'));
      gl.attachShader(p, shader(gl.FRAGMENT_SHADER, args.fragment)); gl.linkProgram(p); gl.useProgram(p);
      gl.uniform1f(gl.getUniformLocation(p, 'share'), args.share);
      return args.sizes.map(size => {
        gl.uniform1f(gl.getUniformLocation(p, 'size'), size);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const pixels = new Uint8Array(512 * 512 * 4); gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        // Send a single binary string per sample. Serialising over a million individual
        // numbers through Playwright can exceed the test timeout on a busy machine.
        const bits = new Uint8Array(pixels.length / 4);
        for (let i = 0; i < bits.length; i++) bits[i] = pixels[i * 4] > 127 ? 1 : 0;
        return bits.join('');
      });
    })(${JSON.stringify({ fragment, sizes, share })})`) as string[];
    return hits.map(h => Uint8Array.from(h, Number));
  } finally { await browser.close(); }
}

test('rain beads hand over one at a time as a car draws away: no frame swaps them all at a whole octave', { timeout: 120_000 }, async () => {
  const { LAYER_BEAD_GLSL } = await import('../src/game/three/real/car-layer');
  // The cell's size 2 % apart either side of the octave at 3 cm, and either side of none (2.4 cm).
  const [below, above, a, b, far] = await beadHits(LAYER_BEAD_GLSL, [.0297, .0303, .0238, .0243, .045], .1);
  const kept = (from: Uint8Array, to: Uint8Array) => {
    let lit = 0, both = 0;
    for (let i = 0; i < from.length; i++) { lit += from[i]!; both += from[i]! & to[i]!; }
    return both / Math.max(lit, 1);
  };
  const cover = (h: Uint8Array) => h.reduce((s, v) => s + v, 0) / h.length;
  assert.ok(cover(below) > .005, `beads drawn (${cover(below)})`);
  assert.ok(kept(below, above) > .8, `across the octave most beads stay: ${kept(below, above).toFixed(2)}`);
  assert.ok(kept(a, b) > .8, `between octaves too: ${kept(a, b).toFixed(2)}`);
  // The surface keeps about the same share of beads at every distance.
  for (const h of [above, a, far]) assert.ok(cover(h) / cover(below) > .6 && cover(h) / cover(below) < 1.6, `coverage ${cover(h)} against ${cover(below)}`);
});

// The street lamps' warm car edge never lights the cabin seen through the glass: tests/real-picture-cars-r27c.test.ts
// (review 1) checks the car layer's finish-light program carries the cabin test and the pixel picture's does not.

test('a car with a front and a rear plate gets its rear plate\'s box in the real picture\'s layer, the union in the pixel picture', async () => {
  const { createCarFeatures, CAR_DEFAULTS } = await import('../src/game/three/pixel-art/cars');
  const { LAYER_PIXEL_OPTIONS } = await import('../src/game/three/real/car-layer');
  assert.equal(LAYER_PIXEL_OPTIONS.carRearPlate, 1);
  assert.equal(CAR_DEFAULTS.carRearPlate, 0, 'the pixel picture keeps the union');
  // A procedural car's two plates (period-cars/shell.ts): the front one low on the bumper, the rear one high on the tail.
  const car = new THREE.Group(), material = new THREE.MeshStandardMaterial({ name: 'LicensePlate' });
  const plate = (y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(.33, .165, .01), material);
    mesh.position.set(0, y, z); car.add(mesh);
  };
  plate(.35, 2.0); plate(.62, -1.95);
  car.updateMatrixWorld(true);
  const max = Array.from({ length: 8 }, () => new THREE.Vector4());
  max[0]!.w = 1;
  const features = createCarFeatures({ objects: [car], max } as never);
  features.update(true);
  const lo = features.plateMin[0]!, hi = features.plateMax[0]!;
  assert.ok(Math.abs(lo.z - -1.955) < 1e-6 && Math.abs(hi.z - -1.945) < 1e-6, `the rear plate alone in depth: ${lo.z} .. ${hi.z}`);
  assert.ok(Math.abs(lo.y - (.62 - .0825)) < 1e-6 && Math.abs(hi.y - (.62 + .0825)) < 1e-6, 'and in height');
  features.update(false);
  assert.ok(features.plateMin[0]!.z < -1.9 && features.plateMax[0]!.z > 1.9, 'the union runs the length of the car');
});

test('a deep coloured paint keeps its hue at night; black, gunmetal and the pale paints take no deep lift', async () => {
  const { deepLivery, layerBodyTone } = await import('../src/game/three/real/car-layer');
  for (const hex of ['#22305a', '#71202e']) assert.ok(deepLivery(hex) > .9, `${hex} ${deepLivery(hex)}`);
  assert.ok(deepLivery('#265341') > .5, 'the aurora green');
  for (const hex of ['#1d1d24', '#555a64', '#efe8de', '#e04a30', '#b6babf', 'not a colour']) assert.equal(deepLivery(hex), 0, hex);
  assert.equal(layerBodyTone(.5).deep, 1, 'dusk and day: none');
  assert.equal(layerBodyTone(1).deep, CARS_DEFAULTS.deepLift);
  assert.ok(CARS_DEFAULTS.deepLift > 1);
  assert.equal(layerBodyTone(1, { ...CARS_DEFAULTS, deepLift: NaN }).deep, 1);
});

test('lamp tracks by day keep the streakDay share of their light; at night all of it', async () => {
  const { realStreakGain } = await import('../src/game/three/tail-streaks');
  const at = (night: number, streakDay: number) => realStreakGain(night, false, false, { ...CARS_DEFAULTS, streakDay });
  const d = CARS_DEFAULTS.streakDay;
  assert.ok(d > 0 && d < 1);
  assert.ok(Math.abs(at(0, d) / at(0, 1) - d) < 1e-9, 'noon: the share');
  assert.equal(at(1, d), at(1, 1), 'night: all of it');
  assert.ok(at(.5, d) / at(.5, 1) > d && at(.5, d) / at(.5, 1) < 1, 'between');
  assert.ok(Number.isFinite(at(NaN, NaN)));
});

test('the layer\'s body tone fills the object it is given (no allocation per frame) with the values a fresh call returns', async () => {
  const { layerBodyTone } = await import('../src/game/three/real/car-layer');
  const out = layerBodyTone(0);
  for (const night of [1, .8, .3, NaN]) {
    const filled = layerBodyTone(night, CARS_DEFAULTS, out);
    assert.equal(filled, out);
    assert.deepEqual({ ...filled, tint: [...filled.tint], plateTint: [...filled.plateTint], paneTint: [...filled.paneTint] }, layerBodyTone(night));
  }
});
