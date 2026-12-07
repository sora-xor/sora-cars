import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { installRealFog, realFogInstalled, uninstallRealFog } from '../src/game/three/real/light-fog';
import { installSkyView, skyViewInstalled, uninstallSkyView } from '../src/game/three/real/light-skyview';
import { RealLighting, realPatchHolders } from '../src/game/three/real/light';
import { setPicture } from '../src/game/three/graphics';

/** Everything three compiles a built-in program from: every chunk, every library's shaders and uniform keys, the fog uniforms. */
function shaderState(): string {
  const chunks = Object.entries(THREE.ShaderChunk as unknown as Record<string, string>).sort(([a], [b]) => a.localeCompare(b));
  const libs = Object.entries(THREE.ShaderLib).sort(([a], [b]) => a.localeCompare(b))
    .map(([name, lib]) => [name, lib.vertexShader, lib.fragmentShader, Object.keys(lib.uniforms).sort()]);
  return JSON.stringify({ chunks, libs, fog: Object.keys(THREE.UniformsLib.fog).sort() });
}

/** The chunks and keys the two patches touch, for a readable failure. */
function touched(): Record<string, unknown> {
  const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
  return {
    chunks: ['fog_pars_vertex', 'fog_pars_fragment', 'fog_vertex', 'fog_fragment', 'lights_pars_begin', 'lights_fragment_end'].map(name => chunk[name]),
    standard: Object.keys(THREE.ShaderLib.standard.uniforms).sort(),
    basic: Object.keys(THREE.ShaderLib.basic.uniforms).sort(),
    fog: Object.keys(THREE.UniformsLib.fog).sort(),
  };
}

test('the real picture puts three\'s stock fog and light chunks back when it lets go of them, and patches them only once', () => {
  const stock = shaderState(), stockTouched = touched();
  installRealFog(); installSkyView();
  assert.ok(realFogInstalled() && skyViewInstalled());
  const patched = shaderState();
  assert.notEqual(patched, stock, 'the patches change what three compiles');
  installRealFog(); installSkyView();
  assert.equal(shaderState(), patched, 'a second install does not patch again');
  uninstallRealFog(); uninstallSkyView();
  assert.ok(!realFogInstalled() && !skyViewInstalled());
  assert.deepEqual(touched(), stockTouched);
  assert.equal(shaderState(), stock, 'every chunk, library and fog uniform key is as three ships it');
  uninstallRealFog(); uninstallSkyView();
  assert.equal(shaderState(), stock, 'a second release changes nothing');
  // A later visit patches the same way, and lets go the same way.
  installRealFog(); installSkyView();
  assert.equal(shaderState(), patched);
  uninstallRealFog(); uninstallSkyView();
  assert.equal(shaderState(), stock);
});

test('the patches stay while any real world lives, and go with the last one', () => {
  const stock = shaderState();
  setPicture('real');
  // Nothing here draws: the sky only listens on the canvas.
  const renderer = { domElement: {} } as unknown as THREE.WebGLRenderer;
  const first = new RealLighting(renderer, new THREE.Scene());
  const patched = shaderState();
  assert.notEqual(patched, stock);
  assert.equal(realPatchHolders(), 1);
  const second = new RealLighting(renderer, new THREE.Scene());
  second.useAir(new THREE.Scene());
  assert.equal(realPatchHolders(), 2, 'each world counts once, however often it uses the air');
  first.dispose();
  assert.equal(shaderState(), patched, 'one real world still draws');
  first.dispose();
  assert.equal(realPatchHolders(), 1, 'a second dispose does not let go twice');
  second.dispose();
  assert.equal(realPatchHolders(), 0);
  assert.equal(shaderState(), stock, 'a pixel or clean world built now compiles what a fresh load does');
  // A world that never drew the real picture holds nothing.
  setPicture('pixel');
  const pixel = new RealLighting(renderer, new THREE.Scene());
  assert.equal(realPatchHolders(), 0);
  pixel.dispose();
  assert.equal(shaderState(), stock);
});
