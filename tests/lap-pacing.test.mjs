import test from 'node:test';
import assert from 'node:assert/strict';
import { lapPacing } from '../scripts/lib/lap-pacing.mjs';

const series = (times, work) => times.map((at,i) => ({at,p:1000*i,callbackStart:at+2,sampledAt:at+2+(work[i]??10)}));

test('the first slow callback and a late browser refresh count separately', () => {
  const trace = series([0,33.4,50,100,116.7,133.4],[26,9,12,10,10]);
  const q = lapPacing(trace);
  assert.deepEqual(q, {
    medianCallbackMs:10, p95CallbackMs:26, overBudget:1, missed:2, lateAfterShort:1, long:1,
    longestCleanMs:33.4, fromMetres:3, toMetres:5,
    worst:{atMetres:2,intervalMs:50,callbackMs:12,waitMs:38},
  });
});

test('a final gap cannot extend a smooth section and the last callback has no interval', () => {
  assert.equal(lapPacing(series([1,17.6,34.3,67.7],[10,11,12,500])).longestCleanMs,33.3);
  assert.equal(lapPacing(series([0,50,100],[10,10])).longestCleanMs,0);
  assert.equal(lapPacing(series([0,16.7,33.4,50],[10,10,10])).longestCleanMs,50);
  assert.throws(()=>lapPacing(series([0],[])),RangeError);
});
