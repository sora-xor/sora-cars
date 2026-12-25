import { span, type Section } from './bridge-section';
import { buildWhole } from './build-slices';
import { NIKKO_BASHI, NIKKO_HALF } from './daiya-plan';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { poseAt, type PeriodCityCourse } from './layout';
import { siteBoard } from './signs';
import { face } from './valley-bank';

const iron = '#423c36', granite = '#a29b8b', gilt = '#cf963e';

// Bulb-shaped gilt caps on the principal uprights. The smaller pickets
// and the rail itself stay dark against the water and the shrine bridge.
function finial(b: CityMeshBuilder, x: number, h: number) {
  const shape = [[.086, 0], [.105, .045], [.077, .076], [.126, .135], [.12, .18], [.053, .256], [.011, .34]] as const;
  const point = (i: number, j: number): Vec3 => {
    const [r, y] = shape[i]!, angle = j * Math.PI / 4;
    return [x + r * Math.cos(angle), h + y, r * Math.sin(angle)];
  };
  for (let i = 1; i < shape.length; i++) {
    b.tint(i === 2 ? '#805029' : i === 5 ? '#ecc36c' : gilt);
    for (let j = 0; j < 8; j++) {
      const a = (j + .5) * Math.PI / 4;
      face(b, 'metal', [point(i - 1, j), point(i - 1, j + 1), point(i, j + 1), point(i, j)], [Math.cos(a), 0, Math.sin(a)]);
    }
  }
}

/** The approach is straight, the north abutment already turning into
 * Route 120. Sample each stringer and both rails along the same road
 * poses as the paved footways, including the skew of the end sections. */
export const nikkoBashi = buildWhole(nikkoBashiSlices);
export function* nikkoBashiSlices(b: CityMeshBuilder, course: PeriodCityCourse) {
  function section(z: number): Section {
    const p = poseAt(course, NIKKO_BASHI + z), c = Math.cos(p.heading), s = Math.sin(p.heading);
    return (x, y) => [p.x + x * c, p.y + y, p.z - x * s];
  }
  b.frame(0, 0, 0, 0);
  const start = -NIKKO_HALF, end = NIKKO_HALF;
  for (let z = start; z < end; z += 2) {
    if ((z - start) % 8 === 0) yield;
    const u = section(z), v = section(z + 2);
    span(b.tint('#948f82'), 'wall', u, v, -8, 8, -.42, -.04);
    for (const x of [-6.85, -3.45, 0, 3.45, 6.85]) {
      span(b.tint('#455758'), 'metal', u, v, x - .07, x + .07, -1.97, -.41);
      span(b.tint('#576c6b'), 'metal', u, v, x - .35, x + .35, -2.08, -1.94);
    }
    for (const s of [-1, 1]) {
      const x = s * 7.8;
      span(b.tint(granite), 'granite', u, v, x - .2, x + .2, -.035, .33);
      for (const h of [.43, .87, 1.12]) span(b.tint(iron), 'metal', u, v, x - .06, x + .06, h, h + .077);
    }
  }
  for (let i = 0; i <= 20; i++) {
    if (i % 4 === 0) yield;
    const z = start + i * 1.9, p = poseAt(course, NIKKO_BASHI + z);
    b.frame(p.x, p.y, p.z, p.heading);
    if (!i || i === 20) {
      const side = i ? 1 : -1;
      b.tint('#746f68').box('stone', -8.06, 8.06, -8.1, -.4, -.84, .84);
      for (const x of [-6.85, -3.45, 0, 3.45, 6.85]) {
        b.tint(iron).box('metal', x - .49, x + .49, -2.37, -2.01, -1.1, 1.1);
      }
      for (const x of [-7.56, 7.56]) {
        b.tint('#787268').box('granite', x - .46, x + .46, .14, 1.51, -.42, .42);
        b.tint('#bdb39e').box('granite', x - .5, x + .5, 1.49, 1.63, -.46, .46);
        const print = b.print;
        b.print = siteBoard('nikkoBashi');
        b.tint('#fffafa').front('sign', x - .39, x + .39, .92, 1.19, side * .43, side);
        b.print = print;
        finial(b, x, 1.63);
      }
    } else {
      for (const x of [-7.8, 7.8]) {
        b.tint(iron).box('metal', x - .092, x + .092, .25, 1.25, -.088, .088);
        if (i % 2 === 0) finial(b, x, 1.24);
      }
    }
    if (i === 20) continue;
    for (let k = 1; k <= 8; k++) {
      if ((i === 0 && k < 3) || (i === 19 && k > 6)) continue;
      const a = poseAt(course, p.p + 1.9 * k / 9);
      b.frame(a.x, a.y, a.z, a.heading);
      for (const x of [-7.8, 7.8]) b.tint(iron).box('metal', x - .02, x + .02, .45, 1.15, -.018, .018);
    }
  }
  b.frame(0, 0, 0, 0);
}
