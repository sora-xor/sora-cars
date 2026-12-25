import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { prepareShopDepth, prepareStreetInstances, simplifierReady, streetTriangles,
  useStreetInstances } from '../src/game/three/period-city/street-detail';

for (const name of ['inn', 'soba']) {
  test(`${name} shares identical positions in plain shadows and preserves every visible seam`, async t => {
    await simplifierReady;
    const data = await readFile(new URL(`../public/assets/models/omote/${name}.glb`, import.meta.url));
    const g = await decodeModel(new Uint8Array(data).buffer);
    const original = g.index!.array.slice(), p = g.attributes.position!;
    const paint = new THREE.MeshStandardMaterial(), depth = new THREE.MeshDepthMaterial();
    const mesh = new THREE.InstancedMesh(g, paint, 1);
    t.after(() => { mesh.dispose(); paint.dispose(); depth.dispose(); g.dispose(); });
    if (name === 'inn') prepareStreetInstances(g, true);
    prepareShopDepth(g);
    useStreetInstances(mesh);
    const scene = new THREE.Scene(), group = new THREE.Group();
    const camera = new THREE.PerspectiveCamera(55, 1, .1, 500);
    const renderer = { getRenderTarget: () => ({ height: 810 }) } as THREE.WebGLRenderer;
    mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0,0,-7));
    mesh.onBeforeShadow(renderer, scene, camera, camera, g, depth, group);
    const indices = g.index!.array, offset = indices.length / 2;
    assert.ok(offset >= original.length);
    assert.equal(g.drawRange.start, offset);
    assert.equal(g.drawRange.count, original.length);
    assert.deepEqual([...indices.subarray(0, original.length)], [...original]);
    assert.equal(streetTriangles(g), original.length / 3);
    const positions = p.array;
    for (let i = 0; i < offset; ++i) {
      const a = 3 * indices[i]!, b = 3 * indices[i + offset]!;
      for (let j = 0; j < 3; ++j) assert.equal(positions[a+j], positions[b+j]);
    }
    assert.ok(new Set(indices.subarray(offset)).size < new Set(indices.subarray(0,offset)).size * .8);
    // Interrupted draw, then a cutout and a custom shader. None may inherit
    // the depth-only positions or their corresponding UVs.
    depth.alphaTest = .5;
    mesh.onBeforeShadow(renderer, scene, camera, camera, g, depth, group);
    assert.equal(g.drawRange.start, 0);
    depth.alphaTest = 0;
    mesh.customDepthMaterial = depth;
    mesh.onBeforeShadow(renderer, scene, camera, camera, g, depth, group);
    assert.equal(g.drawRange.start, 0);
    mesh.customDepthMaterial = undefined;
    mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0,0,-140));
    mesh.onBeforeRender(renderer, scene, camera, g, paint, group);
    const { start, count } = g.drawRange;
    if (name === 'inn') assert.ok(start > 0);
    mesh.onAfterRender(renderer, scene, camera, g, paint, group);
    mesh.onBeforeShadow(renderer, scene, camera, camera, g, depth, group);
    assert.deepEqual(g.drawRange, {start: start + offset, count});
    mesh.onAfterShadow(renderer, scene, camera, camera, g, depth, group);
    assert.deepEqual(g.drawRange, { start: 0, count: original.length });
  });
}
