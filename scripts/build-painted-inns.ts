/**
 * npx tsx scripts/build-painted-inns.ts
 *
 * Architectural prints only, from four of our own paintings. Each traced
 * quadrilateral isolates one window, tiled plane, hanging sign or board face.
 * The inverse homography restores the straight-on view for the 3-D surface;
 * the game camera then supplies its own perspective and the actual occlusion.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pngjs from 'pngjs';
import { INN_ART, type InnArt } from '../src/game/three/period-city/painted-shops';

const root = new URL('../', import.meta.url);
const { PNG } = pngjs;
const paths = {
  night: 'art/reference/mockups/hakone-night-v2.png',
  morning: 'art/reference/mockups/nikko-sunrise-v2.png',
  hakone: 'public/assets/screens/course-hakone-v2.png',
  nikko: 'public/assets/screens/course-nikko-v2.png',
};
// Clockwise from top left, in source pixels. Keep vehicles, sky and pavements out.
type Point = readonly [number, number];
type Cut = readonly [keyof typeof paths, Point, Point, Point, Point];
const cuts: Record<InnArt, Cut> = {
  dining: ['hakone', [111, 113], [256, 159], [255, 270], [111, 251]],
  tea: ['hakone', [164, 394], [279, 374], [278, 519], [164, 550]],
  banquet: ['night', [66, 31], [173, 84], [173, 190], [66, 153]],
  lounge: ['morning', [76, 205], [204, 246], [204, 330], [76, 306]],
  curtain: ['night', [1478, 223], [1609, 186], [1609, 273], [1478, 303]],
  library: ['morning', [1530, 268], [1598, 249], [1598, 344], [1530, 357]],
  counter: ['morning', [1479, 454], [1554, 452], [1554, 624], [1479, 605]],
  shoji: ['nikko', [264, 311], [360, 317], [360, 404], [264, 420]],
  slats: ['night', [0, 423], [63, 423], [63, 587], [0, 599]],
  corner: ['nikko', [459, 294], [547, 300], [546, 394], [459, 393]],
  noren: ['nikko', [381, 307], [458, 311], [458, 377], [382, 380]],
  tile: ['nikko', [313, 212], [445, 241], [481, 268], [321, 248]],
  roof: ['hakone', [171, 315], [259, 320], [343, 343], [173, 344]],
  boards: ['hakone', [223, 581], [278, 557], [278, 609], [223, 627]],
  timber: ['nikko', [493, 312], [539, 314], [539, 376], [493, 376]],
  balustrade: ['morning', [0, 307], [163, 332], [163, 396], [0, 378]],
  ryokan: ['hakone', [302, 198], [359, 196], [359, 311], [302, 311]],
  onsen: ['hakone', [402, 214], [491, 222], [491, 263], [402, 256]],
  blind: ['morning', [46, 468], [207, 471], [207, 567], [46, 591]],
  lantern: ['hakone', [96, 434], [155, 429], [155, 522], [96, 528]],
};

// Unit square to source perspective quad (the last row is g, h, 1).
function projection([, [x0, y0], [x1, y1], [x2, y2], [x3, y3]]: Cut) {
  const dx = x0 - x1 + x2 - x3, dy = y0 - y1 + y2 - y3;
  const d = (x1 - x2) * (y3 - y2) - (x3 - x2) * (y1 - y2);
  const g = (dx * (y3 - y2) - dy * (x3 - x2)) / d, h = (dy * (x1 - x2) - dx * (y1 - y2)) / d;
  return (u: number, v: number) => {
    const q = 1 / (1 + g * u + h * v);
    return [
      (x0 + (x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v) * q,
      (y0 + (y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v) * q,
    ];
  };
}

const { columns, keys, cell, pad } = INN_ART;
const atlas = new PNG({ width: cell * columns, height: cell * Math.ceil(keys.length / columns) });
const saturate = (v: number) => Math.max(0, Math.min(1, v));
for (const [source, path] of Object.entries(paths)) {
  const image = PNG.sync.read(readFileSync(new URL(path, root)));
  if (image.width !== 1672 || image.height !== 941) throw new Error('Check tracing coordinates for ' + path);
  for (const [i, key] of keys.entries()) {
    const cut = cuts[key];
    if (cut[0] !== source) continue;
    const project = projection(cut), size = cell - 2 * pad;
    const ox = i % columns * cell, oy = Math.floor(i / columns) * cell;
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
      // Extrude the perimeter into the gutter for oblique texture footprints.
      const [a, b] = project(saturate((x + .5 - pad) / size), saturate((y + .5 - pad) / size));
      const left = Math.floor(a), top = Math.floor(b), fx = a - left, fy = b - top;
      const out = 4 * ((oy + y) * atlas.width + ox + x), row = image.width * 4;
      for (let channel = 0; channel < 3; channel++) {
        const pos = row * top + left * 4 + channel;
        const sample = (k: number) => image.data[k]! * (1 - fx) + image.data[k + 4]! * fx;
        atlas.data[out + channel] = Math.round((1 - fy) * sample(pos) + fy * sample(pos + row));
      }
      atlas.data[out + 3] = 255;
    }
  }
}
const path = fileURLToPath(new URL('public/' + INN_ART.path, root));
writeFileSync(path, PNG.sync.write(atlas, { colorType: 2 }));
console.log(path);
