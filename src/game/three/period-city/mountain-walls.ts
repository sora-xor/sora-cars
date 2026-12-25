import type { CityMeshBuilder, Vec3 } from './geometry';
import { hashInts, periodCityPlantingClear, seeded, type PeriodCityLayout, type PeriodCityPose, type PeriodSide } from './layout';
import { roadPlantingClear } from './planting';
import { rock } from './valley-bank';

const UP: Vec3 = [0, 1, 0];
function between(a: Vec3, b: Vec3, t: number, lift = 0): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + lift, a[2] + (b[2] - a[2]) * t];
}

/** Three courses of split volcanic stone under the Iroha parapet's cap.
 * The scan behind the blocks stays visible in the narrow, recessed joints.
 * Measure along the actual face, which contracts on the inside of a bend. */
export function irohaParapet(b: CityMeshBuilder, k: number, side: PeriodSide, a: Vec3, c: Vec3, inward: Vec3): void {
  const length = Math.hypot(c[0] - a[0], c[2] - a[2]);
  if (length < .14) return;
  const near: Vec3 = [(a[0] - c[0]) / length, 0, (a[2] - c[2]) / length];
  const far: Vec3 = [-near[0], 0, -near[2]];
  const rand = seeded(hashInts(k, side, 783));
  const point = (u: number, h: number, relief: number): Vec3 => {
    const p = between(a, c, u, h);
    return [p[0] + relief * inward[0], p[1], p[2] + relief * inward[2]];
  };
  const joint = .009 / length;
  for (let row = 0; row < 3; row++) {
    const count = Math.min(3, Math.max(1, Math.round(length * (row === 1 ? 1.35 : 1.95))));
    const low = row * .315 + .006, high = (row + 1) * .315 - .008;
    let left = joint, lTilt = 0;
    for (let i = 1; i <= count; i++) {
      const right = (i === count ? 1 : (i + .38 * (rand() - .5)) / count) - joint;
      const tilt = i === count ? 0 : .05 * (rand() - .5);
      const depth = .018 + .02 * rand(), value = .035 + .07 * rand();
      const lb = point(left, low, depth), rb = point(right, low, depth);
      const lt = point(left + lTilt, high - .008 - .023 * rand(), depth);
      const rt = point(right + tilt, high - .008 - .023 * rand(), depth);
      b.colour.setRGB(value * (.84 + .4 * rand()), 1.1 * value, 1.48 * value);
      b.face('wall', [lb, rb, rt, lt], inward);
      b.colour.multiplyScalar(.53);
      b.face('wall', [point(left, low, 0), lb, lt, point(left + lTilt, high, 0)], near);
      b.face('wall', [rb, point(right, low, 0), point(right + tilt, high, 0), rt], far);
      // A chipped upper arris catches a sliver of warm sky.
      b.colour.setRGB(value * 2.25, value * 1.87, value * 1.51);
      b.face('wall', [lt, rt, point(right + tilt, high, 0), point(left + lTilt, high, 0)],
        [inward[0] * .6, .8, inward[2] * .6]);
      left = right + 2 * joint;
      lTilt = tilt;
    }
  }
}

/** Precast coping on the mountain roads. Work from the actual corners so that
 * the parts meet even at a bend, a change of grade or a chunk boundary. */
export function mountainCoping(b: CityMeshBuilder, k: number, side: PeriodSide, inner0: Vec3, inner1: Vec3,
  outer0: Vec3, outer1: Vec3, inward: Vec3, height: number, start: boolean, end: boolean, dressed = false): void {
  const panel = dressed ? k : Math.floor(k / 3), rand = seeded(hashInts(panel, side, 745));
  const wash = .66 + rand() * .26;
  const bevel: Vec3 = [.707 * inward[0], .707, .707 * inward[2]], back: Vec3 = [-inward[0], 0, -inward[2]];
  // A narrow chamfer catches the sky. Damp soil gathers along the outside edge.
  const profile = (inner: Vec3, outer: Vec3, station: number) => {
    const stain = seeded(hashInts(station, side, 746))();
    return [inner, between(inner, outer, 0, height - .025), between(inner, outer, .05, height),
      between(inner, outer, .98 - .18 * stain ** 2, height), between(inner, outer, 1, height), outer] as const;
  };
  const a = profile(inner0, outer0, k), c = profile(inner1, outer1, k + 1);
  const normals = [inward, bevel, UP, UP, back];
  const tones = dressed ? [0xbca792, 0xffe4be, 0xdcc1a5, 0x8c7f64, 0x857672] : [0x958e82, 0xb5ada2, 0xa19b91, 0x837f68, 0x7d776f];
  // Inset the joint into the surface mesh to avoid overlapping decals at grazing angles.
  const joint = (dressed || k % 3 === 0) && !start;
  for (let i = 0; i < normals.length; i++) {
    const left = a[i]!, right = a[i + 1]!, farLeft = c[i]!, farRight = c[i + 1]!;
    const l = joint ? between(left, farLeft, .032) : left, r = joint ? between(right, farRight, .032) : right;
    if (joint) b.tint(0x504c42).face('wall', [left, l, r, right], normals[i]!);
    b.colour.set(tones[i]!).multiplyScalar(wash);
    b.face('wall', [l, farLeft, farRight, r], normals[i]!);
  }
  // Only true breaks in the wall expose its end, never a streaming seam.
  const close = (p: typeof a, sign: number) => {
    const normal: Vec3 = [inward[2] * side * sign, 0, -inward[0] * side * sign];
    b.tint(0x8e877d).face('wall', [p[0], p[1], p[2], p[5]], normal);
    b.face('wall', [p[2], p[4], p[5]], normal);
  };
  if (start) close(a, -1);
  if (end) close(c, 1);
  if (!joint || rand() > (dressed ? .12 : .36)) return;
  // A few wiry blades grow out of accumulated humus in a joint.
  const root = between(a[2], a[4], .51 + .42 * rand(), -.008);
  const alongX = side * inward[2], alongZ = -side * inward[0];
  for (let i = 0; i < 7; i++) {
    const reach = (rand() - .5) * .33, rise = .07 + rand() * .17, lean = (rand() - .5) * .18;
    b.tint(rand() < .6 ? 0x707035 : 0x9b8845).face('wall', [root,
      [root[0] + .029 * alongX, root[1], root[2] + .029 * alongZ],
      [root[0] + reach * alongX + lean * inward[0], root[1] + rise, root[2] + reach * alongZ + lean * inward[2]]], bevel);
  }
}

/** A drain socket in the lower course of a battered wall. The first triangle
 * of the masonry runs from both feet to head1. Follow that plane exactly. */
export function wallDrain(b: CityMeshBuilder, foot0: Vec3, foot1: Vec3, head1: Vec3, inward: Vec3): void {
  const span = Math.hypot(foot1[0] - foot0[0], foot1[2] - foot0[2]);
  if (span < .55) return;
  const point = (x: number, y: number, relief: number): Vec3 => {
    const base = between(foot0, foot1, .62 + x / span), t = (.84 + y) / (head1[1] - foot1[1]);
    return [base[0] + t * (head1[0] - foot1[0]) + inward[0] * relief,
      base[1] + .84 + y, base[2] + t * (head1[2] - foot1[2]) + inward[2] * relief];
  };
  b.tint(0x423c2a).face('wall', [point(-.06, 0, .008), point(.065, 0, .008), point(.02, -.49, .008)], inward);
  for (const [radius, lift, tint] of [[.094, .015, 0x877f73], [.069, .024, 0x19171a]] as const) {
    const left = point(-radius, 0, lift), right = point(radius, 0, lift);
    for (const y of [-.87 * radius, .87 * radius]) {
      b.tint(tint).face('wall', [left, point(-radius / 2, y, lift), point(radius / 2, y, lift), right], inward);
    }
  }
}

/** Small groups of fractured stone among the exposed roots. The shaded faces
 * share the gorge boulders' material. Keep the whole group off other legs. */
export function mountainRocks(b: CityMeshBuilder, layout: PeriodCityLayout, at: PeriodCityPose, side: PeriodSide): void {
  const random = seeded(hashInts(at.p, side, 747));
  if (random() > .72) return;
  const lateral = side * (at.width + 8 + random() * 15), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const cx = at.x + c * lateral, cz = at.z - s * lateral, size = .74 + random() * .95;
  const count = 3 + Math.floor(random() * 3);
  for (let i = 0; i < count; i++) {
    const radius = i === 0 ? size : size * (.28 + .48 * random());
    const distance = i === 0 ? 0 : size * (.8 + random() * 1.55), angle = random() * 2 * Math.PI;
    const x = cx + distance * Math.cos(angle), z = cz + distance * Math.sin(angle), margin = radius * 1.7;
    if (!roadPlantingClear(layout.course, x, z, margin + 3) || !periodCityPlantingClear(layout, x, z, margin)) continue;
    const y = layout.groundHeightAt(x, z);
    if (y === null || !Number.isFinite(y) || Math.abs(y - at.y) > 13) continue;
    const rise = radius * (.76 + random() * .57);
    rock(b, [x - b.originX, y - .23 * rise, z - b.originZ], radius, rise, random() < .57, random, .38);
  }
}
