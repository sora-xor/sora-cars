import type { ArcadeGroundField } from '../arcade-ground';
import { poseAt, type PeriodCityCourse } from './layout';

export const MIYA = 6000;
export const MIYA_FORK = 6350;
export const PLATFORM = 20.8;
const unit = (n: number) => Math.max(0, Math.min(1, n));

/** In the frame at the station turn, +X is inland and +Z follows Route 1.
 * After the elbow the single lane doubles back towards Yumoto. */
export function stationLane(z: number) {
  const d = Math.max(0, -z - 11);
  return { x: 14 + .24 * Math.max(0, Math.min(88, d - 19)),
    y: .96 + (PLATFORM - .96) * unit(d / 107) };
}

export function miyanoshitaGround(field: ArcadeGroundField, course: PeriodCityCourse): ArcadeGroundField {
  const at = poseAt(course, MIYA), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const fork = poseAt(course, MIYA_FORK), fc = Math.cos(fork.heading), fs = Math.sin(fork.heading);
  const sample = (wx: number, wz: number) => {
    const h = field.sample(wx, wz);
    // The arm for Gotemba gains height more gently than the main road.
    // Carry that grade through the adjoining bank, retaining both shoulders.
    if (h.height !== null && (h.beyond ?? 0) > 1 && Math.abs(wx - fork.x) < 83 && Math.abs(wz - fork.z) < 83) {
      const u = wx - fork.x, v = wz - fork.z, x = -u * fc + v * fs, z = u * fs + v * fc;
      const offset = z - (x * .6 - 4);
      const t = unit(Math.min((h.beyond! - 1) / 2, (18 - Math.abs(offset)) / 8, (70 - x) / 11, (x - 3) / 3));
      if (t > 0) {
        const y = fork.y + .03 * (x - 11) - .47 + (x < 11 ? offset * .049 : 0);
        return { ...h, height: h.height + (y - h.height) * t };
      }
    }
    const dx = wx - at.x, dz = wz - at.z;
    if (Math.abs(dx) > 220 || Math.abs(dz) > 220 || h.height === null || (h.beyond ?? 0) < 2) return h;
    const x = dx * c - dz * s, z = dx * s + dz * c;
    if (x < 0 || x > 91 || z < -192 || z > 29) return h;
    // The railway bench is nearly level. Leave the steep lower face to
    // the retaining wall, with space for the shops at the road's level.
    const lane = stationLane(z);
    const upper = unit((x - lane.x - 3) / Math.max(2, 40 - lane.x - 3));
    const shelf = lane.y - .85 + upper * (PLATFORM - lane.y - .9);
    const lower = Math.min(1, Math.max(0, (x - lane.x + 8) / 5));
    const height = at.y + Math.min(0, z * .015) * (1 - lower) + lower * shelf - 1.6 * (1 - lower);
    const t = unit(Math.min((h.beyond! - 2) / 4, (91 - x) / 28, (z + 192) / 27, (29 - z) / 24, x / 5));
    return { ...h, height: h.height + (height - h.height) * t };
  };
  return { sample, heightAt: (x, z) => sample(x, z).height, clearOfOtherLegs: field.clearOfOtherLegs };
}
