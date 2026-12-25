import { FLORA_KIND } from './flora';
import type { CityMeshBuilder } from './geometry';
import { hashInts, poseAt, seeded, type PeriodCityLayout, type PeriodSide } from './layout';
import { paperLamp } from './town-eaves';
import { riverFlowers } from './river-flowers';
import { STREET_LAMP } from '../world-gi';

/** The inn's public hand bath with a bamboo water spout, red chōchin
 * and plumes of steam rising between the sidewalk and the shop awning. */
function springBath(b: CityMeshBuilder, side: PeriodSide, phase: number) {
  const x = side * .83;
  b.tint('#9d8a8a').box('granite', x - .55, x + .55, -.12, .51, -.78, .78);
  for (const s of [-1, 1]) {
    b.tint('#ceb69d').box('granite', x + s * .47 - .08, x + s * .47 + .08, .51, .68, -.78, .78);
    b.box('granite', x - .39, x + .39, .51, .68, s * .7 - .08, s * .7 + .08);
  }
  b.tint('#518997').flat('lamp', x - .39, x + .39, -.62, .62, .61);
  const spout = x + .46 * side;
  b.tint('#a49c56').cylinder('metal', spout, .68, .21, .083, .73, 8);
  b.box('metal', Math.min(x, spout) - .05, Math.max(x, spout) + .05, 1.18, 1.27, .16, .26);
  b.tint('#82abb7').cylinder('lamp', x, .6, .21, .022, .58, 6);
  b.tint('#563329').box('metal', spout - .084, spout + .084, -.1, 3.43, -.71, -.54);
  b.box('metal', Math.min(x, spout) - .23, Math.max(x, spout) + .23, 3.24, 3.36, -.71, -.54, '');
  paperLamp(b, x, 3.24, -.63, true, 1.36, true);
  b.beacon(x, 2.53, -.63, 1.26, .16, .038, .74);
  b.colour.setRGB(.93, .58 + .2 * phase, .44);
  b.front('steam', x - 1.51, x + 1.51, .54, 4.22, .16);
  b.side('steam', x - .18 * side, -1.51, 1.51, .54, 3.37, side);
  // Warm exhaust hanging in the air above the eaves.
  const chimney = x + side * 6;
  b.colour.setRGB(.44, .31 + .17 * phase, .46);
  b.front('steam', chimney - 5, chimney + 5, 5.3, 17.6, 3.3);
}

export function riversideGardens(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number, nikko: boolean) {
  for (const station of [-79, -66, -48, -37, -26, -19, -8, 3, 16, 31, 49, 67, 87, 110, 124, 154, 176, 192]) {
    // The flower bed runs nearly two metres *ahead* of its anchor. End it
    // before the 22 m road lamps, 16 m lanterns and the cherry at the grid.
    const centre = station + 1;
    const lamp = Math.round(centre / STREET_LAMP.spacing) * STREET_LAMP.spacing;
    const lantern = Math.round(centre / 16) * 16;
    const p = Math.abs(centre - lamp) < 1.4 ? lamp - 2.7 : Math.abs(centre - lantern) < 1.4 ? lantern - 2.7
      : nikko && station === 3 ? 2 : station;
    if (p < from || p >= to) continue;
    const a = poseAt(layout.course, p), side = p < -17 ? -1 : 1;
    const offset = side * (a.width + 1.12);
    const rand = seeded(hashInts(3521, station));
    b.frame(a.x + offset * Math.cos(a.heading), a.y, a.z - offset * Math.sin(a.heading), a.heading);
    riverFlowers(b, side, nikko && !layout.course.storySummer, rand);
    b.tint('#a79a92').box('granite', .38 * side - .29, .38 * side + .29, -.14, .51, .13, 1.93);
    if (!nikko) {
      if ([-79, -48, -19, -8, 16, 49, 87, 124, 176].includes(station)) {
        b.frame(a.x + offset * Math.cos(a.heading) - Math.sin(a.heading), a.y,
          a.z - offset * Math.sin(a.heading) - Math.cos(a.heading), a.heading);
        springBath(b, side, rand());
      } else if (!layout.course.storySummer) {
        b.plant(FLORA_KIND.maple, side * 1.15, -.09, 0, rand() * 6, .93, 1.15, .25, .028, station);
      }
    }
  }
}
