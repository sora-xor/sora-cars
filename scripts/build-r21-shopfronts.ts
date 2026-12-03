// Build the painted street-level shop fronts of the period city (src/game/three/period-city/shop-tiles.ts, materials.ts
// shopTileMaterial): public/assets/r22/shops/shopfronts-v3-night.webp from the generated night sheets
// (SHOP_TILE_SHEETS, art/shopfronts) and shopfronts-v3-day.webp from the same sheets repainted in daylight
// (SHOP_TILE_DAY_SHEETS), tile for tile in the same order. Prompts and sources: docs/art-prompts/r21-shops.json and
// r22-shops.json. Earlier atlases are kept as they were: round 21's public/assets/r21/shops/shopfronts-v1.webp (the first five night
// sheets) and round 22's first pair, shopfronts-v2-{night,day}.webp (whose game-centre tile showed a 1988 game). Each sheet is a
// 3 x 4 grid of front-on shop fronts between white gutters; image models keep only roughly to a grid, so every tile
// is found between the gutters themselves (rows, then columns within each row), cut a few pixels inside them, reduced
// with a box filter to SHOP_TILE_GRID's tile size and packed in sheet order, with its own edge pixels repeated
// around it so neither the mip chain nor anisotropic filtering bleeds a neighbour in.
//
// usage: npx tsx scripts/build-r21-shopfronts.ts [directory for the lossless PNGs]   (needs cwebp on the PATH)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pngjs from 'pngjs';
import { SHOP_TILE_DAY_SHEETS, SHOP_TILE_GRID, SHOP_TILE_SHEETS } from '../src/game/three/period-city/shop-tiles';

const { PNG } = pngjs;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(root, 'public/assets/r22/shops');

interface Image { readonly width: number; readonly height: number; readonly data: Uint8Array | Uint8ClampedArray }

/** Runs of lines that are not gutter: [from, to) pairs at least `least` long. */
export function runs(length: number, gutter: (at: number) => boolean, least: number): [number, number][] {
  const out: [number, number][] = [];
  for (let at = 0, start = -1; at <= length; at++) {
    const open = at < length && !gutter(at);
    if (open && start < 0) start = at;
    if (!open && start >= 0) { if (at - start >= least) out.push([start, at]); start = -1; }
  }
  return out;
}

/** The tiles of one sheet as [x0, y0, x1, y1), rows top to bottom, left to right. */
export function sheetTiles(sheet: Image, columns: number, rows: number): [number, number, number, number][] {
  const white = (x: number, y: number) => { const i = (y * sheet.width + x) * 4; return Math.min(sheet.data[i]!, sheet.data[i + 1]!, sheet.data[i + 2]!) > 222; };
  const rowWhite = (y: number) => { let n = 0; for (let x = 0; x < sheet.width; x++) if (white(x, y)) n++; return n > sheet.width * .9; };
  const bands = runs(sheet.height, rowWhite, sheet.height / rows * .6);
  if (bands.length !== rows) throw new Error(`Found ${bands.length} tile rows, expected ${rows}.`);
  const tiles: [number, number, number, number][] = [];
  for (const [y0, y1] of bands) {
    const columnWhite = (x: number) => { let n = 0; for (let y = y0; y < y1; y++) if (white(x, y)) n++; return n > (y1 - y0) * .9; };
    const cells = runs(sheet.width, columnWhite, sheet.width / columns * .6);
    if (cells.length !== columns) throw new Error(`Found ${cells.length} tiles in the row at ${y0}, expected ${columns}.`);
    // Inside the gutter's soft edge.
    for (const [x0, x1] of cells) tiles.push([x0 + 3, y0 + 3, x1 - 3, y1 - 3]);
  }
  return tiles;
}

/** Box-filter a region of `image` into the w x h block of `out` at (ox, oy). */
function reduce(image: Image, [x0, y0, x1, y1]: readonly [number, number, number, number], out: Uint8ClampedArray, ox: number, oy: number, w: number, h: number, stride: number): void {
  const sx = (x1 - x0) / w, sy = (y1 - y0) / h;
  for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
    const ax = x0 + tx * sx, ay = y0 + ty * sy, bx = ax + sx, by = ay + sy;
    let r = 0, g = 0, b = 0, area = 0;
    for (let y = Math.floor(ay); y < Math.ceil(by); y++) for (let x = Math.floor(ax); x < Math.ceil(bx); x++) {
      const weight = (Math.min(x + 1, bx) - Math.max(x, ax)) * (Math.min(y + 1, by) - Math.max(y, ay));
      const i = (y * image.width + x) * 4;
      r += image.data[i]! * weight; g += image.data[i + 1]! * weight; b += image.data[i + 2]! * weight; area += weight;
    }
    const o = ((oy + ty) * stride + ox + tx) * 4;
    out[o] = r / area; out[o + 1] = g / area; out[o + 2] = b / area; out[o + 3] = 255;
  }
}

export function buildShopfronts(sheets: readonly Image[]): { width: number; height: number; data: Uint8ClampedArray } {
  const { columns, rows, width: w, height: h, pad, sheetColumns, sheetRows } = SHOP_TILE_GRID;
  const cellW = w + pad * 2, cellH = h + pad * 2, width = columns * cellW, height = rows * cellH;
  const data = new Uint8ClampedArray(width * height * 4);
  let index = 0;
  for (const sheet of sheets) for (const tile of sheetTiles(sheet, sheetColumns, sheetRows)) {
    const ox = index % columns * cellW + pad, oy = Math.floor(index / columns) * cellH + pad;
    reduce(sheet, tile, data, ox, oy, w, h, width);
    // Repeat the tile's own edge into its padding.
    for (let y = -pad; y < h + pad; y++) for (let x = -pad; x < w + pad; x++) {
      if (x >= 0 && x < w && y >= 0 && y < h) continue;
      const from = ((oy + Math.min(h - 1, Math.max(0, y))) * width + ox + Math.min(w - 1, Math.max(0, x))) * 4, to = ((oy + y) * width + ox + x) * 4;
      data[to] = data[from]!; data[to + 1] = data[from + 1]!; data[to + 2] = data[from + 2]!; data[to + 3] = 255;
    }
    index++;
  }
  if (index > columns * rows) throw new Error(`${index} tiles do not fit a ${columns} x ${rows} atlas.`);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  return { width, height, data };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  mkdirSync(OUT, { recursive: true });
  // The lossless atlases go to a scratch directory (or to the one given as an argument, for inspection); the game loads the WebPs.
  const scratch = process.argv[2] ?? mkdtempSync(join(tmpdir(), 'sora-shopfronts-'));
  for (const [name, list] of [['night', SHOP_TILE_SHEETS], ['day', SHOP_TILE_DAY_SHEETS]] as const) {
    // A daylight sheet not painted yet falls back to its night sheet, so the two atlases always hold the same tiles.
    const sheets = list.map((sheet, i) => PNG.sync.read(readFileSync(existsSync(join(root, 'art/shopfronts', sheet)) ? join(root, 'art/shopfronts', sheet)
      : join(root, 'art/shopfronts', SHOP_TILE_SHEETS[i]!))));
    const atlas = buildShopfronts(sheets), png = new PNG({ width: atlas.width, height: atlas.height });
    png.data.set(atlas.data);
    const lossless = join(scratch, `shopfronts-v3-${name}.png`), out = join(OUT, `shopfronts-v3-${name}.webp`);
    writeFileSync(lossless, PNG.sync.write(png));
    execFileSync('cwebp', ['-quiet', '-q', '92', '-m', '6', '-sharp_yuv', lossless, '-o', out]);
    console.log(`${out} ${atlas.width}x${atlas.height}, ${sheets.length} sheets (lossless: ${lossless})`);
  }
}
