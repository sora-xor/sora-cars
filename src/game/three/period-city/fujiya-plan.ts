import type { ArcadeGroundField } from '../arcade-ground';
import { poseAt, type PeriodCityCourse } from './layout';

/** Across the drive, positive X is downhill along Route 1. The drive
 * climbs the five metre difference to the street round the corner. */
export const FUJIYA_GATE = 6288;
export const FUJIYA_EXIT = 6370;
export const COURT = 5.1;

export function fujiyaGround(field: ArcadeGroundField, course: PeriodCityCourse): ArcadeGroundField {
  const at = poseAt(course, FUJIYA_GATE), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const sample = (wx: number, wz: number) => {
    const h = field.sample(wx, wz);
    const dx = wx - at.x, dz = wz - at.z;
    if (Math.abs(dx) > 110 || Math.abs(dz) > 110 || h.height === null || (h.beyond ?? 0) <= 1.22) return h;
    const x = -dx * s - dz * c, z = dx * c - dz * s;
    if (x < -50 || x > 52 || z < 4 || z > 86) return h;
    // Keep the dining room and the two western cottages on the same
    // bench as the porch, then blend back to the slopes behind them.
    const reach = Math.min(1, (.1 * (x + 50)), .13 * (52 - x), .15 * (86 - z), (z - 4) * .18);
    const house = Math.min(COURT - .36, (z - 5) * .16 - .17);
    const grade = x < -4 && z < 19 ? Math.min(house, .42) : x > 6 ? Math.min(house, (z - 13) * .25 + .65) : house;
    const weight = Math.min(reach, (h.beyond! - 1.22) * .24);
    let height = h.height + (at.y + grade - h.height) * weight;
    // Both mouths meet the asphalt at the actual road grade. The court
    // mesh bridges the resulting narrow channel through the terrain.
    if (Math.abs(x) < 5 || (x < -26 && Math.abs(z - 41) < 5)) {
      const lip = Math.abs(x) < 5 ? house - x * .06 : COURT - .4 + (z - 41) * .08;
      height = Math.min(height, at.y + lip);
    }
    return { ...h, height };
  };
  return { sample, heightAt: (x, z) => sample(x, z).height, clearOfOtherLegs: field.clearOfOtherLegs };
}
