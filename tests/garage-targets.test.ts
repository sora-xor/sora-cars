import test from 'node:test';
import assert from 'node:assert/strict';
import { PRACTICE_FIELDS, newGarage, practiceTargets, raceAward } from '../src/game/garage-tech';

test('opening purchases give reachable practice targets', () => {
  // A cage leaves the starter garage ¥5,100 short of sport tyres. Tyres leave nothing toward an intake.
  assert.deepEqual(practiceTargets('club', 0, 5100), { standard: { place: 3 }, clean: { place: 5 }, sectors: 3 });
  assert.deepEqual(practiceTargets('club', 2, 6900), { standard: { wins: 2 }, clean: { place: 1 }, sectors: 4 });
  for (const invalid of [0, -1, 1.5, NaN, Infinity]) assert.throws(() => practiceTargets('club', 0, invalid), RangeError);
});

test('practice targets match each actual payout and the next yen above it', () => {
  const save = newGarage();
  for (const { id: field } of PRACTICE_FIELDS) for (const trackId of [0, 1, 2]) for (const clean of [false, true]) {
    const target = (amount: number) => practiceTargets(field, trackId, amount)[clean ? 'clean' : 'standard'];
    const payout = (place: number) => raceAward(save, { field, trackId, place, cars: 8, finished: true, clean }).total;
    for (let place = 1; place <= 8; place++) {
      assert.deepEqual(target(payout(place)), { place });
      assert.deepEqual(target(payout(place) + 1), place === 1 ? { wins: 2 } : { place: place - 1 });
    }
    assert.deepEqual(target(1), { place: 8 });
    assert.deepEqual(target(3 * payout(1)), { wins: 3 });
    assert.deepEqual(target(3 * payout(1) + 1), { wins: 4 });
  }
});

test('the cheaper funding route requires exactly the displayed number of clean sectors', () => {
  const save = newGarage();
  assert.deepEqual(practiceTargets('club', 0, 6900), { standard: { place: 2 }, clean: { place: 3 }, sectors: 2 });
  for (const { id: field } of PRACTICE_FIELDS) for (const trackId of [0, 1, 2]) {
    const payout = (place: number, cleanSectors: number) =>
      raceAward(save, { field, trackId, place, cars: 8, clean: false, cleanSectors }).total;
    for (let shortfall = 1; shortfall <= 84000; shortfall += 97) {
      const { standard, clean, sectors } = practiceTargets(field, trackId, shortfall);
      const wins = 'wins' in clean ? clean.wins : 1;
      const position = 'place' in clean ? clean.place : 1;
      const base = wins * payout(position, 0);
      const perSector = payout(position, 1) - payout(position, 0);
      assert.ok(sectors >= 0 && sectors <= 4 * wins);
      assert.ok(base + perSector * sectors >= shortfall);
      if (sectors) assert.ok(base + perSector * (sectors - 1) < shortfall);
      else assert.deepEqual(standard, clean);
    }
  }
});
