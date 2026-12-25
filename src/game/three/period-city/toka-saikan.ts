import { type CityMaterialKey, type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';

/** Vories' 1926 restaurant on the southwest corner of Shijō Bridge.
 * The old photograph in Elevator Journal 36 and the restaurant's photos
 * show the shell reliefs, lantern tower and arcaded dining room. Sources
 * and estimated dimensions in world/research/routes/kyoto-1986.md. */
const stucco = '#d6aa74', clay = '#ebce9d', recess = '#986441', bronze = '#554332';
const centre = 2.9, face = 1.68;

function arch(b: CityMeshBuilder, x: number, base: number, z: number, radius: number, rise: number, width: number) {
  const p = (i: number, extra: number): Vec3 => [x + (radius + extra) * Math.cos(i * Math.PI / 16),
    base + (rise + extra) * Math.sin(i * Math.PI / 16), z];
  for (let i = 0; i < 16; i++) {
    b.tint(i % 2 ? '#dabb8e' : clay).face('stone', [p(i, 0), p(i + 1, 0), p(i + 1, width), p(i, width)], [0, 0, -1]);
  }
}

/** Radiating flutes on the scallop reliefs. */
function shell(b: CityMeshBuilder, x: number, y: number, z: number, radius: number) {
  const lip = (i: number): Vec3 => [x + radius * Math.sin((i - 6) * .2), y + radius * Math.cos((i - 6) * .2), z];
  for (let i = 0; i < 12; i++) b.tint(i % 2 ? clay : '#b78960').face('stone',
    [[x, y, z - .13], lip(i), lip(i + 1)], [0, 0, -1]);
}

function portal(b: CityMeshBuilder) {
  const x = centre;
  b.tint(recess).box('stone', x - 2.44, x + 2.44, -.3, 3.64, 1.16, face);
  b.tint(bronze).front('metal', x - 1.57, x + 1.57, .06, 3.6, 1.13);
  b.window = [.95, WINDOW_KIND.lobby];
  for (const s of [-1, 1]) {
    const door = x + s * .72, post = x + s * 1.98;
    b.tint('#644532').front('glass', door - .65, door + .65, .18, 2.69, 1.08);
    b.tint('#a88147').box('metal', door - s * .47 - .04, door - s * .47 + .04, .95, 1.56, .97, 1.1);
    b.tint(clay).cylinder('stone', post, .23, 1.09, .29, 3.06, 10);
    for (const y of [.04, 2.96, 3.24]) b.box('stone', post - .43, post + .43, y, y + .23, .65, 1.7, '');
    for (let i = 0; i < 7; i++) shell(b, post, .37 + i * .36, .77, .21);
    b.tint(clay).box('stone', x + s * 2.29 - .14, x + s * 2.29 + .14, 3.47, 5.26, 1.1, 1.7);
    b.tint('#ffdb95').box('lamp', door - .64, door + .64, 2.91, 3.14, 1.04, 1.15, '');
  }
  b.tint(clay).box('stone', x - 2.43, x + 2.43, 3.56, 4.4, 1.11, 1.7);
  arch(b, x, 3.18, .76, 1.61, .45, .27);
  arch(b, x, 5.25, 1.09, 2.12, 1.74, .32);
  for (const dx of [-1.19, 0, 1.19]) {
    const half = dx ? .51 : .66;
    b.tint(clay).box('stone', x + dx - half, x + dx + half, 4.29, 4.43, .86, 1.69, '');
    shell(b, x + dx, 4.34, .8, dx ? .53 : .69);
  }
  shell(b, x, 7.06, .97, .58);
  b.tint('#bda57e').box('stone', x - 1.67, x + 1.67, -.38, .09, .34, 1.19);
}

/** The ochre tower over the stair and the small polychrome dome. */
function lanternTower(b: CityMeshBuilder) {
  const x = -.16, z = 6.3;
  b.tint(stucco).box('wall', x - 2.04, x + 2.04, 16, 24.42, z - 2.04, z + 2.04);
  for (const y of [20.12, 21.05, 24.19]) b.tint(clay).box('stone', x - 2.26, x + 2.26, y, y + .23, z - 2.26, z + 2.26, '');
  for (const s of [-1, 1] as const) {
    b.tint(bronze).front('metal', x - .62, x + .62, 21.3, 23.43, z + s * 2.08, s);
    b.side('metal', x + s * 2.08, z - .62, z + .62, 21.3, 23.43, s);
    for (const t of [-1, 1]) {
      const u = x + 1.83 * s, v = z + 1.83 * t;
      b.tint(clay).cylinder('stone', u, 21.18, v, .25, 3.61, 8);
      b.tint(recess).cylinder('metal', u, 24.79, v, .115, .43, 8);
    }
  }
  arch(b, x, 23.39, z - 2.1, .62, .48, .17);
  const profile = [[1.99, 24.42], [1.95, 24.83], [1.68, 25.42], [1.21, 26.03], [.53, 26.48], [0, 26.55]] as const;
  for (let i = 0; i < 16; i++) for (let j = 1; j < profile.length; j++) {
    const p = (u: number, v: number): Vec3 => {
      const [r, y] = profile[v]!, a = u * Math.PI / 8;
      return [x + r * Math.cos(a), y, z + r * Math.sin(a)];
    };
    const [r, y] = profile[j - 1]!, [nextR, nextY] = profile[j]!, a = (i + .5) * Math.PI / 8;
    const pitch = Math.atan2(r - nextR, nextY - y);
    const points = [p(i, j - 1), p(i + 1, j - 1), p(i + 1, j)];
    if (nextR) points.push(p(i, j));
    b.tint(['#926151', '#c38a49', '#4d8078', '#dbba75'][(i + 2 * j) % 4]!).face('roof', points,
      [Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch)]);
  }
  b.tint('#956238').cylinder('metal', x, 26.48, z, .1, 1.32, 8);
}

/** Vertical 東華菜館 board on the approach from Kawaramachi. The lettering
 * is cut directly into the mesh, using the August 1992 photo as a guide. */
function restaurantBoard(b: CityMeshBuilder, west: number) {
  b.tint(bronze).box('metal', west - .14, west + .32, 8.22, 15.7, .07, face + .13, '');
  b.tint('#eee7cd').side('metal', west - .17, .12, face - .03, 8.28, 15.64, -1);
  const kanji = [
    [[1, 2, 11, 2], [2, 4, 10, 4, 10, 8, 2, 8, 2, 4], [2, 6, 10, 6], [6, 0, 6, 12], [5, 8, .5, 11], [7, 8, 11.5, 11]],
    [[0, 2, 12, 2], [4, .2, 4, 3], [8, .2, 8, 3], [1, 4, 11, 4], [2, 4, 2, 8], [10, 4, 10, 8], [0, 6, 12, 6],
      [1, 8, 11, 8], [6, 4, 6, 12], [0, 10, 12, 10]],
    [[0, 1, 12, 1], [4, 0, 4, 2.5], [8, 0, 8, 2.5], [1, 4, 11, 3], [1, 5, 3, 6.6], [5, 4.7, 6, 6.3],
      [11, 4, 9, 6.5], [0, 8, 12, 8], [6, 6, 6, 12], [5, 8, .4, 11.8], [7, 8, 11.6, 11.8]],
    [[0, 4, 3, .5, 5, 3], [2.8, 2.8, 2.8, 4], [1, 11.7, 1, 4, 4, 4, 4, 8, 1, 8], [1, 6, 4, 6],
      [1, 11.7, 4, 10.4], [3.3, 9, 5, 12], [8, 0, 8.5, 1.8], [5.5, 4, 5.5, 2, 11.6, 2, 11.6, 4],
      [7, 12, 7, 4, 10.5, 4, 10.5, 7, 7, 7], [7, 9, 11, 9, 11, 11.6, 7, 11.6]],
  ];
  b.tint('#205d52');
  kanji.forEach((glyph, row) => {
    for (const stroke of glyph) for (let i = 2; i < stroke.length; i += 2) {
      const u = stroke[i]! - stroke[i - 2]!, v = stroke[i + 1]! - stroke[i - 1]!, w = .044 / Math.hypot(u, v);
      const p = (j: number, s: number): Vec3 =>
        [west - .21, 15.06 - row * 1.69 - stroke[j + 1]! * .108 + s * u * w, .29 + stroke[j]! * .098 + s * v * w];
      b.face('metal', [p(i - 2, -1), p(i, -1), p(i, 1), p(i - 2, 1)], [-1, 0, 0]);
    }
  });
}

/** The narrow plot runs diagonally away from Shijō along the Kamo.
 * Keep the front square to the street while the flank follows the river. */
export function tokaSaikan(b: CityMeshBuilder, random: () => number): void {
  const west = centre - 5.9, east = centre + 5.9, rear = 27.5, skew = .21;
  const shift = (z: number) => (z - face) * skew;
  const side = (key: CityMaterialKey, x: number, z0: number, z1: number, lo: number, hi: number, s: 1 | -1) => {
    const a = s > 0 ? z1 : z0, c = s > 0 ? z0 : z1, norm = s / Math.hypot(1, skew);
    b.face(key, [[x - shift(a), lo, a], [x - shift(c), lo, c], [x - shift(c), hi, c], [x - shift(a), hi, a]],
      [norm, 0, skew * norm]);
  };
  const belt = (key: CityMaterialKey, y: number, height: number, lip: number, cap = true) => {
    const a = west - lip, c = east + lip, u = face - lip, v = rear + lip, h = y + height;
    b.front(key, a - shift(u), c - shift(u), y, h, u);
    b.front(key, a - shift(v), c - shift(v), y, h, v, 1);
    side(key, a, u, v, y, h, -1);
    side(key, c, u, v, y, h, 1);
    if (cap) b.face(key, [[a - shift(u), h, u], [c - shift(u), h, u], [c - shift(v), h, v], [a - shift(v), h, v]], [0, 1, 0]);
  };
  b.pattern = WALL_PATTERN.plain;
  b.tint(stucco); belt('wall', -1.3, 17.72, 0);
  b.tint('#af8761'); belt('stone', -1.4, 1.9, .08);
  b.tint(clay); belt('stone', 11.62, .31, .23); belt('stone', 15.83, .41, .32);
  b.tint('#985032'); belt('roof', 16.23, .26, .45);
  portal(b);
  restaurantBoard(b, west);
  for (let floor = 0; floor < 4; floor++) {
    const y = [.8, 4.71, 8.47, 12.41][floor]!, height = floor === 3 ? 2.96 : 2.32;
    for (const dx of [-3.99, -1.04, 0, 1.04, 3.99]) {
      if (!floor && Math.abs(dx) < 2) continue;
      const w = Math.abs(dx) < 2 ? .4 : .53, x = centre + dx;
      b.window = [random(), WINDOW_KIND.shop];
      b.tint('#4b3931').front('glass', x - w, x + w, y, y + height, face - .07);
      b.tint(bronze).front('metal', x - w, x + w, y + height * .75, y + height * .75 + .07, face - .1);
      b.tint(clay).box('stone', x - w - .12, x + w + .12, y - .16, y, face - .24, face + .02, '');
      if (floor === 2 && Math.abs(dx) > 3) {
        b.tint(clay).cylinder('stone', x, y - .43, face - .12, .74, .32, 10);
        b.tint(bronze).cylinder('metal', x, y - .11, face - .12, .76, .09, 10);
      }
    }
    for (const s of [-1, 1] as const) {
      const x = s > 0 ? east : west;
      for (let i = 0; i < 7; i++) {
        const z = 3.55 + i * 3.65;
        b.window = [random(), WINDOW_KIND.shop];
        b.tint('#513b32');
        side('glass', x + s * .065, z - 1.18, z + 1.18, y, y + height, s);
        b.tint(bronze);
        side('metal', x + s * .1, z - .074, z + .074, y, y + height, s);
        side('metal', x + s * .1, z - 1.18, z + 1.18, y + height * .74, y + height * .74 + .08, s);
        b.tint(clay);
        side('stone', x + s * .12, z - 1.26, z + 1.26, y - .16, y, s);
      }
    }
  }
  // Open fifth floor, iron posts and a tiled canopy over the river terrace.
  b.tint('#69483b');
  for (let i = 0; i <= 8; i++) {
    const z = face + .73 + 3 * i;
    for (const x of [west + .65, east - .65]) b.cylinder('metal', x - shift(z), 16.44, z, .085, 3.31, 6);
  }
  belt('metal', 17.45, .12, -.45, false);
  b.tint('#873d29'); belt('roof', 19.61, .28, -.23);
  b.tint('#ad6945').box('wall', -3.52, -2.23, 19.87, 24.1, 16.4, 17.96);
  b.tint('#7b4937').box('stone', -3.64, -2.11, 23.91, 24.29, 16.31, 18.05);
  lanternTower(b);
}
