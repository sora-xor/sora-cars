import type { ArcadeGroundField } from '../arcade-ground';
import { poseAt, type PeriodCityCourse } from './layout';

export const NARAYA = 6240;
export const COURT = -1.32;

/** The inn's front court is a low shelf on the valley side. In the
 * inn's frame, X runs uphill along Route 1 and Z into the valley. */
export function narayaGround(field: ArcadeGroundField, course: PeriodCityCourse): ArcadeGroundField {
  const at = poseAt(course, NARAYA), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const sample = (wx: number, wz: number) => {
    const h = field.sample(wx, wz);
    const dx = wx - at.x, dz = wz - at.z;
    if (h.height === null || Math.abs(dx) > 99 || Math.abs(dz) > 99 || (h.beyond ?? 0) < 1.5) return h;
    const x = dx * s + dz * c, z = dz * s - dx * c;
    if (z < 5 || z > 85 || x < -70 || x > 40) return h;
    const shelf = Math.max(18 - z, z - 63, -48 - x, x - 17);
    const descent = Math.max(6 - z, z - 27, Math.abs(x) - 7);
    const weight = Math.min(1, Math.max(0, 1 - Math.min(shelf, descent) / 15), (h.beyond! - 1.5) / 3);
    if (weight <= 0) return h;
    const level = at.y + COURT - .74;
    return { ...h, height: h.height + (level - h.height) * weight };
  };
  return { sample, heightAt: (x, z) => sample(x, z).height, clearOfOtherLegs: field.clearOfOtherLegs };
}
