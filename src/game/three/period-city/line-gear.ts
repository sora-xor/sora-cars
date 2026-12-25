import { photoCourse } from '../real/photo-course';
import type { CityMeshBuilder, Vec3 } from './geometry';

const steel = '#746f66', zinc = '#a49b87', iron = '#494746', rubber = '#2e2b2c';
const porcelain = '#e4e4cd', shadow = '#858f87';
const sides = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)] as const);

/** An open skirt. Reverse the slope for the underside of the porcelain.
 * Facing the car from below, that return catches a little road light. */
function skirt(b: CityMeshBuilder, x: number, y: number, h: number, lower: number, upper: number): void {
  const slope = (lower - upper) / h, scale = 1 / Math.hypot(1, slope);
  for (let i = 0; i < sides.length; i++) {
    const [a, c] = sides[i], [d, f] = sides[(i + 1) % sides.length];
    const n = scale / Math.hypot(a + d, c + f);
    b.face('metal', [
      [x + a * lower, y, c * lower], [x + d * lower, y, f * lower],
      [x + d * upper, y + h, f * upper], [x + a * upper, y + h, c * upper],
    ], [(a + d) * n, slope * scale, (c + f) * n]);
  }
}

function saddle(b: CityMeshBuilder, x: number, y: number, r: number): void {
  b.tint(zinc).cylinder('metal', x, y - .024, 0, r, .048, 8, false);
  // Flat ears of a band clamp and the exposed end of its through-bolt.
  b.tint(iron).box('metal', x - .042, x + .042, y - .038, y + .038, -r - .013, r + .013, '');
  for (const side of [-1, 1] as const)
    b.tint('#c7bca8').front('metal', x - .017, x + .017, y - .017, y + .017, side * (r + .015), side);
}

/** Pressed diagonal braces, with the web facing along the street. */
function brace(b: CityMeshBuilder, x: number, sign: number): void {
  const end = x + .64 * sign;
  const corner = (z: number, dy: number): Vec3[] =>
    [[x + sign * .114, 7.824 + dy, z], [end, 8.324 + dy, z]];
  b.tint(steel);
  for (const z of [-.033, .033]) {
    b.face('metal', [...corner(z, -.035), ...corner(z, .035).reverse()], [0, 0, Math.sign(z)]);
  }
  for (const dy of [-.035, .035]) {
    const v = Math.sign(dy) / Math.SQRT2;
    b.face('metal', [...corner(-.033, dy), ...corner(.033, dy).reverse()], [-v * sign, v, 0]);
  }
}

/** The lower service cable never sits in the middle of the crossarm.
 * Its route offset is fixed in the street frame, even when the cast
 * transformer model turns around to keep its tank on the road side. */
function cableClamp(b: CityMeshBuilder, x: number, y: number, dx: number): void {
  const end = x + dx;
  b.tint(steel).box('metal', Math.min(x, end), Math.max(x, end), y - .084, y - .036, -.048, .048, '');
  b.tint(zinc).box('metal', end - .053, end + .053, y - .045, y + .047, -.097, .097, '');
  for (const side of [-1, 1] as const)
    b.tint(rubber).front('metal', end - .039, end + .039, y - .032, y + .032, side * .099, side);
}

/** A black rubber scuff guard and two amber tapes, tied off with steel.
 * The reflective turns follow the cylinder, with the chevron facing traffic. */
function sleeve(b: CityMeshBuilder, x: number): void {
  b.tint(rubber).cylinder('metal', x, .36, 0, .178, 1.15, 12);
  b.tint('#cb902e');
  for (const base of [.61, 1.035]) {
    const at = (index: number, lift: number): Vec3 => {
      const a = index * Math.PI / 6;
      return [x + .182 * Math.cos(a), base + lift - .117 * Math.cos(2 * a), .182 * Math.sin(a)];
    };
    for (let i = 0; i < 12; i++) {
      const angle = (i + .5) * Math.PI / 6;
      b.face('metal', [at(i, 0), at(i + 1, 0), at(i + 1, .173), at(i, .173)], [Math.cos(angle), 0, Math.sin(angle)]);
    }
  }
  for (const h of [.36, 1.48]) b.tint(zinc).cylinder('metal', x, h, 0, .186, .032, 12, false);
}

// The top strip is a registration colour. Below it, a two-digit block
// number is stencilled in soft white on both faces of the enamel.
const NUMERALS = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
function plate(b: CityMeshBuilder, x: number, seed: number): void {
  const number = 10 + (seed >>> 6) % 90;
  for (const y of [2.012, 2.334]) b.tint(steel).cylinder('metal', x, y, 0, .166, .038, 8, false);
  for (const face of [-1, 1] as const) {
    const z = face * .171;
    b.tint('#25465b').box('metal', x - .112, x + .112, 1.976, 2.402, z - .018, z + .018, '');
    b.tint(seed & 4 ? '#cbc3a4' : '#cf7c4b').front('metal', x - .096, x + .096, 2.298, 2.367, z + .02 * face, face);
    b.tint('#e6dcc1');
    for (const sign of [-1, 1]) {
      const code = NUMERALS[sign === -1 ? Math.floor(number / 10) : number % 10];
      const centre = x + face * sign * .047;
      for (const [bit, y] of [[0, 2.246], [6, 2.159], [3, 2.072]]) {
        if (code & (1 << bit)) b.front('metal', centre - .037, centre + .037, y - .009, y + .009, z + .02 * face, face);
      }
      for (const [bit, dx, y] of [[1, .028, 2.168], [2, .028, 2.081], [4, -.028, 2.081], [5, -.028, 2.168]]) {
        const px = centre + face * dx;
        if (code & (1 << bit)) b.front('metal', px - .009, px + .009, y, y + .069, z + .02 * face, face);
      }
    }
  }
}

/** The ordinary distribution pole uses the same wire anchors as the
 * transformer variant. Keep these in the existing metal and stone batches. */
export function lineGear(b: CityMeshBuilder, x: number, seed: number, transformer: boolean, autumn: boolean): void {
  if (!transformer) {
    // Poles are spun in a steel mould: smooth, with no joints. The stone's rubble courses made this one a stack of blocks,
    // plain to see where a photographed course passes four metres from it.
    if (photoCourse.value > .5) b.tint(seed & 1 ? '#827d72' : '#7c7a75').cylinder('wall', x, 0, 0, .15, 9.4, 16, false);
    else b.tint(seed & 1 ? '#928c7f' : '#8c8983').cylinder('stone', x, 0, 0, .15, 9.4, 10, false);
    b.tint('#69625a').cylinder('stone', x, 0, 0, .186, .34, 10);
    if (seed & 2) sleeve(b, x);
    plate(b, x, seed);
    // The hot-dipped channel has a narrow bright upper flange.
    b.tint(steel).box('metal', x - .807, x + .807, 8.318, 8.429, -.059, .059, '');
    b.tint(zinc).box('metal', x - .821, x + .821, 8.429, 8.453, -.078, .078, '');
    for (const sign of [-1, 1]) {
      brace(b, x, sign);
      const pin = x + sign * .6;
      b.tint(iron).cylinder('metal', pin, 8.453, 0, .036, .213, 6);
      for (const face of [-1, 1] as const)
        b.tint('#b9af9e').front('metal', pin - .03, pin + .03, 8.348, 8.401, face * .061, face);
      for (const y of [8.478, 8.553]) {
        b.tint(shadow); skirt(b, pin, y, .021, .037, .099);
        b.tint(porcelain); skirt(b, pin, y + .021, .045, .099, .046);
      }
      b.tint('#c6d3ca').cylinder('metal', pin, 8.632, 0, .055, .035, 8);
    }
    b.tint(steel).cylinder('metal', x, 9.36, 0, .159, .054, 10);
    for (const h of [6.842, 7.754, 8.386, 8.62]) saddle(b, x, h, .171);
    if (autumn) for (const h of [5.04, 5.54]) saddle(b, x, h, .171);
  } else {
    // The cast aluminium tank already has ribs, service loops and a pair
    // of collars. Fit the missing zinc closures to its stock clamp bands.
    for (const h of [4.499, 5.129, 5.589, 6.359, 6.919]) {
      const r = .196 - (h - .029) * .0095;
      b.tint(steel).box('metal', x - .047, x + .047, h - .042, h + .042, -r - .019, r + .019, '');
      for (const side of [-1, 1] as const)
        b.tint('#cdbfa5').front('metal', x - .021, x + .021, h - .019, h + .019, side * (r + .021), side);
    }
  }
  if (!transformer || x > 0) cableClamp(b, x, 6.9, .18);
  if (autumn) {
    if (!transformer || x < 0) cableClamp(b, x, 5.6, -.2);
    if (!transformer || x > 0) cableClamp(b, x, 5.1, .22);
  }
}
