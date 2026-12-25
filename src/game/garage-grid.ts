import { DRIVER_SKILLS, type DriverSkill } from './drive/ai';
import { driverStyle } from './drive/drivers';
import { PRACTICE_FIELDS, fieldRivals, storyRivals, type FieldId, type Rival } from './garage-tech';
import { CHAPTERS, CREW, storyGrid } from './story';
import { STOCK_TUNE, type CarTune } from './tuned-engine';

/** The grid of a local garage race (practice or story), built in one place: main.ts races it, the pre-race garage
 * shows its rivals, and the balance harness (tests/helpers/garage-drivers.ts) measures the garage against it. */

/** A practice race's names by grid slot: the crew, the player in slot 6 and a SORA guest. */
export const PRACTICE_NAMES: readonly string[] = [...CREW.map(c => c.name.ja), 'YOU', 'SORAゲスト'];
/** The player's grid slot in practice and story races. */
export const PLAYER_SLOT = 6;
/** Skill by slot where no rival is named: every car of an equal-cars practice race. */
export const PRACTICE_SKILLS: readonly DriverSkill[] = [DRIVER_SKILLS.pro, DRIVER_SKILLS.club, DRIVER_SKILLS.ace, DRIVER_SKILLS.club, DRIVER_SKILLS.pro, DRIVER_SKILLS.club, DRIVER_SKILLS.club, DRIVER_SKILLS.pro];
/** Racing-line offsets (m) by slot, spreading the field across the road. */
export const GRID_LANES: readonly number[] = [0, 0.5, -0.5, 1, -0.3, -1, 0.3, 0.8];
/** One driver per name: a rival at its skill, any other car at its slot's practice skill, each in its slot's lane and
 * racing as the named driver races (drivers.ts: the story's drivers their own way, anyone else neutrally). */
export function garageDrivers(names: readonly string[], rivals: readonly (Rival | null)[]): DriverSkill[] {
  return names.map((name, slot) => {
    const rival = rivals[slot];
    return { ...(rival ? DRIVER_SKILLS[rival.skill] : PRACTICE_SKILLS[slot]!), lane: GRID_LANES[slot]!, style: driverStyle(name) };
  });
}

/** What a local garage race puts on the grid. */
export interface GarageRace {
  /** Names by slot. */
  readonly names: readonly string[];
  readonly playerSlot: number;
  /** Rivals by slot (null for the player): the field's or the chapter's, with stock cars when the cars are equal. An
   * equal-cars practice race names none. */
  readonly rivals: readonly (Rival | null)[];
  /** Every slot's car: the player's own, or stock for everyone when the cars are equal. */
  readonly tunes: readonly CarTune[];
  /** The AI drivers by slot (the player's slot included, unused while the player drives). */
  readonly drivers: readonly DriverSkill[];
}
/** The race a player starts from the garage or the story: a practice field, or an Arcade story chapter by its place in
 * play order. Equal cars (the garage's EQUAL CARS switch) take the parts away and nothing else: everyone races a stock
 * car, a story chapter keeps its drivers at their story skills (`storyRivals`), and a practice race runs the
 * practice skills by slot. `playerSlot` moves the player for the balance harness's traffic trials; the game always
 * uses PLAYER_SLOT. */
export function garageRace(race: { readonly story: number } | { readonly field: FieldId }, equalCars: boolean, player: CarTune, playerSlot = PLAYER_SLOT): GarageRace {
  let names: readonly string[], rivals: readonly (Rival | null)[];
  if ('story' in race) {
    const chapter = CHAPTERS[race.story];
    if (!chapter || chapter.trackId === undefined) throw new RangeError('Unknown Arcade chapter');
    names = storyGrid(race.story);
    rivals = storyRivals(chapter.id, names.length, playerSlot).map(rival => rival && equalCars ? { ...rival, tune: STOCK_TUNE, value: 0 } : rival);
  } else {
    names = PRACTICE_NAMES;
    rivals = equalCars ? [] : fieldRivals(race.field, names.length, playerSlot);
  }
  const tunes = names.map((_, slot) => equalCars ? STOCK_TUNE : slot === playerSlot ? player : rivals[slot]?.tune ?? STOCK_TUNE);
  return { names, playerSlot, rivals, tunes, drivers: garageDrivers(names, rivals) };
}


/** Compare fitted parts only. A rival may have money left after buying its build. */
const values = new Map(PRACTICE_FIELDS.map(field => {
  const fitted = fieldRivals(field.id, PRACTICE_NAMES.length, PLAYER_SLOT).flatMap(rival => rival ? [rival.value] : []);
  return [field.id, { min: Math.min(...fitted), max: Math.max(...fitted) }] as const;
}));
export const practiceBuilds = (field: FieldId) => values.get(field)!;
