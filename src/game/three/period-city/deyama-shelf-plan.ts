import type { ArcadeGroundField } from '../arcade-ground';
import { poseAt, type PeriodCityCourse, type PeriodFootprint } from './layout';

export const SHELF = 2110;
export const SHELF_HALF = 6;
const clamp = (t: number) => Math.max(0, Math.min(1, t));

/** Approximation to the open curve between Deyama and Matsuyama tunnels
 * in the frame of the cantilevered section of Route 1. The line climbs
 * out of Deyama at 80 per mille, easing on the open curve. */
export function ledgeRail(z: number) {
  const t = (z - 2) / 85;
  const x = 14.2 + t * (-24 + t * (33 + 11 * t));
  const yaw = Math.atan((-24 + 66 * t + 33 * t * t) / 85);
  const h = 9.47 + 5.2 * t;
  return { x, h, yaw };
}

/** Hayakawa lies 35–38 m below the shelf, flowing towards the iron bridge. */
export const shelfRiver = (z: number) => ({
  x: -46 + 4.9 * Math.sin(z * .044), water: -36 + .054 * z,
});

export function reserveDeyamaShelf(course: PeriodCityCourse, reserve: (f: PeriodFootprint) => void) {
  const at = poseAt(course, SHELF), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const plot = (x: number, z: number, halfX: number, halfZ: number) =>
    reserve({ x: at.x + x * c + z * s, z: at.z - x * s + z * c, yaw: at.heading, halfX, halfZ });
  plot(-44, 4, 39, 49);
  for (let z = -15; z <= 105; z += 5) {
    const { x } = ledgeRail(z);
    plot(x + 2, z, 11, 5.1);
  }
}

export function deyamaShelfGround(field: ArcadeGroundField, course: PeriodCityCourse): ArcadeGroundField {
  const at = poseAt(course, SHELF), c = Math.cos(at.heading), s = Math.sin(at.heading);
  function sample(wx: number, wz: number) {
    const dx = wx - at.x, dz = wz - at.z;
    const base = field.sample(wx, wz);
    if (Math.abs(dx) > 110 || Math.abs(dz) > 126 || base.height === null) return base;
    const x = dx * c - dz * s, z = dz * c + dx * s;
    if (x < -4.5 && x > -96 && z > -60 && z < 68) {
      // Lower the terrain under the cantilever and make a continuous bank
      // with the 8 m terrain grid, including beneath the river surface.
      const { x: mid, water } = shelfRiver(z);
      const side = Math.abs(x - mid);
      const drop = Math.max(0, side - 10) * (x < mid ? 1.34 : .93);
      const weight = clamp(Math.min((z + 60) / 21, (68 - z) / 22, (x + 96) / 14, (-x - 4.5) / 3));
      return { ...base, strip: false, height: base.height + weight * (at.y + water - 2 + drop - base.height) };
    }
    if (x < 5 || x > 64 || z < -26 || z > 117) return base;
    const rail = ledgeRail(z);
    const width = Math.abs(x - rail.x);
    if (width > 13 || (base.beyond ?? 0) <= 1) return base;
    const cover = clamp((13 - width) / 6);
    return { ...base, height: Math.min(base.height, at.y + rail.h - 1.8 + (1 - cover) * 25) };
  }
  return { sample, heightAt: (x, z) => sample(x, z).height, clearOfOtherLegs: field.clearOfOtherLegs };
}
