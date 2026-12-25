import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { periodCityPlantingClear, poseAt, seeded, type PeriodCityLayout } from './layout';
import { roadPlantingClear } from './planting';
import { TAMANOO, tonosawaReaches, type Reach, type Shore } from './tonosawa-plan';
import { face, rock } from './valley-bank';

type Random = () => number;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A cross-section, with distances measured out from the waterline.
 * Every station is shared, including chunk seams and changes of wall type. */
function station(row: Reach, side: 1 | 2) {
  const [x, z, h] = row[side], [u, v] = row[side === 1 ? 2 : 1];
  const width = Math.hypot(x - u, z - v), c = (x - u) / width, s = (z - v) / width;
  const point = (d: number, y: number): Vec3 => [x + d * c, y, z + d * s];
  const p = row[0], built = side === 1 ? p <= 1089 : p >= 1048 && p <= 1111;
  const bank = built ? .55 : 4.2;
  return { point, h, width, c, s, water: row[3], bank, built };
}
type Section = ReturnType<typeof station>;

function wall(b: CityMeshBuilder, a: Section, d: Section, rand: Random) {
  const urban = a.built && d.built, normal: Vec3 = [-a.c - d.c, .18, -a.s - d.s];
  const band = (u: Vec3, v: Vec3, w: Vec3, x: Vec3, colour: string) =>
    face(b.tint(colour), 'stone', [u, v, w, x], normal);
  const base = (s: Section) => s.point(0, s.water - .65);
  const moss = (s: Section) => s.point(s.bank * .09, s.water + .66);
  const lip = (s: Section) => s.point(s.bank, s.h);
  const shelf = (s: Section) => s.point(s.bank + 5, s.h - .44);
  band(base(a), base(d), moss(d), moss(a), '#555951');
  band(moss(a), moss(d), lip(d), lip(a), urban ? '#90877c' : '#737264');
  face(b.tint(urban ? '#928477' : '#505f39'), 'ground', [lip(a), lip(d), shelf(d), shelf(a)]);
  if (urban) {
    // Pale coping above the darker wet masonry and the drains below the inns.
    const cap = (s: Section, h: number) => s.point(s.bank - .14, s.h + h);
    band(cap(a, -.32), cap(d, -.32), cap(d, .12), cap(a, .12), '#bcb2a0');
    face(b.tint('#d4c6ac'), 'stone', [cap(a, .12), cap(d, .12), d.point(d.bank + .54, d.h + .12),
      a.point(a.bank + .54, a.h + .12)]);
    for (const t of [.16, .68]) {
      const x = mix(moss(a)[0], moss(d)[0], t), z = mix(moss(a)[2], moss(d)[2], t);
      const y = mix(a.water, d.water, t) + 1;
      b.tint('#65634c').cylinder('stone', x - a.c * .1, y, z - a.s * .1, .14, 1.3 + 1.2 * rand(), 6);
    }
  }
}

function shoals(b: CityMeshBuilder, a: Section, d: Section, rand: Random, length: number) {
  const near = a.point(0, 0), next = d.point(0, 0);
  const dx = (next[0] - near[0]) / length, dz = (next[2] - near[2]) / length;
  for (let j = 0; j < length * .74; j++) {
    const t = rand(), r = .24 + rand() ** 2 * 1.84;
    const w = .35 + rand() ** 2 * Math.min(7.75, .36 * a.width);
    const l = a.point(-w, a.water), m = d.point(-w, d.water);
    const x = mix(l[0], m[0], t), z = mix(l[2], m[2], t), y = mix(l[1], m[1], t);
    rock(b, [x, y - .13, z], r, r * (.57 + rand() * .57), j % 5 === 1, rand);
    // Silver streaks on the downstream side of the boulders.
    const point = (along: number, off: number, up: number): Vec3 =>
      [x + r * (dx * along - dz * off), y + up, z + r * (dz * along + dx * off)];
    for (const s of [-1, 1]) {
      b.colour.setRGB(.092, .14, .165).multiplyScalar(.36 + rand());
      face(b, 'lamp', [point(.24, s * .74, .031), point(-.65, s * 1.08, .052),
        point(-1.45 - rand(), s * .95, .028), point(-.78, s * .86, .046)]);
    }
  }
}

function woods(b: CityMeshBuilder, layout: PeriodCityLayout, origin: Vec3, yaw: number,
  a: Section, d: Section, rand: Random, length: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let j = 0; j < length * .51; j++) {
    const t = (j + .08 + .8 * rand()) / Math.ceil(length * .51);
    const dist = a.built || d.built ? 6 + 2 * rand() : 4.55 + 1.64 * rand();
    const left = a.point(dist, a.h), right = d.point(dist, d.h);
    const x = mix(left[0], right[0], t), z = mix(left[2], right[2], t);
    const wx = origin[0] + x * c + z * s, wz = origin[2] + z * c - x * s;
    if (!roadPlantingClear(layout.course, wx, wz, 5)) continue;
    const open = periodCityPlantingClear(layout, wx, wz, 1);
    if (!open && (a.built || d.built)) continue;
    const h = Math.max((layout.groundHeightAt(wx, wz) ?? -Infinity) - origin[1], mix(a.h, d.h, t) - .31);
    if (!a.built && !d.built) {
      const l = a.point(1.2, a.water), m = d.point(1.2, d.water);
      const radius = 1.5 + rand() ** 2 * 3.4;
      rock(b, [mix(l[0], m[0], t), mix(l[1], m[1], t) - .32, mix(l[2], m[2], t)],
        radius, radius * (.86 + rand() * .72), true, rand);
    }
    if (!open) continue;
    const kind = j % 4 === 0 ? FLORA_KIND.cedar : j % 3 === 0 ? FLORA_KIND.beech : FLORA_KIND.maple;
    if (j % 2 === 0 || rand() < .4) b.plant(kind, x, h - .69, z, 6.28 * rand(), .7 + .64 * rand(),
      kind === FLORA_KIND.cedar ? .11 : .24, .34 + rand() * .14, .16, 57 + j);
    b.plant(FLORA_KIND.bush, x, h - .47, z, 6.28 * rand(), 1.38 + 1.9 * rand(), .16, .32, .11, 105 + j);
  }
}

/** The land between the walking path and the river. Use the ground under
 * the plant itself, even where the bend falls away from the roadside. */
function upperBank(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  for (const [start, end] of [[1148, 1215], [1244, 1355]] as const) {
    for (let p = start; p < end; p += 2) {
      if (p < from || p >= to) continue;
      const rand = seeded(31471 + p), at = poseAt(layout.course, p);
      const c = Math.cos(at.heading), s = Math.sin(at.heading);
      for (let i = 0; i < 4; i++) {
        const off = i === 0 ? 3.5 + rand() * 1.74 : 3 + 5.3 * i + rand() * 4.6;
        const along = (rand() - .5) * 2;
        const x = at.x - c * (at.width + off) + s * along, z = at.z + s * (at.width + off) + c * along;
        const y = layout.groundHeightAt(x, z);
        const tall = i > 0 && rand() < .39, radius = tall ? 4 : 1.42;
        if (y == null || !Number.isFinite(y) || !roadPlantingClear(layout.course, x, z, radius + 1)
          || !periodCityPlantingClear(layout, x, z, radius)) continue;
        if (tall) {
          const kind = i > 1 && rand() < .42 ? FLORA_KIND.cedar : rand() < .6 ? FLORA_KIND.maple : FLORA_KIND.beech;
          b.plant(kind, x, y - .37, z, rand() * 6.28, .75 + rand() * .46, .21, .43, .19, p + i);
        }
        if (rand() < .65) b.plant(FLORA_KIND.bush, x, y - .14, z, rand() * 6.28, .79 + rand() * 1.06,
          .19, .39 + rand() * .11, .16, p - i);
        else b.plant(FLORA_KIND.susuki, x, y - .1, z, rand() * 6.28, .66 + rand() * .39, .51, .49, .25, p);
      }
    }
  }
}

export function tonosawaRiver(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  if (from >= 1520 || to <= 970) return;
  const at = poseAt(layout.course, TAMANOO), path = tonosawaReaches(at, poseAt(layout.course, 970));
  b.frame(at.x, at.y, at.z, at.heading);
  for (let i = 1; i < path.length; i++) {
    const row = path[i - 1]!, next = path[i]!, p = row[0];
    if (p < from || p >= to) continue;
    const wet = ([x, z]: Shore, water: number): Vec3 => [x, water, z];
    face(b.tint('#ffffff'), 'water', [wet(row[1], row[3]), wet(next[1], next[3]),
      wet(next[2], next[3]), wet(row[2], row[3])]);
    if (p === 1067) continue; // The arch abutments contain both banks.
    for (const side of [1, 2] as const) {
      const a = station(row, side), d = station(next, side), rand = seeded(831 + 5 * p + side);
      const length = Math.hypot(next[side][0] - row[side][0], next[side][1] - row[side][1]);
      wall(b, a, d, rand);
      shoals(b, a, d, rand, length);
      woods(b, layout, [at.x, at.y, at.z], at.heading, a, d, rand, length);
    }
    if (i === path.length - 1) {
      const [x, z, h] = next[1], [u, v, k] = next[2];
      face(b.tint('#585942'), 'stone', [[x, h, z], [u, k, v], [u, next[3] - 1, v], [x, next[3] - 1, z]], [0, 0, -1]);
    }
    if (p < 1355 && next[0] > 1148) {
      b.frame(0, 0, 0, 0);
      upperBank(b, layout, p, next[0]);
      b.frame(at.x, at.y, at.z, at.heading);
    }
  }
  b.frame(0, 0, 0, 0);
}
