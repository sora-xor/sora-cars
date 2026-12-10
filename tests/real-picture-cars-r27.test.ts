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
