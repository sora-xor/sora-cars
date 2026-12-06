// node docs/art-prompts/sources/dec05-retouch-nikko-lake.mjs <generated course-nikko fix1 PNG> <out PNG>  (run from the repo root)
// Retouch for the Nikko key art: the real Nikko road (JNR Nikko station -> Shinkyo -> Route 120 -> Kiyotaki) cannot
// see Lake Chuzenji, so the painted lake becomes further misty ridges, copied from the painting's own ridge band above
// it (88 px period, shifted sideways each band), with soft mist strips hiding the band seams.
import { readFileSync, writeFileSync } from 'node:fs';
import pngjs from 'pngjs';
const { PNG } = pngjs;
const [,, input, output] = process.argv;
const png = PNG.sync.read(readFileSync(input));
const { width, data } = png;
const at = (x, y) => (y * width + x) * 4;
const src = Buffer.from(data);
const box = { x0: 1120, x1: 1671, y0: 398, y1: 614 }, P = 88, top = 310;
const lakeish = (r, g, b) => {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  return (b >= r * .95 && b > g && l > 112 && l < 225 && (max - min) < 95) || (r > 200 && g > 120 && b < 190 && r > b);
};
const H = box.y1 + 4;
const mask = new Uint8Array(width * H);
for (let y = box.y0; y <= box.y1; y++) {
  let last = -99;
  for (let x = box.x0; x <= box.x1; x++) {
    const i = at(x, y);
    if (lakeish(src[i], src[i + 1], src[i + 2])) { if (x - last <= 6) for (let k = last + 1; k < x; k++) mask[y * width + k] = 1; mask[y * width + x] = 1; last = x; }
  }
}
const fill = new Uint8Array(mask);
for (let y = box.y0 + 3; y <= box.y1 - 3; y++) for (let x = box.x0 + 3; x <= box.x1 - 3; x++) {
  if (mask[y * width + x]) continue;
  let n = 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) n += mask[(y + dy) * width + x + dx];
  if (n >= 27) fill[y * width + x] = 1;
}
// Mist colour: the light, low-saturation pixels of the mist bank under the mountain.
let m = [0, 0, 0], mn = 0;
for (let y = 272; y <= 312; y++) for (let x = 1040; x <= 1360; x++) {
  const i = at(x, y), r = src[i], g = src[i + 1], b = src[i + 2];
  if (.3 * r + .55 * g + .15 * b > 160 && Math.max(r, g, b) - Math.min(r, g, b) < 70) { m[0] += r; m[1] += g; m[2] += b; mn++; }
}
if (!mn) throw new Error('no light, low-saturation mist pixels to sample'); // would paint black seams
m = m.map(v => v / mn);
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const sm = t => t * t * (3 - 2 * t);
const noise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf; };
let changed = 0;
for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) {
  if (!fill[y * width + x]) continue;
  const band = Math.floor((y - box.y0) / P), sy = top + ((y - box.y0) % P), sx = Math.max(0, x - 60 * band);
  const i = at(x, y), j = at(sx, sy), k = 1 - .07 * band; // nearer ridges a little darker
  // Mist strip over each seam, wispy along x, 4 px blocks like the painting.
  const bx = x >> 2, by = y >> 2;
  let a = 0;
  for (let s = 0; s <= band + 1; s++) {
    const d = (y - (box.y0 + s * P)) / 7;
    a = Math.max(a, .85 * Math.exp(-d * d) * (.45 + .55 * noise(bx / 14, s * 7.3)));
  }
  a *= .85 + .15 * hash(bx, by);
  for (let c = 0; c < 3; c++) data[i + c] = Math.round(src[j + c] * k * (1 - a) + m[c] * a);
  changed++;
}
writeFileSync(output, PNG.sync.write(png));
console.log(output, changed, m.map(Math.round));
