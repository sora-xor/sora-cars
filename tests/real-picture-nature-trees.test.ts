import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildStreetTree, createRealStreetTree, natureOptions, natureUniforms, NATURE_LAMPS, setStreetSpecies, STREET_SPECIES, STREET_TREE_LOD, updateRealNature } from '../src/game/three/real/nature-trees';

const triangles = (g: THREE.BufferGeometry) => g.index!.count / 3;
const finite = (g: THREE.BufferGeometry) => Object.values(g.attributes).every(a => Array.from(a.array as Float32Array).every(Number.isFinite));

test('street trees: every species and level builds finite, bounded geometry far lighter than the authored tree', () => {
  for (const species of STREET_SPECIES) {
    const levels = ([0, 1, 2] as const).map(level => buildStreetTree(species, 7, level));
    for (const { bark, leaves } of levels) {
      assert.ok(finite(bark) && finite(leaves), `${species}: finite attributes`);
      const box = new THREE.Box3().union(bark.boundingBox!).union(leaves.boundingBox!);
      assert.ok(box.min.y > -.6 && box.max.y < 14.5, `${species}: height ${box.min.y}..${box.max.y}`);
      const spread = (b: THREE.Box3) => Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z);
      assert.ok(spread(bark.boundingBox!) < 6.5 && spread(leaves.boundingBox!) < 8.5, `${species}: crown spread`);
      assert.ok(leaves.getAttribute('natureCrown').count === leaves.getAttribute('position').count);
    }
    const near = triangles(levels[0]!.bark) + triangles(levels[0]!.leaves);
    const mid = triangles(levels[1]!.bark) + triangles(levels[1]!.leaves);
    const far = triangles(levels[2]!.bark) + triangles(levels[2]!.leaves);
    // The authored broadleaf drew ~71,000 triangles a tree at its nearest level.
    assert.ok(near < 12000, `${species}: near ${near} triangles`);
    assert.ok(mid < near * .6 && far < mid * .6, `${species}: levels ${near} > ${mid} > ${far}`);
    assert.ok(triangles(levels[0]!.leaves) / 2 >= 200, `${species}: a near crown has hundreds of leaf-cluster cards`);
  }
});

test('street trees: deterministic per seed', () => {
  const a = buildStreetTree('keyaki', 3, 0), b = buildStreetTree('keyaki', 3, 0);
  assert.deepEqual(Array.from(a.leaves.getAttribute('position').array), Array.from(b.leaves.getAttribute('position').array));
});

test('street trees: a group shows one species, each a three-level LOD sharing one bark and one foliage material', () => {
  const tree = createRealStreetTree(5, ['ginkgo', 'keyaki']);
  const lods = tree.children.filter(child => child instanceof THREE.LOD) as THREE.LOD[];
  assert.equal(lods.length, 2);
  const planter = tree.children.find(child => child.userData.kerbPlanter)!;
  assert.ok(planter && !planter.visible, 'a kerb planter, hidden until asked for');
  setStreetSpecies(tree, 'keyaki', 1.2);
  assert.ok(planter.visible && planter.rotation.y === 1.2, 'the planter lies square to the kerb');
  for (const lod of lods) assert.deepEqual(lod.levels.map(level => level.distance), [...STREET_TREE_LOD]);
  setStreetSpecies(tree, 'keyaki');
  assert.deepEqual(lods.map(lod => lod.visible), [false, true]);
  setStreetSpecies(tree, 'plane'); // not in this group: its first species
  assert.deepEqual(lods.map(lod => lod.visible), [true, false]);
  const materials = new Set<THREE.Material>();
  for (const lod of lods) lod.traverse(object => { if (object instanceof THREE.Mesh) materials.add(object.material as THREE.Material); });
  assert.equal(materials.size, 2);
  const other = createRealStreetTree(6, ['ginkgo', 'keyaki']);
  const geometries = (group: THREE.Group) => { const list: THREE.BufferGeometry[] = []; group.traverse(o => { if (o instanceof THREE.Mesh) list.push(o.geometry); }); return list; };
  // Same variant (seed parity): the same template geometry, so TreeBatch instances them in one draw.
  const third = createRealStreetTree(7, ['ginkgo', 'keyaki']);
  assert.deepEqual(geometries(tree), geometries(third));
  assert.notDeepEqual(geometries(tree).map(g => g.uuid), geometries(other).map(g => g.uuid));
});

test('street trees: the lamps nearest ahead light the crowns, fading in from the edge of their reach', () => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 2, 0); camera.lookAt(0, 2, 10); camera.updateMatrixWorld();
  const lamps = Array.from({ length: 40 }, (_, i) => new THREE.Vector3(i % 2 ? 6 : -6, 6.6, i * 5 - 40));
  updateRealNature(3, camera, lamps, new THREE.Color(1, .6, .3), 1, 2);
  const slots = natureUniforms.natureLamps.value;
  assert.equal(slots.length, NATURE_LAMPS);
  assert.equal(natureUniforms.natureWet.value, 1, 'wetness is clamped');
  // The nearest to the point 25 m ahead comes first and is at full gain.
  assert.ok(Math.abs(slots[0]!.z - 25) <= 5 && slots[0]!.w > natureOptions.lampGain! - .01, `first lamp ${slots[0]!.toArray()}`);
  for (const slot of slots) assert.ok(slot.w >= 0);
  // A lamp at the very edge of the 90 m reach takes no light, so it enters the set from nothing.
  updateRealNature(3, camera, [new THREE.Vector3(0, 6.6, 25 + 89.9)], new THREE.Color(1, 1, 1), 1, 0);
  assert.ok(slots[0]!.w < .01, `edge lamp ${slots[0]!.w}`);
  assert.equal(slots[1]!.w, 0);
  updateRealNature(3, camera, lamps, new THREE.Color(1, 1, 1), 0, 0);
  assert.equal(natureUniforms.natureLampLevel.value, 0, 'no lamp light by day');
});
