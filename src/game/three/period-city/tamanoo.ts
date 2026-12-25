import { weathered } from '../real/cast-concrete';
import { type CityMeshBuilder, type Vec3 } from './geometry';
import { poseAt, type PeriodCityCourse } from './layout';
import { siteBoard } from './signs';
import { TAMANOO, TAMANOO_HALF as half } from './tonosawa-plan';
import { face } from './valley-bank';

const limestone = '#c7bfb1', cement = '#b3ada1', edge = '#ddd6c8';
const sides = [-1, 1] as const;

/** The bridge was widened downstream after the war. The parapets have
 * cutouts, not the spandrel posts and high arches of the next two bridges.
 * Keep the openings real so room lights can be seen through them. */
function balustrade(b: CityMeshBuilder, side: number, start: number, end: number, grade: number) {
  const inside = 5.43 * side, outside = 5.68 * side;
  const point = (x: number, z: number, h: number): Vec3 => [x, h + z * grade, z];
  const panel = (x: number, z: number, u: number, low: number, high: number, toward: number) =>
    face(b, 'floodlit', [point(x, z, low), point(x, u, low), point(x, u, high), point(x, z, high)], [toward, 0, 0]);
  const bar = (a: number, c: number, from: number, to: number, colour: string, lip = 0) => {
    const x = inside - side * lip, y = outside + side * lip;
    weathered(b, colour);
    panel(x, a, c, from, to, -side);
    panel(y, a, c, from, to, side);
    for (const s of sides) {
      const h = s > 0 ? to : from, z = s > 0 ? c : a;
      face(weathered(b, colour), 'floodlit', [point(x, a, h), point(y, a, h), point(y, c, h), point(x, c, h)], [0, s, 0]);
      weathered(b, colour, true).face('floodlit', [point(x, z, from), point(y, z, from), point(y, z, to), point(x, z, to)], [0, 0, s]);
    }
  };
  bar(start, end, -.13, .48, cement, .035);
  bar(start, end, 1.04, 1.26, limestone);
  bar(start, end, 1.26, 1.33, edge, .056);
  const pitch = (end - start) / 11;
  for (let j = 0; j < 11; j++) {
    const z = start + pitch * j;
    bar(z, z + .14, .48, 1.04, limestone);
    // Circular opening in a square baluster alternating with an open bay.
    const mid = z + pitch * .5;
    // At driver height the narrow end faces fill much of the silhouette.
    for (const s of sides) {
      const end = mid + s * .28;
      face(weathered(b, cement, true), 'floodlit', [point(inside, end, .48), point(outside, end, .48),
        point(outside, end, 1.04), point(inside, end, 1.04)], [0, 0, s]);
    }
    for (let k = 0; k < 12; k++) {
      const ring = (x: number, i: number, outer: boolean) => {
        const a = (i + 1.5) * Math.PI / 6, u = Math.cos(a), v = Math.sin(a);
        const r = outer ? .28 / Math.max(Math.abs(u), Math.abs(v)) : .162;
        return point(x, mid + u * r, .76 + v * r);
      };
      weathered(b, limestone);
      for (const x of [inside, outside]) face(b, 'floodlit', [ring(x, k, false), ring(x, k, true),
        ring(x, k + 1, true), ring(x, k + 1, false)], [x === inside ? -side : side, 0, 0]);
      const a = (k + 2) * Math.PI / 6;
      face(b.tint('#786e60'), 'stone', [ring(inside, k, false), ring(outside, k, false),
        ring(outside, k + 1, false), ring(inside, k + 1, false)], [0, -Math.sin(a), -Math.cos(a)]);
    }
  }
}

/** A shallow filled-spandrel concrete deck arch under the sloping street.
 * Keep the valley floor open all the way across the skewed stream. */
export function tamanooBridge(b: CityMeshBuilder, course: PeriodCityCourse) {
  const at = poseAt(course, TAMANOO), start = poseAt(course, TAMANOO - half), end = poseAt(course, TAMANOO + half);
  const grade = (end.y - start.y) / (2 * half);
  const saved = b.print;
  b.frame(at.x, at.y, at.z, at.heading);
  const section = (x: number, z: number, h: number): Vec3 => [x, h + grade * z, z];
  const spring = 10.2;
  const arch = (z: number) => -.99 - 4.15 * (z / spring) ** 2;
  const slab = (left: number, right: number, height: number, width: number) => {
    face(weathered(b, cement), 'stone', [section(-width, left, height), section(width, left, height),
      section(width, right, height), section(-width, right, height)], [0, -1, 0]);
  };
  slab(-half - .76, half + .76, -.29, 5.76);
  for (let j = -16; j < 16; j++) {
    const z = j * spring / 16, q = (j + 1) * spring / 16;
    const bottom = (x: number, p: number, h = 0) => section(x, p, arch(p) + h);
    face(b.tint('#857866'), 'stone', [bottom(-5.52, z), bottom(5.52, z), bottom(5.52, q), bottom(-5.52, q)], [0, -1, 0]);
    for (const s of sides) {
      const x = s * 5.52;
      face(weathered(b, cement), 'stone', [bottom(x, z), bottom(x, q), section(x, q, -.25), section(x, z, -.25)], [s, 0, 0]);
      face(weathered(b, edge), 'floodlit', [bottom(x + .035 * s, z), bottom(x + .035 * s, q),
        bottom(x + .035 * s, q, .4), bottom(x + .035 * s, z, .4)], [s, 0, 0]);
    }
  }
  for (const side of sides) {
    const x = 5.76 * side, z = side * (half - .34), h = z * grade;
    const a = Math.min(side * spring, side * (half + 2)), d = Math.max(side * spring, side * (half + 2));
    b.tint('#706858').box('stone', -5.8, 5.8, -9.8, h - .15, a, d);
    b.tint('#998e7b').box('stone', -5.89, 5.89, h - 5.46, h - 5.07, a - .15, d + .15);
    face(b.tint('#a79e8f'), 'floodlit', [section(x, -half, -.28), section(x, half, -.28),
      section(x, half, .11), section(x, -half, .11)], [side, 0, 0]);
    balustrade(b, side, -half + .66, half - .66, grade);
    for (const dx of sides) {
      const u = 5.52 * dx;
      b.tint('#847760').box('stone', u - .38, u + .38, h - .29, h + 1.51, z - .35, z + .35);
      weathered(b, limestone).box('floodlit', u - .39, u + .39, h + 1.48, h + 1.61, z - .38, z + .38);
      b.tint('#776856').box('stone', u - .32, u + .32, h + 1.61, h + 1.69, z - .32, z + .32);
      b.print = siteBoard('tamanoo');
      b.tint('#f8dda8').front('sign', u - .307, u + .307, h + .88, h + 1.115, z + side * .361, side);
    }
  }
  b.print = saved;
  b.frame(0, 0, 0, 0);
}
