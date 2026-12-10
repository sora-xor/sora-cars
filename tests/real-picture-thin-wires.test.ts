import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { runnerImport } from 'vite';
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

test('third pass (review 7): the roadside cables are thin wires in the real picture only', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const poses = [
    { p: 0, x: -24, y: 1.5, z: 152, heading: -.45, width: 4 },
    { p: 48, x: -38, y: 4.1, z: 197, heading: -.11, width: 5.2 },
    { p: 98, x: -32, y: 9.1, z: 245, heading: .38, width: 4.5 },
  ];
  const cables = async (picture: string) => {
    // Each picture in its own module graph (graphics.ts reads the picture once, from the page's query).
    (globalThis as { window?: unknown }).window = { location: { search: `?picture=${picture}` }, localStorage: { getItem: () => null, setItem: () => undefined } };
    try {
      const { module: { createRoadsideInfrastructure } } = await runnerImport<typeof import('../src/game/three/infrastructure')>(
        fileURLToPath(new URL('../src/game/three/infrastructure.ts', import.meta.url)));
      const found: THREE.MeshStandardMaterial[] = [];
      createRoadsideInfrastructure(poses, true, false).traverse(object => {
        const material = (object as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (material?.color?.getHexString() === new THREE.Color('#222425').getHexString() && !found.includes(material)) found.push(material);
      });
      return found.map(material => compiled(material).uniforms.soraWireRadius !== undefined);
    } finally { delete (globalThis as { window?: unknown }).window; }
  };
  const real = await cables('real'), pixel = await cables('pixel'), clean = await cables('clean');
  assert.ok(real.length > 0, 'the overhead cables are built');
  assert.deepEqual(real, real.map(() => true), 'real: one world pixel across at least');
  assert.deepEqual([...pixel, ...clean], [...pixel, ...clean].map(() => false), 'pixel and clean: as modelled');
  // The world pass gives them its height every frame.
  const pass = readFileSync(new URL('../src/game/three/real/pass.ts', import.meta.url), 'utf8');
  assert.ok(pass.includes('realThinWire.height.value = worldHeight;'));
});
