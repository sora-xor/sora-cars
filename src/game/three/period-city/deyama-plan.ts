import type { ArcadeGroundField } from '../arcade-ground';
import type { PeriodCityPose } from './layout';

/** Route 1 crosses under the railway before turning. The GSI map puts the
 * suspension bridge about 48.5 m downhill. See the Hakone route notes. */
export const DEYAMA = 1932;
export const DEYAMA_RAIL = 8.28;
export const DEYAMA_WIRE = DEYAMA_RAIL + 4.96;
export const DEYAMA_DRIVE = DEYAMA - 48.5;
export const suspensionZ = (x: number) => DEYAMA_DRIVE - DEYAMA - x * .044;

/** The short, deep cut has its own river and bank mesh. A rectangle in the
 * railway frame avoids the overlaps at the sharp bend above the crossing.
 * The near bank stays well clear of the roadside ditch, even on the bend. */
export function deyamaGround(field: ArcadeGroundField, at: PeriodCityPose): ArcadeGroundField {
  const c = Math.cos(at.heading), s = Math.sin(at.heading);
  function gorge(x: number, z: number) {
    const u = x - at.x, v = z - at.z;
    if (Math.abs(u) > 125 || Math.abs(v) > 125) return false;
    const across = u * c - v * s, along = u * s + v * c;
    return across < -10 && across > -101 && along > -68 && along < 56;
  }
  return {
    heightAt: (x, z) => gorge(x, z) ? null : field.heightAt(x, z),
    sample: (x, z) => gorge(x, z) ? { height: null, strip: false } : field.sample(x, z),
    clearOfOtherLegs: field.clearOfOtherLegs,
  };
}
