import { TOKIWA, TOKIWA_HALF } from './tokiwa-plan';

/** These sections of Route 1 have their own cutting, masonry or apron.
 * The two sides can start and finish on different turns. All distances
 * here are on the reconstructed Hakone road only. */
export const inOhiradaiCurve = (p: number) => p >= 4095 && p < 4195;

// No chevron post in the little guard pipe or in front of the fall.
export const hakoneFurniture = (p: number) => inOhiradaiCurve(p) || Math.abs(p - TOKIWA) < TOKIWA_HALF + 2;

export function hakoneRoadside(p: number, side: number): boolean {
  if (inOhiradaiCurve(p)) return true;
  if (side > 0 && (p >= 4950 && p < 5145 || p >= 5835 && p < 6010 || p >= 6236 && p < 6416)) return true;
  if (side < 0 && (p >= 5900 && p < 6002 || p >= 6170 && p < 6384)) return true;
  if (side > 0) return p >= 2074 && p < 2248 || p >= 2608 && p < 2700;
  return p >= 2084 && p < 2152 || p >= 2624 && p < 2702;
}
