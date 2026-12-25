import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import * as THREE from 'three';
import { realTerrainUniforms, terrainOptions, updateRealTerrain } from '../src/game/three/real/nature-terrain';

function compile(material: THREE.Material) {
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader } as unknown as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, undefined as unknown as THREE.WebGLRenderer);
  material.dispose();
  return shader;
}

test('the near wood shares one soil scan between seasonal banks and leaves open slope materials alone', async t => {
  const { module: terrain } = await runnerImport<typeof import('../src/game/three/terrain')>(
    fileURLToPath(new URL('../src/game/three/terrain.ts', import.meta.url)));
  Object.assign(globalThis, { window: { location: { search: '?picture=real' } } });
  t.after(() => Reflect.deleteProperty(globalThis, 'window'));
  const requests: string[] = [];
  t.mock.method(globalThis, 'fetch', async (path: string) => {
    requests.push(path);
    return new Response(null, { status: 404 });
  });
  const open = compile(terrain.terrainGroundMaterial(1, 'none'));
  assert.ok(!open.fragmentShader.includes('natureBankSoil'));
  assert.ok(!requests.some(path => path.includes('forest_ground_04')));
  const summer = compile(terrain.terrainGroundMaterial());
  const autumn = compile(terrain.terrainGroundMaterial(1, 'autumn'));
  assert.equal(requests.filter(path => path.endsWith('/forest_ground_04/color.jpg')).length, 1);
  const soil = summer.uniforms.natureBankSoil!.value as THREE.Texture;
  assert.equal(soil, autumn.uniforms.natureBankSoil!.value);
  assert.equal(soil.colorSpace, THREE.SRGBColorSpace);
  assert.equal(soil.wrapS, THREE.RepeatWrapping);
  assert.notEqual(summer.uniforms.soraCanopyMap!.value, autumn.uniforms.soraCanopyMap!.value);
  for (const { fragmentShader } of [summer, autumn]) {
    const dx = fragmentShader.indexOf('dFdx(soilUv)'), mask = fragmentShader.indexOf('if (natureSoilWeight');
    assert.ok(dx > 0 && mask > dx && fragmentShader.indexOf('textureGrad(natureBankSoil') > mask);
    assert.match(fragmentShader, /natureSoilWeight = woodland \* underTrees \* \(1\. - natureRockAmount\)/);
    assert.match(fragmentShader, /natureRockAmount \*= 1\. - natureCrownWeight/);
  }
});

test('near ground can fade back to the overhead view independently of crown relief', () => {
  const saved = terrainOptions.bankFloor;
  try {
    const relief = realTerrainUniforms.natureCanopyRelief.value;
    for (const value of [-1, .45, 2]) {
      terrainOptions.bankFloor = value;
      updateRealTerrain();
      assert.equal(realTerrainUniforms.natureBankFloor.value, THREE.MathUtils.clamp(value, 0, 1));
      assert.equal(realTerrainUniforms.natureCanopyRelief.value, relief);
    }
  } finally {
    terrainOptions.bankFloor = saved;
    updateRealTerrain();
  }
});
