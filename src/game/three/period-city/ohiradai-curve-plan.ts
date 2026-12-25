import type { ArcadeGroundField } from '../arcade-ground';
import { poseAt, type PeriodCityCourse, type PeriodFootprint } from './layout';

/** Local frame at the mouth of the lane. The first few metres run away
 * from the outside of the bend, then turn to follow the narrow terrace. */
export const CURVE_ANCHOR = 4160;
export const LODGE = { x: -18, z: 62, yaw: -.36, level: -.8 } as const;
export const CURVE_DRIVE = 4165;
export const CURVE_HALF = 2.75;
export const laneX = (z: number) => -10.3 - (z - 14) * .08;

export function reserveOhiradaiCurve(course: PeriodCityCourse, reserve: (f: PeriodFootprint) => void) {
  const at = poseAt(course, CURVE_ANCHOR), c = Math.cos(at.heading), s = Math.sin(at.heading);
  // Low planting between the opposing legs. Reserve both the rounded nose
  // and the straight tail to keep the view through the hairpin open.
  for (let p = 4095; p <= 4195; p += 5) {
    const a = poseAt(course, p), d = a.width + 6;
    reserve({ x: a.x + Math.cos(a.heading) * d, z: a.z - Math.sin(a.heading) * d,
      yaw: a.heading, halfX: 6, halfZ: 3 });
    reserve({ x: a.x - Math.cos(a.heading) * (a.width + 2.5), z: a.z + Math.sin(a.heading) * (a.width + 2.5),
      yaw: a.heading, halfX: 2.5, halfZ: 4 });
  }
  reserve({ x: at.x + c * LODGE.x + s * LODGE.z, z: at.z - s * LODGE.x + c * LODGE.z,
    yaw: at.heading + LODGE.yaw, halfX: 11.8, halfZ: 23 });
  reserve({ x: at.x - 10 * c + 24 * s, z: at.z + 10 * s + 24 * c,
    yaw: at.heading - .12, halfX: 6.5, halfZ: 24 });
}

/** The GSI height grid shows a bench below the upper straight, at about
 * the height of the bend. The regular valley slope would bury one end of
 * this lane and leave the other suspended above the trees. */
export function ohiradaiCurveGround(field: ArcadeGroundField, course: PeriodCityCourse): ArcadeGroundField {
  const at = poseAt(course, CURVE_ANCHOR), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const gate = poseAt(course, CURVE_DRIVE), gc = Math.cos(gate.heading), gs = Math.sin(gate.heading);
  const lc = Math.cos(LODGE.yaw), ls = Math.sin(LODGE.yaw);
  const sample = (wx: number, wz: number) => {
    const h = field.sample(wx, wz), dx = wx - at.x, dz = wz - at.z;
    if (h.height === null || Math.abs(dx) > 110 || Math.abs(dz) > 110 || (h.beyond ?? 0) < 1.4) return h;
    const x = dx * c - dz * s, z = dx * s + dz * c;
    if (x < -54 || x > 50 || z < -36 || z > 97) return h;
    const u = (x - LODGE.x) * lc - (z - LODGE.z) * ls, v = (x - LODGE.x) * ls + (z - LODGE.z) * lc;
    const terrace = Math.max(Math.abs(u) - 11, Math.abs(v + 3) - 19);
    const lane = Math.max(Math.abs(x - laneX(z)) - 5, 10 - z, z - 46);
    const weight = Math.min(1, Math.max(0, 1 - Math.min(terrace, lane) / 9), (h.beyond! - 1.4) / 3);
    let height = h.height;
    if (weight) height += (at.y + LODGE.level - .38 - height) * weight;
    // Leave the ramp above the coarser ground mesh. The nearest road
    // station may be a couple of metres uphill from the actual lip.
    const along = Math.abs((wx - gate.x) * gs + (wz - gate.z) * gc);
    if (along < 6 && (wx - gate.x) * gc - (wz - gate.z) * gs < 0)
      height -= .21 * Math.min(1, 6 - along, (h.beyond! - 1.4) * 6, Math.max(0, 6 - h.beyond!));
    // Let the valley fall away beyond the rail. Taper before the access
    // lane and the lower leg, preserving both road shoulders.
    const outer = Math.max(x - 25, z - 1, -31 - z, -34 - x, 19 - Math.hypot(x - 15, z));
    if (outer < 0) {
      const drop = Math.min(-outer, Math.max(0, h.beyond! - 4)) * .53;
      height -= drop;
    }
    return { ...h, height };
  };
  return { sample, heightAt: (x, z) => sample(x, z).height, clearOfOtherLegs: field.clearOfOtherLegs };
}
