/**
 * Round 25 (docs/graphics-r25/city.md): the customers who stand inside the painted shops (shop-rooms.ts), seen from
 * the street with their backs to it. Cut from the shipped street-people atlas (public/assets/sprites/street-people.png,
 * itself built from the generated sheets in art/street-sprites): each figure's standing back view (walker column 5),
 * one row of `SHOP_PEOPLE.cells` cells at the atlas's own cell size and scale, transparent texels black so the
 * shader's mips do not bleed a colour round the figures.
 *
 *   npx tsx scripts/build-r25-shop-people.ts [out.png]   (default public/assets/r25/city/shop-people-v1.png)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pngjs from 'pngjs';
import { SPRITE_CELL, spriteRow } from '../src/game/three/period-city/street-sprites';
import { SHOP_PEOPLE } from '../src/game/three/period-city/shop-rooms';

const { PNG } = pngjs;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
/** Who browses a 1986 shop: office workers, shoppers, schoolchildren, the old (a mix of cloth and height). */
export const SHOP_PEOPLE_ROWS = ['salaryman', 'office-lady', 'housewife', 'old-man', 'schoolgirl', 'obaachan', 'denim', 'trench',
  'schoolboy', 'youth', 'tourist', 'yukata-woman'] as const;
/** The walker layout's standing back view. */
const BACK = 5;

export function buildShopPeople(atlas: { width: number; height: number; data: Uint8Array | Buffer }): InstanceType<typeof PNG> {
  if (SHOP_PEOPLE_ROWS.length !== SHOP_PEOPLE.cells) throw new Error('One figure per cell.');
  const { width, height } = SPRITE_CELL, out = new PNG({ width: width * SHOP_PEOPLE.cells, height });
  SHOP_PEOPLE_ROWS.forEach((name, i) => {
    const row = spriteRow(name);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const from = ((row * height + y) * atlas.width + BACK * width + x) * 4, to = (y * out.width + i * width + x) * 4;
      const alpha = atlas.data[from + 3]!;
      for (let k = 0; k < 3; k++) out.data[to + k] = alpha > 0 ? atlas.data[from + k]! : 0;
      out.data[to + 3] = alpha;
    }
  });
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const atlas = PNG.sync.read(readFileSync(join(root, 'public/assets/sprites/street-people.png')));
  const file = process.argv[2] ?? join(root, 'public/assets/r25/city/shop-people-v1.png');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, PNG.sync.write(buildShopPeople(atlas)));
  console.log(file);
}
