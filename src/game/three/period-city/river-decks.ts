import type { CityMeshBuilder } from './geometry';
import { poseAt, type PeriodCityLayout } from './layout';
import { paperLamp } from './town-eaves';

// These are also the stations of the stationary figures in people.ts. Leave
// space around the race standards and both ends of the crossing under the grid.
export const RIVER_DECKS = [-76, -56, -43, -32, -22, -3, 12, 28, 50, 71, 88, 112, 139, 158, 185, 201] as const;

/** Timber platforms cantilevered over the river at the inn stops. The guard
 * rail stays between the spectators and the road. The lanterns sit behind them. */
export function riverDecks(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number): void {
  for (const p of RIVER_DECKS) {
    if (p < from || p >= to) continue;
    const pose = poseAt(layout.course, p), side = p < -17 ? 1 : -1;
    const x = side * (pose.width + 1.55), outer = x + side * .92;
    b.frame(pose.x, pose.y, pose.z, pose.heading);
    b.tint('#754236').box('metal', x - 1, x + 1, -.12, .18, -3.1, 3.1, '');
    b.tint('#7b3627');
    for (const h of [.57, 1.15]) {
      b.box('metal', outer - .07, outer + .07, h, h + .105, -3, 3);
      for (const z of [-3, 3]) b.box('metal', x - .89, x + .89, h, h + .105, z - .06, z + .06);
    }
    for (const z of [-3, 0, 3]) {
      b.tint('#543039').box('metal', outer - .09, outer + .09, -5.5, 1.33, z - .09, z + .09);
      b.tint('#d3a360').box('metal', outer - .11, outer + .11, 1.33, 1.41, z - .11, z + .11);
    }
    const end = p % 2 ? -3 : 3, lamp = outer - .78 * side;
    b.tint('#3f2531').box('metal', outer - .071, outer + .071, 1.41, 3.12, end - .07, end + .07);
    b.box('metal', lamp - .48, lamp + .48, 2.96, 3.06, end - .054, end + .054);
    b.box('metal', outer - .46, outer + .46, 2.96, 3.06, end - .054, end + .054);
    paperLamp(b, lamp, 2.98, end, true, .91);
    b.beacon(lamp, 2.49, end, 1.52, .12, .027, .52);
  }
  b.frame(0, 0, 0, 0);
}
