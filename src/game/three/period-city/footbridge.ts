import type { CityMeshBuilder, Vec3 } from './geometry';
import { poseAt, type PeriodCityCourse, type PeriodSide } from './layout';

// Steel pedestrian bridges (歩道橋). Coordinates in the road frame at the
// crossing, with the two stairs descending along the pavements toward +Z.
const STEEL = '#56818a', EDGE = '#91babd', SHADE = '#375664', RAIL = '#c5d3cb';
const HALF_STAIR = .72, SETBACK = 2.4;

/** Rectangular section along a stair, cut vertically at both ends. */
function stringer(b: CityMeshBuilder, a: Vec3, c: Vec3, left: number, right: number, low: number, high: number): void {
  const v = (p: Vec3, x: number, y: number): Vec3 => [p[0] + x, p[1] + y, p[2]];
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], side = Math.hypot(dz, dx), top = Math.hypot(dz, dy);
  for (const s of [-1, 1]) {
    const x = s < 0 ? left : right, y = s < 0 ? low : high;
    b.face('metal', [v(a, x, low), v(a, x, high), v(c, x, high), v(c, x, low)], [s * dz / side, 0, -s * dx / side]);
    b.face('metal', [v(a, left, y), v(a, right, y), v(c, right, y), v(c, left, y)], [0, s * dz / top, -s * dy / top]);
  }
}

/** Two flights and an intermediate landing. At Honchō the road curves
 * almost three metres sideways between the bridge and the bottom tread. */
function stairs(b: CityMeshBuilder, course: PeriodCityCourse, p: number, side: PeriodSide, floor: number): void {
  const at = poseAt(course, p), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const walk = (distance: number): Vec3 => {
    const end = poseAt(course, p + distance), lateral = side * (end.width + SETBACK);
    const x = end.x - at.x + Math.cos(end.heading) * lateral, z = end.z - at.z - Math.sin(end.heading) * lateral;
    return [c * x - s * z, end.y - at.y, s * x + c * z];
  };
  const end = walk(11.3), middle = (floor + end[1] + .16) / 2;
  const position = (d: number, h: number): Vec3 => { const [x, , z] = walk(d); return [x, h, z]; };
  const points: Vec3[] = [[side * (at.width + SETBACK), floor, 1.3], position(5.65, middle),
    position(6.95, middle), [end[0], end[1] + .16, end[2]]];
  for (let k = 0; k < 3; k++) {
    const a = points[k]!, c = points[k + 1]!, landing = k === 1, steps = landing ? 4 : 16;
    const x = (i: number) => a[0] + (c[0] - a[0]) * i / steps;
    const y = (i: number) => a[1] + (c[1] - a[1]) * i / steps;
    const z = (i: number) => a[2] + (c[2] - a[2]) * i / steps;
    b.tint(SHADE);
    stringer(b, a, c, -.7, .7, -.315, -.235);
    if (landing) {
      b.tint('#989992');
      stringer(b, a, c, -.7, .7, -.235, 0);
    } else for (let i = 0; i < steps; i++) {
      const h = y(i + 1);
      b.tint('#656e6d').front('metal', x(i) - .7, x(i) + .7, h, y(i), z(i), 1);
      b.tint('#b5b6ac').face('metal', [[x(i) - .7, h, z(i)], [x(i) + .7, h, z(i)],
        [x(i + 1) + .7, h, z(i + 1)], [x(i + 1) - .7, h, z(i + 1)]], [0, 1, 0]);
    }
    for (const dx of [-HALF_STAIR, HALF_STAIR]) {
      b.tint(STEEL); stringer(b, a, c, dx - .047, dx + .047, -.35, .055);
      b.tint(EDGE); stringer(b, a, c, dx - .055, dx + .055, .055, .09);
      b.tint(RAIL); stringer(b, a, c, dx - .04, dx + .04, 1, 1.07);
      for (let i = 0; i < steps; i++) {
        const half = i % 4 === 0 ? .043 : .018;
        b.box('metal', x(i) + dx - half, x(i) + dx + half, y(i) + .09, y(i) + 1, z(i) - half, z(i) + half, 'bt');
      }
      if (k === 2) b.box('metal', c[0] + dx - .054, c[0] + dx + .054, c[1] - .16, c[1] + 1.07, c[2], c[2] + .08);
    }
  }
  const [x, y, z] = walk(6.3);
  b.tint(STEEL).box('metal', x - .14, x + .14, y - .25, middle - .47, z - .14, z + .14);
  b.tint(SHADE).box('metal', x - .71, x + .71, middle - .47, middle - .315, z - .1, z + .1, '');
  b.tint('#90918b').box('metal', end[0] - .78, end[0] + .78, end[1] - .25, end[1] + .16, end[2], end[2] + .52);
}

function railing(b: CityMeshBuilder, half: number, y: number, z: number): void {
  const bays = Math.ceil(half * 2 / 1.7);
  b.tint(EDGE).box('metal', -half, half, y + .07, y + .14, z - .04, z + .04, '');
  b.tint(RAIL).box('metal', -half, half, y + 1, y + 1.07, z - .05, z + .05, '');
  for (let i = 0; i <= bays * 6; i++) {
    const x = half * (i / (bays * 3) - 1), post = i % 6 === 0, r = post ? .05 : .02;
    b.tint(post ? EDGE : RAIL).box('metal', x - r, x + r, y + (post ? 0 : .14), y + 1, z - r, z + r, 'bt');
  }
}

/** Use the existing metal batch. street.ts attaches the same route plate
 * and race placards to this frame as it does in the other pictures. */
export function steelFootbridge(b: CityMeshBuilder, course: PeriodCityCourse, p: number, span: number, deck: number): void {
  const floor = deck + .55, end = span - .08, bays = Math.ceil(2 * span / 2.45);
  b.tint('#8d9899').box('metal', -span, span, floor - .115, floor, -1.3, 1.3, '');
  // Recess the web between two flanges. Stiffeners and underside cross
  // beams meet at the same stations, so daylight picks out the joints.
  for (const z of [-1.17, 1.17]) {
    b.tint(STEEL).box('metal', -span, span, deck + .06, floor - .115, z - .055, z + .055, 'bt');
    b.tint(EDGE).box('metal', -span, span, deck, deck + .06, z - .13, z + .13, '');
    for (let i = 0; i <= bays; i++) {
      const x = (span - .05) * (2 * i / bays - 1);
      b.tint(EDGE).box('metal', x - .04, x + .04, deck + .06, floor - .115, z - .12, z + .12, 'bt');
    }
  }
  b.tint(SHADE);
  for (let i = 0; i <= bays; i++) {
    const x = (span - .05) * (2 * i / bays - 1);
    b.box('metal', x - .05, x + .05, deck + .1, floor - .115, -1.115, 1.115, 'ftk');
  }
  b.box('metal', -2.68, 2.68, deck + .015, deck + .54, -1.31, -1.21, '');
  railing(b, end, floor, -1.24);
  // The rear rail stops at the top of each stair.
  railing(b, end - 2 * HALF_STAIR, floor, 1.24);
  for (const side of [-1, 1] as const) {
    const pier = side * (end - HALF_STAIR), outer = side * end;
    b.tint(RAIL).box('metal', outer - .045, outer + .045, floor + 1, floor + 1.07, -1.19, 1.3, '');
    for (let i = -4; i <= 4; i++) b.box('metal', outer - .023, outer + .023, floor, floor + 1, i * .25 - .023, i * .25 + .023, 'bt');
    b.tint(SHADE).box('metal', pier - .25, pier + .25, deck - .22, deck, -1.28, 1.28, '');
    for (const z of [-1, 1]) {
      b.tint('#848583').box('metal', pier - .26, pier + .26, -.24, .44, z - .26, z + .26);
      b.tint(STEEL).cylinder('metal', pier, .44, z, .166, deck - .66, 10, false);
      b.tint(EDGE).cylinder('metal', pier, .44, z, .194, .12, 10);
      b.box('metal', pier - .2, pier + .2, deck - .35, deck - .22, z - .2, z + .2, '');
    }
    stairs(b, course, p, side, floor);
  }
}
