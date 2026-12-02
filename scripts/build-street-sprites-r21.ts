// Build the street-people size ladder (round 21): public/assets/r21/people/street-people-ladder-v1.png, a
// one-byte-per-texel image holding every sprite of the shipped atlas (and the round's new rows) drawn again at nine
// sizes, each row with its own palette of at most 63 colours (src/game/three/period-city/street-sprites.ts,
// spriteLadder). The race samples the level nearest one texel per art cell, one texel to a cell (people.ts), so a
// walker 70 cells tall is drawn from a 58- or 83-pixel sprite made for that size, not from the 117-pixel one
// averaged down by the cell resolve.
//
// Each level is reduced straight from the generated sheet (art/street-sprites; the same boxes, scale, baseline and
// head-centring as scripts/build-street-sprites.ts, so level 0 is the shipped atlas's figure), its edge thresholded,
// then snapped to the row's palette so the colours stay in connected clusters. Texels on the silhouette's rim carry
// the INK bit and the colour of the figure just inside them: the shader inks them (a coloured outline) or lets a
// lamp light them (a rim light).
//
// usage: npx tsx scripts/build-street-sprites-r21.ts [--review <png>] [--rows a,b,c] [--out <png>]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pngjs from 'pngjs';
import { SHEET_SPECS, despeck, figures, headCentre, reduce, walker, type Image, type Sheet } from './build-street-sprites';
import { EMBLEM_CIRCLE } from '../src/game/three/sora-emblem';
import { SPRITE_BASELINE, SPRITE_CELL, SPRITE_LADDER_COLOURS, SPRITE_LADDER_INK, SPRITE_SCALE, ladderRow, spriteLadder,
  type SpriteLadder } from '../src/game/three/period-city/street-sprites';

const { PNG } = pngjs;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHEETS = join(root, 'art/street-sprites');
export const LADDER_FILE = 'public/assets/r21/people/street-people-ladder-v1.png';

/** The round's new sheets (docs/art-prompts/r21-people.json). Sizes as in SHEET_SPECS: the reference cell's height at the first atlas scale. */
export const LADDER_SHEETS: readonly Sheet[] = [
  ...SHEET_SPECS,
  // An umbrella sheet's size: the walker's own size x the figure's height over its height below the canopy's rim x 0.92
  // (the shipped umbrella rows' ratio; tmp/r21-people/umbrella-ratio.ts measures it).
  walker('umbrella-schoolgirl', 84), { ...walker('umbrella-schoolboy', 91), file: 'umbrella-schoolboy-v2.png' }, walker('umbrella-youth', 87), walker('umbrella-housewife', 79), walker('shopper', 74),
  { ...walker('obaachan-painted', 68), file: 'obaachan-v4.png' }, { ...walker('umbrella-obaachan', 79), file: 'umbrella-obaachan-v3.png' },
  walker('umbrella-trench', 87), walker('umbrella-office-lady', 81), walker('umbrella-denim', 87), walker('umbrella-old-man', 84),
];

/**
 * Sheets whose generated SORA marks are replaced by the exact artwork before the ladder is cut (the generated ones
 * drift between poses and toward a kanji lookalike): red roundels on overalls and shirts take the emblem
 * (public/assets/branding/sora-emblem-source.png), the flags' white discs take the flag's own disc
 * (public/assets/sora-flag.png), turned with the cloth. The sheets on disk are not touched.
 */
export const EMBLEM_SHEETS: ReadonlySet<string> = new Set(['crew.png', 'fan.png', 'fan-cheer.png']);
interface Stamp { readonly image: Image; readonly cx: number; readonly cy: number; readonly r: number }
let stamps: { readonly disc: Stamp; readonly flag: Stamp } | null = null;
function emblemStamps(): { readonly disc: Stamp; readonly flag: Stamp } {
  if (stamps) return stamps;
  const emblem: Image = PNG.sync.read(readFileSync(join(root, 'public/assets/branding/sora-emblem-source.png')));
  const flag: Image = PNG.sync.read(readFileSync(join(root, 'public/assets/sora-flag.png')));
  // The flag's white disc: the extent of its white pixels.
  let x0 = flag.width, y0 = flag.height, x1 = 0, y1 = 0;
  for (let y = 0; y < flag.height; y += 2) for (let x = 0; x < flag.width; x += 2) {
    const i = (y * flag.width + x) * 4;
    if (flag.data[i]! > 215 && flag.data[i + 1]! > 215 && flag.data[i + 2]! > 215) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  return stamps = { disc: { image: emblem, cx: EMBLEM_CIRCLE.x + EMBLEM_CIRCLE.size / 2, cy: EMBLEM_CIRCLE.y + EMBLEM_CIRCLE.size / 2, r: EMBLEM_CIRCLE.size / 2 },
    flag: { image: flag, cx: (x0 + x1 + 1) / 2, cy: (y0 + y1 + 1) / 2, r: (x1 - x0 + 1) / 2 } };
}
/** The artwork's disc drawn over the circle (cx, cy, r) of `image`, turned by `angle` (radians, clockwise on screen), each pixel the mean of its footprint. */
function stamp(image: Image, from: Stamp, cx: number, cy: number, r: number, angle: number): void {
  const k = from.r / r, cos = Math.cos(angle), sin = Math.sin(angle), taps = 6;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
    if (x < 0 || y < 0 || x >= image.width || y >= image.height || Math.hypot(x + .5 - cx, y + .5 - cy) > r - .35) continue;
    let red = 0, green = 0, blue = 0, n = 0;
    for (let j = 0; j < taps; j++) for (let i = 0; i < taps; i++) {
      const dx = x + (i + .5) / taps - cx, dy = y + (j + .5) / taps - cy;
      const sx = Math.round(from.cx + (dx * cos + dy * sin) * k - .5), sy = Math.round(from.cy + (-dx * sin + dy * cos) * k - .5);
      if (sx < 0 || sy < 0 || sx >= from.image.width || sy >= from.image.height) continue;
      const p = (sy * from.image.width + sx) * 4; red += from.image.data[p]!; green += from.image.data[p + 1]!; blue += from.image.data[p + 2]!; n++;
    }
    if (!n) continue;
    const o = (y * image.width + x) * 4; image.data[o] = Math.round(red / n); image.data[o + 1] = Math.round(green / n); image.data[o + 2] = Math.round(blue / n); image.data[o + 3] = 255;
  }
}
export interface StampedMark { readonly kind: 'emblem' | 'flag'; readonly x: number; readonly y: number; readonly r: number; readonly degrees: number }
/** Find the generated marks on a sheet and stamp the exact artwork over them; returns what was stamped. */
export function stampEmblems(image: Image): StampedMark[] {
  const { width, height, data } = image, marks: StampedMark[] = [];
  const kind = new Uint8Array(width * height); // 1 mark red, 2 white
  for (let k = 0; k < width * height; k++) {
    const i = k * 4; if (data[i + 3]! < 200) continue;
    const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
    if (r > 150 && g < 75 && b < 85 && r > 2.4 * Math.max(g, b)) kind[k] = 1; else if (r > 205 && g > 205 && b > 205) kind[k] = 2;
  }
  interface Blob { x0: number; y0: number; x1: number; y1: number; n: number; sx: number; sy: number; sxx: number; syy: number; sxy: number; pixels: number[] }
  const blobs = (of: number, least: number): Blob[] => {
    const seen = new Uint8Array(width * height), list: Blob[] = [];
    for (let start = 0; start < width * height; start++) {
      if (kind[start] !== of || seen[start]) continue;
      const blob: Blob = { x0: width, y0: height, x1: 0, y1: 0, n: 0, sx: 0, sy: 0, sxx: 0, syy: 0, sxy: 0, pixels: [] }, stack = [start];
      seen[start] = 1;
      while (stack.length) {
        const k = stack.pop()!, x = k % width, y = (k - x) / width;
        blob.n++; blob.sx += x; blob.sy += y; blob.sxx += x * x; blob.syy += y * y; blob.sxy += x * y; blob.pixels.push(k);
        blob.x0 = Math.min(blob.x0, x); blob.x1 = Math.max(blob.x1, x); blob.y0 = Math.min(blob.y0, y); blob.y1 = Math.max(blob.y1, y);
        for (const n of [k - 1, k + 1, k - width, k + width]) {
          if (n < 0 || n >= width * height || seen[n] || kind[n] !== of || (n === k - 1 && x === 0) || (n === k + 1 && x === width - 1)) continue;
          seen[n] = 1; stack.push(n);
        }
      }
      if (blob.n >= least) list.push(blob);
    }
    return list;
  };
  /** A blob shaped like a disc with a mark cut from it: square extent, clear corners, most of the circle its own. */
  const round = (blob: Blob): { cx: number; cy: number; r: number } | null => {
    const w = blob.x1 - blob.x0 + 1, h = blob.y1 - blob.y0 + 1, r = Math.max(w, h) / 2, cx = (blob.x0 + blob.x1 + 1) / 2, cy = (blob.y0 + blob.y1 + 1) / 2;
    if (w < 7 || h < 7 || w / h < .8 || w / h > 1.25) return null;
    // It reaches its circle all the way round (a tilted flag fills a square extent too, but only at its corners).
    let outside = 0; const reach = new Float32Array(16);
    for (const k of blob.pixels) {
      const x = k % width, y = (k - x) / width, dx = x + .5 - cx, dy = y + .5 - cy, d = Math.hypot(dx, dy);
      if (d > r + 1) outside++;
      const sector = Math.floor((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI) * 16) % 16; reach[sector] = Math.max(reach[sector]!, d);
    }
    const fill = blob.n / (Math.PI * r * r);
    // (The emblem's legs cut its lower rim, so a few sectors may fall short.)
    return outside > blob.n * .02 || fill < .42 || fill > .97 || reach.filter(d => d >= r * .8).length < 12 ? null : { cx, cy, r };
  };
  const { disc, flag } = emblemStamps(), reds = blobs(1, 60), whites = blobs(2, 60), roundels: StampedMark[] = [];
  for (const red of reds) {
    // A flag: a large red cloth round a white disc. Its long axis gives the cloth's turn (within a quarter turn of level).
    // Otherwise a red roundel takes the emblem.
    const before = marks.length, w = red.x1 - red.x0 + 1, h = red.y1 - red.y0 + 1;
    const emblem = () => { const circle = round(red); if (circle) roundels.push({ kind: 'emblem', x: circle.cx, y: circle.cy, r: circle.r, degrees: 0 }); };
    if (Math.min(w, h) < 40) { emblem(); continue; }
    const mx = red.sx / red.n, my = red.sy / red.n, a = red.sxx / red.n - mx * mx, c = red.syy / red.n - my * my, b = red.sxy / red.n - mx * my;
    let angle = .5 * Math.atan2(2 * b, a - c); if (angle > Math.PI / 2) angle -= Math.PI; if (angle < -Math.PI / 2) angle += Math.PI;
    for (const white of whites) {
      const circle = round(white); if (!circle || circle.r < Math.min(w, h) * .12) continue;
      if (circle.cx < red.x0 || circle.cx > red.x1 || circle.cy < red.y0 || circle.cy > red.y1) continue;
      // Ringed by the cloth's red.
      let ring = 0, around = 0;
      for (let t = 0; t < 24; t++) {
        const x = Math.round(circle.cx + Math.cos(t / 24 * 2 * Math.PI) * (circle.r + 3)), y = Math.round(circle.cy + Math.sin(t / 24 * 2 * Math.PI) * (circle.r + 3));
        if (x < 0 || y < 0 || x >= width || y >= height) continue; around++; if (kind[y * width + x] === 1) ring++;
      }
      if (ring > around * .7) marks.push({ kind: 'flag', x: circle.cx, y: circle.cy, r: circle.r, degrees: angle * 180 / Math.PI });
    }
    if (marks.length === before) emblem();
  }
  // A flag's own mark is a red blob too: only roundels outside every flag disc take the emblem.
  for (const roundel of roundels) if (!marks.some(mark => mark.kind === 'flag' && Math.hypot(mark.x - roundel.x, mark.y - roundel.y) < mark.r)) marks.push(roundel);
  for (const mark of marks) stamp(image, mark.kind === 'flag' ? flag : disc, mark.x, mark.y, mark.r, mark.degrees * Math.PI / 180);
  return marks;
}

export interface Cell { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray }
const blank = (width: number, height: number): Cell => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });

/**
 * A frame's cell at every ladder level, as RGBA with a hard edge. `lines` (round 22; 0 as round 21): how much more a dark
 * source pixel counts in a reduced texel than a light one, so eyes, brows, lapels and folds survive the smaller levels.
 */
function frameLevels(sheet: Sheet, image: Image, box: { x0: number; y0: number; x1: number; y1: number }, scale: number, wide: boolean, ladder: SpriteLadder, lines = 0): Cell[] {
  const reduced = reduce(image, box, scale), figure = sheet.despeck ? despeck(reduced, sheet.despeck) : reduced;
  const cellWidth = SPRITE_CELL.width * (wide ? 2 : 1);
  const left = Math.round(cellWidth / 2 - (sheet.centre === 'box' ? figure.width / 2 : headCentre(figure))), top = SPRITE_BASELINE + 1 - figure.height;
  // Level 0: the shipped atlas's cell.
  const base = blank(cellWidth, SPRITE_CELL.height);
  for (let y = 0; y < figure.height; y++) for (let x = 0; x < figure.width; x++) {
    const i = (y * figure.width + x) * 4, ax = left + x, ay = top + y;
    if (!figure.data[i + 3] || ax < 0 || ax >= cellWidth || ay < 0 || ay >= SPRITE_CELL.height) continue;
    base.data.set(figure.data.subarray(i, i + 4), (ay * cellWidth + ax) * 4);
  }
  return ladder.levels.map((level, k) => {
    if (k === 0) return base;
    const f = level.unit / ladder.levels[0]!.unit, cell = blank(level.cellWidth * (wide ? 2 : 1), level.cellHeight);
    const cover = new Float32Array(cell.width * cell.height); let most = 0;
    for (let j = 0; j < cell.height; j++) for (let i = 0; i < cell.width; i++) {
      // The texel's footprint in the level-0 cell, then in the sheet (or, for a despecked figure, in the cleaned cell).
      const X0 = i / f, X1 = (i + 1) / f, Y0 = j / f, Y1 = (j + 1) / f;
      let r = 0, g = 0, b = 0, a = 0, weight = 0;
      const gather = (source: Image, sx0: number, sy0: number, sx1: number, sy1: number, bx0: number, by0: number, bx1: number, by1: number): number => {
        const area = (sx1 - sx0) * (sy1 - sy0);
        for (let y = Math.max(by0, Math.floor(sy0)); y < Math.min(by1, Math.ceil(sy1)); y++) for (let x = Math.max(bx0, Math.floor(sx0)); x < Math.min(bx1, Math.ceil(sx1)); x++) {
          const w = (Math.min(x + 1, sx1) - Math.max(x, sx0)) * (Math.min(y + 1, sy1) - Math.max(y, sy0)); if (w <= 0) continue;
          const p = (y * source.width + x) * 4, alpha = source.data[p + 3]! / 255 * w;
          const dark = lines > 0 ? alpha * (1 + lines * (1 - (.3 * source.data[p]! + .59 * source.data[p + 1]! + .11 * source.data[p + 2]!) / 255) ** 2) : alpha;
          r += source.data[p]! * dark; g += source.data[p + 1]! * dark; b += source.data[p + 2]! * dark; a += alpha; weight += dark;
        }
        return area;
      };
      const area = sheet.despeck ? gather(base, X0, Y0, X1, Y1, 0, 0, base.width, base.height)
        : gather(image, box.x0 + (X0 - left) / scale, box.y0 + (Y0 - top) / scale, box.x0 + (X1 - left) / scale, box.y0 + (Y1 - top) / scale, box.x0, box.y0, box.x1, box.y1);
      if (area > 0 && a > 0) {
        const o = (j * cell.width + i) * 4; cell.data[o] = r / weight; cell.data[o + 1] = g / weight; cell.data[o + 2] = b / weight;
        cover[j * cell.width + i] = a / area; most = Math.max(most, a / area);
      }
    }
    // A texel at least half covered is the figure's; the smallest levels keep thinner limbs (0.4), and a figure too
    // small to half-fill any texel (a cat at the last level) keeps its fullest ones.
    const need = Math.min(level.unit <= 8 ? .4 : .5, most * .7);
    for (let k = 0; k < cover.length; k++) if (cover[k]! > 0 && cover[k]! >= need) cell.data[k * 4 + 3] = 255; else cell.data.fill(0, k * 4, k * 4 + 4);
    return cell;
  });
}

/** Crisper small levels: each opaque texel pushed away from the mean of its opaque 3 x 3 neighbourhood. */
function sharpen(cell: Cell, amount: number): void {
  if (amount <= 0) return;
  const { width, height, data } = cell, out = new Uint8ClampedArray(data);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const o = (y * width + x) * 4; if (!data[o + 3]) continue;
    let r = 0, g = 0, b = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const p = (ny * width + nx) * 4; if (!data[p + 3]) continue;
      r += data[p]!; g += data[p + 1]!; b += data[p + 2]!; n++;
    }
    out[o] = data[o]! + (data[o]! - r / n) * amount; out[o + 1] = data[o + 1]! + (data[o + 1]! - g / n) * amount; out[o + 2] = data[o + 2]! + (data[o + 2]! - b / n) * amount;
  }
  data.set(out);
}

/** A palette of at most `count` colours for a row's texels: median cut on a 5-bit histogram, then three k-means rounds. */
export function rowPalette(cells: readonly Cell[], count: number): number[][] {
  const bins = new Map<number, [number, number, number, number]>();
  for (const { data } of cells) for (let o = 0; o < data.length; o += 4) {
    if (!data[o + 3]) continue;
    const key = (data[o]! >> 3) << 10 | (data[o + 1]! >> 3) << 5 | data[o + 2]! >> 3, bin = bins.get(key);
    if (bin) { bin[0] += data[o]!; bin[1] += data[o + 1]!; bin[2] += data[o + 2]!; bin[3]++; } else bins.set(key, [data[o]!, data[o + 1]!, data[o + 2]!, 1]);
  }
  const points = [...bins.values()].map(([r, g, b, n]) => ({ c: [r / n, g / n, b / n] as number[], n }));
  if (!points.length) return [];
  const WEIGHT = [2, 4, 3];
  let boxes = [points];
  const spread = (box: typeof points) => {
    let best = 0, axis = 0;
    for (let k = 0; k < 3; k++) {
      let lo = Infinity, hi = -Infinity; for (const p of box) { lo = Math.min(lo, p.c[k]!); hi = Math.max(hi, p.c[k]!); }
      if ((hi - lo) * WEIGHT[k]! > best) { best = (hi - lo) * WEIGHT[k]!; axis = k; }
    }
    return { best, axis };
  };
  while (boxes.length < count) {
    let pick = -1, most = 0;
    boxes.forEach((box, i) => { if (box.length < 2) return; const weight = spread(box).best * Math.sqrt(box.reduce((s, p) => s + p.n, 0)); if (weight > most) { most = weight; pick = i; } });
    if (pick < 0) break;
    const box = boxes[pick]!, { axis } = spread(box);
    box.sort((p, q) => p.c[axis]! - q.c[axis]!);
    const total = box.reduce((s, p) => s + p.n, 0); let run = 0, cut = 1;
    for (let i = 0; i < box.length - 1; i++) { run += box[i]!.n; if (run >= total / 2) { cut = i + 1; break; } }
    boxes = [...boxes.slice(0, pick), box.slice(0, cut), box.slice(cut), ...boxes.slice(pick + 1)];
  }
  const mean = (box: typeof points) => { let n = 0; const c = [0, 0, 0]; for (const p of box) { n += p.n; for (let k = 0; k < 3; k++) c[k]! += p.c[k]! * p.n; } return c.map(v => v / n); };
  let palette = boxes.map(mean);
  for (let round = 0; round < 3; round++) {
    const groups: (typeof points)[] = palette.map(() => []);
    for (const p of points) groups[nearest(palette, p.c[0]!, p.c[1]!, p.c[2]!)]!.push(p);
    palette = palette.map((c, i) => groups[i]!.length ? mean(groups[i]!) : c);
  }
  return palette.map(c => c.map(Math.round));
}
function nearest(palette: readonly number[][], r: number, g: number, b: number): number {
  let best = 0, least = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const c = palette[i]!, d = 2 * (c[0]! - r) ** 2 + 4 * (c[1]! - g) ** 2 + 3 * (c[2]! - b) ** 2;
    if (d < least) { least = d; best = i; }
  }
  return best;
}

/** A cell as ladder bytes: 0 clear, else the palette index (1-63), plus INK on the rim with the colour of the figure inside it. */
export function indexCell(cell: Cell, palette: readonly number[][]): Uint8Array {
  const { width, height, data } = cell, index = new Uint8Array(width * height), out = new Uint8Array(width * height);
  for (let k = 0; k < width * height; k++) if (data[k * 4 + 3]) index[k] = 1 + nearest(palette, data[k * 4]!, data[k * 4 + 1]!, data[k * 4 + 2]!);
  const at = (x: number, y: number) => x < 0 || y < 0 || x >= width || y >= height ? 0 : index[y * width + x]!;
  const rim = (x: number, y: number) => at(x, y) !== 0 && (!at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1));
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const own = at(x, y); if (!own) continue;
    if (!rim(x, y)) { out[y * width + x] = own; continue; }
    // The figure's colour just inside the rim: the commonest inner neighbour (edge neighbours first).
    const votes = new Map<number, number>();
    for (const [dx, dy, weight] of [[-1, 0, 2], [1, 0, 2], [0, -1, 2], [0, 1, 2], [-1, -1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, 1]] as const) {
      const n = at(x + dx, y + dy); if (n && !rim(x + dx, y + dy)) votes.set(n, (votes.get(n) ?? 0) + weight);
    }
    let colour = own, most = 0; for (const [n, v] of votes) if (v > most) { most = v; colour = n; }
    out[y * width + x] = colour | SPRITE_LADDER_INK;
  }
  return out;
}

/** Every frame of every row at every level as ladder bytes, with the rows' palettes: what a ladder image is packed from. */
export interface LadderCells {
  /** By row: its frames (`bytes[k]` is level k's cell, `width[k]` texels wide). */
  readonly rows: Map<number, { readonly column: number; readonly bytes: Uint8Array[]; readonly width: number[] }[]>;
  readonly palettes: number[][][]; readonly used: string[]; readonly missing: string[];
  /** The SORA marks replaced by the exact artwork, by sheet. */ readonly stamped: Record<string, StampedMark[]>;
}
/** `sheets`: what to build from; `only`: just these rows (a quick look); `sharp`: the small levels' sharpening; `lines`: see frameLevels. */
export function ladderCells(sheets: readonly Sheet[] = LADDER_SHEETS, only?: ReadonlySet<string>, sharp = .35, lines = 0): LadderCells {
  const ladder = spriteLadder(), used: string[] = [], missing: string[] = [], stamped: Record<string, StampedMark[]> = {};
  const cells = new Map<number, { column: number; cells: Cell[] }[]>();
  for (const sheet of sheets) {
    if (only && !sheet.frames.some(frame => only.has(frame.row))) continue;
    const file = join(SHEETS, sheet.file);
    if (!existsSync(file)) { missing.push(sheet.file); continue; }
    used.push(sheet.file);
    const image: Image = PNG.sync.read(readFileSync(file));
    if (EMBLEM_SHEETS.has(sheet.file)) stamped[sheet.file] = stampEmblems(image);
    const grid = figures(image, sheet.columns, sheet.rows);
    const cellBox = ([c, r]: readonly [number, number]) => grid[r]?.[c] ?? null;
    const ref = cellBox(sheet.reference);
    if (!ref) throw new Error(`${sheet.file}: the scale reference cell is empty.`);
    const scale = sheet.size * SPRITE_SCALE / (sheet.axis === 'width' ? ref.x1 - ref.x0 : ref.y1 - ref.y0);
    for (const frame of sheet.frames) {
      if (only && !only.has(frame.row)) continue;
      const box = cellBox(frame.from);
      if (!box) throw new Error(`${sheet.file}: cell ${frame.from} is empty.`);
      const levels = frameLevels(sheet, image, box, scale, !!frame.wide, ladder, lines);
      levels.forEach((cell, k) => { if (k > 0) sharpen(cell, sharp); });
      const row = ladderRow(frame.row);
      if (!cells.has(row)) cells.set(row, []);
      cells.get(row)!.push({ column: frame.column, cells: levels });
    }
  }
  const palettes: number[][][] = [], rows: LadderCells['rows'] = new Map();
  for (const [row, frames] of cells) {
    // The palette comes from the three largest levels, where the drawing's own colours dominate the blends.
    const palette = rowPalette(frames.flatMap(frame => frame.cells.slice(0, 3)), SPRITE_LADDER_COLOURS - 1);
    palettes[row] = palette;
    rows.set(row, frames.map(frame => ({ column: frame.column, bytes: frame.cells.map(cell => indexCell(cell, palette)), width: frame.cells.map(cell => cell.width) })));
  }
  return { rows, palettes, used, missing, stamped };
}

export interface LadderBuild { readonly ladder: SpriteLadder; readonly data: Uint8Array; readonly used: string[]; readonly missing: string[]; readonly palettes: number[][][];
  /** The SORA marks replaced by the exact artwork, by sheet. */ readonly stamped: Record<string, StampedMark[]> }
/** Round 21's ladder image (one texture): `only`: build just these rows (a quick look); `sharp`: the small levels' sharpening. */
export function buildLadder(only?: ReadonlySet<string>, sharp = .35): LadderBuild {
  const ladder = spriteLadder(), data = new Uint8Array(ladder.width * ladder.height), { rows, palettes, used, missing, stamped } = ladderCells(LADDER_SHEETS, only, sharp);
  for (const [row, frames] of rows) {
    palettes[row]!.forEach((colour, i) => { for (let k = 0; k < 3; k++) data[(ladder.palette.y + row) * ladder.width + ladder.palette.x + (i + 1) * 3 + k] = colour[k]!; });
    for (const frame of frames) frame.bytes.forEach((bytes, k) => {
      const level = ladder.levels[k]!, width = frame.width[k]!, x0 = level.x + frame.column * level.cellWidth, y0 = level.y + row * level.cellHeight;
      for (let y = 0; y < level.cellHeight; y++) data.set(bytes.subarray(y * width, (y + 1) * width), (y0 + y) * ladder.width + x0);
    });
  }
  return { ladder, data, used, missing, palettes, stamped };
}

/** One frame of a row at a level as RGBA (the rim inked as the shader's full ink does), for review images and tests. */
export function ladderFrame(build: LadderBuild, row: number, column: number, level: number, wide = false, ink = .3): Cell {
  const { ladder, data, palettes } = build, at = ladder.levels[level]!, cell = blank(at.cellWidth * (wide ? 2 : 1), at.cellHeight);
  for (let y = 0; y < cell.height; y++) for (let x = 0; x < cell.width; x++) {
    const byte = data[(at.y + row * at.cellHeight + y) * ladder.width + at.x + column * at.cellWidth + x]!, colour = byte & (SPRITE_LADDER_INK - 1);
    if (!colour) continue;
    const c = palettes[row]![colour - 1]!, shade = byte & SPRITE_LADDER_INK ? ink : 1, o = (y * cell.width + x) * 4;
    cell.data[o] = c[0]! * shade; cell.data[o + 1] = c[1]! * shade * .85; cell.data[o + 2] = Math.min(255, c[2]! * shade * 1.15); cell.data[o + 3] = 255;
  }
  return cell;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const arg = (name: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
  const only = arg('--rows') ? new Set(arg('--rows')!.split(',')) : undefined;
  const started = Date.now(), build = buildLadder(only), { ladder } = build;
  if (build.missing.length && !only) { console.error(`Missing sheets in art/street-sprites: ${build.missing.join(', ')}. Not writing the ladder.`); process.exit(1); }
  // The round-21 image is shipped: it is written only where it is missing, or to --out (round 22 builds its own, build-street-sprites-r22.ts).
  const out = arg('--out') ?? (only || existsSync(join(root, LADDER_FILE)) ? undefined : join(root, LADDER_FILE));
  if (out) {
    mkdirSync(dirname(out), { recursive: true });
    const grey = { colorType: 0, inputColorType: 0, bitDepth: 8, inputHasAlpha: false } as const;
    const png = new PNG({ width: ladder.width, height: ladder.height, ...grey } as ConstructorParameters<typeof PNG>[0]);
    png.data = Buffer.from(build.data.buffer, build.data.byteOffset, build.data.length);
    writeFileSync(out, (PNG.sync.write as (png: unknown, options: unknown) => Buffer)(png, grey));
    console.log(`wrote ${out} (${ladder.width} x ${ladder.height}, ${ladder.levels.length} levels, ${ladder.rows} rows) from ${build.used.length} sheets in ${Math.round((Date.now() - started) / 1000)} s`);
  }
  for (const [file, marks] of Object.entries(build.stamped))
    console.log(`${file}: ${marks.length} marks stamped (${marks.map(m => `${m.kind} r${m.r.toFixed(0)}${m.kind === 'flag' ? ` ${m.degrees.toFixed(0)}deg` : ''}`).join(', ')})`);
  const stampReview = arg('--stamp-review');
  if (stampReview) for (const file of EMBLEM_SHEETS) {
    const image = PNG.sync.read(readFileSync(join(SHEETS, file))); stampEmblems(image);
    mkdirSync(stampReview, { recursive: true }); writeFileSync(join(stampReview, file), PNG.sync.write(image));
  }
  const review = arg('--review');
  if (review) {
    // The chosen rows' front, back and side walking frames at every level, each level 1:1 and again enlarged to level 0's height.
    const names = (arg('--review-rows') ?? [...(only ?? ['salaryman', 'office-lady', 'schoolgirl', 'obaachan', 'umbrella-salaryman'])].join(',')).split(',');
    const columns = [0, 2, 6, 11, 12], zoom = 3, pad = 6, levels = [0, 1, 2, 3, 4, 5, 6];
    const cellW = SPRITE_CELL.width, cellH = SPRITE_CELL.height;
    const width = pad + levels.length * (columns.length * cellW / 2 + pad) * 1 * zoom / 1.5, height = names.length * (cellH * zoom / 1.5 + pad) + pad;
    const sheet = new PNG({ width: Math.ceil(width), height: Math.ceil(height) });
    for (let k = 0; k < sheet.data.length; k += 4) { sheet.data[k] = 58; sheet.data[k + 1] = 52; sheet.data[k + 2] = 74; sheet.data[k + 3] = 255; }
    names.forEach((name, n) => levels.forEach((level, l) => columns.forEach((column, c) => {
      const cell = ladderFrame(build, ladderRow(name), column, level), k = zoom / 1.5 * (ladder.levels[0]!.unit / ladder.levels[level]!.unit);
      const ox = Math.round(pad + l * (columns.length * cellW / 2 + pad) * zoom / 1.5 + c * cellW / 2 * zoom / 1.5 - cellW * zoom / 1.5 / 4), oy = Math.round(pad + n * (cellH * zoom / 1.5 + pad));
      for (let y = 0; y < cell.height * k; y++) for (let x = 0; x < cell.width * k; x++) {
        const i = (Math.floor(y / k) * cell.width + Math.floor(x / k)) * 4; if (!cell.data[i + 3]) continue;
        const px = ox + x, py = oy + y; if (px < 0 || py < 0 || px >= sheet.width || py >= sheet.height) continue;
        sheet.data.set(cell.data.subarray(i, i + 4), (py * sheet.width + px) * 4);
      }
    })));
    writeFileSync(review, PNG.sync.write(sheet));
    console.log(`review: ${review} (${names.join(', ')}; levels ${levels.join(', ')} left to right, each enlarged to the same height)`);
  }
}
