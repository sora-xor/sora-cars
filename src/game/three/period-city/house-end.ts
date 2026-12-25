import { realCity } from '../real/city';
import { WALL_PATTERN, WINDOW_KIND, type CityMeshBuilder } from './geometry';
import { hashInts, type PeriodLot } from './layout';

export type HouseSign = readonly [z0: number, z1: number, y0: number, y1: number];

/** The exposed end of a detached house. Sash windows face the lane or car park.
 * Aizu's full-width timber screens have their own glazing and share the footing. */
export function houseEnd(b: CityMeshBuilder, lot: PeriodLot, ground: number, h: number,
  screens: boolean, signs: readonly HouseSign[] = []): void {
  const s = lot.side, d = lot.depth, x = s * lot.width / 2;
  if (d < 5 || (lot.realFlankGap?.[s < 0 ? 0 : 1] ?? 0) < .95) return;
  const { pattern, window, flush, shoji } = b, previous = b.colour.clone();
  const pick = hashInts(lot.seed, 1986, 529) >>> 0;
  const frame = pick & 1 ? '#513b31' : '#494444', pipe = pick & 2 ? '#797263' : '#524c46';
  // The face against the wall is never drawn. `hidden` names the others that a neighbour, the ground or the eave
  // covers, or that lie below the driver's eye.
  const block = (z0: number, z1: number, y0: number, y1: number, out: number, colour: string, hidden = '') =>
    b.tint(colour).box('metal', Math.min(x, x + s * out), Math.max(x, x + s * out),
      y0, y1, z0, z1, (s < 0 ? 'r' : 'l') + hidden);

  // Concrete foundation, iron vents, and boarded skirt with a drip edge.
  b.tint('#86817a').side('stone', x + s * .025, 0, d, 0, .34, s);
  for (const z of [d * .22, d * .78]) {
    b.tint('#37312f').side('metal', x + s * .045, z - .29, z + .29, .09, .26, s);
    b.tint('#706c63').side('metal', x + s * .058, z - .29, z + .29, .16, .19, s);
  }
  b.pattern = WALL_PATTERN.seams;
  b.tint(pick & 4 ? '#704a36' : '#564039').side('wall', x + s * .045, 0, d, .34, .59, s);
  b.pattern = pattern;
  if (!screens) block(0, d, .57, .63, .09, frame, 'b');
  block(d - .16, d - .07, 0, h, .115, pipe, 'tb');
  for (let y = .43; y < h; y += 1.92) block(d - .185, d - .045, y, y + .054, .143, '#393638');

  // Pair the main room's sliding sash and shutter box with a smaller, barred
  // kitchen window. Leave the enamel plates in their original positions.
  if (!screens) for (const base of h > ground ? [0, ground] : [0]) {
    for (const rear of [false, true]) {
      const kitchen = rear && !base, half = Math.min(d * .137, kitchen ? .68 : 1.02 + (pick % 5) * .064);
      const centre = d * (rear ? .739 : .251), a = centre - half, c = centre + half;
      const sill = base + (kitchen ? 1.24 : .82), top = base + 2.14;
      const free = (left: number, right: number) => !signs.some(([z0, z1, y0, y1]) =>
        left < z1 && right > z0 && sill - .13 < y1 && top + .22 > y0);
      if (!free(a - .18, c + .18)) continue;
      const seed = hashInts(lot.seed, 1986, 531, base ? 1 : 0, rear ? 1 : 0) >>> 0;
      block(a - .076, c + .076, sill - .07, top + .08, .055, frame, 'tb');
      b.window = [(seed % 997) / (rear ? 997 : 2991), WINDOW_KIND.home];
      b.flush = realCity.reveals > 0;
      b.shoji = !kitchen && realCity.shoji > 0 && (seed & 3) !== 0;
      b.tint(kitchen ? '#687375' : '#695c50').side('glass', x + s * .07, a, c, sill, top, s);
      block(centre - .032, centre + .032, sill, top, .106, frame, 'tb');
      block(a - .1, c + .1, sill - .116, sill, .157, frame, base || kitchen ? '' : 'b');
      block(a - .16, c + .16, top + .078, top + .183, .355, '#46454a');
      if (kitchen) {
        for (const i of [-2, -1, 1, 2]) {
          const z = centre + half * i / 3;
          b.tint(frame).side('metal', x + s * .111, z - .018, z + .018, sill, top, s);
        }
      } else if (!rear && free(c, c + .62)) {
        block(c + .077, c + .59, sill - .095, top + .07, .169, '#5a463b', base ? '' : 'b');
        b.tint('#362e2c');
        for (let y = sill + .06; y < top; y += .157)
          b.side('metal', x + s * .182, c + .11, c + .55, y, y + .025, s);
      }
    }
  }
  b.window = window;
  b.flush = flush;
  b.shoji = shoji;
  b.colour.copy(previous);
}
