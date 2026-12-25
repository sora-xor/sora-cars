import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { realForestTemplates } from '../src/game/three/real/nature-trees';
import { treeProfiles } from '../src/game/three/real/nature-profiles';
import grove from '../src/game/three/real/yamanami.json';

test('the six crown projections retain distinct silhouettes and a rooted branching structure', () => {
  const profiles = [...treeProfiles.cedar, ...treeProfiles.broad];
  assert.equal(new Set(profiles.map(p => p.join())).size, 6);
  for (const profile of profiles) {
    assert.equal(profile.length, 128);
    assert.equal(Math.max(...profile), 1);
    assert.ok(profile.filter(z => z > 0).length > 120);
  }
  for (const tree of Object.values(grove)) {
    assert.ok(tree.limbs[0][0][1] < 0);
    for (const [x, y, z, radius] of tree.limbs.flat())
      assert.ok(Number.isFinite(x + y + z) && radius > 0);
    assert.ok(tree.fans.length >= 120);
    for (const [x, y, z, w, h, light] of tree.fans)
      assert.ok(Number.isFinite(x + z) && y > 0 && w > 0 && h > 0 && light > 0);
  }
});

test('each forest species holds its crown across distance changes within the distant geometry budget', t => {
  const forest = realForestTemplates();
  t.after(() => forest.forEach(tree => { tree.bark.dispose(); tree.leaves.dispose(); }));
  assert.equal(forest.length, 12);
  for (let i = 0; i < forest.length; i += 3) {
    const reference = forest[i].leaves.boundingBox!;
    let last = Infinity;
    for (let level = 0; level <= 2; level++) {
      const { bark, leaves } = forest[i + level];
      for (const g of [bark, leaves]) {
        for (const stream of Object.values(g.attributes)) {
          assert.equal(stream.count, g.getAttribute('position').count);
          assert.ok(stream.array.every(Number.isFinite));
        }
        assert.ok(g.index!.array.every(n => n < g.getAttribute('position').count));
      }
      assert.ok(bark.boundingBox!.min.y < 0);
      const box = leaves.boundingBox!;
      assert.ok(box.min.x < -2 && box.max.x > 2 && box.min.z < -2 && box.max.z > 2);
      assert.ok(box.max.y < 21.5 && Math.abs(reference.max.y - box.max.y) < 1);
      assert.ok(reference.getCenter(new THREE.Vector3()).distanceTo(box.getCenter(new THREE.Vector3())) < 1);
      const faces = (leaves.index!.count + bark.index!.count) / 3;
      assert.ok(faces < last);
      if (level === 2) assert.ok(faces < 400);
      if (i === 3) assert.ok(leaves.userData.coreFrom > 0 && leaves.userData.coreFrom < leaves.index!.count);
      last = faces;
    }
  }
});
