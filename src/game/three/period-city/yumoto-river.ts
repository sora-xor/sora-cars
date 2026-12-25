import { type CityMeshBuilder, type Vec3 } from './geometry';
import { FLORA_KIND } from './flora';
import { hashInts, poseAt, seeded, type PeriodCityCourse, type PeriodCityLayout } from './layout';
import { roadPlantingClear } from './planting';
import { face, rock } from './valley-bank';
import { yumotoBank } from './yumoto-plan';

/** Opposite shore in route coordinates, digitised by eye from the GSI
 * photographs. Extending normals from the road would fold the south bank
 * over itself on the bend behind the shops. The last section meets Asahi. */
const far = [
  [-100, 118, -87], [-60, 109, -53], [-35, 98, -30], [0, 93, 0],
  [20, 93, 20], [45, 92, 45], [100, 96, 101], [180, 106, 192],
  [225, 126, 257], [265, 120, 320], [300, 93, 379], [340, 42, 420],
  [380, -28, 445], [400, -60, 449], [420, -91, 441],
] as const;

export function riverSection(course: PeriodCityCourse, station: number) {
  const p = Math.max(far[0][0], Math.min(435, station));
  const at = poseAt(course, p), end = poseAt(course, 435);
  const c = Math.cos(at.heading), s = Math.sin(at.heading), offset = yumotoBank(p);
  const near = (d: number, dy: number): Vec3 =>
    [at.x + (at.width + offset + d) * c, at.y + dy, at.z - (at.width + offset + d) * s];
  const i = far.findIndex(([k]) => k > p);
  const [a, ax, az] = far[i < 0 ? far.length - 1 : i - 1]!;
  const [q, qx, qz] = i < 0 ? [435, end.x + Math.cos(end.heading) * (end.width + 58),
    end.z - Math.sin(end.heading) * (end.width + 58)] as const : far[i]!;
  const t = (p - a) / (q - a), x = ax + (qx - ax) * t, z = az + (qz - az) * t;
  const y = -7 + end.y * p * Math.abs(p) / (435 * 435);
  const turn = Math.max(0, Math.min(1, (p - 192) / 208)) * 1.53;
  // The top of the far retaining wall steps down under the footbridge.
  const landing = Math.max(0, Math.min(1, 1 + p / 5, (20 - p) / 5));
  const south = (d: number, dy: number): Vec3 =>
    [x + d * Math.cos(turn), Math.max(.15, y + 6) + dy - .22 * landing * Math.max(0, 1 - d / 24), z + d * Math.sin(turn)];
  const n = near(0, 0);
  const water = (u: number, dy = 0): Vec3 => [n[0] + (x - n[0]) * u, y + dy, n[2] + (z - n[2]) * u];
  return { near, south, water, offset };
}

const mix = (a: Vec3, b: Vec3, t: number): Vec3 =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Five-metre sections share their exact end vertices across streamed chunks. */
export function yumotoRiver(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  if (from >= 435 || to <= -100) return;
  const { course } = layout;
  b.frame(0, 0, 0, 0);
  for (let p = Math.max(-100, Math.ceil(from / 5) * 5); p < Math.min(435, to); p += 5) {
    const a = riverSection(course, p), d = riverSection(course, p + 5);
    const rand = seeded(hashInts(1986, 73, p));
    b.tint('#ffffff');
    face(b, 'water', [a.water(0), d.water(0), d.water(1), a.water(1)]);
    for (const u of [0, 1] as const) {
      const A = u ? a.south : a.near, D = u ? d.south : d.near;
      const toward = a.water(1 - u), base = a.water(u);
      const normal: Vec3 = [toward[0] - base[0], 0, toward[2] - base[2]];
      b.tint('#847975');
      face(b, 'stone', [a.water(u, -.5), d.water(u, -.5), D(0, 0), A(0, 0)], normal);
      const step = u ? .54 : -.54;
      b.tint('#c6bbac');
      face(b, 'stone', [A(0, -.32), D(0, -.32), D(-step * .08, .12), A(-step * .08, .12)], normal);
      face(b, 'stone', [A(-step * .08, .12), D(-step * .08, .12), D(step, .12), A(step, .12)]);
      // Broken shoals, with an open channel between the groups of stones.
      for (let i = 0; i < 6; i++) {
        const f = u + (u ? -1 : 1) * (.014 + rand() ** 2 * .27), radius = .29 + rand() ** 2 * 1.35;
        const v = mix(a.water(f, -.14), d.water(f, -.14), rand());
        rock(b, v, radius, radius * (.52 + rand() * .45), rand() < .17, rand);
        const [x, y, z] = v;
        b.colour.setRGB(.049, .08, .116);
        b.flat('lamp', x - radius * .56, x + radius * .61, z - radius, z - radius * .89, y + .185);
      }
    }
    // Bring the fine pavement over the coarse terrain mesh up to the coping.
    b.tint('#a8a39a');
    const start = p <= 30 ? .57 : a.offset - 8, stop = p < 30 ? .57 : d.offset - 8;
    face(b, 'ground', [a.near(start - a.offset, -.024), d.near(stop - d.offset, -.024), d.near(0, -.024), a.near(0, -.024)]);
    if (p < 30 && (p < 5 || p >= 15)) {
      b.tint('#62574f');
      for (const h of [.55, 1.03]) {
        face(b, 'metal', [a.near(-.25, h), d.near(-.25, h), d.near(-.25, h + .09), a.near(-.25, h + .09)], [-1, 0, 0]);
      }
      for (const t of [0, .5, ...(p === 0 || p === 25 ? [1] : [])]) {
        const [x, y, z] = mix(a.near(-.25, .11), d.near(-.25, .11), t);
        b.cylinder('metal', x, y, z, .075, 1.05, 6);
      }
    }
    if (p === 5 || p === 10) {
      const s = p === 5 ? 1 : -1, bank = s === 1 ? a : d;
      const bridge = poseAt(course, 10), c = Math.cos(bridge.heading), sn = Math.sin(bridge.heading);
      const post = (h: number): Vec3 => [bridge.x + c * 27.3 - s * sn * 2.18, bridge.y + h,
        bridge.z - sn * 27.3 - s * c * 2.18];
      b.tint('#716652');
      for (const h of [.55, 1.03]) face(b, 'metal', [bank.near(-.25, h), post(h), post(h + .09),
        bank.near(-.25, h + .09)], [-1, 0, 0]);
      const [x, y, z] = mix(bank.near(-.25, 0), post(0), .5);
      b.cylinder('metal', x, y - .08, z, .075, 1.18, 6);
    }
    // The south-bank woods part for the hotel forecourt and its approach.
    const foot = (p: number) => 18 + Math.max(0, Math.min(1, (120 - p) / 65)) * 88;
    const f = foot(p), g = foot(p + 5);
    b.tint('#776f5d');
    face(b, 'ground', [a.south(0, 0), d.south(0, 0), d.south(g, 0), a.south(f, 0)]);
    b.tint('#525e42');
    face(b, 'ground', [a.south(f, 0), d.south(g, 0), d.south(g + 74, 48), a.south(f + 74, 48)]);
    for (let j = 0; j < 6; j++) {
      const k = j < 2 ? 2 + rand() * 11 : f + (j - 2) * 12 + rand() * 10;
      if (p < 75 && k < f && (p >= -5 && p <= 19 || k > 8)) continue;
      const [x, y, z] = a.south(k, Math.max(0, k - f) * 48 / 74 - .51);
      if (!roadPlantingClear(course, x, z, 5)) continue;
      const species = j >= 3 || rand() < .34 ? FLORA_KIND.cedar : rand() < .45 ? FLORA_KIND.beech : FLORA_KIND.maple;
      const shade = species === FLORA_KIND.cedar ? .58 : 1;
      b.plant(species, x, y, z, rand() * 6.28, (.71 + rand() * .49) * (j > 1 ? 1.63 : .92),
        .18 * shade, .37 * shade, .13 * shade, rand() * 127);
    }
  }
}
