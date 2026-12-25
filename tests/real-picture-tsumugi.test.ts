import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { SPRITE_LADDER_ROWS } from '../src/game/three/period-city/street-sprites';
import { StreetWalkers } from '../src/game/three/period-city/walkers';

async function load(key: string, signal: AbortSignal) {
  const uri = new URL('../public/assets/models/komichi/' + key + '.glb', import.meta.url);
  return decodeModel(new Uint8Array(await readFile(uri, { signal })).buffer);
}

test('knitwear fits the jaw, keeps the skirt and follows the hand with or without an umbrella', async t => {
  const roles = ['obaachan', 'obaachan-painted', 'umbrella-obaachan', 'housewife',
    'umbrella-housewife', 'shopper', 'old-man', 'umbrella-old-man'];
  const people = new StreetWalkers(roles.length, undefined, null, null, load);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), roles.length);
  t.after(() => { cards.geometry.dispose(); cards.material.dispose(); cards.dispose(); people.mesh.dispose(); });
  const channel = () => new THREE.InstancedBufferAttribute(new Float32Array(4 * roles.length), 4);
  const a = channel(), b = channel();
  roles.forEach((role, i) => {
    const row = SPRITE_LADDER_ROWS.findIndex(r => r.name === role);
    assert.ok(row >= 0, role);
    a.setXYZW(i, row, 0, 1, .12 * i);
    b.setXYZW(i, 0, .85, 1, 0);
    cards.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i, 0, 0));
  });
  await people.ready;
  people.update(cards, a, b, { x: 0, z: 0 }, 1.3, 1);
  const near = people.mesh.getObjectByName('Komichi / commuters') as THREE.BatchedMesh;
  assert.ok(people.mesh.geometry.index!.array instanceof Uint16Array);
  assert.equal(near.instanceCount, roles.length);
  assert.equal(near.getGeometryIdAt(0), near.getGeometryIdAt(1));
  const coord = near.geometry.getAttribute('position'), fabric = near.geometry.getAttribute('garment');
  for (const [i, role] of roles.entries()) {
    const range = near.getGeometryRangeAt(near.getGeometryIdAt(i))!;
    const rain = role.startsWith('umbrella-'), man = role.endsWith('old-man');
    let left = 0, right = 0, fixed = 0, skirt = 0, collar = 0, body = 0;
    let crown = 0, outside = 0;
    const lip = [new THREE.Box3(), new THREE.Box3()] as const;
    const hem = man ? .785 : .943;
    for (let k = range.vertexStart; k < range.vertexStart + range.vertexCount; k++) {
      const layer = fabric.getW(k), joint = fabric.getX(k);
      const x = coord.getX(k), y = coord.getY(k), z = coord.getZ(k);
      assert.ok(Number.isFinite(x + y + z));
      if (layer === 10 && y < .65) skirt++;
      if (layer === (man ? 0 : 2) && joint === 0 && y > 1.05) body++;
      if (layer === -1 && y > 1.32 && y < 1.46 && Math.abs(x) < .11 && z > .051) collar++;
      if (layer !== 8) continue;
      // The shoulder falls away from the neck before turning down the
      // arm. Measure on the free sleeve, clear of the carrying pose.
      if (joint === -2 && Math.abs(z) < .028) {
        const across = -x - (man ? .022 : 0);
        if (across > .16 && across < .185) crown = Math.max(crown,y);
        if (across > .21 && across < .235) outside = Math.max(outside,y);
      }
      if (joint === 0 && Math.abs(x) > .03 && Math.abs(x) < .135 &&
          y > hem + .076 && y < hem + .14 && z > .058) {
        lip[x > 0 ? 1 : 0].expandByPoint(new THREE.Vector3(x,y,z));
      }
      if (joint === -2) left++;
      if (joint === 2) right++;
      if (joint === 0 && x > .10 && z > .16) fixed++;
    }
    assert.ok(body > 1000 && collar > 200 && left > 1000, role);
    assert.equal(skirt > 0, !man, role + ' skirt');
    assert.equal(right > 1000, !rain, role + ' swinging arm');
    assert.equal(fixed > 8, rain, role + ' grip');
    assert.ok(outside > 1.3 && crown - outside > .02, role + ' dropped shoulder');
    for (const box of lip) {
      const size = box.getSize(new THREE.Vector3());
      assert.ok(size.x > .086 && size.y > .019 && size.z > .01, role + ' shaped pocket lip');
    }
  }
});
