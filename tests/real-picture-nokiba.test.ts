import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { roofEquipment, roofInventory } from '../src/game/three/period-city/nokiba';

const inn: PeriodLot = {
  id: 'inn', seed: 67, row: 1, side: 1, p: 120, x: 0, z: 0, base: 0, yaw: 0, rise: 0,
  width: 16, depth: 11, storeys: 3, typology: 'ryokan', district: 'nikko', clearance: 3.6,
  footprint: { x: 0, z: 5.5, yaw: 0, halfX: 8, halfZ: 5.5 },
};

test('roof fittings arrive with baked finishes, intact faces and a base that sits through the roof', async t => {
  const parts = roofInventory([inn, { ...inn, typology: 'office' }, { ...inn, typology: 'warehouse' }]);
  assert.deepEqual([...parts].sort(), ['cooler', 'kemuri', 'monitor', 'onigawara', 'yagi']);
  assert.deepEqual([...roofInventory([{ ...inn, row: 2 }, { ...inn, typology: 'house' }])].sort(), ['onigawara', 'yagi']);
  let faces = 0;
  for (const name of parts) {
    const file = await readFile(new URL('../public/assets/models/nokiba/' + name + '.glb', import.meta.url));
    const geo = await decodeModel(new Uint8Array(file).buffer);
    t.after(() => geo.dispose());
    const p = geo.getAttribute('position'), index = geo.index!;
    for (const attr of ['position', 'normal', 'color', '_finish']) {
      const stream = geo.getAttribute(attr);
      assert.equal(stream.count, p.count, name);
      assert.ok(stream.array.every(Number.isFinite), name);
    }
    geo.computeBoundingBox();
    const box = geo.boundingBox!;
    assert.ok(box.min.y < 0 && box.max.y > .5 && box.max.y < 3.2, name);
    const triangle = new THREE.Triangle();
    for (let i = 0; i < index.count; i += 3) {
      triangle.a.fromBufferAttribute(p, index.getX(i));
      triangle.b.fromBufferAttribute(p, index.getX(i + 1));
      triangle.c.fromBufferAttribute(p, index.getX(i + 2));
      assert.ok(triangle.getArea() > 0, name);
    }
    faces += index.count / 3;
  }
  assert.ok(faces < 6500);
});

test('inn roof fittings vary independently, with outward facing pairs and a flue clear of both ends', () => {
  type Placement = Parameters<Parameters<typeof roofEquipment>[1]>;
  const variants = new Set<string>();
  for (let seed = 0; seed < 96; seed++) {
    const lot = { ...inn, seed, width: 5 + seed % 12 };
    const parts: Placement[] = [];
    const roof = roofEquipment('nara', (...p) => { parts.push(p); return true; });
    roof.craft(lot, 7, 2, .55);
    const ends = parts.filter(p => p[0] === 'onigawara');
    const smoke = parts.filter(p => p[0] === 'kemuri');
    variants.add(ends.length + '/' + smoke.length);
    for (const [, x, y, z, scale] of smoke) {
      assert.ok(Math.abs(x) + 1.31 * scale < lot.width / 2 - .3);
      assert.equal(y, 9);
      assert.equal(z, lot.depth / 2);
    }
    if (ends.length) {
      const [left, right] = ends;
      assert.equal(left[1], -right[1]);
      assert.deepEqual(left.slice(2, 7), right.slice(2, 7));
      assert.deepEqual([left[8], right[8]], [Math.PI, 0]);
    }
    parts.length = 0;
    roof.craft(lot, 7, 0, .55);
    assert.equal(parts.length, 0);
  }
  assert.deepEqual(variants, new Set(['0/0', '0/1', '2/0', '2/1']));
});

test('aerials share a bearing on both sides of the road and missing equipment retains the original roof', () => {
  const angles: number[] = [];
  let yaw = 0;
  const roof = roofEquipment('kyoto', (_part, _x, _y, _z, _sx, _sy, _sz, _paint, turn) => {
    angles.push(yaw + turn!);
    return true;
  });
  for (let seed = 0; seed < 80; seed++) {
    yaw = .82 + seed % 2 * Math.PI;
    roof.equipment('yagi', { ...inn, yaw, seed, typology: 'house' }, 1, 7, 4, 2.75);
  }
  assert.ok(angles.length > 50 && angles.length < 80);
  const spread = Math.max(...angles) - Math.min(...angles);
  assert.ok(spread > .1 && spread < .22);
  assert.equal(roof.equipment('cooler', { ...inn, width: 6 }, 0, 10, 3, 3.1), false);
  const missing = roofEquipment('tokyo', () => false);
  for (const item of ['cooler', 'yagi'] as const)
    assert.equal(missing.equipment(item, inn, 1, 10, 4, 3.1), false);
});
