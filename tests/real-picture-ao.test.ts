import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
  aoReprojection, holdRealAo, REAL_AO_APPLY, REAL_AO_PARS, realAoHolders, realAoInstalled, realAoMap, realAoUniforms,
} from '../src/game/three/real/ao';
import { traceBufferFragment } from '../src/game/three/real/pipeline-glsl';

/** Everything three compiles a built-in program from: every chunk, every library's shaders and uniform keys. */
function shaderState(): string {
  const chunks = Object.entries(THREE.ShaderChunk as unknown as Record<string, string>).sort(([a], [b]) => a.localeCompare(b));
  const libs = Object.entries(THREE.ShaderLib).sort(([a], [b]) => a.localeCompare(b))
    .map(([name, lib]) => [name, lib.vertexShader, lib.fragmentShader, Object.keys(lib.uniforms).sort()]);
  return JSON.stringify({ chunks, libs });
}

test('the ambient occlusion patches three\'s chunks only while a real pass holds it, and puts them back with the last', () => {
  const stock = shaderState();
  assert.ok(!realAoInstalled());
  const releaseA = holdRealAo();
  const patched = shaderState();
  assert.notEqual(patched, stock, 'the patch changes what three compiles');
  assert.ok((THREE.ShaderChunk as unknown as Record<string, string>).aomap_fragment!.includes('soraRealAo'));
  assert.equal(THREE.ShaderLib.standard.uniforms.soraRealAo, realAoUniforms.soraRealAo);
  const releaseB = holdRealAo();
  assert.equal(realAoHolders(), 2);
  assert.equal(shaderState(), patched, 'a second holder does not patch again');
  releaseA(); releaseA();
  assert.equal(realAoHolders(), 1, 'a release counts once');
  assert.equal(shaderState(), patched, 'the patch stays while any pass holds it');
  realAoMap.sourceTexture = {} as WebGLTexture; realAoUniforms.soraRealAo.value.x = 1;
  releaseB();
  assert.equal(realAoHolders(), 0);
  assert.ok(!realAoInstalled());
  assert.equal(shaderState(), stock, 'every chunk and library is as three ships it');
  assert.equal(realAoMap.sourceTexture, null, 'the last release lets go of the pass\'s texture');
  assert.equal(realAoUniforms.soraRealAo.value.x, 0);
});

test('the occlusion reaches only indirect light, in opaque lit programs, and its uniforms are shared by every program', () => {
  for (const glsl of [REAL_AO_PARS, REAL_AO_APPLY]) {
    assert.match(glsl, /defined\( OPAQUE \)/);
    assert.match(glsl, /!defined\( SORA_NO_REAL_AO \)/, 'a material at the texture-unit limit can opt out');
  }
  assert.match(REAL_AO_APPLY, /reflectedLight\.indirectDiffuse \*= soraAo/);
  assert.doesNotMatch(REAL_AO_APPLY, /\.direct(Diffuse|Specular)/, 'never the sun\'s or a lamp\'s light');
  assert.match(REAL_AO_APPLY, /soraRealAo\.x > 0\.0/, 'off outside the world pass');
  // three clones a built-in material's uniforms: the occlusion's must stay the one shared value (and the map is not a
  // render target's texture, which three refuses to clone).
  const cloned = THREE.UniformsUtils.clone(realAoUniforms);
  assert.equal(cloned.soraRealAo.value, realAoUniforms.soraRealAo.value);
  assert.equal(cloned.soraRealAoReproject.value, realAoUniforms.soraRealAoReproject.value);
  assert.equal(cloned.soraRealAoMap.value, realAoMap);
});

test('the reprojection takes this frame\'s view position to the clip position of the frame the map was made in', () => {
  const before = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 500);
  before.position.set(1, 2, 3); before.lookAt(4, 1, -20); before.updateMatrixWorld();
  const now = before.clone();
  now.position.set(1.4, 2.1, 2.2); now.lookAt(4.2, 1, -21); now.updateMatrixWorld();
  const frame = new THREE.Matrix4().multiplyMatrices(before.projectionMatrix, before.matrixWorldInverse);
  const reproject = aoReprojection(frame, now.matrixWorld, new THREE.Matrix4());
  const world = new THREE.Vector4(3, 0.5, -12, 1);
  const view = world.clone().applyMatrix4(now.matrixWorldInverse);
  const expected = world.clone().applyMatrix4(frame), got = view.applyMatrix4(reproject);
  for (const key of ['x', 'y', 'z', 'w'] as const) assert.ok(Math.abs(got[key] - expected[key]) < 1e-6, key);
});

test('the trace pass writes the occlusion beside the trace, blended with its history', () => {
  const glsl = traceBufferFragment('');
  assert.match(glsl, /layout\(location = 0\) out vec4 fragColor;/);
  assert.match(glsl, /layout\(location = 1\) out vec4 aoColour;/);
  assert.match(glsl, /soraAoEstimate\(/);
  assert.match(glsl, /soraAoLookup\(aoHistory/);
});
