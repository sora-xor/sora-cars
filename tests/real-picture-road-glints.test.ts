import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { realLight, useRealLight } from '../src/game/three/real/frame';
import { configureReal } from '../src/game/three/real/options';
import { decorateRealAsphalt, realRoadOptions, updateRealGround } from '../src/game/three/real/road';

test('long wet glints follow the eased water film and the night light across cuts', () => {
  const material = new THREE.MeshStandardMaterial();
  decorateRealAsphalt(material);
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  const glints = shader.uniforms.soraNightGlints!;
  const previous = realLight(), previousGain = realRoadOptions().nightGlints;
  const light = { ...previous, night: 1, rain: 0 };
  try {
    useRealLight(light);
    updateRealGround(0, 0, 0);
    assert.equal(glints.value, 0);
    updateRealGround(1, 0, .016);
    assert.equal(glints.value, 0, 'the first wet frame is still nearly dry');
    updateRealGround(1, 0, 0);
    assert.equal(glints.value, 1, 'standing water after a shower, even without rain');
    light.night = .5;
    updateRealGround(1, 0, 0);
    assert.equal(glints.value, .5);
    light.night = 0;
    updateRealGround(1, 1, 0);
    assert.equal(glints.value, 0, 'rain in daylight keeps the original lamp response');
    light.night = 1;
    configureReal('road', { nightGlints: 0 });
    updateRealGround(1, 1, 0);
    assert.equal(glints.value, 0);
  } finally {
    configureReal('road', { nightGlints: previousGain });
    useRealLight(previous);
    updateRealGround(0, 0, 0);
    material.dispose();
  }
});
