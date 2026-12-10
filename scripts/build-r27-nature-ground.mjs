#!/usr/bin/env node
// Round 27 (NATURE): builds the real picture's ground-cover atlas, `public/assets/r27/nature/ground-leaves-*.webp`.
//
//   node scripts/build-r27-nature-ground.mjs [out-dir=public/assets/r27/nature] [--seed 27]
//
// Everything is drawn procedurally here (no photographs, nothing downloaded): blades, leaves and fronds rasterised as
// antialiased tapered strokes and leaf outlines, composited back to front with a layered height for the normal map.
//
// Layout: 2048 x 2048, 4 x 4 cells of 512 (row-major, row 0 at the top). Every plant grows from its cell's bottom
// centre (the card's foot stands on the ground) and stays inside a margin, so no card shows a straight cut edge.
//   row 0  grass tufts: late-autumn gold, tawny with russet, green going gold, summer green;
//   row 1  cells 0-1 kumazasa (bamboo grass, its leaf margins withered pale in autumn), cell 2 a green fern, cell 3
//          bracken gone rust;
//   row 2  cell 0 red-leaved weeds and maple seedlings, cell 1 orange and yellow weeds, cell 2 a low clump of moss
//          and ivy (wall feet), cell 3 a low heap of fallen maple leaves (hollows, the kerb);
//   row 3  cell 0 clipped azalea (tsutsuji), opaque edge to edge (the hedges' faces); cells 1-3 empty.
//
// Outputs (WebP via cwebp, lossless alpha, -exact), as the other foliage atlases:
//   ground-leaves-color.webp   sRGB colour, alpha = coverage (colour bled under transparent texels for the mips)
//   ground-leaves-normal.webp  1024 px: tangent-space normal from the layered height; alpha the leaves' thinness
//                              (blades .45, leaves .35, stems 0) for the leaf material's translucency.
// GROUND_PNG=<file> also writes the colour atlas as PNG (for scripts/r26-nature-alpha-levels.mjs).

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
void readFileSync;

const SIZE = 2048, CELLS = 4, CELL = SIZE / CELLS, SS = 2, W = CELL * SS, NORMAL = 1024;

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

class Canvas {
  constructor() {
    this.rgb = new Float32Array(W * W * 3); this.alpha = new Float32Array(W * W);
    this.height = new Float32Array(W * W); this.thin = new Float32Array(W * W);
  }
  over(i, r, g, b, a, h, thin) {
    const k = 1 - a;
    this.rgb[i * 3] = r + this.rgb[i * 3] * k; this.rgb[i * 3 + 1] = g + this.rgb[i * 3 + 1] * k; this.rgb[i * 3 + 2] = b + this.rgb[i * 3 + 2] * k;
    this.alpha[i] = a + this.alpha[i] * k; this.height[i] = h * a + this.height[i] * k; this.thin[i] = thin * a + this.thin[i] * k;
  }
}

/** Content fades out over `band` px before a `margin` from the cell's edge. */
function marginFade(margin = 10 * SS, band = 26 * SS) {
  return (px, py) => smooth(0, band, Math.min(px, py, W - 1 - px, W - 1 - py) - margin);
}
const FADE = marginFade();
/** The margin fade in use (the azalea patch runs edge to edge and swaps in none). */
let leafFade = null;

/**
 * A leaf outline along the axis from (x0, y0) toward `angle` (radians, image frame, y down), `length` px long, at most
 * `width` px across; `profile(t)` its half-width share along it; `colour(t, across)` (across 0 at the midrib, 1 at the
 * margin) its colour 0-255; `z` its height, raised along the midrib.
 */
function leaf(canvas, x0, y0, angle, length, width, profile, colour, z, thin) {
  const ca = Math.cos(angle), sa = Math.sin(angle), reach = length + width;
  const bx0 = Math.max(0, Math.floor(x0 - reach)), bx1 = Math.min(W - 1, Math.ceil(x0 + reach));
  const by0 = Math.max(0, Math.floor(y0 - reach)), by1 = Math.min(W - 1, Math.ceil(y0 + reach));
  for (let py = by0; py <= by1; py++) for (let px = bx0; px <= bx1; px++) {
    const dx = px + .5 - x0, dy = py + .5 - y0, u = dx * ca + dy * sa, v = -dx * sa + dy * ca;
    const t = u / length;
    if (t < -.02 || t > 1.02) continue;
    const half = width * .5 * profile(clamp(t, 0, 1));
    const a = clamp(half + .5 - Math.abs(v), 0, 1) * (leafFade ?? FADE)(px, py);
    if (a < .01) continue;
    const across = half > .3 ? clamp(Math.abs(v) / half, 0, 1) : 0, c = colour(t, across);
    canvas.over(py * W + px, c[0] * a, c[1] * a, c[2] * a, a, z + .25 * (1 - across) + .1 * t, thin);
  }
}
const lanceolate = t => Math.pow(Math.sin(Math.PI * Math.pow(t, .75)), .85);
const oval = t => Math.pow(Math.sin(Math.PI * t), .6);
const stemShape = t => 1 - .5 * t;

/** A curved stroke (blade, rachis, stem): `segments` straight pieces turning by `curve` radians in all. */
function curved(canvas, x, y, angle, length, width, curve, base, tip, z, thin, segments = 7, onPoint = null) {
  let a = angle;
  for (let k = 0; k < segments; k++) {
    const t0 = k / segments, t1 = (k + 1) / segments, l = length / segments;
    const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l;
    const w0 = width * (1 - .85 * t0), w1 = width * (1 - .85 * t1);
    leaf(canvas, x, y, a, l * 1.06, Math.max(w0, w1) * 2, t => (w0 + (w1 - w0) * t) / Math.max(w0, w1) * .5 + .02,
      () => mixc(base, tip, (t0 + t1) * .5), z + t0 * .3, thin);
    if (onPoint) onPoint(nx, ny, a, t1);
    x = nx; y = ny; a += curve / segments;
  }
}

const FOOT = [.5, .95];

/** A grass tuft: `count` blades from one root, leaning out and arching over, back blades darker. */
function grassTuft(canvas, random, palette, count = 170) {
  for (let k = 0; k < count; k++) {
    const z = k / (count - 1), lean = (random() * 2 - 1), x = (FOOT[0] + lean * .05) * W, y = FOOT[1] * W;
    const angle = -Math.PI / 2 + lean * (.3 + .5 * random()), length = (.34 + .4 * random()) * (1 - .35 * Math.abs(lean)) * W;
    const shade = .55 + .55 * z, pick = palette[Math.floor(random() * palette.length)];
    const base = pick[0].map(c => c * shade), tip = pick[1].map(c => c * (shade * (.85 + .3 * random())));
    curved(canvas, x, y, angle, length, (3.4 + random() * 2.4) * SS, lean * (.5 + random() * .9), base, tip, z, .45);
  }
}

/** Kumazasa: stems rising from the root, each with a fan of broad drooping leaves, their margins withered pale. */
function sasa(canvas, random, stems = 7) {
  for (let s = 0; s < stems; s++) {
    const z0 = s / stems, lean = random() * 2 - 1, x = (FOOT[0] + lean * .05) * W, y = FOOT[1] * W;
    const height = (.2 + .24 * random()) * W, angle = -Math.PI / 2 + lean * .3;
    let tx = x, ty = y;
    curved(canvas, x, y, angle, height, 2 * SS, lean * .3, [70, 74, 40], [86, 92, 48], z0, 0, 5, (px, py) => { tx = px; ty = py; });
    const leaves = 4 + Math.floor(random() * 3);
    for (let k = 0; k < leaves; k++) {
      const z = z0 + (k + 1) / (leaves + 1) / stems, a = -Math.PI / 2 + (k / (leaves - 1) - .5) * 1.9 + (random() - .5) * .3;
      const droop = a + (Math.cos(a) > 0 ? .45 : -.45);
      const shade = .55 + .6 * z, l = (.19 + .08 * random()) * W, w = (.06 + .02 * random()) * W;
      const green = [34 * shade, 62 * shade, 30 * shade], pale = [190 * shade + 20, 178 * shade + 16, 128 * shade];
      leaf(canvas, tx, ty, droop, l, w, lanceolate, (t, across) => {
        const rib = across < .1 ? .25 : 0, edge = smooth(.66, .86, across) * (.7 + .3 * t);
        return mixc(mixc(green, [green[0] * 1.5, green[1] * 1.4, green[2] * 1.3], rib), pale, edge);
      }, z, .35);
    }
  }
}

/** A fern: fronds arching out of the root, each a rachis with paired pinnae, longest at its middle. */
function fern(canvas, random, base, tip, fronds = 7) {
  for (let f = 0; f < fronds; f++) {
    const z0 = f / fronds, lean = (f / (fronds - 1)) * 2 - 1 + (random() - .5) * .3, x = FOOT[0] * W, y = FOOT[1] * W;
    const length = (.5 + .3 * random()) * (1 - .25 * Math.abs(lean)) * W, angle = -Math.PI / 2 + lean * .75, shade = .6 + .55 * z0;
    const b = base.map(c => c * shade), t = tip.map(c => c * shade);
    curved(canvas, x, y, angle, length, 1.6 * SS, lean * 1.1, b, b, z0, 0, 12, (px, py, a, s) => {
      if (s < .12) return;
      const size = Math.sin(Math.PI * Math.pow(s, .8)) * .11 * W;
      for (const side of [-1, 1]) leaf(canvas, px, py, a + side * 1.05, size, size * .32, lanceolate, (u) => mixc(b, t, u * .8 + s * .2), z0 + s * .3, .4);
    });
  }
}

/** Weeds: thin stems with rounded leaves in the given tones (maple seedlings, knotweed going red). */
function weeds(canvas, random, tones, stems = 9) {
  for (let s = 0; s < stems; s++) {
    const z0 = s / stems, lean = random() * 2 - 1, x = (FOOT[0] + lean * .1) * W, y = FOOT[1] * W;
    const height = (.25 + .45 * random()) * W, tone = tones[Math.floor(random() * tones.length)], shade = .55 + .6 * z0;
    curved(canvas, x, y, -Math.PI / 2 + lean * .5, height, 1.4 * SS, lean * .4, [60, 40, 28], [80, 52, 34], z0, 0, 6, (px, py, a, t) => {
      if (t < .3 || random() < .25) return;
      for (const side of [-1, 1]) {
        const l = (.05 + .05 * random()) * W * (1.2 - .5 * t);
        leaf(canvas, px, py, a + side * (.8 + random() * .5), l, l * .7, oval, (u, across) => mixc(tone.map(c => c * shade), tone.map(c => c * shade * .6), across * .6 + u * .2), z0 + t * .3, .35);
      }
    });
  }
}

/** Moss and ivy: a low dense mound of tiny fronds, ivy leaves over it. */
function moss(canvas, random) {
  for (let k = 0; k < 1400; k++) {
    const z = k / 1399, u = random() * 2 - 1, top = (1 - u * u) * (.22 + .1 * random());
    const x = (.5 + u * .4) * W, y = (FOOT[1] - random() * top) * W, shade = .5 + .6 * z;
    leaf(canvas, x, y, -Math.PI / 2 + (random() - .5) * 1.6, (.02 + .02 * random()) * W, .012 * W, oval,
      () => [52 * shade, 78 * shade, 30 * shade + random() * 6], z * .5, .4);
  }
  for (let k = 0; k < 40; k++) {
    const z = .5 + k / 80, u = random() * 2 - 1, x = (.5 + u * .38) * W, y = (FOOT[1] - random() * .2 * (1 - u * u)) * W, shade = .5 + .5 * z;
    leaf(canvas, x, y, random() * Math.PI * 2, .06 * W, .06 * W, oval, (t, across) => mixc([26 * shade, 50 * shade, 24 * shade], [40 * shade, 66 * shade, 34 * shade], across), z, .3);
  }
}

const LEAF_TONES = [[150, 22, 14], [178, 40, 16], [196, 82, 18], [186, 120, 30], [110, 44, 22], [140, 28, 20]];
/** A low heap of fallen maple leaves: many small leaves, flat and tilted, piled toward the middle. */
function leafHeap(canvas, random) {
  for (let k = 0; k < 520; k++) {
    const z = k / 519, u = random() * 2 - 1, top = (1 - u * u) * .2;
    const x = (.5 + u * .42) * W, y = (FOOT[1] - .01 - random() * top) * W, shade = .45 + .65 * z;
    const tone = LEAF_TONES[Math.floor(random() * LEAF_TONES.length)].map(c => c * shade);
    const l = (.045 + .03 * random()) * W;
    // Seen at a low angle: a leaf is a squat oval, its lobes a ragged edge.
    leaf(canvas, x - l * .5, y, (random() - .5) * .5, l, l * (.35 + .25 * random()), t => oval(t) * (.85 + .15 * Math.sin(t * 31)), (t, across) => mixc(tone, tone.map(c => c * .62), across * .5), z * .6, .3);
  }
}

/** Clipped azalea: small glossy dark leaves edge to edge (opaque). */
function azalea(canvas, random) {
  for (let i = 0; i < W * W; i++) canvas.over(i, 16, 30, 16, 1, 0, .2);
  const all = () => 1;
  for (let k = 0; k < 9000; k++) {
    const z = k / 8999, x = (random() * 1.1 - .05) * W, y = (random() * 1.1 - .05) * W, shade = .45 + .7 * z;
    const l = (.025 + .015 * random()) * W;
    const save = leafFade; leafFade = all;
    leaf(canvas, x, y, random() * Math.PI * 2, l, l * .5, oval, (t, across) => mixc([30 * shade, 58 * shade, 26 * shade], [56 * shade, 86 * shade, 40 * shade], (1 - across) * .5 + t * .2), z, .25);
    leafFade = save;
  }
}

// ---------------------------------------------------------------- assemble
const colour = new PNG({ width: SIZE, height: SIZE });
const normal = new PNG({ width: NORMAL, height: NORMAL });
const NC = NORMAL / CELLS;

function bake(canvas, row, column) {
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
    colour.data[o + 3] = Math.round(clamp(alpha[j], 0, 1) * 255);
  }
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

const GOLD = [[[70, 58, 22], [212, 168, 74]], [[64, 50, 20], [196, 142, 56]], [[58, 56, 24], [178, 160, 82]]];
const TAWNY = [[[60, 40, 18], [176, 112, 50]], [[56, 30, 16], [150, 70, 36]], [[66, 52, 22], [196, 150, 70]]];
const TURNING = [[[40, 58, 22], [150, 160, 66]], [[44, 60, 24], [190, 170, 80]], [[36, 52, 20], [112, 138, 52]]];
const GREEN = [[[30, 52, 18], [92, 132, 48]], [[34, 58, 22], [110, 148, 58]], [[28, 46, 18], [78, 118, 40]]];
const jobs = [
  [0, 0, (c, r) => grassTuft(c, r, GOLD)],
  [0, 1, (c, r) => grassTuft(c, r, TAWNY)],
  [0, 2, (c, r) => grassTuft(c, r, TURNING)],
  [0, 3, (c, r) => grassTuft(c, r, GREEN)],
  [1, 0, (c, r) => sasa(c, r, 7)],
  [1, 1, (c, r) => sasa(c, r, 9)],
  [1, 2, (c, r) => fern(c, r, [34, 62, 22], [92, 136, 46])],
  [1, 3, (c, r) => fern(c, r, [88, 46, 20], [190, 110, 44])],
  [2, 0, (c, r) => weeds(c, r, [[176, 30, 18], [150, 22, 16], [196, 64, 20], [96, 70, 26]])],
  [2, 1, (c, r) => weeds(c, r, [[206, 112, 22], [214, 160, 40], [190, 82, 20], [120, 120, 40]])],
  [2, 2, (c, r) => moss(c, r)],
  [2, 3, (c, r) => leafHeap(c, r)],
  [3, 0, (c, r) => azalea(c, r)],
];
for (const [row, column, draw] of jobs) {
  const canvas = new Canvas();
  draw(canvas, rng(SEED * 1000 + row * 10 + column));
  bake(canvas, row, column);
  let covered = 0;
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) covered += colour.data[((row * CELL + y) * SIZE + column * CELL + x) * 4 + 3] >= 128 ? 1 : 0;
  process.stderr.write(`cell ${row},${column}: coverage ${(covered / CELL / CELL).toFixed(3)}\n`);
}
for (let i = 0; i < NORMAL * NORMAL; i++) if (!normal.data[i * 4 + 2]) { normal.data[i * 4] = 128; normal.data[i * 4 + 1] = 128; normal.data[i * 4 + 2] = 255; normal.data[i * 4 + 3] = 102; }

mkdirSync(outDir, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'r27-ground-'));
const tmpColour = join(work, 'ground-leaves-color.png'), tmpNormal = join(work, 'ground-leaves-normal.png');
writeFileSync(tmpColour, PNG.sync.write(colour));
writeFileSync(tmpNormal, PNG.sync.write(normal));
if (process.env.GROUND_PNG) writeFileSync(process.env.GROUND_PNG, PNG.sync.write(colour));
execFileSync('cwebp', ['-quiet', '-q', '90', '-alpha_q', '100', '-exact', '-m', '6', tmpColour, '-o', join(outDir, 'ground-leaves-color.webp')]);
execFileSync('cwebp', ['-quiet', '-q', '92', '-alpha_q', '100', '-exact', '-m', '6', tmpNormal, '-o', join(outDir, 'ground-leaves-normal.webp')]);
console.log(JSON.stringify({ out: outDir, size: SIZE, cells: CELLS, normal: NORMAL, seed: SEED }));
