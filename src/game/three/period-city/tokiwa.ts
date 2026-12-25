import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { poseAt, seeded, type PeriodCityCourse } from './layout';
import { roadPlantingClear } from './planting';
import { siteBoard } from './signs';
import { channel, CREST, POOL, TOKIWA, TOKIWA_HALF } from './tokiwa-plan';
import { face, rock } from './valley-bank';

type Random = () => number;
const signs = [-1, 1] as const;
const mix = (x: number, y: number, t: number) => x + (y - x) * t;
const unit = (x: number) => Math.min(1, Math.max(0, x));

/** All the masonry and both rails follow the grade and the change of
 * heading through this short span. Coordinates in the bridge frame. */
function roadFrame(course: PeriodCityCourse) {
  const at = poseAt(course, TOKIWA), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const clear = ([x, , z]: Vec3, r: number) => roadPlantingClear(course,
    at.x + c * x + s * z, at.z - s * x + c * z, r);
  const section = (dp: number) => {
    const p = poseAt(course, TOKIWA + dp), dx = p.x - at.x, dz = p.z - at.z;
    const u = Math.cos(p.heading - at.heading), v = Math.sin(p.heading - at.heading);
    return (x: number, h: number): Vec3 => [c * dx - s * dz + u * x, p.y - at.y + h, s * dx + c * dz - v * x];
  };
  return { at, clear, section };
}
type Road = ReturnType<typeof roadFrame>;

function deck(b: CityMeshBuilder, road: Road) {
  const half = TOKIWA_HALF;
  for (let j = 0; j < 12; j++) {
    const a = road.section(-half + j * .75), d = road.section(-half + (j + 1) * .75);
    face(b.tint('#817767'), 'stone', [a(-5.31, -.5), a(5.31, -.5), d(5.31, -.5), d(-5.31, -.5)], [0, -1, 0]);
    for (const side of signs) {
      const x = side * 5.31;
      face(b.tint('#a59b88'), 'stone', [a(x, -.5), a(x, .17), d(x, .17), d(x, -.5)], [side, 0, 0]);
      face(b.tint('#bbb39d'), 'stone', [a(5 * side, .17), d(5 * side, .17), d(x, .17), a(x, .17)]);
    }
  }
  for (const side of signs) {
    const edge = (x: number, y: number, out = 0): Vec3 => [x, y, side * (2.35 + out)];
    face(b.tint('#797363'), 'stone', [edge(-5.68, -3.7), edge(5.32, -3.7),
      edge(5.32, -.22), edge(-5.68, -.22)], [0, 0, -side]);
    face(b.tint('#7c7569'), 'stone', [edge(-5.68, -3.7), edge(-5.68, -.22),
      edge(-5.68, -.22, 1.31), edge(-5.68, -3.7, 1.31)], [-1, 0, 0]);
    const x = side * 4.53;
    const rail = (p: number, off: number, h: number) => road.section(p)(x + off, h);
    for (let k = 0; k <= 3; k++) {
      const p = -half + 3 * k, [u, y, v] = rail(p, 0, 0);
      b.tint('#d4d4c7').cylinder('floodlit', u, y + .165, v, .076, .88, 8);
      b.tint('#9e9c90').cylinder('metal', u, y + .16, v, .107, .1, 8);
      if (k === 3) continue;
      for (const h of [.54, .98]) {
        const low = h - .053, high = h + .051;
        for (const s of signs) face(b.tint(s === -side ? '#f3efdd' : '#c2c3ba'), 'floodlit',
          [rail(p, s * .067, low), rail(p + 3, s * .067, low), rail(p + 3, s * .067, high),
            rail(p, s * .067, high)], [s, 0, 0]);
        face(b.tint('#e4e5da'), 'metal', [rail(p, -.067, high), rail(p + 3, -.067, high),
          rail(p + 3, .067, high), rail(p, .067, high)]);
      }
    }
    // Low end stones and cast name panels, behind the steel rail.
    for (const end of signs) {
      const [u, y, v] = rail(end * (half - .15), side * .215, 0);
      b.tint('#948977').box('stone', u - .21, u + .21, y + .07, y + .78, v - .18, v + .18);
      b.tint('#c0baa7').box('stone', u - .23, u + .23, y + .78, y + .896, v - .2, v + .2);
      b.print = siteBoard('tokiwa');
      b.tint('#f0dec7').front('sign', u - .182, u + .182, y + .48, y + .63, v + end * .186, end);
    }
  }
}

/** In the photograph the fall is a narrow wet cleft in a much wider
 * vegetated cutting. Keep the ledge under the lip aligned with the spray. */
function rockX(h: number) {
  return 7.34 + (h - POOL) * .37 + .27 * Math.sin((h - POOL) * Math.PI / 3);
}

/** Trailing ferns rooted in fractures. Use a separate stream so changing
 * a pinna does not move the trees, the shoals or the next fern. */
function ferns(b: CityMeshBuilder, root: Vec3, rand: Random, size: number) {
  const [x, y, z] = root;
  for (let i = 0; i < 5; i++) {
    const angle = (i + rand() - 2.5) * .55, c = Math.cos(angle), s = Math.sin(angle);
    const r = (.61 + rand() * .47) * size, sag = .19 + rand() * .49;
    const point = (t: number, w = 0): Vec3 =>
      [x + r * (w * s - c * t), y + r * t * (1.36 * (1 - t) - sag), z + r * (s * t + w * c)];
    b.colour.setRGB(.19 + rand() * .29, .38 + rand() * .32, .078).multiplyScalar(.6 + rand());
    for (let j = 0; j < 7; j++) {
      const t = j / 7, w = .119 * (1 - t * t);
      face(b, 'granite', [point(t, -.017), point(t, .017), point(t + 1 / 7)], [-1, 1, 0]);
      for (const d of signs)
        face(b, 'granite', [point(t), point(t + .15, d * w), point(t + .122)], [-1, 1, 0]);
    }
  }
}

function cutting(b: CityMeshBuilder, road: Road, rand: Random) {
  const growth = seeded(193411);
  // Denser samples at the wet centre. The high rim rolls back into the woods.
  const stations = [-42, -39, -36, -34, -32, -29, -26, -23, -20, -18, -16, -14, -12, -10, -8, -7, -6,
    -5, -4, -3, -2.5, -2, -1.5, -1, -.5, 0, .5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 11, 13, 15, 17,
    19, 21, 23, 25, 27, 30, 33, 36, 39, 42, 45, 48, 50];
  const levels = [-2.65, POOL, -.9, -.2, .52, 1.18, 1.95, 2.52, 3.4, 4, CREST, 4.98, 6.6, 8.5, 10.8, 13, 16];
  const rows = stations.map(p => {
    const edge = road.section(p), away = Math.abs(p);
    const strength = unit(Math.min(42 + p, 50 - p) / 14);
    const gorge = unit((5 - away) / 4), cleft = unit((2.7 - away) / 1.55);
    const peak = 1 + strength * (.05 + .21 * Math.sin(p * .32) + .106 * Math.cos(p * .52));
    return levels.map(h => {
      const rise = Math.max(h, 0);
      const cut = h <= CREST ? rockX(h) : rockX(CREST) + (h - CREST) * .79;
      const x = 6.15 + Math.sin(p * .47) * .42 + rise * (.38 + .047 * Math.max(0, rise - 5));
      const rough = (rand() - .5) * (h > 5 ? 1.43 : .82) * (1 - cleft);
      const [a, y, z] = edge(x + rough, Math.min(0, h) + rise * peak * strength);
      return [mix(a, cut + rough, gorge), mix(y, h, gorge), mix(z, p, gorge)] as Vec3;
    });
  });
  for (let i = 1; i < rows.length; i++) {
    const p = stations[i]!, q = stations[i - 1]!, a = rows[i - 1]!, d = rows[i]!;
    const delta = (p + q) / 2, wet = Math.abs(delta) < 1.1;
    const toward: Vec3 = [-1, .17, Math.sin(delta * .033)];
    for (let j = 1; j < levels.length; j++) {
      const h = levels[j]!, moss = !wet && (Math.abs(delta) < 5 || h > 5 || rand() < .29);
      const tint = wet ? 0x58676c : moss ? 0x77945a : 0x989080;
      const light = 1 + 2.5 * Math.exp(-.028 * (delta ** 2 + (h - 3) ** 2));
      b.colour.set(tint).multiplyScalar((.64 + .63 * rand()) * light);
      face(b, 'granite', [a[j - 1]!, a[j]!, d[j]!], toward);
      b.colour.multiplyScalar(.71 + .5 * rand());
      face(b, 'granite', [a[j - 1]!, d[j]!, d[j - 1]!], toward);
      // A stepped, mossy lip on either side of the runoff, smaller at
      // water level. Let the centre stay dark and free of undergrowth.
      const r = Math.min(1, Math.abs(q) - .93) * (.42 + growth() * .53);
      if (r > .2 && Math.abs(q) < 13 && h > -.5 && h < 8 && road.clear(a[j]!, 2.1)) {
        const [x, y, z] = a[j]!;
        const lip: Vec3 = [x - .13, y, z];
        if (growth() < .49) rock(b, lip, r, r * (.39 + .57 * growth()), true, growth, light);
        if (growth() < .47) ferns(b, lip, growth, .47 + .63 * growth());
        if (growth() < .39) b.plant(FLORA_KIND.bush, x - .24, y - .36, z, growth() * 6.28,
          .72 + .97 * growth(), .29, .5, .15, 1201 + i * 13 + j);
      }
      if (wet || Math.abs(delta) < 1.8 || h < .2 || (h < 4 && rand() < .48)) continue;
      const [x, y, z] = a[j]!;
      if (moss && rand() < .6 && road.clear(a[j]!, 1.68))
        b.plant(FLORA_KIND.bush, x, y - .5, z, rand() * 6.28, .54 + rand() * 1.19, .2, .43, .12, i * 19 + j);
      if (j === levels.length - 2 && road.clear(a[j]!, 5)) {
        const kind = rand() < .4 ? FLORA_KIND.cedar : rand() < .5 ? FLORA_KIND.maple : FLORA_KIND.beech;
        b.plant(kind, x, y - 1.4, z, rand() * 6.28, .78 + rand() * .74, .14, .34, .17, i);
      }
    }
    // Return the top into the hill instead of leaving the back face open.
    face(b.tint('#535f37'), 'ground', [a.at(-1)!, d.at(-1)!, road.section(p)(27, -2), road.section(q)(27, -2)]);
  }
}

/** Stream, stilling pool, and the small drop just beyond the downhill parapet. */
function brook(b: CityMeshBuilder, rand: Random) {
  const section = (x: number) => {
    const { z, half, water } = channel(x);
    return (side: number, dist = 0, up = 0): Vec3 => [x, water + up, z + side * (half + dist)];
  };
  for (let x = -42; x < 9; x++) {
    const a = section(x), d = section(x + 1);
    face(b.tint('#d0e7ee'), 'water', [a(-1), a(1), d(1), d(-1)]);
    if (x >= -5 && x < 5) continue;
    for (const side of signs) {
      const lip = (x: number, s: ReturnType<typeof section>): Vec3 =>
        [x, x < -6 ? Math.max(channel(x).water + 1.7, -.36) : side * .08, s(side, .76)[2]];
      const p = lip(x, a), q = lip(x + 1, d);
      face(b.tint('#636457'), 'stone', [a(side, 0, -.6), p, q, d(side, 0, -.6)], [0, .3, -side]);
      face(b.tint('#5a6543'), 'ground', [p, q, [q[0], q[1] - .33, q[2] + side * 4.2],
        [p[0], p[1] - .33, p[2] + side * 4.2]]);
      const [u, h, v] = a(side, -.85 + rand());
      const radius = x < -7 ? .33 + rand() * 1.34 : .16 + rand() * .46;
      rock(b, [u, h - .19, v], radius, radius * (.74 + .7 * rand()), rand() < .4, rand);
      if (x < -8 && rand() < .66) b.plant(FLORA_KIND.bush, p[0], p[1] - .33, p[2] + side * 1.55,
        6.28 * rand(), .95 + rand() * 1.33, .2, .41, .15, 72 + x * side);
    }
    for (let i = 0; i < 7; i++) {
      const t = rand() * 1.84 - .92;
      const h = .031 + .03 * rand();
      b.colour.setRGB(.12, .21, .26).multiplyScalar((.2 + rand()) * (x === -8 ? 2.7 : .57));
      face(b, 'lamp', [a(t, 0, h), d(t - .06, 0, h), d(t - .09, 0, h), a(t - .012, 0, h)]);
    }
  }
  const end = section(-42);
  face(b.tint('#515848'), 'stone', [end(1, 1, -.9), end(-1, 1, -.9), end(-1, 1, 11), end(1, 1, 11)], [1, 0, 0]);
  rock(b, [6.41, POOL + .09, .45], .69, .86, true, rand);
  rock(b, [6.54, POOL, -.82], .54, .52, false, rand);
}

/** Silvery wet seams. The water divides on the upper face, then drops
 * freely past the last lip. The animated spray uses the same profile. */
export function rivulet(height: number, lane: number): Vec3 {
  const t = (CREST - height) / 6;
  const x = height > 1.5 ? rockX(height) - .11 : rockX(1.5) - .11 - .58 * (1.5 - height);
  return [x, height,
    lane * (.64 + .36 * Math.sin(t * Math.PI)) + .12 * Math.sin(5.2 * t + lane * 2)
      + .065 * Math.sin(16 * t + lane * 6) * (1 - unit((t - .38) * 8))];
}

function seams(b: CityMeshBuilder, rand: Random) {
  // A few irregular wet streaks above the lip, under the overhanging moss.
  for (let i = 0; i < 19; i++) {
    const z = (rand() - .5) * 1.19, h = rand() ** 2 * 1.27 + .12;
    const lead = (dz: number, dy: number): Vec3 =>
      [rockX(CREST) + .79 * dy - .055, CREST + dy, z + dz + dy * .13];
    b.colour.setRGB(.13, .19, .2).multiplyScalar(.2 + .54 * rand());
    face(b, 'lamp', [lead(0, 0), lead(.054, 0), lead(.03, h)], [-1, .5, 0]);
  }
  for (let j = -8; j <= 8; j++) {
    const lane = j * .108 + rand() * .05, width = (.012 + .052 * rand()) * (Math.abs(j) < 3 ? 1 : .64);
    const point = (t: number, w: number): Vec3 => {
      const [x, h, z] = rivulet(CREST - 6 * t, lane);
      return [x, h, z + w * width];
    };
    for (let i = 0; i < 28; i++) {
      const t = i / 28, u = (i + 1) / 28;
      if (Math.abs(j) > 3 && (rand() < .43 || i > 15 && Math.abs(j) > 5)) continue;
      b.colour.setRGB(.45, .58, .59).multiplyScalar((.085 + .8 * rand()) * (Math.abs(j) < 3 ? .97 : .29));
      face(b, 'lamp', [point(t, 0), point(t, 1), point(u, 1), point(u, 0)], [-1, .2, 0]);
    }
  }
}

/** Small roofed timber marker just uphill of the water. */
function nameBoard(b: CityMeshBuilder, road: Road) {
  const p = TOKIWA + 6.3, at = road.section(p - TOKIWA);
  const [x, y, z] = at(5.72, 0);
  b.tint('#74513b').box('wall', x - .084, x + .084, y - .26, y + 2.06, z - .092, z + .092);
  b.tint('#745642').box('wall', x - .15, x, y + .83, y + 1.97, z - .78, z + .78);
  b.print = siteBoard('kawazu');
  b.tint('#ffdfaa').side('sign', x - .156, z - .72, z + .72, y + 1.47, y + 1.91, -1);
  b.print = siteBoard('kawazuStory');
  b.tint('#e0c497').side('sign', x - .156, z - .72, z + .72, y + .89, y + 1.47, -1);
  for (const side of signs) {
    const u = x + side * .45;
    face(b.tint('#4c4337'), 'roof', [[x, y + 2.21, z - .92], [x, y + 2.21, z + .92],
      [u, y + 2.02, z + .92], [u, y + 2.02, z - .92]]);
    b.tint('#65462d').box('wall', u - .044, u + .044, y + 1.93, y + 2.03, z - .93, z + .93);
  }
  b.wallLamp(x - .33, y + 2, z, .23, p);
}

export function tokiwaBridge(b: CityMeshBuilder, course: PeriodCityCourse) {
  const road = roadFrame(course), { at } = road, rand = seeded(19342650), saved = b.print;
  b.frame(at.x, at.y, at.z, at.heading);
  deck(b, road);
  cutting(b, road, rand);
  brook(b, rand);
  seams(b, rand);
  nameBoard(b, road);
  b.print = saved;
  b.frame(0, 0, 0, 0);
}
