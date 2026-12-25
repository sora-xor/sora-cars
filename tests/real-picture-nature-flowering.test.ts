import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildKerbPlanter, KERB_BED_LENGTH, buildStreetTree, createRealFloweringTree, natureMaterials, packCrown, realFloweringKind, setStreetSpecies } from '../src/game/three/real/nature-trees';
import { TreeBatch } from '../src/game/three/tree-batch';

test('flowering trees: blossom, autumn maple and summer cherry on real branches, one shown at a time', () => {
  const tree = createRealFloweringTree(301);
  const kinds = tree.children.filter(c => c.userData.streetSpecies).map(c => c.userData.streetSpecies);
  assert.deepEqual(kinds, ['sakura', 'maple', 'cherry']);
  assert.equal(realFloweringKind(false, false), 'sakura');
  assert.equal(realFloweringKind(true, false), 'maple');
  assert.equal(realFloweringKind(false, true), 'cherry');
  setStreetSpecies(tree, realFloweringKind(true, false));
  assert.deepEqual(tree.children.filter(c => c.userData.streetSpecies).map(c => c.visible), [false, true, false]);
  // The blossom has its own atlas and material (petals: their own light through them).
  const crowns = new Set<string>();
  tree.traverse(o => { if (o instanceof THREE.Mesh && /crown/.test(o.name)) crowns.add((o.material as THREE.Material).name); });
  assert.ok(crowns.has('r26-blossom-crown') && crowns.has('r26-mountain-crown') && crowns.has('r26-street-crown'), [...crowns].join());
  assert.ok(natureMaterials('blossom').foliage.alphaTest > 0);
});

test('cherry sprays retain their own detail in colour and depth without painting across a cell seam', () => {
  const compile = (material: THREE.Material, lib = THREE.ShaderLib.standard) => {
    const shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, defines: {} };
    material.onBeforeCompile(shader as never, undefined as never);
    return shader;
  };
  const cherry = natureMaterials('blossom');
  const beauty = compile(cherry.foliage), depth = compile(cherry.depth, THREE.ShaderLib.depth);
  for (const { vertexShader, fragmentShader } of [beauty, depth]) {
    assert.match(vertexShader, /vSprayPhase = vec2\(\.24 \* position\.x/);
    assert.match(fragmentShader, /varying vec2 vSprayPhase;/);
    assert.match(fragmentShader, /vMapUv \+ vSprayPhase;[\s\S]*dFdx\(twigUV\)/);
    const fine = fragmentShader.indexOf('natureAlpha += twigDetail');
    const border = fragmentShader.indexOf('float petalEdge');
    const clamp = fragmentShader.indexOf('natureAlpha = min(1., natureAlpha)');
    const test = fragmentShader.indexOf('natureDrop = natureAlpha < natureCut;');
    assert.ok(fine >= 0 && fine < border && border < clamp && clamp < test);
  }
  const oak = compile(natureMaterials('mountain').foliage);
  assert.doesNotMatch(oak.vertexShader, /vSprayPhase/);
  assert.doesNotMatch(oak.fragmentShader, /float petalEdge/);
  assert.match(oak.fragmentShader, /natureAlpha = min\(1\., natureAlpha\)/);
});

test('flowering trees: the blossoming cherry is a broad umbrella of clusters, every card inside one blossom cell', () => {
  for (const level of [0, 1, 2] as const) {
    const { bark, leaves } = buildStreetTree('sakura', 11, level);
    const box = new THREE.Box3().union(bark.boundingBox!).union(leaves.boundingBox!);
    assert.ok(box.max.y < 10.2 && box.max.y > 6.5, `height ${box.max.y}`);
    const width = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    assert.ok(width > box.max.y * .8, `a spreading crown: ${width} wide, ${box.max.y} high`);
    const uv = leaves.getAttribute('uv'), index = leaves.index!;
    for (let q = 0; q < index.count; q += 6) {
      const corners = [0, 1, 2, 5].map(k => index.getX(q + k)).map(i => [uv.getX(i), uv.getY(i)] as const);
      const cell = (x: number) => Math.min(1, Math.floor(x * 2 + 1e-6));
      const cu = cell(Math.min(...corners.map(c => c[0])) + .01), cv = cell(Math.min(...corners.map(c => c[1])) + .01);
      for (const [u, v] of corners) assert.ok(u >= cu / 2 - 1e-6 && u <= (cu + 1) / 2 + 1e-6 && v >= cv / 2 - 1e-6 && v <= (cv + 1) / 2 + 1e-6);
    }
    if (level === 0) assert.ok(index.count / 6 >= 400, `${index.count / 6} cards`);
  }
});

test('kerb planter: a clipped hedge block (flat top and clad sides), not a peaked mound', () => {
  const { shrubs } = buildKerbPlanter(1);
  const position = shrubs.getAttribute('position'), normal = shrubs.getAttribute('normal');
  const centres: THREE.Vector3[] = [], normals: THREE.Vector3[] = [];
  for (let i = 0; i < position.count; i += 4) {
    const c = new THREE.Vector3();
    for (let k = 0; k < 4; k++) c.add(new THREE.Vector3().fromBufferAttribute(position, i + k));
    centres.push(c.multiplyScalar(.25)); normals.push(new THREE.Vector3().fromBufferAttribute(normal, i));
  }
  const top = centres.filter(c => c.y > .5);
  // The top is level across the box: as high near its ends as in its middle.
  const middle = top.filter(c => Math.abs(c.x) < .3), ends = top.filter(c => Math.abs(c.x) > .5);
  const mean = (list: THREE.Vector3[]) => list.reduce((s, c) => s + c.y, 0) / list.length;
  assert.ok(middle.length > 5 && ends.length > 5 && Math.abs(mean(middle) - mean(ends)) < .06, `${mean(middle)} vs ${mean(ends)}`);
  // The sides are clad: a good share of the cards face sideways.
  const sideways = normals.filter(n => Math.abs(n.y) < .5).length;
  assert.ok(sideways > normals.length * .3, `${sideways} of ${normals.length} face out`);
  for (const c of centres) assert.ok(Math.abs(c.x) < KERB_BED_LENGTH / 2 && Math.abs(c.z) < .6 && c.y < .72);
});

test('kerb planter (round 27 pass 3): a planting strip of clipped hedge along the kerb, clad its whole length', () => {
  const { shrubs, kerb } = buildKerbPlanter(1);
  kerb.computeBoundingBox();
  assert.ok(kerb.boundingBox!.max.x - kerb.boundingBox!.min.x > 3.4, 'the bed runs over 3.4 m along the kerb');
  const position = shrubs.getAttribute('position'), metres = new Map<number, number>();
  for (let i = 0; i < position.count; i += 4) { const m = Math.floor(position.getX(i) + KERB_BED_LENGTH / 2); metres.set(m, (metres.get(m) ?? 0) + 1); }
  for (let m = 0; m < Math.floor(KERB_BED_LENGTH); m++) assert.ok((metres.get(m) ?? 0) > 25, `metre ${m}: ${metres.get(m) ?? 0} cards`);
});

test('tree batch (real picture): LODs update as the traversal reaches them, with the same instances as before', () => {
  const make = () => [0, 1, 2].map(i => { const t = createRealFloweringTree(320 + i * 2); t.position.set(i * 40, 0, -20 - i * 30); setStreetSpecies(t, 'sakura'); t.updateMatrixWorld(true); return t; });
  const camera = new THREE.PerspectiveCamera(60, 1.6, .1, 500); camera.position.set(0, 2, 10); camera.lookAt(0, 2, -40); camera.updateMatrixWorld();
  const light = new THREE.DirectionalLight(); light.position.set(10, 30, 10); light.target.position.set(0, 0, 0); light.updateMatrixWorld(); light.target.updateMatrixWorld();
  const counts = (batch: TreeBatch) => batch.group.children.map(m => (m as THREE.InstancedMesh).count);
  const eager = new TreeBatch(make()), lazy = new TreeBatch(make(), true);
  eager.update(camera, light); lazy.update(camera, light);
  assert.deepEqual(counts(lazy), counts(eager));
  assert.ok(counts(lazy).some(n => n > 0));
});

test('crowns: an ellipsoid packed in one float32 decodes as the shader reads it (radius in cm, flatness / 10)', () => {
  const decode = (w: number) => ({ radius: Math.floor(w) * .01, aspect: (w - Math.floor(w)) * 10 });
  for (const [h, v] of [[4.6, 2.5], [3.1, 4.8], [.25, .25], [5.6, 2.6]] as const) {
    const w = Math.fround(packCrown(h, v)), { radius, aspect } = decode(w);
    assert.ok(Math.abs(radius - h) < .006 && Math.abs(aspect - h / v) < .002, `${h}/${v}: ${radius} ${aspect}`);
  }
  // A blossoming cherry's top and underside are its outer shell, not its inside.
  const { leaves } = buildStreetTree('sakura', 11, 0), crown = leaves.getAttribute('natureCrown'), position = leaves.getAttribute('position');
  let top = 0, shell = 0;
  for (let i = 0; i < position.count; i++) {
    const { radius, aspect } = decode(crown.getW(i)), dy = position.getY(i) - crown.getY(i);
    if (dy < 1.2) continue;
    top++;
    const d = Math.hypot(position.getX(i) - crown.getX(i), dy * aspect, position.getZ(i) - crown.getZ(i)) / radius;
    if (d > .7) shell++;
  }
  assert.ok(top > 20 && shell > top * .8, `${shell} of ${top} top cards in the shell`);
});
