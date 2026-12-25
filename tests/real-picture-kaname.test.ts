import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { SPRITE_LADDER_ROWS } from '../src/game/three/period-city/street-sprites';
import { StreetWalkers, wardrobeDye } from '../src/game/three/period-city/walkers';

async function readJacket() {
  const bytes = await readFile(new URL('../public/assets/models/kaname/supporter.glb', import.meta.url));
  return decodeModel(new Uint8Array(bytes).buffer);
}

function spectators(walkers: StreetWalkers) {
  const names = ['fan-cheer', 'denim', 'youth', 'umbrella-denim', 'umbrella-youth', 'bosozoku', 'bosozoku-black', 'fan'];
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), names.length);
  const channel = () => new THREE.InstancedBufferAttribute(new Float32Array(4 * names.length), 4);
  const a = channel(), b = channel();
  names.forEach((name, i) => {
    const row = SPRITE_LADDER_ROWS.findIndex(r => r.name === name);
    assert.ok(row >= 0);
    a.setX(i, row);
    b.setXYZW(i, 0, .8, 1, wardrobeDye(row));
  });
  walkers.update(cards, a, b, { x: 0, z: 0 }, 1, 1);
  cards.geometry.dispose();
  cards.material.dispose();
  cards.dispose();
  const mesh = walkers.mesh;
  return () => mesh.getGeometryRangeAt(mesh.getGeometryIdAt(0))!;
}

test('Kaname fits the jacket without moving the spectators or widening the 16-bit pedestrian batch', async t => {
  const suit = await readJacket();
  const walkers = new StreetWalkers(8, undefined, async () => suit);
  const { mesh } = walkers;
  t.after(() => mesh.dispose());
  const range = spectators(walkers);
  const first = range();
  const id = mesh.getGeometryIdAt(0);
  let released = false;
  suit.addEventListener('dispose', () => { released = true; });
  await walkers.ready;
  assert.ok(released);
  assert.equal(mesh.getGeometryIdAt(0), id);
  const { vertexStart, vertexCount, indexStart, indexCount } = range();
  assert.equal(vertexStart, first.vertexStart);
  assert.equal(indexStart, first.indexStart);
  assert.ok(vertexCount >= first.vertexCount + 2000 && indexCount >= first.indexCount + 12000);
  assert.ok(mesh.geometry.index!.array instanceof Uint16Array);
  assert.ok(mesh.geometry.attributes.position.count < 65536);
  const dye = new THREE.Vector4();
  for (const pair of [1, 3]) {
    assert.equal(mesh.getGeometryIdAt(pair), mesh.getGeometryIdAt(pair + 1));
    mesh.getColorAt(pair, dye);
    assert.equal(dye.w, 5);
    mesh.getColorAt(pair + 1, dye);
    assert.equal(dye.w, 0);
  }
  for (const slot of [5, 6, 7]) {
    assert.equal(mesh.getGeometryIdAt(slot), mesh.getGeometryIdAt(5));
    mesh.getColorAt(slot, dye);
    assert.equal(dye.w, slot === 5 ? 0 : slot);
  }
  const g = mesh.geometry;
  const cloth = g.getAttribute('garment'), p = g.getAttribute('position'), index = g.index!;
  const joint = (n: number) => cloth.getX(n), patch = (n: number) => cloth.getW(n);
  for (let i = indexStart; i < indexStart + indexCount; i += 3) {
    const vertices = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    assert.ok(vertices.every(v => v >= vertexStart && v < vertexStart + vertexCount));
    assert.ok(vertices.every(v => cloth.getZ(v) === 2 && patch(v) === patch(vertices[0]!) && joint(v) === joint(vertices[0]!)),
      'no triangle bridges two elbow pivots or patterns');
  }
  const vertices = Array.from({ length: vertexCount }, (_, j) => vertexStart + j);
  const region = (bone: number, textile: number) => new THREE.Box3().setFromPoints(
    vertices.filter(v => joint(v) === bone && patch(v) === textile).map(v => new THREE.Vector3().fromBufferAttribute(p, v)));
  const jacket = region(0, 0), sleeve = region(-2, 30), cuff = region(4, 8), specs = region(0, 34);
  assert.ok(jacket.min.y < .85 && jacket.max.y > 1.4);
  const jersey = region(0, 6);
  assert.ok(jersey.max.y > 1.433 && jersey.min.z < -.05, 'rib binding covers the shell at the nape');
  assert.ok(sleeve.intersectsBox(jacket) && sleeve.intersectsBox(region(-2, 19)));
  assert.ok(cuff.intersectsBox(region(0, 30)) && cuff.intersectsBox(region(4, 19)), 'raised sleeve meets wrist and elbow');
  // Check the free arm only across its elbow. Including the top of
  // the sleeve would measure the pitched shoulder seam as well.
  const elbow = new THREE.Box3();
  for (const v of vertices) {
    if (joint(v) !== -2 || patch(v) !== 30 || p.getY(v) <= 1.036 || p.getY(v) >= 1.106) continue;
    elbow.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, v));
  }
  const relaxed = elbow.max.x - elbow.min.x, raised = cuff.max.x - cuff.min.x;
  assert.ok(relaxed > .095 && relaxed < .12, 'free sleeve tapers under the biceps');
  assert.ok(raised > .105 && raised < .13, 'raised forearm keeps room for the wrist without rounding out');
  const centre = vertices.filter(v => joint(v) === 0 && patch(v) === 0 && p.getZ(v) > .1 &&
    p.getY(v) > .86 && p.getY(v) < 1.09 && Math.abs(p.getX(v)) < .015).map(v => p.getX(v));
  const flex = Math.max(...centre) - Math.min(...centre);
  assert.ok(flex > .009 && flex < .018, 'centre front bows above the elastic hem');
  assert.ok(specs.min.y > 1.53 && specs.max.y < 1.60 && specs.min.x < -.08 && specs.max.x > .08);
  assert.ok(specs.min.z < 0 && specs.max.z > .128, 'the temples reach past the ears, the bridge clears the nose');
});

test('the waving sleeve travels with its fitted shoulder seam and has full lift at the elbow', async t => {
  const jacket = await readJacket();
  t.after(() => jacket.dispose());
  const at = jacket.getAttribute('position'), finish = jacket.getAttribute('_finish'), uv = jacket.getAttribute('_surface');
  let seam = 0, elbow = 0;
  for (let i = 0; i < at.count; i++) {
    if (finish.getX(i) !== 0 || finish.getY(i) !== 30) continue;
    const lift = uv.getZ(i) - 2;
    assert.ok(lift >= 0 && lift <= 1);
    if (uv.getY(i) > .005 && uv.getY(i) < .01) {
      // At full extension the rolled outer edge should move no
      // more than two millimetres relative to the cloth underneath.
      const chest = THREE.MathUtils.smoothstep(at.getX(i), .135, .258);
      assert.ok(Math.abs(lift - chest) * .108 < .002);
      seam++;
    }
    if (uv.getY(i) > .81) {
      assert.equal(lift, 1);
      elbow++;
    }
  }
  assert.ok(seam >= 20 && elbow >= 100);
});

test('a missing Kaname jacket keeps the original pose and stops loading on disposal', async t => {
  const message = t.mock.method(console, 'warn', () => undefined);
  const absent = new StreetWalkers(8, undefined, async () => { throw new Error('offline'); });
  t.after(() => absent.mesh.dispose());
  const current = spectators(absent), before = current();
  await absent.ready;
  assert.equal(message.mock.callCount(), 1);
  assert.deepEqual(current(), before);
  const delayed = new StreetWalkers(8, undefined, signal => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('left street')), { once: true });
  }));
  delayed.mesh.dispose();
  await delayed.ready;
  assert.equal(message.mock.callCount(), 1);
});
