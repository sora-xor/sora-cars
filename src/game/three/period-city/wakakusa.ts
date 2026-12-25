import { FLORA_KIND } from './flora';
import type { CityMeshBuilder } from './geometry';
import { hashInts, periodCityReach, poseAt, seeded, type PeriodCityLayout, type PeriodOpenRun } from './layout';

/** A low, open viewing shelter. The roof is carried on posts, so the
 * individual amber lights and the trees behind show through the bays. */
function shelter(b: CityMeshBuilder): void {
  b.tint('#847373').box('stone', -4, 4, -1.7, .32, 0, 3.8, 'b');
  b.tint('#563524').box('wall', -4.2, 4.2, .32, .54, -.2, 4);
  b.tint('#302637').gableRoof('roof', -4, 4, 0, 3.8, 3.3, 1.35, .86);
  b.tint('#50424a').box('roof', -4.95, 4.95, 4.58, 4.85, 1.72, 2.08);
  for (const z of [.2, 3.6]) {
    b.tint('#823a1b').box('wall', -4.6, 4.6, 2.9, 3.3, z - .16, z + .16);
    for (const x of [-3.7, -1.2, 1.2, 3.7]) {
      b.tint('#562823').box('wall', x - .12, x + .12, .52, 3.12, z - .12, z + .12, 'bt');
      b.tint('#a25226').box('wall', x - .33, x + .33, 2.72, 3, z - .32, z + .32);
    }
    b.animation = [0, 3];
    for (const x of [-2.5, 0, 2.5]) {
      b.tint('#ffd17a').box('lamp', x - .23, x + .23, 2.25, 2.88, z - .21, z + .21);
      b.tint('#40241d').box('metal', x - .2, x + .2, 2.18, 2.25, z - .19, z + .19);
    }
    b.animation = [0, 0];
  }
  for (const y of [.7, 1.35]) b.tint('#ac5029').box('wall', -3.8, 3.8, y, y + .14, 3.32, 3.51);
}

/** The grazed summit is inside the final hairpin. Follow the lawn on
 * the right with open groves, retaining clearings between the groups. */
export function wakakusa(b: CityMeshBuilder, layout: PeriodCityLayout, run: PeriodOpenRun, from: number, to: number): void {
  for (let p = Math.max(5580, Math.ceil(from / 3) * 3); p < to; p += 3) {
    const at = poseAt(layout.course, p), rng = seeded(hashInts(p, 1986, 733));
    const reach = periodCityReach(layout, p, run.side, 36);
    const place = (setback: number, margin: number) => {
      if (setback + margin > reach - 3) return false;
      const offset = (at.width + setback) * run.side;
      b.frame(at.x + Math.cos(at.heading) * offset, at.y - .08, at.z - Math.sin(at.heading) * offset,
        at.heading + run.side * Math.PI / 2);
      return true;
    };
    const summer = layout.course.storySummer;
    const tree = (scale: number) => {
      const gold = rng() > .46;
      b.plant(FLORA_KIND.maple, 0, -.24, 0, rng() * 6.28, scale,
        summer ? .12 : 1.24, summer ? .35 : gold ? .49 : .085, .035, Math.floor(rng() * 1000));
    };
    if (place(6 + rng() * 1.8, 2)) {
      if (p % 9 === 0 && p % 45 !== 0) tree(.91 + rng() * .54);
      for (let k = 0; k < 5; k++) {
        b.plant(FLORA_KIND.bush, rng() * 3.8 - 1.9, -.1, rng() * 2 - 1, rng() * 6.28, 1.6 + 1.7 * rng(),
          summer ? .1 : .42 + rng() * .55, .11 + rng() * .22, .027, Math.floor(rng() * 1000));
      }
    }
    if (p % 6 === 0 && place(4.82, 1.8)) {
      b.tint('#69422e').box('wall', -.08, .08, -.44, 1.41, -.09, .09, 'b');
      for (const y of [.54, 1.04]) b.box('wall', -3, 3, y, y + .12, -.05, .06);
      if (p % 18 === 0) {
        b.animation = [0, 3];
        b.tint('#ffc766').box('lamp', -.17, .17, 1.41, 1.85, -.17, .17);
        b.animation = [0, 0];
        b.tint('#342a34').box('roof', -.26, .26, 1.85, 1.97, -.26, .26);
      }
    }
    if ([5748, 5829, 5934, 6036, 6120].includes(p) && place(17, 7)) shelter(b);
    if (p % 6 === 0 && place(25 + 3 * rng(), 4)) tree(.96 + .85 * rng());
    b.frame(0, 0, 0, 0);
  }
}
