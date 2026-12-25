import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { seeded } from './layout';
import { face, rock } from './valley-bank';

// Along the climb, height at the rim, and setback of the foot. Three spurs
// break the slopes above the road. The tallest bluff faces the approach.
const rim: readonly Vec3[] = [
  [-38, 0, 17], [-35, 2.8, 13], [-31, 5, 11], [-28, 8.3, 8], [-26, 6.9, 8.7],
  [-22, 11, 6.7], [-19, 13, 4.3], [-16, 14.1, 4.8], [-11, 12.8, 7.1], [-9, 11.3, 8.5],
  [-6, 15.3, 7.3], [-3, 21, 4.2], [2, 22.5, 2.8], [6, 21.5, 4.1], [8.5, 19.4, 4.9],
  [12, 20.8, 4.3], [16, 18.3, 5.8], [19, 15, 9], [21, 13.5, 7.3], [25, 15, 5.5],
  [28, 12.8, 6], [31, 9, 8.2], [34, 7, 10.1], [36, 4.7, 12.6], [38, 0, 15],
];
const grade = (x: number) => .0375 * x;
type Random = () => number;

/** Isolated bushes on the shelves. Only the spring race has azalea flowers.
 * The bloom cards use the city flower shader, like the river gardens. */
function azalea(b: CityMeshBuilder, point: Vec3, size: number, summer: boolean, seed: number): void {
  const [x, y, z] = point, rand = seeded(seed);
  b.plant(FLORA_KIND.bush, x, y - .13, z, rand() * 6.28, size, summer ? .1 : .17, .3, .09, seed);
  if (summer) return;
  const pink = rand();
  for (let i = 0; i < 18; i++) {
    const angle = rand() * 3.9 - .42, c = Math.cos(angle), s = Math.sin(angle);
    const u = rand() * .88, width = (.052 + .078 * rand()) * size;
    const px = x - c * u * size * .57, py = y + (.56 - .4 * u * u + rand() * .16) * size;
    const pz = z - s * u * size * .57;
    const petal = (a: number, d: number): Vec3 =>
      [px + width * (s * a + .6 * c * d), py + .8 * width * d, pz + width * (.6 * s * d - c * a)];
    b.colour.setRGB(.88 + .38 * rand(), .18 + .39 * pink, 1);
    b.face('flower', [petal(-1, -1), petal(1, -1), petal(1, 1), petal(-1, 1)], [-.8 * c, .6, -.8 * s]);
  }
}

/** Each layer follows the same fault lines. An inset course casts a dark
 * seam between the warmer beds. Ledges step back into the hill in long,
 * uneven shelves with vegetation rooted directly at the exposed corners. */
function cliff(b: CityMeshBuilder, rand: Random, summer: boolean): void {
  const beds = [
    // height fraction, setback, stone tint
    [0, 0, 0x746d68], [.14, .62, 0x878078], [.22, 1.65, 0xa4a19b],
    [.25, 2.27, 0x64655b], [.274, 1.67, 0x615b57], [.47, 2.02, 0xaaa49d],
    [.53, 3.69, 0x727366], [.65, 4.35, 0xb9b3ae], [.675, 4.98, 0x857b6b],
    [.696, 4.38, 0x665b59], [.89, 5.42, 0xb4aca2], [.96, 6.75, 0xa79e90],
    [1, 8.4, 0x62654b],
  ] as const;
  const weather = seeded(8042);
  let previous: Vec3[] = [];
  for (const [index, [x, height, foot]] of rim.entries()) {
    const split = x === -22 || x === -11 || x === -3 || x === 6 || x === 16 || x === 25;
    const recess = rand() * .81, dip = (rand() - .5) * .53;
    const base = grade(x) - (height === 0 ? 1.5 : 0);
    const section: Vec3[] = [[x, -5, foot]];
    for (const [t, depth] of beds) {
      const y = height * (t + t * (1 - t) * (dip + .29 * Math.cos(.23 * x)));
      const run = t * (1 - (x / 38) ** 2);
      const z = foot + depth + recess + (rand() - .5) * 1.32;
      const fracture = .41 * Math.sin(.65 * y + x);
      section.push([x + (1.7 + fracture) * run, base + y - 1.6 * (1 - t), z]);
    }
    const peak = section.at(-1)!;
    section.push([x, base + height * .78, 27 + rand() * 1.7], [x, -5, 31.7]);

    // Slender joint faces, recessed from the block on either side. Only
    // some joints extend the full height or cut into the foot of the bluff.
    const join = (next: Vec3[], shadow: boolean) => {
      for (let i = 1; i < next.length; i++) {
        const a = previous[i - 1]!, c = previous[i]!, d = next[i]!, e = next[i - 1]!;
        const bed = beds[i - 1], tint = bed ? bed[2] : 0x666b50;
        b.colour.set(tint).multiplyScalar((shadow ? .35 : 1) * (.54 + .72 * weather()));
        if (shadow || !bed) face(b, 'granite', [a, c, d, e], bed ? [0, 0, -1] : [0, 1, 0]);
        else {
          face(b, 'granite', [a, c, d], [0, 0, -1]);
          face(b, 'granite', [a, d, e], [0, 0, -1]);
        }
      }
      previous = next;
    };
    // A narrower tooth projects from each broad slab. Its sides wander
    // across the exposed beds but the ridge fades into the backslope.
    if (previous.length) {
      const f = .31 + weather() * .29, projection = .37 + weather() * 1.15;
      join(section.map(([u, y, z], i) => {
        const [pu, py, pz] = previous[i]!;
        const t = beds[i - 1]?.[0] ?? 0;
        const rough = i > 0 && i <= beds.length ? projection : 0;
        return [
          pu + (u - pu) * f + .23 * Math.sin(9 * t + x),
          py + (y - py) * f + .32 * rough * Math.sin(6 * t + x),
          pz + (z - pz) * f - rough * (weather() + .3 * Math.cos(15 * t + x)),
        ];
      }), false);
    }
    if (split) {
      const breakAt = rand() < .5 ? 0 : 4;
      join(section.map(([u, y, z], i) => [u - .58, y, z + .12 * Math.sin(i)]), false);
      join(section.map(([u, y, z], i) => [u - .24, y, z + (i > breakAt && i <= beds.length ? .94 : .04)]), true);
      join(section, true);
    } else if (previous.length) join(section, false);
    else previous = section;

    if (height < 2) continue;
    const [px, py, pz] = peak;
    const cedar = rand() < .36;
    b.plant(cedar ? FLORA_KIND.cedar : FLORA_KIND.pine, px, py - .48, pz, rand() * 6.28,
      (cedar ? .53 : 1) * (.67 + rand() * .62), .1, .25, .13, index);
    for (const i of [3, 6, 8, 11, 13]) {
      const [u, y, z] = section[i]!;
      if (i === 6 && rand() < .34) azalea(b, [u, y, z - .32], 1.55, summer, 5040 + x * 78);
      else if (i === 13 || rand() < .53) {
        if (i < 13 && height > 5) {
          const r = .68 + weather() * .97;
          rock(b, [u, y - .58 * r, z], r, r * .93, false, weather, .72);
        }
        b.plant(FLORA_KIND.bush, u, y - .16, z - .43, rand() * 6, 1.46 + rand() * 1.92, summer ? .13 : .21, .37, .13, index + i);
        b.plant(FLORA_KIND.sward, u + .36, y - .1, z - .36, rand() * 6, 1.4 + rand(), summer ? .32 : .61, .69, .37, index + i);
      }
    }
  }
}

/** Shirogake, the pale road cut at Kiyotaki. Keep the toe of the
 * slope in the road frame so scree and grass follow the local grade. */
export function shirogake(b: CityMeshBuilder, summer: boolean): void {
  const rand = seeded(50401986);
  cliff(b, rand, summer);
  for (let i = 1; i < rim.length - 1; i++) {
    const [x, , foot] = rim[i]!;
    const size = Math.min(.97 + rand() * 1.36, foot * .54);
    rock(b, [x, grade(x), foot - .24], size, size * (.73 + rand()), false, rand, .8);
    for (let j = 0; j < 3; j++) {
      const u = x + rand() * 2.9 - 1.45, z = .84 + (foot - .72) * rand();
      const y = grade(u) - .22;
      const radius = .24 + rand() * Math.min(.86, z * .36);
      rock(b, [u, y, z], radius, radius * (.49 + rand() * .79), false, rand, .48 + .31 * rand());
      const grass = j % 2 === 0;
      b.plant(grass ? FLORA_KIND.susuki : FLORA_KIND.bush, u, y, z - .29, rand() * 6.28, .68 + rand() * 1.26,
        grass ? .54 : .2, grass ? .52 : .36, .15, i * 7 + j);
    }
    if (i % 3 === 1) azalea(b, [x, grade(x) - .04, foot * .49], 1.9, summer, i * 555);
  }
}
