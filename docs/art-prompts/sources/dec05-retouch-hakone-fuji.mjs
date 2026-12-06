// node docs/art-prompts/sources/dec05-retouch-hakone-fuji.mjs <generated course-hakone fix1 PNG> <out PNG>  (run from the repo root)
// Retouch: lower the distant Fuji cone in the Hakone key art into a low ridge, refilling the sky by
// reflecting the cloud texture just above it. Pixel-exact outside the edited rectangle.
import { readFileSync, writeFileSync } from 'node:fs';
import pngjs from 'pngjs';
const { PNG } = pngjs;
const [,, input, output] = process.argv;
const png = PNG.sync.read(readFileSync(input));
const { width, data } = png;
const at = (x, y) => (y * width + x) * 4;
const src = Buffer.from(data);
const x0 = 815, x1 = 1005, top = 96;
const ridge = x => Math.round(147 - 7 * Math.exp(-(((x - 905) / 55) ** 2)) - 2 * Math.sin(x / 9));
for (let x = x0; x <= x1; x++) {
  const h = ridge(x);
  // Feather the left/right ends into the existing ridge line.
  const edge = Math.min(x - x0, x1 - x) / 12;
  for (let y = top; y < h; y++) {
    const mirror = 2 * top - y - 1;
    const i = at(x, y), j = at(x, mirror);
    const a = Math.min(1, edge);
    for (let c = 0; c < 3; c++) data[i + c] = Math.round(src[j + c] * a + src[i + c] * (1 - a));
  }
  // A dark ridge-top outline like the neighbouring far hills.
  const k = at(x, h);
  if (edge >= 1) for (let c = 0; c < 3; c++) data[k + c] = Math.round(src[k + c] * .55 + [34, 30, 78][c] * .45);
}
writeFileSync(output, PNG.sync.write(png));
console.log(output);
