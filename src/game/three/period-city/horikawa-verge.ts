import { STREET_LAMP } from '../world-gi';
import { fixtureStation } from './fixtures';
import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { kyotoOpening } from './kyoto-sites';
import { hashInts, periodCityPlantingClear, seeded, type PeriodCityLayout } from './layout';
import { at, SIDEWALK, strip, UP, type Section } from './open-ground';
import { roadPlantingClear } from './planting';
import { KERB_PROFILE, shopPools } from './shop-light';
import { streetCrossings } from './street';

const front = (s: Section): Vec3 => [-s.cx, 0, -s.cz];

/** Light under a Horikawa street lamp. The tiled eave cuts off the top
 * of the wash. The falloff continues across the sloping paving and kerb.
 * Use the lamp's course metres for the whole pool, including either side
 * of a chunk seam. The pool material fades out by day. */
function lampWash(b: CityMeshBuilder, s: Section, t: Section, wall: number, lamp: number) {
  if (!shopPools.value || lamp < s.p - 6 || lamp > t.p + 6) return;
  const kept = b.print;
  b.print = [.5 + (s.p - lamp) / 12, 1, .5 + (t.p - lamp) / 12, 0];
  b.colour.setRGB(1.16, 0, 1.25);
  strip(b, 'pool', s, t, () => wall - .03, .46, () => wall - .03, 2.72, front);
  b.colour.setRGB(.86, 0, 2.5);
  strip(b, 'pool', s, t, () => SIDEWALK, .088, () => wall - .23, .088, () => UP);
  b.colour.setRGB(.77, 0, 1.3);
  const k = KERB_PROFILE;
  strip(b, 'pool', s, t, () => k.walkFrom, k.top + .012, () => k.walkTo, k.top + .012, () => UP);
  // A tighter amber core (the lantern colour in POOL_HUES). The raised
  // plaster rules catch a glint of reflected light on their upper edges.
  if (lamp >= s.p - 3.5 && lamp <= t.p + 3.5) {
    b.print = [.5 + (s.p - lamp) / 7, 1, .5 + (t.p - lamp) / 7, 0];
    b.colour.setRGB(2 * 3 + 1.95, 0, 2.26);
    strip(b, 'pool', s, t, () => wall - .031, .46, () => wall - .031, 2.72, front);
    b.colour.setRGB(.82, 0, .5);
    for (const y of [1.1, 1.55, 2, 2.45])
      strip(b, 'pool', s, t, () => wall - .032, y + .035, () => wall - .032, y + .1, front);
  }
  b.print = kept;
}

/** Young oaks in granite tree wells. Keep the approach to each gate open.
 * All the trees along the walk share one instanced template per chunk. */
function oak(b: CityMeshBuilder, layout: PeriodCityLayout, s: Section) {
  if (kyotoOpening(s.p, -1)) return;
  const random = seeded(hashInts(s.p, 1969));
  const [x, y, z] = at(s, 2.74, 0);
  if (!periodCityPlantingClear(layout, x, z, 1.8) || !roadPlantingClear(layout.course, x, z, 1.8)) return;
  b.frame(x, y, z, Math.atan2(s.cx, s.cz));
  const scale = .74 + random() * .2;
  b.plant(FLORA_KIND.maple, 0, .22, 0, random() * Math.PI * 2, scale, .16, .38, .08, 0);
  b.tint('#948778').box('granite', -.99, .99, .05, .25, -.61, .61, 'b');
  b.tint('#413630').flat('ground', -.86, .86, -.49, .49, .26);
  b.frame(0, 0, 0, 0);
}

/** Detail the closed bays of the temple wall on the west side of Horikawa. */
export function horikawaVerge(b: CityMeshBuilder, layout: PeriodCityLayout, s: Section, t: Section, wall: number) {
  b.tint('#91847c');
  strip(b, 'stone', s, t, () => SIDEWALK, .078, () => wall - .19, .078, () => UP);
  b.tint('#ae9680');
  strip(b, 'granite', s, t, () => wall - .22, .46, () => wall, .46, () => UP);
  b.tint('#48383a');
  strip(b, 'wall', s, t, () => wall - .046, 3.08, () => wall - .046, 3.32, front);

  const { course } = layout, crossings = streetCrossings(layout);
  const step = course.length / Math.ceil(course.length / STREET_LAMP.spacing);
  const nearest = Math.round((s.p + t.p) / (2 * step)) * step;
  const lamp = fixtureStation(nearest, -1, crossings, layout.crossings, layout.landmarks, course.length);
  if (lamp !== null) lampWash(b, s, t, wall, lamp);
  // Stone lanterns occupy every sixteenth metre. Keep the beds between
  // them, clear of lamp posts and the walk from the zebra crossings.
  if (s.p % 16 === 8 && (lamp === null || Math.abs(s.p - lamp) > 3.6)
    && crossings.every(p => Math.abs(p + 2 - s.p) > 5)) oak(b, layout, s);
}
