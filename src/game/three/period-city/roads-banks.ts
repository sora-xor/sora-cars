import { hashInts, periodCityPlantingClear, poseAt, seeded, type PeriodCityLayout } from './layout';
import { roadPlantingClear } from './planting';
import type { Route } from './roads-plan';

const jizo: Partial<Record<Route, number[]>> = {
  nara: [-2980, 3566, 4694, -5156, 5966],
  aizu: [-7156, 7776],
  iroha: [-213, 1064, -2607, 3995, -5782, 6320],
  hakone: [703, 1580, 2456, 3356, -4949, 5684],
  nikko: [1812, -4750, 5163],
};

export interface Bank {
  model: 'jizo' | 'outcrop';
  p: number;
  x: number; y: number; z: number; yaw: number;
  sx: number; sy: number; sz: number;
}

// The wooded ribbons include both sides of the same hairpin. Fit three
// overlapping disks along the length of each rock to protect *all* road legs.
// A buried skirt allows some crossfall, but avoid bridging gullies in midair.
export function banks(layout: PeriodCityLayout, region: Route): Bank[] {
  const sites = jizo[region];
  if (!sites) return [];
  const result: Bank[] = [];
  const trySite = (p: number, side: number, shrine: boolean) => {
    if (p >= layout.course.length || !layout.open.some(r => r.side === side && r.district === 'forest' &&
      r.start + 8 < p && p < r.end - 8)) return;
    if (layout.crossings.some(c => Math.abs(c.p - p) < (c.half ?? c.span / 2) + 18)) return;
    const at = poseAt(layout.course, p), random = seeded(hashInts(86, Math.round(p), side));
    const d = at.width + (shrine ? 3.65 : 5.15 + random() * 1.8);
    const x = at.x + side * Math.cos(at.heading) * d, z = at.z - side * Math.sin(at.heading) * d;
    const yaw = at.heading + side * Math.PI / 2 + (random() - .5) * .35;
    const sx = shrine ? 1 : .75 + random() * .53;
    const sy = shrine ? 1 : .68 + random() * .91;
    const sz = shrine ? 1 : .66 + random() * .44;
    const radius = shrine ? 1.68 : Math.hypot(1.7 * sx, 2.4 * sz) + .28;
    const heights: number[] = [];
    for (const step of shrine ? [0] : [0, 3.35 * sx, -3.35 * sx]) {
      const wx = x + Math.cos(yaw) * step, wz = z - Math.sin(yaw) * step;
      if (!roadPlantingClear(layout.course, wx, wz, radius) ||
          !periodCityPlantingClear(layout, wx, wz, radius)) return;
      const y = layout.vegetationGroundHeightAt(wx, wz) ?? layout.groundHeightAt(wx, wz);
      if (y === null || !Number.isFinite(y) || y < at.y - 1.6 || y > at.y + (shrine ? 1.85 : 4.5)) return;
      heights.push(y);
    }
    if (Math.max(...heights) - Math.min(...heights) > 1.75 * sy) return;
    if (result.some(l => Math.hypot(l.x - x, l.z - z) < 8.3)) return;
    const y = shrine ? heights[0] + .15 : Math.min(heights[0], Math.min(...heights) + .52 * sy) - .12;
    result.push({ model: shrine ? 'jizo' : 'outcrop', x, y, z, yaw, p, sx, sy, sz });
  };
  for (const station of sites) trySite(Math.abs(station), Math.sign(station), true);
  if (region === 'aizu') return result;
  // Leave the lower terminus, funicular, waterfall and summit clear.
  const random = seeded(hashInts(1986, Math.floor(layout.course.length)));
  for (let p = 144; p < layout.course.length - 24; p += 75 + random() * 98) {
    if (region === 'iroha' && (p > 6580 || Math.abs(p - 570) < 70 || Math.abs(p - 3318) < 95)) continue;
    if (region === 'nara' && Math.abs(p - 4180) < 110) continue;
    const side = random() > .5 ? 1 : -1;
    trySite(p, side, false);
    if (random() < .48) trySite(p + 11.4, side, false);
  }
  return result;
}
