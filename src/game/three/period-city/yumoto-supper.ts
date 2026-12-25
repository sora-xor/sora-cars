import { FLORA_KIND } from './flora';
import { GUEST_PRINT, PAPER_LIGHT, type CityMeshBuilder, type Vec3 } from './geometry';
import { hashInts, type PeriodLot, type PeriodSide } from './layout';
import { paintedFront, paintedSide } from './painted-shops';

const CEDAR = '#613726', IRON = '#382635';
const sides = [-1, 1] as const;

/** The corner restaurant and the two neighbouring inns opposite Hakone-Yumoto station. */
export function supperHouse(lot: PeriodLot): boolean {
  return lot.side === 1 && lot.row === 1 && lot.character === 'yumoto' && lot.district === 'onsen'
    && lot.p > 34 && lot.p < 100 && (lot.typology === 'ryokan' || (lot.typology === 'machiya' && lot.p < 42));
}

// Profiles are shot looking right. Lay the print over the lap, shoulder,
// neck and cheek, with the shoulder out towards the railing. Keep the two
// guests on separate depth planes so the view between them opens at a turn.
function diner(b: CityMeshBuilder, x: number, y: number, z: number, facing: number, seed: number, drinking: boolean) {
  const { animation, print } = b;
  const column = seed % 4, height = .741 + .015 * ((seed >>> 6) % 5);
  // The source sheet's common waist line is at row 506. Leave the narrow
  // strip of transparent pixels between the two rows outside the crop.
  const top = drinking ? 513 : 1, bottom = drinking ? 1014 : 504;
  const width = height * 381 / (bottom - top);
  const origin = (column * 384 + 1) / 1536;
  const profile = [
    // Height as a share of the print, centre of the form, projection in metres.
    [0, .39, .126], [.37, .36, .153], [.56, .43, .106], [.68, .5, .082],
    [.85, .5, .094], [1, .5, .027],
  ] as const;
  const point = (u: number, row: number): Vec3 => {
    const [v, mid, radius] = profile[row]!;
    const bulge = Math.max(0, 1 - ((u - mid) * 2) ** 2);
    return [x + facing * width * (u - .404), y + .684 + v * height, z - radius * bulge];
  };
  b.animation = [0, -GUEST_PRINT];
  b.colour.setRGB(1, 1, 1);
  for (let row = 0; row < profile.length - 1; row++) {
    const v = (i: number) => (bottom - profile[i]![0] * (bottom - top)) / 1024;
    for (let j = 0; j < 5; j++) {
      const l = j / 5, r = (j + 1) / 5;
      b.print = [origin + l * 381 / 1536, v(row), origin + r * 381 / 1536, v(row + 1)];
      const a = point(l, row), c = point(r, row), slope = (c[2] - a[2]) / (c[0] - a[0]);
      const n = 1 / Math.hypot(slope, 1);
      b.face('lamp', [a, c, point(r, row + 1), point(l, row + 1)], [slope * n, 0, -n]);
    }
  }
  b.animation = animation;
  b.print = print;
  if (!drinking) {
    b.tint('#ffdaa2').cylinder('lamp', x + .28 * facing, y + .914, z - .04, .043, .087, 8, true);
  }
}

// A small glazed kyūsu. Turn the clay body from foot to lid, letting
// its upper shoulder catch the pendant. The handle points across the
// table, the spout towards the waiting cup.
function teapot(b: CityMeshBuilder, x: number, y: number, z: number, hand: number) {
  const rings = [[.051, 0], [.089, .048], [.074, .098], [.05, .112], [.013, .13]];
  const finish = ['#65322b', '#9c5036', '#d27947', '#bd6841'];
  const point = (index: number, a: number): Vec3 => {
    const [r, h] = rings[index]!;
    return [x + r * Math.cos(a), y + h, z + r * Math.sin(a)];
  };
  for (let j = 0; j < 8; j++) {
    const a = Math.PI / 4 * j, c = a + Math.PI / 4, mid = (a + c) * .5;
    for (let row = 0; row < rings.length - 1; row++) {
      const [r0, h0] = rings[row]!, [r1, h1] = rings[row + 1]!;
      const d = Math.hypot(h1 - h0, r0 - r1), flat = (h1 - h0) / d;
      b.colour.set(finish[row]!).multiplyScalar(.71 + .28 * Math.cos(mid + .6));
      b.face('lamp', [point(row,a), point(row,c), point(row+1,c), point(row+1,a)],
        [flat * Math.cos(mid), (r0 - r1) / d, flat * Math.sin(mid)]);
    }
  }
  b.tint('#edab67').cylinder('lamp', x, y + .127, z, .017, .022, 6);
  for (const spout of [false, true]) {
    const theta = spout ? .03 : -1.08;
    const u = hand * Math.cos(theta), v = Math.sin(theta);
    const rim = (outer: boolean, a: number): Vec3 => {
      const d = outer ? .158 : .056, r = outer ? (spout ? .014 : .019) : .029;
      const h = outer ? (spout ? .128 : .087) : .054;
      return [x + d*u - r*v*Math.cos(a), y + h + r*Math.sin(a), z + d*v + r*u*Math.cos(a)];
    };
    for (let k = 0; k < 5; k++) {
      const a = k * Math.PI * .4, c = a + Math.PI * .4, mid = (a + c) * .5;
      b.tint(Math.sin(mid) > 0 ? '#d6864c' : '#804132');
      b.face('lamp', [rim(false,a), rim(false,c), rim(true,c), rim(true,a)],
        [-v * Math.cos(mid), Math.sin(mid), u * Math.cos(mid)]);
    }
  }
}

/** A raised tea table between the sliders and the hand rail. Offset the seats
 * in depth to keep both faces readable on either bank of the street. */
export function supper(b: CityMeshBuilder, x: number, y: number, side: PeriodSide, seed: number, ceiling: number, shallow = false) {
  // Machiya have just 57 cm between their old inner rail and the new
  // balcony. Keep even the nearer guest's sleeve inside the top rail.
  const z = shallow ? -.708 : -.588, half = shallow ? .266 : .345;
  const stagger = side * ((shallow ? .043 : .073) + .011 * (seed % 4));
  // Through the open rail the driver can see the pedestal, raised tatami
  // platform and the closed ends of the two wooden benches.
  b.tint('#462938').box('metal', x - .875, x + .875, y, y + .211, z - half, z + half, 'bk');
  b.tint(IRON).box('metal', x - .12, x + .12, y + .204, y + .827, z - .115, z + .115, 'bkt');
  b.tint(CEDAR).box('metal', x - .48, x + .48, y + .82, y + .913, z - .274, z + .23, 'k');
  b.tint('#ce6a30').front('lamp', x - .48, x + .48, y + .871, y + .909, z - .28);
  for (const s of sides) {
    const seat = x + s * .577, at = z + s * stagger;
    const depth = shallow ? .186 : .227;
    b.tint(CEDAR).box('metal', seat - .226, seat + .226, y + .204, y + .692, at - depth, at + depth, 'bk');
    b.tint('#903733').front('lamp', seat - .226, seat + .226, y + .635, y + .695, at - depth - .004);
    const guest = (seed >>> 3) + (s > 0 ? 1 + seed % 3 : 0);
    diner(b, x + s * .544, y, at, -s, guest, (seed % 3) - 1 === s);
  }
  teapot(b, x, y + .914, z + .024, (seed % 3) === 0 ? 1 : -1);
  const bottom = y + Math.min(ceiling - .321, 1.724 + .043 * ((seed >>> 4) % 4));
  b.tint(IRON).box('metal', x - .013, x + .013, bottom + .27, y + ceiling, z - .013, z + .013, 'bt');
  b.colour.setRGB(2.59, .96 + .11 * ((seed >>> 8) % 5), .348);
  b.paperLight(PAPER_LIGHT.andon, () => b.box('lamp', x - .216, x + .216, bottom, bottom + .27, z - .171, z + .171, 't'));
  for (const h of [bottom, bottom + .27])
    b.tint('#83402b').box('metal', x - .228, x + .228, h - .014, h + .015, z - .181, z + .181, 'bt');
}

/** Low paper screens in the occupied bays. A bright, uninterrupted central
 * panel behind the actual diners avoids a second set of painted figures. */
export function diningScreen(b: CityMeshBuilder, a: number, c: number, bottom: number, top: number, z: number, seed: number) {
  const gain = .89 + .069 * ((seed >>> 12) % 6);
  b.colour.setRGB(gain, gain * (.305 + .041 * (seed % 4)), gain * .082);
  b.paperLight(PAPER_LIGHT.shoji, () => b.front('lamp', a, c, bottom, top, z));
}

/** The planter catches a strip of light on its lip. Flowers point down
 * and out over the railing so the petals read against the darker leaves. */
export function balconyPlanter(b: CityMeshBuilder, x: number, y: number, z: number, seed: number) {
  b.tint('#6d3630').box('metal', x - .6, x + .6, y, y + .174, z - .145, z + .145, 'k');
  b.tint('#c47c4a').front('lamp', x - .61, x + .61, y + .136, y + .178, z - .15);
  if (y > .12) for (const u of [x - .46, x + .46])
    b.tint(IRON).box('metal', u - .023, u + .023, y - .119, y + .18, z - .158, z + .02, 'bk');
  for (let i = 0; i < 3; i++) {
    const u = x + (i - 1) * .38, h = .38 + ((seed + 17 * i) % 5) * .049;
    b.plant(FLORA_KIND.bush, u, y + .153, z, 2.1 * i, h, .13, .303, .084, seed + i);
    const petals = (seed >>> (i + 1)) % 2 ? '#de6b42' : '#dca768';
    for (const side of sides) {
      const cx = u + side * .08, cy = y + h * (.81 + side * .084);
      for (let j = 0; j < 5; j++) {
        const angle = 1.257 * j + i, c = Math.cos(angle), s = Math.sin(angle);
        const petal = (r: number, w: number, d: number): Vec3 =>
          [cx + r * c - w * s, cy + r * s + w * c, z - .154 - d - .34 * (r * s + w * c)];
        b.tint(j % 2 ? petals : '#ae482c').face('lamp', [petal(0,0,0), petal(.041,-.029,.018),
          petal(.061,.007,.031), petal(.034,.027,.014)], [0, -.32, -.947]);
      }
    }
  }
}

/** Full-height dining bays, with a wash of transmitted light above the
 * sliding doors and an occupied table out on selected enclosed verandas. */
export function supperGallery(b: CityMeshBuilder, lot: PeriodLot, floor: number, y: number, bays: number): void {
  const w = lot.width, pitch = w / bays, corner = lot.typology === 'machiya';
  const depth = corner ? .98 : 1.15;
  for (let i = 0; i < bays; i++) {
    const mid = (i + .5) * pitch - w / 2, a = mid - pitch / 2, c = mid + pitch / 2;
    const seed = hashInts(lot.seed, floor, i, 39) >>> 0;
    const dining = corner ? (floor === 1 || i === 1) : (i + floor) % 3 === 1;
    if (dining) diningScreen(b, a + .03, c - .03, y + .12, y + 1.94, -.045, seed);
    else {
      const view = (['tea','banquet','curtain','lounge'] as const)[seed % 4]!;
      paintedFront(b, view, a + .03, c - .03, y + .12, y + 1.94, -.045, .93 + (seed % 7) * .06);
    }
    b.colour.setRGB(1.01, .357 + .04 * (seed % 7), .127);
    b.paperLight(PAPER_LIGHT.fanlight, () => b.front('lamp', a, c, y + 1.94, y + 2.33, -.055));
    b.tint(CEDAR);
    for (const x of [a, mid, c]) b.box('metal', x - .043, x + .043, y, y + 2.39, -.108, -.034, 'bkt');
    for (const h of [1.916, 2.303]) b.box('metal', a, c, y + h, y + h + .064, -.145, -.047, 'bkt');
    if (dining) supper(b, mid, y, lot.side, seed, corner ? 2.53 : 2.42);
    else if ((seed & 1) || corner) balconyPlanter(b, mid, y + .94, -depth, seed);
    // Set the outside posts well forward of the sliding doors. Seen from
    // the approach their gaps shift across the room as the driver passes.
    const x = c - .076;
    b.tint('#653b31').box('metal', x - .047, x + .047, y, y + 2.36, -depth, -depth + .11, 'bkt');
    b.tint('#be6434').side('lamp', x + .052, -depth, -depth + .046, y + .97, y + 2.28, 1);
    if (corner) {
      for (let j = 0; j < 9; j++) {
        const u = a + pitch * j / 9;
        b.tint(IRON).box('metal', u, u + .035, y + .012, y + .9, -depth + .02, -depth + .06, 'bkt');
        b.tint('#87432b').side('lamp', u + .038, -depth + .022, -depth + .039, y + .103, y + .8, 1);
      }
    }
  }
  if (corner) {
    b.tint(CEDAR).box('wall', -w / 2, w / 2, y - .097, y + .043, -depth, .01, 'k');
    b.tint(IRON).box('metal', -w / 2, w / 2, y + .846, y + .937, -depth, -depth + .097, 'b');
    b.tint('#513538').box('wall', -w / 2, w / 2, y + 2.32, y + 2.56, -.04, .013, 'kt');
    b.tint('#392733').box('metal', w / 2 - .088, w / 2, y, y + 2.44, -depth, .03, 'l');
    paintedFront(b, 'boards', -w / 2, w / 2, y + 2.31, y + 2.545, -.065);
    if (floor === 1) {
      b.sobaCounter?.(lot);
      balconyPlanter(b, w / 2 - .76, .03, -.62, 613);
      balconyPlanter(b, -w / 2 + .76, .03, -.62, 489);
      for (const s of sides) {
        const x = s * (w / 2 - .134);
        paintedFront(b, 'timber', x - .107, x + .107, .012, 2.847, -.158);
        b.tint('#b85f27').side('lamp', x + .111, -.158, -.12, .186, 2.64, 1);
      }
    }
    // A return runs round this exposed end, below both window seats.
    // The stepped sill and the little rafter ends catch the room light.
    const wall = w / 2;
    b.tint(CEDAR).box('metal', wall, wall + .846, y + .087, y + .192, .082, 5.274, 'l');
    b.tint('#453329').box('metal', wall + .81, wall + .888, y + .119, y + .218, .044, 5.31);
    b.colour.setRGB(.42,.143,.034);
    b.side('lamp', wall + .89, .063, 5.296, y + .191, y + .218, 1);
    for (let j = 0; j < 13; j++) {
      const u = .18 + .414 * j;
      b.tint('#824529').box('metal', wall, wall + .79, y - .024, y + .088, u - .055, u + .055, 'lt');
    }
    for (let i = 0; i < 2; i++) {
      const z = .16 + i * 2.58;
      // The end wall faces the starting grid. Keep the diners on one
      // floor only and stagger the two open rooms diagonally across it.
      if (i === floor - 1 && b.windowSeat?.(floor === 1 ? 'tsukimi' : 'tsubaki',
        w / 2 + .018, y + .214, z + 1.225, 2.45, 1)) continue;
      // The unextended bay has its own lower return and a short rail.
      b.tint(CEDAR).box('metal', wall + .06, wall + .36, y + 2.126, y + 2.233, z, z + 2.45);
      b.tint(IRON).box('metal', wall + .632, wall + .72, y + .578, y + .652, z, z + 2.45);
      b.colour.setRGB(.26,.098,.024);
      b.side('lamp', wall + .723, z, z + 2.45, y + .627, y + .643, 1);
      for (let j = 0; j <= 10; j++) {
        const u = z + .245 * j;
        b.tint('#4f2b23').box('metal', wall + .654, wall + .695, y + .2, y + .58, u - .024, u + .024, 'bt');
      }
      const screen = floor === 1 ? (i === 0 ? 'shoji' : 'curtain') : (i === 0 ? 'tea' : 'banquet');
      paintedSide(b, screen, w / 2 + .1, z, z + 2.45, y + .214, y + 2.13, 1);
    }
  }
  b.colour.setRGB(.372, .087, .018);
  b.front('lamp', -w / 2, w / 2, y + .901, y + .944, -depth - .01);
}
