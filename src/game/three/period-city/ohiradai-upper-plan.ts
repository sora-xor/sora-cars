import type { ArcadeGroundField } from '../arcade-ground';
import { poseAt, type PeriodCityCourse, type PeriodFootprint } from './layout';

export const SENNINDAI = 5040;
const radius = 38, low = -.36, high = .96;
const clamp = (x: number) => Math.max(0, Math.min(1, x));

/** The outer rail centreline in the road frame at 5,040 m. Distance t
 * increases towards Miyanoshita. The two tangents meet a tight curve.
 * The GSI grid puts the passing loop at 398 m, about 13 m above Route 1. */
export function sennindaiRail(t: number) {
  const yaw = Math.min(high, Math.max(low, t / radius)), c = Math.cos(yaw), s = Math.sin(yaw);
  const tangent = t - radius * yaw;
  const x = 23 + radius * (1 - c) + tangent * s, z = -5 + radius * s + tangent * c;
  const h = 13.24 + Math.min(0, t + 54) * .08 + Math.max(0, t - 47) * .055;
  const mix = clamp(Math.min((t + 54) / 21, (47 - t) / 21));
  const gap = 3.95 * mix * mix * (3 - 2 * mix);
  return { x, z, h, yaw, gap };
}

export function reserveSennindai(course: PeriodCityCourse, reserve: (f: PeriodFootprint) => void) {
  const at = poseAt(course, SENNINDAI), c = Math.cos(at.heading), s = Math.sin(at.heading);
  for (let t = -88; t <= 76; t += 4) {
    const { x, z, yaw } = sennindaiRail(t);
    reserve({ x: at.x + x * c + z * s, z: at.z - x * s + z * c, yaw: at.heading + yaw, halfX: 13, halfZ: 4 });
  }
  for (let p = 4950; p < 5145; p += 5) {
    const a = poseAt(course, p);
    reserve({ x: a.x + 17 * Math.cos(a.heading), z: a.z - 17 * Math.sin(a.heading),
      yaw: a.heading, halfX: 13, halfZ: 4 });
  }
}

/** Project onto the circular arc, then its tangents. The coarse underlying
 * ground must sit below both the narrow level bench and its front bank. */
export function sennindaiGround(field: ArcadeGroundField, course: PeriodCityCourse): ArcadeGroundField {
  const at = poseAt(course, SENNINDAI), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const sample = (wx: number, wz: number) => {
    const base = field.sample(wx, wz), dx = wx - at.x, dz = wz - at.z;
    if (base.height === null || Math.abs(dx) > 120 || Math.abs(dz) > 120 || (base.beyond ?? 0) <= 1.5) return base;
    const x = dx * c - dz * s, z = dx * s + dz * c;
    const angle = Math.min(high, Math.max(low, Math.atan2(z + 5, 23 + radius - x)));
    const tangent = (x - 23 - radius) * Math.sin(angle) + (z + 5) * Math.cos(angle);
    const t = radius * angle + tangent;
    const u = radius + (x - 23 - radius) * Math.cos(angle) - (z + 5) * Math.sin(angle);
    if (u < -45 || u > 23 || t < -95 || t > 85) return base;
    const a = sennindaiRail(t);
    const weight = clamp(Math.min((u + 45) / 10, (23 - u) / 11, (95 + t) / 10, (85 - t) / 12, (base.beyond! - 1.5) * .65));
    const cap = at.y + a.h - 2.3 + Math.min(0, u + 2) * .54;
    return { ...base, height: base.height + Math.min(0, cap - base.height) * weight };
  };
  return { sample, heightAt: (x, z) => sample(x, z).height, clearOfOtherLegs: field.clearOfOtherLegs };
}

