// Round 22's review: the game-centre tile of art/shopfronts/r22-shops-h-v1.png (and of its daylight repaint) showed a
// falling block shape above stacked blocks on its left cabinet's screen, a game that reached Japan's arcades only in
// December 1988. This writes r22-shops-h-v2.png and r22-shops-h-day-v2.png: the same sheets with ONLY that screen's
// picture replaced, by the screen of a generated edit of the tile (art/shopfronts/edits/r22-arcade-screen-{night,day}.png:
// the tile redrawn by Codex image_gen with a generic early-1980s vertical shooter on that screen; prompt in
// docs/art-prompts/r22-shops.json). Every pixel outside the screen's glass, and the bezel's own pixels, are the
// original's: the edit is read only inside the screen, which is found in both pictures between the bezel's inner edges.
//
// usage: npx tsx scripts/patch-r22-arcade-screen.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pngjs from 'pngjs';
import { sheetTiles } from './build-r21-shopfronts';

const { PNG } = pngjs;
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'art/shopfronts');
/** The game centre's place on sheet h (third row, third tile), and its left screen's glass within the tile, as fractions. */
const TILE = 8, SCREEN = { x0: .129, y0: .4, x1: .249, y1: .633 } as const;

interface Image { readonly width: number; readonly height: number; readonly data: Uint8Array | Uint8ClampedArray }
type Rect = readonly [number, number, number, number];

/**
 * A bezel pixel: light and unsaturated, and unless it is nearly neutral never bluer than it is green (cream plastic, pink
 * under the arcade's lamps, grey-white by day). The screen's glass is dark; its sprites are saturated, and the pale pink
 * ones are bluer than they are green.
 */
export function bezelLike(image: Image, x: number, y: number): boolean {
  const i = (y * image.width + x) * 4, r = image.data[i]!, g = image.data[i + 1]!, b = image.data[i + 2]!;
  const low = Math.min(r, g, b), spread = Math.max(r, g, b) - low;
  return low > 110 && spread < 110 && (g >= b - 8 || spread < 45);
}

/**
 * The screen's glass inside `about` (an approximate rectangle of it), with the dark rim between glass and bezel: from a
 * row and a column that cross neither the player's head nor a sprite's white (a quarter of the way down, 80% across),
 * outward to the first run of `run` bezel pixels each way.
 */
export function screenGlass(image: Image, about: Rect, run: number): [number, number, number, number] {
  const [ax0, ay0, ax1, ay1] = about, row = Math.round(ay0 + (ay1 - ay0) * .25), column = Math.round(ax0 + (ax1 - ax0) * .8);
  const reach = (from: number, step: -1 | 1, limit: number, bezel: (at: number) => boolean) => {
    let streak = 0;
    for (let at = from; step > 0 ? at < limit : at >= limit; at += step) {
      if (bezel(at)) { if (++streak >= run) return at - step * run; } else streak = 0;
    }
    throw new Error('No bezel found round the screen.');
  };
  const cx = Math.round((ax0 + ax1) / 2), cy = Math.round((ay0 + ay1) / 2), pad = Math.round((ax1 - ax0) * .5);
  const left = reach(cx, -1, Math.max(0, ax0 - pad), x => bezelLike(image, x, row)), right = reach(cx, 1, Math.min(image.width, ax1 + pad), x => bezelLike(image, x, row));
  const top = reach(cy, -1, Math.max(0, ay0 - pad), y => bezelLike(image, column, y)), bottom = reach(cy, 1, Math.min(image.height, ay1 + pad), y => bezelLike(image, column, y));
  return [left, top, right + 1, bottom + 1];
}

/**
 * The picture's own rows in a generated edit: [top, bottom). It spans the canvas's width under a white band, at the
 * tile's own proportions `aspect` (the band below it is not always clean white, so its height comes from its width).
 */
function pictureRows(image: Image, aspect: number): [number, number] {
  const white = (y: number) => { let n = 0; for (let x = 0; x < image.width; x += 2) { const i = (y * image.width + x) * 4; if (Math.min(image.data[i]!, image.data[i + 1]!, image.data[i + 2]!) > 225) n++; } return n > image.width / 2 * .85; };
  let top = 0;
  while (top < image.height && white(top)) top++;
  return [top, Math.min(image.height, Math.round(top + image.width / aspect))];
}

/**
 * `sheet` with the glass of the game centre's left screen redrawn from `edit` (box-filtered to the sheet's scale).
 * Only glass pixels change: the bezel, and everything outside it, are the sheet's own. Returns the new sheet and the
 * rectangle touched.
 */
export function patchScreen(sheet: Image, edit: Image): { data: Uint8Array; rect: Rect; changed: number } {
  const [tx0, ty0, tx1, ty1] = sheetTiles(sheet, 3, 4)[TILE]!, tw = tx1 - tx0, th = ty1 - ty0;
  const [top, bottom] = pictureRows(edit, tw / th), eh = bottom - top, scale = edit.width / tw;
  // The glass in each picture, one pixel (of the sheet) inside the bezel's edge.
  const [sx0, sy0, sx1, sy1] = screenGlass(sheet, [tx0 + tw * SCREEN.x0, ty0 + th * SCREEN.y0, tx0 + tw * SCREEN.x1, ty0 + th * SCREEN.y1], 2).map((v, i) => v + (i < 2 ? 1 : -1));
  const inset = Math.round(scale), [ex0, ey0, ex1, ey1] = screenGlass(edit, [edit.width * SCREEN.x0, top + eh * SCREEN.y0, edit.width * SCREEN.x1, top + eh * SCREEN.y1], Math.round(scale * 2))
    .map((v, i) => v + (i < 2 ? inset : -inset));
  const data = Uint8Array.from(sheet.data), fx = (ex1 - ex0) / (sx1 - sx0), fy = (ey1 - ey0) / (sy1 - sy0);
  // The bezel's rounded corners inside the rectangle stay the sheet's: bezel pixels joined to the rectangle's border
  // (a pale sprite in the middle of the glass is not).
  const w = sx1 - sx0, h = sy1 - sy0, corner = new Uint8Array(w * h), stack: number[] = [];
  const visit = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h || corner[y * w + x] || !bezelLike(sheet, sx0 + x, sy0 + y)) return;
    corner[y * w + x] = 1; stack.push(x, y);
  };
  for (let x = 0; x < w; x++) { visit(x, 0); visit(x, h - 1); }
  for (let y = 0; y < h; y++) { visit(0, y); visit(w - 1, y); }
  while (stack.length) { const y = stack.pop()!, x = stack.pop()!; visit(x - 1, y); visit(x + 1, y); visit(x, y - 1); visit(x, y + 1); }
  let changed = 0;
  for (let y = sy0; y < sy1; y++) for (let x = sx0; x < sx1; x++) {
    if (corner[(y - sy0) * w + x - sx0]) continue;
    const ax = ex0 + (x - sx0) * fx, ay = ey0 + (y - sy0) * fy, bx = ax + fx, by = ay + fy;
    let r = 0, g = 0, b = 0, area = 0;
    for (let v = Math.floor(ay); v < Math.ceil(by); v++) for (let u = Math.floor(ax); u < Math.ceil(bx); u++) {
      const weight = (Math.min(u + 1, bx) - Math.max(u, ax)) * (Math.min(v + 1, by) - Math.max(v, ay)), i = (v * edit.width + u) * 4;
      r += edit.data[i]! * weight; g += edit.data[i + 1]! * weight; b += edit.data[i + 2]! * weight; area += weight;
    }
    const o = (y * sheet.width + x) * 4;
    data[o] = Math.round(r / area); data[o + 1] = Math.round(g / area); data[o + 2] = Math.round(b / area);
    changed++;
  }
  return { data, rect: [sx0, sy0, sx1, sy1], changed };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const [from, edit, to] of [['r22-shops-h-v1.png', 'edits/r22-arcade-screen-night.png', 'r22-shops-h-v2.png'],
    ['r22-shops-h-day-v1.png', 'edits/r22-arcade-screen-day.png', 'r22-shops-h-day-v2.png']] as const) {
    const sheet = PNG.sync.read(readFileSync(join(root, from))), patched = patchScreen(sheet, PNG.sync.read(readFileSync(join(root, edit))));
    const png = new PNG({ width: sheet.width, height: sheet.height });
    png.data.set(patched.data);
    writeFileSync(join(root, to), PNG.sync.write(png));
    console.log(`${to}: ${patched.changed} pixels of the screen's glass redrawn, inside ${patched.rect.join(',')}`);
  }
}
