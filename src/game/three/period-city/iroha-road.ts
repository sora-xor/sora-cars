import { akechiTunnel } from './akechi-tunnel';
import type { CityMeshBuilder } from './geometry';
import { cascadeFrame, irohaFalls } from './iroha-falls';
import { irohaIncline } from './iroha-incline';
import { overlookTrees } from './iroha-lookout';
import { AKECHI_TUNNEL, CASCADE, INCLINE, UMAGAESHI } from './iroha-sites';
import { type PeriodCityLayout, poseAt } from './layout';
import { umagaeshi } from './umagaeshi';

export function irohaRoad(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number): void {
  const contains = (p: number) => from <= p && p < to && p < layout.course.length;
  const lookout = layout.street.kurokamidaira;
  if (lookout && contains(lookout.apex)) overlookTrees(b, layout);
  if (contains(UMAGAESHI)) umagaeshi(b, layout.course);
  if (contains(INCLINE)) {
    const at = poseAt(layout.course, INCLINE), yaw = at.heading - Math.PI / 2, d = at.width + 11.5;
    b.frame(at.x + d * Math.sin(yaw), at.y, at.z + d * Math.cos(yaw), yaw + .79);
    irohaIncline(b, !!layout.course.storySummer);
  }
  if (contains(CASCADE)) {
    const at = cascadeFrame(layout.course);
    b.frame(at.x, at.y, at.z, at.yaw);
    irohaFalls(b, !!layout.course.storySummer);
  }
  if (contains(AKECHI_TUNNEL)) {
    const at = poseAt(layout.course, AKECHI_TUNNEL), yaw = at.heading + Math.PI / 2;
    b.frame(at.x + 30 * Math.sin(yaw), at.y + 1.72, at.z + 30 * Math.cos(yaw), yaw - .57);
    akechiTunnel(b, !!layout.course.storySummer);
  }
  b.frame(0, 0, 0, 0);
}
