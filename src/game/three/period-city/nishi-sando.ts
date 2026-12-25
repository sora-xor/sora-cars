import { isRealPicture } from '../graphics';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { poseAt, seeded, type PeriodCityLayout } from './layout';
import { NISHI_SANDO } from './nishi-sando-plan';
import { paintedFront } from './painted-shops';
import { roadPlantingClear } from './planting';
import { shopTileIndex, shopTilePrint } from './shop-tiles';
import { siteBoard } from './signs';
import { face } from './valley-bank';

export { NISHI_SANDO };

type Corner = readonly [number, number];
type Frame = (x: number, y: number, z: number, turn?: number) => void;
const shopTiles = ['souvenirs', 'wagashi', 'pottery', 'buns', 'tea'];

// X follows Route 120 uphill, Z runs back from the right edge. The
// approach runs north at a skew to the main street, climbing to the
// cross street behind the two tourist centres.
function lane(b: CityMeshBuilder) {
  const point = (z: number, x: number, h = 0): Vec3 => {
    const u = 1.95 + .53 * z + x;
    // The first apron rises just above the sampled shoulder.
    const lip = .055 * Math.min(1, z) * Math.max(0, 1 - Math.max(0, z - 1) / 4);
    return [u, .057 * u + .014 * z + .11 * Math.max(0, z - 15) + lip + h, z];
  };
  for (let z = 0; z < 45; z++) {
    const d = Math.max(.29, z);
    const edge = (v: number) => 4.65 + 1.88 * Math.max(0, 1 - v / 4) ** 2;
    const a = edge(d), c = edge(z + 1);
    const across = (x: number, u: number, v: number, w: number, h: number, colour: string) =>
      face(b.tint(colour), 'ground', [point(d, x, h), point(d, u, h), point(z + 1, w, h), point(z + 1, v, h)]);
    across(-a, a, -c, c, .016, '#4a4748');
    if (z > 2 && z % 10 < 5) across(-.067, .067, -.067, .067, .029, '#dcd3b6');
    for (const s of [-1, 1]) {
      across(s * (a - .42), s * (a - .28), s * (c - .42), s * (c - .28), .03, '#dcd3b6');
      across(s * (a - .21), s * a, s * (c - .21), s * c, .025, '#847c6e');
      across(s * a, s * (a + 2.4), s * c, s * (c + 2.4), .14, '#a89f8e');
      face(b.tint('#72695d'), 'stone', [point(d, s * a, .14), point(d, s * a, -.16),
        point(z + 1, s * c, -.16), point(z + 1, s * c, .14)], [-s, 0, s * .53]);
      const far = s * (a + 2.4), end = s * (c + 2.4);
      face(b.tint('#81796d'), 'stone', [point(d, far, .14), point(d, far, -1.5),
        point(z + 1, end, -1.5), point(z + 1, end, .14)], [s, 0, -s * .53]);
    }
  }
}

function cabinet(b: CityMeshBuilder, x: number) {
  b.tint('#a7211b').box('metal', x - .51, x + .51, .05, 1.87, -1.12, -.39);
  b.tint('#282523').box('metal', x - .44, x + .44, .01, .12, -1.08, -.43);
  b.front('metal', x - .32, x + .32, .22, .43, -1.127);
  b.front('metal', x + .14, x + .39, .62, 1.03, -1.127);
  b.tint('#ffd096').front('lamp', x - .45, x + .45, 1.11, 1.79, -1.126);
  for (const y of [1.19, 1.51]) for (let i = 0; i < 7; i++) {
    const u = x + (i - 3) * .126;
    b.tint(['#823626', '#456375', '#a89457'][i % 3]!).front('metal', u - .045, u + .045, y, y + .19, -1.134);
    b.tint('#1c2023').front('metal', u - .042, u + .042, y - .063, y - .027, -1.135);
  }
}

// Each glass quad maps a complete room. The mullions and transom in
// bays() divide the opening in front of a single continuous interior.
function sash(b: CityMeshBuilder, a: number, c: number, y: number, trim: string, seed: number) {
  const pitch = (c - a) / 4;
  b.tint('#908d7e').front('glass', a, c, y, y + 2.23, -.051);
  b.tint(trim).box('metal', a - .04, c + .04, y, y + .069, -.21, -.015, 'bk');
  b.box('metal', a - .04, c + .04, y + 2.16, y + 2.235, -.24, -.014, 'kt');
  if (seed % 4 === 0) return;
  const l = a + (seed % 2 ? 0 : 2) * pitch;
  const bottom = y + 1.97 - .226 * (seed % 7);
  paintedFront(b, 'blind', l, l + pitch * 2, bottom, y + 2.16, -.199, .89);
  b.tint('#57493a').box('metal', l, l + pitch * 2, bottom - .033, bottom + .026, -.239, -.154, 'bk');
}

/** A recessed shop frame under each individual shutter hood. The two
 * extrusions over the door catch light from the fluorescent soffit. */
function entrance(b: CityMeshBuilder, x: number, end: number, mid: number, trim: string) {
  b.tint('#3b3630').box('metal', x + .14, end - .14, 2.53, 2.695, -.218, .012, 'kt');
  b.tint(trim).box('metal', x + .14, end - .14, 2.097, 2.168, -.142, -.02, 'k');
  b.box('metal', x + .14, end - .14, .025, .136, -.162, -.01, 'bk');
  for (const u of [mid - .935, mid, mid + .935])
    b.box('metal', u - .026, u + .026, .11, 2.1, -.121, -.029, 'bkt');
  b.tint('#c4c2b4').box('metal', mid - .026, mid + .026, .86, 1.216, -.166, -.11, 'bk');
}

/** Repeated concrete reveals over open souvenir counters. Each side uses
 * a separate local frame so the window rhythm turns the oblique corner. */
function bays(b: CityMeshBuilder, width: number, storeys: number, seed: number, billboard: boolean) {
  const count = Math.round(width / 4.8), step = width / count, pick = seeded(seed);
  const fujiya = storeys === 2, trim = fujiya ? '#575e60' : '#6d4a37';
  const real = isRealPicture();
  for (let i = 0; i < count; i++) {
    const x = step * i, end = x + step, mid = (x + end) / 2;
    b.print = shopTilePrint(shopTileIndex(shopTiles[(i + seed) % shopTiles.length]!));
    b.colour.setRGB(.07 + pick() * .42, .92, .38);
    b.front('shop', x + .14, end - .14, .02, 2.93, -.046);
    b.tint(trim).box('metal', x + .11, end - .11, 2.68, 2.94, -.33, -.025);
    if (real && i && i < count - 1) entrance(b, x, end, mid, trim);
    if (i === 0 || i === count - 1) {
      b.tint('#74513b').box('wall', mid - 1.32, mid + 1.32, 0, .68, -.89, -.08);
      b.tint('#b18965').box('wall', mid - 1.37, mid + 1.37, .68, .75, -.93, -.08);
      for (let k = 0; k < 7; k++) {
        const u = mid + (k - 3) * .36;
        b.tint(['#a64223', '#c9a05f', '#527c61'][k % 3]!).box('wall', u - .164, u + .164, .75, .93, -.86, -.39);
        b.tint('#efdebf').front('wall', u - .046, u + .046, .75, .93, -.87);
      }
    }
    for (let j = 1; j < storeys; j++) {
      const y = 4.14 + 3.25 * (j - 1);
      b.window = [.07 + .64 * pick(), j === 1 ? WINDOW_KIND.shop : WINDOW_KIND.home];
      if (real) sash(b, x + .23, end - .23, y, trim, seed + i * 3 + j * 17);
      else b.tint('#836f58').front('glass', x + .23, end - .23, y, y + 2.23, -.051);
      b.tint(trim);
      for (let k = 1; k < 4; k++) {
        const u = x + .23 + (step - .46) * k / 4;
        b.box('metal', u - .045, u + .045, y, y + 2.23, -.165, -.05);
      }
      b.box('metal', x + .19, end - .19, y + 1.63, y + 1.72, -.19, -.045);
      b.tint('#d6d2bd').box('wall', x + .11, end - .11, y - .12, y, -.36, .03);
    }
  }
  const h = storeys === 2 ? 7.96 : 11.21;
  for (let i = 0; i <= count; i++) {
    const x = i * step;
    b.tint('#c5c2b7').box('wall', x - .16, x + .16, 0, h - .28, -.34, .04);
  }
  b.tint(trim).box('metal', -.21, width + .21, 2.94, 3.29, -1.42, .02, '');
  b.tint('#dcccb4').box('wall', -.23, width + .23, 3.2, 3.46, -1.45, .02);
  b.tint('#e3c296').soffit(.08, width - .08, -1.4, -.14, 2.933);
  b.tint('#545857').box('metal', -.12, width + .12, h - .12, h, -.37, .23);
  if (real) {
    // Flashed canopy edge and segmented returns. The corner columns
    // carry the drainpipes down from the parapet behind the flashing.
    b.tint('#5e5d52').box('metal', -.21, width + .21, 3.41, 3.51, -1.486, -1.31, 'bk');
    b.tint('#463e32').front('wall', -.2, width + .2, 3.17, 3.218, -1.461);
    for (let i = 1; i < count * 2; i++) b.front('wall', i * step * .5 - .016, i * step * .5 + .016, 3.226, 3.41, -1.46);
    for (const u of [0, width]) {
      b.tint('#676860').cylinder('metal', u, 0, -.41, .066, h - .12, 7);
      for (let y = .37; y < h - .2; y += 2.3) b.tint('#a19c8a').cylinder('metal', u, y, -.41, .082, .055, 6);
      b.tint('#545857').box('metal', u - .09, u + .09, h - .337, h - .09, -.499, -.253, 'k');
    }
  }
  if (billboard) {
    const x = width / 2, w = fujiya ? 6.14 : 7.02;
    b.tint(trim).box('metal', x - w, x + w, h - 1.37, h - .16, -.56, -.11);
    b.print = siteBoard(fujiya ? 'fujiyaKanko' : 'tobuKanko');
    b.tint('#fff9e1').front('sign', x - w + .09, x + w - .09, h - 1.31, h - .22, -.576);
  }
}

/** The road-facing shops have level floors above a climbing pavement.
 * Broad flights turn into a single step at the uphill end. */
function steps(b: CityMeshBuilder, a: number, c: number, floor: number, count: number) {
  for (let i = 0; i < count; i++) {
    const z = 5.22 - i * .305, h = floor - .166 * i;
    b.tint(i % 3 === 0 ? '#8c8b83' : '#999687').box('granite', a, c, -2.82, h, z - .31, z, 'bk');
    b.tint('#b9b3a0').box('wall', a, c, h - .055, h + .004, z - .327, z - .221, 'bk');
  }
}

// At the downhill corner the terrace is more than two metres above
// Route 120. Follow the actual gradient bay by bay to meet the sidewalk.
function terrace(b: CityMeshBuilder, layout: PeriodCityLayout, a: number, c: number, floor: number) {
  const bays = Math.round((c - a) / 4.8), pitch = (c - a) / bays;
  const origin = poseAt(layout.course, NISHI_SANDO).y;
  b.tint('#94897b').box('wall', a, c, -2.82, floor, 5.2, 6.62);
  for (let i = 0; i < bays; i++) {
    const l = a + i * pitch, r = l + pitch;
    const walk = poseAt(layout.course, NISHI_SANDO + .5 * (l + r)).y - origin + .12;
    const rise = Math.max(.12, floor - walk), n = Math.max(1, Math.ceil(rise / .18));
    const run = Math.min(.31, 3.16 / n), step = rise / n;
    for (let j = 0; j < n; j++) {
      const z = 5.21 - (j + 1) * run, y = floor - j * step;
      // Concrete risers and worn, overhanging treads. Only the exposed
      // cheek of each flight is visible where the number of steps changes.
      b.tint('#736b60').box('wall', l, r, -2.82, y - .033, z + .02, z + run + .021, 'bkt');
      b.tint('#4e463a').front('wall', l, r, y - .064, y - .029, z + .015);
      b.tint((i + j) % 4 ? '#ada494' : '#a29a8c').box('wall', l, r, y - .036, y, z, z + run + .003, 'bk');
    }
    if (n < 3) continue;
    const x = l + .13, high = floor + .882, low = high - (n - 1) * step;
    const top = 5.21 - run * .5, toe = top - (n - 1) * run;
    b.tint('#a19f94');
    for (const j of [0, ...(n > 7 ? [Math.floor(n / 2)] : []), n - 1])
      b.cylinder('metal', x, floor - j * step, top - j * run, .035, .89, 6);
    // Folded handrail seen from both directions, including its top edge.
    const d = .036;
    for (const s of [-1, 1] as const) {
      const u = x + s * d;
      b.side('metal', u, top, 5.62, high - d, high + d, s);
      face(b, 'metal', [[u, low - d, toe], [u, high - d, top], [u, high + d, top], [u, low + d, toe]], [s, 0, 0]);
    }
    b.flat('metal', x - d, x + d, top, 5.62, high + d);
    b.front('metal', x - d, x + d, low - d, low + d, toe);
    b.front('metal', x - d, x + d, high - d, high + d, 5.62, 1);
    face(b, 'metal', [[x - d, low + d, toe], [x + d, low + d, toe], [x + d, high + d, top], [x - d, high + d, top]]);
  }
}

function centre(b: CityMeshBuilder, layout: PeriodCityLayout, frame: Frame, fujiya: boolean) {
  const a = fujiya ? -36 : 13.75, c = fujiya ? -4.5 : 36.2;
  const y = fujiya ? .18 : 2.16, h = fujiya ? 7.96 : 11.21;
  const corners: Corner[] = [[a, 6.5], [c, 6.5], [c + (fujiya ? 9.01 : 0), 23.5], [a + (fujiya ? 0 : 9.01), 23.5]];
  frame(0, y, 0);
  b.tint('#656162').face('roof', corners.map(([x, z]) => [x, h - .29, z]), [0, 1, 0]);
  const finish = fujiya ? WALL_PATTERN.mosaic : WALL_PATTERN.panels;
  for (let i = 0; i < 4; i++) {
    const [x, z] = corners[i]!, [u, v] = corners[(i + 1) % 4]!;
    const w = Math.hypot(u - x, v - z);
    frame(x, y, z, Math.atan2(z - v, u - x));
    b.tint('#747068').box('stone', 0, w, -3.21, 0, -.02, .35);
    b.pattern = finish;
    b.tint(fujiya ? '#cbc8bc' : '#e4dccb').box('wall', 0, w, 0, h - .08, 0, .36, 'blrt');
    b.pattern = WALL_PATTERN.plain;
    if (!i) {
      bays(b, w, fujiya ? 2 : 3, fujiya ? 31 : 13, true);
      cabinet(b, fujiya ? 9.37 : 4.52);
      if (fujiya) {
        b.print = siteBoard('nikkoYuba');
        b.tint('#ffdeb0').front('sign', 11.5, 15.5, 2.28, 3.23, -1.48);
        b.tint('#563e36').box('metal', 11.45, 15.55, 2.23, 3.28, -1.47, -1.29);
      }
    } else if (i === (fujiya ? 1 : 3)) {
      // The side street rises above the ground floor at the rear.
      const length = fujiya ? 9.55 : 15.35;
      if (!fujiya) frame(u + (x - u) * length / w, y, v + (z - v) * length / w, Math.atan2(z - v, u - x));
      bays(b, length, fujiya ? 2 : 3, fujiya ? 39 : 44, !fujiya);
    } else {
      b.tint('#565653').box('metal', -.04, w + .04, h - .12, h, -.21, .36);
      for (const bottom of fujiya ? [4.31] : [4.31, 7.56]) {
        for (let j = 1.02; j + 2 < w; j += 3.5) {
          b.window = [(j * .174) % 1, WINDOW_KIND.office];
          b.tint('#756e5e').front('glass', j, j + 1.99, bottom, bottom + 1.56, -.031);
          b.tint('#665a52').front('metal', j + .96, j + 1.04, bottom, bottom + 1.56, -.047);
          b.tint('#d9cdb7').box('wall', j - .1, j + 2.09, bottom - .1, bottom, -.21, 0);
        }
      }
    }
  }
  frame(0, 0, 0);
  const real = isRealPicture();
  if (real) terrace(b, layout, a, c, y);
  else b.tint('#a9a291').box('granite', a, c, -2.82, y, 5.2, 6.62);
  // Retain the lower half of the terrace and put stairs opposite each entrance.
  for (let i = 0; i < 3; i++) {
    const x = a + (c - a) * i / 3, end = x + (c - a) / 3;
    if (!real) steps(b, x, end, y, Math.min(10, Math.max(2, Math.ceil((y - x * .057) / .166))));
    if (i === 1 || !i && !fujiya) continue;
    // On the stepped approach the planter sits over the inner end of
    // a display bay, leaving the handrail and landing unobstructed.
    const mid = real ? (i === 0 ? a + 2.23 : c - 2.23) : .5 * (x + end);
    const front = real ? 5.235 : 5.29, back = real ? 5.55 : 5.87;
    b.tint('#715546').box('wall', mid - .93, mid + .93, y, y + .36, front, back);
    for (const dx of [-.6, 0, .6]) b.plant(FLORA_KIND.bush, mid + dx, y + .26, real ? 5.4 : 5.58, dx, .39, .39, .56, .14, x + 53);
  }
  // A low service room rises above each parapet.
  const cx = fujiya ? -21 : 27;
  b.tint('#c4bfb0').box('wall', cx - 2.56, cx + 2.56, y + h - .31, y + h + 2.06, 14, 18);
  b.tint('#5c5c58').box('metal', cx - 2.78, cx + 2.78, y + h + 2.06, y + h + 2.23, 13.79, 18.21);
  b.tint('#51493d').front('metal', cx - 1.3, cx - .44, y + h - .27, y + h + 1.65, 13.99);
  if (!fujiya) return;
  // A double-sided blade is readable in the traffic direction.
  const [left, bottom, right, top] = siteBoard('fujiyaKanko');
  const cell = (right - left) * 238 / (255 * 9), start = (right + left - 9 * cell) / 2;
  const sx = c - .46;
  b.tint('#284868').box('metal', sx - .177, sx + .177, 3.25, 10.04, 4.84, 6.24);
  for (let i = 0; i < 9; i++) {
    const lo = 9.87 - (i + 1) * .72;
    b.print = [start + i * cell, bottom, start + (i + 1) * cell, top];
    for (const s of [-1, 1] as const) b.tint('#fffae2').side('sign', sx + s * .18, 4.92, 6.16, lo, lo + .72, s);
  }
}

function marker(b: CityMeshBuilder) {
  for (const x of [10.71, 13.11]) {
    b.tint('#444037').box('metal', x - .074, x + .074, -.2, 3.69, 2.88, 3.03);
    b.tint('#847d72').box('granite', x - .156, x + .156, -.2, 1.1, 2.77, 3.14);
  }
  b.tint('#4b3726').box('wall', 10.54, 13.28, 2.73, 3.67, 2.77, 3.06);
  b.tint('#453831').box('roof', 10.32, 13.51, 3.65, 3.75, 2.62, 3.22);
  b.print = siteBoard('nishiSando');
  b.tint('#fff0df').front('sign', 10.64, 13.18, 2.81, 3.59, 2.761);
}

/** In 1986 the west approach branched right between the Fujiya
 * and Tōbu tourist centres. Its later tea shops opened in 2020. */
export function nishiSando(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number): void {
  if (!layout.street.nikkoStations || from > NISHI_SANDO || to <= NISHI_SANDO) return;
  const { pattern, window, print } = b;
  const a = poseAt(layout.course, NISHI_SANDO), c = Math.cos(a.heading), s = Math.sin(a.heading);
  const frame: Frame = (x, y, z, turn = 0) => b.frame(a.x + x * s - (a.width + z) * c, a.y + y,
    a.z + x * c + (a.width + z) * s, a.heading - Math.PI / 2 + turn);
  frame(0, 0, 0);
  lane(b);
  centre(b, layout, frame, true);
  centre(b, layout, frame, false);
  marker(b);
  // Only the margins behind the shops are wooded. Their roots are
  // sampled from the bank the layout uses, clear of the side street.
  const random = seeded(1977);
  for (let z = 27; z < 46; z += 5) for (let x = -35; x <= 33; x += 6) {
    const u = x + random() * 3, v = z + random() * 3;
    if (Math.abs(u - 1.95 - .53 * v) < 10.7) continue;
    const wx = a.x + u * s - (a.width + v) * c, wz = a.z + u * c + (a.width + v) * s;
    const h = layout.groundHeightAt(wx, wz);
    if (h == null || !roadPlantingClear(layout.course, wx, wz, 5)) continue;
    const shrub = random() < .34;
    b.plant(shrub ? FLORA_KIND.bush : random() < .7 ? FLORA_KIND.cedar : FLORA_KIND.maple,
      u, h - a.y - .09, v, random() * 6.28, shrub ? 1.4 : .8 + random() * .68, .37, .51, .18, random() * 2048);
  }
  b.pattern = pattern;
  b.window = window;
  b.print = print;
  b.frame(0, 0, 0, 0);
}
