import type { ArcadeGroundField } from '../arcade-ground';
import { poseAt, type PeriodCityCourse } from './layout';

/** Asahi-bashi. Shin-Asahi-bashi runs beside it on the driver's right and joins the road again on either bank. */
export const ASAHI = 490;
/** Where the 1967 bridge ends and where its roadway has run into the road, in metres either side of the middle. */
export const LANDING = { from: 21, to: 43 } as const;
const OUTER = 11.4, STEP = 2;

/** How far the junction's paving reaches past the edge of the road, `d` metres from the middle of the bridge. */
export function landingReach(d: number): number {
  const t = Math.min(1, Math.max(0, (Math.abs(d) - LANDING.from) / (LANDING.to - LANDING.from)));
  return OUTER * (1 - t) + .48 * t;
}

/** The hillside on the Tōnosawa bank began to climb inside the junction. Its 8 m cells came up through the paving there
 * as a strip of soil. Hold the ground just under the paving, then let it climb from a couple of metres behind it. */
export function asahiLandingGround(field: ArcadeGroundField, course: PeriodCityCourse): ArcadeGroundField {
  const middle = poseAt(course, ASAHI), rows: { x: number; y: number; z: number; c: number; s: number; width: number; reach: number }[] = [];
  // The rows past the junction carry no paving. They keep the grade: the road climbs three metres in this stretch.
  for (const end of [-1, 1]) for (let d = LANDING.from - 4; d <= LANDING.to + 24; d += STEP) {
    const a = poseAt(course, ASAHI + end * d);
    rows.push({ x: a.x, y: a.y, z: a.z, c: Math.cos(a.heading), s: Math.sin(a.heading), width: a.width, reach: d <= LANDING.to ? landingReach(d) : -1 });
  }
  const sample = (wx: number, wz: number) => {
    const h = field.sample(wx, wz);
    if (h.height === null || Math.abs(wx - middle.x) > 90 || Math.abs(wz - middle.z) > 90 || (h.beyond ?? 0) <= 1) return h;
    let gap = Infinity, abreast = Infinity, y = 0;
    for (const r of rows) {
      const dx = wx - r.x, dz = wz - r.z, along = Math.abs(dx * r.s + dz * r.c), across = -(dx * r.c - dz * r.s) - r.width;
      if (along < abreast) { abreast = along; y = r.y; }
      if (r.reach > 0) gap = Math.min(gap, Math.max(along - STEP / 2, across - r.reach, -across));
    }
    // Every corner of a cell that touches the paving has to be down, or the cell slopes up through it.
    const t = Math.min(1, Math.max(0, (18 - gap) / 9)), under = y - .12;
    return h.height > under && t > 0 ? { ...h, height: h.height + (under - h.height) * t * t * (3 - 2 * t) } : h;
  };
  return { sample, heightAt: (x, z) => sample(x, z).height, clearOfOtherLegs: field.clearOfOtherLegs };
}
