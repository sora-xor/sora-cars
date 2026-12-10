#!/usr/bin/env node
// Round 27 (NATURE): builds the real picture's conifer atlas, `public/assets/r27/nature/conifer-leaves-*.webp`.
//
//   node scripts/build-r27-nature-conifer.mjs [out-dir=public/assets/r27/nature] [--seed 27]
//
// No new photographs and nothing downloaded: the sugi cells are composites of round 26's approved sugi spray photographs
// (public/assets/r26/nature/mountain-leaves-color.webp, row 0, read and never written), and the pine needles are drawn
// procedurally here.
//
// Layout: 2048 x 2048, 4 x 4 cells of 512 (row-major, row 0 at the top of the image):
//   row 0  sugi clumps: the tuft at a branch's end, seen from the side (a dense rounded mound of foliage whose lower
//          edge breaks into hanging spray tips), four variants;
//   row 1  cells 0-1 wide sugi tiers (a branch's run of foliage, wider than tall, drooping at the tips); cell 2 the
//          spire (the leader's upright top tuft); cell 3 a dense sugi patch, opaque edge to edge (the crown's core);
//   row 2  black pine (kuromatsu) pads: a cloud-pruned pad of needle brushes seen from the side, flat-topped, four;
//   row 3  cells 0-1 pine pads seen from below/above (round brushes); cell 2 a dense pine patch, opaque (the pad's
//          core); cell 3 empty.
// Each cell's content stays inside its cell with a margin, so no card shows a straight cut edge.
//
// Outputs (WebP via cwebp, lossless alpha, -exact):
//   conifer-leaves-color.webp   sRGB colour, alpha = coverage (colour bled under transparent texels for the mips)
//   conifer-leaves-normal.webp  1024 px: tangent-space normal from the composite's layered height, and in alpha the
//                               foliage's thinness (needles .4, brown stems 0) for the leaf material's translucency.
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const seedAt = args.indexOf('--seed');
const SEED = seedAt >= 0 ? Number(args[seedAt + 1]) : 27;
const outDir = resolve(root, args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--seed') ?? 'public/assets/r27/nature');

const SIZE = 2048, CELLS = 4, CELL = SIZE / CELLS, SS = 2, W = CELL * SS, NORMAL = 1024;

/** A small deterministic generator (mulberry32). */
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the r26 sugi sprays (read only)
const work = mkdtempSync(join(tmpdir(), 'r27-conifer-'));
const mountainPng = join(work, 'mountain.png');
execFileSync('dwebp', ['-quiet', resolve(root, 'public/assets/r26/nature/mountain-leaves-color.webp'), '-o', mountainPng]);
const mountain = PNG.sync.read(readFileSync(mountainPng));
/** The sugi spray photographs (mountain atlas row 0): where each spray's stem starts (cell px) and its axis to its mass. */
const SPRAYS = [0, 1, 2].map(column => {
  const ox = column * CELL;
  // The stem: the topmost covered texel row's leftmost texel (each photograph hangs from its top edge).
  let attach = null;
  for (let y = 0; y < CELL && !attach; y++) for (let x = 0; x < CELL; x++) if (mountain.data[(y * SIZE + ox + x) * 4 + 3] > 200) { attach = [x, y]; break; }
  let sx = 0, sy = 0, n = 0;
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) if (mountain.data[(y * SIZE + ox + x) * 4 + 3] > 200) { sx += x; sy += y; n++; }
  const cx = sx / n, cy = sy / n, axis = Math.atan2(cy - attach[1], cx - attach[0]), length = Math.hypot(cx - attach[0], cy - attach[1]) * 1.9;
  return { ox, attach, axis, length };
});

/** Bilinear sample of the mountain atlas inside one sugi cell (premultiplied rgb, alpha); outside the cell nothing. */
function sampleSpray(spray, x, y, out) {
  if (x < 1 || y < 1 || x > CELL - 2 || y > CELL - 2) { out[0] = out[1] = out[2] = out[3] = 0; return; }
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  out[0] = out[1] = out[2] = out[3] = 0;
  for (let k = 0; k < 4; k++) {
    const dx = k & 1, dy = k >> 1, w = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy);
    const i = ((y0 + dy) * SIZE + spray.ox + x0 + dx) * 4, a = mountain.data[i + 3] / 255 * w;
    out[0] += mountain.data[i] * a; out[1] += mountain.data[i + 1] * a; out[2] += mountain.data[i + 2] * a; out[3] += a;
  }
}

// ---------------------------------------------------------------- a cell's canvas (supersampled)
class Canvas {
  constructor() {
    this.rgb = new Float32Array(W * W * 3); // premultiplied, 0..255
    this.alpha = new Float32Array(W * W);
    this.height = new Float32Array(W * W); // premultiplied height
    this.thin = new Float32Array(W * W); // premultiplied thinness
  }
  /** Composites one source texel over the canvas (back to front). */
  over(i, r, g, b, a, h, thin) {
    const k = 1 - a;
    this.rgb[i * 3] = r + this.rgb[i * 3] * k; this.rgb[i * 3 + 1] = g + this.rgb[i * 3 + 1] * k; this.rgb[i * 3 + 2] = b + this.rgb[i * 3 + 2] * k;
    this.alpha[i] = a + this.alpha[i] * k; this.height[i] = h * a + this.height[i] * k; this.thin[i] = thin * a + this.thin[i] * k;
  }
}

/**
 * One sugi spray stamped onto the canvas: its stem at (x, y) (canvas px), hanging toward `dir` (radians, image frame:
 * y down), `length` canvas px from stem to tip, mirrored or not; its colour times `shade` (rgb), its height `z` plus the
 * clump's dome `dome(x, y)`. `fade(x, y)`: the canvas's margin falloff.
 */
function stampSpray(canvas, spray, x, y, dir, length, flip, shade, z, dome, fade, stem = 0) {
  const scale = length / spray.length, reach = CELL * 1.45 * scale;
  const cd = Math.cos(dir), sd = Math.sin(dir), ca = Math.cos(spray.axis), sa = Math.sin(spray.axis), s = [0, 0, 0, 0];
  const x0 = Math.max(0, Math.floor(x - reach)), x1 = Math.min(W - 1, Math.ceil(x + reach));
  const y0 = Math.max(0, Math.floor(y - reach)), y1 = Math.min(W - 1, Math.ceil(y + reach));
  for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
    const dx = (px + .5 - x) / scale, dy = (py + .5 - y) / scale;
    const u = dx * cd + dy * sd; let v = -dx * sd + dy * cd;
    if (flip) v = -v;
    const qx = spray.attach[0] + u * ca - v * sa, qy = spray.attach[1] + u * sa + v * ca;
    sampleSpray(spray, qx, qy, s);
    // `stem`: the spray's first share of its length (the bare brown stem where it was cut) fades out.
    const f = fade(px, py) * (stem > 0 ? smooth(stem * .4, stem, u / spray.length) : 1), a = s[3] * f;
    if (a < .004) continue;
    // A spray is darker toward its stem, inside the clump, and lit toward its outer shoots.
    const lit = .62 + .38 * smooth(0, .65, u / spray.length);
    const r = s[0] / s[3] * lit, g = s[1] / s[3] * lit, b = s[2] / s[3] * lit;
    // Brown stems and older shoots pass no light; needles some.
    const thin = r > g * .92 ? 0 : .4;
    // Fine relief: the photograph's own luminance (needle ridges lighter).
    const lum = (r * .3 + g * .59 + b * .11) / 255;
    canvas.over(py * W + px, r * shade[0] * a, g * shade[1] * a, b * shade[2] * a, a, z + dome(px, py) + lum * .35, thin);
  }
}

/** The canvas margin: content fades out over the last `band` px before a `margin` from the edge (no straight cut). */
function marginFade(margin = 14 * SS, band = 40 * SS) {
  return (px, py) => {
    const d = Math.min(px, py, W - 1 - px, W - 1 - py) - margin;
    return smooth(0, band, d);
  };
}

/**
 * A sugi tuft: `count` sprays radiating from a heart a little above the clump's centre (so the upper ones arch up and
 * out, the lower ones hang), back to front, the back ones darker (the clump's own depth), the lower half darker still.
 * `cx, cy`: the clump's centre (shares of the cell); `rx, ry`: the spread of the stems; `len`: spray length range (shares
 * of the cell); `droop`: how far every spray's direction is pulled toward straight down.
 */
function sugiTuft(canvas, random, o) {
  const { count, cx, cy, rx, ry, len, droop, arch = .4, spread = 1.3, archLen = .55, archStem = 0, fade = marginFade() } = o;
  const dome = (px, py) => {
    const ex = (px - cx * W) / (W * (rx + len[1] * .7)), ey = (py - cy * W) / (W * (ry + len[1] * .6));
    return 1.6 * Math.sqrt(Math.max(0, 1 - ex * ex - ey * ey));
  };
  const down = Math.PI / 2;
  for (let k = 0; k < count; k++) {
    const z = k / (count - 1);
    let x, y, dir, stem;
    if (z < arch) {
      // The back: sprays from the clump's heart arching up and out (a branch tip's shoots curve up), its rounded top
      // and its sides; their stems are hidden by everything in front.
      const a = random() * Math.PI * 2, r = Math.sqrt(random()) * .35;
      x = (cx + Math.cos(a) * r * rx) * W; y = (cy + Math.sin(a) * r * ry) * W;
      dir = -Math.PI / 2 + (random() * 2 - 1) * spread;
      stem = archStem;
    } else {
      // The front: sprays across the mound hanging down and out, their cut stems faded so the mound's face is foliage.
      const a = random() * Math.PI * 2, r = Math.sqrt(random());
      x = (cx + Math.cos(a) * r * rx) * W; y = (cy - ry * .5 + Math.sin(a) * r * ry) * W;
      dir = Math.atan2(y - (cy - ry * 2) * W, x - cx * W) + (random() - .5) * .8;
      const delta = Math.atan2(Math.sin(down - dir), Math.cos(down - dir));
      dir += delta * droop * (.7 + .6 * random());
      stem = .22;
    }
    const length = (len[0] + random() * (len[1] - len[0])) * W * (z < arch ? archLen : 1);
    const spray = SPRAYS[random() < .45 ? 2 : random() < .6 ? 0 : 1];
    // The clump's depth: the back sprays darker; the lower half in its own shade; a little hue drift per spray.
    // (The arching back sprays that make the mound's top face the sky: lighter the more they point up.)
    const up = z < arch ? Math.max(0, -Math.sin(dir)) : 0;
    const below = smooth(cy - .05, cy + .3, y / W), depth = Math.max(.24 + .76 * Math.pow(z, 1.1), .38 + .5 * up), drift = (random() - .5) * .12;
    const shade = [depth * (1 - .22 * below) * (1 + drift), depth * (1 - .2 * below), depth * (1 - .18 * below) * (1 - drift * .6)];
    stampSpray(canvas, spray, x, y, dir, length, random() < .5, shade, z * 1.2, dome, fade, stem);
  }
}

/**
 * A dense patch: sprays stamped over the whole cell and beyond (the crown's core), nine tenths covered: its gaps give it
 * crisp edges close to (a closed core's far wall lies behind them), and its coarse mips close them.
 */
function sugiPatch(canvas, random) {
  const all = () => 1, flat = () => 0;
  for (let k = 0; k < 96; k++) {
    const z = k / 95, x = (random() * 1.3 - .15) * W, y = (random() * 1.45 - .5) * W;
    const dir = Math.PI / 2 + (random() - .5) * 1.6, length = (.3 + random() * .2) * W, depth = .45 + .45 * z;
    stampSpray(canvas, SPRAYS[Math.floor(random() * 3)], x, y, dir, length, random() < .5, [depth, depth, depth], z, flat, all);
  }
}

// ---------------------------------------------------------------- pine needles (procedural)

/**
 * One antialiased needle: a thin tapered segment from (x0, y0) to (x1, y1) (canvas px), `width` px at its base, its
 * colour lighter toward the tip.
 */
function needle(canvas, x0, y0, x1, y1, width, base, tip, z, fade) {
  const dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy;
  if (len2 < 1) return;
  const pad = width + 1.5;
  const bx0 = Math.max(0, Math.floor(Math.min(x0, x1) - pad)), bx1 = Math.min(W - 1, Math.ceil(Math.max(x0, x1) + pad));
  const by0 = Math.max(0, Math.floor(Math.min(y0, y1) - pad)), by1 = Math.min(W - 1, Math.ceil(Math.max(y0, y1) + pad));
  for (let py = by0; py <= by1; py++) for (let px = bx0; px <= bx1; px++) {
    const qx = px + .5 - x0, qy = py + .5 - y0, t = clamp((qx * dx + qy * dy) / len2, 0, 1);
    const ex = qx - t * dx, ey = qy - t * dy, d = Math.sqrt(ex * ex + ey * ey);
    const half = width * .5 * (1 - .75 * t) + .35;
    const a = clamp(half + .5 - d, 0, 1) * fade(px, py);
    if (a < .01) continue;
    const r = base[0] + (tip[0] - base[0]) * t, g = base[1] + (tip[1] - base[1]) * t, b = base[2] + (tip[2] - base[2]) * t;
    canvas.over(py * W + px, r * a, g * a, b * a, a, z + t * .4, .35);
  }
}

/** A twig: a thicker brown segment. */
function twig(canvas, x0, y0, x1, y1, width, z, fade) {
  needle(canvas, x0, y0, x1, y1, width, [62, 46, 36], [78, 60, 44], z, fade);
  // Stems pass no light.
}

/**
 * A black pine brush (one shoot): a short twig from (x, y) toward `dir`, its paired needles (8-14 cm, stiff, dark green)
 * radiating forward at 15-55 degrees along its last two thirds, the newest at the tip upright (the candle).
 */
function pineBrush(canvas, random, x, y, dir, length, shade, z, fade) {
  const cd = Math.cos(dir), sd = Math.sin(dir), ex = x + cd * length * .55, ey = y + sd * length * .55;
  twig(canvas, x, y, ex, ey, 2.6 * SS, z, fade);
  const count = Math.round(70 + random() * 40);
  for (let k = 0; k < count; k++) {
    const t = .25 + .75 * Math.pow(random(), .7), at = [x + (ex - x) * t, y + (ey - y) * t];
    const side = random() < .5 ? -1 : 1, spread = (.25 + random() * .75) * side;
    const a = dir + spread * (1 - .45 * t), l = length * (.55 + random() * .45) * (.75 + .25 * t);
    const tone = shade * (.72 + .5 * random()), deep = random();
    const base = [24 * tone, 46 * tone, 30 * tone], tip = [52 * tone + deep * 10, 82 * tone + deep * 12, 50 * tone];
    needle(canvas, at[0], at[1], at[0] + Math.cos(a) * l, at[1] + Math.sin(a) * l, 1.5 * SS, base, tip, z + t * .3, fade);
  }
}

/**
 * A cloud-pruned pad seen from the side: brushes rising from a flat run of twigs, pointing up and out, the top layer
 * lit, the ones beneath darker (the pad's own shade), its top flattish and its underside thin and dark.
 */
function pinePad(canvas, random, o) {
  const { cx = .5, cy = .58, rx = .33, ry = .12, count = 46, fade = marginFade() } = o;
  // The pad's underside first: twigs running out from its centre.
  for (let k = 0; k < 9; k++) {
    const a = (random() - .5) * 1.1 + (random() < .5 ? 0 : Math.PI);
    twig(canvas, cx * W, (cy + .06) * W, (cx + Math.cos(a) * rx * .9) * W, (cy + .02 + Math.sin(a) * ry * .4) * W, 4 * SS, 0, fade);
  }
  for (let k = 0; k < count; k++) {
    const z = k / (count - 1), u = (random() * 2 - 1), x = (cx + u * rx * (.6 + .4 * z)) * W;
    const top = 1 - u * u, y = (cy + ry * (.9 - z * 1.1) - top * ry * .5 * z + (random() - .5) * .04) * W;
    // Upward, leaning out toward the pad's edge.
    const dir = -Math.PI / 2 + u * .9 + (random() - .5) * .5, length = (.13 + random() * .07) * W;
    pineBrush(canvas, random, x, y, dir, length, .55 + .55 * z, z, fade);
  }
}

/** Pine brushes seen end-on from below or above: a round brush of needles radiating from its centre. */
function pineRound(canvas, random, o) {
  const { count = 26, fade = marginFade() } = o;
  for (let k = 0; k < count; k++) {
    const z = k / (count - 1), a = random() * Math.PI * 2, r = Math.sqrt(random()) * .26;
    const x = (.5 + Math.cos(a) * r) * W, y = (.5 + Math.sin(a) * r) * W;
    const n = Math.round(80 + random() * 40), shade = .5 + .55 * z;
    for (let j = 0; j < n; j++) {
      const b = random() * Math.PI * 2, l = (.08 + random() * .08) * W, tone = shade * (.72 + .5 * random());
      needle(canvas, x, y, x + Math.cos(b) * l, y + Math.sin(b) * l, 1.5 * SS, [22 * tone, 44 * tone, 28 * tone], [50 * tone, 80 * tone, 48 * tone], z, fade);
    }
  }
}

function pinePatch(canvas, random) {
  for (let i = 0; i < W * W; i++) canvas.over(i, 20, 34, 22, 1, 0, .2);
  const all = () => 1;
  for (let k = 0; k < 120; k++) {
    const x = (random() * 1.2 - .1) * W, y = (random() * 1.2 - .1) * W;
    pineBrush(canvas, random, x, y, -Math.PI / 2 + (random() - .5) * 2.4, (.12 + random() * .08) * W, .5 + .5 * (k / 119), k / 119, all);
  }
}

// ---------------------------------------------------------------- assemble
const colour = new PNG({ width: SIZE, height: SIZE });
const normal = new PNG({ width: NORMAL, height: NORMAL });
const NC = NORMAL / CELLS;

function bake(canvas, row, column) {
  // Down to the cell (box filter over SS x SS, premultiplied), then colour bled under the transparent texels.
  const n = CELL, rgb = new Float32Array(n * n * 3), alpha = new Float32Array(n * n), height = new Float32Array(n * n), thin = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let r = 0, g = 0, b = 0, a = 0, h = 0, t = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const i = (y * SS + sy) * W + x * SS + sx;
      r += canvas.rgb[i * 3]; g += canvas.rgb[i * 3 + 1]; b += canvas.rgb[i * 3 + 2]; a += canvas.alpha[i]; h += canvas.height[i]; t += canvas.thin[i];
    }
    const j = y * n + x, s = SS * SS;
    alpha[j] = a / s;
    if (a > 1e-4) { rgb[j * 3] = r / a; rgb[j * 3 + 1] = g / a; rgb[j * 3 + 2] = b / a; height[j] = h / a; thin[j] = t / a; }
  }
  const known = new Uint8Array(n * n);
  let frontier = [];
  for (let i = 0; i < n * n; i++) { known[i] = alpha[i] > .02 ? 1 : 0; if (!known[i]) frontier.push(i); }
  for (let pass = 0; pass < 96 && frontier.length; pass++) {
    const next = [], fill = [];
    for (const i of frontier) {
      const x = i % n, y = (i / n) | 0; let r = 0, g = 0, b = 0, c = 0;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
        const j = yy * n + xx; if (!known[j]) continue;
        r += rgb[j * 3]; g += rgb[j * 3 + 1]; b += rgb[j * 3 + 2]; c++;
      }
      if (c) fill.push([i, r / c, g / c, b / c]); else next.push(i);
    }
    for (const [i, r, g, b] of fill) { rgb[i * 3] = r; rgb[i * 3 + 1] = g; rgb[i * 3 + 2] = b; known[i] = 1; }
    frontier = next;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const j = y * n + x, o = ((row * n + y) * SIZE + column * n + x) * 4;
    for (let k = 0; k < 3; k++) colour.data[o + k] = Math.round(clamp(rgb[j * 3 + k], 0, 255));
    // A hard-ish coverage: the alpha test reads .5; the mips average it (coverage-preserving cutoffs per level).
    colour.data[o + 3] = Math.round(clamp(alpha[j], 0, 1) * 255);
  }
  // Normals at half the colour's resolution, from the layered height (smoothed by the 2 x 2 average).
  const ratio = n / NC;
  for (let y = 0; y < NC; y++) for (let x = 0; x < NC; x++) {
    let nx = 0, ny = 0, a = 0, t = 0;
    for (let sy = 0; sy < ratio; sy++) for (let sx = 0; sx < ratio; sx++) {
      const X = clamp(x * ratio + sx, 1, n - 2), Y = clamp(y * ratio + sy, 1, n - 2), i = Y * n + X;
      nx += height[i + 1] * alpha[i + 1] - height[i - 1] * alpha[i - 1]; ny += height[i + n] * alpha[i + n] - height[i - n] * alpha[i - n];
      a += alpha[i]; t += thin[i];
    }
    const s = ratio * ratio, strength = 1.4, vx = -nx / s * strength, vy = ny / s * strength, len = Math.hypot(vx, vy, 1);
    const o = ((row * NC + y) * NORMAL + column * NC + x) * 4;
    normal.data[o] = Math.round((vx / len * .5 + .5) * 255);
    normal.data[o + 1] = Math.round((vy / len * .5 + .5) * 255);
    normal.data[o + 2] = Math.round((1 / len * .5 + .5) * 255);
    normal.data[o + 3] = Math.round(255 * (a / s > .02 ? clamp(t / s, 0, 1) : .4));
  }
}

const jobs = [
  [0, 0, (c, r) => sugiTuft(c, r, { count: 19, cx: .5, cy: .36, rx: .18, ry: .12, len: [.36, .5], droop: .35 })],
  [0, 1, (c, r) => sugiTuft(c, r, { count: 18, cx: .5, cy: .34, rx: .19, ry: .1, len: [.34, .48], droop: .45 })],
  [0, 2, (c, r) => sugiTuft(c, r, { count: 20, cx: .5, cy: .38, rx: .17, ry: .13, len: [.34, .46], droop: .3, arch: .5 })],
  [0, 3, (c, r) => sugiTuft(c, r, { count: 17, cx: .5, cy: .33, rx: .18, ry: .1, len: [.38, .5], droop: .55 })],
  [1, 0, (c, r) => sugiTuft(c, r, { count: 23, cx: .5, cy: .34, rx: .26, ry: .08, len: [.3, .4], droop: .6, archLen: .5 })],
  [1, 1, (c, r) => sugiTuft(c, r, { count: 22, cx: .5, cy: .32, rx: .25, ry: .08, len: [.32, .42], droop: .7, archLen: .5 })],
  [1, 2, (c, r) => sugiTuft(c, r, { count: 44, cx: .5, cy: .7, rx: .07, ry: .14, len: [.38, .56], droop: 0, arch: 1, spread: .32, archLen: 1, archStem: .2 })],
  [1, 3, (c, r) => sugiPatch(c, r)],
  [2, 0, (c, r) => pinePad(c, r, {})],
  [2, 1, (c, r) => pinePad(c, r, { rx: .34, ry: .1, count: 52 })],
  [2, 2, (c, r) => pinePad(c, r, { rx: .28, ry: .14, count: 42, cy: .6 })],
  [2, 3, (c, r) => pinePad(c, r, { rx: .31, ry: .12, count: 48 })],
  [3, 0, (c, r) => pineRound(c, r, {})],
  [3, 1, (c, r) => pineRound(c, r, { count: 30 })],
  [3, 2, (c, r) => pinePatch(c, r)],
];
const only = process.env.CONIFER_CELLS ? new Set(process.env.CONIFER_CELLS.split(',')) : null;
for (const [row, column, draw] of jobs) {
  if (only && !only.has(`${row}${column}`)) continue;
  const canvas = new Canvas();
  draw(canvas, rng(SEED * 1000 + row * 10 + column));
  bake(canvas, row, column);
  let covered = 0;
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) covered += colour.data[((row * CELL + y) * SIZE + column * CELL + x) * 4 + 3] >= 128 ? 1 : 0;
  process.stderr.write(`cell ${row},${column}: coverage ${(covered / CELL / CELL).toFixed(3)}\n`);
}
// Empty cells keep a neutral normal.
for (let i = 0; i < NORMAL * NORMAL; i++) if (!normal.data[i * 4 + 2]) { normal.data[i * 4] = 128; normal.data[i * 4 + 1] = 128; normal.data[i * 4 + 2] = 255; normal.data[i * 4 + 3] = 102; }

mkdirSync(outDir, { recursive: true });
const tmpColour = join(work, 'conifer-leaves-color.png'), tmpNormal = join(work, 'conifer-leaves-normal.png');
writeFileSync(tmpColour, PNG.sync.write(colour));
writeFileSync(tmpNormal, PNG.sync.write(normal));
if (process.env.CONIFER_PNG) writeFileSync(process.env.CONIFER_PNG, PNG.sync.write(colour));
execFileSync('cwebp', ['-quiet', '-q', '90', '-alpha_q', '100', '-exact', '-m', '6', tmpColour, '-o', join(outDir, 'conifer-leaves-color.webp')]);
execFileSync('cwebp', ['-quiet', '-q', '92', '-alpha_q', '100', '-exact', '-m', '6', tmpNormal, '-o', join(outDir, 'conifer-leaves-normal.webp')]);
console.log(JSON.stringify({ out: outDir, size: SIZE, cells: CELLS, normal: NORMAL, seed: SEED, sprays: SPRAYS.map(s => ({ attach: s.attach, axis: +s.axis.toFixed(3), length: Math.round(s.length) })) }));
