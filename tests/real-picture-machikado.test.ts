import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { tentFrame } from '../src/game/three/period-city/horomaku';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { cornerDoors, cornerShop, cornerShops, shopCentres } from '../src/game/three/period-city/machikado';
import { ShopChunk, shopModelPath } from '../src/game/three/period-city/mise';
import { crownSky, shootLight } from '../src/game/three/real/shoot-light';
import grove from '../src/game/three/real/yamanami.json';

const lot: PeriodLot = {
  id: 'bay', seed: 71, typology: 'shophouse', district: 'kanda', row: 1, side: 1, p: 40,
  x: 0, base: 0, z: 0, yaw: 0, rise: 0, clearance: 3, width: 6, depth: 8, storeys: 2,
  footprint: { x: 0, z: 4, yaw: 0, halfX: 3, halfZ: 4 },
};
const trades = { kado: 'tobacco', pan: 'bakery', senbei: 'crackers', shokudo: 'tonkatsu',
  hana: 'flowers', sensu: 'fans', nurimono: 'lacquer', tomoshibi: 'lanterns' };

test('eight shop interiors stay in their bays and the doorway, reflecting panes and distant artwork move together', async t => {
  const paint = new THREE.MeshBasicMaterial();
  t.after(() => paint.dispose());
  for (const key of cornerShops) {
    const file = new URL('../public/' + shopModelPath(key), import.meta.url);
    const g = await decodeModel(new Uint8Array(await readFile(file)).buffer);
    t.after(() => g.dispose());
    const pos = g.getAttribute('position');
    const idx = g.index!;
    for (const channel of ['position', 'normal', 'color', '_finish', '_surface']) {
      const values = g.getAttribute(channel);
      assert.ok(values.array.every(Number.isFinite), key);
      assert.equal(values.count, pos.count);
    }
    const surface = g.getAttribute('_surface');
    const lit = [0, 0];
    for (let i = 0; i < pos.count; i++) {
      if (surface.getX(i) > .03) lit[0]++;
      if (surface.getY(i) > .03) lit[1]++;
      assert.ok(surface.getZ(i) >= 0 && surface.getZ(i) <= 4, 'no print atlas coordinates');
    }
    const warm = !['hana', 'pan', 'kado'].includes(key);
    assert.equal(lit[0] > 20, warm, key + ' warm strips');
    assert.equal(lit[1] > 20, !warm || key === 'shokudo', key + ' fluorescent strips');
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    assert.ok(min.x > -2.704 && max.x < 2.704 && min.y > -.004 && max.y < 2.604, key);
    assert.ok(min.z > -.004 && max.z >= 2.5 && max.z < 2.59, key);
    assert.ok(idx.count / 3 < 10000, key);
    const tri = new THREE.Triangle();
    for (let i = 0; i < idx.count; i += 3) {
      tri.a.fromBufferAttribute(pos, idx.getX(i));
      tri.b.fromBufferAttribute(pos, idx.getX(i+1));
      tri.c.fromBufferAttribute(pos, idx.getX(i+2));
      assert.ok(tri.getArea() > 0, key);
    }
    const b = new CityMeshBuilder(0, 0);
    b.frame(4, 0, 7, .56);
    const chunk = new ShopChunk(b, new Map([[key, g]]), paint, paint, paint);
    assert.equal(chunk.room(lot, trades[key], -2.7, 2.7, 2.6, .12), true, key);
    assert.deepEqual(cornerDoors[key], [shopCentres[key], 1.1]);
    assert.ok(chunk.obstructed(shopCentres[key], -.52, .02), key);
    const group = new THREE.Group();
    const draw = chunk.finish(group, paint)!;
    const pane = group.getObjectByName('Omotedōri / glazing') as THREE.InstancedMesh;
    const room = group.getObjectByName('Shōtengai / ' + key) as THREE.InstancedMesh;
    const far = group.getObjectByName('Shōtengai / distant fronts') as THREE.Mesh;
    t.after(() => { pane.dispose(); pane.geometry.dispose(); room.dispose(); far.geometry.dispose(); });
    draw(new THREE.Vector3(4, 1, 4));
    assert.equal(room.count, 1);
    assert.equal(pane.count, 4);
    assert.equal(far.geometry.drawRange.count, 0);
    draw(new THREE.Vector3(4, 1, 102));
    assert.equal(room.count + pane.count, 0);
    assert.equal(far.geometry.drawRange.count, 6);
  }
});

test('neighbouring souvenir windows mix regional crafts without changing a trade on a rebuild', () => {
  const choices = Array.from({ length: 48 }, (_, i) => cornerShop('souvenirs', i, -.81));
  assert.deepEqual(new Set(choices), new Set([undefined, 'tomoshibi', 'sensu', 'nurimono']));
  assert.deepEqual(choices, choices.map((_, i) => cornerShop('souvenirs', i, -.81)));
  assert.ok(choices.some((a, i) => a !== cornerShop('souvenirs', i, 3.91)));
  assert.equal(cornerShop('electronics', 2, 0), undefined);
});

test('both canvas profiles meet the valance, hold the print upright and return to the same wall', () => {
  const forms = new Set<number>();
  for (let seed = 0; seed < 24; seed++) {
    const b = new CityMeshBuilder(0, 0);
    b.frame(0, 0, 0, 0);
    if (!tentFrame(b, seed, -2, 2, 3.4, 1, .9, new THREE.Color('#933431'), 1)) continue;
    const geometry = b.finish(), cloth = geometry.get('awning')!;
    const p = cloth.getAttribute('position'), uv = cloth.getAttribute('uv');
    forms.add(p.count);
    cloth.computeBoundingBox();
    assert.ok(Math.abs(cloth.boundingBox!.min.y - 2.24) < .0001);
    assert.ok(Math.abs(cloth.boundingBox!.min.z + 1) < .0001);
    assert.ok(Math.abs(cloth.boundingBox!.max.z) < .0001);
    for (let i = 0; i < p.count; i += 4) {
      assert.ok(uv.getY(i) < uv.getY(i+2));
      if (i) assert.equal(uv.getY(i+2), uv.getY(i-4));
    }
    for (const g of geometry.values()) g.dispose();
  }
  assert.deepEqual(forms, new Set([16,28]));
});

test('every Blender shoot receives its own measured sky direction and the canopy wraps through a full turn', () => {
  for (const kind of Object.keys(grove) as (keyof typeof grove)[]) {
    const light = grove[kind].fans.map((_, i) => {
      const t = shootLight(kind, i);
      assert.ok(t.y > 0 && Math.abs(Math.hypot(t.x,t.y,t.z)-1) < .01);
      return t.light;
    });
    assert.ok(Math.max(...light) - Math.min(...light) > .4);
    for (const y of [0, .1, .38, .6, 1]) {
      const a = crownSky(kind, y, -.28), b = crownSky(kind, y, -.28 + Math.PI*2);
      assert.ok(Math.abs(a-b) < 1e-6);
    }
  }
});
