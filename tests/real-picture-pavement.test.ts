import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { PeriodPeople } from '../src/game/three/period-city/people';
import { SPRITE_LADDER_ROWS } from '../src/game/three/period-city/street-sprites';
import { PavementPassing } from '../src/game/three/period-city/passing';
import { StreetWalkers } from '../src/game/three/period-city/walkers';
import { PavementCrowd, pavementCell, pedestrianHeight } from '../src/game/three/real/pavement-crowd';
import { PORTRAITS, WARDROBE, streetPortraits } from '../src/game/three/real/street-portraits';

const row = (name: string) => SPRITE_LADDER_ROWS.findIndex(r => r.name === name);
const attribute = (capacity: number) => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);

test('the shipped portrait sheet matches the shader grid and keeps all figures out of the face rows', () => {
  const file = readFileSync(new URL('../public/' + PORTRAITS, import.meta.url));
  assert.equal(file.toString('ascii', 8, 16), 'WEBPVP8X');
  assert.ok(file[20]! & 16, 'transparent background');
  assert.deepEqual([file.readUIntLE(24, 3) + 1, file.readUIntLE(27, 3) + 1], [2048, 3072]);
  for (const role of SPRITE_LADDER_ROWS) {
    for (const step of [.012, .36, .75, .99, 1.23, 1.49]) {
      const index = row(role.name);
      const cell = pavementCell(index, step, 0);
      assert.ok(cell >= -1 && cell < 18, role.name);
      assert.equal(cell, pavementCell(index, step + 1, 0));
      if (role.name.startsWith('umbrella-') || ['cat', 'deer', 'bike', 'rider', 'signal', 'cheer'].includes(role.layout)) {
        assert.equal(cell, -1, role.name);
      }
    }
  }
  assert.equal(pavementCell(row('salaryman'), .19, 1), 24);
  assert.equal(pavementCell(row('housewife'), 1.42, 1), 32);
  assert.equal(pavementCell(row('shopper'), .23, 1), 32);
});

test('each person uses exactly one representation through arrival, approach, rain and atlas failure', () => {
  const old = getPicture();
  try {
    for (const picture of ['pixel', 'clean'] as const) {
      setPicture(picture);
      assert.equal(new PeriodPeople().spectators, null);
    }
    setPicture('real');
    const people = new PeriodPeople();
    const cards = people.mesh, walkers = people.walkers!;
    const a = cards.geometry.getAttribute('spriteA') as THREE.InstancedBufferAttribute;
    const b = cards.geometry.getAttribute('spriteB') as THREE.InstancedBufferAttribute;
    const atlas = streetPortraits();
    const figures = new PavementCrowd(4, a, b, atlas);
    assert.equal(people.spectators!.poses, cards.geometry.getAttribute('portrait'));
    assert.equal(figures.mesh.receiveShadow, true);
    assert.ok(!figures.mesh.userData.pixelInhabitant);
    cards.count = 4;
    const names = ['shopper', 'fan-cheer', 'umbrella-woman', 'calico'];
    for (const [i, name] of names.entries()) {
      a.setXYZW(i, row(name), 0, i === 0 ? 1 : 0, .74);
      b.setXYZW(i, 0, .82, 2, 0);
      cards.setMatrixAt(i, new THREE.Matrix4().makeTranslation(5, .3, 90 + i));
    }
    function view(z: number) {
      walkers.update(cards, a, b, { x: 0, z }, 1, 2);
      figures.update(cards, walkers.covered, 1, 2);
      return names.map((_, i) => {
        const photo = figures.poses.getX(i) >= 0, model = walkers.covered.getX(i) === 1;
        assert.ok(!(photo && model));
        return model ? 'model' : photo ? 'photo' : 'original';
      });
    }
    assert.deepEqual(view(0), ['original', 'original', 'original', 'original']);
    assert.equal(figures.mesh.count, 0);
    atlas.loaded.value = 1;
    assert.deepEqual(view(0), ['photo', 'original', 'original', 'original']);
    assert.equal(figures.mesh.instanceMatrix, cards.instanceMatrix);
    const height = figures.poses.getY(0), before = figures.poses.version;
    view(1);
    assert.equal(figures.poses.version, before);
    assert.deepEqual(view(70), ['model', 'model', 'model', 'original']);
    const matrix = new THREE.Matrix4();
    walkers.mesh.getMatrixAt(0, matrix);
    assert.ok(Math.abs(matrix.elements[5] * 1.71 - height) < 1e-6);
    assert.equal(height, Math.fround(pedestrianHeight(row('shopper'))));
    atlas.loaded.value = 0;
    assert.deepEqual(view(0), ['original', 'original', 'original', 'original']);
    cards.count = 0;
    view(0);
    assert.equal(figures.mesh.count, 0);
  } finally { setPicture(old); }
});

test('tour companions carry distinct luggage and flags and signals move with fixed feet', () => {
  const walkers = new StreetWalkers(5);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 5);
  const a = attribute(5), b = attribute(5);
  for (let i = 0; i < 5; i++) {
    a.setXYZW(i, row(i < 3 ? 'tourist' : i === 3 ? 'fan-cheer' : 'police-signal'), 0, 0, i < 3 ? .05 + i / 3 : .2);
    b.setXYZW(i, 0, .8, 1, 0);
    cards.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i, .2, 30));
  }
  const at = (time: number) => {
    walkers.update(cards, a, b, { x: 0, z: 0 }, time, 1);
    return [3, 4].map(i => {
      const pose = new THREE.Vector4(), feet = new THREE.Matrix4();
      walkers.mesh.getColorAt(i, pose);
      walkers.mesh.getMatrixAt(i, feet);
      assert.equal(feet.elements[12], i);
      assert.equal(Math.hypot(pose.x, pose.y), 0);
      return pose.z;
    });
  };
  const start = at(0), later = at(.6);
  assert.equal(new Set([0, 1, 2].map(i => walkers.mesh.getGeometryIdAt(i))).size, 3);
  assert.ok(later.every((v, i) => Math.abs(v - start[i]!) > .01));
  assert.deepEqual(start, at(0));
  assert.deepEqual(Array.from(walkers.covered.array), [1, 1, 1, 1, 1]);
});

test('both bicycles advance a quarter turn with opposing pedals and a frame on the pavement', () => {
  const riders = new StreetWalkers(2);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 2);
  const a = attribute(2), b = attribute(2), origin = { x: 0, z: 0 };
  for (let i = 0; i < 2; i++) {
    a.setXYZW(i, row(i ? 'rider-schoolboy' : 'rider-housewife'), 0, 0, 0);
    b.setXYZW(i, i ? Math.PI : 0, 1, 1, 0);
    cards.setMatrixAt(i, new THREE.Matrix4().makeTranslation(5, 0, 10));
  }
  const { mesh, covered } = riders, position = mesh.geometry.getAttribute('position');
  const garment = mesh.geometry.getAttribute('garment');
  for (const time of [0, .25, .5, .75]) {
    riders.update(cards, a, b, origin, time, 1);
    for (let i = 0; i < 2; i++) {
      assert.ok(covered.getX(i));
      const pose = new THREE.Vector4();
      mesh.getColorAt(i, pose);
      assert.ok(Math.abs(pose.x - Math.sin(time * 2 * Math.PI)) < 1e-6);
      assert.ok(Math.abs(pose.y - Math.cos(time * 2 * Math.PI)) < 1e-6);
      const range = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(i));
      assert.ok(range);
      const { vertexStart, vertexCount } = range;
      let bottom = Infinity;
      const joints = new Set<number>();
      for (let v = vertexStart; v < vertexStart + vertexCount; v++) {
        const joint = garment.getX(v);
        joints.add(joint);
        if (joint === 8) bottom = Math.min(bottom, position.getY(v));
      }
      assert.ok(Math.abs(bottom) < .002);
      for (const joint of [-11, -10, -6, 6, 7, 8, 9, 10, 11]) assert.ok(joints.has(joint));
    }
  }
  riders.update(cards, a, b, { x: 0, z: -100 }, 0, 1);
  assert.deepEqual(Array.from(covered.array), [0, 0]);
});

test('the wardrobe sheet covers both sides of each outfit, sleeves and hair in bind space', () => {
  const file = readFileSync(new URL('../public/' + WARDROBE, import.meta.url));
  assert.equal(file.toString('ascii', 8, 16), 'WEBPVP8 ');
  assert.deepEqual([file.readUInt16LE(26), file.readUInt16LE(28)], [1254, 1254]);
  const geometry = new StreetWalkers(2).mesh.geometry;
  const panel = geometry.getAttribute('pattern'), garment = geometry.getAttribute('garment');
  const layers = new Set<number>();
  for (let i = 0; i < garment.count; i++) {
    const layer = garment.getW(i);
    if (layer < 0 || layer >= 16) continue;
    layers.add(layer);
    assert.ok(panel.getX(i) >= 0 && panel.getX(i) <= 1);
    assert.ok(panel.getY(i) >= 0 && panel.getY(i) <= 1);
    assert.ok(Math.abs(panel.getZ(i)) <= 1);
  }
  for (const id of [0, 1, 2, 3, 8, 9, 10, 11, 12, 13, 14, 15]) assert.ok(layers.has(id), String(id));
});

test('passing keeps both feet and shadows on the pavement, respects hedges and leaves spectators fixed', () => {
  const paths = new PavementPassing(2);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 2);
  const shadows = cards.clone(), pose = new THREE.Matrix4();
  const pass = (gap: number, inner = .9, fixed = false) => {
    for (let i = 0; i < 2; i++) {
      pose.makeTranslation(i * gap, .18, -7.25);
      cards.setMatrixAt(i, pose);
      shadows.setMatrixAt(i, pose.setPosition(i * gap, .195, -7.25));
      paths.record(i, 0, -1, 1.25, inner, 1.61, 0, !i || !fixed, i ? -Math.PI / 2 : Math.PI / 2, .3);
    }
    paths.update(cards, shadows);
    return [0, 1].map(i => {
      cards.getMatrixAt(i, pose);
      const z = pose.elements[14];
      assert.ok(Math.abs(pose.elements[13] - .18) < 1e-6 && pose.elements[12] === Math.fround(i * gap));
      shadows.getMatrixAt(i, pose);
      assert.ok(Math.abs(pose.elements[13] - .195) < 1e-6 && pose.elements[14] === z);
      return -z - 6;
    });
  };
  const close = pass(.1), approaching = pass(1.5);
  assert.ok(close[0]! - close[1]! > .64 && close[0]! <= 1.61 && close[1]! >= .9);
  assert.ok(approaching[0]! < close[0]! && approaching[0]! > 1.25);
  assert.deepEqual(pass(3), [1.25, 1.25]);
  assert.equal(pass(.2, 1.25)[1], 1.25);
  assert.equal(pass(.2, .9, true)[1], 1.25);
  assert.deepEqual(pass(.1), close);
});
