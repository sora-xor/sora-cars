import assert from 'node:assert/strict';
import test from 'node:test';
import { boardTrim } from '../src/game/three/period-city/board-trim';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';

test('flank advertisements leave party walls and the fire escape clear', () => {
  const b = new CityMeshBuilder(0, 0);
  for (const gap of [undefined, 0, .18]) boardTrim(b, 8, 3, 14, 8, 13.5, gap);
  for (const stair of [[1, 2.9], [7, 10], [14.1, 17]] as const) boardTrim(b, 8, 3, 14, 8, 13.5, 1.45, stair);
  assert.equal(b.triangles, 0);
});

test('both sides use the existing metal batch and keep hardware within the gap and outside the print', () => {
  for (const side of [-1, 1]) for (const gap of [.2, .5, 1.45]) {
    const b = new CityMeshBuilder(0, 0);
    const colour = b.tint('#401216').colour.clone();
    boardTrim(b, side * 8, 3, 14, 8, 13.5, gap, [15, 17]);
    assert.ok(b.colour.equals(colour));
    assert.ok(b.triangles < 250);
    const batches = b.finish();
    assert.deepEqual([...batches.keys()], ['metal']);
    const p = batches.get('metal')!.getAttribute('position');
    let reach = 0;
    for (let i = 0; i < p.count; i++) {
      const depth = side * p.getX(i) - 8, y = p.getY(i), z = p.getZ(i);
      assert.ok(depth >= 0 && depth <= gap / 2);
      assert.ok(y >= 7.5 && y <= 14 && z >= 2.6 && z <= 14.4);
      assert.ok(y <= 8 || y >= 13.5 || z <= 3 || z >= 14);
      reach = Math.max(reach, depth);
    }
    assert.ok(reach > (gap === 1.45 ? .6 : gap === .5 ? .22 : .08));
  }
});
