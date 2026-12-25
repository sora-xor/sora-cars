import type { ArcadeGroundField } from '../arcade-ground';
import { poseAt, type PeriodCityCourse, type periodCityRouteFrame } from './layout';
import { NISHI_SANDO } from './nishi-sando-plan';

// The two car parks lie opposite one another. Keep their mouths
// aligned with the dropped kerbs, path to the hall and gaps in the rail.
export const KAIKAN_DRIVE = 2305;
export const OMOTE_SANDO = 2213;
export const COACH_COURT = { start: 2238, end: 2366, depth: 33 };
export const HALL_COURT = { start: 2234, end: 2392, depth: 40 };
export const YASUKAWA_OPENINGS = [
  { p: OMOTE_SANDO, side: -1, approach: 8 },
  { p: KAIKAN_DRIVE, side: 1, approach: 12 },
  { p: KAIKAN_DRIVE, side: -1, approach: 12 },
  { p: 2387, side: -1, approach: 5 },
  { p: NISHI_SANDO + 3, side: -1, approach: 13 },
] as const;

/** The two paved terraces follow the local grade. The ordinary hillside
 * blends in neighbouring stations, enough to bury stripes and wheels at
 * the backs of the bays. Keep a margin for the 8 m terrain triangles. */
export function yasukawaGround(field: ArcadeGroundField, course: PeriodCityCourse,
  frame: ReturnType<typeof periodCityRouteFrame>): ArcadeGroundField {
  const centre = poseAt(course, KAIKAN_DRIVE);
  function sample(x: number, z: number) {
    const ground = field.sample(x, z);
    if (ground.height === null || Math.abs(x - centre.x) > 155 || Math.abs(z - centre.z) > 155) return ground;
    const at = frame(x, z);
    if (!at || at.p < 2210 || at.p > 2420 || at.beyond <= 1) return ground;
    const { start, end, depth } = at.side < 0 ? COACH_COURT : HALL_COURT;
    const road = poseAt(course, at.p), d = at.beyond + road.width;
    const edge = Math.max(start - at.p, at.p - end, d - depth);
    const cut = Math.max(0, Math.min(1, (at.beyond - 1) / 4, (14 - edge) / 7));
    let height = ground.height + Math.min(0, road.y - .22 - ground.height) * cut;
    // Continue the upper landing of the western steps into a wooded bank.
    if (at.side < 0 && at.p > end + 9 && d > 22) {
      const rise = Math.max(0, Math.min(1, (d - 22) / 27, (92 - d) / 27, (12 - Math.abs(at.p - 2387)) / 7));
      height = Math.max(height, road.y - .22 + 7.6 * rise);
    }
    return { ...ground, height };
  }
  return { sample, heightAt: (x, z) => sample(x, z).height, clearOfOtherLegs: field.clearOfOtherLegs };
}

/** The village and villa supply their own planting, walls and advertising. */
export function nikkoFrontage(p: number, side: number) {
  return side > 0 ? p >= 1930 && p < 2400 || p >= 2925 && p <= 3146 : p >= 1990 && p <= 2510;
}

// Isolated garden trees and the mountain stands. The old illustrated
// avenue and its lanterns belong to the earlier course.
export const MOUNTAIN_BLOSSOM = [[4052, 4118], [4230, 4270], [4664, 4730], [4890, 4920], [5125, 5198]] as const;
export const NIKKO_BLOSSOM = [[2084, 2114], [2255, 2280], [2996, 3022], ...MOUNTAIN_BLOSSOM] as const;

