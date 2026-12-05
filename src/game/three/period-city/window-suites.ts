import { hashInts } from './layout';

/**
 * GFX-CITY-2 (docs/graphics-r25/city.md): the upper floors light suite by suite.
 *
 * The glass shader lights a pane while its seed lies under the night's lit share (materials.ts). Each window drew its own
 * seed, an office's sharing most of its floor's (whole floors work late), so a facade lit as an even scatter of single
 * squares: the "carpet" the user called shabby. The paintings light rooms: a flat's two or three windows, an office
 * tenancy's run of bays, with dark stretches between and some floors dark. Here a floor's windows are grouped in runs of
 * two to four (`suiteRuns`) whose windows share most of one seed (`suiteSeed`): an office keeps 0.4 of its floor's seed,
 * so whole floors still go dark together; every window keeps a little of its own draw, so a suite comes on over a narrow
 * range of the share and its rooms still differ in look (the shader's look hashes run fast in the seed).
 *
 * `windowSuites` 1 (the default) builds the suites; 0 builds every window's seed as before (build time; setting it
 * rebuilds). The windows' own draws are taken as before either way, so nothing else in a building changes.
 */
export const windowSuites = { value: 1 };
/** A suite's windows (fewest, most) on a home's and an office's floor. */
export const SUITE_RUN = { home: [2, 3], office: [2, 4] } as const;
/** The shares of an office window's seed: its floor's, its suite's, its own; a home's: its suite's, its own. */
export const SUITE_SHARES = { office: [.4, .55, .05], home: [0, .92, .08] } as const;

/** Which suite each of a floor's `columns` windows belongs to (0, 0, 1, 1, 1, 2 ...), from the lot's seed, a salt and the floor. */
export function suiteRuns(seed: number, salt: number, floor: number, columns: number, office: boolean): number[] {
  const [least, most] = office ? SUITE_RUN.office : SUITE_RUN.home, out: number[] = [];
  for (let suite = 0; out.length < columns; suite++) {
    const run = least + (hashInts(seed, salt, floor, suite, 31) % (most - least + 1));
    for (let i = 0; i < run && out.length < columns; i++) out.push(suite);
  }
  return out;
}

/** A window's seed in its suite: `floorSeed` and `own` the draws the window took before (each in [0, 1)). */
export function suiteSeed(seed: number, salt: number, floor: number, suite: number, floorSeed: number, own: number, office: boolean): number {
  const [floorShare, suiteShare, ownShare] = office ? SUITE_SHARES.office : SUITE_SHARES.home;
  const shared = hashInts(seed, salt, floor, suite, 37) / 4294967296;
  return floorSeed * floorShare + shared * suiteShare + own * ownShare;
}
