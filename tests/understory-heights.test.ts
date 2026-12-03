import test from 'node:test';
import assert from 'node:assert/strict';
import { retainedPlantHeights } from '../src/game/three/undergrowth';

test('retained roots resample only the positions that change when plant batches clip', () => {
  const samples: number[] = [];
  let calls = 0;
  const ground = (x: number, z: number) => { calls++; return x * 10 + z; };
  const place = (roots: [number, number][]) => {
    const height = retainedPlantHeights(samples, ground);
    return roots.map(([x, z]) => height(x, z));
  };
  assert.deepEqual(place([[1, 2], [3, 4], [5, 6]]), [12, 34, 56]);
  assert.equal(calls, 3);
  assert.deepEqual(place([[1, 2], [3, 4], [5, 6]]), [12, 34, 56]);
  assert.equal(calls, 3);
  assert.deepEqual(place([[1, 2], [3, 5], [7, 6]]), [12, 35, 76]);
  assert.equal(calls, 5);
  assert.deepEqual(place([[1, 2], [3, 5], [7, 6]]), [12, 35, 76]);
  assert.equal(calls, 5);
  assert.equal(samples.length, 9);
});
