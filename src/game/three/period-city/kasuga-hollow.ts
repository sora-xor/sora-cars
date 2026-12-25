import { MathUtils } from 'three';
import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { seeded, type PeriodCityLayout } from './layout';

/** The small pool and deer meadow in the Nara Park illustration. An art placement
 * in the hollow below the driveway, separate from the mapped temple ponds.
 * Metres west and north of the Street route origin, elevations in metres. */
const X = -2259, Z = 1390, RX = 25, RZ = 34, LEVEL = 161;
export const KASUGA_BEND = 3735;

/** Keep the pool level in the shared, six-metre hillside mesh. The raised lip
 * lies under the outer edge of the water and falls back to the existing slope
 * before the lower leg of the hairpin. The near bank retains its own relief. */
export function kasugaBasin(x: number, z: number, y: number): number {
  // Between the upper and lower turns the 130 m hillside sampler loses
  // the lower road first. Its last triangles used to rise to the height
  // of the upper road, then end abruptly. Continue the wooded hollow
  // towards the lower turn, retaining some of the small-scale relief.
  if (x < -2350 && y > 187) {
    const west = (x + 2518) / 166, north = (z - 1310) / 181;
    const r = west * west + north * north;
    if (r < 1) {
      const bank = 187 + 84 * MathUtils.smoothstep(r, .08, 1);
      const surplus = Math.max(0, y - bank);
      return y - .9 * surplus * MathUtils.smoothstep(surplus, 0, 6);
    }
  }
  const u = (x - X) / RX, v = (z - Z) / RZ;
  const r2 = u * u + v * v;
  if (r2 >= 1.38 ** 2) return y;
  const radius = Math.sqrt(r2);
  const shore = radius + .054 * Math.sin(.27 * x + .14 * z) + .043 * Math.sin(.29 * z);
  const shelf = LEVEL - 1.6 + 3.05 * MathUtils.smoothstep(shore, .54, .98);
  const rim = Math.max(shelf, y);
  return MathUtils.lerp(MathUtils.lerp(shelf, rim, MathUtils.smoothstep(radius, .64, 1.03)), y, MathUtils.smoothstep(radius, 1.12, 1.38));
}

/** The two switchbacks both seed trees into this glade. Use the actual root
 * positions so the clearing stays open on both approaches. */
export function kasugaGlade(x: number, z: number): boolean {
  return x > -2292 && x < -2226 && z > 1328 && z < 1427 && z > 1328 + Math.max(0, x + 2273) * .79;
}

export function kasugaPool(b: CityMeshBuilder, layout: PeriodCityLayout): void {
  b.frame(0, 0, 0, 0);
  const bank = (a: number, r: number): Vec3 => [X + RX * Math.cos(a) * r, LEVEL, Z + RZ * Math.sin(a) * r];
  // Paired quadrants keep the same four-vertex packing as canals. The blue
  // channel selects the open sky reflection in nature-water.ts.
  b.colour.setRGB(1, 1, .75);
  const angle = Math.PI / 24;
  for (let i = 0; i < 48; i += 2) {
    b.face('water', [[X, LEVEL, Z], bank(i * angle, 1.035), bank((i + 1) * angle, 1.035),
      bank((i + 2) * angle, 1.035)], [0, 1, 0]);
  }
  const random = seeded(19863735), summer = layout.course.storySummer;
  const maple = (x: number, z: number, size: number, gold: boolean) => {
    const y = layout.vegetationGroundHeightAt(x, z);
    if (y == null || !Number.isFinite(y)) return;
    b.plant(FLORA_KIND.maple, x, y - .19, z, random() * 6.28, size, summer ? .12 : 1.26,
      summer ? .41 : gold ? .48 : .08, .037, Math.floor(random() * 1000));
  };
  // A high canopy above the deer, then shorter trees at the water's edge.
  maple(-2286, 1345.4, 1.95, false);
  maple(-2275, 1348, 1.15, true);
  maple(-2284, 1361, 1.32, true);
  maple(-2287, 1376, 1.22, false);
  maple(-2283, 1381, 1.28, false);
  for (let i = 0; i < 24; i++) {
    const [x, , z] = bank((i + random()) * .164 - .7, 1.14 + .21 * random());
    maple(x, z, .78 + random() * .72, i % 3 === 2);
  }
  // Low banks of sunlit azalea and straw-coloured grass.
  for (let i = 0; i < 260; i++) {
    const x = -2290 + random() * 13, z = 1334 + random() * 38;
    const y = layout.vegetationGroundHeightAt(x, z);
    if (y == null || !Number.isFinite(y) || y < LEVEL + .65) continue;
    const shrub = i % 3 !== 0, amber = .22 + .34 * Math.sin(.51 * x + .31 * z) ** 2;
    const grazed = z < 1346 && x < -2281;
    b.plant(shrub ? FLORA_KIND.bush : FLORA_KIND.sward, x, y - .12, z, random() * 6.28,
      (.83 + random() * 1.16) * (grazed ? .33 : 1), summer ? .12 : 1.64, summer ? .47 : shrub ? amber : .88, .06, Math.floor(random() * 1000));
  }
}
