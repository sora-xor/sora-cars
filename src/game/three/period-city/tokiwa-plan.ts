import type { ArcadeGroundField } from '../arcade-ground';
import type { PeriodCityPose } from './layout';

/** The 1934 crossing just before the apex, in metres along Route 1.
 * Here local X runs up the ravine and Z uphill along the road. */
export const TOKIWA = 2650;
export const TOKIWA_HALF = 4.5;
export const POOL = -1.65;
export const CREST = POOL + 6;

/** The stream leaves the inside of the hairpin through the narrow tongue
 * of land between the two legs, then turns down towards the Hayakawa. */
export function channel(x: number) {
  const d = Math.max(0, -x - 7);
  return {
    z: -d * (.14 + .013 * d),
    half: 1.8 + .047 * d + .15 * Math.sin(d * .75),
    water: POOL + (Math.min(6, x) - 6) * .054 - Math.min(1, d * .8) * 1.25 - .18 * d,
  };
}

/** Follow the channel rather than cutting both legs at the same road
 * station. Keep enough ground underneath the return leg's outer verge. */
export function tokiwaGround(field: ArcadeGroundField, at: PeriodCityPose): ArcadeGroundField {
  const c = Math.cos(at.heading), s = Math.sin(at.heading);
  const sample = (wx: number, wz: number) => {
    const dx = wx - at.x, dz = wz - at.z;
    if (Math.abs(dx) < 62 && Math.abs(dz) < 62) {
      const x = dx * c - dz * s, z = dx * s + dz * c;
      if (x > -42 && x < 10) {
        const stream = channel(x), outside = Math.abs(z - stream.z) - stream.half;
        if (outside < .38) return { height: null, strip: false };
        if (outside < 8 && x < -6) {
          const h = field.sample(wx, wz);
          if (h.height !== null && (h.beyond ?? 0) > 2) {
            const t = Math.min(1, (h.beyond! - 2) * .22, (8 - outside) / 5, (42 + x) / 5);
            return { ...h, height: h.height + (at.y + stream.water + 2 - h.height) * t };
          }
          return h;
        }
      }
    }
    return field.sample(wx, wz);
  };
  return { sample, heightAt: (x, z) => sample(x, z).height, clearOfOtherLegs: field.clearOfOtherLegs };
}
