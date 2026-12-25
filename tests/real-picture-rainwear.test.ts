import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { PeriodPeople } from '../src/game/three/period-city/people';
import { CANOPY, INDIGO, YUKATA } from '../src/game/three/period-city/rainwear';
import { ladderRow, SPRITE_LADDER_ROWS } from '../src/game/three/period-city/street-sprites';
import { StreetWalkers } from '../src/game/three/period-city/walkers';
import { worldGi } from '../src/game/three/world-gi';

test('the onsen grid keeps the same guests, crew and flags when the paper umbrellas open', () => {
  const old = getPicture();
  try {
    setPicture('real');
    const poses = [0, 6000].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 6 }));
    const grid = createPeriodCityLayout({ length: 6000, circuit: false, poses }, {
      districtAt: () => 'onsen', groundHeightAt: () => null,
    });
    const people = new PeriodPeople(undefined, undefined, ['a.png', 'b.png']);
    function at(wet: number) {
      people.update(grid, 32, 1.3, wet);
      const a = people.mesh.geometry.getAttribute('spriteA'), m = people.mesh.instanceMatrix.array;
      const cast = [];
      for (let i = 0; i < people.mesh.count; i++) {
        const z = m[i * 16 + 14]!, x = m[i * 16 + 12]!;
        if (z < 1 || z > 90 || a.getZ(i) !== 0) continue;
        cast.push({ z, x, name: SPRITE_LADDER_ROWS[a.getX(i)]!.name, phase: a.getW(i) });
      }
      return cast;
    }
    const dry = at(0), wet = at(1);
    assert.equal(dry.length, wet.length);
    assert.deepEqual(at(0), dry);
    assert.ok(!dry.some(person => person.name.startsWith('umbrella-')));
    for (const side of [-1, 1]) {
      const guests = wet.filter(p => Math.sign(p.x) === side && p.name.startsWith('umbrella-yukata-'));
      assert.ok(guests.length >= 3);
      assert.ok(wet.some(p => Math.sign(p.x) === side && p.name === 'fan-cheer'));
      for (const guest of guests) {
        const before = dry[wet.indexOf(guest)]!;
        assert.deepEqual(guest, { ...before, name: 'umbrella-' + before.name });
        assert.ok(Math.abs(guest.x) > 6.9 && Math.abs(guest.x) < 7.61);
      }
    }
    assert.ok(wet.some(p => p.name === 'crew'));
  } finally { setPicture(old); }
});

test('the paper and folding canopies have separate profiles and close every rib without a texture jump', () => {
  const clothes = ['umbrella-yukata-woman', 'umbrella-yukata-man', 'umbrella-trench', 'umbrella-youth', 'yukata-man'];
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), clothes.length);
  const attr = () => new THREE.InstancedBufferAttribute(new Float32Array(4 * clothes.length), 4);
  const walkers = new StreetWalkers(clothes.length), a = attr(), b = attr();
  for (const [i, role] of clothes.entries()) {
    a.setX(i, ladderRow(role));
    b.setZ(i, 1);
  }
  walkers.update(cards, a, b, { x: 0, z: 0 }, 0, 1);
  const mesh = walkers.mesh, p = mesh.geometry.getAttribute('position'), g = mesh.geometry.getAttribute('garment');
  const uv = mesh.geometry.getAttribute('pattern'), index = mesh.geometry.getIndex()!;
  assert.ok(index.array instanceof Uint16Array);
  for (const [i, role] of clothes.entries()) {
    const { indexStart, indexCount, vertexStart, vertexCount } = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(i))!;
    const paper = role.includes('yukata'), rim: number[] = [];
    let fabric = 0;
    for (let k = vertexStart; k < vertexStart + vertexCount; k++) {
      if (g.getW(k) === (i === 0 ? YUKATA : INDIGO)) fabric++;
      if (g.getW(k) !== CANOPY) continue;
      assert.equal(g.getX(k), 0, 'held in the still hand');
      if (uv.getY(k) === 1) rim.push(k);
      if (uv.getY(k) < .65) assert.ok(p.getY(k) > 1.79, 'inner canopy clears the head');
    }
    if (paper) assert.ok(fabric > 150, 'a painted robe with sleeves');
    if (!role.startsWith('umbrella-')) { assert.equal(rim.length, 0); continue; }
    const first = rim[0]!, last = rim.at(-1)!;
    assert.equal(uv.getX(last) - uv.getX(first), paper ? 24 : 8);
    assert.equal(p.getX(first), p.getX(last));
    assert.equal(p.getY(first), p.getY(last));
    assert.equal(p.getZ(first), p.getZ(last));
    for (let k = indexStart; k < indexStart + indexCount; k += 3) {
      if (g.getW(index.getX(k)) !== CANOPY) continue;
      const rib = [k, k + 1, k + 2].map(j => uv.getX(index.getX(j)));
      assert.ok(Math.max(...rib) - Math.min(...rib) <= 1);
    }
  }
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  (mesh.material as THREE.Material).onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  assert.equal(shader.uniforms.soraGiEmitters, worldGi.emitters);
  assert.equal(shader.uniforms.soraGiLevel, worldGi.level);
});
