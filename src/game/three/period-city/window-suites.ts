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

/**
 * Round 26, the real picture (a course's PeriodStreetPlan.lateRooms; the glass's realCity.lateRooms): the capital works
 * late. Its offices burn floor after floor and its zakkyo floors are bars, mahjong parlours, clinics and juku open at
 * night, so a block's rooms are lit by whole floors or long runs of a floor, with some floors dark, not as suites
 * scattered under one share. Each block (lot) draws its share of upper rooms lit from the street plan's range, and each
 * room a rank: its floor's (one draw for the floor on every face of the building) plus a little of its distance from the
 * middle of its floor's run on its face, so a share lights whole floors, the floors at the edge of it along a run, and
 * leaves the rest dark; one room in LATE_FLOOR.breakEvery takes a rank of its own (a dark office in a lit floor, one
 * lit in a dark floor). All from hashes of the lot, so nothing else in a building changes.
 *
 * The rank travels in the window's seed as its multiple of the block's share (`lateRoomSeed`): the glass lights the room
 * while it lies under realCity.lateRooms (1: the share drawn) times LIGHT's share against a city night's, so dawn puts
 * out whole floors (real/city.ts rcRoomLit). The seed it had stays in it, for its look and for today's rule.
 */
export const LATE_FLOOR = {
  /** Metres of height to a floor's key: a window's floor is the band its middle stands in (fronts and flanks agree). */
  band: 3.2,
  /** A room's distance from its floor's run's middle (0-1 of the face) in its rank, against its floor's (0-1). */
  run: .35,
  /** One room in this many takes a rank of its own. */
  breakEvery: 14,
  /** Windows whose sill is under this height (m) are the ground floor's and keep the old rule (shops as before). */
  groundSill: 2.5,
  /** Steps of the rank (as a multiple of the block's share) in the seed, and the most it holds. */
  steps: 32, most: 2.45,
} as const;

/** A block's share of upper rooms lit, drawn from `range` (low, high) by the lot's hash. */
export function lateShare(range: readonly [number, number], lotSeed: number): number {
  return range[0] + (range[1] - range[0]) * (hashInts(lotSeed, 26, 43) / 4294967296);
}

/** The floor key of a window standing between heights `y0` and `y1` (m above the lot). */
export function lateFloorKey(y0: number, y1: number): number { return Math.floor((y0 + y1) / 2 / LATE_FLOOR.band); }

/**
 * A room's rank (about 0-1: lit while under the block's share) at `column` of a face's `columns` on floor `floor`;
 * `salt` tells the building's faces apart (each face's run has its own middle; the floor's rank is the building's).
 * The distance enters about its mean (a third), so a share s lights about s of the rooms.
 */
export function lateRoomRank(lotSeed: number, salt: number, floor: number, column: number, columns: number): number {
  if (hashInts(lotSeed, 26, floor, salt, column, 61) % LATE_FLOOR.breakEvery === 0) return hashInts(lotSeed, 26, floor, salt, column, 67) / 4294967296;
  const middle = hashInts(lotSeed, 26, floor, salt, 59) / 4294967296 * columns;
  const distance = columns > 1 ? Math.abs(column + .5 - middle) / columns : 1 / 3;
  return hashInts(lotSeed, 26, floor, 47) / 4294967296 + LATE_FLOOR.run * (distance - 1 / 3);
}

/** A window's seed carrying its late rank as a multiple of its block's share (see LATE_FLOOR): `seed` in [0, 1) the seed it had. */
export function lateRoomSeed(seed: number, rank: number, share: number): number {
  const step = Math.round(Math.min(LATE_FLOOR.most, Math.max(0, rank / share)) * LATE_FLOOR.steps);
  return -(1 + 2 * step + Math.min(.999, Math.max(0, seed)));
}
/** The seed a window had and its late rank over its block's share, from a seed `lateRoomSeed` built (a plain seed: no rank). */
export function lateRoomDecode(seed: number): { seed: number; rank?: number } {
  if (seed >= 0) return { seed };
  const v = -seed - 1, step = Math.floor(v / 2);
  return { seed: v - 2 * step, rank: step / LATE_FLOOR.steps };
}
