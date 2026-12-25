import type { Color } from 'three';
import { WALL_PATTERN, type CityMeshBuilder, type Vec3 } from './geometry';
import { hashInts, type PeriodLot } from './layout';

type Crown = 'bow' | 'shoulders' | 'offset';
type Point = readonly [number, number];

/** A shop's upper wall was often rebuilt independently of the timber frame
 * behind it. Retain a higher proportion of tiled eaves on the older streets. */
export function kanbanStyle(lot: PeriodLot, traditional: boolean): Crown | undefined {
  if (lot.width < 4.6 || lot.storeys < 2 || lot.storeys > 4 || lot.clearance < 1.9 ||
      lot.character === 'gion' || (traditional && !lot.character)) return;
  const v = hashInts(lot.seed, 1986, 2901);
  if (v % 10 >= (traditional ? 4 : 7)) return;
  return (['bow', 'shoulders', 'offset'] as const)[(v >>> 8) % 3];
}

/** The curved and clipped parapets hide the ridge from the street. The
 * offset one rises above a single bay, at either end of the shop. */
function coping(style: Crown, half: number, rise: number, bays: number, right: boolean): Point[] {
  if (style === 'bow') {
    const arch: Point[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 5 - 1;
      arch.push([half * .82 * t, rise * (1 - t * t)]);
    }
    return [[-half, 0], ...arch, [half, 0]];
  }
  if (style === 'shoulders') return [[-half, 0], [-half * .8, 0], [-half * .61, rise * .74],
    [-half * .39, rise * .74], [0, rise], [half * .39, rise * .74], [half * .61, rise * .74],
    [half * .8, 0], [half, 0]];
  const shoulder = half * (2 / bays - 1);
  const profile: Point[] = [[-half, rise * .76], [-half + .14, rise], [shoulder - .19, rise],
    [shoulder + .045, .09], [half, 0]];
  return right ? profile.reverse().map(([x, y]) => [-x, y]) : profile;
}

export function kanbanFront(b: CityMeshBuilder, lot: PeriodLot, ground: number, storey: number,
  front: number, bays: number, style: Crown, copper: boolean): void {
  const v = hashInts(lot.seed, 1986, 2902), half = lot.width / 2, pitch = lot.width / bays;
  const height = (style === 'bow' ? .39 : .61) + (v % 31) * .014;
  const right = !!(v & 128), profile = coping(style, half, height, bays, right);
  const patina = copper || (v >>> 9) % 5 === 1;
  const sheet = patina ? (v & 4 ? '#4a7265' : '#426569') :
    ['#a58f74', '#917568', '#a8a496', '#9d6450', '#86796d'][(v >>> 4) % 5]!;
  const cap = patina ? '#294944' : v & 8 ? '#4c413a' : '#434c54';
  const edging = patina ? '#94a790' : '#c4b8a2';
  const pattern = b.pattern, sill = front - .31, crest = front + .11;
  b.pattern = patina ? WALL_PATTERN.seams : v & 16 ? WALL_PATTERN.tile : WALL_PATTERN.plain;
  for (let i = 1; i < profile.length; i++) {
    const [x0, l] = profile[i - 1]!, [x1, r] = profile[i]!;
    const y0 = crest + l, y1 = crest + r, dx = x1 - x0, dy = r - l, len = Math.hypot(dx, dy);
    const strip = (z: number, low0: number, low1: number, high0: number, high1: number): Vec3[] =>
      [[x0, low0, z], [x1, low1, z], [x1, high1, z], [x0, high0, z]];
    b.tint(sheet).face('wall', strip(-.209, sill, sill, y0, y1), [0, 0, -1]);
    b.face('wall', strip(.18, sill, sill, y0, y1), [0, 0, 1]);
    // Folded coping with a narrow light-catching bevel over the drip.
    b.tint(cap).face('metal', [[x0, y0, -.302], [x1, y1, -.302], [x1, y1, .18], [x0, y0, .18]], [-dy / len, dx / len, 0]);
    b.face('metal', strip(-.302, y0 - .105, y1 - .105, y0, y1), [0, 0, -1]);
    b.face('metal', [[x0, y0 - .105, -.302], [x1, y1 - .105, -.302],
      [x1, y1 - .105, -.209], [x0, y0 - .105, -.209]], [dy / len, -dx / len, 0]);
    b.tint(edging).face('metal', strip(-.31, y0 - .046, y1 - .046, y0 - .011, y1 - .011), [0, 0, -1]);
  }
  for (const side of [-1, 1] as const) {
    const y = crest + profile[side < 0 ? 0 : profile.length - 1]![1];
    b.tint(sheet).side('wall', side * half, -.209, .18, sill, y, side);
    b.tint(cap).side('metal', side * half, -.302, -.209, y - .105, y, side);
  }
  b.tint(cap).box('metal', -half, half, sill - .078, sill, -.347, .18, '');
  if (lot.row === 1) {
    // Pilasters are keyed to the original window jambs. Double the
    // vertical ribs of the projecting bay, pair sashes on wider fronts.
    for (let i = 0; i <= bays; i++) {
      const bold = style === 'offset' && (right ? bays - i : i) < 2;
      if (!bold && i > 0 && i < bays && (i + (v >>> 3)) % 2 === 0) continue;
      const x = (i - bays / 2) * pitch + (i === 0 ? .113 : i === bays ? -.113 : 0);
      const foot = ground + .395, out = bold ? -.393 : -.319;
      b.tint(sheet).box('wall', x - .111, x + .111, foot, sill, out, -.001, 'kt');
      b.tint(cap).box('metal', x - .139, x + .139, sill - .242, sill, out - .041, -.14, 'k');
      b.tint(edging).front('metal', x - .14, x + .14, sill - .231, sill - .189, out - .053);
      for (const dx of bold ? [-.067, .067] : [0])
        b.tint(cap).box('metal', x + dx - .022, x + dx + .022, foot, sill - .24, out - .033, out, 'tk');
    }
    if (style === 'offset') {
      // Horizontal pressed-metal ribs above the taller window.
      const a = right ? half - pitch + .32 : -half + .32;
      for (let i = 0; i < 3; i++) {
        const y = crest + .08 + .128 * i;
        b.tint(edging).box('metal', a, a + pitch - .64, y, y + .047, -.274, -.204, 'k');
      }
    }
    for (let floor = 1; floor < lot.storeys; floor++) {
      const base = ground + (floor - 1) * storey;
      for (let i = 0; i < bays; i++) {
        const a = (i - bays / 2) * pitch;
        const inset = style === 'bow' ? .32 : .12;
        b.tint(sheet).box('wall', a + inset, a + pitch - inset, base + 2.272, base + 2.46, -.295, 0, 'k');
        b.tint(edging).box('metal', a + inset, a + pitch - inset, base + 2.257, base + 2.3, -.356, 0, 'k');
      }
    }
  }
  b.pattern = pattern;
}

/** A rounded plaster mushiko-mado surrounds the existing grille. The
 * moulding flares to a rectangular patch over the four corners of the
 * opening. The rolled inside edge returns to the faces of the slats. */
export function mushikoRim(b: CityMeshBuilder, left: number, right: number, bottom: number, top: number, plaster: Color): void {
  const x = (left + right) / 2, y = (bottom + top) / 2, rx = (right - left) / 2, ry = (top - bottom) / 2;
  const section = (angle: number): Vec3[] => {
    const u = Math.cos(angle), v = Math.sin(angle), scale = Math.max(Math.abs(u), Math.abs(v));
    return [[x + (rx + .09) * u / scale, y + (ry + .09) * v / scale, -.026],
      [x + (rx + .015) * u, y + (ry + .025) * v, -.026],
      [x + (rx - .036) * u, y + (ry - .016) * v, -.089],
      [x + (rx - .075) * u, y + (ry - .052) * v, -.01]];
  };
  let a = section(0);
  for (let i = 1; i <= 24; i++) {
    const c = section(i * Math.PI / 12);
    for (let k = 0; k < 3; k++) {
      const [x0, y0, z0] = a[k]!, dx = c[k]![0] - x0, dy = c[k]![1] - y0;
      const dz = a[k + 1]![2] - z0, nx = -dy * dz, ny = dx * dz;
      const nz = dy * (a[k + 1]![0] - x0) - dx * (a[k + 1]![1] - y0), len = Math.hypot(nx, ny, nz);
      b.colour.copy(plaster).multiplyScalar(k === 2 ? .74 : 1);
      b.face('metal', [a[k]!, c[k]!, c[k + 1]!, a[k + 1]!], [nx / len, ny / len, nz / len]);
    }
    a = c;
  }
}

/** Sode-udatsu, plastered party walls brought forward under the eaves.
 * Their tapered feet clear the lower roof. */
export function wingWalls(b: CityMeshBuilder, lot: PeriodLot, plaster: Color, eave: number): void {
  const reach = .63 + (hashInts(lot.seed, 2904) % 25) * .01;
  for (const s of [-1, 1] as const) {
    const x = s * (lot.width / 2 - .121);
    for (const side of [-1, 1] as const) {
      const a = x + side * .115, z = -reach;
      b.tint(plaster).face('metal', [[a, 3.36, 0], [a, 3.83, z], [a, eave, z], [a, eave, 0]], [side, 0, 0]);
      const u = a + side * .012, v = z * .53;
      b.tint('#55504a').face('metal', [[u, 4.64, v], [u, 4.4, v - .185], [u, 4.16, v], [u, 4.4, v + .185]], [side, 0, 0]);
      b.tint(plaster).face('metal', [[u + side * .012, 4.54, v], [u + side * .012, 4.4, v - .118],
        [u + side * .012, 4.26, v], [u + side * .012, 4.4, v + .118]], [side, 0, 0]);
    }
    b.tint(plaster).front('metal', x - .115, x + .115, 3.83, eave, -reach);
    const len = Math.hypot(reach, .47);
    b.tint('#564337').face('metal', [[x - .115, 3.36, 0], [x + .115, 3.36, 0],
      [x + .115, 3.83, -reach], [x - .115, 3.83, -reach]], [0, -reach / len, -.47 / len]);
    b.box('metal', x - .136, x + .136, eave - .14, eave + .028, -reach - .098, 0, 'k');
    b.box('metal', x - .128, x + .128, 3.814, 3.899, -reach - .041, -reach + .061, 'k');
  }
}

/** A bank of aluminium sunshades. Keep the blade signs at the ends,
 * window lettering below and the last office floor clear. The slats are
 * open from below, with narrow folded noses and an arm at every support. */
export function sunshades(b: CityMeshBuilder, lot: PeriodLot, floors: readonly number[], head: number, office: boolean): void {
  const v = hashInts(lot.seed, 1986, 2905);
  const rooms = floors.length - (office ? 2 : 1);
  if (rooms < 1 || lot.width < 5.4 || v % 10 >= (office ? 5 : 4)) return;
  const count = Math.min(rooms, 1 + ((v >>> 5) % 3));
  const start = (v >>> 8) % Math.min(3, rooms - count + 1);
  const margin = office ? .91 : 1.36, space = lot.width - 2 * margin;
  const length = space * (v & 16 && space > 5 ? .61 : 1);
  const x0 = v & 1 ? -space / 2 : space / 2 - length, x1 = x0 + length;
  const shade = ['#887661', '#7e9394', '#797677', '#867062'][(v >>> 11) % 4]!;
  const nose = v & 2 ? '#bbb3a3' : '#a4afb1', supports = Math.ceil(length / 2.15);
  const blades = head > 2.5 ? 4 : 3;
  for (let floor = start; floor < start + count; floor++) {
    const y = Math.min(floors[floor]! + head, floors[floor + 1]! - .2) - .06;
    for (let i = 0; i <= supports; i++) {
      const x = x0 + .095 + (length - .19) * i / supports;
      b.tint('#474445').box('metal', x - .027, x + .027, y - .025, y + .037, -.584, 0, 'k');
      b.box('metal', x - .018, x + .018, y - (blades - 1) * .113 - .044, y, -.516, -.469, 't');
    }
    for (let i = 0; i < blades; i++) {
      const base = y - i * .113;
      const slat: Vec3[] = [[x0, base, -.551], [x1, base, -.551], [x1, base + .063, -.188], [x0, base + .063, -.188]];
      b.tint(shade).face('metal', slat, [0, .985, -.171]);
      b.tint('#524d49').face('metal', slat, [0, -.985, .171]);
      b.tint(nose).front('metal', x0, x1, base - .037, base, -.551);
    }
  }
}

/** One rain shutter drawn out of its case. The interlocking folds run
 * horizontally between two stiles in the original pair of tracks. */
export function amado(b: CityMeshBuilder, lot: PeriodLot, centre: number, span: number, end: number, y0: number, y1: number): void {
  const v = hashInts(lot.seed, 1986, 2906);
  if (v % 5 === 0 || (centre < 0) !== !!(v & 8)) return;
  const edge = end - span * (.31 + ((v >>> 4) % 46) * .01);
  const metal = v & 4 ? '#786556' : '#626965';
  b.tint(metal).box('metal', edge, end, y0, y1, -.078, -.036, 'btk');
  for (let i = 1; i < 9; i++) {
    const y = y0 + (y1 - y0) * i / 9;
    b.tint('#383637').front('metal', edge, end, y, y + .02, -.088);
    b.tint('#a6947f').flat('metal', edge, end, -.092, -.078, y + .024);
  }
  for (const x of [edge, end - .038]) b.tint('#413731').box('metal', x, x + .038, y0, y1, -.102, -.07, 'bkt');
  b.tint('#aea497').box('metal', edge + .054, edge + .081, y0 + .24, y0 + .392, -.121, -.071, 'k');
}

/** Snow stops above the doors of the mountain hamlet. A continuous
 * angle on one roof, individual catches on the other. Follow the roof
 * surface between the dropped eave and the ridge. */
export function snowStops(b: CityMeshBuilder, lot: PeriodLot, h: number, rise: number, overhang: number): void {
  const run = lot.depth / 2 + overhang, drop = rise * overhang / run, slope = (rise + drop) / run;
  const half = lot.width / 2, rail = !!(lot.seed & 1), n = Math.ceil(lot.width / (rail ? 1.06 : .76));
  const z = rail ? .26 : .12, y = h - drop + (z + overhang) * slope;
  for (let i = 0; i <= n; i++) {
    const x = half * (2 * i / n - 1);
    const dz = rail ? 0 : .37 * (i % 2), base = y + dz * slope, front = z + dz;
    b.tint('#3f3937').box('metal', x - .038, x + .038, base - .058, base + .135, front, front + .18, 'b');
    if (!rail) b.tint('#67493e').box('metal', x - .139, x + .139, base + .019, base + .15, front - .031, front + .013, '');
  }
  if (rail) {
    b.tint('#625955').box('metal', -half - .091, half + .091, y + .06, y + .183, z - .069, z + .008, '');
    b.tint('#a29986').box('metal', -half - .091, half + .091, y + .178, y + .198, z - .074, z + .057, '');
  }
}
