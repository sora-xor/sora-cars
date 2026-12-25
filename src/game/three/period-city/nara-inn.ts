import { Vector3 } from 'three';
import { FLORA_KIND } from './flora';
import { seeded, type PeriodCityLayout } from './layout';
import { roadPlantingClear } from './planting';
import { rock } from './valley-bank';
import { WINDOW_KIND, type CityMeshBuilder } from './geometry';

// Heights in the inn's local frame, whose origin is 8 cm below the road.
// The approaches are scenic estimates. Their profiles follow the rendered
// hillside, not the elevation of the straight line between the two ends.
export const INN_TERRACE = 3.8;
const HALF_WALK = 1.14;
const middle = (mikasa: boolean) => mikasa ? 0 : .72; // clear the lamp at 4,136 m

/** Timber sliding doors reach the terrace, unlike the windows alongside. */
export function innEntrance(b: CityMeshBuilder, mikasa: boolean, seed: number, left: number, right: number): void {
  const x = middle(mikasa), y = INN_TERRACE;
  b.window = [seed, WINDOW_KIND.lobby];
  b.colour.set('#3d3734');
  b.front('glass', left + .7, right - .7, y + .3, y + 3, 1.96);
  for (const side of [-1, 1]) {
    const edge = x + side * 1.15;
    for (let post = edge; post >= left + .3 && post <= right - .3; post += side * 2.3) {
      b.colour.set('#534236');
      b.box('wall', post - .08, post + .08, y, y + 3.8, 1.8, 2);
    }
    b.colour.set('#45382d');
    const door = x + side * .55;
    b.box('wall', door - .55, door + .55, y, y + 2.35, 1.84, 1.97);
    b.colour.set('#6b5547');
    b.front('glass', door - .48, door + .48, y + .09, y + 2.26, 1.83);
    b.colour.set('#ba9669');
    b.box('metal', x + side * .14 - .018, x + side * .14 + .018, y + .86, y + 1.23, 1.76, 1.84);
  }
  b.colour.set('#493626');
  b.box('wall', x - 1.37, x + 1.37, y + 2.34, y + 2.57, 1.64, 2);
  b.colour.set('#ffcf89');
  b.front('lamp', x - .67, x + .67, y + 2.39, y + 2.47, 1.63);
}

/** A stone walk behind the guardrail, in the same local frame as the inn.
 * Mikasa's bank climbs two metres in the first ten, so it has a flight of
 * steps. The longer Heijō approach climbs steadily to its upper landing. */
export function innWalk(b: CityMeshBuilder, mikasa: boolean, clearance: number): void {
  const x = middle(mikasa), left = x - HALF_WALK, right = x + HALF_WALK;
  const run: [number, number][] = [[1.45, .28]];
  if (mikasa) {
    run.push([2.15, .34]);
    for (let i = 0; i < 13; i++) {
      const start = 2.15 + .49 * i, top = .34 + .15 * (i + 1);
      run.push([start, top], [start + .49, top]);
    }
    run.push([14, 2.49], [29, 2.55]);
  } else run.push([6, .73], [18, 1.91], [33, 2.56], [52, 2.76]);
  run.push([clearance - 1.6, INN_TERRACE], [clearance, INN_TERRACE]);

  for (let i = 1; i < run.length; i++) {
    const [d0, y0] = run[i - 1]!, [d1, y1] = run[i]!;
    const z0 = d0 - clearance, z1 = d1 - clearance;
    if (d1 - d0 < .001) {
      b.colour.set('#827a6d');
      b.front('stone', left, right, y0, y1, z0);
      continue;
    }
    const grade = (y1 - y0) / (d1 - d0), n = Math.hypot(1, grade);
    b.colour.set('#aaa293');
    b.face('stone', [[left, y0, z0], [right, y0, z0], [right, y1, z1], [left, y1, z1]], [0, 1 / n, -grade / n]);
    // Carry the retaining sides into the bank, including beneath each tread.
    for (const side of [-1, 1]) {
      const edge = x + side * HALF_WALK;
      b.colour.set('#716f65');
      b.face('stone', [[edge, -1, z0], [edge, y0, z0], [edge, y1, z1], [edge, -1, z1]], [side, 0, 0]);
    }
  }
  b.front('stone', left, right, -1, run[0]![1], run[0]![0] - clearance);

  // A timber rail along each edge, running continuously above the nosings.
  const rail = mikasa ? [run[0]!, run[1]!, ...run.slice(-5)] : run;
  for (const side of [-1, 1]) {
    const edge = x + side * (HALF_WALK - .075);
    b.colour.set('#574233');
    for (let i = 1; i < rail.length; i++) {
      const [d0, y0] = rail[i - 1]!, [d1, y1] = rail[i]!;
      const z0 = d0 - clearance, z1 = d1 - clearance, span = z1 - z0;
      const grade = (y1 - y0) / span, n = Math.hypot(1, grade);
      for (const flank of [-1, 1]) {
        const u = edge + flank * .047;
        b.face('wall', [[u, y0 + .9, z0], [u, y0 + 1, z0], [u, y1 + 1, z1], [u, y1 + .9, z1]], [flank, 0, 0]);
      }
      b.face('wall', [[edge - .047, y0 + 1, z0], [edge + .047, y0 + 1, z0],
        [edge + .047, y1 + 1, z1], [edge - .047, y1 + 1, z1]], [0, 1 / n, -grade / n]);
      const bays = Math.ceil(span / 2.6);
      for (let k = 0; k < bays; k++) {
        const z = z0 + span * k / bays, y = y0 + (y1 - y0) * k / bays;
        b.box('wall', edge - .056, edge + .056, y - .08, y + .93, z - .055, z + .055);
      }
    }
    b.box('wall', edge - .056, edge + .056, INN_TERRACE, INN_TERRACE + .93, -.095, 0);
  }
}

/** Pools of light along the long walk, following each inn's own grade.
 * The stone footings are outside the timber rails on both sides. */
export function innGarden(b: CityMeshBuilder, layout: PeriodCityLayout, mikasa: boolean, clearance: number): void {
  const x = middle(mikasa);
  const stops: [number, number][] = mikasa ? [[2.42, .49], [8.68, 2.29], [14, 2.49], [22, 2.52], [29, 2.55], [37, 3.25]]
    : [[3, .43], [9, 1.03], [17, 1.81], [25, 2.21], [33, 2.56], [42, 2.65], [52, 2.76], [61, 3.37]];
  for (const side of [-1, 1]) {
    const u = x + side * 1.39;
    for (const [d, y] of stops) {
      const z = d - clearance;
      b.tint('#776962').box('stone', u - .23, u + .23, y - 1.5, y + .2, z - .23, z + .23);
      b.tint('#513028').box('wall', u - .09, u + .09, y + .2, y + 1.41, z - .09, z + .09);
      b.tint('#462733').box('metal', u - .26, u + .26, y + 1.37, y + 1.45, z - .26, z + .26);
      b.colour.setRGB(4.6, 1.72, .28);
      b.box('lamp', u - .19, u + .19, y + 1.45, y + 1.97, z - .19, z + .19, 'bt');
      b.beacon(u, y + 1.71, z, 2.41, .88, .2, .36);
      b.tint('#3c2830').box('metal', u - .29, u + .29, y + 1.97, y + 2.07, z - .29, z + .29, '');
      b.tint('#59444a').box('roof', u - .18, u + .18, y + 2.07, y + 2.16, z - .18, z + .18);
    }
  }
  // Root the clipped azaleas on the actual bank. Follow its contours
  // through both the steep stair and the shallow turn at the lower inn.
  const base = b.world(new Vector3()).y, random = seeded(mikasa ? 4220 : 4135);
  for (let i = 0; i < 106; i++) {
    const u = x + 2.49 + random() * 18.3;
    const depth = 2.69 + 13.1 * random() + Math.sin(u * .68) * .73;
    const localZ = depth - clearance, site = b.world(new Vector3(u, 0, localZ));
    const ground = layout.vegetationGroundHeightAt(site.x, site.z);
    if (ground == null || !Number.isFinite(ground) || !roadPlantingClear(layout.course, site.x, site.z, 2.1)) continue;
    const y = ground - base;
    if (i % 9 === 0) rock(b, [u, y - .13, localZ], .49 + random() * .75, .57 + random(), i % 2 === 0, random);
    else if (i % 5 === 0) b.plant(FLORA_KIND.susuki, u, y - .06, localZ, random() * 6.28, .91 + random() * .54, .69, .56, .36, i);
    else b.plant(FLORA_KIND.bush, u, y - .11, localZ, random() * 6.28, 1.1 + 1.45 * random(),
      layout.course.storySummer || i % 4 ? .129 : .74, .16 + random() * .2, .047, i * 5);
  }
  const z = (mikasa ? 10 : 6) - clearance, level = mikasa ? 2.38 : .73;
  for (const side of [-1, 1]) {
    const u = x + side * 1.79;
    b.tint('#a39c89').box('stone', u - .31, u + .31, level - 2.32, level + .61, z - .3, z + .3);
    b.tint('#6b3224').box('wall', u - .18, u + .18, level + .61, level + 4.02, z - .18, z + .18);
    b.tint('#8b4931').box('wall', u - .46, u + .46, level + 3.52, level + 3.81, z - .26, z + .26);
  }
  b.tint('#612e25').box('wall', x - 2.65, x + 2.65, level + 3.79, level + 4.07, z - .92, z + .92, '');
  b.tint('#473942').gableRoof('roof', x - 2.47, x + 2.47, z - .71, z + .71, level + 4.25, .71, .53);
  b.tint('#615466').box('roof', x - 2.89, x + 2.89, level + 4.87, level + 5.09, z - .12, z + .12);
}
