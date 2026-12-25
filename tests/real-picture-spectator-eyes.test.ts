import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CORNEA_REFLECTION, SPECTATOR_EYES, corneaRadius } from '../src/game/three/real/spectator-eyes';
import { finishWalkers } from '../src/game/three/real/walker-finish';

test('the iris stays round as the two sculpted rims close over it', async t => {
  const bytes = await readFile(new URL('../public/assets/models/hitomi/face.glb', import.meta.url));
  const face = await decodeModel(new Uint8Array(bytes).buffer);
  t.after(() => face.dispose());
  const pos = face.getAttribute('position'), motion = face.getAttribute('_finish');
  const samples: [number, number] = [0, 0], margins: [number, number] = [0, 0];
  // The shader works down from the rest eye line. The geometry stores
  // positive Y up and a separate displacement field for both eyelids.
  for (let i = 0; i < pos.count; i++) {
    if (motion.getZ(i) < 0 || pos.getZ(i) < .088) continue;
    const e = (Math.abs(pos.getX(i)) * 1000 - 32) / 16.5;
    if (Math.abs(e) > .9) continue;
    const y = -1000 * pos.getY(i), span = 1 - e * e;
    const top = -1.2 * e - 5.22 * span ** .73 * (1 - .11 * e);
    const bottom = -1.2 * e + 4.08 * span ** .8 * (1 + .10 * e);
    if (y < top - .07 || y > bottom + .07) continue;
    const side = pos.getX(i) < 0 ? 0 : 1;
    const squeeze = Math.min(.94, 1 - .5 / Math.max(.5, bottom - top));
    const shift = squeeze * (bottom - y) - 1.46 * span;
    // The bake quantises height at 0.061 mm. Compare the actual change
    // to the offset used to sample the iris through the narrowing slit.
    assert.ok(Math.abs(shift + motion.getY(i) * 1000) < .08);
    samples[side]++;
    if (Math.min(Math.abs(y - top), Math.abs(y - bottom)) < .07) margins[side]++;
  }
  assert.equal(samples[0], samples[1]);
  assert.ok(Math.min(...samples) > 55 && Math.min(...margins) >= 20);
});

test('painted and articulated blinks are mutually exclusive and use the same portrait', () => {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  finishWalkers(shader);
  const source = shader.fragmentShader;
  assert.ok(source.includes(SPECTATOR_EYES) && source.includes(CORNEA_REFLECTION));
  assert.match(SPECTATOR_EYES, /if \(vWalk\.x < -\.5\)/);
  assert.match(source, /if \(vWalk\.x >= -\.5 && vCut\.y > /);
  assert.ok(source.indexOf(CORNEA_REFLECTION) > source.indexOf('vec3 dxTailor ='));
  assert.ok(source.indexOf(CORNEA_REFLECTION) < source.indexOf('#include <lights_fragment_begin>'));
});

test('a shop light crosses the iris edge once, even at the limits of a glance', () => {
  // Across a horizontal section the reflected angle is twice the
  // normal angle. Turning back on itself would duplicate a catchlight.
  assert.ok(SPECTATOR_EYES.includes(`float apex = ${corneaRadius};`));
  assert.match(SPECTATOR_EYES, /front\*\(apex-dot\(lean,centre\)\)/);
  for (const gaze of [-3.65, 0, 3.65]) {
    const lean = .073 * gaze;
    let previous = -Infinity, passes = 0;
    for (let i = -122; i <= 122; i++) {
      const x = i / 10;
      const forward = corneaRadius - lean * x;
      const ray = 2 * Math.atan2(x + corneaRadius * lean, forward);
      assert.ok(forward > 0 && ray > previous);
      if (previous < .53 && ray >= .53) passes++;
      previous = ray;
    }
    assert.equal(passes, 1);
  }
});

test('both tear highlights are confined to the visible aperture during a blink', () => {
  const highlights = SPECTATOR_EYES.split('\n').filter(line => line.includes('tear +='));
  assert.equal(highlights.length, 2);
  for (const line of highlights) assert.match(line, /tear \+= wet\*clearance/);
  assert.match(SPECTATOR_EYES, /float wet = .*\*ends\*openLid/);
  assert.match(CORNEA_REFLECTION, /vec3 source = vWindowLight\/power/);
});
