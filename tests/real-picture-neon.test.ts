import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { NeonSigns } from '../src/game/three/period-city/neon-signs';
import { neonPrint } from '../src/game/three/period-city/signs';
import { realTubeLights } from '../src/game/three/real/city';
import { realLight } from '../src/game/three/real/light-state';

const layout = createPeriodCityLayout({
  length: 120, circuit: false,
  poses: [0, 60, 120].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 4 })),
}, { groundHeightAt: () => null });

async function bytes(name: string) {
  return new Uint8Array(await readFile(new URL('../public/assets/models/neon/' + name, import.meta.url))).buffer;
}

function vector(v: THREE.Vector3, x: number, y: number, z: number, tolerance = .0001) {
  assert.ok(v.distanceTo(new THREE.Vector3(x, y, z)) < tolerance, v.toArray() + ' expected ' + [x, y, z]);
}

test('all 32 neon prints select distinct glass, fittings and enamel pans from the Blender library', async () => {
  const spill = new THREE.Texture();
  const signs = new NeonSigns(layout, { value: 0 }, { value: 1 }, bytes, async () => spill);
  await signs.ready;
  const b = new CityMeshBuilder(0, 0), chunk = signs.chunk(b), group = new THREE.Group();
  for (let id = 0; id < 32; id++) {
    b.print = neonPrint(id < 16 ? 'neon' : 'vneon', id % 16);
    b.front('neon', id, id + .8, 1, 3, 0);
  }
  assert.equal(b.finish().size, 0);
  const update = chunk.finish(group, 0, 120);
  assert.ok(update);
  update(new THREE.Vector3(16, 2, -6));
  const released = new Set<number>(), circuits = new Set<number>();
  for (let id = 0; id < 32; id++) {
    const mesh = group.getObjectByName('Bent neon ' + id);
    assert.ok(mesh instanceof THREE.InstancedMesh && mesh.userData.sharedGeometry);
    assert.equal(mesh.count, 1);
    const g: THREE.BufferGeometry = mesh.geometry;
    g.addEventListener('dispose', () => released.add(id));
    const position = g.getAttribute('position'), tube = g.getAttribute('_tube');
    assert.ok(g.index && g.index.count > 0 && g.index.count % 3 === 0);
    for (const name of ['position', 'normal', 'color', '_tube']) {
      const attr = g.getAttribute(name);
      assert.equal(attr.count, position.count, name);
      assert.ok(attr.array.every(Number.isFinite));
    }
    g.computeBoundingBox();
    const box = g.boundingBox!;
    vector(box.getCenter(new THREE.Vector3()).setZ(0), 0, 0, 0);
    // Meshopt rounds the pan edges by a fraction of a millimetre.
    vector(box.getSize(new THREE.Vector3()).setZ(0), id < 16 ? 1.6 : .9, id < 16 ? .8 : 3.6, 0, .002);
    assert.ok(box.min.z < -.04 && box.max.z > .05);
    const parts = new Set<number>();
    for (let i = 0; i < tube.count; i++) {
      assert.equal(tube.getZ(i), id);
      parts.add(tube.getX(i));
      if (tube.getX(i) === 1) {
        assert.ok(position.getZ(i) < 0, 'glass must project towards the viewer');
        circuits.add(tube.getY(i));
      } else assert.equal(tube.getY(i), 0);
    }
    assert.deepEqual(parts, new Set([-1, 0, 1]));
    mesh.dispose();
  }
  assert.deepEqual(circuits, new Set([0, 1, 2, 3]));
  assert.equal(released.size, 0);
  signs.dispose();
  assert.equal(released.size, 32);
});

test('shifted street corners preserve print orientation, leave lanterns alone and change detail once per crossing', async () => {
  const signs = new NeonSigns(layout, { value: 0 }, { value: 1 }, bytes, async () => new THREE.Texture());
  await signs.ready;
  const b = new CityMeshBuilder(1200, -330), group = new THREE.Group();
  const chunk = signs.chunk(b);
  b.frame(1207, 5, -322, Math.PI / 2);
  b.print = neonPrint('neon', 0);
  b.front('neon', -2, 2, 1, 3, -4);
  b.front('lamp', -2, 2, 1, 3, -4);
  b.print = neonPrint('vneon', 0);
  b.side('neon', 5, -2, -.5, 2, 8, 1);
  for (const kind of ['lantern', 'box', 'banner', 'nobori'] as const) {
    b.print = neonPrint(kind, 0);
    b.front('neon', -1, 1, 0, 1, 0);
  }
  const ordinary = b.finish();
  assert.equal(ordinary.get('lamp')!.index!.count, 6);
  assert.equal(ordinary.get('neon')!.index!.count, 24);
  const update = chunk.finish(group, 0, 120);
  assert.ok(update);
  const front = group.getObjectByName('Bent neon 0'), side = group.getObjectByName('Bent neon 16');
  const cards = group.getObjectByName('Distant neon');
  assert.ok(front instanceof THREE.InstancedMesh && side instanceof THREE.InstancedMesh && cards instanceof THREE.Mesh);
  const g: THREE.BufferGeometry = cards.geometry;
  const position = g.getAttribute('position'), normal = g.getAttribute('normal'), tube = g.getAttribute('_tube');
  // The first corner is bottom left when facing the cabinet. The next is bottom right.
  vector(new THREE.Vector3().fromBufferAttribute(position, 0), 2.995, 6, 6);
  vector(new THREE.Vector3().fromBufferAttribute(position, 1), 2.995, 6, 10);
  vector(new THREE.Vector3().fromBufferAttribute(position, 4), 6.5, 7, 2.995);
  vector(new THREE.Vector3().fromBufferAttribute(position, 5), 5, 7, 2.995);
  vector(new THREE.Vector3().fromBufferAttribute(normal, 0), -1, 0, 0);
  vector(new THREE.Vector3().fromBufferAttribute(normal, 4), 0, 0, -1);
  vector(new THREE.Vector3().fromBufferAttribute(tube, 4), -2, 0, 16);
  const matrix = new THREE.Matrix4();
  const approach = (distance: number) => update(new THREE.Vector3(1202.995 - distance, 7, -322));
  assert.equal(approach(44), 0);
  assert.equal(front.count, 0);
  const detail = approach(40);
  assert.equal(detail, front.geometry.index!.count / 3 - 2);
  assert.equal(front.count, 1);
  assert.equal(g.drawRange.count, 6);
  assert.equal(g.index!.getX(0), 4);
  front.getMatrixAt(0, matrix);
  vector(new THREE.Vector3(.8, -.4, 0).applyMatrix4(matrix), 2.995, 6, 6);
  const version = front.instanceMatrix.version;
  assert.equal(approach(45), detail);
  assert.equal(front.count, 1);
  assert.equal(front.instanceMatrix.version, version);
  assert.equal(approach(49), 0);
  assert.equal(front.count, 0);
  assert.equal(g.drawRange.count, 12);
  approach(-5);
  assert.equal(front.count, 0, 'back of the sign stays culled');
  update(new THREE.Vector3(1205.75, 10, -334));
  assert.equal(side.count, 1);
  assert.equal(g.drawRange.count, 6);
  assert.equal(g.index!.getX(0), 0);
  side.getMatrixAt(0, matrix);
  vector(new THREE.Vector3(.45, -1.8, 0).applyMatrix4(matrix), 6.5, 7, 2.995);
  signs.dispose();
});

test('paired sleeves share one wall light, turn off in daylight and release their slots on course change', async () => {
  const signs = new NeonSigns(layout, { value: 0 }, { value: 1 }, bytes, async () => new THREE.Texture());
  await signs.ready;
  const old = realLight.lamps.lens;
  const lights = realTubeLights.value;
  const b = new CityMeshBuilder(0, 0), group = new THREE.Group();
  const chunk = signs.chunk(b);
  b.frame(0, 0, 0, 0);
  b.print = neonPrint('vneon', 6);
  for (const x of [23, 9, 11, 3, 7]) {
    b.side('neon', x - .1, -1, 0, 2, 6, -1);
    b.side('neon', x + .1, -1, 0, 2, 6, 1);
  }
  const draw = chunk.finish(group, 0, 120)!;
  try {
    realLight.lamps.lens = 500;
    signs.beginFrame();
    draw(new THREE.Vector3(0, 4, 0));
    assert.deepEqual([0, 2, 4, 6].map(i => Math.floor(lights[i]!.x)), [3, 7, 9, 11]);
    assert.ok(lights[1]!.w > 0 && lights[1]!.z > 0);
    realLight.lamps.lens = 0;
    signs.beginFrame();
    draw(new THREE.Vector3(0, 4, 0));
    assert.ok([1, 3, 5, 7].every(i => lights[i]!.w === 0));
    realLight.lamps.lens = 500;
    signs.beginFrame();
    draw(new THREE.Vector3(0, 4, 0));
    assert.ok(lights[1]!.w > 0);
  } finally {
    realLight.lamps.lens = old;
    signs.dispose();
  }
  assert.ok([1, 3, 5, 7].every(i => lights[i]!.w === 0));
});

test('changing course keeps the original print while loading and releases a late spill texture', async () => {
  const texture = new THREE.Texture();
  let aborted = false, released = 0;
  texture.addEventListener('dispose', () => ++released);
  const signs = new NeonSigns(layout, { value: 0 }, { value: 1 },
    (_, signal) => new Promise<ArrayBuffer>((_, reject) => {
      signal.addEventListener('abort', () => { aborted = true; reject(signal.reason); });
    }), async () => texture);
  const b = new CityMeshBuilder(0, 0);
  const initial = signs.chunk(b);
  b.print = neonPrint('neon', 0);
  b.front('neon', 0, 1, 0, 1, 0);
  assert.equal(b.finish().get('neon')!.index!.count, 6);
  assert.equal(initial.finish(new THREE.Group(), 0, 120), undefined);
  signs.dispose();
  await signs.ready;
  assert.ok(aborted);
  assert.equal(released, 1);
  const late = new CityMeshBuilder(0, 0);
  signs.chunk(late);
  assert.equal(late.neonMount, undefined);
});
