import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { PORTRAIT_BIT } from '../src/game/three/period-city/hitomi';
import { GROOM_BIT } from '../src/game/three/period-city/nagisa';
import { SPRITE_LADDER_ROWS } from '../src/game/three/period-city/street-sprites';
import { finishWalkers } from '../src/game/three/real/walker-finish';
import { StreetWalkers } from '../src/game/three/period-city/walkers';

const model = (path: string) => async () => {
  const bytes = await readFile(new URL('../public/assets/models/' + path + '.glb', import.meta.url));
  return decodeModel(new Uint8Array(bytes).buffer);
};
const portrait = model('hitomi/face'), salon = model('nagisa/groom'), fibres = model('kinu/filaments');

test('Kinu has separate tapered fibres on each cut, both brows of every portrait and both lids', async t => {
  const hair = await fibres();
  t.after(() => hair.dispose());
  const p = hair.getAttribute('position'), uv = hair.getAttribute('_surface');
  const tag = hair.getAttribute('_finish'), index = hair.index!;
  const banks = Array.from({ length: 22 }, () => ({
    left: 0, right: 0, tips: 0, waves: 0, wisps: 0, bounds: new THREE.Box3(), travel: new THREE.Vector2(),
    shoulders: 0, crests: 0, forehead: 0, temple: 0, crown: 0, nape: 0,
    leftNape: 0, rightNape: 0,
  }));
  // Measure three or more separate ends on either side of the neck.
  // A long wisp in the middle can otherwise disguise a blunt edge.
  const neckDrop = [.085, .07, .166, .04, .065];
  const point = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const id = tag.getX(i), bank = banks[id];
    assert.ok(bank && uv.getY(i) >= 0 && uv.getY(i) <= 1);
    point.fromBufferAttribute(p, i);
    bank.bounds.expandByPoint(point);
    if (tag.getZ(i) !== 0) {
      assert.ok(id < 5 && (tag.getZ(i) === 1 || tag.getZ(i) === 2));
      if (uv.getY(i) === 1) {
        if (tag.getZ(i) === 1) {
          bank.waves++;
          // Measure the exported tips. The receding silver cut
          // leaves most of the forehead uncovered.
          if (point.z > .075 && Math.abs(point.x) < .056 && point.y < .054) {
            assert.ok(point.y > .021, 'broad ends clear the moving lids');
            bank.forehead++;
          }
          if (Math.abs(point.x) > .06 && point.z > .03 && point.y < .035) bank.temple++;
          if (point.y > .056) bank.crown++;
          if (point.z < -.025 && point.y < -.02) {
            bank.nape++;
            if (point.y < -neckDrop[id]!) {
              if (point.x < -.016) bank.leftNape++;
              if (point.x > .016) bank.rightNape++;
            }
          }
        } else bank.wisps++;
      } else if (tag.getZ(i) === 1 && uv.getY(i) > 0) {
        if (uv.getZ(i) === 0) bank.crests++;
        if (Math.abs(uv.getZ(i)) === .375) bank.shoulders++;
      }
      continue;
    }
    if (uv.getY(i) === 0) {
      if (point.x < 0) bank.left++;
      else bank.right++;
    }
    if (uv.getY(i) === 1) bank.tips++;
    bank.travel.x = Math.min(bank.travel.x, tag.getY(i));
    bank.travel.y = Math.max(bank.travel.y, tag.getY(i));
    if (id < 5 && Math.abs(point.x) < .053 && point.z > .05) {
      assert.ok(point.y > .020, 'the fringe must clear the eyes');
    }
  }
  banks.forEach(({ left, right, tips, bounds, travel }, id) => {
    assert.equal(left + right, tips);
    if (id < 5) {
      const bank = banks[id]!;
      const templeRolls = [18,16,32,12,14][id]!;
      assert.equal(bank.waves, 54 + 40 + templeRolls, 'the comb, outer sections and layered temples');
      assert.ok(bank.forehead >= (id === 4 ? 1 : 9) && bank.temple >= 8);
      assert.ok(bank.crown >= 4 && bank.nape >= (id === 3 ? 16 : 28));
      assert.ok(bank.leftNape >= 3 && bank.rightNape >= 3, 'graduated locks on both sides of the nape');
      assert.equal(banks[id]!.wisps, 64);
      assert.ok(bank.crests > bank.waves);
      assert.equal(banks[id]!.shoulders, 2 * banks[id]!.crests, 'each crest has a shoulder on either side');
      assert.ok(left + right >= 1600 && bounds.max.y > .12);
      assert.equal(travel.length(), 0);
    } else {
      assert.ok(left >= 70 && right >= 70 && bounds.min.z > .08);
      if (id < 21) assert.ok(bounds.min.y > .007 && bounds.max.y < .034);
      else assert.ok(travel.x < -.01 && travel.y > .001, 'upper and lower lashes move towards each other');
    }
  });
  assert.ok(banks[2]!.bounds.min.y < -.19 && banks[3]!.bounds.min.z < -.16);
  // A strip triangle has one edge across the shaft at a common length.
  // Measure the compressed geometry to catch welded or over-wide hairs.
  const opposite = new THREE.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    assert.equal(tag.getX(a), tag.getX(b));
    assert.equal(tag.getX(a), tag.getX(c));
    assert.equal(tag.getZ(a), tag.getZ(b));
    assert.equal(tag.getZ(b), tag.getZ(c));
    const u = uv.getY(a) === uv.getY(b) ? a : c;
    const v = uv.getY(a) === uv.getY(c) ? a : b;
    assert.equal(uv.getY(u), uv.getY(v));
    const width = point.fromBufferAttribute(p, u).distanceTo(opposite.fromBufferAttribute(p, v));
    assert.ok(width > .00005 && width < (tag.getZ(a) === 1 ? .011 : tag.getZ(a) === 2 ? .0016 : .00045));
  }
});

test('short cuts sit against both temples while the pageboy clears the cheek', async t => {
  const [hair, head] = await Promise.all([fibres(), portrait()]);
  const skin = new THREE.Mesh(head, new THREE.MeshBasicMaterial());
  t.after(() => { hair.dispose(); head.dispose(); skin.material.dispose(); });
  const p = hair.getAttribute('position'), uv = hair.getAttribute('_surface'), tag = hair.getAttribute('_finish');
  const ray = new THREE.Raycaster();
  const banks = Array.from({ length: 10 }, () => ({ tips: 0, fitted: 0 }));
  const layers = [0, 0];
  // Check only the separate, pointed ends in front of the ear. Cast
  // against the decoded cheek so a change in either export is caught.
  for (let i = 0; i < p.count; i++) {
    const cut = tag.getX(i);
    if (cut >= 5 || uv.getY(i) !== 1) continue;
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // The broad front layers turn down beneath the cheekbone. Only
    // the finer hairs should be able to reach forward across the jaw.
    if (cut === 2 && tag.getZ(i) === 1 && y > -.13 && y < -.015 && Math.abs(x) > .055 && z > .02) {
      assert.ok(z < .068, 'no isolated lock against the cheek');
      if (y < -.054) layers[Number(x > 0)]++;
    }
    if (tag.getZ(i) !== 0) continue;
    if (Math.abs(x) <= .055 || y <= -.1 || y >= .031 || z <= .018 || z >= .086) continue;
    const bank = banks[2 * cut + Number(x > 0)]!;
    bank.tips++;
    ray.ray.origin.set(.11 * Math.sign(x), y, z);
    ray.ray.direction.set(-Math.sign(x), 0, 0);
    const hit = ray.intersectObject(skin, false)[0];
    if (!hit) continue;
    const gap = Math.abs(x) - Math.abs(hit.point.x);
    if (gap > .00048 && gap < .00109) bank.fitted++;
  }
  banks.forEach(({ tips, fitted }, i) => {
    assert.ok(tips >= 145, 'fine temple hairs on both sides of every cut');
    const pageboy = Math.floor(i / 2) === 2;
    assert.ok(pageboy ? fitted < 10 : fitted >= 60, 'hair follows the intended cheek clearance');
  });
  assert.ok(layers.every(count => count >= 6), 'layered ends under both ear lobes');
});

// Stature selects both the cut and the atlas portrait. Exercise all three
// supporter casts plus the moving saddle, swept bun and silver temples.
const cast = [
  { name: 'fan-cheer', height: 1, cut: 2, brow: 16, flags: PORTRAIT_BIT },
  { name: 'fan-cheer', height: 1.005, cut: 0, brow: 8, flags: PORTRAIT_BIT },
  { name: 'fan-cheer', height: 1.009, cut: 1, brow: 9, flags: PORTRAIT_BIT },
  { name: 'rider-housewife', height: 1, cut: 2, brow: 17, flags: GROOM_BIT },
  { name: 'yukata-woman', height: 1, cut: 3, brow: 14, flags: 0 },
  { name: 'old-man', height: 1, cut: 4, brow: 12, flags: 0 },
];

function street() {
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), cast.length);
  const channel = () => new THREE.InstancedBufferAttribute(new Float32Array(cast.length * 4), 4);
  const a = channel(), b = channel();
  cast.forEach(({ name, height }, i) => {
    const row = SPRITE_LADDER_ROWS.findIndex(r => r.name === name);
    assert.ok(row >= 0);
    a.setXYZW(i, row, 0, name === 'fan-cheer' ? 0 : 1, .2);
    b.setXYZW(i, .31 * i, .73, height, 8191 - i);
  });
  return {
    cards,
    update: (walkers: StreetWalkers, x: number, eye?: THREE.Vector3) => walkers.update(cards, a, b, { x, z: 0 }, 1, 1, eye),
    dispose: () => { cards.geometry.dispose(); cards.material.dispose(); cards.dispose(); },
  };
}

function pose(mesh: THREE.BatchedMesh, slot: number) {
  const value = new THREE.Vector4();
  mesh.getColorAt(slot, value);
  return value;
}

test('fine hair follows the selected portrait and stance only within nine metres', async t => {
  const view = street(), raw = await fibres();
  t.after(view.dispose);
  t.after(() => raw.dispose());
  const walkers = new StreetWalkers(cast.length, undefined, null, portrait, null, salon, async () => raw.clone());
  const body = walkers.mesh;
  await walkers.ready;
  const hair = body.getObjectByName('Kinu / fine hair') as THREE.BatchedMesh;
  const head = body.getObjectByName('Nagisa / salon') as THREE.BatchedMesh;
  assert.ok(hair?.isBatchedMesh && head?.isBatchedMesh);
  assert.equal(hair.material, body.material);
  assert.equal(hair.customDepthMaterial, body.customDepthMaterial);
  assert.ok(body.castShadow && !head.castShadow && !hair.castShadow);
  assert.ok(hair.receiveShadow && head.receiveShadow);
  const cloth = hair.geometry.getAttribute('garment'), pattern = hair.geometry.getAttribute('pattern');
  // The individual banks fit in 16 bits, but their combined geometry
  // exceeds that limit. Check the high brow and lash indices after rebasing.
  const index = hair.geometry.index!, cursor = new Uint32Array(22);
  for (let id = 0; id < cursor.length; id++) {
    const { vertexStart, vertexCount, indexStart, indexCount } = hair.getGeometryRangeAt(id)!;
    cursor[id] = vertexStart;
    for (let k = indexStart; k < indexStart + indexCount; k++) {
      const vertex = index.getX(k);
      assert.ok(vertex >= vertexStart && vertex < vertexStart + vertexCount);
    }
  }
  const tag = raw.getAttribute('_finish'), axis = hair.geometry.getAttribute('combAxis');
  const original = raw.getAttribute('_surface');
  assert.equal(axis.itemSize,4);
  assert.ok(axis.normalized && axis.array instanceof Int8Array);
  const direction = new THREE.Vector3();
  for (let i = 0; i < tag.count; i++) {
    const id = tag.getX(i), j = cursor[id]!;
    cursor[id] = j + 1;
    assert.equal(cloth.getZ(j), -8);
    // Only paired vertices on the loose hairs get signed widths. Tips,
    // brows, lashes and broad lock centres must stay on their guide.
    if (id < 5 && tag.getZ(i) === 0 && original.getZ(i)!==0) {
      const other = original.getZ(i)<0 ? 1 : -1;
      assert.equal(axis.getW(j),-axis.getW(j+other));
      const radius = Math.abs(original.getX(i)-original.getX(i+other))/7;
      assert.ok(Math.abs(Math.abs(axis.getW(j))*.000225-radius)<.000001);
    } else assert.equal(axis.getW(j),0);
    if (id < 5) {
      const length = direction.fromBufferAttribute(axis, j).length();
      assert.ok(length > .98 && length < 1.02, 'combed direction survives normalisation');
      if (tag.getZ(i) === 1) {
        const lane = Math.abs(original.getZ(i));
        assert.ok(lane === 0 || lane === .375 || lane === 1);
        assert.equal(pattern.getZ(j), 3.75 - lane, 'retain both curved shoulders of the crest');
      } else assert.equal(pattern.getZ(j), tag.getZ(i) === 2 ? 4.75 : 5.75);
    } else assert.equal(pattern.getZ(j), tag.getY(i), 'preserve the fitted blink travel');
  }
  view.update(walkers, 8.99);
  assert.equal(hair.instanceCount, 3 * cast.length);
  const check = (person: number, slot: number) => {
    const { cut, brow, flags } = cast[person]!;
    const expected = pose(head, person);
    assert.equal(expected.w, 8191 - person + PORTRAIT_BIT);
    expected.w += flags - PORTRAIT_BIT;
    for (const [k, id] of [cut, brow, 21].entries()) {
      const i = 3 * slot + k;
      assert.equal(hair.getVisibleAt(i), true);
      assert.equal(hair.getGeometryIdAt(i), id);
      assert.deepEqual(hair.getMatrixAt(i, new THREE.Matrix4()), head.getMatrixAt(person, new THREE.Matrix4()));
      assert.deepEqual(pose(hair, i), expected);
    }
  };
  cast.forEach((_, i) => check(i, i));
  // The underlying salon remains visible. Its first walker now lies
  // outside the fine range, so the next three pieces reuse those slots.
  view.cards.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, 9));
  view.update(walkers, 0);
  assert.equal(head.getVisibleAt(0), true);
  check(1, 0);
  for (let i = hair.instanceCount - 3; i < hair.instanceCount; i++) assert.equal(hair.getVisibleAt(i), false);
  view.update(walkers, 9);
  for (let i = 0; i < hair.instanceCount; i++) assert.equal(hair.getVisibleAt(i), false);
  view.update(walkers, 0);
  check(3, 2);
  // A narrow trackside camera can be on the opposite kerb to the
  // road centre. Select the close detail immediately after the cut.
  view.update(walkers, 27, new THREE.Vector3(0, 1.58, 1));
  check(0, 0);
  check(2, 2);
  view.update(walkers, 0, new THREE.Vector3(0, 42, 0));
  assert.equal(head.getVisibleAt(0), true);
  assert.equal(pose(head, 0).w, 8191, 'aerial view keeps original waves');
  assert.equal(hair.getVisibleAt(0), false);
  view.update(walkers, 0);
  walkers.clear();
  for (let i = 0; i < hair.instanceCount; i++) assert.equal(hair.getVisibleAt(i), false);
  body.dispose();
  assert.equal(hair.parent, null);
});

test('an incomplete filament model leaves the moving face and salon intact', async t => {
  const warning = t.mock.method(console, 'warn', () => undefined);
  const bad = new THREE.BufferGeometry(), released = t.mock.fn();
  bad.addEventListener('dispose', released);
  const walkers = new StreetWalkers(cast.length, undefined, null, portrait, null, salon, async () => bad);
  t.after(() => walkers.mesh.dispose());
  const view = street();
  t.after(view.dispose);
  await walkers.ready;
  view.update(walkers, 0);
  assert.equal(warning.mock.callCount(), 1);
  assert.equal(released.mock.callCount(), 1);
  assert.equal(walkers.mesh.getObjectByName('Kinu / fine hair'), undefined);
  assert.equal(pose(walkers.mesh, 0).w, 8191 + GROOM_BIT + PORTRAIT_BIT);
  const hair = walkers.mesh.getObjectByName('Nagisa / salon') as THREE.BatchedMesh;
  assert.equal(hair.getVisibleAt(0), true);
});

test('the skin relief is linear, repeating and optional in the colour pass', async () => {
  const bytes = await readFile(new URL('../public/assets/models/kinu/dermis.png', import.meta.url));
  assert.equal(bytes.readUInt32BE(16), 768);
  assert.equal(bytes.readUInt32BE(20), 768);
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  finishWalkers(shader);
  const map = shader.uniforms.kinuSkin!.value as THREE.Texture;
  assert.equal(map.colorSpace, THREE.NoColorSpace);
  assert.equal(map.wrapS, THREE.RepeatWrapping);
  assert.equal(map.wrapT, THREE.RepeatWrapping);
  assert.equal(shader.uniforms.kinuReady!.value, 0);
  assert.ok(!shader.vertexShader.includes('kinuSkin'));
  assert.match(shader.fragmentShader, /kinuReady > .5/);
  map.dispose();
});
