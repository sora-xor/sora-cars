import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PRACTICE_FIELDS, PURSE, applyAward, buyPart, fieldRivals, newGarage, practicePrizes, raceAward, setGarageGoal, type GarageSave,
} from '../src/game/garage-tech';
import { PLAYER_SLOT, PRACTICE_NAMES, practiceBuilds } from '../src/game/garage-grid';
import { newRunStats } from '../src/game/garage-feedback';
import { COURSE_TIPS, nextPick, nextPracticeStep, practicePick } from '../src/game/story-pit';
import { practiceResult, tuningUsage } from '../src/ui/garage-results';

test('each clean sector pays a quarter at the flag, with no change to story or the maximum prize', () => {
  const save = newGarage();
  for (const { id: field } of PRACTICE_FIELDS) for (const trackId of [0, 1, 2]) {
    const prize = practicePrizes(field, trackId);
    for (let count = 0; count <= 4; count++) {
      const run = { field, trackId, place: 1, cars: 8, clean: false, cleanSectors: count };
      const award = raceAward(save, run);
      assert.equal(award.clean, prize.clean * count / 4);
      assert.equal(award.total, prize.win + award.clean);
      assert.equal(raceAward(save, { ...run, finished: false }).total, 0);
      assert.equal(raceAward(save, { ...run, field: null }).clean, 0);
      assert.equal(raceAward(save, { ...run, field: null, clean: true }).clean, 1200);
    }
  }
  for (const cleanSectors of [-1, 1.1, 5, NaN]) {
    assert.throws(() => raceAward(save, { field: 'club', clean: true, cars: 8, place: 1, cleanSectors }), RangeError);
  }
});

test('a promotion raises lower purses without replacing the incentive to finish higher', () => {
  for (const { id: field } of PRACTICE_FIELDS) {
    const places = PURSE.map((_, i) => raceAward(newGarage(), { field, trackId: 2, cars: 8, place: i + 1, clean: false }).total);
    assert.ok(places.every((prize, i) => !i || prize < places[i - 1]!));
    const win = places[0]!;
    assert.equal(places[7], field === 'club' ? win / 6 : win / 4);
    assert.equal(places[1], win * 0.75);
    assert.equal(places[2], win * 7 / 12);
    const costs = fieldRivals(field, PRACTICE_NAMES.length, PLAYER_SLOT).flatMap(r => r ? [r.value] : []);
    assert.deepEqual(practiceBuilds(field), { min: Math.min(...costs), max: Math.max(...costs) });
  }
});

test('Hakone practice leaves the marginal turbo upgrades optional and respects a pinned route', () => {
  const build = (track: number) => COURSE_TIPS[track]!.plan.slice(0, -1)
    .reduce<GarageSave>(buyPart, { ...newGarage(), money: 1000000 });
  const hakone = COURSE_TIPS[0]!.plan.slice(0, -2).reduce<GarageSave>(buyPart, { ...newGarage(), money: 1000000 });
  assert.equal(nextPick(hakone, 0)?.id, 'turbo-twin');
  assert.equal(practicePick(hakone, 0, 'legends'), null);
  assert.equal(practicePick(build(0), 0, 'legends'), null);
  assert.equal(practicePick(build(1), 1, 'legends')?.id, 'turbo-antilag');
  assert.equal(nextPracticeStep(setGarageGoal(hakone, 'turbo-antilag'), 0, 'legends')?.part.id, 'turbo-big');
});

test('results prioritize the pinned project, apply the new wallet and never purchase a suggestion', () => {
  const pinned = setGarageGoal(newGarage(), 'chassis-lsd', 'chassis-rally');
  const start = buyPart(pinned, 'chassis-tyres');
  const stats = newRunStats();
  for (let i = 1; i <= 4; i++) stats.sectors.record(i, 4, i === 3, false);
  const award = raceAward(start, { place: 2, cars: 8, trackId: 0, field: 'club', clean: false, cleanSectors: stats.sectors.clean });
  const after = applyAward(start, award);
  assert.equal(nextPracticeStep(start, 0, 'club')?.shortfall, 6900);
  assert.equal(nextPracticeStep(after, 0, 'club')?.shortfall, 0);
  const receipt = practiceResult(after, award, 0, 'club', stats, 2);
  for (const text of ['CLEAN · 3/4', 'IMPACT', 'MECHANICAL LSD', 'BOOST CONTROLLER', 'CAN BUY', 'UNLOCKED']) assert.ok(receipt.includes(text), text);
  assert.deepEqual(after.owned, ['chassis-tyres']);
  assert.equal(nextPracticeStep({ ...after, stock: true }, 0, 'club'), null);
  assert.equal(tuningUsage(stats), '');
  const usage = tuningUsage({ ...stats, draftTicks: 45, driftEnergy: 125 });
  assert.match(usage, /1.5 S/);
  assert.match(usage, /12.5%/);
});

test('results distinguish a single pinned purchase from a conditional Lightweight suggestion', () => {
  const stats = newRunStats();
  for (let i = 1; i <= 4; i++) stats.sectors.record(i, 4, true, false);
  const receipt = (save: GarageSave) => practiceResult(save, raceAward(save, {
    place: 6, field: 'legends', cars: 8, trackId: 2, clean: false,
  }), 2, 'legends', stats, 6);
  const pin = receipt(setGarageGoal(newGarage(), 'chassis-tyres'));
  assert.match(pin, /PINNED GOAL/);
  assert.equal(pin.match(/SPORT TYRES/g)?.length, 1);
  const finished = COURSE_TIPS[2]!.plan.reduce<GarageSave>(buyPart, { ...newGarage(), money: 1000000 });
  const suggestion = receipt(finished);
  assert.match(suggestion, /FOR CLEAN RUNS/);
  assert.match(suggestion, /LIGHTWEIGHT/);
  assert.doesNotMatch(suggestion, /CREW PICK/);
});

test('only an eighth-place finish offers the previous field, at its actual third-place purse', () => {
  const save: GarageSave = { ...newGarage(), fields: ['club', 'touge', 'championship'] };
  const stats = newRunStats();
  stats.sectors.record(100, 100, false, false);
  function receipt(field: 'championship' | 'club', place: number, finished = true) {
    const award = raceAward(save, { field, trackId: 2, clean: true, place, cars: 8, finished });
    return practiceResult(save, award, 2, field, stats, place);
  }
  assert.match(receipt('championship', 8), /3RD IN TOUGE BATTLE · ¥5,600/);
  for (const result of [receipt('championship', 7), receipt('club', 8), receipt('championship', 8, false)]) {
    assert.doesNotMatch(result, /COMPARE FIELDS/);
  }
  assert.deepEqual(save.fields, ['club', 'touge', 'championship']);
});
