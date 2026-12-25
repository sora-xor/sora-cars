import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { buildStreet } from '../src/game/three/period-city/street';
import { Wayside } from '../src/game/three/period-city/wayside';

function approach() {
  const poses = [-100, 420].map(p => ({ p, x: 0, z: p, y: 0, heading: 0, width: 5 }));
  return createPeriodCityLayout({ length: 420, poses, circuit: false }, {
    ...illustratedApproach(arcadePeriodScenery(2), 2), real: true, groundHeightAt: () => 0,
  });
}

test('the new poles follow the original wires and the twin lanterns share the chunk frame', async t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  setPicture('real');
  const layout = approach();
  const loaded = new Set<string>(), disposed = new Set<string>();
  const scenery = new Wayside(layout, 'nikko', { value: 1 }, async name => {
    if (name !== 'pole' && name !== 'lantern') return new THREE.BufferGeometry();
    const bytes = await readFile(new URL('../public/assets/models/showa/' + name + '.glb', import.meta.url));
    const result = await decodeModel(new Uint8Array(bytes).buffer);
    loaded.add(name);
    result.addEventListener('dispose', () => disposed.add(name));
    return result;
  });
  const fallback = new CityMeshBuilder(-4, 22);
  assert.equal(scenery.chunk(fallback), undefined);
  buildStreet(fallback, layout, 0, 210);
  await scenery.ready;
  assert.deepEqual([...loaded].sort(), ['lantern','pole']);
  const street = new CityMeshBuilder(-4, 22);
  const batch = scenery.chunk(street)!;
  buildStreet(street, layout, 0, 210);
  assert.deepEqual(street.wires, fallback.wires);
  const group = new THREE.Group();
  batch.finish(group, 0, 210);
  for (const key of ['lantern', 'pole']) {
    const mesh = group.getObjectByName('Wayside / ' + key) as THREE.InstancedMesh;
    assert.ok(mesh?.isInstancedMesh && mesh.count > 0 && mesh.userData.sharedGeometry, key);
    const geometry = mesh.geometry;
    assert.ok(geometry.index && geometry.index.count / 3 < 3000);
    const finish = geometry.getAttribute('_finish');
    if (key === 'lantern') assert.ok(Array.from({ length: finish.count }, (_, i) => finish.getZ(i)).some(z => z > 3));
    const frame = new THREE.Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, frame);
      const p = new THREE.Vector3().setFromMatrixPosition(frame);
      const x = p.x - 4;
      assert.ok(Math.abs(x) > 5 && p.z + 22 >= 0 && p.z + 22 < 210);
      assert.equal(frame.determinant(), 1);
      if (key === 'pole') assert.ok(x * frame.elements[0] < 0, 'transformer should be on the road side');
    }
    mesh.dispose();
    assert.equal(disposed.size, 0);
  }
  scenery.dispose();
  assert.deepEqual([...disposed].sort(), ['lantern','pole']);
});
