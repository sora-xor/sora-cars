import { WALL_PATTERN, type CityMeshBuilder } from './geometry';
import { seeded, type PeriodLot } from './layout';
import { portSash } from './port-power';
import { signIndex, signPrint } from './signs';

const steel = '#473a44', brick = '#a94835';

/** The shipping office's illuminated fascia wraps the corner. The second face
 * can be read on approach, the first across the street. Keep the light fittings
 * on the front so even narrow alleys stay open. */
function shippingBoard(b: CityMeshBuilder, half: number, depth: number, side: -1 | 1) {
  const old = b.print;
  const end = Math.min(half, 5.5), length = Math.min(depth, 9);
  const x = side * (half - end);
  const edge = side * half, inner = side * (half - .23);
  b.tint('#1d314f').box('metal', x - end, x + end, 4.06, 8.74, -.35, -.03, '');
  b.box('metal', Math.min(edge, inner), Math.max(edge, inner), 4.62, 8.74, -.03, length, '');
  b.print = signPrint('board', signIndex('board', '三栄海運'));
  b.colour.setRGB(0, .5, 1);
  b.front('sign', x - end + .09, x + end - .09, 4.18, 8.61, -.38);
  b.side('sign', (half + .02) * side, -.24, length - .1, 4.69, 8.61, side);
  b.print = old;
  for (const at of [x - end * .65, x, x + end * .65]) {
    b.tint(steel).box('metal', at - .074, at + .074, 4.58, 8.77, -.05, .14);
    b.box('metal', at - .055, at + .055, 8.77, 8.86, -1.08, .16, '');
    b.box('metal', at - .4, at + .4, 8.64, 8.78, -1.21, -.92, '');
    b.colour.setRGB(2.9, 1.7, .63);
    b.box('lamp', at - .34, at + .34, 8.56, 8.64, -1.18, -.95, '');
  }
}

/** A steel door with a divided light, brass handle and ribbed kick plate.
 * The tube in the canopy lights the bricks beside the entrance. */
function officeDoor(b: CityMeshBuilder, x: number, p: number) {
  b.tint(steel).box('metal', x - .82, x + .82, 0, 2.96, -.16, 0, 'bk');
  b.tint('#714336').front('metal', x - .7, x + .7, .06, 2.79, -.175);
  for (const dx of [-.57, .036]) {
    for (const y of [1.21, 1.99]) {
      b.colour.setRGB(.59, .23, .056).multiplyScalar(y - .47);
      b.front('lamp', x + dx, x + dx + .534, y, y + .7, -.19);
    }
  }
  b.tint('#edbc72').box('metal', x - .64, x - .58, .85, 1.36, -.35, -.16, 'k');
  for (let i = -5; i <= 5; i++) {
    b.tint('#3e3036').front('metal', x + .11 * i, x + .11 * i + .072, .11, .6, -.2);
  }
  b.tint('#67616a').box('metal', x - 1.21, x + 1.21, 3.19, 3.36, -1.44, .01, 'k');
  b.colour.setRGB(3.7, 1.53, .32);
  b.box('lamp', x - .57, x + .57, 3.03, 3.19, -1.31, -1.09, '');
  b.beacon(x, 3.1, -1.31, 3.2, 1.34, .29, .56);
  b.wallLamp(x, 3.08, -.69, 2.5, p);
}

/** Banding and a waybill on the timber cases awaiting dispatch. */
function cases(b: CityMeshBuilder, x: number) {
  b.pattern = WALL_PATTERN.siding;
  for (const [px, y] of [[x - .65, 0], [x + .65, 0], [x + .19, .86]]) {
    b.tint('#c7814a').box('wall', px - .61, px + .61, y, y + .86, -1.43, -.59, 'bk');
    for (const dx of [-.49, .49]) {
      b.tint(steel).box('metal', px + dx - .04, px + dx + .04, y, y + .873, -1.45, -.59, 'bk');
    }
    b.tint('#f1d6ae').front('wall', px - .29, px + .05, y + .47, y + .69, -1.45);
    b.tint(steel).front('metal', px - .25, px, y + .58, y + .63, -1.46);
  }
}

/** One-storey freight offices along the basin carry a blue rooftop board.
 * The older two-storey offices retain their brick piers and stone bands. */
export function dispatchOffice(b: CityMeshBuilder, lot: PeriodLot): number {
  const { width, depth, side } = lot, half = width / 2, rand = seeded(lot.seed);
  const old = b.pattern;
  const tall = lot.storeys > 1, h = tall ? 9.4 : 4.38;
  b.pattern = tall ? WALL_PATTERN.brick : WALL_PATTERN.sheet;
  b.tint(tall ? brick : '#325685').box('wall', -half, half, 0, h, 0, depth);
  b.tint('#68585b').box('metal', -half, half, h, h + .22, -.2, depth);
  const bays = Math.floor(width / 3.2), step = (width - .88) / bays;
  for (let i = 0; i <= bays; i++) {
    const post = (i - bays * .5) * step;
    b.tint(tall ? '#ba5d42' : '#526988').box('wall', post - .15, post + .15, 0, h, -.27, 0, 'bk');
    if (i === bays) break;
    const x = post + step * .5;
    if (i === Math.floor(bays / 2)) officeDoor(b, x, lot.p);
    else portSash(b, x, .89, 2.49, rand() < .18 ? .03 : .41 + rand() * .67, rand);
    if (tall) portSash(b, x, 5.41, 2.96, i % 3 === 1 ? .032 : .55 + rand() * .68, rand);
  }
  if (tall) {
    for (const y of [4.54, h - .4]) {
      b.tint('#d7b591').box('stone', -half, half, y - .18, y, -.34, 0, 'k');
    }
  } else {
    shippingBoard(b, half, depth, side);
    cases(b, side * (half - 2.02));
  }

  const x = side * (half - .41);
  b.tint('#857267').cylinder('metal', x, 0, -.41, .098, h, 7);
  for (let y = .38; y < h; y += 2.08) b.tint(steel).box('metal', x - .14, x + .14, y, y + .1, -.56, -.26);
  b.tint('#9e9381').box('metal', x - .34, x + .34, 1.17, 2, -.67, -.39);
  b.tint(steel).front('metal', x - .22, x + .22, 1.62, 1.89, -.68);
  b.pattern = old;
  return h + .22;
}
