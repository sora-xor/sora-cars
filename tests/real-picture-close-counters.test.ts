import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, type PeriodLot } from '../src/game/three/period-city/layout';
import { closeCounters, ShoppingStreet, shopModelPath } from '../src/game/three/period-city/mise';
import { shopTileIndex, shopTilePrint } from '../src/game/three/period-city/shop-tiles';
import { isStore } from '../src/game/three/period-city/shoten';

async function geometry(path: string) {
  const data = await readFile(new URL('../public/' + path, import.meta.url));
  return decodeModel(new Uint8Array(data).buffer);
}

function prints(g: THREE.BufferGeometry, key: string) {
  const s = g.getAttribute('_surface'), cells = new Set<number>();
  const shoten = isStore(key);
  for (let i = 0; i < s.count; i++) {
    if (s.getZ(i) < 4.5) continue;
    const u = s.getX(i), v = s.getY(i);
    assert.ok(u > 0 && u < 1 && v > 0 && v < 1, key);
    cells.add(!shoten ? Math.floor(u * 8) + 8 * Math.floor((1 - v) * 10)
      : v * 3680 > 1440 ? Math.floor(u * 6) + 6 * Math.floor((1 - v) * 3680 / 320)
      : 42 + Math.floor(u * 8) + 8 * (5 - Math.floor(v * 3680 / 240)));
  }
  return cells;
}

test('close counter exports fit the same shop, keep the artwork and decode without collapsed faces', async () => {
  assert.equal(new Set(closeCounters).size, 18);
  for (const key of closeCounters) {
    const [base, near] = await Promise.all([geometry(shopModelPath(key)), geometry('assets/models/close/' + key + '.glb')]);
    try {
      base.computeBoundingBox();
      near.computeBoundingBox();
      for (const end of ['min', 'max'] as const) {
        assert.ok(base.boundingBox![end].distanceTo(near.boundingBox![end]) < .02, key + ' fitting');
      }
      assert.deepEqual(prints(near, key), prints(base, key), key + ' artwork');
      const p = near.getAttribute('position'), n = near.getAttribute('normal'), index = near.index!;
      assert.ok(index.count > base.index!.count && index.count / 3 < 120000, key);
      for (const attr of [p, n, near.getAttribute('color'), near.getAttribute('_finish'), near.getAttribute('_surface')]) {
        assert.equal(attr.count, p.count, key);
        assert.ok(attr.array.every(Number.isFinite), key);
      }
      const v = new THREE.Vector3();
      for (let i = 0; i < n.count; i++) {
        assert.ok(Math.abs(v.fromBufferAttribute(n, i).lengthSq() - 1) < .01, key + ' normal');
      }
      const t = new THREE.Triangle();
      for (let i = 0; i < index.count; i += 3) {
        t.a.fromBufferAttribute(p, index.getX(i));
        t.b.fromBufferAttribute(p, index.getX(i + 1));
        t.c.fromBufferAttribute(p, index.getX(i + 2));
        assert.ok(t.getArea() > 0, key + ' triangle ' + i / 3);
      }
    } finally { base.dispose(); near.dispose(); }
  }
});

const layout = createPeriodCityLayout({
  length: 120, circuit: false,
  poses: [0, 60, 120].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 4 })),
}, { groundHeightAt: () => null });
const lot: PeriodLot = {
  id: 'shops', seed: 64, typology: 'shophouse', district: 'kanda', row: 1, side: 1, p: 40,
  x: 1270, base: 8, z: -320, yaw: Math.PI / 2, rise: 0, clearance: 1, width: 6, depth: 8, storeys: 2,
  footprint: { x: 1274, z: -320, yaw: Math.PI / 2, halfX: 3, halfZ: 4 },
};

async function counterFixture() {
  const calls: string[] = [];
  let complete!: (g: THREE.BufferGeometry) => void;
  const pending = new Promise<THREE.BufferGeometry>(resolve => { complete = resolve; });
  const street = new ShoppingStreet(layout, { value: 0 }, async () => new THREE.BoxGeometry(),
    undefined, undefined, undefined, undefined, undefined, undefined,
    async name => { calls.push(name); return pending; });
  await street.ready;
  const b = new CityMeshBuilder(1200, -300), group = new THREE.Group();
  group.position.set(b.originX, 0, b.originZ);
  const chunk = street.chunk(b)!;
  for (const z of [lot.z, lot.z + 35]) {
    b.frame(lot.x, lot.base, z, lot.yaw);
    b.print = shopTilePrint(shopTileIndex('buns'));
    assert.ok(chunk.room(lot, 'buns', -2.7, 2.7, 2.6, .12));
  }
  const card = new THREE.MeshBasicMaterial(), draw = chunk.finish(group, card)!;
  group.updateMatrixWorld(true);
  const close = new THREE.SphereGeometry(.1, 28, 14);
  close.setAttribute('_surface', close.getAttribute('normal').clone());
  let disposed = 0;
  close.addEventListener('dispose', () => disposed++);
  const batches = () => group.children.filter(m => m.name === 'Shōtengai / manju') as THREE.InstancedMesh[];
  const view = (d: number) => draw(new THREE.Vector3(lot.x - d, lot.base + 1.5, lot.z));
  const resolve = async () => { complete(close); await new Promise<void>(ok => setImmediate(ok)); };
  const dispose = () => {
    street.dispose();
    for (const o of group.children) {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      else if (o instanceof THREE.Mesh) o.geometry.dispose();
    }
    card.dispose();
  };
  return { batches, calls, close, dispose, disposed: () => disposed, resolve, view,
    prepare: () => chunk.prepareCounters() };
}

test('an opening block prepares only fitted trades once, without attaching stock early or delaying the base shop', async t => {
  const f = await counterFixture();
  t.after(f.dispose);
  f.prepare();
  f.prepare();
  assert.deepEqual(f.calls, ['manju']);
  f.view(5);
  assert.equal(f.batches().length, 1, 'the ordinary room stays in use during a slow request');
  assert.equal(f.batches()[0]!.count, 2);
  await f.resolve();
  f.prepare();
  f.view(13);
  assert.equal(f.batches().length, 1);
  f.view(8);
  const close = f.batches().find(m => m.geometry === f.close)!;
  assert.equal(close.count, 1);
  f.view(13);
  assert.equal(close.count, 1);
  f.view(15);
  assert.equal(close.count, 0);
  assert.deepEqual(f.calls, ['manju']);
});

test('prefetched counters are released even if the course changes before the driver reaches them', async () => {
  for (const late of [false, true]) {
    const f = await counterFixture();
    f.prepare();
    if (!late) await f.resolve();
    f.dispose();
    if (late) await f.resolve();
    f.prepare();
    assert.deepEqual(f.calls, ['manju']);
    assert.equal(f.disposed(), 1);
  }
});

test('close goods stream once and change only the nearby instance, retaining glass, light, placement and dye', async t => {
  const f = await counterFixture();
  t.after(f.dispose);
  f.view(30);
  assert.deepEqual(f.calls, []);
  f.view(20);
  const regular = f.view(4);
  const [base] = f.batches();
  assert.equal(base.count, 2);
  assert.deepEqual(f.calls, ['manju']);
  const transform = new THREE.Matrix4(), dye = new THREE.Color();
  base.getMatrixAt(0, transform);
  base.getColorAt(0, dye);
  const panes = base.parent!.getObjectByName('Omotedōri / glazing') as THREE.InstancedMesh;
  const count = panes.count;
  assert.ok(count > 0);
  await f.resolve();
  const detail = f.view(4);
  const near = f.batches().find(o => o.geometry === f.close)!;
  assert.equal(near.count, 1);
  assert.equal(base.count, 1);
  assert.equal(near.geometry.userData.close, true);
  assert.equal(near.material, base.material);
  assert.ok(near.castShadow && near.receiveShadow && near.userData.sharedGeometry);
  assert.equal(detail - regular, (f.close.index!.count - base.geometry.index!.count) / 3);
  assert.equal(near.matrixWorld.equals(base.matrixWorld), true);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  near.getMatrixAt(0, m);
  near.getColorAt(0, c);
  assert.deepEqual(m.elements, transform.elements);
  assert.ok(c.equals(dye));
  assert.equal(panes.count, count);
  f.view(12);
  assert.equal(near.count, 1);
  f.view(15);
  assert.equal(near.count, 0);
  assert.equal(base.count, 2);
  f.view(12);
  assert.equal(near.count, 0);
  f.view(6);
  assert.equal(near.count, 1);
  f.view(100);
  assert.equal(near.count + base.count + panes.count, 0);
  assert.equal(f.calls.length, 1);
});

test('course changes release both in-flight and resident high-detail meshes', async () => {
  for (const late of [false, true]) {
    const f = await counterFixture();
    f.view(7);
    if (!late) { await f.resolve(); f.view(7); }
    f.dispose();
    if (late) await f.resolve();
    assert.equal(f.disposed(), 1);
  }
});
