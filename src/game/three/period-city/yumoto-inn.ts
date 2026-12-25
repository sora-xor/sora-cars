import { Vector3 } from 'three';
import type { CityFixture } from './buildings';
import { PAPER_LIGHT, type CityMeshBuilder, type Vec3 } from './geometry';
import type { PeriodLot } from './layout';
import { REAL_FLOODLIT_SIGN } from '../real/city';
import { paintedSide, type InnArt } from './painted-shops';
import { signIndex, signPrint } from './signs';
import { paperLamp } from './town-eaves';

/** The station approach cuts this side of the block open. The first shop and
 * the hotel immediately behind it both have a second frontage to the square. */
export function overlooksYumoto(lot: PeriodLot): boolean {
  if (lot.side !== -1 || lot.character !== 'yumoto') return false;
  return lot.row === 1 ? lot.typology === 'shophouse' && lot.p >= 72 && lot.p < 78
    : lot.row === 2 && lot.typology === 'hotel' && lot.p >= 74 && lot.p < 96;
}

const timber = '#4c2524', cedar = '#8f4c2b', bronze = '#302434', brass = '#d68d4b';

/** The planters sit inside the reveal so leaves, flowers and rail move
 * against the room beyond as the car comes round the corner. */
function planter(b: CityMeshBuilder, x: number, y: number, z: number, seed: number): void {
  b.tint('#753f31').box('metal', x - .106, x + .17, y, y + .2, z - .69, z + .69);
  b.tint(cedar).box('metal', x - .14, x + .19, y + .18, y + .24, z - .73, z + .73);
  for (let i = 0; i < 15; i++) {
    const a = i * 1.71 + seed, u = z + .55 * Math.sin(a), h = y + .42 + .13 * Math.sin(4.9 * a);
    const root: Vec3 = [x, y + .2, u], tip: Vec3 = [x - .05, h + .07, u + .23 * Math.cos(a)];
    const fold: Vec3 = [x - .12, h - .09, u + .14 * Math.cos(a)];
    for (const side of [-1, 1]) {
      b.tint(side === 1 ? '#687335' : '#254839').face('floodlit',
        [root, [x - .1, h - .16, fold[2] + .11 * side], tip, fold], [-.8,.48,.36 * side]);
    }
    if (i % 3) continue;
    b.tint(i % 2 ? '#df604b' : '#ffb060').face('floodlit',
      [[x - .14, h - .07, u], [x - .14, h, u - .089], [x - .14, h + .08, u], [x - .14, h, u + .081]], [-1,0,0]);
  }
}

/** The exposed end is open between the piers. Deep timber reveals, cased
 * windows and pendant shades sit in front of the game's painted interiors. */
export function yumotoGallery(b: CityMeshBuilder, lot: PeriodLot, height: number, fixtures: CityFixture[]): void {
  const { print } = b;
  const hotel = lot.row === 2, x = -lot.width / 2, depth = lot.depth;
  const count = hotel ? 4 : 3, ground = hotel ? 3.43 : 3.22;
  const storey = (height - ground) / (lot.storeys - 1);
  const outer = hotel ? .78 : .17, pitch = (depth - .78) / count;
  const plaster = hotel ? '#877570' : '#b99a7a';
  const rooms: InnArt[][] = [
    ['tea','counter','library','lounge'], ['dining','banquet','curtain','shoji'],
    ['lounge','shoji','tea','curtain'], ['curtain','library','shoji','dining'],
  ];
  b.tint(plaster).side('wall', x, 0, .39, 0, height, -1);
  b.side('wall', x, depth - .39, depth, 0, height, -1);
  for (let floor = 0; floor < lot.storeys; floor++) {
    const y = floor ? ground + (floor - 1) * storey : 0;
    const top = floor ? y + storey : ground;
    const sill = y + (floor ? .61 : .35), head = top - (floor ? .39 : .55);
    b.tint(plaster).side('wall', x, .39, depth - .39, y, sill, -1);
    b.side('wall', x, .39, depth - .39, head, top, -1);
    b.tint(cedar).box('metal', x - .109, x + .32, sill - .099, sill, .24, depth - .24, 'r');
    b.tint(timber).box('metal', x - .16, x + .34, head, head + .13, .17, depth - .17, 'r');
    b.tint(bronze).box('roof', x - outer, x + .06, top - .16, top, .02, depth - .02, 'r');
    b.tint('#cc7440').side('floodlit', x - outer - .01, .06, depth - .06, top - .094, top - .055, -1);
    for (let j = 0; j <= count; j++) {
      const z = .39 + j * pitch;
      b.tint(timber).box('metal', x - .089, x + .36, sill, head, z - .09, z + .09, 'btr');
      if (j === count) continue;
      const a = z + .084, c = z + pitch - .084;
      const art = rooms[floor % rooms.length]![(j + (hotel ? 1 : 0)) % count]!;
      const closed = hotel && floor > 0 && (floor + 3 * j) % 4 === 1;
      const light = closed ? .055 : .77 + .26 * Math.sin(floor * 13 + j * 4);
      paintedSide(b, art, x + .314, a, c, sill, head - .22, -1, light);
      b.colour.setRGB(1.07 * light, .351 * light, .074 * light);
      b.paperLight(PAPER_LIGHT.fanlight, () => b.side('lamp', x + .24, a, c, head - .22, head, -1));
      b.tint(timber).box('metal', x - .035, x + .26, head - .26, head - .204, a, c, 'r');
      for (const f of [.33, .67]) {
        const u = a + f * (c - a);
        b.box('metal', x + .065, x + .124, sill, head, u - .023, u + .023, 'btr');
      }
      if (!closed && (floor + j) % 3 === 1) {
        const u = a + .32 * pitch;
        b.tint(bronze).box('metal', x + .156, x + .19, head - .48, head, u - .016, u + .016, 'btr');
        b.colour.setRGB(1.19, .54, .137);
        b.paperLight(PAPER_LIGHT.andon, () => b.cylinder('lamp', x + .17, head - .69, u, .115, .24, 6));
      }
      if (floor && (j + floor) % 2 === 0) planter(b, x + .012, sill, (a + c) / 2, j * 21 + floor * 11);
    }
    if (floor) {
      const face = x - outer + .044;
      b.tint(bronze).box('metal', face - .04, face + .04, y + .85, y + .93, .2, depth - .2);
      b.tint(brass).side('floodlit', face - .05, .2, depth - .2, y + .899, y + .921, -1);
      for (let j = 0; j <= count * 9; j++) {
        const z = .39 + j * pitch / 9;
        const r = j % 9 ? .019 : .053;
        b.tint(timber).box('metal', face - r, face + r, y, y + .88, z - r, z + r, 'btr');
      }
    }
  }
  if (!hotel) {
    const z = depth * .5, edge = x - .16;
    b.tint(bronze).box('metal', edge, x, 2.57, 3.38, z - 1.95, z + 1.95);
    b.print = signPrint('fascia', signIndex('fascia', '純喫茶 夕凪'));
    b.colour.setRGB(...REAL_FLOODLIT_SIGN);
    b.side('sign', edge - .015, z - 1.91, z + 1.91, 2.62, 3.33, -1);
    for (const u of [z - 2.44, z + 2.44]) {
      b.tint(timber).box('metal', x - .18, x + .04, 2.73, 2.85, u - .05, u + .05);
      paperLamp(b, x - .09, 2.77, u, true, .66, true);
      b.wallLamp(x - .21, 2.45, u, .84, lot.p);
    }
    fixtures.push({ position: b.world(new Vector3(x - .21, 2.42, .54)), target: b.world(new Vector3(x - 1.45, 0, -2.7)) });
  }
  b.print = print;
}

/** Post lights rooted in the existing beds along the rank, beyond the
 * pavement and on the station side of the eight-metre access road. */
export function taxiLanterns(b: CityMeshBuilder, station: number): void {
  const { print } = b;
  for (const x of [7, 12, 17, 22, 27]) {
    const z = 2.79;
    b.tint('#474351').box('metal', x - .077, x + .077, .34, 3.54, z - .077, z + .077);
    for (const y of [1.61, 3.22]) b.tint(brass).box('metal', x - .095, x + .095, y, y + .061, z - .095, z + .095);
    for (const y of [3.29, 3.96]) b.tint(bronze).box('metal', x - .37, x + .37, y, y + .1, z - .37, z + .37, '');
    b.colour.setRGB(1.53,.75,.242);
    b.paperLight(PAPER_LIGHT.andon, () => b.box('lamp', x - .28, x + .28, 3.39, 3.96, z - .28, z + .28, 'bt'));
    b.tint(bronze);
    for (const dx of [-.28,.28]) for (const dz of [-.28,.28])
      b.box('metal', x + dx - .023, x + dx + .023, 3.38, 3.98, z + dz - .023, z + dz + .023, 'bt');
    b.wallLamp(x, 3.64, z, 1.08, station + x);
    b.print = [0, 0, 1, 1];
    b.colour.setRGB(1.08, .05, 3.4);
    b.flat('pool', x - 2.45, x + 2.45, 3.25, 9.4, .027);
  }
  b.print = print;
}
