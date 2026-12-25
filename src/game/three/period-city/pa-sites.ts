import { STREET_LAMP } from '../world-gi';
import { periodCityPlantingClear, poseAt, type PeriodCityLayout, type PeriodDistrict } from './layout';
import { roadPlantingClear } from './planting';
import { lampFittingClear, streetCrossings } from './street';

const STREETS = new Set<PeriodDistrict>(['kanda', 'residential', 'town', 'office', 'government', 'onsen', 'nikko', 'harbour', 'freight-yard']);
// Enclose the four corners of the fitting in a circle for the road and lot
// tests. In lamp-local metres the assembly spans ±.68 X and −1.10 to +.14 Z.
const centre = (-1.10 + .14) / 2, radius = Math.hypot(.68, (1.10 + .14) / 2);

/** One pair of horns and club lightbox every fourth lamp along inhabited
 * streets, alternating pavements. Store signed station indices (+ left)
 * so recycling or sorting the lamp pool cannot move an installation. */
export function paSites(layout: PeriodCityLayout): Set<number> {
  const { course, street, landmarks, crossings, railApproaches } = layout;
  const count = Math.max(1, Math.ceil(course.length / STREET_LAMP.spacing));
  const step = course.circuit ? course.length / count : STREET_LAMP.spacing;
  // Station one is the first after the line. Leave the same gap across a lap.
  const last = course.circuit ? count - 3 : Math.floor((course.length - 20) / step);
  const zebras = streetCrossings(layout);
  const approaches = [...landmarks, ...railApproaches, ...(street.approaches ?? [])];
  const sites = new Set<number>();
  for (let i = 1; i <= last; i += 4) {
    const side = i % 8 === 1 ? 1 : -1, p = i * step;
    if (!STREETS.has(layout.districtAt(p, side)) || !lampFittingClear(layout, p, side)) continue;
    const distance = (q: number) => {
      const d = p - q;
      return Math.abs(course.circuit ? d - course.length * Math.round(d / course.length) : d);
    };
    // Keep the signals, guide plates and stairs readable. This also avoids
    // the lamp stations that are shifted to the ends of zebra crossings.
    if (zebras.some(z => distance(z + 2) < 11)
      || street.footbridges.some(f => distance(f) < 12)
      || street.guides.some(g => distance(g.p) < 10)
      || street.arches?.some(a => distance(a.p) < 14)
      || crossings.some(b => distance(b.p) < (b.half ?? 11) + 4)
      || landmarks.some(l => l.side === side && l.clearance < 6 && distance(l.p) < l.length / 2 + 3)
      || approaches.some(a => a.side === side && a.approach && distance(a.p + (a.approachOffset ?? 0)) < a.approach / 2 + 3)) continue;
    const at = poseAt(course, p);
    if ([-8, 8].some(offset => {
      const turn = poseAt(course, p + offset).heading - at.heading;
      return Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > .17;
    })) continue;
    const lateral = side * (at.width + STREET_LAMP.clearance + centre);
    const x = at.x + lateral * Math.cos(at.heading), z = at.z - lateral * Math.sin(at.heading);
    if (roadPlantingClear(course, x, z, radius) && periodCityPlantingClear(layout, x, z, radius)) sites.add(side * i);
  }
  return sites;
}
