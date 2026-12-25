import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { PeriodCity } from '../src/game/three/period-city';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityChunksNear } from '../src/game/three/period-city/layout';
import { buildOpenGround, buildOpenGroundSlices } from '../src/game/three/period-city/open-ground';
import { riverside, riversideSlices } from '../src/game/three/period-city/riverside';

function route() {
  const drive = localArcadeCourse(2);
  return createPeriodCityLayout({ length: drive.finish, circuit: false, poses: courseDrawing(drive) },
    { ...arcadePeriodScenery(2, drive.roadRevision, drive.periodWidths), real: true, groundHeightAt: () => 0 });
}

test('the Daiya crossing and civic hall can stop mid-site and resume in their original triangle order', t => {
  const picture = getPicture();
  t.after(() => setPicture(picture));
  setPicture('real');
  const layout = route();
  for (const [start, stream, whole] of [[1760, buildOpenGroundSlices, buildOpenGround], [2240, riversideSlices, riverside]] as const) {
    const a = new CityMeshBuilder(0, 0), b = new CityMeshBuilder(0, 0);
    const steps = stream(a, layout, start, start + 80);
    let splits = 0;
    for (let step = steps.next(); !step.done; step = steps.next()) {
      if (++splits === 5) whole(b, layout, start, start + 80);
    }
    assert.ok(splits > 10);
    assert.deepEqual(a.flora, b.flora);
    const left = a.finish(), right = b.finish();
    assert.deepEqual([...left.keys()], [...right.keys()]);
    for (const [name, geometry] of left) {
      const other = right.get(name)!;
      assert.deepEqual(geometry.index?.array, other.index?.array);
      for (const [key, attr] of Object.entries(geometry.attributes))
        assert.deepEqual(attr.array, other.attributes[key]!.array);
      geometry.dispose();
      other.dispose();
    }
  }
});

test('eviction detaches immediately and retires local buffers once, including on an immediate seek', t => {
  const picture = getPicture();
  t.after(() => setPicture(picture));
  setPicture('real');
  const layout = route(), p = 1234;
  const material = new THREE.MeshBasicMaterial(), template = new THREE.BoxGeometry();
  t.after(() => { material.dispose(); template.dispose(); });
  const group = new THREE.Group(), chunks = new Map<number, { group: THREE.Group; used: number; triangles: number }>();
  const city: PeriodCity = Object.assign(Object.create(PeriodCity.prototype), {
    layout, group, chunks, frame: 1, pending: null, warmNext: null,
  });
  const add = (key: number) => {
    const block = new THREE.Group();
    chunks.set(key, { group: block, used: 0, triangles: 0 });
    group.add(block);
    return block;
  };
  for (const key of periodCityChunksNear(layout, p)) add(key);
  const old = add(-100);
  for (let i = 1; i <= 14; i++) add(-100 - i);
  const own = new THREE.BoxGeometry(), shared = new THREE.InstancedMesh(template, material, 2);
  shared.userData.sharedGeometry = true;
  old.add(new THREE.Mesh(own, material), shared);
  const disposed: string[] = [];
  own.addEventListener('dispose', () => disposed.push('local'));
  shared.addEventListener('dispose', () => disposed.push('instances'));
  template.addEventListener('dispose', () => disposed.push('template'));
  material.addEventListener('dispose', () => disposed.push('material'));
  city.update(p);
  assert.equal(old.parent, null);
  assert.equal(disposed.length, 0);
  // The next block can arrive while the previous block still has
  // pending buffers. A second eviction must not force the first flush.
  const second = chunks.get(-101)!.group;
  const secondGeometry = new THREE.BoxGeometry();
  secondGeometry.addEventListener('dispose', () => disposed.push('next'));
  second.add(new THREE.Mesh(secondGeometry, material));
  add(-200);
  city.update(p);
  assert.equal(second.parent, null);
  assert.equal(disposed.length, 0);
  city.update(p, true);
  city.update(p);
  assert.deepEqual(disposed.sort(), ['instances', 'local', 'next']);
});
