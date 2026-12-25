import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { natureMaterials, realFloraTrees } from '../src/game/three/real/nature-trees';

test('the two inn oaks fill their lower forks without a separate ball of leaves at the trunk', () => {
  const grove = realFloraTrees([0, 1].map(variant => ({
    species: 'oak', variant, matrix: new THREE.Matrix4(), colour: new THREE.Color(),
  })));
  const trees = grove.filter(tree => tree.name.endsWith('crown'));
  assert.equal(trees.length, 2);
  for (const { geometry } of trees) {
    const p = geometry.getAttribute('position'), crown = geometry.getAttribute('natureCrown');
    const width = Math.floor(crown.getW(0)) / 100;
    const height = width / ((crown.getW(0) % 1) * 10);
    const bottom = crown.getY(0) - height;
    let stem = 0, lower = 0;
    for (let i = 0; i < p.count; i += 4) {
      const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2) + p.getY(i + 3)) / 4;
      if (y < bottom) stem++;
      if (y >= bottom && y < bottom + .67 * height) lower++;
    }
    assert.ok(stem < p.count / 4 * .03, 'no dense cluster suspended under the crown');
    assert.ok(lower > p.count / 4 * .1, 'the lower limbs still carry leaves');
  }
  for (const mesh of grove) mesh.dispose();
});

test('near twigs and their shadows sample the same oblique patch before the alpha test', () => {
  for (const atlas of ['blossom', 'street', 'mountain', 'conifer', 'ground'] as const) {
    const { foliage, depth } = natureMaterials(atlas);
    for (const material of [foliage, depth]) {
      const { vertexShader, fragmentShader } = material === foliage ? THREE.ShaderLib.standard : THREE.ShaderLib.depth;
      const shader = { vertexShader, fragmentShader, uniforms: {}, defines: {} };
      material.onBeforeCompile(shader as never, undefined as never);
      const uv = shader.fragmentShader.indexOf('textureGrad(map, shootUV, twigDx, twigDy)');
      if (atlas === 'ground' || atlas === 'conifer') {
        assert.equal(uv, -1, 'grass and needles do not sample the extra layer');
      } else {
        assert.ok(uv > 0 && uv < shader.fragmentShader.indexOf('natureDrop = natureAlpha < natureCut;'));
        assert.match(shader.fragmentShader, /twigDetail = 1\. - smoothstep\([^)]+natureLod\)/);
        assert.equal(shader.fragmentShader.includes('fineShade'), material === foliage);
      }
    }
  }
});
