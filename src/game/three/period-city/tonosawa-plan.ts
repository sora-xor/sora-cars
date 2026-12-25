import type { ArcadeGroundField } from '../arcade-ground';
import type { PeriodCityPose, PeriodFootprint } from './layout';

export const TAMANOO = 1072;
export const TAMANOO_HALF = 25.8 / 2;

// Fukuzumirō's stepped garden in the frontage frame. The terrain cut and
// the rendered garden use the same plot limits. +X points back to Chitose.
// [left, right, gallery depth, rear wall depth, lamp position]
export const RIVER_GARDEN = [
  [-41, -26, 32.6, 40.2, -34], [-26, -9.5, 35.8, 39.6, -15], [-9.5, 13, 28, 33.65, 7],
] as const;

/** Hayakawa, looking upstream. At the bridge +X is downhill along the
 * water, +Z is the course direction. The east bank passes Fukuzumirō, the
 * west bank passes Kansuirō then Ichinoyu. Heights relative to the deck.
 * Stations also assign the strips to the road's streaming chunks. The
 * river itself doubles back twice, so road offsets cannot describe it. */
export type Shore = readonly [x: number, z: number, top: number];
export type Reach = readonly [station: number, east: Shore, west: Shore, water: number];

const banks: readonly Reach[] = [
  [984, [-10, -103, -2.7], [-9, -122, -1], -10.8],
  [998, [7, -99, -2.5], [26, -120, 3], -10.5],
  [1012, [33, -79, -2.4], [54, -104, 7], -10.1],
  [1025, [46, -64, -2.4], [73, -80, 9], -9.7],
  [1033, [44, -41, -2.4], [76, -46, 9], -9.4],
  [1040, [32, -31, -2.1], [58, -21, 4], -9.2],
  [1048, [19, -25, -1.4], [45, -10, .1], -9],
  [1055, [10, -18, -.8], [26, .4, .1], -8.9],
  [1067, [5.74, -11.4, -.5], [5.74, 11.4, .25], -8.8],
  [1076, [-5.74, -11.4, -.5], [-5.74, 11.4, .25], -8.8],
  [1082, [-21, -6, -.2], [-21, 15, .45], -8.6],
  [1089, [-38, 0, .2], [-36.6, 20, .5], -8.4],
  [1096, [-55, 9, 1.8], [-38, 31, .55], -8.2],
  [1104, [-68, 26, 4.2], [-35, 44, 1], -8],
  [1111, [-61, 48, 5], [-25, 57, 1.4], -7.5],
  [1128, [-44, 69, 6], [-9, 70, 2], -7],
  [1146, [-20, 89, 7.5], [16, 79, 2.4], -6.6],
  [1170, [5, 106, 8], [41, 92, 2.8], -5.8],
  [1195, [32, 124, 9], [70, 112, 3.2], -5],
  [1220, [56, 150, 9.5], [94, 130, 4], -4.3],
  [1250, [77, 177, 11], [111, 155, 5], -3.4],
  [1290, [77, 201, 13], [111, 183, 6], -2.5],
  [1320, [65, 229, 15], [100, 211, 7], -1.6],
  [1350, [42, 263, 16], [82, 237, 9], -.8],
  [1390, [21, 299, 18], [64, 269, 10], .6],
  [1430, [7, 328, 20], [39, 313, 12], 2.2],
  [1460, [11, 350, 23], [39, 336, 14], 3.2],
  [1490, [32, 370, 25], [53, 354, 18], 4.1],
  [1520, [61, 384, 26], [78, 372, 19], 5],
];

/** Meet the last section under Chitose in its own frame. */
export function tonosawaReaches(at: PeriodCityPose, chitose: PeriodCityPose): readonly Reach[] {
  const worldX = chitose.x - at.x, worldZ = chitose.z - at.z;
  const c = Math.cos(at.heading), s = Math.sin(at.heading);
  const a = Math.cos(chitose.heading - at.heading), b = Math.sin(chitose.heading - at.heading);
  const start = (z: number, top: number): Shore =>
    [worldX * c - worldZ * s + 10 * a + z * b, worldX * s + worldZ * c + z * a - 10 * b, chitose.y - at.y + top];
  return [[970, start(8, .24), start(-9, -1.2), chitose.y - at.y - 7], ...banks];
}

/** Exclude both the wet channel and the outward lip of the retaining wall.
 * Sample the cross sections more often on the outside of a bend. */
export function reserveTonosawa(at: PeriodCityPose, path: readonly Reach[], reserve: (f: PeriodFootprint) => void) {
  const c = Math.cos(at.heading), s = Math.sin(at.heading);
  for (let i = 1; i < path.length; i++) {
    const [, a, b] = path[i - 1]!, [, u, v] = path[i]!;
    const steps = Math.ceil(Math.max(Math.hypot(u[0] - a[0], u[1] - a[1]), Math.hypot(v[0] - b[0], v[1] - b[1])) / 6);
    for (let j = 0; j < steps; j++) {
      const t = (j + .5) / steps;
      const ax = a[0] + t * (u[0] - a[0]), az = a[1] + t * (u[1] - a[1]);
      const bx = b[0] + t * (v[0] - b[0]), bz = b[1] + t * (v[1] - b[1]);
      const x = (ax + bx) / 2, z = (az + bz) / 2;
      reserve({ x: at.x + c * x + s * z, z: at.z - s * x + c * z,
        yaw: at.heading + Math.atan2(bx - ax, bz - az), halfX: 3.6, halfZ: Math.hypot(bx - ax, bz - az) / 2 + 1.3 });
    }
  }
}

/** Trim the ground on the banks' actual outline. A cut by road station
 * alone would leave a horizontal slice of soil across each hairpin. */
export function tonosawaGround(field: ArcadeGroundField, at: PeriodCityPose, path: readonly Reach[],
  inn: PeriodCityPose): ArcadeGroundField {
  const ic = Math.cos(inn.heading), is = Math.sin(inn.heading);
  const c = Math.cos(at.heading), s = Math.sin(at.heading);
  const ring = [...path.map(row => row[1]), ...path.map(row => row[2]).reverse()];
  const edges = ring.map(([x, z, y], i) => {
    const [u, v, h] = ring[(i + 1) % ring.length]!;
    return { x, z, y, dx: u - x, dz: v - z, dy: h - y, v,
      inv: 1 / ((u - x) ** 2 + (v - z) ** 2), lo: Math.min(v, z) - 10, hi: Math.max(v, z) + 10 };
  });
  const sample = (wx: number, wz: number) => {
    const dx = wx - at.x, dz = wz - at.z;
    if (Math.abs(dx) > 420 || Math.abs(dz) > 420) return field.sample(wx, wz);
    const x = dx * c - dz * s, z = dx * s + dz * c;
    if (x < -81 || x > 124 || z < -135 || z > 397) return field.sample(wx, wz);
    let inside = false, best = 100, y = 0;
    for (const e of edges) {
      if (z < e.lo || z > e.hi) continue;
      if ((e.z > z) !== (e.v > z) && x < e.x + (z - e.z) * e.dx / e.dz) inside = !inside;
      const ax = x - e.x, az = z - e.z;
      const t = Math.max(0, Math.min(1, (ax * e.dx + az * e.dz) * e.inv));
      const d = (ax - e.dx * t) ** 2 + (az - e.dz * t) ** 2;
      if (d < best) { best = d; y = e.y + t * e.dy; }
    }
    if (inside || best < .49) return { height: null, strip: false };
    const h = field.sample(wx, wz);
    // The cut under Chitose extends to infinity in the road frame.
    // On the inside of this bend the inn occupies part of that slice.
    // Restore its terrace only on dry land, respecting the stepped garden.
    const along = (wx - inn.x) * is + (wz - inn.z) * ic;
    const depth = (wx - inn.x) * ic - (wz - inn.z) * is - inn.width;
    let outside = Infinity;
    for (const [left, right, , rear] of RIVER_GARDEN) {
      outside = Math.min(outside, Math.max(left + along, -along - right, 18 - depth, depth - rear, 0));
    }
    if (outside === 0) return { ...h, height: inn.y - .21 };
    if (h.height === null || (h.beyond ?? 0) <= 2) return h;
    const shoulder = Math.min(1, (h.beyond! - 2) / 5);
    const weight = Math.min(shoulder, (10 - Math.sqrt(best)) / 5);
    let height = h.height + (at.y + y - .22 - h.height) * weight;
    if (outside < 6) height += (inn.y - .21 - height) * shoulder * (1 - outside / 6);
    return { ...h, height };
  };
  return { sample, heightAt: (x, z) => sample(x, z).height, clearOfOtherLegs: field.clearOfOtherLegs };
}
