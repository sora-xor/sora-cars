import test from 'node:test';
import assert from 'node:assert/strict';
import { retainedPlantHeights } from '../src/game/three/undergrowth';

test('retained roots resample only the positions that change when plant batches clip', () => {
  const samples: number[] = [];
  let calls = 0;
  const ground = (x: number, z: number) => { calls++; return x * 10 + z; };
  const place = (roots: [number, number][]) => {
    const height = retainedPlantHeights(samples, ground);
    return roots.map(([x, z]) => height(x, z));
  };
  assert.deepEqual(place([[1, 2], [3, 4], [5, 6]]), [12, 34, 56]);
  assert.equal(calls, 3);
  assert.deepEqual(place([[1, 2], [3, 4], [5, 6]]), [12, 34, 56]);
  assert.equal(calls, 3);
  assert.deepEqual(place([[1, 2], [3, 5], [7, 6]]), [12, 35, 76]);
  assert.equal(calls, 5);
  assert.deepEqual(place([[1, 2], [3, 5], [7, 6]]), [12, 35, 76]);
  assert.equal(calls, 5);
  assert.equal(samples.length, 9);
});

test('retained ground cover reuses exact transforms, moves to a shadow bank and falls back when the seed stream clips', async t => {
  const THREE = await import('three');
  const { createUnderstoryField } = await import('../src/game/three/undergrowth');
  const geometry = new THREE.PlaneGeometry(), material = new THREE.MeshStandardMaterial(), depth = new THREE.MeshDepthMaterial();
  const plants = Array(7).fill({ geometry, material, depth });
  const field = createUnderstoryField(plants,300), fresh = createUnderstoryField(plants,300);
  t.after(() => { field.dispose(); fresh.dispose(); geometry.dispose(); material.dispose(); depth.dispose(); });
  let reads = 0;
  const patch = {
    seed: 376, x: 10, y: .5, z: 10, heading: .16, width: 8, depth: 14,
    clear: (x: number, z: number) => x > 7 && z > 6,
    heightAt: (x: number, z: number) => { reads++; return x * .25 + z * .5; },
  };
  const retained = { ...patch, placementKey: {} };
  const same = () => {
    assert.deepEqual(field.stats,fresh.stats);
    const values = (f: typeof field) => f.group.children.map(o => {
      const mesh = o as import('three').InstancedMesh;
      return [mesh.count,mesh.instanceMatrix.array.slice(0,16*mesh.count),mesh.instanceColor!.array.slice(0,3*mesh.count)];
    });
    assert.deepEqual(values(field), values(fresh));
    for (const object of field.group.children) {
      const mesh = object as import('three').InstancedMesh;
      if (!mesh.count) continue;
      const bounds = mesh.boundingBox!.clone(), sphere = mesh.boundingSphere!.clone();
      mesh.computeBoundingBox();
      mesh.computeBoundingSphere();
      assert.deepEqual(bounds, mesh.boundingBox);
      assert.deepEqual(sphere, mesh.boundingSphere);
    }
  };
  field.setPatches([retained]);
  assert.ok(reads > 0 && field.stats.plants > 0);
  field.placeCover(new THREE.Vector3(0,0,300), new THREE.Vector3(0,0,300));
  reads = 0;
  field.setPatches([{...retained,castShadow:true}]);
  assert.equal(reads,0);
  fresh.setPatches([{...patch,castShadow:true}]);
  same();
  const preceding = { ...patch, seed: 257, width: 20, depth: 20, clear: undefined };
  field.setPatches([preceding,retained]);
  fresh.setPatches([preceding,patch]);
  assert.ok(field.stats.clipped > 0);
  same();
  field.setPatches([retained]);
  fresh.setPatches([patch]);
  same();
});

test('moving the planting window reuses cover spans through reordering, repeated keys and changing shadow banks', async t => {
  const THREE = await import('three');
  const { createUnderstoryField } = await import('../src/game/three/undergrowth');
  const geometry = new THREE.PlaneGeometry(), material = new THREE.MeshStandardMaterial(), depth = new THREE.MeshDepthMaterial();
  const plants = Array(7).fill({ geometry, material, depth });
  const field = createUnderstoryField(plants, 1000), fresh = createUnderstoryField(plants, 1000);
  t.after(() => { field.dispose(); fresh.dispose(); geometry.dispose(); material.dispose(); depth.dispose(); });
  const keys = Array.from({ length: 4 }, () => ({}));
  const camera = new THREE.PerspectiveCamera(65, 1, .1, 200);
  const slices = t.mock.method(Float32Array.prototype, 'slice');
  const window = (indices: number[], expectedReads: number[]) => {
    const reads = new Set<number>();
    const patches = indices.map(id => {
      const seed = Math.abs(id);
      return {
        seed, x: seed * 4, y: seed, z: -seed * 6, heading: .2, width: 12, depth: 8,
        placementKey: keys[seed - 1], castShadow: id < 0,
        heightAt: (x: number, z: number) => { reads.add(seed); return x * .1 + z * .2; },
      };
    });
    slices.mock.resetCalls();
    field.setPatches(patches);
    assert.equal(slices.mock.callCount(), 0, 'placement requires no copies of the retained Float32 buffers');
    assert.deepEqual([...reads], expectedReads);
    fresh.setPatches(patches.map(p => ({ ...p, placementKey: undefined })));
    assert.deepEqual(field.stats, fresh.stats);
    for (let i = 0; i < field.group.children.length; i++) {
      const a = field.group.children[i] as import('three').InstancedMesh;
      const b = fresh.group.children[i] as import('three').InstancedMesh;
      assert.equal(a.count, b.count);
      assert.deepEqual(a.instanceMatrix.array.subarray(0, 16 * a.count), b.instanceMatrix.array.subarray(0, 16 * b.count));
      assert.deepEqual(a.instanceColor!.array.subarray(0, 3 * a.count), b.instanceColor!.array.subarray(0, 3 * b.count));
    }
    field.placeCover(camera.position, camera.position, camera);
  };
  window([1, 2, -3], [1, 2, 3]);
  window([3, -1, 4, 1], [4]);
  window([4, 2, -1, -1], [2]);
  window([], []);
  window([-2, 4], [2, 4]);
});
