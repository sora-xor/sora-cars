import type { Color } from 'three';
import type { CityMeshBuilder, Vec3 } from './geometry';
import type { PeriodLot, PeriodSide } from './layout';
import { baySign } from './forecourt';
import { signIndex, signPrint } from './signs';

type Forecourt = Pick<PeriodLot, 'width' | 'depth' | 'side' | 'seed'>;
const cream = 0xeee7d6, steel = 0x65666a, rubber = 0x242329, yellow = 0xeab146;
const oil = signPrint('board', signIndex('board', '旭光石油'));

/** Seven segments in clockwise order from the top, then the waist. Local
 * Z runs left to right on the approach to the right-hand forecourts. */
function numeral(b: CityMeshBuilder, digit: number, x: number, y: number, z: number, h: number, side: PeriodSide): void {
  const mask = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111][digit]!;
  for (let i = 0; i < 7; i++) {
    if (!(mask & 1 << i)) continue;
    const horizontal = i === 0 || i === 3 || i === 6;
    const u = z + (horizontal || digit === 1 ? 0 : side * (i <= 2 ? -.27 : .27) * h);
    const v = y + (i === 0 ? .46 : i === 3 ? -.46 : i === 6 ? 0 : i === 1 || i === 5 ? .23 : -.23) * h;
    const dx = (horizontal ? .247 : .057) * h, dy = (horizontal ? .055 : .199) * h;
    b.side('lamp', x, u - dx, u + dx, v - dy, v + dy, side);
  }
}

/** A small price box hung below the existing Kyokko Oil pole sign. */
function priceBoard(b: CityMeshBuilder, lot: Forecourt, brand: Color, metered: boolean): void {
  const side = lot.side, x = side * (lot.width / 2 - 1);
  b.tint(steel).box('metal', x - .21, x + .21, 5.8, 6.24, -1.28, -.43, 'bt');
  b.tint(cream).box('metal', x - .235, x + .235, 4.63, 5.83, -1.94, .22, '');
  b.tint(0x241d23).side('metal', x + side * .25, -1.87, .15, 4.71, 5.76, side);
  // A fictional regular grade price in yen per litre.
  b.colour.setRGB(1.8, .56, .084);
  const price = (digit: number, offset: number) =>
    numeral(b, digit, x + side * .27, 5.235, -.86 - side * offset, .81, side);
  price(1, -.48);
  price(1, -.1);
  price(metered || lot.seed % 2 ? 8 : 9, .39);
  for (const y of [.1, 3.85]) {
    b.tint(brand).box('metal', x - .16, x + .16, y, y + .31, -1.02, -.7, 'bt');
  }
}

/** Black rubber hanging in a loop beside the meter. Two strips meet
 * along the bend so the hose holds its width as the car draws level. */
function hose(b: CityMeshBuilder, x: number, z: number): void {
  const path = [[.25, 1.94], [.45, 2.18], [.77, 2.16], [.93, 1.89], [.99, .88],
    [.92, .56], [.77, .42], [.59, .47], [.46, .71], [.39, 1.06]];
  b.tint(0x19191d);
  let last: Vec3[] = [];
  for (const [i, [u, y]] of path.entries()) {
    const [a, c] = path[Math.max(0, i - 1)]!, [d, e] = path[Math.min(i + 1, path.length - 1)]!;
    const k = .038 / Math.hypot(d - a, e - c);
    const next: Vec3[] = [[x, y + (d - a) * k, z - u + (e - c) * k], [x, y - (d - a) * k, z - u - (e - c) * k],
      [x - .034, y, z - u], [x + .034, y, z - u]];
    if (i) {
      b.face('metal', [last[0]!, last[1]!, next[1]!, next[0]!], [-1, 0, 0]);
      b.face('metal', [last[2]!, last[3]!, next[3]!, next[2]!], [0, 0, -1]);
    }
    last = next;
  }
  b.tint(steel).box('metal', x - .065, x + .065, .94, 1.29, z - .44, z - .28);
  b.tint(0xc92d1e).front('metal', x - .051, x + .051, .98, 1.22, z - .455);
}

function island(b: CityMeshBuilder, x: number, z: number, number: number, brand: Color, fitted: boolean, dressed: boolean): void {
  const saved = b.print, finish = dressed ? 'forecourt' : 'metal';
  if (dressed) b.print = [18, 0, 19, 1];
  // Raised concrete with a safety stripe, wheel guards and painted bay ends.
  b.tint(yellow).box(finish, x - 1.415, x + 1.415, .075, .18, z - .515, z + .515, 'bt');
  for (const s of [-1, 1]) {
    const post = x + s * 1.24;
    if (dressed) {
      b.tint(steel).cylinder(finish, post, .201, z, .128, .042, 12);
      b.tint(cream).cylinder(finish, post, .795, z, .092, .054, 12, false);
    }
    b.tint(yellow).cylinder(finish, post, .2, z, .09, .68, dressed ? 12 : 6);
    b.tint(rubber).cylinder(finish, post, .57, z, .099, .11, dressed ? 12 : 6, false);
    b.tint(cream).flat(finish, x - 2.38, x + 2.38, z + s * 1.81 - .06, z + s * 1.81 + .06, .022);
  }
  // Red extinguishers in the front bays and steel wash pails behind.
  if (number % 2) {
    b.tint(0xbf271e).cylinder(finish, x - .72, .2, z, .132, .56, dressed ? 16 : 8);
    b.tint(cream).cylinder(finish, x - .72, .41, z, .137, .15, dressed ? 16 : 8, false);
    if (dressed) {
      b.tint(rubber).cylinder(finish, x - .72, .2, z, .139, .051, 16);
      b.tint(0xaa211e).cylinder(finish, x - .72, .76, z, .107, .032, 16);
      b.tint(0xb98733).cylinder(finish, x - .72, .793, z, .054, .051, 12);
      b.tint(rubber).cylinder(finish, x - .867, .33, z, .019, .444, 6);
      b.box(finish, x - .886, x - .731, .76, .794, z - .02, z + .02, '');
      b.tint(0x86201c).box(finish, x - .768, x - .661, .84, .863, z + .069, z + .20, '');
    } else b.tint(steel).cylinder(finish, x - .72, .76, z, .06, .08, 6);
    b.tint(rubber).box(finish, x - .75, x - .69, .84, .89, z - .17, z + .12, '');
  } else {
    b.tint(steel).cylinder(finish, x - .76, .2, z, .19, .33, 8);
    b.tint(cream).cylinder(finish, x - .76, .48, z, .197, .056, 8, false);
    b.tint(0x314040).flat(finish, x - .89, x - .63, z - .13, z + .13, .54);
  }

  b.print = saved;
  if (!fitted) {
    // The existing dispenser has a light pane on its left. Add a metal
    // bezel, two banks of counter wheels, a louvred skirt and a hose.
    const pump = x + .8;
    b.tint(cream).box('metal', pump - .29, pump + .29, 1.12, 1.91, z - .33, z + .33, '');
    b.tint(steel).box('metal', pump - .275, pump + .275, .21, .32, z - .32, z + .32, 'bt');
    b.tint(brand).box('metal', pump - .315, pump + .315, 1.91, 2.085, z - .35, z + .35);
    b.tint(rubber).front('metal', pump - .23, pump + .23, 1.42, 1.77, z - .345);
    for (const y of [1.33, 1.6]) {
      b.tint(0x282b2f).side('metal', pump - .305, z - .27, z + .27, y - .09, y + .09, -1);
      b.tint(0xffedd0);
      for (let j = -2; j <= 2; j++) {
        b.side('lamp', pump - .32, z + .09 * j - .023, z + .09 * j + .023, y - .05, y + .05, -1);
      }
    }
    b.tint(0xffedc5).front('lamp', pump - .17, pump + .17, 1.59, 1.69, z - .36);
    b.tint(rubber);
    for (let j = 0; j < 4; j++) b.front('metal', pump - .18, pump + .18, .45 + j * .082, .49 + j * .082, z - .312);
    hose(b, pump - .176, z);
  }

  // Column sleeves and illuminated enamel bay numbers.
  if (!dressed) b.tint(brand).box('metal', x - .269, x + .269, .2, 1.34, z - .269, z + .269, 'bt');
  if (dressed) b.print = [18, 0, 19, 1];
  b.tint(brand).box(finish, x - .275, x + .275, 4.37, 4.73, z - .275, z + .275, 'bt');
  b.tint(yellow).box(finish, x - .27, x + .27, 4.17, 4.28, z - .27, z + .27, 'bt');
  b.print = saved;
  b.tint(steel).box('metal', x - .44, x + .34, 3.08, 4.02, z - .41, z + .41, '');
  if (dressed) baySign(b, x, z, number);
  else {
    b.tint(brand).side('metal', x - .455, z - .374, z + .374, 3.12, 3.98, -1);
    b.tint(cream);
    numeral(b, number, x - .474, 3.55, z, .642, -1);
  }
  b.tint(cream);
  b.flat('lamp', x - .4, x + .28, z - .37, z + .37, 3.055, -1);
}

/** Two rows of upright tyres, with the open shoulders facing the road. */
function tyreRack(b: CityMeshBuilder, x: number): void {
  const z = .95;
  for (const y of [.16, .99]) {
    for (let j = 0; j < 5; j++) {
      const left = x - .62 + j * .25;
      const point = (i: number, dx: number, r: number): Vec3 => [
        left + dx, y + .33 + r * Math.sin(i * Math.PI / 5), z + r * Math.cos(i * Math.PI / 5),
      ];
      for (let i = 0; i < 10; i++) {
        const a = (i + .5) * Math.PI / 5;
        b.tint(rubber).face('metal', [point(i, 0, .34), point(i, .215, .34), point(i + 1, .215, .34), point(i + 1, 0, .34)],
          [0, Math.sin(a), Math.cos(a)]);
        b.tint(0x36343a).face('metal', [point(i, 0, .34), point(i, 0, .19), point(i + 1, 0, .19), point(i + 1, 0, .34)], [-1, 0, 0]);
        if (j !== 0) continue;
        b.tint(0x141318).face('metal', [point(i, 0, .19), point(i, 1.215, .19), point(i + 1, 1.215, .19), point(i + 1, 0, .19)],
          [0, -Math.sin(a), -Math.cos(a)]);
      }
    }
    for (const rail of [z - .24, z + .24]) b.tint(0x9d322a).box('metal', x - .7, x + .7, y, y + .105, rail - .03, rail + .03, '');
  }
  for (const u of [x - .67, x + .67]) for (const v of [z - .24, z + .24]) {
    b.tint(steel).box('metal', u - .034, u + .034, 0, 1.78, v - .034, v + .034, 'bt');
  }
  b.tint(cream).box('metal', x - .73, x + .73, 1.77, 1.99, z - .33, z + .33, '');
}

/** Route 120 forecourt fittings, drawn in the frame of buildings.station. */
export function nikkoPumps(b: CityMeshBuilder, lot: Forecourt, brand: Color, pumps?: number): void {
  const w = lot.width, d = lot.depth, half = .42 * w, front = .05 * d;
  const print = b.print;
  const dressed = pumps !== undefined;
  if (!dressed) b.tint(0x83807b).flat('stone', -w / 2, w / 2, 0, d, .002);
  if (dressed) b.print = [18, 0, 19, 1];
  // Folded aluminium edging and the returning cream and gold stripe.
  for (const [lo, hi, colour] of [[4.93, 5.035, steel], [5.1, 5.245, cream], [5.29, 5.37, yellow], [5.76, 5.86, cream]]) {
    b.tint(colour).box(dressed ? 'forecourt' : 'metal', -half - .035, half + .035, lo, hi, front - .035, d * .75 + .035, 'bt');
  }
  // Close the reveal between the fascia and the illuminated soffit.
  b.tint(steel);
  for (const s of [-1, 1]) {
    const edge = s * (half + .035), inner = s * w * .4;
    b.flat('metal', Math.min(inner, edge), Math.max(inner, edge), front - .035, d * .75 + .035, 4.93, -1);
  }
  b.flat('metal', -w * .4, w * .4, front - .035, d * .07, 4.93, -1);
  b.flat('metal', -w * .4, w * .4, d * .73, d * .75 + .035, 4.93, -1);
  if (!dressed) {
    b.tint(brand).box('metal', -half - .11, -half + .15, 4.81, 5.98, front + .21, front + 2.98, '');
    b.print = oil;
    b.tint(0xffffff).side('sign', -half - .13, front + .26, front + 2.93, 4.86, 5.93, -1);
    b.tint(brand).box('metal', -w * .36, w * .11, 2.65, 3.41, d * .8 - .19, d * .8, 'k');
    b.tint(0xffffff).front('sign', -w * .34, -w * .34 + 1.64, 2.69, 3.38, d * .8 - .21);
  }
  b.print = print;
  for (const x of [-w * .25, w * .25]) {
    b.tint(0x928f82).box('metal', x - .19, x + .19, 4.75, 5, d * .072, d * .728, 't');
    const first = x < 0 ? 1 : 3;
    island(b, x, d * .25, first, brand, !!((pumps ?? 0) & (1 << (first - 1))), dressed);
    island(b, x, d * .55, first + 1, brand, !!((pumps ?? 0) & (1 << first)), dressed);
  }
  priceBoard(b, lot, brand, !!pumps);
  tyreRack(b, -half);
}
