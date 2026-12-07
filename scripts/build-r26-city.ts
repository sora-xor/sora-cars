// Build the real picture's city atlases (round 26, CITY; src/game/three/real/city.ts):
//  - public/assets/r26/city/shops-v1.webp: photographic shop interiors, tile for tile in the order of the pixel
//    picture's shop fronts (SHOP_TILES; same SHOP_TILE_GRID, so every print rectangle the city builds holds), from the
//    generated sheets art/r26-city/r26-shops-{a..h}-v1.png. A sheet not generated yet takes `FALLBACK`'s tiles.
//  - public/assets/r26/city/rooms-v1.webp: the back walls of the rooms behind the windows, a clean 4 x 4 grid (cells of
//    384 x 256, no gutters) from art/r26-city/r26-rooms-v1.png.
//  - public/assets/r26/city/mannequins-v1.webp: the boutique's dressed mannequins as cut-outs with alpha, one row of
//    MANNEQUINS.cells cells (feet on the cell's bottom edge, the figure's full height filling it), from
//    art/r26-city/r26-mannequins-v1.png (four figures on a transparent ground).
// shops-v2 is shops-v1 with sheet f (the harbour sheds) generated; v1 stays as it was (new files only).
// Prompts and sources: docs/art-prompts/r26-city.json. New files only: no earlier atlas is touched.
//
// usage: npx tsx scripts/build-r26-city.ts [directory for the lossless PNGs]   (needs cwebp on the PATH)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pngjs from 'pngjs';
import { buildShopfronts, sheetTiles } from './build-r21-shopfronts';

const { PNG } = pngjs;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(root, 'public/assets/r26/city');
const ART = join(root, 'art/r26-city');
/** The sheets in atlas order (SHOP_TILES: a Showa, b townhouse, c Showa, d townhouse, e office halls, f harbour sheds, g side walls, h Showa). */
export const REAL_SHOP_SHEETS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
/** A sheet not generated yet borrows another of its kind. */
const FALLBACK: Record<string, string> = { b: 'a', c: 'a', d: 'b', e: 'c', f: 'e', g: 'c', h: 'a' };
export const ROOMS_GRID = { columns: 4, rows: 4, width: 384, height: 256 } as const;
/** The mannequin cut-outs: `cells` figures of `width` x `height` texels in one row (real/city.ts REAL_MANNEQUINS reads it). */
export const MANNEQUINS = { cells: 4, width: 192, height: 512 } as const;

interface Image { readonly width: number; readonly height: number; readonly data: Uint8Array | Uint8ClampedArray }

function sheetPath(name: string): string {
  for (let at: string | undefined = name; at; at = FALLBACK[at]) {
    const path = join(ART, `r26-shops-${at}-v1.png`);
    if (existsSync(path)) return path;
  }
  throw new Error(`No sheet for ${name}`);
}

/** The rooms: 16 cells found between the gutters, box-filtered to ROOMS_GRID's cells. */
export function buildRooms(sheet: Image): { width: number; height: number; data: Uint8ClampedArray } {
  const { columns, rows, width: w, height: h } = ROOMS_GRID, width = columns * w, height = rows * h;
  const data = new Uint8ClampedArray(width * height * 4);
  sheetTiles(sheet, columns, rows).forEach(([x0, y0, x1, y1], index) => {
    const ox = index % columns * w, oy = Math.floor(index / columns) * h, sx = (x1 - x0) / w, sy = (y1 - y0) / h;
    for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
      const ax = x0 + tx * sx, ay = y0 + ty * sy, bx = ax + sx, by = ay + sy;
      let r = 0, g = 0, b = 0, area = 0;
      for (let y = Math.floor(ay); y < Math.ceil(by); y++) for (let x = Math.floor(ax); x < Math.ceil(bx); x++) {
        const weight = (Math.min(x + 1, bx) - Math.max(x, ax)) * (Math.min(y + 1, by) - Math.max(y, ay)), i = (y * sheet.width + x) * 4;
        r += sheet.data[i]! * weight; g += sheet.data[i + 1]! * weight; b += sheet.data[i + 2]! * weight; area += weight;
      }
      const o = ((oy + ty) * width + ox + tx) * 4;
      data[o] = r / area; data[o + 1] = g / area; data[o + 2] = b / area; data[o + 3] = 255;
    }
  });
  return { width, height, data };
}

/**
 * The mannequins: the sheet's figures found as runs of covered columns, each cropped to its own box (the tallest box's
 * height for all, feet down) and box-filtered, premultiplied, into a cell; the figure keeps its proportions, centred.
 */
export function buildMannequins(sheet: Image): { width: number; height: number; data: Uint8ClampedArray } {
  const covered = (x: number, y: number) => sheet.data[(y * sheet.width + x) * 4 + 3]! > 24;
  const columns: boolean[] = [];
  for (let x = 0; x < sheet.width; x++) { let n = 0; for (let y = 0; y < sheet.height; y++) if (covered(x, y)) n++; columns.push(n > 6); }
  const runs: [number, number][] = [];
  for (let x = 0; x < sheet.width; x++) if (columns[x] && !columns[x - 1]) { let e = x; while (columns[e + 1]) e++; if (e - x > 40) runs.push([x, e + 1]); }
  if (runs.length !== MANNEQUINS.cells) throw new Error(`Found ${runs.length} figures, want ${MANNEQUINS.cells}`);
  let top = sheet.height, bottom = 0;
  for (const [x0, x1] of runs) for (let y = 0; y < sheet.height; y++) for (let x = x0; x < x1; x++) if (covered(x, y)) { top = Math.min(top, y); bottom = Math.max(bottom, y + 1); }
  const { cells, width: w, height: h } = MANNEQUINS, width = cells * w, data = new Uint8ClampedArray(width * h * 4);
  const scale = (bottom - top) / h;
  runs.forEach(([x0, x1], index) => {
    const mid = (x0 + x1) / 2, ox = index * w;
    if ((x1 - x0) / scale > w) throw new Error(`Figure ${index} is wider than its cell`);
    for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
      const ax = mid + (tx - w / 2) * scale, ay = top + ty * scale, bx = ax + scale, by = ay + scale;
      let r = 0, g = 0, b = 0, a = 0, area = 0;
      for (let y = Math.floor(ay); y < Math.ceil(by); y++) for (let x = Math.floor(ax); x < Math.ceil(bx); x++) {
        const weight = (Math.min(x + 1, bx) - Math.max(x, ax)) * (Math.min(y + 1, by) - Math.max(y, ay));
        if (x < 0 || x >= sheet.width || y < 0 || y >= sheet.height || weight <= 0) { area += Math.max(weight, 0); continue; }
        const i = (y * sheet.width + x) * 4, alpha = sheet.data[i + 3]! / 255 * weight;
        r += sheet.data[i]! * alpha; g += sheet.data[i + 1]! * alpha; b += sheet.data[i + 2]! * alpha; a += alpha; area += weight;
      }
      // Straight (unpremultiplied) colour, so the edge texels keep the figure's own colour when filtered.
      const o = (ty * width + ox + tx) * 4;
      data[o] = a > 0 ? r / a : 0; data[o + 1] = a > 0 ? g / a : 0; data[o + 2] = a > 0 ? b / a : 0; data[o + 3] = a / Math.max(area, 1e-6) * 255;
    }
  });
  return { width, height: h, data };
}

function write(name: string, atlas: { width: number; height: number; data: Uint8ClampedArray }, scratch: string, quality: number): void {
  const png = new PNG({ width: atlas.width, height: atlas.height });
  png.data.set(atlas.data);
  const lossless = join(scratch, `${name}.png`), out = join(OUT, `${name}.webp`);
  writeFileSync(lossless, PNG.sync.write(png));
  execFileSync('cwebp', ['-quiet', '-q', String(quality), '-m', '6', '-sharp_yuv', '-alpha_q', '100', '-exact', lossless, '-o', out]);
  console.log(`${out} ${atlas.width}x${atlas.height} (lossless: ${lossless})`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  mkdirSync(OUT, { recursive: true });
  const scratch = process.argv[2] ?? mkdtempSync(join(tmpdir(), 'sora-r26-city-'));
  const sheets = REAL_SHOP_SHEETS.map(name => { const path = sheetPath(name); console.log(`sheet ${name}: ${path}`); return PNG.sync.read(readFileSync(path)); });
  write('shops-v2', buildShopfronts(sheets), scratch, 88);
  if (!existsSync(join(OUT, 'rooms-v1.webp'))) write('rooms-v1', buildRooms(PNG.sync.read(readFileSync(join(ART, 'r26-rooms-v1.png')))), scratch, 86);
  write('mannequins-v1', buildMannequins(PNG.sync.read(readFileSync(join(ART, 'r26-mannequins-v1.png')))), scratch, 90);
}
