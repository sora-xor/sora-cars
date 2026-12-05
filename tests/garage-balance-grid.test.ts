import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NEUTRAL_STYLE } from '../src/game/drive/ai';
import { driverStyle } from '../src/game/drive/drivers';
import { PRACTICE_NAMES, PRACTICE_SKILLS, garageDrivers } from '../src/game/garage-grid';
import { RIVALS, CHAPTERS, chapterPosition, storyGrid } from '../src/game/story';
import { fieldRivals, storyRivals, PRACTICE_FIELDS } from '../src/game/garage-tech';
import { packDrivers, raceSeed, storyPack } from './helpers/garage-drivers';

// The balance report is only worth its limits if the harness races the drivers a player meets. Until December 2026 it
// raced every rival with the neutral racecraft style and the same mistake dice in every race, while the game gave each
// its named driver's style (drivers.ts) and a fresh seed per race.

test('the game builds its garage AI grid in garage-grid.ts, from the race names and rivals', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  for (const line of [
    'const names = [...PRACTICE_NAMES];',
    'storyRun !== null ? storyGrid(storyRun) : [...names];',
    "playerSlot = imported ? Math.max(0, imported.names.indexOf('YOU')) : 6;",
    'garageSave.stock ? [] : storyRun !== null ? storyRivals(CHAPTERS[storyRun]!.id, raceNames.length, playerSlot) : fieldRivals(raceField!, raceNames.length, playerSlot);',
    'new DriveAI(garageDrivers(raceNames, raceRivals), Math.floor(Math.random() * 0x100000000));',
  ]) assert.ok(main.includes(line), `main.ts no longer builds its race as the balance harness does: ${line}`);
});

test('the balance harness races the rivals the game races, each as its named self', () => {
  const same = (harness: ReturnType<typeof garageDrivers>, game: ReturnType<typeof garageDrivers>, what: string) => {
    assert.equal(harness.length, game.length, what);
    game.forEach((driver, slot) => { if (slot !== 6) assert.deepEqual(harness[slot], driver, `${what}: slot ${slot}`); });
  };
  // Practice fields: the crew's names on the grid, the field's rivals.
  for (const field of PRACTICE_FIELDS) same(packDrivers(6, 'pro', 3, fieldRivals(field.id, 8, 6), PRACTICE_NAMES), garageDrivers(PRACTICE_NAMES, fieldRivals(field.id, 8, 6)), field.id);
  const daichi = packDrivers(6, 'pro', 0, fieldRivals('legends', 8, 6), PRACTICE_NAMES)[3]!.style;
  assert.ok(daichi !== NEUTRAL_STYLE && daichi === driverStyle('雲野ダイチ'), 'Daichi races as Daichi in practice');
  // Story chapters, tuned and with equal cars, as main.ts builds them.
  for (const chapter of CHAPTERS.filter(story => story.trackId !== undefined)) {
    const index = chapterPosition(chapter.id);
    for (const equal of [false, true]) {
      const { rivals, names } = storyPack(chapter.id, equal);
      assert.deepEqual(names, storyGrid(index));
      same(packDrivers(6, 'regular', 5, rivals, names), garageDrivers(storyGrid(index), equal ? [] : storyRivals(chapter.id, 8, 6)), `chapter ID ${chapter.id}${equal ? ' in equal cars' : ''}`);
    }
  }
  const showdown = storyPack(10), drivers = packDrivers(6, 'rookie', 1, showdown.rivals, showdown.names);
  assert.deepEqual([drivers[5]!.style, drivers[7]!.style], [driverStyle(RIVALS[0]!.name.ja), driverStyle(RIVALS[1]!.name.ja)], 'Rei and Toru race as themselves');
  assert.notDeepEqual(drivers[5]!.style, NEUTRAL_STYLE);
  const equal = storyPack(10, true);
  assert.deepEqual(packDrivers(6, 'regular', 1, equal.rivals, equal.names).map(({ corner }) => corner).filter((_, slot) => slot !== 6),
    PRACTICE_SKILLS.map(({ corner }) => corner).filter((_, slot) => slot !== 6), 'equal cars race the practice skills');
  // The test car keeps the harness's own driver: its profile's skill, no style, and the seed's lane.
  const test = packDrivers(6, 'pro', 3, fieldRivals('legends', 8, 6), PRACTICE_NAMES)[6]!;
  assert.equal(test.style, undefined);
  assert.notEqual(test.lane, packDrivers(6, 'pro', 0, fieldRivals('legends', 8, 6), PRACTICE_NAMES)[6]!.lane);
});

test('every harness race rolls its own AI dice, and the same race rolls the same ones', () => {
  assert.equal(raceSeed(1, 6, 7), raceSeed(1, 6, 7));
  const seeds = new Set<number>();
  for (const track of [0, 1, 2]) for (const slot of [0, 3, 6]) for (let seed = 0; seed < 32; seed++) seeds.add(raceSeed(track, slot, seed));
  assert.equal(seeds.size, 3 * 3 * 32, 'a different seed for every track, slot and run');
  assert.notEqual(raceSeed(0, 6, 1), raceSeed(0, 6, 2));
});
