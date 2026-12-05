import { DRIVER_SKILLS, type DriverSkill } from './drive/ai';
import { driverStyle } from './drive/drivers';
import type { Rival } from './garage-tech';
import { CREW } from './story';

/** The AI drivers of a local garage race (practice or story), built in one place: main.ts races them, and the
 * balance harness (tests/helpers/garage-drivers.ts) measures the garage against the same drivers. */

/** A practice race's names by grid slot: the crew, the player in slot 6 and a SORA guest. */
export const PRACTICE_NAMES: readonly string[] = [...CREW.map(c => c.name.ja), 'YOU', 'SORAゲスト'];
/** Skill by slot where no tuned rival sits: every car of an equal-cars race. */
export const PRACTICE_SKILLS: readonly DriverSkill[] = [DRIVER_SKILLS.pro, DRIVER_SKILLS.club, DRIVER_SKILLS.ace, DRIVER_SKILLS.club, DRIVER_SKILLS.pro, DRIVER_SKILLS.club, DRIVER_SKILLS.club, DRIVER_SKILLS.pro];
/** Racing-line offsets (m) by slot, spreading the field across the road. */
export const GRID_LANES: readonly number[] = [0, 0.5, -0.5, 1, -0.3, -1, 0.3, 0.8];
/** One driver per name: a tuned rival at its skill, any other car at its slot's practice skill, each in its slot's lane
 * and racing as the named driver races (drivers.ts: the story's drivers their own way, anyone else neutrally). */
export function garageDrivers(names: readonly string[], rivals: readonly (Rival | null)[]): DriverSkill[] {
  return names.map((name, slot) => {
    const rival = rivals[slot];
    return { ...(rival ? DRIVER_SKILLS[rival.skill] : PRACTICE_SKILLS[slot]!), lane: GRID_LANES[slot]!, style: driverStyle(name) };
  });
}
