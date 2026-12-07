import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { isStaticShadowLight, markStaticShadowLight, REAL_STATIC_CASTER_LAYER, staticShadowFrames } from '../src/game/three/real/shadows';
import { REAL_LATE_LAYER } from '../src/game/three/real/late';

// Round 26 (PIPELINE): a static sun-shadow light's map is drawn only when its snapped frame moves (or its owner asks);
// three's own renders never redraw it.

function sun(): THREE.DirectionalLight {
  const light = new THREE.DirectionalLight(0xffffff, 1);
  light.castShadow = true;
  Object.assign(light.shadow.camera, { left: -64, right: 64, top: 64, bottom: -64, near: 1, far: 300 });
  light.shadow.mapSize.set(1024, 1024);
  return light;
}

function place(light: THREE.DirectionalLight, x: number, step: number) {
  // The owner snaps the target (here to `step` metres along x) and puts the light at a fixed offset from it.
  const snapped = Math.round(x / step) * step;
  light.target.position.set(snapped, 0, 0); light.target.updateMatrixWorld();
  light.position.set(snapped + 40, 80, 30); light.updateMatrixWorld();
}

test('a static light is drawn when its snapped frame moves, when its owner asks, and never by three on its own', () => {
  const light = sun();
  assert.equal(isStaticShadowLight(light), false);
  markStaticShadowLight(light);
  assert.ok(isStaticShadowLight(light));
  assert.equal(light.shadow.autoUpdate, false, 'three skips a light whose autoUpdate and needsUpdate are both false');
  const frames = staticShadowFrames();
  const drawn: number[] = [];
  for (let frame = 0; frame < 200; frame++) {
    place(light, frame * 0.25, 8); // 0.25 m a frame (15 m/s at 60 Hz), snapped to 8 m
    if (frames.due(light)) { drawn.push(frame); light.shadow.needsUpdate = false; light.shadow.map = {} as THREE.WebGLRenderTarget; }
  }
  // Drawn at the first frame and once per 8 m of travel (every 32 frames), never in between.
  assert.deepEqual(drawn, [0, 16, 48, 80, 112, 144, 176]);
  light.shadow.needsUpdate = true;
  assert.ok(frames.due(light), 'the owner asks (the scenery changed)');
  light.shadow.needsUpdate = false;
  assert.equal(frames.due(light), false);
  light.shadow.mapSize.set(2048, 2048);
  assert.ok(frames.due(light), 'a new map size');
});

test('the static casters\' layer is its own', () => {
  assert.notEqual(REAL_STATIC_CASTER_LAYER, 0);
  assert.notEqual(REAL_STATIC_CASTER_LAYER, 1);
  assert.notEqual(REAL_STATIC_CASTER_LAYER, REAL_LATE_LAYER);
});
