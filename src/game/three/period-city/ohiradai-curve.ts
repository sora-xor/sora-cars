import { buildCurveMirror } from './curve-mirror';
import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { hydrangea } from './hakone-verge';
import { poseAt, seeded, type PeriodCityCourse, type PeriodCityLayout } from './layout';
import { CURVE_DRIVE, CURVE_HALF } from './ohiradai-curve-plan';
import { ohiradaiLane } from './ohiradai-lane';
import { roadPlantingClear } from './planting';
import { face, rock } from './valley-bank';
import { STREET_LAMP } from '../world-gi';

/** The game smooths Ōhiradai into a nearly semicircular 15 m radius turn.
 * Use both legs' actual edges and grades to shape the green tongue in it.
 * An ordinary retaining wall on either leg would hide the opposite road. */
const first = 4095, last = 4195, nose = (first + last) / 2;
const lightStone = '#c4bdac';
const lane = (p: number) => Math.abs(p - CURVE_DRIVE) < CURVE_HALF + 1;

function section(course: PeriodCityCourse, p: number) {
  const at = poseAt(course, p), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const point = (edge: number, y: number, along = 0): Vec3 =>
    [at.x + c * edge + s * along, at.y + y, at.z - s * edge + c * along];
  const right = (d: number, h: number) => point(-at.width - d, h);
  const left = (d: number, h: number) => point(at.width + d, h);
  // The rail eases away from the road on its outer shoulder, then returns
  // to the posts at either side of the opening for the lane.
  const apron = Math.max(0, Math.min(1, (p - first) / 31, (CURVE_DRIVE - CURVE_HALF - p) / 14, (p - CURVE_DRIVE - CURVE_HALF) / 12, (last - p) / 13));
  const depth = .505 + (p < CURVE_DRIVE ? 3.43 : 1.97) * apron;
  return { at, right, left, depth, outside: [-c, 0, s] as Vec3 };
}

type Section = ReturnType<typeof section>;

function mix(a: Vec3, c: Vec3, t: number, h = 0): Vec3 {
  return [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t + h, a[2] + (c[2] - a[2]) * t];
}

function island(b: CityMeshBuilder, course: PeriodCityCourse, p: number, a: Section, d: Section) {
  const rand = seeded(p * 1039);
  // Stone edging, drainage channel and the return face below the planting.
  const x = a.left, z = d.left;
  face(b.tint('#8e8b7a'), 'ground', [x(1.58, .178), z(1.58, .178), z(2.13, .136), x(2.13, .136)]);
  face(b.tint('#6c6860'), 'stone', [x(2.09, -.57), z(2.09, -.57), z(2.12, .34), x(2.12, .34)], a.outside);
  face(b.tint(p % 3 ? lightStone : '#b8b4a5'), 'stone',
    [x(2.09, .28), z(2.09, .28), z(2.09, .45), x(2.09, .45)], a.outside);
  face(b, 'stone', [x(2.09, .45), z(2.09, .45), z(2.35, .45), x(2.35, .45)]);
  if (p % 3 === 0) {
    face(b.tint('#4f5350'), 'metal', [x(1.76, .17), z(1.76, .17), z(2.01, .17), x(2.01, .17)]);
    for (let i = 1; i <= 10; i++) {
      const t = i / 11;
      face(b.tint('#8c8e88'), 'metal', [mix(x(1.76, .18), z(1.76, .18), t), mix(x(1.76, .18), z(1.76, .18), t + .036),
        mix(x(2.01, .18), z(2.01, .18), t + .036), mix(x(2.01, .18), z(2.01, .18), t)]);
    }
  }

  // Span the island once, from the lower side to its opposite station.
  // Each half rises to the same crest, including the last two triangles.
  const pair = (p: number, s: Section) => {
    const opposite = section(course, 2 * nose - p).left;
    const start = s.left(2.27, .428), end = opposite(2.27, .428);
    const width = Math.hypot(end[0] - start[0], end[2] - start[2]);
    return { start, mid: mix(start, end, .5, Math.min(.66, .053 * width)), width };
  };
  const l = pair(p, a), r = pair(p + 1, d);
  b.tint('#5b663d');
  if (p === nose - 1) face(b, 'ground', [l.start, r.start, l.mid]);
  else if (p === nose) face(b, 'ground', [l.start, r.start, r.mid]);
  else face(b, 'ground', [l.start, r.start, r.mid, l.mid]);

  // Keep the nose low. The taller broadleaf trees start well back on the
  // widening strip between the legs, where the period aerials show shade.
  if (p < nose && p % 4 === 0 && l.width > 13) {
    const [x, y, z] = mix(l.start, l.mid, .74 + rand() * .24);
    if (p < 4117 && roadPlantingClear(course, x, z, 5))
      b.plant(FLORA_KIND.maple, x, y - .4, z, rand() * 6.28, .71 + .26 * rand(), .24, .5, .16, p);
    else if (roadPlantingClear(course, x, z, 2))
      rock(b, [x, y - .3, z], .58 + rand() * 1.25, .64 + rand() * .61, true, rand);
  }

  // A low second bank leaves a view of the upper leg over the flowers.
  // Stay on the actual triangles, away from the lip of the return road.
  if (l.width > 8 && p % 2 === 0) {
    const t = .58 + .32 * rand();
    const [x, y, z] = mix(l.start, l.mid, t);
    if (roadPlantingClear(course, x, z, 3)) {
      const height = .95 + 1.35 * rand();
      b.plant(FLORA_KIND.bush, x, y - .15, z, rand() * 6.28, height, .26, .44, .16, p);
      if (p % 6 === 0) b.plant(FLORA_KIND.susuki, x, y, z, p, 1.15, .61, .56, .31, p - 2);
      if (p === 4126) b.plant(FLORA_KIND.pine, x, y - .22, z, .28, .61, .16, .47, .14, 39);
    }
  }
  if (Math.abs(p - nose) < 22 && p % 2) return;
  const size = .78 + rand() * .66, off = Math.min(1.2, l.width * .17);
  const root = a.left(2.9 + off, .38 + (p < nose ? .12 : -.12) * off);
  if (!roadPlantingClear(course, root[0], root[2], 1.5)) return;
  if (Math.floor(p / 7) % 3 === 0 && p % 2 === 0) {
    b.frame(root[0], root[1], root[2], a.at.heading);
    const step = STREET_LAMP.spacing;
    hydrangea(b, [0, 0, 0], 1, Math.round(p / step) * step - p, 1986 + p);
    b.frame(0, 0, 0, 0);
  } else b.plant(FLORA_KIND.bush, root[0], root[1], root[2], rand() * 6.28, size,
    .18 + .09 * rand(), .35 + .18 * rand(), .12, 17 + p);
}

/** Cream-painted W-beam with short round reflectors above the steel.
 * Continue the existing beam centres at the two ends of the special run. */
function rail(b: CityMeshBuilder, a: Section, d: Section, p: number) {
  const height = (s: Section) => Math.min(1, (s.depth - .505) / 1.4);
  const point = (s: Section, u: number, h: number) => s.right(s.depth + u, h + .13 * height(s));
  const normal: Vec3 = [-a.outside[0], 0, -a.outside[2]];
  const folds = [[.036, .535], [-.032, .61], [.034, .7], [-.032, .79], [.036, .865]] as const;
  for (let i = 1; i < folds.length; i++) {
    const [u, h] = folds[i - 1]!, [v, k] = folds[i]!;
    face(b.tint(i % 2 ? '#e4e2d8' : '#a8a99f'), 'floodlit',
      [point(a, u, h), point(a, v, k), point(d, v, k), point(d, u, h)], normal);
  }
  const post = (s: Section, terminal: boolean) => {
    const [x, y, z] = point(s, .11, -.26);
    b.tint('#a9a79d').cylinder('metal', x, y, z, terminal ? .116 : .071, 1.13, 8, true);
    if (!terminal && p % 8) return;
    b.cylinder('metal', x, y + 1.08, z, .035, .32, 6);
    b.frame(x, y + 1.38, z, s.at.heading + .3);
    b.tint('#5f5d57').box('metal', -.103, .103, -.103, .103, -.042, .042);
    for (const sign of [-1, 1] as const) {
      b.colour.setRGB(sign < 0 ? 1.35 : 1.09, sign < 0 ? 1.13 : .32, sign < 0 ? .68 : .024);
      const ring = (i: number): Vec3 => [.091 * Math.cos(i * Math.PI / 5), .091 * Math.sin(i * Math.PI / 5), .049 * sign];
      for (let i = 0; i < 10; i++) b.face('lamp', [[0, 0, .049 * sign], ring(i), ring(i + 1)], [0, 0, sign]);
    }
    b.frame(0, 0, 0, 0);
  };
  if (p % 4 === 0 || p === first || lane(p - .5)) post(a, lane(p - .5));
  if (p === last - 1 || lane(p + 1.5)) post(d, lane(p + 1.5));

  const edge = (s: Section, h: number) => s.right(Math.max(1.85, s.depth + .37), h);
  face(b.tint('#898882'), 'ground', [a.right(1.59, .179), d.right(1.59, .179), edge(d, .11), edge(a, .11)]);
  face(b.tint('#776e64'), 'stone', [edge(a, .11), edge(d, .11), edge(d, -4.9), edge(a, -4.9)], a.outside);
  // Place the chevrons on the actual outside line of the apron. The
  // ordinary boards stand nearer the asphalt, in front of the W-beam.
  if ([4118, 4126, 4134, 4142, 4150, 4158, 4176].includes(p)) {
    const [x, y, z] = point(a, .52, 0);
    b.frame(x, y, z, a.at.heading - .88);
    b.tint('#939a9b').cylinder('metal', 0, -.56, 0, .044, 2.13, 6);
    b.tint('#293039').box('metal', -.3, .3, .99, 1.77, -.065, -.007);
    b.colour.setRGB(.63, .58, .46);
    for (const s of [-1, 1]) {
      const end = 1.38 + s * .307;
      b.face('lamp', [[-.21, end, -.071], [-.035, end, -.071], [.229, 1.38, -.071], [.048, 1.38, -.071]], [0, 0, -1]);
    }
    b.frame(0, 0, 0, 0);
  }
  if (p === nose) {
    b.frame(a.at.x, a.at.y, a.at.z, a.at.heading);
    buildCurveMirror(b, -(a.at.width + a.depth + .24), -1);
    b.frame(0, 0, 0, 0);
  }
}

function valley(b: CityMeshBuilder, layout: PeriodCityLayout, p: number, a: Section) {
  if (Math.abs(p - CURVE_DRIVE) < 8) return;
  const rand = seeded(17488 + p);
  const edge = Math.max(4.1, a.depth + 1.8);
  const [x, , z] = a.right(edge + rand() * 1.8, 0);
  const y = layout.groundHeightAt(x, z);
  if (y === null || !Number.isFinite(y) || !roadPlantingClear(layout.course, x, z, 3.8)) return;
  b.plant(FLORA_KIND.bush, x, y - .37, z, rand() * 6.28, 1.24 + rand() * 1.58, .22, .42, .15, p);
  if (p % 4 === 0) {
    b.plant(FLORA_KIND.susuki, x, y - .14, z, p, .89, .52, .47, .27, p + 1);
    // Two openings between the trees expose the mountain skyline.
    if (p < 4118 || p > 4181 || p >= 4135 && p < 4145) {
      b.plant(p % 8 ? FLORA_KIND.maple : FLORA_KIND.beech, x, y - .44, z, rand() * 6.28, .76 + .44 * rand(),
        .19, .47, .19, p + 1);
    }
  }
}

export function ohiradaiCurve(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  if (!layout.street.hakone1986 || from >= last || to <= first) return;
  b.frame(0, 0, 0, 0);
  for (let p = Math.max(first, Math.ceil(from)); p < Math.min(to, last); p++) {
    const a = section(layout.course, p), d = section(layout.course, p + 1);
    island(b, layout.course, p, a, d);
    if (!lane(p + .5)) rail(b, a, d, p);
    if (p % 2 === 0) valley(b, layout, p, a);
    if (p === CURVE_DRIVE) ohiradaiLane(b, layout);
  }
  b.frame(0, 0, 0, 0);
}
