import { PAPER_LIGHT, type CityMeshBuilder, type Vec3 } from './geometry';
import { paperLamp } from './town-eaves';

const OAK = '#a35d39', CEDAR = '#c27946', DEEP = '#512f2b', IRON = '#302934';
const TILE = '#454355', EDGE = '#79788a', GILT = '#e1b266';
const sides = [-1, 1] as const;

// Widths and lantern arrangements are estimates for the view from Horikawa.
// Local Z runs from the lowest step on the street to the paths in the court.
const GOEI = { centre: 8, outer: 9.25, inner: 3.35, row: 3.5, base: 10.5, steps: 6, eave: 9.24, span: 15, depth: 7.25, hip: 3.25, rise: 5.96 };
const AMIDA = { centre: 7, outer: 7.6, inner: 2.7, row: 3.06, base: 8.66, steps: 5, eave: 7.7, span: 11.1, depth: 6.24, hip: 0, rise: 4.4 };
type Gate = typeof GOEI;

/** A hipped lower sweep on the larger roof. The ends facing the approach
 * close into gables with pale plaster in shadow behind the trusses. */
function roof(b: CityMeshBuilder, g: Gate) {
  const { centre, eave, rise, span, depth, hip } = g;
  const run = depth - hip, half = span - hip, spring = hip / depth;
  const height = (t: number) => eave + rise * t * (.32 + .68 * t);
  const lift = (t: number) => (hip ? 1.27 : .81) * (1 - .65 * t);
  const layers = hip ? [0, spring / 2, spring, (1 + spring) / 2, 1] : [0, .25, .55, .8, 1];
  const peak = height(1);
  for (const side of sides) {
    const out: Vec3 = [0, 0, side];
    const tile = (u: number, t: number, dy = 0): Vec3 => [u * (span - Math.min(t * depth, hip)), height(t) + lift(t) * u ** 8 + dy, centre + side * depth * (1 - t)];
    const n = side < 0 ? 15 : 7;
    for (let i = -n; i < n; i++) {
      const a = i / n, c = (i + 1) / n;
      for (let j = 0; j < layers.length - 1; j++) {
        const t = layers[j], v = layers[j + 1];
        const slope = rise * (.32 + .68 * (t + v)) / depth, k = 1 / Math.hypot(1, slope);
        b.tint(i % 2 ? TILE : '#504e5d').face('roof', [tile(a, t), tile(c, t), tile(c, v), tile(a, v)], [0, k, side * slope * k]);
      }
      // A dark lining and thin strip of reflected light below the ceramic lip.
      b.tint(DEEP).face('wall', [tile(a, 0, -.54), tile(c, 0, -.54), tile(c, .54, -.54), tile(a, .54, -.54)], [0, -1, 0]);
      b.tint(EDGE).face('roof', [tile(a, 0), tile(c, 0), tile(c, 0, -.21), tile(a, 0, -.21)], out);
      b.tint(OAK).face('floodlit', [tile(a, 0, -.21), tile(c, 0, -.21), tile(c, 0, -.47), tile(a, 0, -.47)], out);
      b.colour.setRGB(.18, .063, .017);
      b.face('lamp', [tile(a, 0, -.47), tile(c, 0, -.47), tile(c, 0, -.54), tile(a, 0, -.54)], out);
    }
    // A doubled roll of tiles follows each diagonal hip.
    if (hip) for (const x of sides) for (const t of [0, spring / 2]) {
      const v = t + spring / 2;
      b.tint(EDGE).face('roof', [tile(x, t, .16), tile(x * .981, t), tile(x * .981, v), tile(x, v, .16)], out);
    }
    const end: Vec3 = [side, 0, 0];
    if (hip) {
      const fold = (u: number, t: number, dy = 0): Vec3 => [side * (span - t * depth), height(t) + lift(t) * u ** 4 + dy, centre + u * depth * (1 - t)];
      for (let i = -6; i < 6; i++) {
        const a = i / 6, c = (i + 1) / 6;
        for (const t of [0, spring / 2]) {
          const v = t + spring / 2, slope = rise * (.32 + .68 * (t + v)) / depth, k = 1 / Math.hypot(1, slope);
          b.tint(i % 2 ? TILE : '#504e5d').face('roof', [fold(a, t), fold(c, t), fold(c, v), fold(a, v)], [side * slope * k, k, 0]);
          b.tint(DEEP).face('wall', [fold(a, t, -.54), fold(c, t, -.54), fold(c, v, -.54), fold(a, v, -.54)], [0, -1, 0]);
        }
        b.tint(EDGE).face('roof', [fold(a, 0), fold(c, 0), fold(c, 0, -.21), fold(a, 0, -.21)], end);
        b.tint(OAK).face('floodlit', [fold(a, 0, -.21), fold(c, 0, -.21), fold(c, 0, -.54), fold(a, 0, -.54)], end);
      }
    }
    // The bargeboards follow the same sweep as the tiles above them.
    // Carry the highlights around both ends where they read down the avenue.
    const x = side * half, sill = height(spring) - .38;
    for (const d of sides) {
      const point = (t: number, dy: number, inset = 0): Vec3 => [x - side * inset, height(t) + lift(t) + dy, centre + d * depth * (1 - t)];
      for (let j = hip ? 2 : 0; j < layers.length - 1; j++) {
        const t = layers[j], v = layers[j + 1];
        const foot = (u: number): Vec3 => [x - side * .13, sill, centre + d * depth * (1 - u)];
        b.tint('#d6b890').face('floodlit', [foot(t), foot(v), point(v, -.28, .13), point(t, -.28, .13)], end);
        b.tint(TILE).face('roof', [point(t, .04), point(v, .04), point(v, -.24), point(t, -.24)], end);
        b.tint(DEEP).face('floodlit', [point(t, -.24), point(v, -.24), point(v, -.57), point(t, -.57)], end);
        b.colour.setRGB(.32, .135, .046);
        b.face('lamp', [point(t, -.57), point(v, -.57), point(v, -.65), point(t, -.65)], end);
      }
      const u = centre + d * run * .45;
      b.tint(OAK).box('floodlit', x - .11, x + .11, sill, height(spring + .55 * (1 - spring)) - .24, u - .12, u + .12, 'bt');
      const corner = side * span, z = centre + d * depth, y = eave + lift(0);
      b.tint(TILE).box('roof', corner - .18, corner + .18, y - .22, y + .42, z - .16, z + .16);
      b.tint(GILT).box('metal', corner - .19, corner + .19, y + .18, y + .26, z - .17, z + .17, 'bt');
    }
    b.tint(OAK).box('floodlit', x - .16, x + .16, sill - .21, sill + .27, centre - run, centre + run);
    b.tint(DEEP).box('wall', x - .14, x + .14, sill, peak, centre - .22, centre + .22, 'bt');
    b.tint(GILT).box('floodlit', x - .18, x + .18, sill + .38, sill + .57, centre - .49, centre + .49);
    b.tint(TILE).box('roof', x - .21, x + .21, peak - .29, peak + 1.06, centre - .49, centre + .49);
    b.tint(EDGE).box('roof', x - .24, x + .24, peak + .98, peak + 1.15, centre - .55, centre + .55);
  }
  b.tint(TILE).box('roof', -half, half, peak - .11, peak + .46, centre - .32, centre + .32);
  b.tint(EDGE).box('roof', -half, half, peak + .46, peak + .58, centre - .39, centre + .39);
  // Close the core below the overhang where the hip meets the sill.
  b.tint(DEEP).box('wall', -half + .09, half - .09, eave - .71, height(spring) - .14, centre - run, centre + run, '');
}

function platform(b: CityMeshBuilder, g: Gate) {
  const { centre, steps, base } = g, floor = steps * .16, depth = steps * .42;
  b.tint('#938678').box('granite', -base, base, -.47, floor, depth, 2 * centre - depth);
  for (const side of sides) {
    for (let i = 0; i < steps; i++) {
      const z = centre + side * (centre - .42 * i - .21), y = .16 * (i + 1);
      b.tint(i % 2 ? '#afa495' : '#9e9485').box('granite', -base, base, -.44, y, Math.max(.016, z - .21), z + .21, side < 0 ? 'bk' : 'bf');
      if (side < 0) b.tint('#d6b99a').front('stone', -base, base, y - .038, y, Math.max(0, z - .225));
    }
  }
}

function pillars(b: CityMeshBuilder, g: Gate) {
  const { outer, inner, centre, row, eave } = g;
  const floor = g.steps * .16, r = g.hip ? .53 : .445, head = eave - 3.03;
  for (const x of [-outer, -inner, inner, outer]) {
    for (const z of [centre - row, centre, centre + row]) {
      b.tint('#c9baa4').cylinder('granite', x, floor, z, r + .18, .29, 8);
      b.tint(IRON).cylinder('metal', x, floor + .29, z, r + .06, .67, 8, false);
      b.tint(GILT).cylinder('floodlit', x, floor + .89, z, r + .078, .1, 8, false);
      b.tint(OAK).cylinder('floodlit', x, floor + .99, z, r, head - floor - .48, 10, false);
    }
    b.tint(DEEP).box('wall', x - .29, x + .29, head + .37, head + 1, centre - row - 1.31, centre + row + 1.31, '');
    // Interlocking cantilevers project from the front and rear column heads.
    // The central arms have small gilt caps under the deep eaves.
    for (const side of sides) for (let i = 0; i < 3; i++) {
      const z = centre + side * (row + i * .77), y = head + .81 + i * .54, w = .92 + .48 * i;
      b.tint(i === 1 ? OAK : CEDAR).box('floodlit', x - w, x + w, y, y + .31, z - .33, z + .33, '');
      b.tint(DEEP).box('wall', x - .31, x + .31, y + .3, y + .57, z - .96, z + .96, '');
      if (side < 0) {
        b.tint(GILT).front('floodlit', x - .24, x + .24, y + .31, y + .52, z - .975);
        for (const tip of sides) {
          const end = x + tip * (w - .28);
          b.tint(IRON).box('metal', end - .24, end + .24, y + .31, y + .54, z - .34, z + .34, 'bt');
        }
      }
    }
  }
  for (const side of sides) {
    const z = centre + side * row;
    b.tint(OAK).box('floodlit', -outer - .97, outer + .97, head, head + .58, z - .48, z + .48, '');
    b.tint(DEEP).box('wall', -outer - 1.4, outer + 1.4, head + .58, head + .94, z - .55, z + .55, '');
    b.tint(OAK).box('floodlit', -outer - 2.23, outer + 2.23, eave - .91, eave - .44, z - 1.8, z + 1.8, '');
    const x = side * (outer + 1.27);
    b.tint(CEDAR).box('floodlit', x - .3, x + .3, head + 1.83, head + 2.29, centre - row - 2.64, centre + row + 2.64, '');
  }
}

/** Slatted panels sit well behind the front columns. The door leaves
 * fold back against the jambs to leave the court visible. */
function screens(b: CityMeshBuilder, g: Gate) {
  const { centre, outer, inner, row, eave } = g, floor = g.steps * .16;
  const head = eave - 3.03, sill = floor + 1.06;
  for (const side of sides) {
    const lo = side < 0 ? -outer : inner, hi = side < 0 ? -inner : outer;
    b.tint(DEEP).box('wall', lo, hi, floor, sill, centre - .12, centre + .12);
    b.colour.setRGB(.46, .143, .034);
    b.paperLight(PAPER_LIGHT.shoji, () => b.front('lamp', lo, hi, sill, head, centre));
    for (let i = 1; i < 13; i++) {
      const x2 = lo + (hi - lo) * i / 13;
      b.tint(i % 3 ? OAK : DEEP).box('floodlit', x2 - .087, x2 + .087, sill, head, centre - .19, centre + .04, 'bkt');
    }
    for (const y of [sill - .13, head - .31, head - .75]) {
      b.tint(OAK).box('floodlit', lo, hi, y, y + .19, centre - .32, centre - .16, 'k');
    }
    const x = side * (inner - .26);
    b.tint(OAK).box('floodlit', x - .16, x + .16, floor + .1, head, centre - row + .26, centre, '');
    for (const y of [floor + .57, head - 1.93, head - .45]) {
      b.tint(IRON).box('metal', x - .18, x + .18, y, y + .21, centre - row + .23, centre);
      b.tint(GILT).box('metal', x - .19, x + .19, y + .025, y + .179, centre - row + .58, centre - row + .78);
    }
  }
  b.tint(DEEP).box('wall', -outer, outer, head, eave - .61, centre - .39, centre + .39, '');
}

/** Gilded wreath on a lacquer panel. The pendant blossoms read as a
 * falling spray even when the street angle compresses the carving. */
function wreath(b: CityMeshBuilder, y: number, z: number, r: number) {
  b.tint(IRON).box('wall', -r * 1.28, r * 1.28, y - r * 1.29, y + r * 1.29, z + .027, z + .46, '');
  b.colour.setRGB(.55, .271, .052);
  for (const side of sides) {
    const x = r * side * 1.25;
    b.front('lamp', x - .035, x + .035, y - r * 1.29, y + r * 1.29, z);
    const h = y + r * side * 1.25;
    b.front('lamp', -r * 1.26, r * 1.26, h - .035, h + .035, z);
    for (let i = 0; i < 12; i++) {
      const point = (j: number, k: number): Vec3 => [side * r * k * Math.sin(Math.PI * j / 12), y + r * k * Math.cos(Math.PI * j / 12), z];
      b.face('lamp', [point(i, 1), point(i + 1, 1), point(i + 1, .86), point(i, .86)], [0, 0, -1]);
    }
    for (let i = 0; i < 5; i++) {
      const u = side * r * (.39 - .05 * i), h = y + r * (.53 - .27 * i), w = r * (.27 - .037 * i);
      b.face('lamp', [[u - w, h, z], [u, h + w * .64, z], [u + w, h, z], [u, h - w, z]], [0, 0, -1]);
    }
  }
}

/** Chōchin over the flanking bays and a pair of square hanging lanterns
 * facing along the street, visible before the central doorway. */
function lintel(b: CityMeshBuilder, g: Gate) {
  const { outer, inner, centre, row, eave } = g, head = eave - 3.03;
  const front = centre - row - .48;
  b.tint(DEEP).box('wall', -inner, inner, head + .7, head + 2.16, front - .21, front + .65, '');
  for (let i = -5; i <= 5; i++) {
    const x = i * inner / 6;
    b.tint(CEDAR).box('floodlit', x - .076, x + .076, head + .8, head + 2.13, front - .34, front - .19, 'bt');
  }
  for (const y of [head + .14, head + .49]) {
    b.colour.setRGB(.29, .12, .034);
    b.front('lamp', -outer - .91, outer + .91, y, y + .057, front - .022);
  }
  wreath(b, head + 1.2, front - .48, g.hip ? .85 : .69);
  const size = g.hip ? 1.87 : 1.44;
  for (const side of sides) {
    const x = side * (inner + outer) / 2;
    paperLamp(b, x, head, front + .12, false, size);
    b.beacon(x, head - .54 * size, front + .12, 1.58, .72, .19, size * .49);
    const u = side * (outer + 1.27), z = centre - row * .62, top = head + 1.83;
    b.tint(IRON).cylinder('metal', u, head, z, .048, top - head, 5, false);
    const h = head - .61;
    b.tint(IRON).box('metal', u - .53, u + .53, head - .08, head + .12, z - .53, z + .53);
    b.tint(GILT).box('metal', u - .42, u + .42, h - .66, h - .54, z - .42, z + .42);
    b.colour.setRGB(1.44, .638, .189);
    b.paperLight(PAPER_LIGHT.andon, () => b.box('lamp', u - .345, u + .345, h - .54, head - .08, z - .345, z + .345, 'bt'));
    for (const s of sides) for (const d of sides) {
      const a = u + s * .35, c = z + d * .35;
      b.tint(DEEP).box('wall', a - .04, a + .04, h - .54, head - .08, c - .04, c + .04, 'bt');
    }
    b.beacon(u, h, z, 1.26, .55, .13, .65);
  }
}

/** Nishi Honganji's two timber gates. The Goei-dō-mon has a broad hip
 * below its gables and the lower Amida-dō-mon a full gable end. */
export function nishiGate(b: CityMeshBuilder, small = false): void {
  const g = small ? AMIDA : GOEI;
  platform(b, g);
  pillars(b, g);
  screens(b, g);
  lintel(b, g);
  roof(b, g);
}
