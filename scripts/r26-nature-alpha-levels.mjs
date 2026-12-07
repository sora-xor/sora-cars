#!/usr/bin/env node
// Round 26 (NATURE): the coverage-preserving alpha cutoff of each mip level of a foliage atlas (box-filtered mips, as
// generateMipmap makes them). Prints, per level, the threshold at which the level covers what level 0 covers at `cutoff`.
//   node scripts/r26-nature-alpha-levels.mjs <atlas.png> [cutoff=0.5]
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { PNG } = createRequire(import.meta.url)('pngjs');
const [path, cutoffArg] = process.argv.slice(2);
const cutoff = Number(cutoffArg ?? .5), png = PNG.sync.read(readFileSync(path));
let n = png.width, alpha = new Float32Array(n * n);
for (let i = 0; i < n * n; i++) alpha[i] = png.data[i * 4 + 3] / 255;
const target = alpha.reduce((s, a) => s + (a >= cutoff ? 1 : 0), 0) / (n * n);
const levels = [];
while (n >= 4) {
  const sorted = Float32Array.from(alpha).sort();
  // The threshold that keeps the target share of texels: the (1 - target) quantile.
  const t = sorted[Math.min(sorted.length - 1, Math.floor((1 - target) * sorted.length))];
  levels.push(Number(Math.max(.02, Math.min(cutoff, t)).toFixed(3)));
  const m = n / 2, next = new Float32Array(m * m);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++)
    next[y * m + x] = (alpha[2 * y * n + 2 * x] + alpha[2 * y * n + 2 * x + 1] + alpha[(2 * y + 1) * n + 2 * x] + alpha[(2 * y + 1) * n + 2 * x + 1]) / 4;
  alpha = next; n = m;
}
console.log(JSON.stringify({ coverage: Number(target.toFixed(4)), levels }));
