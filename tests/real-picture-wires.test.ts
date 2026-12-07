import test from 'node:test';
import assert from 'node:assert/strict';
import type * as THREE from 'three';
import type { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { cityWires, WIRE_STRIDE } from '../src/game/three/period-city/wires';
import { installRealFog, realFogUniforms, uninstallRealFog } from '../src/game/three/real/light-fog';

test('overhead wires keep one material per picture family: a real world entered from a pixel page binds the real fog (review 2 #4 leftover)', () => {
  const before = getPicture();
  const segment = new Array<number>(WIRE_STRIDE).fill(0).map((_, i) => i);
  try {
    // A page that starts in the pixel picture: the wires' material is made before the real fog is installed.
    setPicture('pixel');
    const pixel = cityWires(segment)!.material as LineMaterial;
    assert.equal('soraFogLight' in pixel.uniforms, false, 'a pixel world compiles three\'s stock fog');
    assert.equal(cityWires(segment)!.material, pixel, 'one material for the family');
    setPicture('clean');
    assert.equal(cityWires(segment)!.material, pixel, 'pixel and clean share theirs');

    // The player switches to real: that world installs the fog, then builds its city.
    installRealFog();
    setPicture('real');
    const lines = cityWires(segment)!, real = lines.material as LineMaterial;
    assert.notEqual(real, pixel, 'a real world has its own wires material');
    assert.equal(real.uniforms.soraFogLight?.value, realFogUniforms.soraFogLight.value, 'the shared light direction, not zeros');
    assert.equal(real.uniforms.soraFogToward?.value, realFogUniforms.soraFogToward.value, 'the shared colour toward the light');
    assert.equal(real.fog, true);

    // The width is fitted on the material being drawn, not on the other family's.
    const renderer = { getRenderTarget: () => ({ width: 1280, height: 720 }) } as unknown as THREE.WebGLRenderer;
    pixel.resolution.set(1, 1);
    lines.onBeforeRender(renderer);
    assert.deepEqual(real.resolution.toArray(), [1280, 720]);
    assert.deepEqual(pixel.resolution.toArray(), [1, 1]);
    assert.ok(real.linewidth > 0);

    // Back to pixel: its own material again, still without the real fog's uniforms.
    uninstallRealFog();
    setPicture('pixel');
    assert.equal(cityWires(segment)!.material, pixel);
    assert.equal('soraFogLight' in pixel.uniforms, false);
  } finally {
    uninstallRealFog();
    setPicture(before);
  }
});
