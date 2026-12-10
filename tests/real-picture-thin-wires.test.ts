import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { decorateThinWire, realThinWire } from '../src/game/three/real/thin-wires';

/** Runs a material's onBeforeCompile on three's own standard shader, as the renderer does. */
function compiled(material: THREE.Material) {
  const shader = {
    uniforms: {} as Record<string, THREE.IUniform>,
    vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader,
  } as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return shader;
}

test('second pass: a thin cable grows to one world pixel across where it is thinner (no broken dashes far off)', () => {
  const material = new THREE.MeshStandardMaterial(), plain = new THREE.MeshStandardMaterial();
  let earlier = 0;
  material.onBeforeCompile = () => { earlier++; };
  decorateThinWire(material, 0.012);
  const shader = compiled(material);
  assert.equal(earlier, 1, 'an earlier decoration still runs');
  const grow = shader.vertexShader.indexOf('transformed += normalize(objectNormal) * soraGrow');
  assert.ok(grow > shader.vertexShader.indexOf('#include <begin_vertex>'), 'after the vertex is placed');
  assert.ok(grow < shader.vertexShader.indexOf('#include <project_vertex>'), 'before it is projected');
  assert.equal(shader.uniforms.soraWireHeight, realThinWire.height, 'the world pass sets the height for every cable');
  assert.equal((shader.uniforms.soraWireRadius as THREE.IUniform).value, 0.012);
  assert.notEqual(material.customProgramCacheKey(), plain.customProgramCacheKey(), 'its own program');
  // The growth (the shader's arithmetic), never negative: grown until the pentagon's narrowest width is 1.2 pixels (a 0.76-pixel tube at 25 m left a dash and a gap by turns).
  assert.equal((shader.uniforms.soraWireInscribed as THREE.IUniform).value, Math.cos(Math.PI / 5));
  const growth = (depth: number, fovDeg: number, height: number, radius: number) => {
    const p11 = 1 / Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2);
    return Math.max(0, 0.5 * realThinWire.minPixels.value * 2 * depth / (p11 * height) / Math.cos(Math.PI / 5) - radius);
  };
  assert.equal(growth(8, 57.7, 1080, 0.012), 0, 'near: as modelled');
  const at25 = growth(25, 57.7, 1080, 0.012), pixel25 = 2 * 25 * Math.tan(THREE.MathUtils.degToRad(57.7) / 2) / 1080;
  assert.ok(2 * (0.012 + at25) * Math.cos(Math.PI / 5) >= 1.2 * pixel25 - 1e-9, '25 m: 1.2 pixels across its flat side');
  assert.ok(growth(80, 57.7, 1080, 0.012) > 0.04, 'far: grown');
});

test('second pass: the real picture\'s overhead cables are thin wires; the world pass gives them its height', () => {
  const infrastructure = readFileSync(new URL('../src/game/three/infrastructure.ts', import.meta.url), 'utf8');
  assert.match(infrastructure, /if \(isRealPicture\(\)\) decorateThinWire\(cable, 0\.012\);/);
  const pass = readFileSync(new URL('../src/game/three/real/pass.ts', import.meta.url), 'utf8');
  assert.ok(pass.includes('realThinWire.height.value = worldHeight;'));
});
