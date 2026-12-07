#!/usr/bin/env node
// Round 26 (NATURE): a seamless surface tile (bark, rock, litter) from one Codex image_gen square: colour and a
// tangent-space normal from its luminance relief (wrapping at the edges, so the tile stays seamless).
//   node scripts/build-r26-nature-tile.mjs <in.png> <out-dir> <name> [size=1024] [relief=2.5]
// Writes <name>-color.webp (sRGB) and <name>-normal.webp (rgb normal, alpha = height).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const { PNG } = createRequire(import.meta.url)('pngjs');

const [input, outDir, name, sizeArg, reliefArg] = process.argv.slice(2);
if (!input || !outDir || !name) throw new Error('usage: build-r26-nature-tile.mjs <in.png> <out-dir> <name> [size] [relief]');
const size = Number(sizeArg ?? 1024), relief = Number(reliefArg ?? 2.5);
const src = PNG.sync.read(readFileSync(input));
const out = new PNG({ width: size, height: size }), normal = new PNG({ width: size, height: size });
const scale = src.width / size;
const lum = new Float32Array(size * size);
for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
  const acc = [0, 0, 0];
  let count = 0;
  for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) {
    const X = Math.min(src.width - 1, Math.floor(x * scale + sx)), Y = Math.min(src.height - 1, Math.floor(y * scale + sy));
    const i = (Y * src.width + X) * 4; acc[0] += src.data[i]; acc[1] += src.data[i + 1]; acc[2] += src.data[i + 2]; count++;
  }
  const o = (y * size + x) * 4;
  for (let k = 0; k < 3; k++) out.data[o + k] = Math.round(acc[k] / count);
  out.data[o + 3] = 255;
  lum[y * size + x] = (acc[0] * .3 + acc[1] * .59 + acc[2] * .11) / count / 255;
}
// Height: luminance with its large-scale trend removed (lit ridges high, dark furrows low), lightly smoothed.
const wrap = v => (v + size) % size, at = (x, y) => lum[wrap(y) * size + wrap(x)];
const blurred = new Float32Array(size * size), R = 24;
{
  const tmp = new Float32Array(size * size);
  for (let y = 0; y < size; y++) { let s = 0; for (let k = -R; k <= R; k++) s += at(k, y); for (let x = 0; x < size; x++) { tmp[y * size + x] = s / (2 * R + 1); s += at(x + R + 1, y) - at(x - R, y); } }
  for (let x = 0; x < size; x++) { let s = 0; for (let k = -R; k <= R; k++) s += tmp[wrap(k) * size + x]; for (let y = 0; y < size; y++) { blurred[y * size + x] = s / (2 * R + 1); s += tmp[wrap(y + R + 1) * size + x] - tmp[wrap(y - R) * size + x]; } }
}
const height = new Float32Array(size * size);
for (let i = 0; i < size * size; i++) height[i] = lum[i] - blurred[i];
const h = (x, y) => height[wrap(y) * size + wrap(x)];
for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
  const dx = (h(x + 1, y) - h(x - 1, y)) * .5 + (h(x + 2, y) - h(x - 2, y)) * .25;
  const dy = (h(x, y + 1) - h(x, y - 1)) * .5 + (h(x, y + 2) - h(x, y - 2)) * .25;
  const vx = -dx * relief * 8, vy = dy * relief * 8, vz = 1, len = Math.hypot(vx, vy, vz), o = (y * size + x) * 4;
  normal.data[o] = Math.round((vx / len * .5 + .5) * 255);
  normal.data[o + 1] = Math.round((vy / len * .5 + .5) * 255);
  normal.data[o + 2] = Math.round((vz / len * .5 + .5) * 255);
  normal.data[o + 3] = Math.round(Math.min(1, Math.max(0, .5 + h(x, y) * 2.5)) * 255);
}
mkdirSync(outDir, { recursive: true });
const tmpColour = join(outDir, `${name}-color.png`), tmpNormal = join(outDir, `${name}-normal.png`);
writeFileSync(tmpColour, PNG.sync.write(out)); writeFileSync(tmpNormal, PNG.sync.write(normal));
execFileSync('cwebp', ['-quiet', '-q', '86', '-m', '6', tmpColour, '-o', join(outDir, `${name}-color.webp`)]);
execFileSync('cwebp', ['-quiet', '-q', '90', '-alpha_q', '100', '-exact', '-m', '6', tmpNormal, '-o', join(outDir, `${name}-normal.webp`)]);
console.log(JSON.stringify({ name, size }));
