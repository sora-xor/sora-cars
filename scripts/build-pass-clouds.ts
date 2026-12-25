/**
 * npx tsx scripts/build-pass-clouds.ts
 *
 * Texture strips for the upper atmosphere of the mountain passes. Store only
 * uninterrupted cloud banks, never a full reference frame. Working at the
 * source resolution preserves the edges of even the smallest tufts of cloud.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import pngjs from 'pngjs';

const { PNG } = pngjs;
const root = new URL('../', import.meta.url);
for (const [painting, route, left, top, width, height] of [
  ['nikko-sunrise-v2', 'nikko', 488, 3, 360, 226],
  ['hakone-night-v2', 'hakone', 709, 5, 135, 247],
] as const) {
  const source = PNG.sync.read(readFileSync(new URL('art/reference/mockups/' + painting + '.png', root)));
  if (source.width !== 1672 || source.height !== 941) throw new Error('Check cloud bounds in ' + painting);
  const strip = new PNG({ width, height });
  PNG.bitblt(source, strip, left, top, width, height, 0, 0);
  const dest = new URL('public/assets/race-painted/' + route + '-clouds-v1.png', root);
  writeFileSync(dest, PNG.sync.write(strip, { colorType: 2 }));
}
