import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { setPicture } from '../src/game/three/graphics';

test('real picture: the period city\'s flora shows the photographed mountain atlas, every card inside one cell', async () => {
  setPicture('real');
  const { floraMeshes, FLORA_KIND, FLORA_STRIDE } = await import('../src/game/three/period-city/flora');
  const kinds = Object.values(FLORA_KIND);
  const data: number[] = [];
  kinds.forEach((kind, i) => { const row = new Array(FLORA_STRIDE).fill(0); row[0] = kind; row[1] = i * 4; row[5] = 1; row[6] = .95; row[7] = .15; row[8] = .03; row[9] = i; data.push(...row); });
  const meshes = floraMeshes(data);
  const leaves = meshes.find(mesh => mesh.name === 'Period flora leaves')!;
  assert.equal((leaves.material as THREE.Material).name, 'r26-flora-crown');
  // The shadow pass cuts the same photographed leaves.
  assert.equal((leaves.customDepthMaterial as THREE.MeshDepthMaterial).map, (leaves.material as THREE.MeshStandardMaterial).map);
  const uv = leaves.geometry.getAttribute('uv');
  for (let q = 0; q + 3 < uv.count; q += 4) {
    const us = [0, 1, 2, 3].map(k => uv.getX(q + k)), vs = [0, 1, 2, 3].map(k => uv.getY(q + k));
    const column = Math.floor(Math.min(...us) * 4), row = Math.floor(Math.min(...vs) * 4);
    // A card spans (nearly) one whole 512-texel cell of the 2048 atlas, never two.
    assert.ok(Math.max(...us) <= (column + 1) / 4 && Math.max(...vs) <= (row + 1) / 4, `card ${q / 4} straddles cells`);
    assert.ok(Math.max(...us) - Math.min(...us) > .24 && Math.max(...vs) - Math.min(...vs) > .24, `card ${q / 4} spans its cell`);
  }
});
