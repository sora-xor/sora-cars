import { STREET_LAMP } from '../world-gi';
import { hakoneRoadside } from './hakone-roadside';
import { approachAt } from './fixtures';
import { FLORA_KIND } from './flora';
import { forestUnderstory, graniteCourse, hakoneSpray } from './hakone-verge';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { hashInts, periodCityPlantingClear, poseAt, seeded, type PeriodCityLayout, type PeriodSide } from './layout';
import { roadPlantingClear } from './planting';

type Random = () => number;
const spacing = STREET_LAMP.spacing;

/** Keep the crossing decks and the rock shed open. On either side of the
 * Deyama girder, leave enough room for the overhanging branches. */
function wooded(layout: PeriodCityLayout, p: number, side: PeriodSide): boolean {
  return !(layout.street.hakone1986 && hakoneRoadside(p, side))
    && layout.districtAt(p, side) === 'forest'
    && !approachAt(layout.street.approaches ?? [], p, side, 3)
    && !layout.crossings.some(c => Math.abs(p - c.p) < (c.half ?? 12) + 8)
    && !layout.street.arches?.some(a => Math.abs(p - a.p) < (a.span ?? 10) / 2 + 8)
    && !layout.street.galleries?.some(g => p >= g.from - 6 && p <= g.to + 6);
}

/** Lit leaflets turn over the darker foliage on the outer twigs. */
function spray(b: CityMeshBuilder, x: number, y: number, z: number, warm: number, r: number, rand: Random) {
  for (let j = 0; j < 5; j++) {
    const phi = j * 2.4, radius = r * .63 * Math.sqrt(rand());
    const u = x + radius * Math.sin(phi), v = y + radius * Math.cos(phi) * .69;
    const w = z + radius * Math.sin(phi + 1.04);
    const bright = warm * (.027 + 1.61 * rand() ** 2);
    b.colour.setRGB(.063 + bright * 1.95, .148 + bright * .97, .19 + bright * .095);
    hakoneSpray(b, [u, v, w], rand() < .5 ? 2 : 3, 1.96 * rand() - .98, 3.9 * rand() - 1.95,
      r * (.21 + rand() * .15));
  }
}

function crown(b: CityMeshBuilder, x: number, side: PeriodSide, scale: number,
  lamp: Vec3, rand: Random) {
  for (let i = 0; i < 27; i++) {
    const a = (rand() - .65) * 3.65, h = rand() * 1.73 - .97;
    // Keep these low twigs inside the checked root clearance. Allow another
    // half metre beyond the twig for the longest outer leaf in its spray.
    const reach = Math.min(2.29, scale * (1.82 + .54 * rand()) * Math.sqrt(1 - h * h));
    const cx = x - side * Math.cos(a) * reach;
    const cy = (4.39 + 1.76 * h) * scale;
    const cz = Math.sin(a) * reach;
    const d2 = (cx - lamp[0]) ** 2 + (cy - lamp[1]) ** 2 + (cz - lamp[2]) ** 2;
    // A narrow twig extends from the heart of the crown to each spray.
    const sy = 4.26 * scale;
    b.tint('#694435').face('metal', [[x, sy - .08, 0], [x, sy + .04, 0], [cx, cy, cz]], [0, 0, -1]);
    spray(b, cx, cy, cz, (.17 + 1.6 * rand()) * 22 / (12 + d2), .47, rand);
  }
  // Higher sprays lean over the lower ones. The bark takes its light from the lamps alone.
  for (let i = 0; i < 3; i++) {
    const endZ = -.9 - rand() * 1.02;
    const endX = x - side * (.63 + rand() * .65);
    const endY = scale * (3.24 + .77 * rand());
    const start: Vec3 = [x, 1.56 * scale, 0];
    const mid: Vec3 = [x + (endX - x) * .32, 2.65 * scale, endZ * .82];
    const tip: Vec3 = [endX, endY, endZ];
    const warm = 14 / (15 + (lamp[2] - endZ) ** 2);
    const branch = (a: Vec3, d: Vec3, width: number, end: number) => {
      const edge = (p: Vec3, l: number): Vec3 => [p[0] - side * l, p[1], p[2] + .4 * l];
      b.tint('#362235').face('metal', [edge(a, -width), edge(a, width), edge(d, end), edge(d, -end)], [0, 0, -1]);
    };
    branch(start, mid, .064, .042);
    branch(mid, tip, .042, .021);
    for (let k = 0; k < 5; k++)
      spray(b, endX + .48 * (rand() - .5), endY + .41 * rand(), endZ + .55 * (rand() - .5), warm, .35, rand);
  }
}

/** Low terrace on the river side, deeper battered wall against the hillside.
 * The cross sections are shared at exact metre stations, including across
 * chunk boundaries. Each panel has its own facing, lip and coping. */
function bank(b: CityMeshBuilder, layout: PeriodCityLayout, side: PeriodSide, p: number) {
  const len = 4;
  if (!wooded(layout, p, side) || !wooded(layout, p + len, side)) return;
  const at = poseAt(layout.course, p), end = poseAt(layout.course, p + len);
  const edge = (q: number) => (side > 0 ? 5.54 : 6.72) + .49 * Math.sin(q * .078) + .27 * Math.sin(q * .14);
  const edge0 = edge(p), edge1 = edge(p + len);
  const height = (q: number) => (side > 0 ? 1.76 : .94) + .52 * Math.sin(q * .041) + .17 * Math.sin(q * .15);
  const a = side * (at.width + edge0), d = side * (end.width + edge1);
  const x0 = at.x + a * Math.cos(at.heading), z0 = at.z - a * Math.sin(at.heading);
  const x1 = end.x + d * Math.cos(end.heading), z1 = end.z - d * Math.sin(end.heading);
  const midX = (x0 + x1) / 2, midZ = (z0 + z1) / 2;
  const radius = Math.hypot(x1 - x0, z1 - z0) / 2 + 1;
  if (!roadPlantingClear(layout.course, midX, midZ, radius)
      || !periodCityPlantingClear(layout, midX, midZ, radius)) return;
  const base = layout.groundHeightAt(midX, midZ);
  if (base === null || Math.abs(base - (at.y + end.y) * .5) > .56) return;

  b.frame(at.x, at.y, at.z, at.heading);
  const c = Math.cos(at.heading), s = Math.sin(at.heading), delta = end.heading - at.heading;
  const alongX = side * Math.cos(delta), alongZ = -side * Math.sin(delta);
  const section = (k: number, off: number, h: number): Vec3 => k ?
    [(x1 - at.x) * c - (z1 - at.z) * s + alongX * off, end.y - at.y + h,
      (x1 - at.x) * s + (z1 - at.z) * c + alongZ * off] : [a + side * off, h, 0];
  // The walk itself is infrastructure.ts's concrete flags: they take the rain and the lamps' light. A self-lit violet
  // sheet with painted glints used to cover them, and nothing that lit the road ever changed it.
  const paving = (t: number, off: number, y: number): Vec3 => {
    const start = side * (at.width + off), finish = section(1, off - edge1, y);
    return [start + (finish[0] - start) * t, y + (end.y - at.y) * t, finish[2] * t];
  };
  const baseX = midX - side * (c * (edge0 - 2.2) + Math.cos(end.heading) * (edge1 - 2.2)) / 2;
  const baseZ = midZ + side * (s * (edge0 - 2.2) + Math.sin(end.heading) * (edge1 - 2.2)) / 2;
  const deltaZ = Math.round((p + len / 2) / spacing) * spacing - p;
  if (roadPlantingClear(layout.course, baseX, baseZ, 1.62)) {
    forestUnderstory(b, paving, (edge0 + edge1) * .5, deltaZ, p, side);
  }
  const profile = (k: number) => {
    const h = height(p + k * len);
    return [section(k, 0, -.6), section(k, .29, h), section(k, .21, h), section(k, .21, h + .124),
      section(k, .77, h + .124), section(k, .77, -.6)];
  };
  const m = profile(0), n = profile(1);
  const tint = ['#f4f1ea', '#615c58', '#c8b8a7', '#8b877f', '#857d77'];
  const normals: Vec3[] = [[-.984 * side, .176, 0], [0, -1, 0], [-side, 0, 0], [0, 1, 0], [side, 0, 0]];
  for (let i = 0; i < normals.length; i++)
    b.tint(tint[i]).face('stone', [m[i], m[i + 1], n[i + 1], n[i]], normals[i]);
  graniteCourse(b, m[0], m[1], n[0], n[1], p, side);
  const rand = seeded(hashInts(p, side, 83321));
  const light = 15 / (18 + (len / 2 - deltaZ) ** 2);
  // The plants keep the places they had behind the painted reflections once drawn from this sequence.
  for (let j = 0; j < 21; j++) rand();
  const point = (t: number, h: number): Vec3 => [
    m[3][0] + (n[3][0] - m[3][0]) * t - side * .014,
    m[3][1] + (n[3][1] - m[3][1]) * t - h, m[3][2] + (n[3][2] - m[3][2]) * t];
  if (rand() < .88) {
    const [x, y, z] = point(.24 + rand() * .59, .12);
    const h = .96 + rand() * 1.16;
    b.plant(FLORA_KIND.bush, x + side * .5, y + .025, z, rand() * 6.28, h, .23, .43, .16, p);
    b.plant(FLORA_KIND.bush, x + side * .5, y, z - 1.11, rand() * 6.28, .73 * h, .26, .37, .19, p);
    for (let i = 0; i < 9; i++) spray(b, x - side * .41, y + h * (.16 + rand() * .42), z + 2.1 * rand() - 1.25, .029 + light * .86, .26, rand);
  }
  for (const k of [0, 1]) {
    const v = k ? n : m;
    b.tint('#87757d').face('stone', [v[0], v[1], v[4], v[5]], [0, 0, k ? 1 : -1]);
  }
}

/** A second, smaller line of trees between the guardrail and the forest. The
 * metre grid is keyed to the existing lamps, with a gap in the shadow of
 * some spans. Taller trees stand on the uphill side of the bend. */
export function hakoneForest(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  if (layout.street.riverside !== 'hakone') return;
  for (const side of [-1, 1] as const) {
    for (let p = Math.ceil(from / 4) * 4; p < to; p += 4) bank(b, layout, side, p);
    const step = spacing / 2;
    for (let i = Math.floor(from / step) - 1; i <= Math.ceil(to / step); i++) {
      const rand = seeded(hashInts(i, side, 9531));
      // Wide enough a scatter to break the lamps' beat, and still clear of the next lamp's arm.
      const p = i * step + 1.1 + 4.3 * rand();
      if (p < from || p >= to || !wooded(layout, p, side) || rand() < (i % 2 ? .42 : .14)) continue;
      const at = poseAt(layout.course, p), x = side * (at.width + 3.07 + .61 * rand());
      const wx = at.x + x * Math.cos(at.heading), wz = at.z - x * Math.sin(at.heading);
      const ground = layout.groundHeightAt(wx, wz);
      if (ground === null || Math.abs(ground - at.y) > .45
          || !roadPlantingClear(layout.course, wx, wz, 2.86) || !periodCityPlantingClear(layout, wx, wz, 2.5)) continue;
      b.frame(at.x, ground, at.z, at.heading);
      // Saplings between the grown trees: most near full height, about one in four well short of it.
      const grown = rand(), scale = (grown < .26 ? .6 + .7 * grown : .8 + .55 * grown) + (side > 0 ? .115 : 0);
      // One oak template per chunk, instanced with a different yaw and stature.
      b.plant(FLORA_KIND.maple, x, 0, 0, rand() * 6.28, scale, .27, .52, .23, Math.floor(p / layout.chunkLength));
      const lampZ = Math.round(p / spacing) * spacing - p;
      const lampX = side * (at.width + STREET_LAMP.clearance - STREET_LAMP.arm);
      crown(b, x, side, scale, [lampX, STREET_LAMP.headHeight, lampZ], rand);
      if (side > 0) for (const z of [-1.08, .94]) {
        b.plant(FLORA_KIND.bush, x, 0, z, rand() * 6.28, .89 + rand() * .32, .34, .4, .15, i);
        for (let j = 0; j < 4; j++) spray(b, x - side * .46, .45 + rand() * .19, z + rand() - .5,
          11 / (31 + lampZ ** 2), .23, rand);
      }
    }
  }
  b.frame(0, 0, 0, 0);
}
