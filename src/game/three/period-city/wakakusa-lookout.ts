import { Color } from 'three';
import { parkedCar } from './buildings';
import { FLORA_KIND } from './flora';
import { PAPER_LIGHT, type CityMeshBuilder, type Vec3 } from './geometry';
import { seeded, type PeriodCityPose } from './layout';
import { paintedFront, paintedSide } from './painted-shops';
import { signPrint, verticalIndex } from './signs';
import { rock } from './valley-bank';

const sides = [-1, 1] as const;
const height = .81, crest = 11, width = 15;

function andon(b: CityMeshBuilder, x: number, y: number, z: number): void {
  b.tint('#352731');
  for (const h of [y - .36, y + .29]) b.box('metal', x - .25, x + .25, h, h + .07, z - .25, z + .25);
  b.colour.setRGB(4.72, 1.94, .45);
  b.paperLight(PAPER_LIGHT.andon, () => b.box('lamp', x - .19, x + .19, y - .29, y + .29, z - .19, z + .19, 'bt'));
  b.beacon(x, y, z, 2.2, .85, .19, .49);
  for (const side of sides) b.tint('#633d2d').front('wall', x + side * .17 - .015, x + side * .17 + .015,
    y - .29, y + .29, z - .2);
}

/** An open counter, a row of paper doors and a shaded bench under the same tiled eave. */
function teaHouse(b: CityMeshBuilder): void {
  b.tint('#827572').box('stone', -6.45, 6.45, -.5, .34, -2, 6.48);
  b.tint('#ab9b83').box('stone', -5.74, 5.74, 0, .17, -2.42, -2);
  b.tint('#57342b').box('wall', -5.93, 5.93, .34, 3.56, 0, 6.34);
  b.tint('#efe0bc').gableEnds('wall', -5.93, 5.93, 0, 6.34, 3.56, 1.88);
  b.tint('#383445').gableRoof('roof', -5.93, 5.93, 0, 6.34, 3.56, 1.88, 1.86);
  b.tint('#58525b').box('roof', -7.18, 7.18, 5.4, 5.63, 3.02, 3.32);
  for (let i = -24; i <= 24; i++) {
    const x = i * .29;
    b.tint('#524a55').face('roof', [[x - .033, 2.88, -1.88], [x + .033, 2.88, -1.88],
      [x + .033, 5.48, 3.17], [x - .033, 5.48, 3.17]], [0, .889, -.458]);
  }
  b.tint('#412327').box('metal', -7.07, 7.07, 2.67, 2.89, -1.91, -1.59, '');
  b.tint('#a24f2e').box('wall', -6.63, 6.63, 2.54, 2.71, -1.47, -1.21, '');
  for (let i = 0; i < 6; i++) {
    const x = -5.85 + 1.95 * i, counter = i < 2;
    paintedFront(b, (['counter', 'tea', 'curtain', 'shoji', 'slats', 'dining'] as const)[i]!,
      x, x + 1.95, counter ? 1.16 : .37, 2.72, -.04, 1.48);
    if (counter) b.tint('#a46138').box('wall', x, x + 1.95, 1, 1.16, -.46, 0);
    if (i % 2 === 0) andon(b, x + .91, 2.25, -1.66);
  }
  paintedSide(b, 'shoji', 5.96, .24, 5.92, .79, 2.71, 1, 1.24);
  for (let i = 0; i < 7; i++) {
    const x = -5.85 + 1.95 * i;
    b.tint('#391f21').box('wall', x - .089, x + .089, .34, 2.82, -.17, 0);
    if (!(i % 2)) {
      b.box('wall', x - .11, x + .11, .38, 2.6, -1.43, -1.21);
      b.tint('#89796c').box('stone', x - .15, x + .15, .34, .65, -1.47, -1.17);
    }
  }
  const print = b.print;
  b.print = signPrint('vertical', verticalIndex('茶屋'));
  b.tint('#542a22').box('wall', 5.38, 6.32, .48, 2.76, -1.69, -1.42);
  b.tint('#fff1df').front('sign', 5.44, 6.26, .56, 2.67, -1.7);
  b.print = print;
  for (const x of [2.56, 4.84]) b.tint('#362227').box('wall', x - .1, x + .1, .34, .74, -1.32, -.66);
  b.tint('#ab3924').box('wall', 2.21, 5.23, .74, .86, -1.4, -.58);
}

/** Continue the exact width and grade of the last road sample into a
 * short convex crest, then a level, marked turning area. Local +Z is uphill. */
export function wakakusaLookout(b: CityMeshBuilder, end: PeriodCityPose, summer: boolean): void {
  b.frame(end.x, end.y, end.z, end.heading);
  const random = seeded(6225);
  function section(i: number, side: number, inset = 0, lift = 0): Vec3 {
    const t = i / 6;
    return [side * (end.width + (width - end.width) * t * t - inset), height * t * (1.7 - .7 * t) + lift, crest * t];
  }
  const road = '#7b787d', grass = summer ? '#768549' : '#947c4e';
  // Overlap the hillside under the final verge. The terrain sampler
  // ends a few metres short of the two corners of the turnout.
  const soil = seeded(1245);
  for (const s of sides) {
    const lo = s * (end.width + 1.52);
    b.tint(grass).face('ground', [[lo, -.14, 0], [s * 52, -.14, 0], [s * 52, -2.54, -16], [lo, -2.54, -16]],
      [0, .989, -.148]);
    for (let i = 0; i < 28; i++) {
      const x = s * (end.width + 2.48 + soil() * 6.4), z = -soil() * 11, y = -.14 + .15 * z;
      if (i % 5 === 0) rock(b, [x, y - .14, z], .62 + soil() * .71, .71 + soil() * .56, true, soil);
      else b.plant(FLORA_KIND.bush, x, y - .12, z, soil() * 6.28, 1.4 + soil() * 1.27,
        summer ? .11 : .55 + soil() * .3, .24 + soil() * .11, .041, 73 + i);
    }
  }
  for (let i = 0; i < 6; i++) {
    const slope = (section(i + 1, 1)[1] - section(i, 1)[1]) * 6 / crest;
    const up: Vec3 = [0, 1 / Math.hypot(slope, 1), -slope / Math.hypot(slope, 1)];
    b.tint(road).face('ground', [section(i, -1), section(i, 1), section(i + 1, 1), section(i + 1, -1)], up);
    for (const s of sides) {
      const a = section(i, s), c = section(i + 1, s);
      b.tint('#dfd8c3').face('wall', [section(i, s, .31, .021), section(i, s, .44, .021),
        section(i + 1, s, .44, .021), section(i + 1, s, .31, .021)], up);
      // Lower the grass with the grade on both sides of the mouth. A
      // flat slab at the crest height would protrude through the lane.
      const verge = (v: Vec3, x: number): Vec3 => [x, v[1] - .14, v[2]];
      b.tint(grass).face('ground', [verge(a, a[0]), verge(a, s * 52), verge(c, s * 52), verge(c, c[0])], up);
      b.tint('#8d8073').face('stone', [a, c, verge(c, c[0]), verge(a, a[0])], [s, 0, -.3]);
      const [x, y, z] = section(i + 1, s, .13);
      b.tint('#7e7772').cylinder('metal', x, y, z, .073, .87, 8);
      b.tint('#352e37').cylinder('metal', x, y + .59, z, .079, .22, 8);
      b.tint('#e1933d').cylinder('metal', x, y + .64, z, .08, .107, 8);
    }
  }
  // A shallow drainage channel marks the change of paving at the crest.
  const w = end.width - .07;
  b.tint('#423b42').flat('metal', -w, w, .01, .34, .049);
  for (let x = -w; x < w; x += .146) b.tint('#867d75').flat('metal', x, x + .036, .01, .34, .052);
  b.frame(end.x, end.y + height, end.z, end.heading);
  b.tint('#716553').box('stone', -width, width, -9, 0, crest, 35, 'btf');
  b.tint(road).flat('ground', -width, width, crest, 35, 0);
  // Parking on the left, across from the tea shop. Wheel stops sit
  // behind the tyres and thin painted lines leave the turning aisle open.
  b.frame(end.x, end.y + height, end.z, end.heading + Math.PI / 2);
  for (let i = 0; i <= 7; i++) {
    const x = -13 - 2.61 * i;
    b.tint('#e1d9c4').flat('wall', x - .055, x + .055, 8.24, 13.4, .018);
    if (i === 7) continue;
    b.tint('#857875').box('stone', x - 2.19, x - .41, 0, .16, 12.67, 12.91);
    const paint = ['#dad4bd', '', '#754134', '#42576e', '', '', '#c4bbac'][i];
    if (paint) {
      b.tint('#382e35').flat('wall', x - 2.28, x - .32, 8.41, 13.11, .024);
      parkedCar(b, x - 1.31, 8.56, new Color(paint));
    }
  }
  const place = (x: number, y: number, z: number, turn: number) => b.frame(
    end.x + x * Math.cos(end.heading) + z * Math.sin(end.heading), end.y + height + y,
    end.z - x * Math.sin(end.heading) + z * Math.cos(end.heading), end.heading + turn);
  place(0, 0, 0, 0);
  b.tint(grass).flat('ground', -52, 52, crest, 67, -.14);
  b.tint('#88796a').box('stone', -15, 15, -.29, .18, 34.18, 39);
  for (let i = -7; i <= 7; i++) {
    const x = i * 2;
    b.tint('#4a3029').box('wall', x - .088, x + .088, .18, 1.33, 37.81, 37.99);
    b.tint('#71646a').box('metal', x - .11, x + .11, 1.33, 1.41, 37.79, 38);
    if (i % 3 === 0) andon(b, x, 1.74, 37.9);
    if (i < 7) for (const y of [.58, 1.09])
      b.tint('#845239').box('wall', x + .08, x + 1.92, y, y + .11, 37.82, 37.98);
  }
  // Leave a low saddle between the trees so that the far ridge remains visible.
  for (const s of sides) {
    for (let i = 0; i < 24; i++) {
      const x = s * (16 + random() * 17), z = 7 + i * 2.3, scale = .86 + random() * 1.23;
      if (s === -1 && Math.abs(z - 26) < 11 && x > -24) continue;
      if (i % 4 === 1) b.plant(FLORA_KIND.cedar, x, -.31, z, random() * 6.28, scale * .82, .054, .116, .057, i);
      else b.plant(FLORA_KIND.maple, x, -.21, z, random() * 6.28, scale,
        summer ? .16 : .92, summer ? .36 : .066 + .42 * random(), .038, i * 13);
    }
    for (let i = 0; i < 86; i++) {
      const x = s * (4.7 + random() * 16), z = i < 40 ? 39.8 + random() * 8 : 1 + random() * 10;
      if (z < crest && Math.abs(x) < end.width + 1 + (width - end.width) * (z / crest) ** 2) continue;
      const t = Math.min(z / crest, 1), y = height * (t * (1.7 - .7 * t) - 1);
      b.plant(i % 4 ? FLORA_KIND.susuki : FLORA_KIND.bush, x, y - .22, z, random() * 6.28,
        .74 + random() * .8, .67, .58, .28, i * 13);
    }
  }
  for (let i = 0; i < 19; i++) {
    const x = i * 2.35 - 20;
    b.plant(FLORA_KIND.maple, x, -.33, 55 + soil() * 6, soil() * 6.28, .48 + soil() * .53,
      summer ? .11 : .83 + .2 * soil(), summer ? .31 : .091 + .23 * soil(), .024, i * 17);
  }
  place(-11.38, 0, 25, -.91);
  teaHouse(b);
  b.frame(0, 0, 0, 0);
}
