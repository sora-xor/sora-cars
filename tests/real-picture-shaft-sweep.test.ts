import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { FineHair } from '../src/game/three/period-city/kinu';

test('free hair crosses the comb smoothly at the fringe and nape of all five spectator cuts', async t => {
  const data = await readFile(new URL('../public/assets/models/kinu/filaments.glb', import.meta.url));
  const material = new THREE.MeshStandardMaterial();
  const host = new THREE.BatchedMesh(1, 1, 1, material);
  t.after(() => { host.dispose(); material.dispose(); });
  await new FineHair().prepare(host, [], [], async () => decodeModel(new Uint8Array(data).buffer), null);
  const hair = host.getObjectByName('Kinu / fine hair') as THREE.BatchedMesh;
  const p = hair.geometry.getAttribute('position'), uv = hair.geometry.getAttribute('pattern');
  const garment = hair.geometry.getAttribute('garment');
  const point = new THREE.Vector3(), opposite = new THREE.Vector3(), previous = new THREE.Vector3();
  for (let cut = 0; cut < 5; cut++) {
    const { vertexStart, vertexCount } = hair.getGeometryRangeAt(cut)!;
    let left = 0, right = 0, fringe = 0, nape = 0, last = 0;
    for (let i = vertexStart; i < vertexStart + vertexCount; i++) {
      if (uv.getZ(i) !== 5.75) continue;
      const v = uv.getY(i), bow = .04 * (garment.getY(i) - .5);
      point.fromBufferAttribute(p, i);
      if (v === 0 || v === 1) {
        assert.equal(bow, 0, 'keep the follicle and tucked end on the Blender guide');
      } else {
        i++;
        assert.equal(uv.getY(i), v);
        assert.equal(bow, .04 * (garment.getY(i) - .5), 'move the two ribbon edges together');
        point.lerp(opposite.fromBufferAttribute(p, i), .5);
      }
      assert.ok(Math.abs(bow) < .0035);
      if (v > 0) assert.ok(Math.abs(bow - last) < .20 * point.distanceTo(previous), 'avoid visible kinks');
      last = bow;
      previous.copy(point);
      if (Math.abs(bow) < .0005) continue;
      if (bow < 0) left++; else right++;
      if (point.z > .06 && point.y < 1.62) fringe++;
      if (point.z < 0 && point.y < 1.58) nape++;
    }
    assert.ok(fringe > 300 && nape > 600, 'bow at the hairline and behind the ears');
    assert.ok(Math.min(left, right) > .8 * Math.max(left, right), 'avoid a constant sideways lean');
  }
});
