import { FLORA_KIND } from './flora';
import type { CityMeshBuilder } from './geometry';
import { NISHI } from './kyoto-sites';
import { hashInts, periodCityPlantingClear, seeded, type PeriodCityLayout } from './layout';
import { at, SIDEWALK, strip, UP, type Section } from './open-ground';

type Lantern = (b: CityMeshBuilder, scale: number) => void;
const gates = [{ p: NISHI.gate, half: 14, hall: 43 }, { p: NISHI.amida, half: 11, hall: 47 }];
export const nishiCut = gates.flatMap(({ p, half }) => [p - half, p + half]);
export const nishiOpening = (station: number) => gates.some(({ p, half }) => Math.abs(station - p) < half);

function grove(b: CityMeshBuilder, layout: PeriodCityLayout, s: Section) {
  const random = seeded(hashInts(144, s.p));
  // A low, open canopy in front of each hall. Leave room for the roof
  // overhangs and the oblique view of the timberwork through each opening.
  for (const row of [0, 1, 2]) {
    if (row && random() < .4 || !row && s.p % 8) continue;
    const d = [9, 21, 40][row] + random() * (row ? 10 : 6);
    if (d + 4 > s.reach || gates.some(({ p, half }) =>
      Math.abs(s.p - p) < half + 6 || !row && s.p < p && s.p > p - 35)) continue;
    const [x, y, z] = at(s, d, -.075);
    if (!periodCityPlantingClear(layout, x, z, 3.6)) continue;
    const r = random(), maple = r < .49, cedar = r > .77, autumn = maple && !layout.course.storySummer;
    const size = (cedar ? .75 : 1.25) + .54 * random() + row * .09;
    b.plant(maple ? FLORA_KIND.maple : cedar ? FLORA_KIND.cedar : FLORA_KIND.pine,
      x, y, z, random() * 6.28, size, autumn ? 1.1 : .16,
      autumn ? .13 + .39 * random() : .32 + .16 * random(), autumn ? .039 : .096, Math.floor(random() * 1000));
  }
}

/** Horikawa. Two separate flagstone walks cross a single gravel court.
 * The gate models carry their own stairs. The paths follow the grade of
 * the road, including where a gate and its walk load in different chunks. */
export function nishiCourt(b: CityMeshBuilder, layout: PeriodCityLayout, list: Section[], wall: number, lantern: Lantern) {
  const print = b.print;
  for (let i = 0; i + 1 < list.length; i++) {
    const s = list[i], t = list[i + 1], mid = (s.p + t.p) / 2;
    b.tint('#918476');
    strip(b, 'ground', s, t, () => SIDEWALK, -.064, a => a.reach, -.064, () => UP);
    const gate = gates.find(({ p, half }) => Math.abs(mid - p) < half);
    const yaw = Math.atan2(s.cx, s.cz);
    if (gate) {
      const walk = Math.abs(mid - gate.p) < 7;
      b.tint(walk ? '#aea392' : '#938879');
      strip(b, 'granite', s, t, () => SIDEWALK, .05, () => walk ? gate.hall + 3 : 16, .05, () => UP);
      b.tint('#675b54');
      strip(b, 'wall', s, t, () => SIDEWALK, -.1, () => SIDEWALK, .05, a => [-a.cx, 0, -a.cz]);
    }
    if (nishiCut.includes(s.p)) {
      // Dressed ends of the plaster wall and heavy projecting cap stones.
      b.frame(...at(s, wall, 0), yaw);
      b.tint('#918377').box('granite', -.42, .42, -.18, .56, -.55, 1.32);
      b.tint('#c1b199').box('granite', -.34, .34, .56, 3.45, -.39, 1.23);
      b.tint('#49434a').box('roof', -.58, .58, 3.45, 3.72, -.69, 1.55);
      b.tint('#756961').box('stone', -.46, .46, 3.72, 4.07, -.54, 1.4);
      b.frame(0, 0, 0, 0);
    }
    if (s.p % 4) continue;
    grove(b, layout, s);
    if (gate) {
      if (Math.abs(s.p - gate.p) < 7 || Math.abs(s.p - gate.p) >= 11) continue;
      for (const d of [4.6, 29, 37]) {
        const size = d < 5 ? 1.45 : 1.16;
        b.frame(...at(s, d, d < 5 ? .05 : -.06), yaw);
        lantern(b, size);
        b.beacon(0, 1.54 * size, 0, 1.51, .69, .24, .67);
      }
    } else if (s.p % 16 === 0 && gates.every(({ p, half }) => Math.abs(s.p - p) > half + 3)) {
      // Warm spill from the stone lanterns onto the plaster at dusk.
      b.frame(...at(s, wall, 0), yaw);
      b.colour.setRGB(.31, 0, -1);
      b.print = [0, 2.3, 1, 0];
      b.front('pool', -3.4, 3.4, .48, 1.4, -.044);
      b.print = [0, 0, 1, 3.6];
      b.front('pool', -3.4, 3.4, 1.4, 3.21, -.044);
      b.beacon(0, 1.39, -1.3, 1.35, .58, .16, .37);
      b.print = print;
    }
    b.frame(0, 0, 0, 0);
  }
}
