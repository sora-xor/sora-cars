import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { ClubBanners, clubSite, pipeClubSite } from '../src/game/three/real/club-banners';
import { speakerFinish } from '../src/game/three/real/hibiki';

test('the actual compressed PA fits the surveyed envelope with two readable lamp faces', async () => {
  const file = await readFile('public/assets/models/hibiki/hibiki.glb');
  const geo = await decodeModel(Uint8Array.from(file).buffer);
  geo.translate(0, 5, 0);
  const p = geo.getAttribute('position'), n = geo.getAttribute('normal');
  const uv = geo.getAttribute('_surface'), finish = geo.getAttribute('_finish');
  const faces = [0, 0];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    assert.ok(Math.abs(x) < .68 && y > 4.32 && y < 5.65 && z > -1.10 && z < .14);
    if (uv.getZ(i) < .5) {
      assert.ok(finish.getZ(i) < .8, 'no unmapped glowing polygons');
      continue;
    }
    const sign = x > 0 ? 1 : -1;
    faces[sign > 0 ? 1 : 0]++;
    assert.ok(sign * n.getX(i) > .99);
    assert.ok(finish.getZ(i) >= .8);
    assert.ok(Math.abs(uv.getY(i) - .5 - (y - 4.784) / .708) < .003, 'upright');
    assert.ok(Math.abs(uv.getX(i) - .5 + sign * (z + .622) / .708) < .003, 'reads forward on both faces');
  }
  assert.deepEqual(faces, [40, 40]);
  geo.dispose();
  const logo = new THREE.Texture(), mat = speakerFinish({ value: 1 }, logo);
  let released = false;
  logo.addEventListener('dispose', () => { released = true; });
  assert.ok(mat.userData.warmTextures.includes(logo));
  mat.dispose();
  assert.equal(released, false, 'the car and the PA share the master');
  logo.dispose();
});

test('the shopping street cloth faces the road from either pavement and leaves the centre post clear', () => {
  const strip = new THREE.Texture(), kit = new ClubBanners(strip);
  const matrix = new THREE.Matrix4(), v = new THREE.Vector3();
  const { position, cotton, clubInk } = kit.geometry.attributes;
  for (const side of [-1, 1]) {
    const a = new THREE.Vector3(.6 * side, .7, 0), end = new THREE.Vector3(.6 * side, .96, 5.2);
    kit.count = 0;
    kit.hangPipe(a, a.clone().lerp(end, .7), side, 2);
    assert.equal(kit.count, 0);
    kit.hangPipe(a, end, side, 2);
    assert.equal(kit.count, 1);
    assert.ok(clubInk.getX(0) > 0);
    kit.getMatrixAt(0, matrix);
    assert.equal(matrix.elements[0], -side);
    assert.ok(Math.abs(matrix.getMaxScaleOnAxis() - 1) < 1e-6);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(matrix);
      assert.ok(side * v.x > .35 && v.y - .05 * v.z > .19);
      if (cotton.getX(i)) {
        const clearance = .6 - side * v.x;
        assert.ok(clearance > .035 + .005, 'free hem clears the tube in the wind');
        if (Math.abs(v.z - 2.6) < .13) assert.ok(clearance > .055 + .005, 'post and sleeve clear');
      }
    }
    kit.count = 0;
    kit.hang(new THREE.Matrix4().makeScale(1, 1, 5));
    assert.equal(clubInk.getX(0), 0, 'the next open stretch returns to undyed cotton');
  }
  for (let start = 0; start < 600; start++) {
    let count = 0;
    for (let station = start; station < start + 98; station++) {
      const k = station % 600;
      assert.ok(!pipeClubSite(k, -1, 'shrine') && !pipeClubSite(k, 1, 'government') && !pipeClubSite(k, 1, 'residential'));
      assert.ok(!pipeClubSite(k, -1, 'town') || !pipeClubSite(k, 1, 'town'));
      for (const side of [-1, 1]) {
        if (pipeClubSite(k, side, 'office') || clubSite(k, side, 'harbour')) count++;
      }
    }
    assert.ok(count > 0 && count <= kit.instanceMatrix.count);
  }
  kit.geometry.dispose(); kit.material.dispose(); kit.dispose(); strip.dispose();
});
