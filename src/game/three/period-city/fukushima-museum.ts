import { WALL_PATTERN, WINDOW_KIND, type CityMeshBuilder } from './geometry';

const PLASTER = '#e1dfd4', TILE = '#424448', EAVE = '#282b2e';

/** Broad steel roof with a shallow hip and a folded fascia. The long span
 * across the road frontage rises in two tiers above the recessed entrance. */
function roof(b: CityMeshBuilder, x: number, z: number, w: number, d: number, y: number, rise: number) {
  const a = x - w, c = x + w, near = z - d, far = z + d;
  const inset = Math.min(w, d) * .75, left = a + inset, right = c - inset;
  const front = near + inset, back = far - inset, h = y + rise;
  const slope = rise / Math.hypot(inset, rise), up = inset / Math.hypot(inset, rise);
  b.tint(EAVE).box('metal', a, c, y - .42, y, near, far, 't');
  b.tint('#54575a');
  for (const s of [-1, 1]) {
    const e = s < 0 ? near : far, t = s < 0 ? front : back;
    b.face('roof', [[a, y, e], [c, y, e], [right, h, t], [left, h, t]], [0, up, s * slope]);
    const edge = s < 0 ? a : c, top = s < 0 ? left : right;
    b.face('roof', [[edge, y, near], [edge, y, far], [top, h, back], [top, h, front]], [s * slope, up, 0]);
  }
  b.tint('#383c40').box('roof', left, right, h - .1, h + .14, front, back);
}

/** Fukushima Museum in the Sannomaru. The main range faces north, with a
 * shorter west and a longer east wing flanking the garden to the south. */
export function fukushimaMuseum(b: CityMeshBuilder, random: () => number) {
  b.tint('#aba69c').box('stone', -63, 63, -1.2, .26, 4, 68);
  for (let i = 0; i < 3; i++) b.tint('#bfb9ad').box('stone', -16, 16, -.42, .1 + .06 * i, i * 1.34, (i + 1) * 1.34);
  b.pattern = WALL_PATTERN.tile;
  for (const s of [-1, 1]) {
    const end = s === 1 ? 125 : 99, x = s * 41;
    b.tint(PLASTER).box('wall', x - 19, x + 19, -1.2, 6.8, 63, end);
    b.tint(TILE).box('wall', x - 19.1, x + 19.1, -.6, 2.3, 65, end + .1);
    roof(b, x, (65 + end) / 2, 21, (end - 65) / 2 + 2, 6.85, 4);
  }
  b.tint(PLASTER).box('wall', -60, 60, .24, 6.15, 12, 66);
  b.tint(TILE).box('wall', -60.2, 60.2, .25, 2.5, 11.8, 66.2);
  b.box('wall', -60.1, 60.1, 5.06, 6.22, 11.9, 66.1);
  // Deep-set gallery glazing between piers of precast tile panels.
  for (let i = -7; i <= 7; i++) {
    const x = i * 8, entry = Math.abs(i) < 2;
    b.tint(entry ? EAVE : TILE).box('wall', x - 3.89, x + 3.89, .26, 5.34, 11.48, 12);
    for (let j = 0; j < 4; j++) {
      const a = x - 3.76 + j * 1.89;
      b.window = [random(), entry ? WINDOW_KIND.lobby : WINDOW_KIND.dark];
      b.tint('#3e5054').box('glass', a, a + 1.78, entry ? .32 : 2.58, 4.98, 11.4, 11.5, 'bklrt');
    }
    if (entry) b.tint('#a8a498').box('metal', x - 3.8, x + 3.8, 3.17, 3.3, 11.29, 11.44);
    else b.tint(PLASTER).box('wall', x - 3.76, x + 3.76, 1.04, 2.42, 11.28, 11.53);
  }
  for (let i = -7.5; i <= 7.5; i++) {
    const x = i * 8;
    b.tint('#777676').box('stone', x - .48, x + .48, .25, .95, 7.84, 8.8);
    b.tint(PLASTER).box('wall', x - .36, x + .36, .95, 6, 7.96, 8.68);
  }
  roof(b, 0, 37, 63.5, 31.5, 6.35, 6.1);
  b.tint(TILE).box('wall', -42, 42, 8.86, 12, 18, 56);
  b.tint(PLASTER).box('wall', -42.08, 42.08, 10.62, 11.51, 17.92, 56.08);
  roof(b, 0, 37, 44, 21, 12.06, 4.5);
  b.pattern = WALL_PATTERN.plain;
}

/** Red and white celebratory standards along the paved walk. The museum
 * opened the day of the autumn round, after the summer story visit. */
export function museumOpening(b: CityMeshBuilder, clearance: number) {
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
    const x = side * 6.8, z = 6 + i * 10 - clearance;
    b.tint('#8a867c').cylinder('stone', x, -.4, z, .31, .8, 8);
    b.tint('#b2aa94').cylinder('metal', x, .4, z, .053, 5.62, 7);
    b.box('metal', x - .05, x + .05, 5.72, 5.79, z - 1.25, z + .1);
    b.tint('#bb3128').box('wall', x - .018, x + .018, 1.35, 5.73, z - 1.17, z);
    b.tint('#f9f0dc').box('wall', x - .024, x + .024, 1.35, 5.73, z - .78, z - .39);
  }
}
