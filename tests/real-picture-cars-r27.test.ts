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
    assert.equal((real.shader.uniforms.tailFrag!.value as THREE.Vector4).x, CARS_DEFAULTS.streakFragments > 0 ? 1 : 0);
    assert.ok((real.shader.uniforms.tailNear!.value as THREE.Vector4).z > 0);
  } finally { real.streaks.dispose(); }
  for (const picture of ['pixel', 'clean'] as const) {
    const old = await streakProgram(picture);
    assert.doesNotMatch(old.shader.fragmentShader, /tailFrag/, `${picture} keeps its program`);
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
