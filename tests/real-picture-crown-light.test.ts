import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import fields from '../src/game/three/real/crown-light.json';
import { crownTransfer } from '../src/game/three/real/nature-transfer';
import { buildStreetTree, realForestTemplates, STREET_SPECIES } from '../src/game/three/real/nature-trees';

test('Blender probes distinguish the sheltered underside from the top of all six trees', () => {
  assert.equal(Object.keys(fields).length, 6);
  for (const field of Object.values(fields)) {
    const bytes = Buffer.from(field.samples, 'base64');
    const plane = field.across ** 2;
    assert.equal(bytes.length, plane * field.layers * 4);
    const up = (layer: number) => {
      let light = 0;
      for (let i = 0; i < plane; i++) light += bytes[4 * (layer * plane + i) + 1]!;
      return light / plane;
    };
    assert.ok(up(0) < 127 && up(field.layers - 1) > 128);
    const exposure = bytes.filter((_, i) => i % 4 === 3);
    assert.ok(Math.max(...exposure) >= 250 && Math.min(...exposure) < 30);
  }
});

test('the trilinear lookup preserves axes and clamps points beyond the tips', () => {
  const { across, low, high, radius, samples } = fields.maple;
  const grid = Buffer.from(samples, 'base64');
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([
    -2*radius,low-1,-2*radius,
    2*radius,high+1,2*radius,
    -radius+radius/(across-1),low,-radius,
  ],3));
  const light = crownTransfer(g,'maple').getAttribute('natureTransfer');
  assert.ok(light.normalized && light.array instanceof Uint8Array);
  for (let c = 0; c < 4; c++) {
    assert.equal(light.array[c],grid[c]);
    assert.equal(light.array[4+c],grid[grid.length-4+c]);
    assert.ok(Math.abs(light.array[8+c]! - (grid[c]! + grid[c+4]!)/2) <= .51);
  }
  g.dispose();
});

test('forest and street leaves have one directional visibility sample per vertex at every distance', t => {
  const trees = realForestTemplates();
  const street = [...STREET_SPECIES,'sakura','maple','sugi'] as const;
  const all = [...trees, ...street.flatMap(kind => ([0,1,2] as const).map(level => buildStreetTree(kind,9,level)))];
  t.after(() => all.forEach(({bark,leaves}) => { bark.dispose(); leaves.dispose(); }));
  for (const {leaves} of all) {
    const field = leaves.getAttribute('natureTransfer');
    assert.equal(field.count,leaves.getAttribute('position').count);
    assert.equal(field.itemSize,4);
    assert.ok(field.normalized && field.array instanceof Uint8Array);
    assert.ok(new Set(field.array.filter((_,i) => i%4 === 3)).size > 18);
  }
  const cedar = trees.slice(3,6);
  assert.ok(cedar[2]!.leaves.index!.count < cedar[1]!.leaves.index!.count);
  const first = (g: THREE.BufferGeometry) => g.getAttribute('natureTransfer').array.slice(0,16);
  assert.deepEqual(first(cedar[1]!.leaves),first(cedar[2]!.leaves));
});
