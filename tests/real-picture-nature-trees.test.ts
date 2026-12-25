import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { buildStreetTree, CONIFER, createRealStreetTree, forestTintShift, natureAtlasOf, natureForestFoliage, natureMaterials, natureOptions, natureUniforms, NATURE_LAMPS, setStreetSpecies, STREET_SPECIES, STREET_TREE_LOD, realForestTemplates, treeVariants, updateRealNature } from '../src/game/three/real/nature-trees';
import { setPicture } from '../src/game/three/graphics';
import { realLeafCarpet } from '../src/game/three/real/nature-terrain';
import { decorateRealFarAutumn } from '../src/game/three/real/nature-farland';
import { realFrame } from '../src/game/three/real/frame';
import { realLight } from '../src/game/three/real/light-state';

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

test('moat trees have fluted roots and continuous bark through the taper at every distance', () => {
  for (const species of ['maple', 'oak'] as const) for (const level of [0, 1, 2] as const) {
    const { bark } = buildStreetTree(species, 11, level), indices = bark.index!;
    const p = bark.getAttribute('position'), uv = bark.getAttribute('uv'), radii = bark.getAttribute('natureBarkRadius');
    const foot: number[] = [], forks: number[] = [];
    for (let i = 0; i < p.count; i++) if (p.getY(i) < .25) {
      foot.push(radii.getX(i));
      assert.ok(Math.hypot(p.getX(i), p.getZ(i)) < .78, 'roots fit inside the planting strip');
    }
    assert.ok(Math.max(...foot) - Math.min(...foot) > .05, 'distinct ridges rise from the soil');
    let last = -1;
    for (let i = 0; i < indices.count; i += 6) {
      const a = indices.getX(i), b = indices.getX(i + 2);
      assert.ok(Math.abs(uv.getX(a) - uv.getX(b)) < 1e-5, 'grain follows the same column from ring to ring');
      // The first quad of a new tube begins beyond all its predecessors.
      if (a > last && a !== 0 && radii.getX(a) > .16) forks.push(p.getY(a));
      last = b + 1;
    }
    if (species === 'oak') assert.ok(Math.max(...forks) - Math.min(...forks) > 1, 'primary limbs leave the trunk at distinct heights');
  }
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
  // Every level casts the crown's own shadow, through the leaf cards' alpha-tested depth material (crown-shaped, dappled).
  for (const lod of lods) for (const level of lod.levels) for (const mesh of level.object.children as THREE.Mesh[]) {
    assert.ok(mesh.castShadow && mesh.customDepthMaterial, `${mesh.name} casts its own shadow`);
    const depth = mesh.customDepthMaterial as THREE.MeshDepthMaterial;
    if (/crown/.test(mesh.name)) assert.ok(depth.map && depth.alphaTest > 0, `${mesh.name}: the cut-out leaves shape the shadow`);
  }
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

test('trees: bark faces outward (its winding agrees with its normals), at every level and for every kind', () => {
  for (const species of [...STREET_SPECIES, 'oak', 'beech', 'maple', 'sugi', 'pine'] as const) for (const level of [0, 1, 2] as const) {
    const { bark } = buildStreetTree(species, 11, level);
    const position = bark.getAttribute('position'), normal = bark.getAttribute('normal'), index = bark.index!;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), face = new THREE.Vector3();
    let agree = 0, total = 0;
    for (let i = 0; i < index.count; i += 3) {
      const [ia, ib, ic] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      a.fromBufferAttribute(position, ia); b.fromBufferAttribute(position, ib); c.fromBufferAttribute(position, ic);
      face.subVectors(b, a).cross(c.clone().sub(a));
      if (face.lengthSq() < 1e-12) continue;
      n.fromBufferAttribute(normal, ia).add(new THREE.Vector3().fromBufferAttribute(normal, ib)).add(new THREE.Vector3().fromBufferAttribute(normal, ic));
      total++; if (face.dot(n) > 0) agree++;
    }
    assert.ok(total > 0 && agree / total > .97, `${species} level ${level}: ${agree}/${total} faces outward`);
  }
});

test('trees: a coarser level grows the same tree (its cards sit where the nearest level\'s first cards do)', () => {
  const centres = (g: THREE.BufferGeometry) => {
    const p = g.getAttribute('position'), out: THREE.Vector3[] = [];
    for (let i = 0; i + 3 < p.count; i += 4) {
      const c = new THREE.Vector3();
      for (let k = 0; k < 4; k++) c.add(new THREE.Vector3().fromBufferAttribute(p, i + k));
      out.push(c.multiplyScalar(.25));
    }
    return out;
  };
  for (const species of ['keyaki', 'ginkgo', 'maple'] as const) {
    const near = centres(buildStreetTree(species, 9, 0).leaves), mid = centres(buildStreetTree(species, 9, 1).leaves);
    const shared = Math.min(near.length, mid.length);
    let sum = 0;
    for (let i = 0; i < shared; i++) sum += near[i]!.distanceTo(mid[i]!);
    assert.ok(sum / shared < 1.2, `${species}: cards move ${(sum / shared).toFixed(2)} m on average between levels`);
  }
});

test('trees: the lamps fade out toward the first lamp left out of the set (none switches on in one frame)', () => {
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 2, 0); camera.lookAt(0, 2, 10); camera.updateMatrixWorld();
  // Seventeen lamps in a ring 30-31.6 m from the reference point: the sixteenth and the omitted seventeenth nearly tie.
  const lamps = Array.from({ length: NATURE_LAMPS + 1 }, (_, i) => {
    const a = i / (NATURE_LAMPS + 1) * Math.PI * 2, r = 30 + i * .1;
    return new THREE.Vector3(Math.cos(a) * r, 6.6, 25 + Math.sin(a) * r);
  });
  updateRealNature(3, camera, lamps, new THREE.Color(1, 1, 1), 1, 0);
  const slots = natureUniforms.natureLamps.value;
  assert.ok(slots[NATURE_LAMPS - 1]!.w < .05, `the last member ${slots[NATURE_LAMPS - 1]!.w}`);
  assert.ok(slots[0]!.w < natureOptions.lampGain! * .5, 'all close to the omitted one: all faded');
});

test('trees: a settings switch into or out of the real picture builds a fresh world and city materials (review2)', async () => {
  const world = await readFile(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  // PIPELINE owns the switch (Codex review #3): the world records the picture family it was built for (the effective
  // picture, after the GPU's float support), and a change across it disposes the world (its canvas, passes and context).
  assert.match(world, /readonly realPicture: boolean;/);
  assert.match(world, /this\.realPicture = isRealPicture\(\);/);
  assert.match(world, /if \(cached && cached\.realPicture !== isRealPicture\(\)\) \{ cached\.dispose\(\); worlds\.delete\(canvas\); \}/);
  // Its light rig gives back the values all worlds share before it goes (the next world's walls take the stock fill).
  assert.match(world, /this\.disposed = true;[\s\S]{0,600}this\.realRig\?\.release\(this\.scene, null, this\.paintedSky\);/);
  const materials = await readFile(new URL('../src/game/three/period-city/materials.ts', import.meta.url), 'utf8');
  // The city keeps one material set per picture family (CITY, Codex review #3), asked for again at every course.
  assert.match(materials, /const family = isRealPicture\(\) \? 'real' : 'legacy', kept = sets\.get\(family\);/);
});

/** Each leaf card's atlas column in the maple row (its corners' smallest u), its vertex shade and its half-size. */
function mapleCards(leaves: THREE.BufferGeometry): { column: number; shade: number; size: number }[] {
  const uv = leaves.getAttribute('uv'), colour = leaves.getAttribute('color'), position = leaves.getAttribute('position'), cards = [];
  for (let i = 0; i < uv.count; i += 4) {
    const u = Math.min(uv.getX(i), uv.getX(i + 1), uv.getX(i + 2), uv.getX(i + 3));
    const size = new THREE.Vector3().fromBufferAttribute(position, i).distanceTo(new THREE.Vector3().fromBufferAttribute(position, i + 2)) / 2 / Math.SQRT2;
    cards.push({ column: Math.round(u * 4), shade: colour.getX(i), size });
  }
  return cards;
}

test('trees: a maple is mostly its own colour, its variants differ, darker inside, in hand-sized clusters (critique 2 C6)', () => {
  assert.equal(treeVariants('maple'), 4); assert.equal(treeVariants('keyaki'), 2);
  const dominant: number[] = [];
  for (const variant of [0, 1, 2, 3]) {
    const cards = mapleCards(buildStreetTree('maple', 6155 + variant * 37, 0, variant).leaves);
    assert.ok(cards.length >= 1300, `${cards.length} clusters`);
    assert.ok(cards.every(card => card.size < .3), 'clusters at most .58 m across');
    const counts = [0, 1, 2, 3].map(c => cards.filter(card => card.column === c).length);
    const top = counts.indexOf(Math.max(...counts));
    // Mostly one colour (with its step toward gold inside), never all four equally (the confetti).
    assert.ok(counts[top]! / cards.length > .45, `variant ${variant}: ${counts.join('/')}`);
    // Its own colour and at most the next toward gold (a red tree's inside is never olive-dark gold).
    assert.ok(counts.every((n, c) => n === 0 || c === top || c === top + 1), `variant ${variant}: ${counts.join('/')}`);
    dominant.push(top);
    // Its sunlit shell is its own colour more than its inside is.
    const shades = cards.map(card => card.shade).sort((a, b) => a - b), quartile = Math.floor(cards.length / 4);
    const bright = cards.filter(card => card.shade >= shades[cards.length - quartile]!), dark = cards.filter(card => card.shade <= shades[quartile]!);
    assert.ok(shades[0]! < .3 && shades[quartile]! < .6, `a dark inside (${shades[0]!.toFixed(2)}, ${shades[quartile]!.toFixed(2)})`);
    const share = (list: typeof cards) => list.filter(card => card.column === top).length / list.length;
    // (A gold tree has no step further toward gold: all its cards are gold, its inside only darker.)
    if (top < 3) assert.ok(share(bright) > share(dark), `variant ${variant}: shell ${share(bright).toFixed(2)} against inside ${share(dark).toFixed(2)}`);
  }
  assert.deepEqual(dominant, [0, 1, 2, 3], 'crimson, scarlet, orange and gold trees');
});

test('every maple spray has one unambiguous atlas cell for the vertex lighting and forest tint', () => {
  for (const level of [0, 1, 2] as const) {
    const { leaves } = buildStreetTree('maple', 7, level);
    const uv = leaves.getAttribute('uv');
    for (let i = 0; i < uv.count; i += 4) {
      const column = Math.floor(uv.getX(i) * 4);
      for (let n = i; n < i + 4; n++) {
        assert.ok(uv.getY(n) > .5 && uv.getY(n) < .75, 'vertex belongs to the maple row');
        assert.equal(Math.floor(uv.getX(n) * 4), column, 'whole spray shifts to the same colour');
      }
    }
  }
});

test('trees: a sugi is a full cone of drooping tufts round a dense core, solid against the sky at every level (round 27)', () => {
  assert.equal(natureAtlasOf('sugi'), 'conifer', 'its tufts and core are the conifer atlas\'s');
  const [u0, v0, u1, v1] = CONIFER.sugiPatch;
  const inPatch = (u: number, v: number) => u >= u0 - 1e-4 && u <= u1 + 1e-4 && v >= v0 - 1e-4 && v <= v1 + 1e-4;
  for (const level of [0, 1, 2] as const) {
    const { leaves } = buildStreetTree('sugi', 7, level), uv = leaves.getAttribute('uv'), position = leaves.getAttribute('position');
    const index = leaves.getIndex()!, from = leaves.userData.coreFrom as number;
    assert.ok(from > 0 && from < index.count, 'the core is last in the index');
    const core = new Set<number>();
    for (let k = from; k < index.count; k++) core.add(index.getX(k));
    for (const i of core) assert.ok(inPatch(uv.getX(i), uv.getY(i)), `level ${level}: core vertex ${i} is not on the dense patch`);
    // The tufts' reach by height: a cone, widest low and drawn in to the spire, at least 2.2 m out at its widest.
    const tufts: { y: number; r: number }[] = [];
    for (let i = 0; i < position.count; i++) if (!core.has(i)) tufts.push({ y: position.getY(i), r: Math.hypot(position.getX(i), position.getZ(i)) });
    const low = Math.min(...tufts.map(v => v.y)), high = Math.max(...tufts.map(v => v.y));
    const reach = (a: number, b: number) => Math.max(...tufts.filter(v => v.y >= low + a * (high - low) && v.y < low + b * (high - low)).map(v => v.r));
    const [bottom, middle, top] = [reach(0, .33), reach(.33, .66), reach(.66, 1)];
    assert.ok(bottom >= 2.2 && bottom > middle && middle > top * 1.3, `level ${level}: reach ${bottom.toFixed(2)} / ${middle.toFixed(2)} / ${top.toFixed(2)} m`);
    // Solid against the sky: a level sightline through the crown from a quarter to three quarters of the way up, from any
    // side, meets the core (no pole showing between strips of sprays), and the core is wide at mid crown.
    const coreOnly = leaves.clone(); coreOnly.setDrawRange(from, Infinity);
    const mesh = new THREE.Mesh(coreOnly, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const ray = new THREE.Raycaster(), origin = new THREE.Vector3(), toward = new THREE.Vector3();
    let widestAtMiddle = 0;
    for (const f of [.25, .35, .45, .6, .75]) for (let a = 0; a < 16; a++) {
      const angle = a / 16 * Math.PI * 2, y = low + f * (high - low);
      origin.set(Math.cos(angle) * 12, y, Math.sin(angle) * 12); toward.set(-Math.cos(angle), 0, -Math.sin(angle));
      ray.set(origin, toward); ray.far = 12;
      const hit = ray.intersectObject(mesh)[0];
      assert.ok(hit, `level ${level}: a sightline at ${(f * 100).toFixed(0)}% of the crown, ${(angle * 180 / Math.PI).toFixed(0)} deg, misses the core`);
      if (f === .45) widestAtMiddle = Math.max(widestAtMiddle, 12 - hit.distance);
    }
    // The tufts' cards reach a card's width past their branch tips; the core stands under the branches' inner half.
    const there = reach(.4, .5);
    assert.ok(widestAtMiddle > .28 * there, `level ${level}: core ${widestAtMiddle.toFixed(2)} m against the tufts' ${there.toFixed(2)} m`);
  }
});

test('trees: a black pine is flat cloud pads of needles on a crooked trunk leaning out, the same outline at every level (round 27)', () => {
  assert.equal(natureAtlasOf('pine'), 'conifer');
  const cells = [...CONIFER.pads, ...CONIFER.brushes, CONIFER.pinePatch];
  const boxes: THREE.Box3[] = [];
  for (const level of [0, 1, 2] as const) {
    const { bark, leaves } = buildStreetTree('pine', 4409, level), uv = leaves.getAttribute('uv');
    assert.ok(finite(bark) && finite(leaves));
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      assert.ok(cells.some(([u0, v0, u1, v1]) => u >= u0 - 1e-4 && u <= u1 + 1e-4 && v >= v0 - 1e-4 && v <= v1 + 1e-4), `level ${level}: uv ${u}, ${v} off the pine cells`);
    }
    // The pads' solid mass (the lenses of dense needles).
    const position = leaves.getAttribute('position'), [p0, q0, p1, q1] = CONIFER.pinePatch, mass = new THREE.Box3();
    for (let i = 0; i < uv.count; i++) if (uv.getX(i) >= p0 && uv.getX(i) <= p1 && uv.getY(i) >= q0 && uv.getY(i) <= q1) mass.expandByPoint(new THREE.Vector3().fromBufferAttribute(position, i));
    boxes.push(mass);
    // 8-11.5 m tall, its trunk leaning out along +x (over the moat, as the painted pine's).
    assert.ok(leaves.boundingBox!.max.y > 8 && leaves.boundingBox!.max.y < 11.5, `level ${level}: top ${leaves.boundingBox!.max.y.toFixed(1)} m`);
    let top = -Infinity, topX = 0;
    const p = bark.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getY(i) > top) { top = p.getY(i); topX = p.getX(i); }
    assert.ok(topX > 1, `level ${level}: the trunk's top ${topX.toFixed(2)} m out`);
    const t = triangles(bark) + triangles(leaves);
    assert.ok(t < [2000, 1000, 800][level]!, `level ${level}: ${t} triangles`);
  }
  // The coarser levels keep the nearest level's solid mass where it was.
  for (const box of boxes.slice(1)) for (const k of ['min', 'max'] as const)
    assert.ok(box[k].distanceTo(boxes[0]![k]) < .45, `the pads' mass moves ${box[k].distanceTo(boxes[0]![k]).toFixed(2)} m`);
  // A pruned pine's trunk stands bare below its pads; from the road, level sightlines through the crown meet the pads'
  // solid mass (the lens of dense needles, not only thin cards).
  const near = buildStreetTree('pine', 4409, 0).leaves, lowest = boxes[0]!.min.y;
  assert.ok(lowest > 2, `the lowest pad from ${lowest.toFixed(1)} m`);
  const mesh = new THREE.Mesh(near, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster();
  let hits = 0, solid = 0;
  const uv = near.getAttribute('uv'), [p0, q0, p1, q1] = CONIFER.pinePatch;
  for (let y = lowest; y < boxes[0]!.max.y; y += .2) for (const z of [-1, 0, 1]) {
    ray.set(new THREE.Vector3(-20, y, z), new THREE.Vector3(1, 0, 0));
    const found = ray.intersectObject(mesh);
    if (found.length) hits++;
    if (found.some(hit => { const u = uv.getX(hit.face!.a), v = uv.getY(hit.face!.a); return u >= p0 && u <= p1 && v >= q0 && v <= q1; })) solid++;
  }
  assert.ok(hits > 20 && solid > hits * .4, `${hits} sightlines meet the pads, ${solid} their solid mass`);
});

test('trees: dry leaves are rough (no pale sky sheen on red maples) and the autumn maples keep their own colour (round 27)', () => {
  setPicture('real');
  for (const atlas of ['street', 'mountain', 'conifer'] as const) assert.ok(natureMaterials(atlas).foliage.roughness >= .84, `${atlas} leaves`);
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader, defines: {} as Record<string, string> };
  natureMaterials('mountain').foliage.onBeforeCompile(shader as never, undefined as never);
  assert.ok('NATURE_MAPLES' in shader.defines, 'the mountain atlas marks its maple row');
  const camera = new THREE.PerspectiveCamera();
  updateRealNature(1, camera, [], new THREE.Color(1, 1, 1), 0, 0);
  assert.equal(natureUniforms.natureMapleColour.value, 1, 'the maples as photographed');
  assert.ok(natureUniforms.natureLeafColour.value < .9, 'other leaves a little greyer');
  setPicture('pixel');
});

test('trees: the mountain atlas\'s tree cards fade to a ragged edge (no straight card edge at a silhouette); street cards do not', () => {
  setPicture('real');
  const compile = (material: THREE.Material) => {
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader, defines: {} };
    material.onBeforeCompile(shader as never, undefined as never);
    return shader.fragmentShader;
  };
  const mountain = natureMaterials('mountain'), street = natureMaterials('street');
  for (const fragment of [compile(mountain.foliage), compile(mountain.depth)]) {
    // The photograph's own texel (the same in the colour and shadow passes) for the ragged line; off with `cardEdge` 0.
    assert.match(fragment, /if \(vMapUv\.y > \.25 && natureEdge > \.17 && natureCardEdge > 0\.\) \{[\s\S]*sampledDiffuseColor\.rgb[\s\S]*natureAlpha \*= 1\. - natureCardEdge \* smoothstep\(\.4, 1\., natureEdge/);
    assert.match(fragment, /natureDrop = natureAlpha < natureCut;/);
  }
  assert.doesNotMatch(compile(street.foliage), /natureEdge/);
  setPicture('pixel');
});

test('terrain: the real picture draws the banks\' leaf carpet at true size, the other pictures as painted', async () => {
  const terrain = await readFile(new URL('../src/game/three/terrain.ts', import.meta.url), 'utf8');
  const litter = terrain.slice(terrain.indexOf('const AUTUMN_LITTER = /* glsl */ `') + 34, terrain.indexOf('`;', terrain.indexOf('const AUTUMN_LITTER')));
  const real = realLeafCarpet(litter);
  assert.match(real, /float size = \.085;/);
  assert.match(real, /log2\(max\(footprint, 1e-4\) \/ \.0023\)\), level = 0\./);
  assert.doesNotMatch(real, /exp2\(level\)/);
  assert.match(terrain, /if \(autumn > 0 && real\) shader\.fragmentShader = realLeafCarpet\(shader\.fragmentShader\);/);
  // Each swap must find its line once in the whole terrain shader.
  assert.throws(() => realLeafCarpet(litter + litter), /carpet changed/);
  assert.throws(() => realLeafCarpet('float size = 1.;'), /carpet changed/);
});

test('trees: a hillside of forest maples is red, orange and gold tree by tree, not one crimson (round 27)', async () => {
  // forest-mass.ts's autumn broadleaf tints, as it sets them (linear).
  const source = await readFile(new URL('../src/game/three/forest-mass.ts', import.meta.url), 'utf8');
  const autumn = /autumn: \{ broad: \[([^\]]+)\]/.exec(source)![1]!.match(/#[0-9a-f]{6}/g)!;
  const shifts = autumn.map(hex => { const c = new THREE.Color(hex); return forestTintShift(c.r, c.g); });
  assert.deepEqual([...new Set(shifts)].sort(), [0, 1, 2, 3], `${shifts.join(',')}: crimson, scarlet, orange and gold trees`);
  // Round 27 pass 3: the dark tints (russet, olive) read orange and gold, not mud.
  for (const hex of autumn) { const c = new THREE.Color(hex); if (Math.max(c.r, c.g) < .25) assert.ok(forestTintShift(c.r, c.g) >= 2, `${hex} lifted`); }
  // The forest's broadleaf templates take the tinted crown material; the sugi keep their own.
  for (const [i, t] of realForestTemplates().entries()) {
    const sugi = i >= 3 && i < 6;
    assert.equal(t.materials.foliage === natureForestFoliage('mountain'), !sugi);
    if (!sugi) assert.match(t.materials.foliage.customProgramCacheKey(), /-forest/);
  }
  assert.notEqual(natureForestFoliage('mountain'), natureMaterials('mountain').foliage, 'the street maples keep the plain one');
});

test('trees: on an autumn route the street ginkgo and zelkova turn, in summer they keep their green (round 27)', () => {
  const camera = new THREE.PerspectiveCamera();
  decorateRealFarAutumn(new THREE.Group(), 1);
  updateRealNature(3, camera, [], new THREE.Color(1, 1, 1), 0, 0);
  assert.ok(natureUniforms.natureStreetAutumn.value > .8, 'turned');
  decorateRealFarAutumn(new THREE.Group(), 0);
  updateRealNature(3, camera, [], new THREE.Color(1, 1, 1), 0, 0);
  assert.equal(natureUniforms.natureStreetAutumn.value, 0, 'summer green');
  // The street atlas's crowns take the turn (its own define); the mountain maples do not.
  const compile = (atlas: 'street' | 'mountain') => {
    const shader = { uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms), vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader, defines: {} as Record<string, string> } as unknown as THREE.WebGLProgramParametersWithUniforms;
    natureMaterials(atlas).foliage.onBeforeCompile(shader, null as unknown as THREE.WebGLRenderer);
    return shader as unknown as { defines: Record<string, string>; fragmentShader: string };
  };
  const street = compile('street'), mountain = compile('mountain');
  assert.ok('NATURE_STREET' in street.defines && street.fragmentShader.includes('natureStreetAutumn'));
  assert.ok(!('NATURE_STREET' in mountain.defines));
});

test('trees: the street zelkova, ginkgo and plane carry real crown mass, lit from below at night (round 27 pass 3)', () => {
  for (const [species, cards, width] of [['keyaki', 1100, 10.4], ['ginkgo', 1000, 7.4], ['plane', 1000, 10]] as const) {
    const { leaves } = buildStreetTree(species, 3, 0);
    leaves.computeBoundingBox();
    const box = leaves.boundingBox!, across = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    assert.ok(leaves.index!.count / 3 >= cards, `${species}: ${leaves.index!.count / 3} leaf triangles`);
    assert.ok(across >= width, `${species}: ${across.toFixed(1)} m across`);
  }
  // The light from the street below follows the lamps' level (none by day or at golden hour) and the option.
  const camera = new THREE.PerspectiveCamera();
  updateRealNature(3, camera, [], new THREE.Color(1, .6, .3), .8, 0);
  assert.equal(natureUniforms.natureUnder.value, natureOptions.streetUnderLight);
  assert.ok(natureUniforms.natureLampLevel.value > 0);
  const shader = { uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms), vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader, defines: {} as Record<string, string> } as unknown as THREE.WebGLProgramParametersWithUniforms;
  natureMaterials('street').foliage.onBeforeCompile(shader, null as unknown as THREE.WebGLRenderer);
  assert.match(shader.vertexShader, /#ifdef NATURE_STREET[\s\S]*natureUnder \* natureLampLevel[\s\S]*#endif/);
  assert.ok('natureUnder' in shader.uniforms);
});

test('wet street foliage and bark read the current night drive even when the route changes after tree placement', t => {
  const frame = { route: realFrame.route, courseStyle: realFrame.courseStyle };
  const light = { wet: realLight.wet, rain: realLight.rain, night: realLight.night };
  t.after(() => { Object.assign(realFrame, frame); Object.assign(realLight, light); });
  const { foliage, bark } = natureMaterials('street');
  const compile = (material: THREE.MeshStandardMaterial) => {
    const shader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms), defines: {},
      vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    } as unknown as THREE.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, null as unknown as THREE.WebGLRenderer);
    assert.equal(shader.uniforms.natureWetAvenue, natureUniforms.natureWetAvenue);
    return shader;
  };
  const leaf = compile(foliage), trunk = compile(bark);
  const wet = () => leaf.uniforms.natureWetAvenue!.value;
  Object.assign(realFrame, { route: undefined, courseStyle: 1 });
  Object.assign(realLight, { wet: 1, rain: 0, night: 1 });
  assert.equal(wet(), 1);
  realLight.wet = 0;
  assert.equal(wet(), 0);
  realLight.rain = .5;
  assert.ok(wet() > 0 && wet() < 1);
  realLight.night = .3;
  assert.equal(wet(), 0);
  Object.assign(realLight, { rain: 1, night: 1 });
  realFrame.courseStyle = 0;
  assert.equal(wet(), 0);
  Object.assign(realFrame, { route: 'tokyo-1986', courseStyle: undefined });
  assert.equal(wet(), 1);
  assert.equal(trunk.uniforms.natureWetAvenue!.value, 1);
  realFrame.route = 'kyoto-1986';
  assert.equal(wet(), 0);
  assert.equal(trunk.uniforms.natureWetAvenue!.value, 0);
});

test('trees: the sugi pays its way (round 27 pass 2): a lighter middle level, and its core thins away close to the eye', () => {
  const tufts = (level: 0 | 1 | 2) => buildStreetTree('sugi', 7, level).leaves.index!.count / 3;
  // The core is 280, 128 and 72 triangles; the middle level's tufts at most a third of the near level's.
  assert.ok(tufts(1) - 128 <= (tufts(0) - 280) / 3, `${tufts(0)} near, ${tufts(1)} mid`);
  const shader = { uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms), vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader, defines: {} as Record<string, string> } as unknown as THREE.WebGLProgramParametersWithUniforms;
  natureMaterials('conifer').foliage.onBeforeCompile(shader, null as unknown as THREE.WebGLRenderer);
  // Within 14 m the core's cutoff rises (gone at 6 m); the shadow program keeps it.
  assert.match((shader as unknown as { fragmentShader: string }).fragmentShader, /natureCut = mix\(1\.01, natureCut, smoothstep\(6\., 14\., length\(vViewPosition\)\)\)/);
});

test('trees: the forest\'s close maples carry half the street maple\'s cards, larger, for the same cover (round 27 pass 2)', () => {
  const street = buildStreetTree('maple', 7, 0).leaves, forest = realForestTemplates()[6]!.leaves;
  const cards = (g: THREE.BufferGeometry) => g.index!.count / 6;
  assert.ok(cards(forest) < cards(street) * .6, `${cards(forest)} against ${cards(street)} cards`);
  // The same crown: its leaves reach as far.
  street.computeBoundingBox(); forest.computeBoundingBox();
  const width = (g: THREE.BufferGeometry) => g.boundingBox!.max.x - g.boundingBox!.min.x;
  assert.ok(Math.abs(width(forest) - width(street)) < width(street) * .2);
});

test('trees: an atlas that never settles stops holding readiness after its timeout, settles once, and holds only real worlds (review, round 27)', async () => {
  const trees = await import('../src/game/three/real/nature-trees');
  const track = (trees as unknown as { trackNatureLoad?: (timeout?: number) => () => void }).trackNatureLoad;
  assert.equal(typeof track, 'function', 'loads are tracked with a timeout');
  const idle = trees.realNatureTexturesLoading();
  const a = track!(5000), b = track!(5000);
  assert.ok(trees.realNatureTexturesLoading());
  a(); a();
  assert.ok(trees.realNatureTexturesLoading(), 'settling one load twice leaves the other loading');
  b();
  assert.equal(trees.realNatureTexturesLoading(), idle);
  track!(15);
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(trees.realNatureTexturesLoading(), idle, 'a load that never answers settles at its timeout');
  // The worlds wait for the atlases in the real picture only.
  const world = await readFile(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.match(world, /\(!this\.realPicture \|\| !realNatureTexturesLoading\(\)\)/);
});

test('trees: the palace moat\'s curb trees are the sunrise repaint\'s broad spreading broadleaf, at its scale (round 27, fourth pass)', async () => {
  const { createRealForestTree, MOAT_CURB_SCALE, setRealMoatCurbTree, setStreetSpecies } = await import('../src/game/three/real/nature-trees');
  const tree = createRealForestTree(7);
  setStreetSpecies(tree, 'sugi');
  tree.scale.setScalar(.9);
  setRealMoatCurbTree(tree, 2);
  const shown = tree.children.filter(child => child.userData.streetSpecies && child.visible);
  assert.deepEqual(shown.map(child => child.userData.streetSpecies), ['oak']);
  assert.ok(tree.scale.x >= MOAT_CURB_SCALE && MOAT_CURB_SCALE >= 1.8, `scale ${tree.scale.x}`);
  // Aizu's castle moat in autumn: turned maples.
  setRealMoatCurbTree(tree, 0, true);
  assert.deepEqual(tree.children.filter(child => child.userData.streetSpecies && child.visible).map(child => child.userData.streetSpecies), ['maple']);
  const world = await readFile(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.match(world, /if \(isRealPicture\(\) && !far && open\.district === 'moat'\) setRealMoatCurbTree\(tree, variant, this\.momiji && !course\.storySummer\);/);
});

test('trees (fifth pass): Kyoto\'s town pavements keep the kerb row in the real picture, zelkova in azalea strips', async () => {
  const { realKerbRow } = await import('../src/game/three/real/nature-trees');
  assert.equal(realKerbRow('kyoto-1986', 'nikko'), true, 'Gion and Shijo');
  assert.equal(realKerbRow('kyoto-1986', 'office'), true);
  assert.equal(realKerbRow('kyoto-1986', 'moat'), false, 'not on the canal side');
  assert.equal(realKerbRow('tokyo-1986', 'office'), false, 'only the routes asked for');
  assert.equal(realKerbRow(undefined, 'town'), false);
  const world = await readFile(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  assert.match(world, /const kerb = district === 'kanda' \|\| \(isRealPicture\(\) && realKerbRow\(typeof course\.key === 'number' \? undefined : \(course\.key as CompiledStreetTrack\)\.id, district\)\);/);
});

test('trees (fifth pass): twigs are drawn at least a world pixel across, the finest tips go, not dashes (FRAME\'s trace)', async () => {
  const { barkThin } = await import('../src/game/three/real/nature-trees');
  const { realThinWire } = await import('../src/game/three/real/thin-wires');
  const { bark } = buildStreetTree('keyaki', 3, 0);
  const radius = bark.getAttribute('natureBarkRadius'), position = bark.getAttribute('position'), normal = bark.getAttribute('normal');
  assert.ok(radius, 'each bark vertex knows its limb\'s radius');
  assert.equal(radius.count, position.count);
  let least = Infinity, most = 0, onAxis = 0, pairs = 0;
  for (let i = 0; i < radius.count; i++) {
    const r = radius.getX(i), share = radius.getY(i);
    least = Math.min(least, r); most = Math.max(most, r);
    assert.ok(share >= .5 - 1e-6 && share < 1, 'the polygon\'s inscribed share, cos(pi / sides)');
    // Less its normal times its radius, a vertex lies on its limb's axis: the same point as the ring's next vertex.
    if (i + 1 < radius.count && Math.abs(radius.getX(i + 1) - r) < 1e-9) {
      pairs++;
      const ax = position.getX(i) - normal.getX(i) * r, bx = position.getX(i + 1) - normal.getX(i + 1) * r;
      const ay = position.getY(i) - normal.getY(i) * r, by = position.getY(i + 1) - normal.getY(i + 1) * r;
      if (Math.hypot(ax - bx, ay - by) < 1e-4) onAxis++;
    }
  }
  assert.ok(least < .03 && most > .2, `twigs and a trunk (${least}, ${most})`);
  assert.ok(onAxis === pairs && pairs > radius.count * .6, `the radius is the one the vertex was built at (${onAxis} of ${pairs})`);
  // The bark program widens what falls under a pixel before the wind moves it, at the world target's height.
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader, defines: {} as Record<string, string> };
  natureMaterials('street').bark.onBeforeCompile(shader as never, undefined as never);
  assert.match(shader.vertexShader, /attribute vec2 natureBarkRadius;/);
  const grow = shader.vertexShader.indexOf('natureBarkPixels * smoothstep(natureBarkCut'), wind = shader.vertexShader.indexOf('natureWind');
  assert.ok(grow > shader.vertexShader.indexOf('#include <begin_vertex>') && grow < shader.vertexShader.lastIndexOf('natureWind') && wind > 0);
  assert.equal(shader.uniforms.soraWireHeight, realThinWire.height);
  assert.equal(shader.uniforms.natureBarkPixels, barkThin.pixels);
  // The live switch: 0 draws every limb as modelled.
  natureOptions.twigPixels = 0;
  updateRealNature(0, new THREE.PerspectiveCamera(), [], new THREE.Color(), 0, 0);
  assert.equal(barkThin.pixels.value, 0);
  natureOptions.twigPixels = 1;
  updateRealNature(0, new THREE.PerspectiveCamera(), [], new THREE.Color(), 0, 0);
  assert.equal(barkThin.pixels.value, 1);
});
