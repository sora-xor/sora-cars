import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { driverHair } from '../src/game/three/real/car-driver';
import { illustratedPart } from '../src/game/three/real/car-enamel';
import { lookIntoBend } from '../src/game/three/real/driver-look';

test('the four cuts share geometry, carry unit fibre directions and clear both eyes', () => {
  const fleet = Array.from({length:8}, (_, slot) => driverHair(slot));
  assert.equal(new Set(fleet.map(h => h.geometry)).size, 4);
  for (const hair of fleet) {
    const geometry = hair.geometry;
    const lay = geometry.getAttribute('soraLay'), bundles = new Set<number>();
    assert.equal(lay.count, geometry.getAttribute('position').count);
    assert.ok(geometry.index!.count < 1800);
    for (let i=0; i<lay.count; ++i) {
      const len = Math.hypot(lay.getX(i),lay.getY(i),lay.getZ(i));
      assert.ok(Math.abs(len-1) < .00001);
      bundles.add(lay.getW(i));
    }
    assert.deepEqual(bundles, new Set([0,1,2,3]));
    for (const sign of [-1,1]) for (const dx of [-.012,0,.012]) {
      const origin = new THREE.Vector3(-.3528 + sign*.03152 + dx, 1.0858, 0);
      const ray = new THREE.Raycaster(origin, new THREE.Vector3(0,0,-1), 0, .123);
      assert.equal(ray.intersectObject(hair).length, 0);
    }
  }
});

test('the whole head follows one seat, even before its four strand bundles arrive', () => {
  const data = readFileSync('public/assets/models/kasuri/comb.png');
  assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)], [4*256,512]);
  const seat = new THREE.Vector4(1,0,0,0);
  for (const name of ['portrait','locks','shirt','eyes'] as const) {
    const shader = {...THREE.ShaderLib.physical, uniforms:{}} as Parameters<THREE.Material['onBeforeCompile']>[0];
    illustratedPart(name,undefined,2,undefined,undefined,seat).compile(shader);
    assert.equal(shader.uniforms.soraLook.value,seat);
    assert.match(shader.vertexShader,/driverTurn\(delta\)/);
    if (name === 'locks') {
      assert.equal(shader.uniforms.soraCombReady.value,0);
      assert.equal(shader.uniforms.soraCombSheet.value,null);
      assert.match(shader.fragmentShader,/soraCombReady > .5/);
    }
  }
});

test('drivers glance into turns, blink separately and recover the exact pose on replay', () => {
  const pose = new THREE.Vector4();
  const peaks = Array.from({length:8}, (_,slot) => {
    let first = -1, closed = 0;
    for (let i=0; i<520; ++i) {
      lookIntoBend(pose,slot,.75,20,i/120);
      assert.ok(Math.abs(Math.hypot(pose.x,pose.y)-1) < 1e-6);
      assert.ok(pose.y > .18 && pose.y < .24 && pose.z > 0 && pose.z < .0022);
      assert.ok(pose.w >= 0 && pose.w <= 1);
      if (pose.w > .9 && first < 0) first=i;
      if (pose.w > .5) ++closed;
    }
    assert.ok(first >= 0 && closed >= 9 && closed < 32);
    return first;
  });
  assert.equal(new Set(peaks).size,8);
  const t = peaks[0]! / 120;
  const saved = lookIntoBend(pose,0,-.8,21,t).clone();
  assert.ok(saved.y < 0 && saved.z < 0 && saved.w > .9);
  lookIntoBend(pose,0,0,0,75);
  assert.ok(lookIntoBend(pose,0,-.8,21,t).equals(saved));
});
