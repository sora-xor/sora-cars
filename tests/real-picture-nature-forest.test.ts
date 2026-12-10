import assert from 'node:assert/strict';
import test from 'node:test';
import { FOREST_BANDS, FOREST_STRIDE, planForest, type ForestSite } from '../src/game/three/forest-mass';

/** A straight road north along +Z, 6 m from the centre line to each edge, wooded and clear everywhere. */
const site = (overrides: Partial<ForestSite> = {}): ForestSite => ({
  length: 2000, circuit: false, from: 0, to: 2000,
  pose: p => ({ x: 0, y: 0, z: p, heading: 0, width: 6 }),
  groundAt: () => 0, clear: () => true, wooded: () => true, lamps: [], season: 'autumn', ...overrides,
});
const beyond = (plan: Float32Array) => Array.from({ length: plan.length / FOREST_STRIDE }, (_, i) => Math.abs(plan[i * FOREST_STRIDE]!) - 6);

test('real picture forest: the momiji routes\' hills are planted past their own maple rows, at half the density', () => {
  const full = beyond(planForest(site())), hills = beyond(planForest(site({ verge: false, density: .5 })));
  const verge = FOREST_BANDS[0], past = full.filter(b => b > verge.to + 1);
  // No tree in the verge band (the flowering maples hold it); every tree past it is one the full plan has.
  assert.ok(hills.every(b => b > verge.to + 1), 'none in the verge band');
  assert.ok(hills.length > past.length * .4 && hills.length < past.length * .6, `${hills.length} of ${past.length}`);
  const kept = new Set(past.map(b => b.toFixed(4)));
  assert.ok(hills.every(b => kept.has(b.toFixed(4))), 'the same trees, thinned');
  // The default is unchanged (the round-25 plan).
  assert.deepEqual(beyond(planForest(site({ verge: true, density: undefined }))), full);
});

test('real picture forest: Irohazaka\'s slopes keep half their bands\' sugi, the rest maples in the same places (round 27)', () => {
  const species = (plan: Float32Array) => Array.from({ length: plan.length / FOREST_STRIDE }, (_, i) => plan[i * FOREST_STRIDE + 6]!);
  const place = (plan: Float32Array) => Array.from({ length: plan.length / FOREST_STRIDE }, (_, i) => `${plan[i * FOREST_STRIDE]!.toFixed(3)},${plan[i * FOREST_STRIDE + 2]!.toFixed(3)}`);
  const all = planForest(site({ verge: false, density: .35 })), half = planForest(site({ verge: false, density: .35, sugi: .5 }));
  const sugiAll = species(all).filter(s => s === 1).length, sugiHalf = species(half).filter(s => s === 1).length;
  assert.ok(sugiAll > 50, `${sugiAll} sugi`);
  assert.ok(sugiHalf > sugiAll * .38 && sugiHalf < sugiAll * .62, `${sugiHalf} of ${sugiAll}`);
  // The same trees stand in the same places: only the species changes.
  assert.deepEqual(place(half), place(all));
  // The default is unchanged.
  assert.deepEqual(species(planForest(site({ verge: false, density: .35, sugi: undefined }))), species(all));
});
