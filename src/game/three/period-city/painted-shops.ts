import { Vector3 } from 'three';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { hashInts } from './layout';

/** Cropped surfaces from the game's own concept plates. The atlas builder uses
 * this same ordering and guard band. Each dark frame and reveal remains geometry. */
export const INN_ART = {
  path: 'assets/sprites/painted-inns-v1.png', cell: 176, pad: 12, columns: 5,
  keys: ['dining', 'tea', 'banquet', 'lounge', 'curtain',
    'library', 'counter', 'shoji', 'slats', 'corner',
    'noren', 'tile', 'roof', 'boards', 'timber',
    'balustrade', 'ryokan', 'onsen', 'blind', 'lantern'],
} as const;
export type InnArt = typeof INN_ART.keys[number];

function rect(i: number): [number, number, number, number] {
  const { columns, keys, cell, pad } = INN_ART;
  const w = columns * cell, h = Math.ceil(keys.length / columns) * cell;
  const u = i % columns * cell, v = Math.floor(i / columns) * cell;
  return [(u + pad) / w, 1 - (v + cell - pad) / h, (u + cell - pad) / w, 1 - (v + pad) / h];
}
const prints = INN_ART.keys.map((_, i) => rect(i));

/** The colours are material parameters: the room's level, light through its
 * paper/glass, and either the room seed or a surface's specular strength.
 * Anchor each room to its lower corner so a change of chunk or LOD doesn't
 * change the contents. This never consumes a draw from the lot's stream. */
function apply(b: CityMeshBuilder, key: InnArt, gain: number, corner: Vec3, draw: () => void): void {
  const i = INN_ART.keys.indexOf(key), roof = key === 'tile' || key === 'roof';
  const light = key === 'lantern' ? 1.35 : key === 'ryokan' || key === 'onsen' ? .79 : i < 10 ? 1 : 0;
  const { print, colour } = b, { r, g, b: blue } = colour;
  b.print = prints[i]!;
  let finish = roof ? .46 : light ? .115 : .035;
  if (light === 1) {
    const p = b.world(new Vector3(...corner));
    finish = (hashInts(Math.round(p.x * 10), Math.round(p.y * 10), Math.round(p.z * 10)) % 65536) / 65536;
  }
  colour.setRGB(gain, light, finish);
  draw();
  b.print = print;
  colour.setRGB(r, g, blue);
}

// Portrait cuts with a customer in them belong to individual door leaves.
// A second, narrower leaf closes the remainder of an unusually wide opening.
function panes(key: InnArt, width: number, height: number, draw: (art: InnArt, start: number, end: number) => void): void {
  const aspect = key === 'counter' ? .56 : key === 'library' ? .86 : key === 'tea' ? .96 : Infinity;
  const panel = aspect * height;
  if (width < panel + .24) draw(key, 0, width);
  else {
    draw(key, 0, panel);
    draw(width - panel > height * .58 ? 'shoji' : 'slats', panel, width);
  }
}

export function paintedFront(b: CityMeshBuilder, key: InnArt, x0: number, x1: number, y0: number, y1: number, z: number, gain = 1): void {
  panes(key, x1 - x0, y1 - y0, (art, a, c) => apply(b, art, gain, [x0 + a, y0, z], () => b.front('painted', x0 + a, x0 + c, y0, y1, z)));
}

export function paintedSide(b: CityMeshBuilder, key: InnArt, x: number, z0: number, z1: number, y0: number, y1: number, side: -1 | 1, gain = 1): void {
  panes(key, z1 - z0, y1 - y0, (art, a, c) => apply(b, art, gain, [x, y0, z0 + a], () => b.side('painted', x, z0 + a, z0 + c, y0, y1, side)));
}

/** Corners follow the print: bottom left to right, then top right to left. */
export function paintedQuad(b: CityMeshBuilder, key: InnArt, points: readonly Vec3[], normal: Vec3, gain = 1,
  crop?: readonly [number, number, number, number], lanternStamp = 0): void {
  apply(b, key, gain, points[0]!, () => {
    // The same print on both approaches. Paper has a fixed gloss, leaving
    // blue available for the house seal (zero is the SORA race crest).
    if (key === 'lantern') b.colour.b = lanternStamp;
    if (crop) {
      const [u, v, right, top] = b.print, w = right - u, h = top - v;
      b.print = [u + crop[0] * w, v + crop[1] * h, u + crop[2] * w, v + crop[3] * h];
    }
    b.face('painted', points, normal);
  });
}
