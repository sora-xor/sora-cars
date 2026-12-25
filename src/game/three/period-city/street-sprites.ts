/**
 * The street-people sprite atlas (public/assets/sprites/street-people.png):
 * pixel-art people, cats, cyclists, parked bosozoku bikes and the routes'
 * maiko, monkeys and deer in 64 x 96
 * cells, sixteen to a row; the cells are wider than a person so an open
 * umbrella fits. scripts/build-street-sprites.ts builds it from the
 * generated sheets in art/street-sprites (docs/art-prompts/street-sprites-v1.json),
 * falling back to the code-drawn sprites (sprites.ts) for any sheet not yet made.
 * A standing adult is 117 pixels tall, feet on row 140.
 */
/**
 * The atlas scale over the first build's (78 pixels to a 1.70 m adult): 1.5 since the finer 470-row art grid (refine
 * round 4), so faces stay crisp on people near the camera. The sheets' own sizes (scripts/build-street-sprites.ts) are
 * at the first scale and multiplied by it.
 */
export const SPRITE_SCALE = 1.5;
export const SPRITE_CELL = { width: 96, height: 144 } as const;
export const SPRITE_COLUMNS = 16;
/** Atlas pixels per metre on a person (a 1.70 m adult is 117 pixels). */
export const SPRITE_PIXELS_PER_METRE = 78 * SPRITE_SCALE / 1.7;
/** Feet rest on this row of a cell. */
export const SPRITE_BASELINE = 140;

/**
 * Signed offset of the stance from the centre of each double-width frame, in
 * full-size texels. The sheets were centred on the top quarter of the drawing,
 * which follows the flag or signalling arm. Use the midpoint of the shoes
 * instead. The atlas and both size ladders share these cuts.
 */
export const SPRITE_STANCE = {
  cheer: [34, 13, -28, 7, 30, -32, -23, -23],
  signal: [11, 11, -14, -10, -10, 1],
} as const;

/**
 * How a row's columns are laid out, as the sprite shader reads them.
 * walker: 0 front, 1-4 front walk, 5 back, 6-9 back walk, 10 side, 11-14 side walk.
 * cheer (double-width cells): 0-7 front, 8-11 back, 12-15 side. squat: 0 front, 1 side, 2 back, 3 arms folded.
 * signal (double-width cells): 0-3 front (arm out, arm up), 4-7 back, 8-11 side.
 * cat: 0 sitting front, 1 sitting back, 2 sitting side, 3-4 walking side, 5 walking front, 6 walking back, 7 curled up.
 * rider: four double-width side frames (0-7), 8-9 front, 10-11 back. bike: a double-width side (0-1), 2 front, 3 back.
 * deer (double-width sides): 0 standing, 2 and 4 walking, 6 grazing, 8 bowing, 10 lying; then 12 front, 13 front walking, 14 back, 15 back walking.
 * Monkeys use the cat layout, eating in place of curled up.
 */
export const SPRITE_LAYOUT = { walker: 0, cheer: 1, squat: 2, signal: 3, cat: 4, rider: 5, bike: 6, deer: 7 } as const;
export type SpriteLayout = keyof typeof SPRITE_LAYOUT;

/** Every row shares the people's scale; cats are drawn half as large again as life so they read from the road. */
export interface SpriteRowSpec { readonly name: string; readonly layout: SpriteLayout }
/** Atlas rows in order. Walkers first, then their special poses, cats, cyclists and bikes; then the routes' locals
 * (Gion's maiko, the Irohazaka monkeys, Nara's deer). */
export const SPRITE_ROWS: readonly SpriteRowSpec[] = [
  { name: 'salaryman', layout: 'walker' }, { name: 'trench', layout: 'walker' }, { name: 'drunk', layout: 'walker' },
  { name: 'office-lady', layout: 'walker' }, { name: 'police', layout: 'walker' }, { name: 'schoolgirl', layout: 'walker' },
  { name: 'sukeban', layout: 'walker' }, { name: 'schoolboy', layout: 'walker' }, { name: 'bosozoku', layout: 'walker' },
  { name: 'bosozoku-black', layout: 'walker' }, { name: 'fan', layout: 'walker' }, { name: 'crew', layout: 'walker' },
  { name: 'obaachan', layout: 'walker' }, { name: 'housewife', layout: 'walker' }, { name: 'youth', layout: 'walker' },
  { name: 'denim', layout: 'walker' }, { name: 'yukata-woman', layout: 'walker' }, { name: 'yukata-man', layout: 'walker' },
  { name: 'dock', layout: 'walker' }, { name: 'tourist', layout: 'walker' }, { name: 'old-man', layout: 'walker' },
  { name: 'umbrella-salaryman', layout: 'walker' }, { name: 'umbrella-woman', layout: 'walker' },
  { name: 'fan-cheer', layout: 'cheer' }, { name: 'police-signal', layout: 'signal' },
  { name: 'bosozoku-squat', layout: 'squat' }, { name: 'bosozoku-black-squat', layout: 'squat' },
  { name: 'calico', layout: 'cat' }, { name: 'orange-tabby', layout: 'cat' }, { name: 'black-cat', layout: 'cat' },
  { name: 'rider-housewife', layout: 'rider' }, { name: 'rider-schoolboy', layout: 'rider' },
  { name: 'bike-purple', layout: 'bike' }, { name: 'bike-black', layout: 'bike' },
  { name: 'maiko', layout: 'walker' }, { name: 'umbrella-maiko', layout: 'walker' },
  { name: 'monkey', layout: 'cat' }, { name: 'monkey-mother', layout: 'cat' },
  { name: 'deer', layout: 'deer' }, { name: 'deer-stag', layout: 'deer' },
];
export function spriteRow(name: string): number {
  const row = SPRITE_ROWS.findIndex(entry => entry.name === name);
  if (row < 0) throw new Error(`No sprite row "${name}".`);
  return row;
}
export const SPRITE_ATLAS = { width: SPRITE_COLUMNS * SPRITE_CELL.width, height: SPRITE_ROWS.length * SPRITE_CELL.height } as const;

// --- Round 21: the size ladder ----------------------------------------------------------------------------------------
/**
 * Rows only the ladder atlas holds (round 21): more umbrellas for wet nights, a shopper, and repainted rows
 * (`<name>-painted` stands in for the shipped `<name>` row while PeopleLook.painted is on).
 */
export const SPRITE_LADDER_EXTRA_ROWS: readonly SpriteRowSpec[] = [
  { name: 'umbrella-schoolgirl', layout: 'walker' }, { name: 'umbrella-schoolboy', layout: 'walker' }, { name: 'umbrella-youth', layout: 'walker' },
  { name: 'umbrella-housewife', layout: 'walker' }, { name: 'shopper', layout: 'walker' },
  { name: 'obaachan-painted', layout: 'walker' }, { name: 'umbrella-obaachan', layout: 'walker' },
  { name: 'umbrella-trench', layout: 'walker' }, { name: 'umbrella-office-lady', layout: 'walker' }, { name: 'umbrella-denim', layout: 'walker' },
  { name: 'umbrella-old-man', layout: 'walker' },
];
/** Rows only round 22's ladder holds: the onsen town's strollers under the inn's paper umbrellas. */
export const SPRITE_LADDER2_EXTRA_ROWS: readonly SpriteRowSpec[] = [
  { name: 'umbrella-yukata-woman', layout: 'walker' }, { name: 'umbrella-yukata-man', layout: 'walker' },
];
/** Round 21's ladder holds this many rows: the shipped atlas's and its own (its image's layout depends on the count). */
export const SPRITE_LADDER1_ROW_COUNT = SPRITE_ROWS.length + SPRITE_LADDER_EXTRA_ROWS.length;
/** Every ladder row: the shipped atlas's rows in their order, round 21's extra ones, then round 22's. */
export const SPRITE_LADDER_ROWS: readonly SpriteRowSpec[] = [...SPRITE_ROWS, ...SPRITE_LADDER_EXTRA_ROWS, ...SPRITE_LADDER2_EXTRA_ROWS];
export function ladderRow(name: string): number {
  const row = SPRITE_LADDER_ROWS.findIndex(entry => entry.name === name);
  if (row < 0) throw new Error(`No ladder sprite row "${name}".`);
  return row;
}
/**
 * The ladder's levels: every sprite drawn again at each size, a level's cell being 2u x 3u texels (u = 48 is the
 * shipped atlas's 96 x 144 cell, a 117-pixel adult). Steps of about 1/sqrt(2), so a figure on screen always has a
 * level within 19% of one texel to an art cell, and the race samples that level one texel per cell (people.ts).
 */
export const SPRITE_LADDER_UNITS = [48, 34, 24, 17, 12, 8, 6, 4, 3] as const;
/** Colours to a row's palette (index 0 is clear); a texel's byte is its colour index, plus INK on the silhouette's rim. */
export const SPRITE_LADDER_COLOURS = 64;
export const SPRITE_LADDER_INK = 64;
export interface SpriteLadderLevel { readonly unit: number; readonly x: number; readonly y: number; readonly cellWidth: number; readonly cellHeight: number }
export interface SpriteLadder {
  readonly width: number; readonly height: number; readonly rows: number; readonly levels: readonly SpriteLadderLevel[];
  /** Where the palettes sit: row r's colour i is the three texels (r, g, b) from (x + 3 i, y + r). */
  readonly palette: { readonly x: number; readonly y: number };
}
/**
 * Where each level sits in the one-byte-per-texel ladder image: level 0 in the first column, level 1 over the small
 * levels (4 and on, side by side) in the second, level 2 over level 3 in the third with the palettes beside level 3.
 */
export function spriteLadder(rows = SPRITE_LADDER1_ROW_COUNT): SpriteLadder {
  const size = (unit: number) => ({ unit, cellWidth: 2 * unit, cellHeight: 3 * unit, width: 2 * unit * SPRITE_COLUMNS, height: 3 * unit * rows });
  const sizes = SPRITE_LADDER_UNITS.map(size), levels: SpriteLadderLevel[] = [];
  const at = (k: number, x: number, y: number) => { const { unit, cellWidth, cellHeight } = sizes[k]!; levels[k] = { unit, x, y, cellWidth, cellHeight }; };
  const columnB = sizes[0]!.width, columnC = columnB + sizes[1]!.width;
  at(0, 0, 0); at(1, columnB, 0); at(2, columnC, 0); at(3, columnC, sizes[2]!.height);
  let x = columnB;
  for (let k = 4; k < sizes.length; k++) { at(k, x, sizes[1]!.height); x += sizes[k]!.width; }
  if (x > columnC) throw new Error('The small ladder levels do not fit under level 1.');
  const palette = { x: columnC + sizes[3]!.width, y: sizes[2]!.height };
  const width = columnC + sizes[2]!.width;
  if (palette.x + SPRITE_LADDER_COLOURS * 3 > width) throw new Error('The ladder palettes do not fit beside level 3.');
  return { width, height: Math.max(sizes[0]!.height, sizes[1]!.height + sizes[4]!.height, sizes[2]!.height + sizes[3]!.height), rows, levels, palette };
}

// --- Round 22: the ladder within 4096 texels a side ---------------------------------------------------------------------
/** The most rows the round-22 ladder holds: its levels are stacked in blocks of rows, two blocks of 28 for the large ones. */
export const SPRITE_LADDER2_ROWS = 56;
/**
 * A ladder level as the sprite shader reads it, for either image set: where its first cell sits, its cell size, how
 * many rows a block holds and how far apart the blocks are (row r is in block floor(r / rowsPerBlock), `blockWidth`
 * texels to the right, at row r % rowsPerBlock), and which texture holds it.
 */
export interface SpriteLadderPlace extends SpriteLadderLevel { readonly rowsPerBlock: number; readonly blockWidth: number; readonly texture: number }
export interface SpriteLadderLayout {
  readonly rows: number; readonly levels: readonly SpriteLadderPlace[];
  /** Each texture's size. */ readonly textures: readonly { readonly width: number; readonly height: number }[];
  readonly palette: { readonly x: number; readonly y: number; readonly texture: number };
}
/**
 * Version 1 (round 21): one image, 3392 x 144 texels per row tall, every level one block (7344 tall at 51 rows: too tall
 * for GPUs whose textures stop at 4096). Version 2 (round 22): two images of at most 4096 a side for up to 56 rows:
 * level 0 alone in the first (two blocks of 28 rows side by side), levels 1 and on with the palettes in the second.
 */
export function spriteLadderLayout(version: 1 | 2): SpriteLadderLayout {
  if (version === 1) {
    const ladder = spriteLadder();
    return { rows: ladder.rows, levels: ladder.levels.map(level => ({ ...level, rowsPerBlock: ladder.rows, blockWidth: 0, texture: 0 })),
      textures: [{ width: ladder.width, height: ladder.height }], palette: { ...ladder.palette, texture: 0 } };
  }
  const rows = SPRITE_LADDER2_ROWS, half = rows / 2;
  const place = (k: number, x: number, y: number, rowsPerBlock: number, texture: number): SpriteLadderPlace => {
    const unit = SPRITE_LADDER_UNITS[k]!;
    return { unit, x, y, cellWidth: 2 * unit, cellHeight: 3 * unit, rowsPerBlock, blockWidth: 2 * unit * SPRITE_COLUMNS, texture };
  };
  const width = (k: number, blocks: number) => 2 * SPRITE_LADDER_UNITS[k]! * SPRITE_COLUMNS * blocks, height = (k: number, n: number) => 3 * SPRITE_LADDER_UNITS[k]! * n;
  // The second image: levels 1 and 2 side by side in half blocks, level 3 under level 2, levels 4 and 5 in the last
  // column, levels 6 to 8 and the palettes under level 1.
  const x2 = width(1, 2), x4 = x2 + width(2, 2), under1 = height(1, half);
  const levels = [place(0, 0, 0, half, 0), place(1, 0, 0, half, 1), place(2, x2, 0, half, 1), place(3, x2, height(2, half), half, 1),
    place(4, x4, 0, rows, 1), place(5, x4, height(4, rows), rows, 1), place(6, 0, under1, rows, 1), place(7, width(6, 1), under1, rows, 1),
    place(8, width(6, 1) + width(7, 1), under1, rows, 1)];
  const palette = { x: width(6, 1) + width(7, 1) + width(8, 1), y: under1, texture: 1 };
  const second = { width: x4 + width(4, 1), height: Math.max(under1 + height(6, rows), height(2, half) + height(3, half), height(4, rows) + height(5, rows)) };
  const layout = { rows, levels, textures: [{ width: width(0, 2), height: height(0, half) }, second], palette };
  if (layout.textures.some(texture => texture.width > 4096 || texture.height > 4096)) throw new Error('The round-22 ladder exceeds 4096 texels a side.');
  return layout;
}
