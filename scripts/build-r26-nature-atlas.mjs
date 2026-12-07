#!/usr/bin/env node
// Round 26 (NATURE): builds the real picture's foliage atlases from Codex image_gen leaf-cluster sheets.
//
//   node scripts/build-r26-nature-atlas.mjs <out-dir> <layout.json>
//
// layout.json: { "size": 2048, "cells": 4, "normalSize": 1024, "name": "street-leaves", ["twig": "dark",]
//   "rows": [ { "source": "gen/ginkgo-raw.png", "quadrants": [0, 1, 2, 3] }, ... ] }
// Each source is a 2 x 2 sheet of transparent-background clusters; every chosen quadrant fills one atlas cell (row-major).
// A row may also list "cells": [{ "source": ..., "quadrant": n }] to mix sheets.
//
// Per cell: the generator's semi-transparent lime fringe is cut (alpha < 0.94 -> 0 after a one-pixel erosion) and the
// edge colour is replaced by its interior neighbours'; the colour is then bled into the transparent area so mip levels
// never pull in black or lime. Outputs (WebP via cwebp, lossless alpha):
//   <name>-color.webp   sRGB colour, alpha = leaf coverage
//   <name>-normal.webp  tangent-space normal from a domed-leaf height (rgb) and translucency in alpha (thin green leaf 1,
//                       twig and stalk 0)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');

const [outDir, layoutPath] = process.argv.slice(2);
if (!outDir || !layoutPath) throw new Error('usage: build-r26-nature-atlas.mjs <out-dir> <layout.json>');
const layout = JSON.parse(readFileSync(layoutPath, 'utf8'));
const base = dirname(resolve(layoutPath));
const size = layout.size, cells = layout.cells, cell = size / cells, normalSize = layout.normalSize ?? size / 2;

const sources = new Map();
function source(path) {
  if (!sources.has(path)) sources.set(path, PNG.sync.read(readFileSync(resolve(base, path))));
  return sources.get(path);
}

/** Bilinear sample of an RGBA image with premultiplied colour (so transparent pixels don't darken edges). */
function sampler(img) {
  const { width: w, height: h, data } = img;
  return (x, y) => {
    x = Math.min(w - 1.001, Math.max(0, x)); y = Math.min(h - 1.001, Math.max(0, y));
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, out = [0, 0, 0, 0];
    for (const [dx, dy, wt] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
      const i = ((y0 + dy) * w + x0 + dx) * 4, a = data[i + 3] / 255;
      out[0] += data[i] * a * wt; out[1] += data[i + 1] * a * wt; out[2] += data[i + 2] * a * wt; out[3] += a * wt;
    }
    return out;
  };
}

/** Area-averaged resample of one quadrant into an n x n cell (supersampled 3 x 3 per target pixel). */
function resampleQuadrant(img, quadrant, n) {
  const half = img.width / 2, ox = (quadrant % 2) * half, oy = Math.floor(quadrant / 2) * half;
  const sample = sampler(img), rgb = new Float32Array(n * n * 3), alpha = new Float32Array(n * n);
  const scale = half / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const acc = [0, 0, 0, 0];
    for (let sy = 0; sy < 3; sy++) for (let sx = 0; sx < 3; sx++) {
      const s = sample(ox + (x + (sx + .5) / 3) * scale, oy + (y + (sy + .5) / 3) * scale);
      for (let k = 0; k < 4; k++) acc[k] += s[k] / 9;
    }
    const i = y * n + x;
    alpha[i] = acc[3];
    for (let k = 0; k < 3; k++) rgb[i * 3 + k] = acc[3] > 1e-4 ? acc[k] / acc[3] : 0;
  }
  return { rgb, alpha };
}

/** Cuts the fringe and rebuilds edge colour from the interior; returns a clean alpha mask and bled colour. */
function clean({ rgb, alpha }, n) {
  const solid = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) solid[i] = alpha[i] >= .94 ? 1 : 0;
  // One-pixel erosion: the outermost solid ring still carries the matte's tint.
  const eroded = new Uint8Array(n * n);
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
    const i = y * n + x;
    eroded[i] = solid[i] && solid[i - 1] && solid[i + 1] && solid[i - n] && solid[i + n] ? 1 : 0;
  }
  // A lime fringe pixel inside the mask (very saturated yellow-green, brighter than any leaf) is re-coloured too.
  const trusted = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
    const lime = g > 150 && g > r * 1.55 && b < g * .28;
    trusted[i] = eroded[i] && !lime ? 1 : 0;
  }
  // Second pass of erosion on the trusted set near lime pixels is unnecessary; bleed colour outward from trusted.
  const out = new Float32Array(rgb);
  let frontier = [];
  const known = new Uint8Array(trusted);
  for (let i = 0; i < n * n; i++) if (!known[i]) out[i * 3] = out[i * 3 + 1] = out[i * 3 + 2] = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!known[y * n + x]) frontier.push(y * n + x);
  for (let pass = 0; pass < 64 && frontier.length; pass++) {
    const next = [], fill = [];
    for (const i of frontier) {
      const x = i % n, y = (i / n) | 0; let r = 0, g = 0, b = 0, c = 0;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
        const j = yy * n + xx; if (!known[j]) continue;
        r += out[j * 3]; g += out[j * 3 + 1]; b += out[j * 3 + 2]; c++;
      }
      if (c) fill.push([i, r / c, g / c, b / c]); else next.push(i);
    }
    for (const [i, r, g, b] of fill) { out[i * 3] = r; out[i * 3 + 1] = g; out[i * 3 + 2] = b; known[i] = 1; }
    frontier = next;
  }
  // Coverage: the eroded solid mask, softened by one pixel so the shader's alpha test has a gradient to work with.
  const cover = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    if (eroded[i]) { cover[i] = 1; continue; }
    let s = 0;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
      s += eroded[yy * n + xx];
    }
    cover[i] = s ? .35 : 0;
  }
  return { rgb: out, alpha: cover };
}

/** Euclidean-ish distance to the leaf edge (chamfer), for the domed-leaf height. */
function edgeDistance(alpha, n) {
  const big = 1e9, d = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) d[i] = alpha[i] >= .5 ? big : 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x; if (!d[i]) continue;
    if (x > 0) d[i] = Math.min(d[i], d[i - 1] + 1);
    if (y > 0) d[i] = Math.min(d[i], d[i - n] + 1);
    if (x > 0 && y > 0) d[i] = Math.min(d[i], d[i - n - 1] + 1.414);
    if (x < n - 1 && y > 0) d[i] = Math.min(d[i], d[i - n + 1] + 1.414);
  }
  for (let y = n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--) {
    const i = y * n + x; if (!d[i]) continue;
    if (x < n - 1) d[i] = Math.min(d[i], d[i + 1] + 1);
    if (y < n - 1) d[i] = Math.min(d[i], d[i + n] + 1);
    if (x < n - 1 && y < n - 1) d[i] = Math.min(d[i], d[i + n + 1] + 1.414);
    if (x > 0 && y < n - 1) d[i] = Math.min(d[i], d[i + n - 1] + 1.414);
  }
  return d;
}

function blur(src, n, radius) {
  const tmp = new Float32Array(n * n), out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let s = 0, c = 0;
    for (let k = -radius; k <= radius; k++) { const xx = x + k; if (xx < 0 || xx >= n) continue; s += src[y * n + xx]; c++; }
    tmp[y * n + x] = s / c;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let s = 0, c = 0;
    for (let k = -radius; k <= radius; k++) { const yy = y + k; if (yy < 0 || yy >= n) continue; s += tmp[yy * n + x]; c++; }
    out[y * n + x] = s / c;
  }
  return out;
}

const colour = new PNG({ width: size, height: size });
const normalCell = normalSize / cells;
const normal = new PNG({ width: normalSize, height: normalSize });
const entries = [];
layout.rows.forEach((row, r) => {
  const list = row.cells ?? row.quadrants.map(quadrant => ({ source: row.source, quadrant }));
  list.forEach((entry, c) => entries.push({ r, c, ...entry }));
});
for (const { r, c, source: path, quadrant } of entries) {
  const img = source(path);
  const cleaned = clean(resampleQuadrant(img, quadrant, cell), cell);
  // Colour cell.
  for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
    const i = y * cell + x, o = ((r * cell + y) * size + c * cell + x) * 4;
    for (let k = 0; k < 3; k++) colour.data[o + k] = Math.round(Math.min(255, Math.max(0, cleaned.rgb[i * 3 + k])));
    colour.data[o + 3] = Math.round(cleaned.alpha[i] * 255);
  }
  // Height: a dome over each leaf (distance to its edge, saturating) plus a little luminance relief (veins are darker
  // grooves); normals at the normal atlas's resolution.
  const dist = edgeDistance(cleaned.alpha, cell);
  const lum = new Float32Array(cell * cell);
  for (let i = 0; i < cell * cell; i++) lum[i] = (cleaned.rgb[i * 3] * .3 + cleaned.rgb[i * 3 + 1] * .59 + cleaned.rgb[i * 3 + 2] * .11) / 255;
  const fine = blur(lum, cell, 1);
  const height = new Float32Array(cell * cell);
  for (let i = 0; i < cell * cell; i++) height[i] = Math.min(1, Math.sqrt(dist[i] / 14)) * 3.0 + fine[i] * 1.2;
  const smooth = blur(height, cell, 1);
  const ratio = cell / normalCell;
  for (let y = 0; y < normalCell; y++) for (let x = 0; x < normalCell; x++) {
    let nx = 0, ny = 0, a = 0, twig = 0;
    for (let sy = 0; sy < ratio; sy++) for (let sx = 0; sx < ratio; sx++) {
      const X = Math.min(cell - 2, Math.max(1, x * ratio + sx)), Y = Math.min(cell - 2, Math.max(1, y * ratio + sy)), i = Y * cell + X;
      nx += smooth[i + 1] - smooth[i - 1]; ny += smooth[i + cell] - smooth[i - cell];
      a += cleaned.alpha[i];
      const R = cleaned.rgb[i * 3], G = cleaned.rgb[i * 3 + 1];
      // Brown twigs and stalks; for blossom ("twig": "dark"), only the dark wood (pale pink petals are thin too).
      const B = cleaned.rgb[i * 3 + 2], L = (R * .3 + G * .59 + B * .11) / 255;
      twig += (layout.twig === 'dark' ? L < .38 && R > G : R > G * .92) ? 1 : 0;
    }
    const s = ratio * ratio; nx /= s; ny /= s; a /= s; twig /= s;
    // Image y runs down; the texture's v (and tangent-space +y) runs up after flipY, so +ny in the image is -y.
    const strength = 1.6, vx = -nx * strength, vy = ny * strength, vz = 1, len = Math.hypot(vx, vy, vz);
    const o = ((r * normalCell + y) * normalSize + c * normalCell + x) * 4;
    normal.data[o] = Math.round((vx / len * .5 + .5) * 255);
    normal.data[o + 1] = Math.round((vy / len * .5 + .5) * 255);
    normal.data[o + 2] = Math.round((vz / len * .5 + .5) * 255);
    // Translucency: thin leaf 1, twigs and stalks (brown) 0; transparent texels keep 1 so mips stay neutral.
    normal.data[o + 3] = Math.round(255 * (a > .02 ? 1 - Math.min(1, twig * 1.5) : 1));
  }
}
mkdirSync(outDir, { recursive: true });
const name = layout.name;
const tmpColour = join(outDir, `${name}-color.png`), tmpNormal = join(outDir, `${name}-normal.png`);
writeFileSync(tmpColour, PNG.sync.write(colour));
writeFileSync(tmpNormal, PNG.sync.write(normal));
// -exact keeps the bled colour under transparent texels (mip levels and the alpha test edge need it).
execFileSync('cwebp', ['-quiet', '-q', '90', '-alpha_q', '100', '-exact', '-m', '6', tmpColour, '-o', join(outDir, `${name}-color.webp`)]);
execFileSync('cwebp', ['-quiet', '-q', '92', '-alpha_q', '100', '-exact', '-m', '6', tmpNormal, '-o', join(outDir, `${name}-normal.webp`)]);
console.log(JSON.stringify({ name, size, cells, normalSize, entries: entries.length }));
