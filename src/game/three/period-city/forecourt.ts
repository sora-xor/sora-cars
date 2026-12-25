import type { Color } from 'three';
import type { CityMeshBuilder } from './geometry';
import type { PeriodLot } from './layout';

type Site = Pick<PeriodLot, 'width' | 'depth' | 'seed'>;
type Rect = [number, number, number, number];

// The faces share a stream. Each two units of U address a different finish
// (see forecourt-material.ts). Leave a gutter on each side of the copy.
function panel(x: number, y: number, w: number, h: number): Rect {
  return [10 + (x + 4) / 1536, 1 - (y + h - 4) / 1024, 10 + (x + w - 4) / 1536, 1 - (y + 4) / 1024];
}
const club = panel(0, 0, 1536, 256), oil = panel(0, 268, 830, 255), dealer = panel(843, 268, 693, 255);
const lounge = panel(863, 542, 673, 223), race = panel(0, 786, 811, 238), open = panel(831, 788, 390, 236);
const disc = panel(1240, 785, 296, 239), enamel: Rect = [4, 0, 5, 1];
const digits = [0, 1, 2, 3].map(i => panel(i * 214, 542, 200, 223));

/** Grouted bases under the column, cabinet and two protective posts.
 * Half of the islands have a wash pail, the others a red extinguisher. */
export function pumpBase(b: CityMeshBuilder, x: number, z: number, brand: Color): void {
  const saved = b.print;
  // The number box casts a shadow across the upper part of the pier.
  b.print = [16, 0, 17, 1];
  b.tint(0xd8d6d0).box('forecourt', x - .25, x + .25, 0, 5, z - .25, z + .25, 'bt');
  b.print = [12, 0, 13, 1];
  b.tint(0xc4bdac).flat('forecourt', x - 1.4, x + 1.4, z - .5, z + .5, .2);
  b.tint(0x79726a).box('metal', x - 1.4, x + 1.4, 0, .2, z - .5, z + .5, 'bt');
  b.print = [14, 0, 15, 1];
  b.tint(brand).box('forecourt', x - .269, x + .269, .2, 1.34, z - .269, z + .269, 'bt');
  for (const y of [.205, 1.337]) {
    b.tint(y < 1 ? 0x4e4840 : 0xb3b2a7).box('metal', x - .275, x + .275, y, y + .036, z - .275, z + .275, 'bt');
  }
  // A small club transfer above the stainless kick plate.
  b.print = disc;
  b.tint(0xbbb9b4).front('forecourt', x - .174, x + .174, 1.54, 1.822, z - .261);
  b.print = saved;
}

/** High above the cars, facing traffic in either direction. */
export function clubPylon(b: CityMeshBuilder, x: number): void {
  const saved = b.print;
  b.print = disc;
  b.tint(0xfcfbf7);
  for (const s of [-1, 1] as const) b.side('forecourt', x + s * .31, -2.05, .35, 6.33, 8.27, s);
  b.print = saved;
}

/** Printed from both directions. The back of each light box meets the
 * original column, so the raised strakes carry on around the blind sides. */
export function baySign(b: CityMeshBuilder, x: number, z: number, bay: number): void {
  const saved = b.print;
  b.print = digits[bay - 1]!;
  b.colour.setRGB(.71, .71, .71);
  for (const s of [-1, 1] as const) {
    b.side('forecourt', x + (s < 0 ? -.448 : .348), z - .38, z + .38, 3.125, 3.975, s);
    b.front('forecourt', x - .419, x + .319, 3.137, 3.963, z + s * .418, s);
  }
  b.print = saved;
}

export function forecourt(b: CityMeshBuilder, site: Site, brand: Color): void {
  const saved = b.print, { width: w, depth: d } = site, front = d * .05, half = w * .42;
  // Metres and grain offset are constant across the entire pour. No cut in
  // the surface under each of the cast concrete island kerbs.
  b.colour.setRGB(w, d, (site.seed % 101) / 101);
  b.print = [0, 0, 1, 1];
  b.flat('forecourt', -w / 2, w / 2, 0, d, .009);
  b.print = [2, 0, 3, 1];
  b.flat('forecourt', -half, half, front, d * .75, 4.99, -1);

  // Eight twin-tube fittings. Keep the reflectors clear of both crossbeams.
  for (const x of [-.34, -.15, .15, .34]) for (const z of [.25, .55]) {
    const cx = x * w, cz = z * d;
    b.tint(0x686a67).box('metal', cx - .71, cx + .71, 4.872, 4.99, cz - .172, cz + .172, 't');
    b.tint(0xede9d7).flat('metal', cx - .69, cx + .69, cz - .153, cz + .153, 4.865, -1);
    for (const s of [-1, 1]) {
      const tube = cz + s * .074, cap = cx + .635 * s;
      b.tint(0xb8b9ad).box('metal', cap - .034, cap + .034, 4.787, 4.872, cz - .14, cz + .14, 't');
      b.colour.setRGB(2.26, 2.33, 2.2);
      b.box('lamp', cx - .61, cx + .61, 4.802, 4.845, tube - .024, tube + .024, 'tlr');
    }
  }
  b.print = enamel;
  b.tint(brand).box('forecourt', -half, half, 5, 5.8, front, d * .75, 'b');
  const wing = 3.2;
  b.tint(0x343b43).box('metal', -wing, wing, 4.87, 5.96, front - .162, front + .05, 'kf');
  b.print = club;
  b.tint(0xffffff).front('forecourt', -wing + .028, wing - .028, 4.9, 5.93, front - .162);
  for (const s of [-1, 1] as const) {
    const rim = half * s;
    b.tint(0x42484a).box('metal', rim - .12, rim + .12, 4.85, 5.96, front + .15, front + 3.67, '');
    b.print = oil;
    b.tint(0xffffff).side('forecourt', rim + s * .128, front + .19, front + 3.63, 4.89, 5.92, s);
    const bx = s * (half - 1.53), h = s < 0 ? .417 : .34;
    b.tint(0x49494a).box('metal', bx - 1.14, bx + 1.14, 5.414 - h - .03, 5.414 + h + .03, front - .092, front + .01, 'kf');
    b.print = s < 0 ? dealer : oil;
    b.tint(0xf7f4ed).front('forecourt', bx - 1.11, bx + 1.11, 5.414 - h, 5.414 + h, front - .092);
  }
  // Sponsor board on the frame of the tyre display, visible along the road.
  b.tint(0x2c373c).box('metal', -half - .755, -half - .704, .766, 1.55, .465, 1.435, 'l');
  b.print = disc;
  b.tint(0xebe6dc).side('forecourt', -half - .755, .49, 1.41, .79, 1.526, -1);
  b.tint(0x4d443a).box('metal', -half - .718, -half + .718, 1.63, 2.061, .609, .657, 'f');
  b.print = race;
  b.tint(0xebe6dc).front('forecourt', -half - .694, -half + .694, 1.65, 2.04, .608);
  b.print = saved;
}

/** Sliding aluminium entry pair, transom, recessed office, weather strip,
 * folded awning and a fascia fixed to the end returns of the kiosk. */
export function serviceRoom(b: CityMeshBuilder, site: Site, brand: Color): void {
  const saved = b.print, w = site.width, z = site.depth * .8 - .025;
  const left = -w * .33, right = w * .08, mid = (left + right) / 2, panes = Math.round((right - left) / 2.65) * 2;
  const step = (right - left) / panes;
  const workshop = (site.seed & 1) === 0;
  b.colour.setRGB(right - left, 2.4, (site.seed % 101) / 101);
  b.print = workshop ? [8, 0, 9, 1] : [6, 0, 7, 1];
  b.front('forecourt', left, right, .2, 2.6, z);
  b.tint(0x8f8980).box('metal', left - .12, right + .12, 0, .193, z - .36, z + .03, 'bk');
  b.tint(0x423d35).box('metal', left - .075, right + .075, .19, .275, z - .128, z, 'bk');
  for (let i = 0; i <= panes; i++) {
    const x = left + i * step, thick = i === 0 || i === panes ? .075 : .031;
    b.tint(0x302c2a).box('metal', x - thick - .014, x + thick + .014, .22, 2.61, z - .055, z, 'bkt');
    b.tint(0xb6ad98).box('metal', x - thick, x + thick, .22, 2.61, z - .089, z - .05, 'bkt');
  }
  for (const y of [.41, 2.23, 2.58]) {
    b.tint(0x393633).box('metal', left, right, y - .04, y + .04, z - .09, z, 'k');
    b.tint(0xb8af9c).front('metal', left, right, y - .02, y + .03, z - .096);
  }
  for (const s of [-1, 1]) {
    const x = mid + s * .072;
    b.tint(0x3a312b).box('metal', x - .018, x + .018, .97, 1.48, z - .215, z - .175, '');
    for (const y of [.99, 1.46]) b.tint(0xbbb5a3).box('metal', x - .022, x + .022, y - .02, y + .02, z - .218, z, 'k');
    const end = s < 0 ? left - .19 : right + .19;
    b.tint(0xaaa693).cylinder('metal', end, 0, z - .09, .067, 2.68, 8, false);
    for (const y of [.3, 2.29]) b.tint(0x5d5a55).cylinder('metal', end, y, z - .09, .074, .048, 8, false);
  }
  b.print = open;
  b.tint(0xc4c4be).front('forecourt', mid + .19, mid + .66, 1.38, 1.66, z - .026);
  b.print = disc;
  b.front('forecourt', mid - .63, mid - .23, 1.34, 1.67, z - .026);
  b.print = enamel;
  b.tint(brand).box('forecourt', left - .47, right + .47, 2.65, 3.41, z - .48, z + .03, 'k');
  b.tint(0xccc6b4).box('metal', left - .49, right + .49, 3.38, 3.45, z - .516, z + .04, 'k');
  b.tint(0xc5bfae).box('metal', left - .49, right + .49, 2.615, 2.678, z - .516, z + .04, 'k');
  b.print = lounge;
  b.tint(0xe4ded6).front('forecourt', mid - 1.04, mid + 1.04, 2.698, 3.364, z - .495);
  b.print = race;
  b.front('forecourt', right - 1.93, right + .24, 2.72, 3.342, z - .495);
  b.print = oil;
  b.front('forecourt', left - .24, left + 1.93, 2.698, 3.364, z - .495);
  for (const x of [mid - 2.1, mid, mid + 2.1]) {
    b.colour.setRGB(1.3, 1.21, .98);
    b.box('lamp', x - .68, x + .68, 2.56, 2.61, z - .34, z - .265, 't');
  }
  b.print = saved;
}
