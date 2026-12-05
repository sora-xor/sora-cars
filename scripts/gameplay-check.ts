import { CHAPTERS } from '../src/game/story';
import { STOCK_TUNE } from '../src/game/tuned-engine';
import { chapterRace, measureRace, pickTunes, type PlayerKind } from '../tests/helpers/dec05-gameplay-drivers';
import type { DriveAI, DriverSkill } from '../src/game/drive/ai';

/** GAMEPLAY_AI=<module> races the rivals with another DriveAI (an untracked copy of an earlier ai.ts, for A/B runs). */
const other = process.env.GAMEPLAY_AI ? (await import(process.env.GAMEPLAY_AI)) as { DriveAI: new (skills: readonly DriverSkill[], seed?: number) => DriveAI } : null;

/** How the story's races play for different players: naive keyboard players (four styles), the garage's keyboard
 * reference drivers and the AI in the player's seat, each chapter raced as the game sets it up (Arcade chapters with the
 * crew's picks bought). One JSON line per race. `npx tsx scripts/gameplay-check.ts <chapters> <kinds> <seeds>`, e.g.
 * `0,1,12 steady,regular 0-3`. Aggregate with scripts/gameplay-table.ts. */
const range = (spec: string) => spec.split(',').flatMap(part => {
  const [a, b] = part.split('-').map(Number);
  return b === undefined ? [a!] : Array.from({ length: b - a! + 1 }, (_, i) => a! + i);
});
// Every chapter by default: play order 0-17 runs to the finale (index 17, chapter ID 11); the delivery (ID 17) has no race.
const [chapterSpec = '0-17', kindSpec = 'steady,regular', seedSpec = '0'] = process.argv.slice(2);
const chapters = range(chapterSpec).filter(index => CHAPTERS[index] && CHAPTERS[index]!.id !== 17);
const kinds = kindSpec.split(',') as PlayerKind[];
const tunes = pickTunes();
for (const index of chapters) for (const kind of kinds) for (const seed of range(seedSpec)) {
  const chapter = CHAPTERS[index]!, started = performance.now();
  const setup = chapterRace(index, chapter.trackId === undefined ? STOCK_TUNE : tunes.get(chapter.id)!, seed, { field: process.env.GAMEPLAY_FIELD === 'practice' ? 'practice' : 'story', ...(other ? { makeAI: (skills: DriverSkill[]) => new other.DriveAI(skills, seed) } : {}) });
  const measure = measureRace(setup, kind, seed);
  console.log(JSON.stringify({ chapter: index, id: chapter.id, course: chapter.trackId ?? chapter.route, kind, seed, ms: Math.round(performance.now() - started), ...measure }));
}
