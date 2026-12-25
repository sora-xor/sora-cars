import { DEYAMA_RAIL, suspensionZ } from './deyama-plan';
import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { seeded, type PeriodCityLayout, type PeriodCityPose } from './layout';
import { roadPlantingClear } from './planting';
import { face, rock } from './valley-bank';

/** Widths are measured in the railway frame. The water bends between the two
 * bridges while the east wall rises to a narrow shelf for the railway. */
const water = (z: number) => DEYAMA_RAIL - 43 + .022 * z;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

export function deyamaBanks(b: CityMeshBuilder, layout: PeriodCityLayout, at: PeriodCityPose) {
  const c = Math.cos(at.heading), s = Math.sin(at.heading), rand = seeded(19170607);
  const world = (x: number, z: number) => [at.x + x * c + z * s, at.z - x * s + z * c] as const;
  const height = (x: number, z: number) => (layout.groundHeightAt(...world(x, z)) ?? at.y - .08) - at.y;
  function plant(x: number, y: number, z: number, scale: number, bush = false) {
    // Follow the suspension deck's slight skew. A circular stand-off about
    // a fixed station can leave the crown of a tree on the rising approach.
    if (x < -6 && Math.abs(z - suspensionZ(x)) < (bush ? 5.5 : 9)) return;
    if (!roadPlantingClear(layout.course, ...world(x, z), bush ? 1.76 : 5.1)) return;
    const cedar = rand() < .33;
    const kind = bush ? FLORA_KIND.bush : cedar ? FLORA_KIND.cedar : rand() < .5 ? FLORA_KIND.beech : FLORA_KIND.maple;
    b.plant(kind, x, y - .46, z, rand() * 6.28, scale, cedar ? .11 : .22, .27 + rand() * .17, .12, rand() * 100);
  }
  function profile(z: number): Vec3[] {
    const lip = -6.21 - .084 * Math.max(0, -z - 54), crest = height(lip, z) - .16;
    const y = water(z), shelf = clamp((12 - Math.abs(z)) / 6);
    const walk = clamp((Math.abs(z + 45) - 4.2) / 7.1);
    const drift = 6 * Math.sin(z * .043) - 1.4 * Math.cos(z * .13);
    const rough = (x: number, h: number, amount = 1) => [x + (rand() - .5) * amount * 2, h + (rand() - .5) * amount * 3, z] as Vec3;
    const ridge = Math.min(1, Math.abs(z) / 37);
    const points: Vec3[] = [
      [lip, crest, z], rough(-10.7, crest - 3, .61), rough(-17, y + 16, 1.42),
      rough(-28 + drift, y + 1.33), [-33.7 + drift + rand(), y, z],
      [-51 + drift + 2.33 * Math.cos(z * .13), y, z], rough(-54.6 + drift, y + 1.1, .71),
      rough(-61 + drift * .69, y + 12, 1.41), rough(-69, -8, .82),
      rough(-74, -4.8 + walk * (1 - shelf) * (12 + ridge * 3), .64),
      [-80.5, -4.9 + walk * (13.5 + 4.4 * ridge), z],
      [-87, -4.8 + walk * (26 + 3 * Math.sin(.7 * z)), z],
      [-96, -4.4 + walk * (26 + 4.21 * Math.cos(.33 * z)), z], [-108, height(-108, z) - .3, z],
    ];
    // Close the view along the winding river with wooded spurs rising
    // into the ordinary mountain mesh. Overlap it by at least a cell.
    const end = clamp((Math.abs(z + 6) - 52) / 18);
    const spur = z < 0 ? clamp((-z - 60) / 8) * clamp((76 + z) / 8) : clamp((z - 40) / 16) * clamp((64 - z) / 8);
    if (!spur && !end) return points;
    return points.map(([x, h]) => {
      const skirt = h + end * (height(x, z < 0 ? -76 : 64) - .4 - h);
      const crest = 11 + 6 * Math.sin(x * .137) + 3 * Math.cos(x * .41);
      const rise = spur * clamp((-x - 7) / 14) * clamp((103 + x) / 19);
      return [x, skirt + rise * (crest - skirt), z];
    });
  }
  let prior = profile(-76);
  for (let z = -72; z <= 64; z += 4) {
    const row = profile(z);
    for (let i = 0; i < row.length - 1; i++) {
      const a = prior[i]!, c = prior[i + 1]!, u = row[i]!, v = row[i + 1]!;
      const wet = i === 4 && z >= -56 && z <= 40;
      b.tint(wet ? '#ffffff' : i > 8 || i === 0 ? '#64724e' : '#7c796d');
      face(b, wet ? 'water' : 'stone', [a, c, v, u]);
      if (wet) {
        // Gravel bars interspersed with solitary rocks in the current.
        const bar = rand() < .5 ? .18 : .82, count = 2 + Math.floor(rand() * 6);
        for (let j = 0; j < count; j++) {
          const t = j ? bar + .32 * (rand() - .5) : rand(), r = .41 + 1.68 * rand() ** 2;
          const f = rand(), h = z - 4 + 4 * f;
          const x = (a[0] + t * (c[0] - a[0])) * (1 - f) + (u[0] + t * (v[0] - u[0])) * f;
          rock(b, [x, water(h) - .14, h], r, r * .81, false, rand);
          for (let k = 0; k < 4; k++) {
            const q = h - r * (.55 + .31 * k), dx = (.63 + .67 * rand()) * r;
            b.colour.setRGB(.066, .126, .19).multiplyScalar(.3 + rand());
            b.flat('lamp', x - .72 * dx, x + dx, q - .08 * r, q + .06 * r, water(q) + .047);
          }
        }
        continue;
      }
      if (i < 1 || i > 11) continue;
      const [x, h] = a;
      if (z >= 52 || z <= -64) {
        plant(x, h, z - 4, 1.31 + .63 * rand());
        if (i >= 3 && i < 7) plant((x + c[0]) / 2, (h + c[1]) / 2, z - 4, 1.26 + .7 * rand());
        continue;
      }
      if (i === 4 || i === 5) continue;
      if ((i === 3 || i === 6 || i === 7 || i === 2) && rand() < .58) {
        const t = rand(), radius = 2.12 + rand() * 1.84;
        const rise = radius * (.65 + rand() * .35);
        // Bury the shoulder of each outcrop in the slope, leaving a low
        // mossy ledge against the mist above the channel.
        rock(b, [x + t * (u[0] - x), h + t * (u[1] - h) - rise * .54, z - 4 + t * 4],
          radius, rise, true, rand, .68);
      }
      if (Math.abs(z - 4) < 7 && i !== 7 && i !== 2) continue;
      if (i >= 8 || i === 1 || i === 2) plant(x, h, z - 4, .87 + rand() * .81);
      else plant(x, h, z - 4, 1.8 + rand() * 2.31, true);
    }
    prior = row;
  }
  // The close hillside at the Gōra end of the line. Make a bonnet over
  // the tunnel, leaving a bore down to the rail rather than a solid block.
  for (const side of [-1, 1]) {
    for (let x = 12; x < 45; x += 4) {
      rock(b, [x + 1.5, 7.4, side * 8], 4.1, 10.5 + rand() * 3, true, rand);
      plant(x + 1.75, 16.75, 7.92 * side, .95 + rand() * .6);
      plant(x + 1.8, 2.3, side * 10.87, 1.12 + rand() * .27);
    }
    b.tint('#5e6056').box('stone', 13.71, 44.15, -.32, 16.4, side * 7.2 - 3.14, side * 7.2 + 3.14);
  }
  b.tint('#4f5944').box('stone', 14, 44, 15.22, 17.49, -6, 6);
  for (let x = 16; x < 45; x += 3.3) plant(x, 17.52, rand() * 5 - 2.5, .87 + rand() * .63);
}
