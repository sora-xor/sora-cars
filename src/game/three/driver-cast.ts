import { CHAPTERS, STORY_CAST, storyGrid } from '../story';
import { ACTORS } from './driver-actors';
export { ACTORS };

const byName = new Map<string, number>();
for (const [id, actor] of Object.entries(ACTORS)) {
  const { name } = STORY_CAST.find(member => member.id === id)!;
  const plain = name.ja.replace(/（.*?）/, '');
  byName.set(name.ja, actor);
  byName.set(plain, actor);
  if (id === 'aki') byName.set(`YOU · ${plain}`, actor);
}

// Arcade story files record Aki as just YOU. Practice has a separate
// Aki opponent, and the followed car can change during a replay.
const arcadeGrids = CHAPTERS.flatMap((chapter, i) => chapter.trackId === undefined ? [] : [storyGrid(i)]);

/** Match the complete recorded name. A guest or custom entrant keeps the generic driver. */
export function driverCast(names: readonly string[], slot: number): number {
  const name = names[slot];
  if (name !== 'YOU') return byName.get(name) ?? -1;
  return arcadeGrids.some(grid => grid.length === names.length && grid.every((label, i) => label === names[i])) ? ACTORS.aki : -1;
}
