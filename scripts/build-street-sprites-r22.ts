// Build the round-22 street-people size ladder: public/assets/r22/people/street-people-ladder-v2-a.png (level 0) and
// -b.png (levels 1 to 8 and the row palettes), both within 4096 texels a side (street-sprites.ts spriteLadderLayout(2)),
// so GPUs whose textures stop at 4096 draw the ladder too (round 21's single image is 7344 tall and falls back to the
// atlas there). The rows and their order are round 21's; the commonest walkers are cut from repainted sheets
// (neutral light, bolder faces and garments: REPAINTS, docs/art-prompts/r22-people.json), everything else exactly as
// round 21 cut it (scripts/build-street-sprites-r21.ts, including the exact SORA marks stamped on crew and fans).
//
// usage: npx tsx scripts/build-street-sprites-r22.ts [--rows a,b,c] [--lines 0.6] [--review <png> [--review-rows a,b]]
//   --rows: build only these rows and write nothing (with --review: a quick look)
//   --review: the rows as round 21 cut them (above) and as this build cuts them (below), levels 0 to 4 at 3 texels to a pixel
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pngjs from 'pngjs';
import { LADDER_SHEETS, ladderCells, type LadderCells } from './build-street-sprites-r21';
import { walker, type Sheet } from './build-street-sprites';
import { SPRITE_LADDER_INK, SPRITE_LADDER_ROWS, ladderRow, spriteLadderLayout, type SpriteLadderLayout } from '../src/game/three/period-city/street-sprites';

const { PNG } = pngjs;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const LADDER2_FILES = ['public/assets/r22/people/street-people-ladder-v2-a.png', 'public/assets/r22/people/street-people-ladder-v2-b.png'] as const;

/**
 * Rows cut from repainted sheets in round 22 (art/street-sprites; neutral light): the row keeps its name and place.
 * An umbrella sheet's `size` is the walker's own size x the figure's height over its height below the canopy's rim
 * x 0.92 (tmp/r21-people/umbrella-ratio.ts measures the ratio), as in round 21.
 */
export const REPAINTS: Readonly<Record<string, { readonly file: string; readonly size?: number }>> = {
  salaryman: { file: 'salaryman-v3.png' }, 'office-lady': { file: 'office-lady-v3.png' }, schoolgirl: { file: 'schoolgirl-v2.png' },
  schoolboy: { file: 'schoolboy-v2.png' }, trench: { file: 'trench-v2.png' }, housewife: { file: 'housewife-v2.png' },
  youth: { file: 'youth-v2.png' }, denim: { file: 'denim-v2.png' },
  'umbrella-salaryman': { file: 'umbrella-salaryman-v2.png', size: 88 }, 'umbrella-office-lady': { file: 'umbrella-office-lady-v2.png', size: 80 },
  'umbrella-schoolboy': { file: 'umbrella-schoolboy-v3.png', size: 89 }, 'umbrella-trench': { file: 'umbrella-trench-v2.png', size: 86 },
  'umbrella-schoolgirl': { file: 'umbrella-schoolgirl-v3.png', size: 84 },
};
/** Round 22's own rows (street-sprites.ts SPRITE_LADDER2_EXTRA_ROWS). */
const NEW_SHEETS: readonly Sheet[] = [walker('umbrella-yukata-woman', 82), walker('umbrella-yukata-man', 84)];
/** Round 21's sheets with the repainted ones in their rows, then round 22's own. */
export const LADDER2_SHEETS: readonly Sheet[] = [...LADDER_SHEETS.map(sheet => {
  const rows = new Set(sheet.frames.map(frame => frame.row)), repaint = rows.size === 1 ? REPAINTS[[...rows][0]!] : undefined;
  return repaint ? { ...sheet, file: repaint.file, size: repaint.size ?? sheet.size } : sheet;
}), ...NEW_SHEETS];
/** How much more a dark source pixel counts than a light one when a level is reduced (round 21: 0). */
export const LADDER2_LINES = 2;

/** The ladder's cells packed into the layout's images (one byte a texel), palettes included. */
export function packLadder(cells: LadderCells, layout: SpriteLadderLayout): Uint8Array[] {
  const images = layout.textures.map(texture => new Uint8Array(texture.width * texture.height));
  for (const [row, frames] of cells.rows) {
    if (row >= layout.rows) throw new Error(`Row ${row} does not fit the ladder's ${layout.rows} rows.`);
    const palette = images[layout.palette.texture]!, paletteWidth = layout.textures[layout.palette.texture]!.width;
    cells.palettes[row]!.forEach((colour, i) => { for (let k = 0; k < 3; k++) palette[(layout.palette.y + row) * paletteWidth + layout.palette.x + (i + 1) * 3 + k] = colour[k]!; });
    for (const frame of frames) frame.bytes.forEach((bytes, k) => {
      const level = layout.levels[k]!, image = images[level.texture]!, stride = layout.textures[level.texture]!.width, width = frame.width[k]!;
      const block = Math.floor(row / level.rowsPerBlock), x0 = level.x + block * level.blockWidth + frame.column * level.cellWidth;
      const y0 = level.y + (row - block * level.rowsPerBlock) * level.cellHeight;
      for (let y = 0; y < level.cellHeight; y++) image.set(bytes.subarray(y * width, (y + 1) * width), (y0 + y) * stride + x0);
    });
  }
  return images;
}

export function buildLadder2(only?: ReadonlySet<string>, lines = LADDER2_LINES): { cells: LadderCells; images: Uint8Array[]; layout: SpriteLadderLayout } {
  const layout = spriteLadderLayout(2), cells = ladderCells(LADDER2_SHEETS, only, .35, lines);
  return { cells, images: packLadder(cells, layout), layout };
}

/** One frame of a row at a level as RGBA from a build's cells, the rim inked as the shader's full ink does. */
function frame(cells: LadderCells, row: number, column: number, level: number): { width: number; height: number; data: Uint8ClampedArray } | null {
  const found = cells.rows.get(row)?.find(entry => entry.column === column); if (!found) return null;
  const bytes = found.bytes[level]!, width = found.width[level]!, height = bytes.length / width, data = new Uint8ClampedArray(width * height * 4);
  for (let k = 0; k < bytes.length; k++) {
    const colour = bytes[k]! & (SPRITE_LADDER_INK - 1); if (!colour) continue;
    const c = cells.palettes[row]![colour - 1]!, shade = bytes[k]! & SPRITE_LADDER_INK ? .3 : 1;
    data[k * 4] = c[0]! * shade; data[k * 4 + 1] = c[1]! * shade * .85; data[k * 4 + 2] = Math.min(255, c[2]! * shade * 1.15); data[k * 4 + 3] = 255;
  }
  return { width, height, data };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = (name: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
  const only = arg('--rows') ? new Set(arg('--rows')!.split(',')) : undefined, lines = arg('--lines') === undefined ? LADDER2_LINES : Number(arg('--lines'));
  const started = Date.now(), { cells, images, layout } = buildLadder2(only, lines);
  if (cells.missing.length) { console.error(`Missing sheets in art/street-sprites: ${cells.missing.join(', ')}.`); if (!only) process.exit(1); }
  if (!only) {
    const grey = { colorType: 0, inputColorType: 0, bitDepth: 8, inputHasAlpha: false } as const;
    images.forEach((data, t) => {
      const out = join(root, LADDER2_FILES[t]!), { width, height } = layout.textures[t]!;
      mkdirSync(dirname(out), { recursive: true });
      const png = new PNG({ width, height, ...grey } as ConstructorParameters<typeof PNG>[0]);
      png.data = Buffer.from(data.buffer, data.byteOffset, data.length);
      writeFileSync(out, (PNG.sync.write as (png: unknown, options: unknown) => Buffer)(png, grey));
      console.log(`wrote ${out} (${width} x ${height})`);
    });
    console.log(`${cells.rows.size} of ${SPRITE_LADDER_ROWS.length} rows from ${cells.used.length} sheets (lines ${lines}) in ${Math.round((Date.now() - started) / 1000)} s`);
  }
  const review = arg('--review');
  if (review) {
    const names = (arg('--review-rows') ?? [...(only ?? Object.keys(REPAINTS))].join(',')).split(',');
    const before = ladderCells(LADDER_SHEETS, new Set(names)), levels = [0, 1, 2, 3, 4], columns = [0, 5, 11, 12], zoom = 3, pad = 8;
    // Each row name: round 21's cut over this build's; each level a group of four frames (front, back, two side steps).
    const group = (level: number) => columns.length * layout.levels[level]!.cellWidth * .62 * zoom + pad * 2;
    const offsets = levels.map((_, l) => levels.slice(0, l).reduce((sum, k) => sum + group(k), pad));
    const lineHeight = layout.levels[0]!.cellHeight * zoom + pad, width = Math.ceil(offsets.at(-1)! + group(levels.at(-1)!)), height = names.length * 2 * lineHeight + pad;
    const sheet = new PNG({ width, height });
    for (let k = 0; k < sheet.data.length; k += 4) { sheet.data[k] = 58; sheet.data[k + 1] = 52; sheet.data[k + 2] = 74; sheet.data[k + 3] = 255; }
    names.forEach((name, n) => [before, cells].forEach((build, v) => levels.forEach((level, l) => columns.forEach((column, c) => {
      const cell = frame(build, ladderRow(name), column, level); if (!cell) return;
      const step = layout.levels[level]!.cellWidth * .62 * zoom, ox = Math.round(offsets[l]! + c * step - cell.width * zoom * .19), oy = pad + (n * 2 + v) * lineHeight + (layout.levels[0]!.cellHeight - cell.height) * zoom;
      for (let y = 0; y < cell.height * zoom; y++) for (let x = 0; x < cell.width * zoom; x++) {
        const i = (Math.floor(y / zoom) * cell.width + Math.floor(x / zoom)) * 4; if (!cell.data[i + 3]) continue;
        const px = ox + x, py = oy + y; if (px < 0 || py < 0 || px >= width || py >= height) continue;
        sheet.data.set(cell.data.subarray(i, i + 4), (py * width + px) * 4);
      }
    }))));
    writeFileSync(review, PNG.sync.write(sheet));
    console.log(`review: ${review} (${names.join(', ')}: round 21 over round 22; levels ${levels.join(', ')} at ${zoom} pixels a texel)`);
  }
}
