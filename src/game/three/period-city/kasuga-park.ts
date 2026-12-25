import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3 } from './geometry';
import { hashInts, KASUGA_SHELTERS, kasugaWalk, periodCityPlantingClear, poseAt, seeded, type PeriodCityLayout } from './layout';
import type { Section } from './open-ground';

/** The gravel path curves in and out along the deer lawn. Leave an open
 * approach across the grass at the torii and at the breaks in the edging. */
const entrances = [1448, 1524, 1636, 1740, 1824, 1956, 2032, 2156, 2236];

/** Open azumaya. The roof hips, dark underside and cap follow the same
 * four posts, with a timber bench spanning the two rear supports. */
function shelter(b: CityMeshBuilder): void {
  b.tint('#928c80').box('stone', -3.2, 3.2, -.84, .21, -1.75, 1.75, 'b');
  for (const x of [-2.68, 2.68]) {
    for (const z of [-1.31, 1.31]) {
      b.tint('#655d5a').box('stone', x - .24, x + .24, .21, .57, z - .24, z + .24, 'bt');
      b.tint('#583227').box('metal', x - .125, x + .125, .57, 3.02, z - .125, z + .125, 'bt');
      b.tint('#995333').box('metal', x - .34, x + .34, 2.75, 2.96, z - .27, z + .27, 'bt');
    }
    b.box('metal', x - .16, x + .16, 2.95, 3.19, -2.12, 2.12);
    b.box('metal', x - .13, x + .13, .49, .66, .53, 1.37);
  }
  b.tint('#895232');
  for (const z of [.57, .89, 1.21]) b.box('metal', -2.94, 2.94, .66, .773, z, z + .29);
  for (const z of [-1.31, 1.31]) b.box('metal', -3.62, 3.62, 3.12, 3.32, z - .13, z + .13);
  b.tint('#352729').box('metal', -3.78, 3.78, 3.31, 3.47, -2.36, 2.36, 't');
  b.tint('#464558');
  for (const s of [-1, 1]) {
    b.face('roof', [[-3.8, 3.47, s * 2.38], [3.8, 3.47, s * 2.38], [1.42, 4.85, 0], [-1.42, 4.85, 0]], [0, .865, s * .502]);
    b.face('roof', [[s * 3.8, 3.47, -2.38], [s * 3.8, 3.47, 2.38], [s * 1.42, 4.85, 0]], [s * .502, .865, 0]);
  }
  b.tint('#353344').box('roof', -1.61, 1.61, 4.78, 5, -.15, .15, 'b');
}

/** Nara Park, between the Kasuga gate and Daibutsu-ike. The pavement's
 * ground mesh is cut away here. Shape the lawn itself up to the cut, keeping
 * the first 3.6 metres level where the deer walk and graze. */
export function kasugaPark(b: CityMeshBuilder, layout: PeriodCityLayout, list: readonly Section[],
  lantern: (b: CityMeshBuilder, scale: number) => void): void {
  const summer = layout.course.storySummer;
  const point = (s: Section, edge: number, height: number): Vec3 =>
    [s.x + s.cx * (s.width + edge), s.y + height, s.z + s.cz * (s.width + edge)];
  const profile = (s: Section) => {
    const p = s.p, near = kasugaWalk(p), end = Math.min(64, s.reach - 3);
    const bank = Math.min(1, Math.max(0, Math.min(p - 1456, 2196 - p) / 20));
    const crest = 1.78 + .81 * Math.sin(p / 31) + .49 * Math.sin(p / 13);
    return [
      point(s, 1.67, -.05), point(s, 3.6, -.05), point(s, near - .2, .245 * bank),
      point(s, near, .3 * bank), point(s, near + 2.84, .3 * bank), point(s, near + 3.1, .25 * bank),
      point(s, 17, .43 * bank), point(s, 29, crest * .61 * bank), point(s, 45, crest * bank),
      point(s, end, -.05),
    ] as const;
  };
  // Compensate for the dark scanned soil texture, as on the street's
  // shrubs. A paler patch of worn grass along each edge of the walk.
  let a = profile(list[0]!);
  for (let i = 1; i < list.length; i++) {
    const s = list[i]!, c = profile(s);
    const opening = entrances.some(p => Math.abs((list[i - 1]!.p + s.p) * .5 - p) <= 3);
    for (let j = 0; j < a.length - 1; j++) {
      const path = j === 3 || (opening && j < 3);
      if (path) b.colour.setRGB(2.3, 2.57, 2.45);
      else if (j === 2 || j === 4) b.colour.setRGB(1.28, 1.15, .51);
      else {
        const light = .88 + .12 * Math.cos(s.p / 14 + j);
        const shade = j < 5 ? 0 : .5 + .31 * Math.sin(s.p / 12 + j) + .19 * Math.sin(s.p / 7);
        b.colour.setRGB(summer ? .58 : 1.62, summer ? 1.93 : 1.72 - .64 * shade, .46)
          .multiplyScalar(light * (1 - .31 * shade));
      }
      const left = a[j]!, right = a[j + 1]!;
      const slope = (right[1] - left[1]) / Math.hypot(right[0] - left[0], right[2] - left[2]);
      const ny = 1 / Math.hypot(1, slope);
      b.face('ground', [left, c[j]!, c[j + 1]!, right], [-s.cx * slope * ny, ny, -s.cz * slope * ny]);
    }
    a = c;
  }

  // Group the planting around openings and leave the long views across
  // the turf. Root each group on the actual bank, away from the path.
  for (let p = Math.max(1476, Math.ceil(list[0]!.p / 4) * 4); p < Math.min(2232, list.at(-1)!.p); p += 4) {
    const at = poseAt(layout.course, p), yaw = at.heading - Math.PI / 2;
    const s = { ...at, cx: Math.sin(yaw), cz: Math.cos(yaw), reach: 66 };
    const [, , , near, far, , lawn, mid, ridge] = profile(s);
    const rng = seeded(hashInts(p, 1986, 619));
    const place = (v: Vec3, offset: number, dy = 0) => b.frame(v[0] + s.cx * offset, v[1] + dy, v[2] + s.cz * offset, yaw);
    const edge = Math.min(...entrances.map(entry => Math.abs(p - entry)));
    const station = p / 4;
    if (edge === 4) {
      place(near, -.84, -.15);
      lantern(b, .81 + .19 * rng());
    } else if (edge > 5 && station % 8 < 5) {
      place(near, -.56);
      // Low split rails protect the taller clumps from grazing. Leave
      // plenty of room for the deer to move between grass and pavement.
      if (station % 8 === 2) {
        b.tint('#654535');
        for (const x of [-2.6, 0, 2.6]) b.box('metal', x - .075, x + .075, -.52, .74, -.07, .07, 'b');
        b.tint('#91674a').box('metal', -2.77, 2.77, .5, .64, -.16, -.04);
      }
      for (let j = 0; j < 3; j++) {
        const scale = .85 + .71 * rng();
        b.plant(FLORA_KIND.sward, rng() * 3.7 - 1.85, -.16, -.9, rng() * 6.28, scale, 1.19, 1, .73, Math.floor(rng() * 1000));
      }
      if (station % 3) b.plant(FLORA_KIND.susuki, .53, -.15, -.87, rng() * 6.28, .65 + .32 * rng(), 1.24, 1.12, .88, Math.floor(rng() * 1000));
    }
    const clearOfShelter = KASUGA_SHELTERS.every(site => Math.abs(p - site) > 6);
    if (KASUGA_SHELTERS.includes(p)) {
      place(far, 2.55);
      shelter(b);
    } else if (clearOfShelter && station % 7 < 4) {
      place(far, 1.58);
      for (let k = 0; k < 3; k++)
        b.plant(FLORA_KIND.bush, 1.3 * (k - 1), -.06, rng() * .91, rng() * 6.28, 1.3 + rng(),
          summer ? .12 : .43 + .63 * rng(), .17 + .16 * rng(), .035, Math.floor(rng() * 1000));
    }
    const grove = station % 11;
    const base = grove < 2 ? mid : grove < 5 ? ridge : grove === 8 ? lawn : null;
    if (base && p < 2180 && clearOfShelter && periodCityPlantingClear(layout, base[0], base[2], 2.4)) {
      place(base, 0);
      const pine = station % 5 === 0;
      b.plant(pine ? FLORA_KIND.pine : FLORA_KIND.maple, 0, -.14, 0, rng() * 6.28, .93 + rng() * .82,
        pine || summer ? .12 : 1.31, pine || summer ? .31 : rng() > .55 ? .42 : .065, .034, Math.floor(rng() * 1000));
    }

    // Patches of young maple and autumn grasses follow the folds of the
    // bank. Keep a clear view through the gaps to the open lawn and pond.
    const stand = Math.sin(p / 19) + .62 * Math.sin(p / 8);
    if (stand > -.48 && p < 2180 && clearOfShelter) {
      const t = .08 + .82 * rng();
      const root: Vec3 = [lawn[0] + t * (mid[0] - lawn[0]), lawn[1] + t * (mid[1] - lawn[1]),
        lawn[2] + t * (mid[2] - lawn[2])];
      if (periodCityPlantingClear(layout, root[0], root[2], 2.5)) {
        place(root, 0);
        if (stand > .24 || station % 3 === 1) {
          const gold = .12 + .39 * rng();
          b.plant(FLORA_KIND.maple, 0, -.13, 0, rng() * 6.28, .78 + rng() * .76,
            summer ? .18 : 1.15, summer ? .52 : gold, .036, Math.floor(rng() * 1000));
        }
        for (let j = 0; j < 3; j++) {
          b.plant(FLORA_KIND.bush, 1.23 * (j - 1), -.11, .64 - 2.24 * rng(), rng() * 6.28, 1.35 + 1.2 * rng(),
            summer ? .16 : .64 + .43 * rng(), .18 + .26 * rng(), .039, Math.floor(rng() * 1000));
        }
      }
    }
    if (edge > 6 && stand < .6 && clearOfShelter) {
      place(far, .86);
      for (let j = 0; j < 4; j++) {
        const scale = .89 + .79 * rng();
        b.plant(j === 1 ? FLORA_KIND.grass : FLORA_KIND.sward, j - 1.5 + .43 * rng(), -.05, 1.22 * rng(),
          rng() * 6.28, scale, 1.33, 1.09, .72, Math.floor(rng() * 1000));
      }
    }
  }
  b.frame(0, 0, 0, 0);
}
