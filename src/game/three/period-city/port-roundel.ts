import type { CityMeshBuilder, Vec3 } from './geometry';
import { signIndex, signPrint } from './signs';

// Take both the acrylic disc and the maker's strip from the Motor Club
// board. The atlas rectangle starts and ends half a texel inside its cell.
const [left, bottom, right, top] = signPrint('board', signIndex('board', 'MOTOR CLUB'));
const u = (x: number) => left + (right - left) * (x - .5) / 511;
const v = (y: number) => top - (top - bottom) * (y - .5) / 255;
const iron = '#3b3540';

/** A two-sided projecting drum. The print is cut in horizontal chords, each
 * a rectangle and two right triangles. This keeps the same texel scale at
 * the rim as at the centre, and leaves no square corners beyond the bezel. */
function drum(b: CityMeshBuilder, x: number, y: number, z: number, radius: number) {
  const saved = b.print, depth = .15, steps = 6;
  const printU = (s: number) => u(256 + 71 * s);
  const printV = (t: number) => v(86 - 71 * t);
  for (const side of [-1, 1] as const) {
    const normal: Vec3 = [side, 0, 0];
    const face = (s: number, t: number): Vec3 => [x + side * depth, y + radius * t, z - side * radius * s];
    b.tint('#ffffff');
    for (const up of [-1, 1]) for (let i = 0; i < steps; i++) {
      const a = i * Math.PI / (2 * steps), c = (i + 1) * Math.PI / (2 * steps);
      const wide = Math.cos(a), narrow = i === steps - 1 ? 0 : Math.cos(c);
      const lo = up * Math.sin(a), hi = up * Math.sin(c);
      if (narrow) {
        b.print = [printU(-narrow), printV(lo), printU(narrow), printV(hi)];
        b.face('sign', [face(-narrow, lo), face(narrow, lo), face(narrow, hi), face(-narrow, hi)], normal);
      }
      for (const edge of [-1, 1]) {
        const s = edge * wide, t = edge * narrow;
        b.print = [printU(s), printV(lo), printU(t), printV(hi)];
        b.face('sign', [face(s, lo), face(t, lo), face(t, hi)], normal);
      }
    }
  }
  // Rolled edge around the opal faces, red lacquered return and a narrow
  // translucent seam along the middle, still visible as the car draws level.
  const rim = (a: number, dx: number, r: number): Vec3 => [x + dx, y + r * Math.sin(a), z + r * Math.cos(a)];
  const outside = radius + .068;
  for (let i = 0; i < 4 * steps; i++) {
    const a = i * Math.PI / (2 * steps), c = (i + 1) * Math.PI / (2 * steps);
    const m = (a + c) / 2, normal: Vec3 = [0, Math.sin(m), Math.cos(m)];
    for (const side of [-1, 1]) {
      const dx = side * depth;
      b.tint('#ab9180').face('metal', [rim(a, dx, radius), rim(c, dx, radius),
        rim(c, dx, outside), rim(a, dx, outside)], [side, 0, 0]);
      b.tint('#a22e29').face('metal', [rim(a, dx, outside), rim(c, dx, outside),
        rim(c, side * .03, outside), rim(a, side * .03, outside)], normal);
    }
    b.colour.setRGB(.98, .12, .037);
    b.face('lamp', [rim(a, -.03, outside), rim(c, -.03, outside),
      rim(c, .03, outside), rim(a, .03, outside)], normal);
  }
  b.print = saved;
}

/** Bolt the club nameplate to the first dispatch pier. Long brackets
 * carry the drum out past the power pole in the sightline from the grid,
 * clear of both the shipping name and the office windows. */
export function saneiClubSign(b: CityMeshBuilder) {
  const saved = b.print, x = 6.18;
  for (const y of [5.37, 5.84, 6.71, 7.4]) {
    b.tint(iron).box('metal', x - .12, x + .12, y - .115, y + .115, -.43, -.06, 'k');
    b.tint('#806e64').box('metal', x - .08, x + .08, y - .054, y + .054, -1.6, -.42, 'fk');
  }
  drum(b, x, 7.05, -2.22, .78);
  b.tint(iron).box('metal', x - .13, x + .13, 5.16, 6.04, -3.06, -1.38, '');
  b.colour.setRGB(.91, .076, .021);
  b.front('lamp', x - .067, x + .067, 5.23, 5.97, -3.07);
  b.print = [u(160), v(241), u(352), v(156)];
  b.tint('#ffffff');
  for (const side of [-1, 1] as const) b.side('sign', x + side * .14, -3, -1.44, 5.23, 5.97, side);
  b.print = saved;
}

/** A smaller shipping agent's badge, seated above the two trade kanji. */
export function shippingCrest(b: CityMeshBuilder, x: number) {
  b.tint(iron).box('metal', x - .1, x + .1, 8.74, 9.04, -1.8, -1.15, 'bt');
  drum(b, x, 9.69, -1.475, .8);
}
