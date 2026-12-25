import { isRealPicture } from '../graphics';
import { realCedarHeight } from '../real/nature-trees';
import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { poseAt, seeded, type PeriodCityCourse, type PeriodLandmark } from './layout';
import { siteBoard } from './signs';

// Local X follows Route 120, Z runs up the bank from its right edge.
// Distances in metres. Keep the giant's roots entirely on the earth bank.
const TAU = Math.PI * 2, foot = .37, setback = 4.7;
const cedarSeed = 1900;
let cedarHeight: number | undefined;
type Random = () => number;

/** Low stone pitching and a mossy mound. The roots fan out into the soil. */
function rootBed(b: CityMeshBuilder, rand: Random) {
  const centre: Vec3 = [0, foot, setback];
  const rim = (a: number, y: number, r = 1): Vec3 =>
    [2.93 * Math.cos(a) * r, y, setback + 2.54 * Math.sin(a) * r];
  for (let i = 0; i < 28; i++) {
    const a = TAU * i / 28, c = TAU * (i + 1) / 28, m = (a + c) / 2;
    const outward: Vec3 = [Math.cos(m), 0, Math.sin(m)];
    const h = .14 + rand() * .08, l = rim(a, .13), r = rim(c, .13);
    b.tint(rand() < .6 ? '#575631' : '#52512f').face('ground', [l, r, centre], [0, 1, 0]);
    b.tint('#4a453a').face('stone', [l, r, rim(c, -.43), rim(a, -.43)], outward);
    const p = rim(a + .002, h, 1.036), q = rim(c - .002, h, 1.036);
    b.tint(rand() < .38 ? '#666453' : '#787363').face('granite', [p, q, rim(c - .002, -.39, 1.04),
      rim(a + .002, -.39, 1.04)], outward);
    b.face('granite', [p, q, rim(c - .002, h, .91), rim(a + .002, h, .91)], [0, 1, 0]);
    if (i % 3 === 0 || i < 14) {
      const [x, , z] = rim(a, 0, .88);
      b.plant(FLORA_KIND.grass, x, .16, z, a, .47 + rand() * .32, .27, .35, .12, 170 + i);
    }
  }
  b.rootBedModel?.(setback);
  if (b.fern) {
    const pick = seeded(41900);
    // Between the exposed roots, inside the low stone pitching. Keep
    // the inscription at the left of the mound clear.
    for (const i of [3, 9, 14, 15, 19, 20, 22, 23, 25, 26, 27]) {
      const r = .78 + pick() * .087;
      const [x, , z] = rim((i + .27 * pick()) * TAU / 28, 0, r);
      b.fern(x, foot + (.13 - foot) * r, z, .46 + pick() * .36, TAU * pick(), .8 + .48 * pick());
    }
  }
}

/** The flutes spread at grade, merge into the tall cedar's photographed
 * bark above the rope and sweep slightly towards the road. */
function buttresses(b: CityMeshBuilder, rand: Random) {
  const n = 72;
  const rings = [
    [-.37, 1.55, 1.11], [.09, 1.23, .88], [.44, 1.08, .37], [.84, .98, .12],
    [1.35, .908, .026], [1.94, .89, .023], [3.1, .864, .017], [4.6, .814, .014], [7.5, .62, 0],
  ];
  const previous: Vec3[] = [], ridge = Array.from({ length: n }, () => rand());
  for (const [y, radius, flare] of rings) {
    const row: Vec3[] = [];
    for (let i = 0; i < n; i++) {
      const a = i * TAU / n + .018 * y + .015 * Math.sin(y * 2.7 + i);
      const lobe = Math.max(0, Math.cos(a * 7 + Math.sin(a * 3) + .08 * y));
      const r = radius + flare * lobe ** 2 + (ridge[i]! - .5) * .065 + (rand() - .5) * .018;
      const height = y + (rand() - .5) * (y < 1 ? .27 : .07);
      row.push([Math.cos(a) * r, foot + height, setback - .28 * (1 - Math.exp(-y / 2.3)) + Math.sin(a) * r]);
    }
    if (previous.length) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = previous[i]!, c = previous[j]!, normal = Math.atan2(a[0] - c[0], c[2] - a[2]);
      const moss = y < .85 && rand() > .68;
      b.tint(moss ? '#595137' : ridge[i]! < .28 ? '#492d21' : ridge[i]! > .72 ? '#8f5a38' : '#67412b');
      b.colour.multiplyScalar(.85 + .32 * rand());
      b.face('wall', [a, c, row[j]!, row[i]!], [Math.cos(normal), 0, Math.sin(normal)]);
    }
    previous.splice(0, n, ...row);
  }
}

/** Twisted rice straw and folded paper. The slight sag follows the trunk. */
function shimenawa(b: CityMeshBuilder) {
  const y = foot + 1.7, z = setback - .14, r = .968;
  const level = (a: number) => y + .08 * Math.sin(2 * a);
  const point = (a: number, t: number): Vec3 => {
    const dist = r + .081 * Math.cos(t);
    return [dist * Math.cos(a), level(a) + .081 * Math.sin(t), z + dist * Math.sin(a)];
  };
  for (let i = 0; i < 96; i++) {
    const a = i * TAU / 96, c = (i + 1) * TAU / 96;
    for (let j = -2; j < 3; j++) {
      const t = j * TAU / 8, w = t + TAU / 8, v = (t + w) / 2;
      b.tint((i + j) % 3 ? '#d7b271' : '#9a733b');
      b.face('wall', [point(a, t), point(c, t), point(c, w), point(a, w)],
        [Math.cos(a) * Math.cos(v), Math.sin(v), Math.sin(a) * Math.cos(v)]);
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12, s = Math.sin(a), c = Math.cos(a);
    const at = (u: number, d: number): Vec3 =>
      [c * (1.035 + .23 * d) - s * u, level(a) - d, z + s * (1.035 + .23 * d) + c * u];
    if (i % 2) {
      for (let j = 0; j < 4; j++) {
        const d = .11 * j, offset = j % 2 ? .05 : -.05;
        b.tint(j % 2 ? '#fff4db' : '#d9d0b6').face('floodlit',
          [at(offset - .073, d), at(offset + .073, d), at(.073 - offset, d + .11), at(-.073 - offset, d + .11)],
          [c * .975, .222, s * .975]);
      }
    } else {
      for (let j = -2; j <= 2; j++) {
        b.tint(j % 2 ? '#bf8d46' : '#dec07d').face('wall',
          [at(.018 * j, .02), at(.018 * j + .024, .02), at(.05 * j + .02, .31), at(.05 * j, .34)], [c, 0, s]);
      }
    }
  }
}

/** Small timber identification board. The name 太郎杉 reads down the face. */
function nameboard(b: CityMeshBuilder) {
  const x = -2.08, z = 3.02;
  b.tint('#443528').box('wall', x - .064, x + .064, -.15, 1.96, z, z + .14);
  b.tint('#896341').box('wall', x - .28, x + .28, .67, 2.08, z - .083, z, '');
  b.tint('#dbb27d').front('floodlit', x - .255, x + .255, .694, 2.056, z - .09);
  b.tint('#473522').box('wall', x - .34, x + .34, 2.08, 2.16, z - .18, z + .19, '');
  const chars = [
    [[0, 3, 10, 3], [5, 0, 4.8, 4, 3.7, 7, 0, 10], [5, 3.4, 7.2, 7.6, 10, 10], [4.5, 7.7, 6, 9.6]],
    [[2, 0, 2.7, 1.3], [.8, 10, .8, 1.6, 4.4, 1.6, 4.4, 5.5, .8, 5.5], [1, 3.5, 4.3, 3.5],
      [.5, 9.5, 4.6, 8.2], [3.1, 6.7, 5.3, 9.5], [6.2, 10, 6.2, .6, 9.7, .6, 8.2, 4.1, 9.8, 6, 9.7, 7.9, 8, 8.1]],
    [[0, 3, 5, 3], [2.6, 0, 2.6, 10], [2.5, 3, .1, 8], [2.5, 3.5, 5, 6], [9, .2, 5.5, 3.3],
      [9.3, 3.2, 5.6, 6.7], [10, 6.4, 7.6, 8.8, 5, 10]],
  ];
  b.tint('#2e241d');
  chars.forEach((glyph, k) => {
    // The sign faces -Z, so strokes run toward -X as the inscription goes right.
    const p = (u: number, v: number): Vec3 => [x + (5 - u) * .032, 1.945 - .415 * k - v * .032, z - .1];
    for (const line of glyph) for (let i = 0; i + 3 < line.length; i += 2) {
      const [a, h, c, d] = line.slice(i, i + 4);
      const theta = Math.atan2(d - h, c - a), u = .45 * Math.sin(theta), v = .45 * Math.cos(theta);
      b.face('metal', [p(a - u, h + v), p(a + u, h - v), p(c + u, d - v), p(c - u, d + v)], [0, 0, -1]);
    }
  });
}

/** The old stone torii, just west of the tree. The lintel turns up at each end. */
function torii(b: CityMeshBuilder, x: number, z: number) {
  for (const side of [-1, 1]) {
    const p = x + side * 1.26;
    b.tint('#6a685e').cylinder('granite', p, -.31, z, .35, .69, 10);
    b.tint('#88877b').cylinder('granite', p, .37, z, .238, 2.91, 10);
    b.tint('#9c9886').cylinder('granite', p, 3.08, z, .296, .12, 10);
    // Seat the rising lintel across the full width of the capital.
    b.tint('#6d6a5c').cylinder('granite', p, 3.19, z, .33, .18, 10);
  }
  b.tint('#918c80').box('granite', x - 1.82, x + 1.82, 2.43, 2.63, z - .11, z + .11, '');
  b.box('granite', x - .16, x + .16, 2.62, 3.31, z - .09, z + .09, 'bt');
  for (let i = -4; i < 4; i++) {
    const a = x + i * .524, c = a + .524, h = 3.25 + .012 * i ** 2, k = 3.25 + .012 * (i + 1) ** 2;
    for (const [r, lo, hi, tint] of [[.27, 0, .17, '#9e9985'], [.32, .17, .33, '#756f60']] as const) {
      b.tint(tint);
      for (const s of [-1, 1]) {
        const p = z + s * r, offset = s > 0 ? hi : lo;
        b.face('granite', [[a, h + lo, p], [c, k + lo, p], [c, k + hi, p], [a, h + hi, p]], [0, 0, s]);
        b.face('granite', [[a, h + offset, z - r], [a, h + offset, z + r], [c, k + offset, z + r],
          [c, k + offset, z - r]], [s * (h - k) / .524, s, 0]);
      }
      if (i === -4) b.side('granite', a, z - r, z + r, h + lo, h + hi, -1);
      if (i === 3) b.side('granite', c, z - r, z + r, k + lo, k + hi, 1);
    }
  }
}

/** Rinnō-ji's Jinjaōdō, rebuilt in 1978. The entrance sits a few steps
 * above the verge. A small offering box stands in front of the paired doors. */
function jinjaodo(b: CityMeshBuilder, rand: Random) {
  const x = 5.1, red = '#c3381d', dark = '#652219';
  b.tint('#655f49').box('ground', x - 1.92, x + 1.92, -.46, .04, 2.06, 8.5);
  if (b.toriiModel) b.toriiModel(x, 2.49);
  else {
    torii(b, x, 2.49);
    for (let i = 0; i < 7; i++) {
      const z = 3.08 + i * .32, end = i === 6 ? 5.28 : z + .32, y = i === 6 ? 1.027 : .116 + i * .152;
      b.tint(i % 2 ? '#817b67' : '#8c8773').box('granite', x - 1.05, x + 1.05, -.11, y, z, end);
      for (const side of [-1, 1]) {
        const p = x + side * 1.23;
        b.tint('#666649').box('stone', p - .19, p + .19, -.1, y + .136, z, end);
      }
    }
  }
  for (let i = 0; i < 7; i++) for (const side of [-1, 1]) {
    const z = 3.08 + i * .32;
    b.plant(FLORA_KIND.bush, x + 1.72 * side, .01, z + .3, rand() * TAU, .73 + rand() * .42, .13, .21, .09, i + 41);
  }
  b.tint('#79766b').box('stone', x - 1.7, x + 1.7, -.32, .89, 5.31, 8.48, 'bt');
  b.tint('#a29b86').box('granite', x - 1.74, x + 1.74, .886, 1.027, 5.28, 8.52);
  if (b.hallModel) {
    b.hallModel(x, 7.07);
    hallInscription(b, x);
    return;
  }
  b.tint(dark).box('wall', x - 1.27, x + 1.27, 1.025, 3.13, 6.02, 8.24);
  for (const side of [-1, 1] as const) {
    const p = x + side * 1.18, door = x + side * .41, lamp = x + 1.43 * side;
    b.tint('#962413').front('floodlit', door - .397, door + .397, 1.41, 2.89, 6.004);
    for (const h of [1.54, 2.28, 2.72])
      b.tint('#5b3729').box('metal', door - .39, door + .39, h, h + .083, 5.97, 6.01, '');
    for (let i = -2; i <= 2; i++)
      b.tint(red).box('floodlit', door + .131 * i - .027, door + .131 * i + .027, 2.38, 2.72, 5.948, 5.99, 'bt');
    b.tint('#cfab54').cylinder('metal', x + side * .148, 2.01, 5.966, .048, .09, 6);
    for (const z of [5.96, 7.01, 8.11]) {
      b.tint(red).cylinder('floodlit', p, 1.21, z, .124, 1.96, 8);
      b.tint('#b6914a').cylinder('metal', p, 1.21, z, .131, .128, 8);
      b.tint(red).box('floodlit', p - .21, p + .21, 3.01, 3.19, z - .19, z + .19);
    }
    b.tint('#4b463b').box('metal', lamp - .09, lamp + .09, .95, 1.61, 5.44, 5.62);
    b.tint('#ffcf7d').box('lamp', lamp - .12, lamp + .12, 1.61, 1.89, 5.41, 5.65);
    b.tint('#43483b').box('metal', lamp - .18, lamp + .18, 1.89, 1.971, 5.35, 5.71, '');
  }
  b.tint(red);
  for (const h of [1.17, 1.31, 2.88, 3.12]) b.box('floodlit', x - 1.48, x + 1.48, h, h + .13, 5.84, 8.36, '');
  b.tint('#65402a').box('wall', x - .45, x + .45, 1.01, 1.51, 5.34, 5.78);
  b.tint('#aa7145').box('wall', x - .5, x + .5, 1.46, 1.59, 5.31, 5.81);
  for (let j = -2; j <= 2; j++) b.tint('#39231b').flat('wall', x - .4, x + .4, 5.53 + j * .076, 5.57 + j * .076, 1.592);
  // Ridge running back into the grove, with a deep eave above the doors.
  for (const end of [-1, 1] as const) {
    const z = end < 0 ? 5.85 : 8.36;
    b.tint('#b5351c').face('floodlit', [[x - 1.5, 3.22, z], [x + 1.5, 3.22, z], [x, 4.075, z]], [0, 0, end]);
  }
  b.tint('#244038').box('metal', x - .126, x + .126, 4.06, 4.31, 5.13, 8.79, '');
  for (const side of [-1, 1] as const) {
    for (const [a, c, h, k] of [[0, 1.42, 4.17, 3.37], [1.42, 1.92, 3.37, 3.28]]) {
      const p = x + a * side, q = x + c * side, tilt = Math.atan2(h - k, c - a);
      b.tint('#2f473e').face('metal', [[p, h, 5.2], [q, k, 5.2], [q, k, 8.7], [p, h, 8.7]],
        [side * Math.sin(tilt), Math.cos(tilt), 0]);
      for (const end of [-1, 1]) {
        const z = end < 0 ? 5.2 : 8.7;
        b.face('metal', [[p, h, z], [p, h - .16, z], [q, k - .16, z], [q, k, z]], [0, 0, end]);
      }
      b.tint('#613826').face('wall', [[p, h - .16, 5.2], [q, k - .16, 5.2], [q, k - .16, 8.7], [p, h - .16, 8.7]],
        [-side * Math.sin(tilt), -Math.cos(tilt), 0]);
    }
    b.tint('#263c34').side('metal', x + side * 1.92, 5.2, 8.7, 3.12, 3.28, side);
  }
  b.tint('#9b7841').box('metal', x - .612, x + .612, 2.876, 3.47, 5.72, 5.86, '');
  hallInscription(b, x);
}

function hallInscription(b: CityMeshBuilder, x: number) {
  const saved = b.print;
  b.print = siteBoard('jinja');
  b.tint('#eadabc').front('sign', x - .57, x + .57, 2.915, 3.43, 5.706);
  b.print = saved;
}

/** Tarō-sugi at the pinch point on Route 120. Use the same conifer renderer
 * as the rest of Sannai, with the leaning variant turned towards the road. */
export function taroSugi(b: CityMeshBuilder, course: PeriodCityCourse, l: PeriodLandmark): void {
  const a = poseAt(course, l.p), yaw = a.heading - Math.PI / 2;
  b.frame(a.x - Math.cos(a.heading) * a.width, a.y, a.z + Math.sin(a.heading) * a.width, yaw);
  const rand = seeded(1900);
  rootBed(b, rand);
  if (b.cedarBaseModel) b.cedarBaseModel(setback - .14);
  else {
    buttresses(b, rand);
    shimenawa(b);
  }
  nameboard(b);
  jinjaodo(b, rand);
  // Bury the stock root flare under the hand-built one, retaining 43 m
  // above the planting even when the fine needle geometry changes.
  const height = isRealPicture() ? (cedarHeight ??= realCedarHeight(cedarSeed)) : 24;
  b.plant(FLORA_KIND.cedar, 0, foot - .9, setback - .14, -1.08, 43.9 / height, .08, .19, .095, cedarSeed);
  b.frame(0, 0, 0, 0);
}
