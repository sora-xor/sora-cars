import assert from 'node:assert/strict';
import test from 'node:test';
import { PRACTICE_SECTORS, PracticeSectors, hardImpact } from '../src/game/practice-sectors';

test('a clean sector counts only at its exact boundary, including fractional distances', () => {
  const race = new PracticeSectors();
  assert.equal(PRACTICE_SECTORS, 4);
  assert.deepEqual(race.sectors, ['current', 'ahead', 'ahead', 'ahead']);
  for (let i = 1; i <= 4; i++) {
    const boundary = 101 * i / 4;
    race.record(boundary - 0.01, 101, false, false);
    assert.equal(race.clean, i - 1);
    race.record(boundary, 101, false, false);
    assert.equal(race.completed, i);
    assert.equal(race.clean, i);
  }
  assert.deepEqual(race.sectors, ['clean', 'clean', 'clean', 'clean']);
});

test('a hard impact on a crossing tick affects only the sector being finished', () => {
  const race = new PracticeSectors();
  race.record(25, 100, true, false);
  race.record(50, 100, false, false);
  race.record(55, 100, true, false);
  assert.deepEqual(race.sectors, ['damage', 'clean', 'damage', 'ahead']);
  assert.equal(race.completed, 2);
  race.record(75, 100, false, false);
  race.record(100, 100, false, false);
  assert.deepEqual(race.sectors, ['damage', 'clean', 'damage', 'clean']);
  assert.equal(race.clean, 2);
});

test('off-road time accumulates across excursions and resets at each gate', () => {
  const race = new PracticeSectors();
  for (let i = 0; i < 30; i++) race.record(i, 120, false, true);
  race.record(30, 120, false, false);
  for (let i = 0; i < 30; i++) race.record(30 + i, 120, false, true);
  race.record(59, 120, false, false);
  race.record(60, 120, false, true);
  assert.deepEqual(race.sectors, ['clean', 'offroad', 'current', 'ahead']);
  for (let i = 0; i < 31; i++) race.record(75, 120, false, true);
  assert.equal(race.sectors[2], 'offroad');
  race.record(90, 120, true, false);
  race.record(120, 120, false, false);
  assert.deepEqual(race.sectors, ['clean', 'offroad', 'damage', 'clean']);
  assert.equal(race.clean, 2);
});

test('reversing cannot reclaim a gate or escape the next sector’s impact penalty', () => {
  const race = new PracticeSectors();
  race.record(25, 100, false, false);
  race.record(-5, 100, true, false);
  race.record(25, 100, false, false);
  assert.equal(race.completed, 1);
  assert.equal(race.clean, 1);
  race.record(50, 100, false, false);
  assert.deepEqual(race.sectors, ['clean', 'damage', 'current', 'ahead']);
});

test('a multi-gate tick counts the hit once, and the last gate freezes the result', () => {
  const race = new PracticeSectors();
  race.record(76, 100, true, false);
  assert.equal(race.completed, 3);
  assert.equal(race.clean, 2);
  assert.deepEqual(race.sectors, ['damage', 'clean', 'clean', 'current']);
  race.record(103, 100, false, false);
  race.record(0, 100, true, true);
  race.record(200, 100, true, true);
  assert.equal(race.completed, 4);
  assert.equal(race.clean, 3);
  assert.deepEqual(race.sectors, ['damage', 'clean', 'clean', 'clean']);
});

test('rail wear and soft nudges are allowed up to the driving model’s impact thresholds', () => {
  for (const kind of ['wall', 'car', 'prop'] as const) {
    const limit = kind === 'wall' ? 8 : 6;
    assert.equal(hardImpact({ kind, strength: limit }), false);
    assert.equal(hardImpact({ kind, strength: limit + 0.01 }), true);
  }
  for (const kind of ['scrape', 'part', 'recover', 'finish', 'wreck'] as const) {
    assert.equal(hardImpact({ kind, strength: 100 }), false);
  }
});
