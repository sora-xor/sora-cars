import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, type PeriodLot } from '../src/game/three/period-city/layout';
import { ShopChunk, ShoppingStreet, shopModelPath } from '../src/game/three/period-city/mise';
import { shopGlass, storefronts, streetShop, thresholds, type Store } from '../src/game/three/period-city/shoten';

const lot: PeriodLot = {
  id: 'shōten', seed: 71, typology: 'shophouse', district: 'kanda', row: 1, side: 1, p: 40,
  x: 0, base: 0, z: 0, yaw: 0, rise: 0, clearance: 3, width: 6, depth: 8, storeys: 2,
  footprint: { x: 0, z: 4, yaw: 0, halfX: 3, halfZ: 4 },
};
const trade: Record<Store, string> = {
  tsukemono: 'pickles', ko: 'incense', fude: 'brushes', tofu: 'tofu', tatami: 'tatami', engawa: 'bench',
  uoya: 'fishmonger', game: 'arcade', sentaku: 'cleaner', jun: 'snack', men: 'ramen', manju: 'buns',
};

test('compressed shop meshes preserve the stock, lighting and printed paper without collapsed triangles', async t => {
  const sheet = await readFile(new URL('../public/assets/models/shoten/labels.webp', import.meta.url));
  assert.equal(sheet.toString('ascii', 8, 12), 'WEBP');
  const merchandise = new Set<number>();
  const organic = new Set<number>();
  for (const key of storefronts) {
    const file = new URL('../public/' + shopModelPath(key), import.meta.url);
    const g = await decodeModel(new Uint8Array(await readFile(file)).buffer);
    t.after(() => g.dispose());
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    assert.ok(min.distanceTo(new THREE.Vector3(-2.7, 0, 0)) < .004, key);
    assert.ok(max.distanceTo(new THREE.Vector3(2.7, 2.6, 2.58)) < .004, key);
    const p = g.getAttribute('position'), index = g.index!, f = g.getAttribute('_finish'), s = g.getAttribute('_surface');
    assert.ok(index.count / 3 < 10000, key);
    for (const channel of [p, f, s, g.getAttribute('normal'), g.getAttribute('color')]) {
      assert.equal(channel.count, p.count);
      assert.ok(channel.array.every(Number.isFinite), key);
    }
    let prints = 0, dyed = 0, lit = 0;
    const cell = new Int16Array(p.count).fill(-1);
    const cool = ['game', 'sentaku', 'tatami', 'tofu', 'uoya'].includes(key);
    for (let i = 0; i < p.count; i++) {
      if (f.getY(i) < 0) dyed++;
      if (s.getZ(i) > 4.5) {
        prints++;
        assert.ok(s.getX(i) > 0 && s.getX(i) < 1 && s.getY(i) > 0 && s.getY(i) < 1, key);
        const x = s.getX(i) * 1920, y = s.getY(i) * 3680;
        const stock = y < 1440, span = stock ? 240 : 320;
        const bottom = stock ? y : y - 1440;
        for (const v of [x % span, bottom % span]) {
          assert.ok(v > 8 && v < span - 8, key + ' ink outside printable area');
        }
        cell[i] = stock
          ? 42 + 8 * (5 - Math.floor(bottom / span)) + Math.floor(x / span)
          : 6 * (6 - Math.floor(bottom / span)) + Math.floor(x / span);
        if (stock) merchandise.add(cell[i]!);
        if (s.getZ(i) === 5.25) organic.add(cell[i]!);
        else assert.equal(s.getZ(i), 5, key);
      } else if ((cool ? s.getY(i) : s.getX(i)) > .03) lit++;
    }
    assert.ok(prints >= 4 && lit > 100 && dyed > 0, key);
    const tri = new THREE.Triangle();
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      tri.a.fromBufferAttribute(p, a);
      tri.b.fromBufferAttribute(p, b);
      tri.c.fromBufferAttribute(p, c);
      assert.ok(tri.getArea() > 0, key);
      assert.equal(cell[a], cell[b], key);
      assert.equal(cell[a], cell[c], key);
      if (cell[a]! >= 0) assert.ok(s.getZ(a) === s.getZ(b) && s.getZ(a) === s.getZ(c), key);
    }
  }
  assert.equal(merchandise.size, 48);
  assert.deepEqual(organic, new Set([48, 49, 50, 51, 52, 53, 55, 60, 61, 62, 63, 64, 65, 66, 76, 77, 84]));
});

test('street glass follows each recessed shop and leaves the entrance and open counters clear at both distances', t => {
  const g = new THREE.BoxGeometry(), paint = new THREE.MeshBasicMaterial();
  t.after(() => { g.dispose(); paint.dispose(); });
  const glazed = new Set(['ko', 'fude', 'sentaku', 'jun', 'men', 'manju']);
  for (const key of storefronts) {
    const b = new CityMeshBuilder(0, 0);
    b.frame(4, 0, 7, .56);
    const chunk = new ShopChunk(b, new Map([[key, g]]), paint, paint, paint);
    const [door, sill, recess] = thresholds[key];
    assert.ok(chunk.room(lot, trade[key], -2.16, 2.16, 2.6, .12), key);
    assert.ok(chunk.obstructed(door * .8, -.52, .02), key);
    for (const [a, c, bottom, top, z] of shopGlass[key] ?? []) {
      assert.ok(c > a && (c < door - .54 || a > door + .54), key);
      assert.ok(bottom > sill && top > bottom && z > 0 && z < recess, key);
    }
    const group = new THREE.Group();
    const draw = chunk.finish(group, paint)!;
    const glass = group.getObjectByName('Omotedōri / glazing') as THREE.InstancedMesh | undefined;
    const near = group.getObjectByName('Shōtengai / ' + key) as THREE.InstancedMesh;
    const far = group.getObjectByName('Shōtengai / distant fronts') as THREE.Mesh;
    t.after(() => { glass?.dispose(); near.dispose(); far.geometry.dispose(); });
    for (const [z, visible] of [[110, 0], [3, 1], [67, 1], [110, 0], [67, 0], [3, 1]]) {
      draw(new THREE.Vector3(4, 1, z));
      assert.equal(near.count, visible, key);
      assert.equal(glass?.count ?? 0, glazed.has(key) ? visible * 2 : 0, key);
      // Three starts with an unbounded draw range until the first swap.
      const drawn = Math.min(far.geometry.drawRange.count, far.geometry.index!.count);
      assert.equal(drawn, (1 - visible) * 6, key);
    }
  }
});

test('a wide café can take booths, a narrow one retains its counter and adjacent shops vary predictably', () => {
  const pick = (x: number, width: number) => Array.from({ length: 40 }, (_, i) => streetShop('kissaten', i, x, width));
  assert.deepEqual(new Set(pick(0, 4.2)), new Set([undefined]));
  assert.deepEqual(new Set(pick(0, 5)), new Set(['jun', undefined]));
  assert.deepEqual(pick(0, 5), pick(0, 5));
  assert.notDeepEqual(pick(0, 5), pick(5, 5));
  assert.equal(streetShop('clocks', 3, 0, 5), undefined);
});

test('the mountain pass skips shop prints and switching routes releases a late texture exactly once', async () => {
  const layout = createPeriodCityLayout({
    length: 120, circuit: false,
    poses: [0, 60, 120].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 4 })),
  }, { groundHeightAt: () => null });
  let reads = 0, released = 0;
  const read = async () => {
    reads++;
    const sheet = new THREE.Texture();
    sheet.addEventListener('dispose', () => released++);
    return sheet;
  };
  for (const site of [{ ...layout, street: { ...layout.street, mountainWoods: 'irohazaka' as const } }, layout]) {
    const shops = new ShoppingStreet(site, { value: 0 }, async () => new THREE.BoxGeometry(),
      undefined, undefined, undefined, undefined, read);
    shops.dispose();
    await shops.ready;
    assert.equal(reads, site === layout ? 1 : 0);
    assert.equal(released, reads);
  }
});
