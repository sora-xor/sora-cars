import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { StreetWalkers } from '../src/game/three/period-city/walkers';

const model = (name: string) => async () => {
  const bytes = await readFile(new URL('../public/assets/models/' + name + '.glb', import.meta.url));
  return decodeModel(new Uint8Array(bytes).buffer);
};

test('each crowd haircut has tapered wisps at the fringe, temples, nape and crown', async t => {
  const walkers = new StreetWalkers(1, undefined, null, model('hitomi/face'), null, model('nagisa/groom'));
  t.after(() => walkers.mesh.dispose());
  await walkers.ready;
  const batch = walkers.mesh.getObjectByName('Nagisa / salon') as THREE.BatchedMesh;
  const hair = batch.geometry, index = hair.index!;
  const p = hair.getAttribute('position'), uv = hair.getAttribute('pattern');
  const cloth = hair.getAttribute('garment'), n = hair.getAttribute('normal');
  const point = (i: number) => new THREE.Vector3().fromBufferAttribute(p, i);
  assert.ok(index.array instanceof Uint16Array && p.count > 0 && p.count < 65535);
  const napes = new Set<number>();
  const coveredEars = new Set<number>();
  let end = 0;
  for (let id = 0; end < p.count; id++) {
    const { vertexStart, vertexCount, indexStart, indexCount } = batch.getGeometryRangeAt(id)!;
    end = vertexStart + vertexCount;
    const patches = new Set<number>(), levels = new Set<number>();
    const hem: number[] = [], belowEar: number[] = [];
    let pageboy = false;
    for (let i = vertexStart; i < end; i++) {
      if (cloth.getW(i) === 20) continue;
      if (cloth.getW(i) === 13 && p.getY(i) < 1.43) pageboy = true;
      patches.add(uv.getZ(i) % 1 * 64);
      levels.add(Math.floor(uv.getZ(i)));
      if (cloth.getW(i) !== 13 && uv.getZ(i) < 2 && uv.getY(i) === 1 && Math.abs(uv.getX(i) - .5) > .386) hem.push(i);
      if (cloth.getW(i) !== 13 && uv.getZ(i) < 2 && p.getY(i) < 1.525 && p.getZ(i) < -.01)
        belowEar.push(i);
    }
    if (hem.length) {
      napes.add(cloth.getW(hem[0]!));
      const ys = hem.map(i => p.getY(i));
      assert.ok(hem.length >= 6 && Math.min(...ys) > 1.499 && Math.max(...ys) - Math.min(...ys) < .004, 'even short nape behind the ears');
      assert.ok(hem.every(i => p.getZ(i) > -.035), 'rim meets the back of the neck');
      assert.ok(belowEar.length > hem.length, 'include the rows above the hem');
      const radii = belowEar.map(i => Math.hypot(p.getX(i), p.getZ(i) - .016));
      assert.ok(Math.max(...radii) < .066, 'the lining stays inside the tapered nape');
    }
    assert.equal(patches.size, 1, 'one registered forehead print through every layer');
    assert.deepEqual(levels, new Set([1, 2, 3, 4]));

    if (pageboy) {
      // Probe the lining alone. Loose locks are replaced at the detail
      // transition and cannot be relied on to hide an exposed ear.
      const faces: number[] = [];
      for (let k = indexStart; k < indexStart + indexCount; k += 3) {
        const a = index.getX(k);
        if (cloth.getW(a) === 13 && uv.getZ(a) < 2) faces.push(a, index.getX(k + 1), index.getX(k + 2));
      }
      const lining = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', p).setIndex(faces),
        new THREE.MeshBasicMaterial({side: THREE.DoubleSide}));
      t.after(() => { lining.geometry.dispose(); lining.material.dispose(); });
      const probe = new THREE.Raycaster();
      for (let i = vertexStart; i < end; i++) {
        const x = p.getX(i), side = Math.sign(x);
        if (cloth.getW(i) !== 20 || Math.abs(x) < .074) continue;
        probe.ray.origin.copy(point(i)).setX(.155 * side);
        probe.ray.direction.set(-side, 0, 0);
        const hit = probe.intersectObject(lining)[0];
        assert.ok(hit && side * (hit.point.x - x) > .004, 'pageboy leaves room around the ear rim');
        coveredEars.add(side);
      }
    }

    // Each new lock has two pointed ends and three pairs of vertices.
    const first = end - 54 * 8;
    let left = 0, right = 0, brow = 0, back = 0, loop = 0;
    for (let i = first; i < end; i += 8) {
      const { x, y, z } = point(i);
      if (z > .082 && Math.abs(x) < .061) {
        assert.ok(y > 1.602, 'keep the free ends above the eyes');
        brow++;
      }
      if (Math.abs(x) > .062 && z > -.012 && z < .075) {
        if (x < 0) left++;
        else right++;
      }
      if (z < -.012 && y < 1.589) back++;
      if (uv.getY(i) < .99) loop++;
      for (let j = i + 1; j < i + 7; j += 2) {
        const width = point(j).distanceTo(point(j + 1));
        assert.ok(width > .00035 && width < .0013);
        assert.ok(uv.getX(j) < uv.getX(j + 1));
      }
    }
    assert.ok(left >= 4 && right >= 4 && brow >= 10 && back >= 10 && loop >= 5);
    for (let k = indexStart; k < indexStart + indexCount; k += 3) {
      const a = index.getX(k), b = index.getX(k + 1), c = index.getX(k + 2);
      assert.ok(a !== b && a !== c && b !== c, 'no collapsed triangles at welded ends');
      if (a < first) continue;
      const face = point(b).sub(point(a)).cross(point(c).sub(point(a)));
      assert.ok(face.dot(new THREE.Vector3().fromBufferAttribute(n, a)) > 0, 'no reversed strands');
    }
  }
  assert.deepEqual(napes, new Set([12, 14, 15]), 'parted, feathered and silver short cuts');
  assert.deepEqual(coveredEars, new Set([-1, 1]), 'both sides of the pageboy');
});
