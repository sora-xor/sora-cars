import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { contactPaint, distantFitting, gardenFinish, pavement } from '../src/game/three/period-city/kasumi';
import { ShopChunk, shopModelPath } from '../src/game/three/period-city/mise';
import { SikaHerd } from '../src/game/three/period-city/shika';
import { SIKA_BONES, SikaPose } from '../src/game/three/period-city/shika-pose';
import { spriteRow, SPRITE_LAYOUT } from '../src/game/three/period-city/street-sprites';

async function model(name: string) {
  const file = new URL('../public/assets/models/kasumi/' + name + '.glb', import.meta.url);
  return decodeModel(new Uint8Array(await readFile(file)).buffer);
}

test('the five street fittings share the paint format with their distant replacements', async () => {
  for (const name of pavement) {
    assert.equal(shopModelPath(name), 'assets/models/kasumi/' + name + '.glb');
    const g = await model(name), far = distantFitting(name);
    assert.ok((g.index?.count ?? 0) > far.getAttribute('position').count * 10);
    for (const shape of [g, far]) {
      shape.computeBoundingBox();
      assert.ok(Math.abs(shape.boundingBox!.min.y) < .005);
      for (const k of ['normal', 'color', '_finish', '_surface'])
        assert.equal(shape.getAttribute(k).count, shape.getAttribute('position').count, name + ' ' + k);
    }
    assert.ok(Math.abs(g.boundingBox!.max.y - far.boundingBox!.max.y) < .045, name);
    if (name === 'kago') {
      const f = g.getAttribute('_finish');
      let dyed = 0;
      for (let i = 0; i < f.count; i++) if (f.getY(i) < 0) dyed++;
      assert.ok(dyed > 0 && dyed < f.count);
      assert.ok(Math.abs(g.boundingBox!.max.y - .29) < .001);
    }
    g.dispose(); far.dispose();
  }
});

test('the street keeps each fitting at exactly one resolution, including a stack of returnables', async () => {
  const b = new CityMeshBuilder(0, 0), mat = gardenFinish({ value: 0 });
  const shapes = new Map(await Promise.all(pavement.map(async k => [k, await model(k)] as const)));
  const far = new Map(pavement.map(k => [k, distantFitting(k)] as const));
  const contact = contactPaint();
  const chunk = new ShopChunk(b, shapes, mat, mat, undefined, mat, undefined, mat, mat, far, contact);
  const group = new THREE.Group();
  b.mute = true;
  assert.equal(chunk.pillar(0, 0, 0), false);
  b.mute = false;
  assert.equal(chunk.garden(0, 0, 0, true, 1), true);
  assert.equal(chunk.garden(2, 0, 0, false, 2), true);
  assert.equal(chunk.pillar(4, 0, 0), true);
  assert.equal(chunk.shrub(-2, 0, 0, 1, 7), true);
  assert.equal(chunk.cases(-4, 0, new THREE.Color('#e8b830'), 4), true);
  const draw = chunk.finish(group, mat)!;
  const n = (name: string) => (group.getObjectByName(name) as THREE.InstancedMesh).count;
  for (const d of [100, 0, 100, 0]) {
    draw(new THREE.Vector3(0, 1, d));
    for (const key of pavement) {
      const count = key === 'kago' ? 4 : 1;
      assert.equal(n('Shōtengai / ' + key), d ? 0 : count);
      assert.equal(n('Kasumi / distant ' + key), d ? count : 0);
    }
  }
  const shadow = group.getObjectByName('Kasumi / contact shadows') as THREE.Mesh;
  assert.equal(shadow.geometry.index?.count, 5 * 6, 'only the bottom case meets the pavement');
  shadow.geometry.dispose(); contact.dispose();
  const cases = group.getObjectByName('Shōtengai / kago') as THREE.InstancedMesh;
  const m = new THREE.Matrix4();
  for (let i = 0; i < 4; i++) {
    cases.getMatrixAt(i, m);
    assert.ok(Math.abs(m.elements[13] - .29*i) < .0001);
    assert.ok((i%2 ? -1 : 1)*m.elements[0] > .99);
  }
  for (const shape of [...shapes.values(), ...far.values()]) shape.dispose();
  mat.dispose();
});

test('the Nara rig preserves hoof contact and muzzle clearance across all five actions', async () => {
  const g = await model('shika'), rig = new SikaPose();
  const p = g.getAttribute('position'), w = g.getAttribute('_finish'), s = g.getAttribute('_surface');
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const joints = new Set<number>();
  for (let i = 0; i < p.count; i++) {
    joints.add(w.getX(i)); joints.add(w.getY(i));
    assert.ok(w.getZ(i) >= 0 && w.getZ(i) <= 1);
  }
  assert.deepEqual([...joints].sort((a, b) => a-b), Array.from({ length: SIKA_BONES }, (_, i) => i));
  for (const action of [0, 1, 2, 3, 4]) for (let frame = 0; frame < 16; frame++) {
    rig.pose(action, true, .19, frame*.087, .91);
    let min = Infinity, nose = Infinity;
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i); b.copy(a);
      a.applyMatrix4(rig.joints[w.getX(i)]).lerp(b.applyMatrix4(rig.joints[w.getY(i)]), w.getZ(i));
      min = Math.min(min, a.y);
      if (s.getY(i) === 7) nose = Math.min(nose, a.y);
    }
    assert.ok(Math.abs(min) < .0005, 'ground error in metres ' + min);
    assert.ok(nose > 0 && (action !== 2 || nose < .05));
  }
  rig.pose(0, false, .33, 0, 1);
  assert.equal(rig.joints[4].determinant(), 0);
  g.dispose();
});

test('only nearby deer with a ready model replace the sprite and late loads are released', async () => {
  const herd = new SikaHerd(() => model('shika'));
  const cards = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 3);
  const a = new THREE.InstancedBufferAttribute(new Float32Array(12), 4);
  const b = new THREE.InstancedBufferAttribute(new Float32Array(12), 4);
  const mask = new THREE.InstancedBufferAttribute(new Uint8Array(3), 1);
  for (const i of [0,1]) {
    a.setXYZW(i, spriteRow('deer-stag'), SPRITE_LAYOUT.deer, 0, .4);
    b.setXYZW(i, 0, .45, 1, 0);
    cards.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i*140, 0, 0));
  }
  const update = () => herd.update(cards, a, b, mask, { x: 0, z: 0 }, 1.5, 1);
  update(); assert.deepEqual([...mask.array], [0, 0, 0]);
  await herd.ready;
  update(); assert.deepEqual([...mask.array], [1, 0, 0]);
  const mesh = herd.group.children[0] as THREE.InstancedMesh;
  assert.equal(mesh.count, 1);
  assert.ok(mesh.castShadow && mesh.customDepthMaterial);
  const hooves = herd.group.getObjectByName('Kasuga / hoof contact') as THREE.InstancedMesh;
  assert.equal(hooves.count, 4);
  a.setZ(0, 4); update();
  assert.equal(hooves.count, 0);
  herd.clear(); assert.equal(mesh.count, 0);
  herd.dispose(); assert.equal(herd.group.children.length, 0);
  const delayed = new THREE.BufferGeometry();
  let released = false;
  delayed.addEventListener('dispose', () => { released = true; });
  const stale = new SikaHerd(async () => delayed);
  stale.dispose(); await stale.ready; assert.ok(released);
  cards.material.dispose(); cards.geometry.dispose(); cards.dispose();
});
