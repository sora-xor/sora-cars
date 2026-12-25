import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, PAPER_LIGHT, type Vec3, WINDOW_KIND } from './geometry';
import { seeded } from './layout';
import { face } from './valley-bank';

const timber = '#4d3228', sill = '#714834', plaster = '#eadfc8', slate = '#404651';
const bronze = '#475651', ashlar = '#807b70', coping = '#b5a891';
const sides = [-1, 1] as const;

/** A gable seen from the road or from the approaching end of the old hotel.
 * Keep the timber verge and its pale plaster reveal on the same curved pitch. */
function gable(b: CityMeshBuilder, x: number, z: number, y: number, w: number, rise: number, end = false, depth = 9) {
  const p = (u: number, h: number, depth: number): Vec3 =>
    end ? [x - depth, y + h, z + u] : [x + u, y + h, z + depth];
  const front: Vec3 = end ? [1, 0, 0] : [0, 0, -1];
  const verge = (t: number) => rise * (.59 * t + .41 * t * t);
  for (const s of sides) {
    for (let i = 0; i < 5; i++) {
      const a = i / 5, c = a + .2;
      const v = (t: number, h: number, d: number) => p(s * w * (1 - t), verge(t) + h, d);
      b.tint(slate);
      face(b, 'roof', [v(a, 0, 0), v(c, 0, 0), v(c, 0, depth), v(a, 0, depth)]);
      face(b.tint('#614134'), 'wall', [v(a, -.4, 0), v(c, -.4, 0),
        v(c, -.4, depth), v(a, -.4, depth)], [0, -1, 0]);
      b.tint(timber).face('wall', [v(a, 0, 0), v(c, 0, 0), v(c, -.56, 0), v(a, -.56, 0)], front);
      b.tint('#b79c71').face('metal', [v(a, -.13, -.02), v(c, -.13, -.02),
        v(c, -.22, -.02), v(a, -.22, -.02)], front);
      b.tint(plaster).face('floodlit', [v(a, -.36, .41), v(c, -.36, .41),
        p(s * w * (1 - c), -1.2, .41), p(s * w * (1 - a), -1.2, .41)], front);
      if (i < 4) {
        const u = s * w * c, top = verge(1 - c) - .32;
        b.tint(timber).face('wall', [p(u - .086, -1.21, .32), p(u + .086, -1.21, .32),
          p(u + .086, top, .32), p(u - .086, top, .32)], front);
      }
    }
    const side: Vec3 = end ? [0, 0, s] : [s, 0, 0];
    b.tint(timber).face('wall', [p(s * w, 0, 0), p(s * w, -.52, 0),
      p(s * w, -.52, depth), p(s * w, 0, depth)], side);
    b.tint(sill).face('wall', [p(s * w, -1.2, .41), p(s * w, -.4, .41),
      p(s * w, -.4, depth), p(s * w, -1.2, depth)], side);
    for (let d = .78; d < depth - .07; d += .78) {
      face(b.tint('#565e66'), 'roof', [p(s * w, .03, d), p(s * w, .03, d + .07),
        p(s * w * .5, verge(.5) + .05, d + .07), p(s * w * .5, verge(.5) + .05, d)]);
    }
  }
  b.tint(timber).face('wall', [p(-.14, -.94, .1), p(.14, -.94, .1),
    p(.14, rise - .32, .1), p(-.14, rise - .32, .1)], front);
  for (const h of [-1.14, -.35]) {
    const half = h < -1 ? w * .88 : w * .94;
    b.face('wall', [p(-half, h, .13), p(half, h, .13), p(half, h + .22, .13), p(-half, h + .22, .13)], front);
  }
  // Raised ridge with an old brass end fitting.
  if (end) b.tint(slate).box('roof', x - depth, x + .48, y + rise - .15, y + rise + .32, z - .24, z + .24, '');
  else b.tint(slate).box('roof', x - .24, x + .24, y + rise - .15, y + rise + .32, z - .48, z + depth, '');
  b.tint('#c3a868').face('metal', [p(-.22, rise, -.5), p(0, rise + .25, -.5),
    p(.22, rise, -.5), p(0, rise - .25, -.5)], front);
}

/** White stucco, timber-framed sashes and projecting gables. */
function hall(b: CityMeshBuilder) {
  const { window, shoji } = b, pick = seeded(1919);
  b.tint(plaster).box('floodlit', -26, 22, 8, 16.2, 14, 35);
  b.tint(timber).box('wall', -27.6, 23.6, 15.8, 16.3, 12.48, 36.52, '');
  const ledge = (t: number, s: number) => {
    const h = 16.3 + 5.3 * (.62 * t + .38 * t * t);
    const d = 12.15 * (1 - t), w = 25.75 - 7 * t;
    return { y: h, z: 24.5 + s * d, x: -2 + s * w };
  };
  for (const s of sides) {
    for (let i = 0; i < 4; i++) {
      const a = ledge(i / 4, s), c = ledge((i + 1) / 4, s);
      b.tint(slate);
      face(b, 'roof', [[a.x, a.y, a.z], [-4 - a.x, a.y, a.z], [-4 - c.x, c.y, c.z], [c.x, c.y, c.z]]);
      face(b, 'roof', [[a.x, a.y, a.z], [a.x, a.y, 49 - a.z], [c.x, c.y, 49 - c.z], [c.x, c.y, c.z]]);
    }
    const x = s < 0 ? -26 : 22;
    for (let j = 0; j < 6; j++) {
      const z = 14.38 + j * 3.42;
      b.tint(timber).box('wall', x - .16, x + .16, 8, 15.92, z - .1, z + .1);
      for (const y of [8.87, 12.78]) {
        b.shoji = y > 12;
        b.window = [pick(), b.shoji ? WINDOW_KIND.home : WINDOW_KIND.office];
        b.tint('#524733').side('glass', x + s * .03, z + .24, z + 3.14, y, y + 2.38, s);
        b.tint(timber).side('wall', x + s * .11, z + .24, z + 3.14, y + 1.74, y + 1.85, s);
        for (const r of [1.14, 2.12]) b.side('wall', x + s * .09, z + r, z + r + .11, y, y + 2.38, s);
      }
    }
    b.tint(timber).box('wall', x - .22, x + .22, 11.73, 12.07, 13.58, 35.01);
  }
  b.tint(slate).box('roof', -21.4, 17.4, 21.5, 21.94, 24.24, 24.76);
  for (let j = 0; j < 12; j++) {
    const x = -26 + j * 4, door = j === 5, porch = door || j === 4 || j === 6;
    const z = porch ? 11.42 : 14;
    if (porch) b.tint(plaster).box('floodlit', x, x + 4, 8, 17.7, z, 14.1);
    for (const y of [8.92, 12.76]) {
      const low = door && y < 10 ? 8.02 : y;
      b.shoji = !door && (y > 12 || porch);
      b.window = [pick(), door ? WINDOW_KIND.lobby : b.shoji ? WINDOW_KIND.home : WINDOW_KIND.office];
      b.tint('#554731').front('glass', x + .31, x + 3.69, low, y + 2.37, z - .04);
      if (y < 12) {
        b.colour.setRGB(1.03, .47, .14);
        b.paperLight(PAPER_LIGHT.fanlight, () => b.front('lamp', x + .31, x + 3.69, y + 1.93, y + 2.37, z - .07));
      }
      b.tint(timber);
      for (const dx of [1.15, 2, 2.85]) b.front('wall', x + dx - .05, x + dx + .05, low, y + 2.37, z - .1);
      b.front('wall', x + .26, x + 3.74, y + 1.81, y + 1.94, z - .12);
      for (const h of [low, y + 2.37]) b.box('wall', x + .17, x + 3.83, h, h + .12, z - .23, z);
    }
    b.tint(timber).box('wall', x - .12, x + .12, 8, porch ? 17.6 : 16, z - .22, z + .04);
    b.box('wall', x, x + 4, 11.69, 12.1, z - .22, z);
  }
  // Continue the timber frame around the projecting entrance bay. Its narrow
  // return is seen almost head-on from the station end of the street.
  for (const s of sides) {
    const x = -4 + s * 6;
    b.tint(timber).box('wall', x - .11, x + .11, 8, 17.43, 11.27, 11.57);
    b.box('wall', x - .1, x + .1, 11.69, 12.1, 11.5, 14.06);
    for (const y of [8.92, 12.76]) {
      b.shoji = true;
      b.window = [pick(), WINDOW_KIND.home];
      b.tint('#554731').side('glass', x + s * .04, 11.93, 13.49, y, y + 2.37, s);
      b.tint(timber);
      for (const z of [11.84, 12.67, 13.49]) b.side('wall', x + s * .092, z, z + .09, y, y + 2.37, s);
      for (const h of [y, y + 1.81, y + 2.32]) b.side('wall', x + s * .11, 11.79, 13.63, h, h + .12, s);
    }
  }
  for (const x of [-19, 13]) gable(b, x, 12.06, 16.96, 5.33, 4.14);
  gable(b, -4, 9.77, 18.23, 8.4, 5.93);
  gable(b, 23.8, 24.5, 16.94, 6.37, 4.45, true);
  // Canopied entrance on the level landing.
  for (const x of [-8.6, -6.1, -1.9, .6]) {
    b.tint('#857865').box('stone', x - .24, x + .24, 8, 8.6, 9.93, 10.4);
    b.tint(timber).box('wall', x - .16, x + .16, 8.6, 12, 10, 10.32);
  }
  b.tint(sill).box('wall', -9.4, 1.4, 11.7, 12, 9.36, 11.7, '');
  gable(b, -4, 8.18, 12.85, 5.46, 2.31, false, 3.56);
  b.tint(timber).box('wall', -9.46, 1.46, 11.63, 11.83, 8.5, 11.52, '');
  b.window = window;
  b.shoji = shoji;
}

/** Square, milk-glass municipal lanterns. */
function lantern(b: CityMeshBuilder, x: number, y: number, z: number) {
  const foot = (r: number, a: number, h: number) => b.box('granite', x - r, x + r, y + a, y + a + h, z - r, z + r);
  b.tint(ashlar); foot(.47, 0, .18); foot(.38, .18, .12); foot(.3, .3, 1.08);
  b.tint(coping); foot(.39, 1.38, .12);
  b.tint(bronze).cylinder('metal', x, y + 1.5, z, .11, .45, 6);
  b.box('metal', x - .38, x + .38, y + 1.94, y + 2.05, z - .38, z + .38, '');
  b.colour.setRGB(1.65, .88, .35);
  b.box('lamp', x - .29, x + .29, y + 2.05, y + 2.71, z - .29, z + .29, 'bt');
  b.beacon(x, y + 2.38, z, 1.5, .78, .32, .64);
  b.tint(bronze);
  for (const a of sides) for (const c of sides) {
    const u = x + a * .29, v = z + c * .29;
    b.box('metal', u - .034, u + .034, y + 2.05, y + 2.72, v - .034, v + .034, 'bt');
    const eave: Vec3 = [x + a * .49, y + 2.75, z + c * .49];
    face(b, 'metal', [eave, [x + c * .49, y + 2.75, z - a * .49], [x, y + 3.05, z]]);
  }
  b.box('metal', x - .49, x + .49, y + 2.68, y + 2.75, z - .49, z + .49, 't');
  b.cylinder('metal', x, y + 3, z, .072, .21, 6);
}

function parapet(b: CityMeshBuilder, x0: number, x1: number, y0: number, y1: number, z: number, posts: number) {
  // A continuous stone curb and two rails follow each flight and then level out across the landing.
  for (const h of [0, .58, 1.05]) {
    const curb = h === 0, key = curb ? 'granite' : 'metal';
    const r = curb ? .33 : .045, top = curb ? .21 : h + .064;
    const bottom = curb ? -.12 : h;
    b.tint(curb ? coping : bronze);
    b.face(key, [[x0, y0 + bottom, z - r], [x1, y1 + bottom, z - r],
      [x1, y1 + top, z - r], [x0, y0 + top, z - r]], [0, 0, -1]);
    for (const s of [bottom, top]) {
      face(b, key, [[x0, y0 + s, z - r], [x1, y1 + s, z - r],
        [x1, y1 + s, z + r], [x0, y0 + s, z + r]], [0, s === top ? 1 : -1, 0]);
    }
    if (curb) b.side(key, x1, z - r, z + r, y1 + bottom, y1 + top, 1);
  }
  for (let i = 0; i < posts; i++) {
    const t = i / posts, x = x0 + t * (x1 - x0), y = y0 + t * (y1 - y0);
    b.box('metal', x - .048, x + .048, y + .2, y + 1.1, z - .05, z + .05, 'bt');
    b.tint('#b08d51').box('metal', x - .062, x + .062, y + 1.1, y + 1.18, z - .062, z + .062);
    b.tint(bronze);
  }
}

const street = -.43, terrace = 8;
const run = .365, rise = (terrace - street) / 48;
const start = -1, foot = start + 48 * run + 2 * 1.6;

/** Turn the broad approach stair parallel to the street to open up the view as the car climbs. */
function stairs(b: CityMeshBuilder) {
  let x = start, y = terrace;
  for (let flight = 0; flight < 3; flight++) {
    const x1 = x + 16 * run, y1 = y - 16 * rise;
    b.tint(ashlar).face('stone', [[x, -3, .29], [x1, -3, .29], [x1, y1 + rise, .29], [x, y + rise, .29]], [0, 0, -1]);
    for (let j = 0; j < 16; j++) {
      const t = x + j * run, h = y - j * rise;
      b.tint(ashlar).side('granite', t + run, .29, 10, h - rise, h, 1);
      b.tint(coping).flat('granite', t, t + run, .29, 10, h);
      b.tint('#d5c9b4').side('granite', t + run + .008, .29, 10, h - .042, h, 1);
    }
    for (const z of [.39, 9.56]) parapet(b, x, x1, y, y1, z, 4);
    x = x1; y = y1;
    if (flight < 2) {
      b.tint(ashlar).front('stone', x, x + 1.6, -3, y, .29);
      b.tint(coping).flat('granite', x, x + 1.6, .29, 10, y);
      for (const z of [.39, 9.56]) parapet(b, x, x + 1.6, y, y, z, 1);
      lantern(b, x + .8, y + .21, .39);
      x += 1.6;
    }
  }
  b.tint(ashlar).side('stone', foot, .29, 10, -3, street, 1);
  b.box('granite', foot, 34, -3, street, -.32, 10, 'blk');
  face(b.tint(coping), 'granite', [[foot, -.6, -2], [34, -1.02, -2], [34, street, -.32], [foot, street, -.32]]);
  for (const z of [.39, 9.56]) lantern(b, foot + .5, street, z);
}

// 日光市役所, incised gold lettering on the bronze plaque facing the station.
// Each consecutive pair of digits is a stroke point on a 10 × 10 grid.
const inscription = [
  '1119 118189 1585 1989',
  '1244 5055 8264 1595 45472609 6568699997',
  '5052 1292 2428 24848777 5259',
  '3013 3306 2529 5070 5043 707393 35856839 456799',
  '4011 111609 13434616 9152 525639 5595 7579',
];
function cityPillar(b: CityMeshBuilder) {
  const x = 22.76, z = 1.05;
  const slab = (r: number, a: number, h: number) => b.box('granite', x - r, x + r, street + a, street + a + h, z - r, z + r);
  b.tint(ashlar); slab(.9, 0, .34); slab(.71, .34, 3.92);
  b.tint(coping); slab(.82, 4.26, .18); slab(.75, 4.44, .12);
  b.tint('#2d3634').box('metal', x + .7, x + .76, street + .61, street + 4.04, z - .43, z + .43);
  b.tint('#e8c47c');
  for (const [row, glyph] of inscription.entries()) for (const stroke of glyph.split(' ')) {
    for (let i = 2; i < stroke.length; i += 2) {
      const a = +stroke[i - 2]!, c = +stroke[i - 1]!, u = +stroke[i]!, v = +stroke[i + 1]!;
      const size = .52 / Math.hypot(u - a, v - c), dx = (v - c) * size, dy = (a - u) * size;
      // Looking along -X, character-right runs toward -Z.
      const p = (h: number, k: number): Vec3 => [x + .78, street + 3.96 - row * .665 - k * .065, z + (5 - h) * .065];
      b.face('floodlit', [p(a - dx, c - dy), p(u - dx, v - dy), p(u + dx, v + dy), p(a + dx, c + dy)], [1, 0, 0]);
    }
  }
}

/** A battered retaining wall with dressed corners and a contrasting capstone course. */
function court(b: CityMeshBuilder) {
  b.tint(ashlar).box('stone', -34, 34, -3, terrace, 10, 44, 'bt');
  b.box('stone', -34, start, -3, terrace, .29, 10, 'btfk');
  b.tint('#657244').flat('ground', -34, 34, 10, 44, terrace);
  b.flat('ground', -34, start, .29, 10, terrace);
  b.tint(coping).flat('granite', -9, start, .84, 11.5, terrace + .013);
  const pick = seeded(1954);
  for (let j = 0; j < 5; j++) {
    const x = -34 + j * 6.6;
    b.colour.set(ashlar).multiplyScalar(.82 + pick() * .28);
    face(b, 'stone', [[x, -3, -1], [x + 6.6, -3, -1], [x + 6.6, 7.78, .26], [x, 7.78, .26]]);
  }
  for (let j = 0; j <= 5; j++) {
    const x = -34 + j * 6.6;
    for (let k = 0; k < 12; k++) {
      const h = -.48 + k * .69, z = -.98 + k * .081;
      const w = .73 - k * .022 + pick() * .09;
      b.colour.set(k % 2 ? '#918e83' : '#868079').multiplyScalar(.83 + pick() * .41);
      b.box('granite', x - w, x + w, h, h + .675, z, .39, 'bk');
    }
    if (j < 5) {
      b.tint('#5f6258').box('granite', x, x + 6.6, 7.62, 7.86, -.03, .3);
      b.tint(coping).box('granite', x, x + 6.6, 7.86, terrace, -.18, .58);
      parapet(b, x, x + 6.6, terrace, terrace, .39, 5);
    }
    if (j % 2 === 1) lantern(b, x, terrace + .21, .39);
  }
  for (let j = 0; j < 7; j++) {
    const x = -.53 + j * 5.63;
    b.tint('#777769').box('granite', x, x + .7, -1.2, 7.74, 9.92, 10.04);
  }
  b.tint(coping).box('granite', 0, 34.05, 7.73, terrace, 9.78, 10.46);
  stairs(b);
  cityPillar(b);
}

/** Long sprays fall below the crown, hanging out over the retaining wall. */
function cherry(b: CityMeshBuilder, summer: boolean) {
  const x = -20, z = 3.8, pick = seeded(2006);
  if (summer) {
    b.plant(FLORA_KIND.maple, x, terrace - .06, z, .8, 1.28, .26, .53, .14, 87);
    return;
  }
  b.plant(FLORA_KIND.sakura, x, terrace - .06, z, .8, 1.31, 1, .84, .94, 1);
  for (let i = 0; i < 32; i++) {
    const angle = 1.05 + pick() * 3.1, s = Math.sin(angle), c = Math.cos(angle);
    const height = 15.5 + pick() * .95, reach = 3.56 + pick() * 1.58, fall = 3.45 + pick() * 2.53;
    const point = (t: number, w: number, dy = 0): Vec3 => {
      const r = reach * (.31 + .69 * Math.sqrt(t));
      return [x + s * r + c * w, height - t * t * fall + dy, z + c * r - s * w];
    };
    for (let j = 0; j < 6; j++) {
      const t = j / 6, u = (j + 1) / 6;
      b.tint(sill).face('wall', [point(t, -.025), point(t, .025), point(u, .025), point(u, -.025)], [s, .08, c]);
      for (let k = 0; k < 2; k++) {
        const a = t + pick() / 6, w = (pick() - .5) * .39, r = .12 + .12 * pick();
        b.colour.setRGB(1, .42 + .53 * pick(), .85);
        b.face('flower', [point(a, w - r, -r), point(a, w + r, -r),
          point(a, w + r, r), point(a, w - r, r)], [s, .08, c]);
      }
    }
  }
}

function garden(b: CityMeshBuilder, summer: boolean) {
  const pick = seeded(805);
  for (let i = 0; i < 13; i++) {
    b.plant(FLORA_KIND.cedar, -31 + i * 5, 7.86, 38 + pick() * 4, i * 2, .86 + pick() * .78, .08, .21, .09, i);
  }
  for (const [x, z, scale] of [[-30, 4, 1.1], [-13, 6.1, .75], [28, 12.8, 1.12], [31, 4, .94]] as const) {
    b.plant(FLORA_KIND.pine, x, (x === 31 ? street : terrace) - .08, z, x, scale, .16, .35, .12, x + 40);
  }
  const hedge = (x: number, y: number, z: number, r: number) => {
    b.plant(FLORA_KIND.bush, x, y, z, pick() * 6, r * (.57 + .63 * pick()), .19, .24 + pick() * .24, .074, pick() * 72);
  };
  for (let i = 0; i < 31; i++) {
    const x = -33.6 + i * 1.03;
    hedge(x, -.032 * x + .06, -1 - .38 * pick(), .72);
    if (x < -10) hedge(x, 7.92, .85 + .39 * pick(), 1.92);
    if (x < -3) hedge(x + 36, 7.92, 10.64 + .41 * pick(), .91);
  }
  for (let i = 0; i < 12; i++) {
    hedge(24 + .84 * i, street, .71 + .75 * pick(), 1.29);
    hedge(21 + i, street, 9.04 - pick(), 1.75);
  }
  // Plants take root in the damp joints just below the capstones.
  for (const x of [-31, -28, -21, -19.7, -14, -9, -5]) {
    for (let i = 0; i < 6; i++) {
      hedge(x + (pick() - .5) * 1.3, 7.28 - .14 * i, .14 - i * .036, 1.15 - .102 * i);
    }
  }
  cherry(b, summer);
}

/** Former Daimyō Hotel, the municipal building until 2006. Local +X faces the station. */
export function daimyoHall(b: CityMeshBuilder, summer: boolean): void {
  const animation = b.animation;
  b.animation = [0, 3];
  court(b);
  b.animation = animation;
  hall(b);
  garden(b, summer);
}
