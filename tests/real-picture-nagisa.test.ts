import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { PORTRAIT_BIT } from '../src/game/three/period-city/hitomi';
import { GROOM_BIT } from '../src/game/three/period-city/nagisa';
import { SPRITE_LADDER_ROWS } from '../src/game/three/period-city/street-sprites';
import { StreetWalkers } from '../src/game/three/period-city/walkers';

async function readModel(path: string) {
  const bytes = await readFile(new URL('../public/assets/models/' + path + '.glb', import.meta.url));
  return decodeModel(new Uint8Array(bytes).buffer);
}
const portrait = () => readModel('hitomi/face');
const salon = () => readModel('nagisa/groom');

test('five Nagisa haircuts and the auricles are independent surfaces with their own shading', async t => {
  const model = await salon();
  t.after(() => model.dispose());
  const p = model.getAttribute('position'), tag = model.getAttribute('_finish');
  const uv = model.getAttribute('_surface'), index = model.index!;
  const region = Array.from({ length: 6 }, () => new THREE.Box3());
  const counts = new Uint32Array(6), contacts = new Uint32Array(6);
  for (let i = 0; i < p.count; i++) {
    const id = tag.getX(i);
    assert.ok(Number.isInteger(id) && id >= 0 && id < region.length);
    counts[id] = counts[id]! + 1;
    assert.ok(tag.getY(i) >= 0 && tag.getY(i) <= 1);
    if (tag.getY(i) > .12) contacts[id] = contacts[id]! + 1;
    region[id]!.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
    assert.ok(Number.isFinite(uv.getX(i) + uv.getY(i) + uv.getZ(i)));
  }
  for (let i = 0; i < index.count; i += 3) {
    const a = tag.getX(index.getX(i));
    assert.equal(a, tag.getX(index.getX(i + 1)));
    assert.equal(a, tag.getX(index.getX(i + 2)));
  }
  assert.ok(contacts.every(count => count > 24));
  assert.ok(counts.slice(0, 5).every(count => count > 3300));
  assert.ok(counts[5]! >= 1100 && region[5]!.min.x < -.09 && region[5]!.max.x > .09);
  // The canal sits in front of the bowl, with the tragus rising ahead
  // of it and the antihelix climbing behind it. Check both ears.
  for (const side of [-1, 1]) {
    const outer = (u: number, v: number) => {
      let reach = -Infinity;
      for (let i = 0; i < p.count; i++) {
        if (tag.getX(i) !== 5 || p.getX(i) * side < 0) continue;
        if (Math.abs(uv.getX(i) - u) < .043 && Math.abs(uv.getY(i) - v) < .043) reach = Math.max(reach, uv.getZ(i));
      }
      assert.ok(Number.isFinite(reach));
      return reach;
    };
    const canal = outer(.57, .57);
    assert.ok(outer(.716, .573) > canal + .19);
    assert.ok(outer(.31, .518) > canal + .16);
    // Two branches of the antihelix cradle a recessed triangular fossa.
    const fossa = outer(.525, .25);
    assert.ok(outer(.408, .25) > fossa + .14);
    assert.ok(outer(.5, .35) > fossa + .10);
  }
  assert.ok(region[2]!.min.y < -.19 && region[0]!.min.y > -.15, 'pageboy covers the nape');
  // At the centre of the short cuts the rolled hem should follow the
  // neck, whose back is about 36 mm behind the eye-line origin.
  for (const cut of [0, 1, 4]) {
    const nape: number[] = [];
    for (let i = 0; i < p.count; i++) {
      if (tag.getX(i) === cut && uv.getZ(i) === 0 && uv.getY(i) > .96
          && p.getZ(i) < -.018 && Math.abs(p.getX(i)) < .028) nape.push(p.getZ(i));
    }
    assert.ok(nape.length >= 16);
    assert.ok(Math.max(...nape) > -.038, 'the hem meets the neck');
    assert.ok(Math.min(...nape) > -.063, 'the rim tapers under the skull');
  }
  assert.ok(region[3]!.min.z < -.16 && region[1]!.min.z > -.13, 'chignon sits behind the coiled sweep');
});

test('the foundation retains fine ends under the replacement waves at close range', async t => {
  const model = await salon();
  t.after(() => model.dispose());
  const p = model.getAttribute('position'), tag = model.getAttribute('_finish');
  const uv = model.getAttribute('_surface'), index = model.index!;
  const degree = new Uint16Array(p.count);
  for (let k = 0; k < index.count; k++) {
    const vertex = index.getX(k);
    degree[vertex] = degree[vertex]! + 1;
  }
  for (let cut = 0; cut < 5; cut++) {
    let left = 0, right = 0, brow = 0, nape = 0, crown = 0;
    for (let i = 0; i < p.count; i++) {
      if (tag.getX(i) !== cut || uv.getZ(i) !== 0 || degree[i] !== 1) continue;
      // High anchors of the paired arcs and exposed tips at the hairline.
      if (uv.getY(i) < .32 && p.getY(i) > .044) crown++;
      if (uv.getY(i) !== 1) continue;
      const x = p.getX(i), y = p.getY(i) + 1.578, z = p.getZ(i);
      if (z > .082 && Math.abs(x) < .061) {
        assert.ok(y > 1.602, 'short hairs clear the eyes');
        brow++;
      }
      if (Math.abs(x) > .062 && z > -.012 && z < .075) {
        if (x < 0) left++;
        else right++;
      }
      if (z < -.012 && y < 1.589) nape++;
    }
    assert.ok(crown >= 12, 'raised locks remain with the foundation of cut ' + cut);
    assert.ok(left >= 6 && right >= 6 && brow >= 9 && nape >= 12, 'fine ends on cut ' + cut);
  }
});

function street(names: string[]) {
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), names.length);
  const channel = () => new THREE.InstancedBufferAttribute(new Float32Array(names.length * 4), 4);
  const a = channel(), b = channel();
  names.forEach((name, i) => {
    const row = SPRITE_LADDER_ROWS.findIndex(r => r.name === name);
    assert.ok(row >= 0);
    a.setXYZW(i, row, 0, 0, .2);
    b.setXYZW(i, .31, .73, 1, 8191 - i);
  });
  return {
    update: (walkers: StreetWalkers, x: number) => walkers.update(cards, a, b, { x, z: 0 }, 1, 1),
    dispose: () => { cards.geometry.dispose(); cards.material.dispose(); cards.dispose(); },
  };
}

function dye(batch: THREE.BatchedMesh, slot: number) {
  const pose = new THREE.Vector4();
  batch.getColorAt(slot, pose);
  return pose.w;
}

test('Nagisa follows Hitomi on both sides of its distance transition and preserves the clothing bits', async t => {
  const names = ['fan-cheer', 'denim', 'rider-housewife', 'yukata-woman', 'old-man', 'trench', 'umbrella-woman'];
  const view = street(names);
  t.after(view.dispose);
  const walkers = new StreetWalkers(names.length, undefined, null, portrait, null, salon);
  const body = walkers.mesh;
  await walkers.ready;
  view.update(walkers, 0);
  const hair = body.getObjectByName('Nagisa / salon') as THREE.BatchedMesh;
  const face = body.getObjectByName('Hitomi / street portraits') as THREE.BatchedMesh;
  assert.ok(hair?.isBatchedMesh && face?.isBatchedMesh);
  assert.equal(hair.instanceCount, names.length);
  assert.equal(hair.customDepthMaterial, body.customDepthMaterial);
  assert.equal(hair.material, body.material);
  assert.ok(hair.geometry.index!.array instanceof Uint16Array);
  const cloth = hair.geometry.getAttribute('garment');
  for (let i = 0; i < names.length; i++) {
    const range = hair.getGeometryRangeAt(hair.getGeometryIdAt(i))!;
    assert.ok(range.vertexCount > 4100);
    assert.equal(cloth.getX(range.vertexStart), i === 2 ? 7 : 0);
    assert.equal(cloth.getZ(range.vertexStart), i === 0 ? 2 : 0);
    assert.deepEqual(hair.getMatrixAt(i, new THREE.Matrix4()), face.getMatrixAt(i, new THREE.Matrix4()));
    assert.equal(dye(body, i), 8191 - i + PORTRAIT_BIT + GROOM_BIT);
    assert.equal(dye(face, i), 8191 - i + GROOM_BIT, 'hide Hane locks on the close face');
    assert.equal(dye(hair, i), 8191 - i);
  }
  view.update(walkers, 19);
  assert.equal(hair.getVisibleAt(0), true);
  assert.equal(face.getVisibleAt(0), true);
  assert.equal(dye(face, 0), 8191 + GROOM_BIT, 'keep the haircut through the full portrait range');
  assert.equal(dye(body, 0), 8191 + PORTRAIT_BIT + GROOM_BIT);
  view.update(walkers, 32);
  assert.equal(hair.getVisibleAt(0), false);
  assert.equal(face.getVisibleAt(0), false);
  assert.equal(dye(body, 0), 8191);
  view.update(walkers, 0);
  assert.equal(hair.getVisibleAt(0), true);
  walkers.clear();
  assert.equal(hair.getVisibleAt(0), false);
  body.dispose();
  assert.equal(hair.parent, null);
});

test('the close draw preserves each supporter shadow, cavity and lash through float32 storage', async t => {
  const view = street(['fan-cheer']);
  t.after(view.dispose);
  const raw = await portrait();
  t.after(() => raw.dispose());
  const walkers = new StreetWalkers(1, undefined, null, async () => raw.clone(), null, salon);
  t.after(() => walkers.mesh.dispose());
  await walkers.ready;
  view.update(walkers, 0);
  const batch = walkers.mesh.getObjectByName('Hitomi / street portraits') as THREE.BatchedMesh;
  const start = batch.getGeometryRangeAt(batch.getGeometryIdAt(0))!.vertexStart;
  const cloth = batch.geometry.getAttribute('garment');
  const shade = raw.getAttribute('_surface'), motion = raw.getAttribute('_finish');
  let lashes = 0;
  for (let i = 0; i < motion.count; i++) {
    const packed = cloth.getY(start + i);
    if (motion.getZ(i) < 0) {
      assert.equal(packed, 0);
      lashes++;
      continue;
    }
    // Same arithmetic as the vertex shader. Each cut must survive even
    // at vertices with a large cavity value in the most significant bits.
    assert.ok(packed <= -1 && packed >= -16777216);
    const samples = -1 - packed;
    assert.equal(samples % 64, shade.getX(i) % 64);
    assert.equal(Math.floor(samples / 64) % 64, shade.getY(i) % 64);
    assert.equal(Math.floor(samples / 4096) % 64, Math.floor(shade.getX(i) / 64));
    assert.equal(Math.floor(samples / 262144), Math.round(63 * motion.getZ(i)));
  }
  assert.ok(lashes > 400);
});

test('unavailable Nagisa data leaves the original hair on the moving portrait', async t => {
  const warning = t.mock.method(console, 'warn', () => undefined);
  const walkers = new StreetWalkers(1, undefined, null, portrait, null, async () => new THREE.BufferGeometry());
  t.after(() => walkers.mesh.dispose());
  const view = street(['fan-cheer']);
  t.after(view.dispose);
  await walkers.ready;
  view.update(walkers, 0);
  assert.equal(warning.mock.callCount(), 1);
  assert.equal(dye(walkers.mesh, 0), PORTRAIT_BIT + 8191);
  assert.equal(walkers.mesh.getObjectByName('Nagisa / salon'), undefined);
  const fallback = walkers.mesh.getObjectByName('Hitomi / street portraits') as THREE.BatchedMesh;
  assert.equal(dye(fallback, 0), 8191, 'the Hane ribbons remain visible when the asset is missing');
});
