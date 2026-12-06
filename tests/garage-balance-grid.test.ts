import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DRIVER_SKILLS, NEUTRAL_STYLE } from '../src/game/drive/ai';
import { driverStyle } from '../src/game/drive/drivers';
import { GRID_LANES, PLAYER_SLOT, PRACTICE_NAMES, PRACTICE_SKILLS, garageRace } from '../src/game/garage-grid';
import { CREW, RIVALS, CHAPTERS, chapterPosition, storyGrid } from '../src/game/story';
import { PRACTICE_FIELDS, fieldRivals, newGarage, rivalBuild, storyRivals, tuneFor } from '../src/game/garage-tech';
import { pitBriefing } from '../src/game/story-pit';
import { STOCK_TUNE } from '../src/game/tuned-engine';
import { DriveStatus } from '../src/game/drive/race';
import { cleanRun, laneShift, packSetup, raceSeed, storyGarage, watching, type GarageRun } from './helpers/garage-drivers';
import { packGrid } from './helpers/garage-balance';

// The balance report is only worth its limits if the harness races what a player meets. Until December 2026 it raced
// every rival with the neutral racecraft style and the same mistake dice in every race, while the game gave each its
// named driver's style (drivers.ts) and a fresh seed per race. The game and the harness now take every local race's
// grid from one builder, garage-grid.ts `garageRace`.

const arcade = CHAPTERS.filter(chapter => chapter.trackId !== undefined);
const tuned = tuneFor(rivalBuild('power', 180000));

test('practice and story races put the right drivers and cars on the grid', () => {
  // main.ts needs a browser, so only its wiring is read: the grid from garageRace with the EQUAL CARS switch and the
  // garage's tune, and every part of the race (names, slot, rivals, cars, AI drivers) taken from that grid.
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8').replace(/\s+/g, ' ');
  assert.match(main, /const grid = imported \? null : garageRace\(storyRun !== null \? \{ story: storyRun \} : \{ field: raceField! \}, garageSave\.stock, garageTune\(garageSave\)\);/,
    'main.ts starts its practice and story races from garageRace');
  for (const use of ['raceNames = grid ? [...grid.names]', 'playerSlot = grid ? grid.playerSlot', 'raceRivals = grid ? [...grid.rivals]', 'const tunes = grid ? [...grid.tunes]',
    'new DriveAI(grid ? grid.drivers : garageDrivers(raceNames, []), Math.floor(Math.random() * 0x100000000))',
    // A fast-forward to the flag stops the clean-run bookkeeping for good (the harness's `watching`).
    "while (accumulated >= 1 / 30 && view === 'race' && !wreckFinish)"]) {
    assert.ok(main.includes(use), `main.ts races the grid it built: ${use}`);
  }
  // Practice: the crew, YOU in slot 6 and the guest; the field's rivals at their skills in their cars, each driver as
  // its named self.
  assert.deepEqual(PRACTICE_NAMES, [...CREW.map(c => c.name.ja), 'YOU', 'SORAゲスト']);
  for (const field of PRACTICE_FIELDS) {
    const race = garageRace({ field: field.id }, false, tuned), rivals = fieldRivals(field.id, 8, 6);
    assert.deepEqual([race.names, race.playerSlot, race.rivals], [PRACTICE_NAMES, PLAYER_SLOT, rivals], field.id);
    assert.equal(race.names[race.playerSlot], 'YOU');
    race.tunes.forEach((tune, slot) => assert.deepEqual(tune, slot === 6 ? tuned : rivals[slot]!.tune, `${field.id} slot ${slot}`));
    race.drivers.forEach((driver, slot) => assert.deepEqual(driver, { ...rivals[slot] ? DRIVER_SKILLS[rivals[slot]!.skill] : PRACTICE_SKILLS[slot], lane: GRID_LANES[slot],
      style: driverStyle(PRACTICE_NAMES[slot]!) }, `${field.id} slot ${slot}`));
  }
  assert.ok(garageRace({ field: 'legends' }, false, tuned).drivers[3]!.style === driverStyle('雲野ダイチ') && driverStyle('雲野ダイチ') !== NEUTRAL_STYLE, 'Daichi races as Daichi');
  // Story: the chapter's grid and rivals, Rei and Toru as themselves.
  for (const chapter of arcade) {
    const index = chapterPosition(chapter.id), race = garageRace({ story: index }, false, tuned), rivals = storyRivals(chapter.id, 8, 6);
    assert.deepEqual([race.names, race.playerSlot, race.rivals], [storyGrid(index), PLAYER_SLOT, rivals], `chapter ID ${chapter.id}`);
    race.tunes.forEach((tune, slot) => assert.deepEqual(tune, slot === 6 ? tuned : rivals[slot]!.tune));
    race.drivers.forEach((driver, slot) => slot !== 6 && assert.deepEqual(driver, { ...DRIVER_SKILLS[rivals[slot]!.skill], lane: GRID_LANES[slot], style: driverStyle(race.names[slot]!) }));
  }
  const showdown = garageRace({ story: chapterPosition(10) }, false, tuned);
  assert.deepEqual([showdown.drivers[5]!.style, showdown.drivers[7]!.style], [driverStyle(RIVALS[0]!.name.ja), driverStyle(RIVALS[1]!.name.ja)], 'Rei and Toru race as themselves');
  assert.notDeepEqual(showdown.drivers[5]!.style, NEUTRAL_STYLE);
});

test('equal cars take the parts away and keep the story’s drivers', () => {
  // A story race with equal cars: every car stock (the player's too), every driver at the chapter's skill.
  for (const chapter of arcade) {
    const index = chapterPosition(chapter.id), equal = garageRace({ story: index }, true, tuned), race = garageRace({ story: index }, false, tuned);
    assert.ok(equal.tunes.every(tune => tune === STOCK_TUNE), `chapter ID ${chapter.id}: stock cars`);
    assert.deepEqual(equal.drivers, race.drivers, `chapter ID ${chapter.id}: the story's drivers`);
    assert.deepEqual(equal.rivals.map(rival => rival && [rival.skill, rival.value]), race.rivals.map(rival => rival && [rival.skill, 0]));
  }
  // The showdown's Toru still drives as a pro; the crew stay club drivers.
  const showdown = garageRace({ story: chapterPosition(10) }, true, tuned);
  assert.deepEqual(showdown.drivers.map(driver => driver.corner).filter((_, slot) => slot !== 6), [0, 1, 2, 3, 4, 5, 7].map(slot => DRIVER_SKILLS[slot === 5 || slot === 7 ? 'pro' : 'club'].corner));
  // The pre-race garage shows those rivals: stock cars, the chapter's skill, no build to read.
  const pit = pitBriefing(chapterPosition(10), { ...newGarage(), stock: true });
  assert.deepEqual(pit.rivals.map(rival => [rival.value, rival.style, rival.skill, rival.parts.length, rival.read.length]), [[0, null, 'pro', 0, 0], [0, null, 'pro', 0, 0]]);
  // A practice race with equal cars is unchanged: no rivals, stock cars, the practice skills by slot.
  const practice = garageRace({ field: 'club' }, true, tuned);
  assert.deepEqual(practice.rivals, []);
  assert.equal(practice.tunes.length, 8, 'a car for every name, even with no rivals');
  assert.ok(practice.tunes.every(tune => tune === STOCK_TUNE));
  assert.deepEqual(practice.drivers.map(driver => driver.corner), PRACTICE_SKILLS.map(skill => skill.corner));
});

test('the balance harness races the game’s grids, with its own test car in the player’s slot', () => {
  const parts = rivalBuild('boost', 120000), tune = tuneFor(parts);
  const own = (profile: 'pro' | 'regular', lane: number) => ({ ...DRIVER_SKILLS[profile === 'pro' ? 'pro' : 'club'], lane });
  // Ladder and part-trial pack jobs: a practice field's grid from the job's slot.
  for (const [job, field] of [
    [{ kind: 'pack', trackId: 2, slot: 6, profile: 'pro', parts, seed: 5, field: 'legends' }, 'legends'],
    [{ kind: 'pack', trackId: 0, slot: 3, profile: 'regular', parts, seed: 2 }, 'club'],
  ] as const) {
    const grid = packGrid(job);
    assert.deepEqual(grid, garageRace({ field }, false, tune, job.slot));
    const setup = packSetup(job.trackId, job.profile, job.seed, grid);
    assert.equal(setup.slot, job.slot);
    assert.equal(setup.tunes, grid.tunes, 'the game’s cars, the test car’s in its slot');
    assert.equal(setup.aiSeed, raceSeed(job.trackId, job.slot, job.seed));
    setup.drivers.forEach((driver, slot) => assert.deepEqual(driver, slot === job.slot ? own(job.profile, GRID_LANES[slot]! + laneShift(job.seed)) : grid.drivers[slot], `slot ${slot}`));
    assert.equal(setup.drivers[job.slot]!.style, undefined, 'the test car drives without a racecraft style');
  }
  // The test car's lane moves with the seed; the grid's drivers do not.
  const legends = packGrid({ kind: 'pack', trackId: 0, slot: 6, profile: 'pro', parts, seed: 0, field: 'legends' });
  assert.notEqual(packSetup(0, 'pro', 3, legends).drivers[6]!.lane, packSetup(0, 'pro', 0, legends).drivers[6]!.lane);
  // Story races and campaigns: the chapter's grid, tuned or equal.
  for (const chapter of arcade) for (const equal of [false, true]) {
    assert.deepEqual(storyGarage(chapter.id, equal, tune), garageRace({ story: chapterPosition(chapter.id) }, equal, tune), `chapter ID ${chapter.id}${equal ? ' in equal cars' : ''}`);
  }
  assert.ok(packSetup(1, 'regular', 4, storyGarage(10, true, tune)).tunes.every(car => car === STOCK_TUNE), 'equal cars: the test car is stock too');
  // A grid without a car or driver for every name, or without the player on it, is refused.
  assert.throws(() => packSetup(0, 'pro', 0, { ...legends, tunes: [] }), RangeError);
  assert.throws(() => packSetup(0, 'pro', 0, { ...legends, drivers: Array.from({ length: 8 }, (_, slot) => legends.drivers[slot === 2 ? 99 : slot]!) }), RangeError);
  assert.throws(() => packSetup(0, 'pro', 0, { ...legends, playerSlot: 8 }), RangeError);
  assert.throws(() => packSetup(0, 'pro', 0, { ...legends, names: Object.assign([...legends.names], { 2: undefined }) as unknown as string[] }), RangeError);
});

test('every harness race rolls its own AI dice, and the same race rolls the same ones', () => {
  assert.equal(raceSeed(1, 6, 7), raceSeed(1, 6, 7));
  const seeds = new Set<number>();
  for (const track of [0, 1, 2]) for (const slot of [0, 3, 6]) for (let seed = 0; seed < 32; seed++) seeds.add(raceSeed(track, slot, seed));
  assert.equal(seeds.size, 3 * 3 * 32, 'a different seed for every track, slot and run');
});

test('the harness pays the clean-run bonus by the game’s rule', () => {
  const run = (impacts: number, offroad: number) => ({ ticks: 0, wrecked: false, damage: 0, impacts, offroad, place: 1, field: [], places: [] }) satisfies GarageRun;
  assert.deepEqual([cleanRun(run(0, 0)), cleanRun(run(0, 30)), cleanRun(run(0, 31)), cleanRun(run(1, 0))], [true, true, false, false]);
  // It counts the ticks main.ts's race loop counts, judged before each step: while racing (the step the clock runs out
  // on included), then 90 ticks after a wreck and 60 after the flag, a fractional finish time counted as the game does.
  const car = (status: DriveStatus, at = 0) => ({ status, wreckTick: status === DriveStatus.Wrecked ? at : -1, finishTime: status === DriveStatus.Finished ? at : 0 });
  assert.deepEqual([watching(car(DriveStatus.Racing), 5400), watching(car(DriveStatus.TimedOut), 5400)], [true, false]);
  assert.deepEqual([89, 90].map(after => watching(car(DriveStatus.Wrecked, 100), 100 + after)), [true, false]);
  assert.deepEqual([59, 59.5, 60].map(after => watching(car(DriveStatus.Finished, 100.25), 100.25 + after)), [true, true, false]);
});
