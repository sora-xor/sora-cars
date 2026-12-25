import { buildWhole } from './build-slices';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';
import { poseAt, seeded, type PeriodCityLayout, type PeriodLandmark } from './layout';
import { siteBoard } from './signs';
import { face } from './valley-bank';

const timber = '#47372f', sill = '#65503b', verdigris = '#4b645c', slate = '#353630';
const sides = [-1, 1] as const;
type Random = () => number;
type Grade = (x: number, z: number) => number;

// Local +X points back to Nikkō, +Z enters the grounds. The roadside
// opening is the north wicket. The formal entrance faces a side street.
function gate(b: CityMeshBuilder, x: number, z: number, grade: Grade, height: number) {
  const h = height + .24;
  for (const sign of sides) {
    const u = x + sign * 2.92;
    b.tint('#69685c').box('stone', u - .64, u + .64, h - 1.2, h + .34, z - .72, z + .74);
    for (let j = 0; j < 6; j++) {
      const y = h + .34 + .43 * j;
      b.tint(j % 2 ? '#908979' : '#878272').box('granite', u - .52, u + .52, y, y + .422, z - .59, z + .59);
    }
    b.tint('#726e5d').box('stone', u - .62, u + .62, h + 2.91, h + 3.02, z - .68, z + .68);
    b.tint('#aaa08c').box('granite', u - .69, u + .69, h + 3, h + 3.23, z - .75, z + .75);
    b.tint('#757462').box('stone', u - .53, u + .53, h + 3.23, h + 3.35, z - .56, z + .56);
    // The iron leaves fold back into the garden.
    const hinge = u - sign * .39;
    for (const y of [.33, 1.73, 1.92]) {
      b.tint(slate).box('metal', hinge - .068, hinge + .068, h + y, h + y + .086, z + .58, z + 2.91);
    }
    for (let j = 0; j < 16; j++) {
      const v = z + .64 + .147 * j;
      b.box('metal', hinge - .023, hinge + .023, h + .21, h + 2.08, v, v + .041);
    }
  }
  // A timber board on the right post, without the memorial park title.
  const u = x - 2.92;
  b.tint(timber).box('wall', u - .25, u + .25, h + .49, h + 2.78, z - .69, z - .57);
  const saved = b.print, [a, v, end, upper] = siteBoard('tamozawaVilla');
  const span = (end - a) * 238 / (255 * 6), start = (a + end - 6 * span) / 2;
  for (let j = 0; j < 6; j++) {
    const y = h + 2.71 - j * .36;
    b.print = [start + span * j, v, start + span * (j + 1), upper];
    b.tint('#ffe6b6').front('sign', u - .203, u + .203, y - .36, y, z - .7);
  }
  b.print = saved;
  // Follow the old forecourt up to the carriage porch. Keep each side
  // of the gravel walk on its own grade across the steep street.
  const edge = (i: number, s: number): Vec3 => {
    const d = 4.46 + i, t = Math.max(0, Math.min(1, (d - 15) / 23));
    const px = x + s * (2.15 + .68 * t) - (x - 5) * t * t * (3 - 2 * t);
    // The ground rises in five-metre samples next to the road. Give
    // the gravel a short apron over the last step by the lowered kerb.
    const rise = .2 * Math.min(1, i) + .04 * Math.min(1, i / 6);
    return [px, grade(px, d) + .08 + rise, d];
  };
  for (let i = 0; i < 36; i++) {
    face(b.tint('#b3a58a'), 'ground', [edge(i, -1), edge(i, 1), edge(i + 1, 1), edge(i + 1, -1)]);
    for (const s of sides) {
      const p = edge(i, s), q = edge(i + 1, s);
      face(b.tint('#7d7969'), 'stone', [p, q, [q[0], q[1] - .65, q[2]], [p[0], p[1] - .65, p[2]]], [s, 0, 0]);
    }
  }
}

/** Worn copper sheets with raised seams over a deep timber eave. */
function roof(b: CityMeshBuilder, x: number, z: number, y: number, half: number, depth: number, rise: number) {
  const ridge = Math.max(.5, half - depth * .87);
  b.tint(timber).box('wall', x - half, x + half, y - .29, y, z - depth, z + depth);
  for (const s of sides) {
    const point = (a: number, t: number): Vec3 => [x + a * (half + (ridge - half) * t),
      y + rise * (.8 * t + .2 * t * t), z + depth * (1 - t) * s];
    const count = Math.ceil(half * 2.2);
    for (let i = 0; i < count; i++) {
      const a = i * 2 / count - 1, c = (i + 1) * 2 / count - 1;
      b.tint(i % 5 === 0 ? '#536c61' : i % 3 ? verdigris : '#58695e');
      for (const t of [0, .5]) face(b, 'roof', [point(a, t), point(c, t), point(c, t + .5), point(a, t + .5)]);
      b.tint(sill).box('wall', x + a * half, x + a * half + .11, y - .38, y - .26,
        z + s * (depth - .7) - .58, z + s * (depth - .7) + .58, 't');
    }
    face(b.tint(verdigris), 'roof', [[x + s * half, y, z - depth], [x + s * ridge, y + rise, z],
      [x + s * half, y, z + depth]]);
    b.tint('#638173').box('metal', x - half, x + half, y - .08, y + .024,
      z + s * depth - .068, z + s * depth + .068);
  }
  b.box('roof', x - ridge - .18, x + ridge + .18, y + rise - .07, y + rise + .28, z - .19, z + .19);
}

function wing(b: CityMeshBuilder, pick: Random, x: number, z: number, y: number, half: number, depth: number, floors = 1) {
  const step = 3.65;
  b.tint('#757064').box('stone', x - half, x + half, y - 4, y, z - depth, z + depth);
  for (let i = 0; i < floors; i++) {
    const w = half - i * 1.16, d = depth - i * .71, h = y + step * i, front = z - d;
    b.tint('#c4b798').box('wall', x - w, x + w, h, h + step, front, z + d);
    const panels = Math.round(w / 1.68), gap = 2 * w / panels;
    for (let j = 0; j < panels; j++) {
      const a = x - w + gap * j;
      b.tint(timber).box('wall', a, a + .16, h, h + step, front - .14, front + .07);
      const shutter = !i && pick() < .28;
      if (shutter) b.tint('#625341').front('wall', a + .14, a + gap, h + .56, h + 2.87, front - .056);
      else {
        b.window = [pick(), WINDOW_KIND.home];
        b.tint('#4b4840').front('glass', a + .14, a + gap, h + .56, h + 2.87, front - .056);
      }
      b.tint(sill);
      for (let k = 1; k < 4; k++) {
        const u = a + .11 + k * (gap - .11) / 4;
        b.box('wall', u, u + .046, h + .56, h + 2.87, front - .095, front - .04, 'btk');
      }
    }
    for (const level of [.42, 1.32, 2.78, 3.32])
      b.tint(timber).box('wall', x - w, x + w, h + level, h + level + .15, front - .12, front + .02, 'k');
    for (const side of sides) for (let j = 1; j < d * 2 - 1; j += 2) {
      const u = x + w * side;
      b.tint(timber).side('wall', u + .02 * side, front + j, front + j + 1.8, h + .68, h + 2.8, side);
      b.window = [pick(), WINDOW_KIND.home];
      b.tint('#4b4541').side('glass', u + .044 * side, front + j + .1, front + j + 1.7, h + .8, h + 2.69, side);
    }
    roof(b, x, z, h + step, w + 1.41, d + 1.3, i === floors - 1 ? 3.14 : 1.33);
  }
}

/** Several single-storey wings, the carriage porch and the former
 * Kishū rooms rising through two successively smaller roofs. */
function* villa(b: CityMeshBuilder, grade: Grade, pick: Random) {
  const y = grade(5, 39) + .46;
  b.tint('#827968').box('stone', -1, 11, y - 1.52, y - .26, 37.5, 47.5);
  for (const x of [.38, 9.62]) for (const z of [38.5, 44.2]) {
    b.tint('#a99e88').box('granite', x - .43, x + .43, y - .39, y + .34, z - .43, z + .43);
    b.tint(timber).box('wall', x - .22, x + .22, y + .3, y + 3.68, z - .22, z + .22);
    b.tint(sill).box('wall', x - .73, x + .73, y + 3.33, y + 3.59, z - .41, z + .41);
  }
  roof(b, 5, 41, y + 3.9, 6.23, 4.7, 1.9);
  wing(b, pick, 5, 50, y, 16, 5);
  wing(b, pick, -20, 45, y + .89, 9, 7);
  yield;
  wing(b, pick, -39, 39, y + 1.62, 10, 5);
  wing(b, pick, -46, 53, y + .86, 6, 9);
  yield;
  wing(b, pick, -25, 64, y - .22, 18, 5.1);
  wing(b, pick, 28, 58, y - 1.41, 7, 10, 2);
  yield;
  wing(b, pick, 42, 68, y - 2.3, 7, 7);
  wing(b, pick, 11, 66, y - 1.42, 10, 11);
  yield;
  wing(b, pick, -1, 83, y - 2.96, 11, 7, 3);
  wing(b, pick, -24, 84, y - 1.78, 12, 5);
  // A second pair of gateposts at the eastern entrance.
  const h = grade(60, 85);
  for (const s of sides) {
    const z = 85 + 3.22 * s;
    b.tint('#837e6b').box('granite', 59.27, 60.73, h - 1.2, h + 3.43, z - .73, z + .73);
    b.tint('#a9a089').box('granite', 59.17, 60.83, h + 3.43, h + 3.71, z - .83, z + .83);
  }
  for (let j = 0; j < 24; j++) {
    const z = 82.5 + .208 * j;
    b.tint(timber).box('wall', 59.91, 60.09, h, h + 2.57, z, z + .15);
  }
  for (const y of [h + .37, h + 2.21]) b.box('wall', 59.85, 60.15, y, y + .21, 82.45, 87.55);
}

/** A single old shidarezakura in the garden. The long trailing sprays
 * of flowers hang from the outer crown. In summer it is in leaf. */
function weepingCherry(b: CityMeshBuilder, grade: Grade, summer: boolean) {
  const x = 29, z = 85, y = grade(x, z), pick = seeded(1899);
  if (summer) {
    b.plant(FLORA_KIND.maple, x, y - .09, z, .8, 1.65, .23, .47, .14, 87);
    return;
  }
  b.plant(FLORA_KIND.sakura, x, y - .09, z, .8, 1.62, 1, .8, .94, 1);
  for (let i = 0; i < 57; i++) {
    const theta = i * 2.4, s = Math.sin(theta), c = Math.cos(theta);
    const r = 3.1 + pick() * 2.65, h = 9.58 + pick() * 1.24, length = 3.38 + pick() * 3.16;
    const point = (t: number, w: number): Vec3 => {
      const reach = r * (.38 + .86 * Math.sqrt(t));
      return [x + s * reach + c * w, y + h - t * t * length, z + c * reach - s * w];
    };
    for (let j = 0; j < 8; j++) {
      const t = j / 8, u = (j + 1) / 8;
      b.tint('#704634').face('wall', [point(t, -.032), point(t, .032), point(u, .032), point(u, -.032)], [s, .18, c]);
      for (let k = 0; k < 3; k++) {
        const [a, h, d] = point(t + pick() / 8, (pick() - .5) * .39);
        const size = .085 + .12 * pick();
        const p = (w: number, v: number): Vec3 => [a + c * w, h + v, d - s * w];
        b.colour.setRGB(.92, .32 + .65 * pick(), 1);
        b.face('flower', [p(-size, -size), p(size, -size), p(size, size), p(-size, size)], [s, .1, c]);
      }
    }
  }
}

function stop(b: CityMeshBuilder, x: number, y: number, z: number) {
  b.tint('#aaa59b').cylinder('granite', x, y - .23, z, .29, .37, 10);
  b.tint('#b9b5a8').cylinder('metal', x, y + .12, z, .041, 2.41, 8);
  for (const s of sides) for (let i = 0; i < 24; i++) {
    const p = (j: number, r: number, d: number): Vec3 =>
      [x + r * Math.sin(j * Math.PI / 12), y + 2.37 + r * Math.cos(j * Math.PI / 12), z + d * s];
    b.tint('#993928').face('metal', [p(i, .4, .041), p(i + 1, .4, .041), p(i + 1, .35, .041), p(i, .35, .041)], [0, 0, s]);
    b.tint('#f2e8cb').face('metal', [p(i, .35, .041), p(i + 1, .35, .041), p(i, 0, .041)], [0, 0, s]);
  }
  const saved = b.print;
  b.print = siteBoard('tamozawaStop');
  b.tint('#fff7e4').front('sign', x - .31, x + .31, y + 2.28, y + 2.46, z - .045);
  b.print = saved;
  b.tint('#503f32').box('metal', x - .24, x + .24, y + .92, y + 1.63, z - .07, z - .03);
  b.tint('#cfc9b0').front('wall', x - .22, x + .22, y + .95, y + 1.6, z - .073);
  for (let i = 0; i < 13; i++) {
    const h = y + 1 + .044 * i;
    b.tint(i % 4 ? '#615d56' : '#a24830').front('metal', x - .19, x + .19, h, h + .011, z - .078);
  }
}

// The property continues behind the last line of roofs. Give the garden
// a tree line of its own, including a clearing around the old cherry.
function garden(b: CityMeshBuilder, grade: Grade, pick: Random, gateX: number) {
  for (let x = -69; x <= 68; x += 2.56 + pick() * 1.21) {
    for (const row of [0, 1]) {
      const u = x + row * 1.67, z = 94 + row * 4 + pick() * 2.8;
      const cedar = row || pick() < .56;
      const scale = cedar ? 1.52 + pick() * .79 : 1.32 + pick() * .56;
      b.plant(cedar ? FLORA_KIND.cedar : FLORA_KIND.maple, u, grade(u, z) - .09, z,
        pick() * 6.28, scale, .24, .34 + .35 * pick(), .18, pick() * 10000);
    }
  }
  for (const s of sides) {
    for (let z = 17; z < 34; z += 1.48 + pick() * 1.27) {
      const t = (z - 15) / 23;
      const x = gateX - (gateX - 5) * t * t * (3 - 2 * t) + s * (5 + 3 * pick());
      b.plant(FLORA_KIND.bush, x, grade(x, z) - .08, z, pick() * 6.28, 1.32 + 1.7 * pick(),
        .22, .29 + .42 * pick(), .13, pick() * 10000);
    }
    const x = gateX + s * 8.1, z = 19 + s * 2;
    b.plant(s > 0 ? FLORA_KIND.maple : FLORA_KIND.pine, x, grade(x, z) - .09, z, pick() * 6.28, 1.1,
      .24, .53, .12, pick() * 10000);
  }
  for (const [x, z] of [[38, 33], [49, 42], [40, 25], [-5, 26], [-11, 28]]) {
    b.plant(FLORA_KIND.maple, x, grade(x, z) - .09, z, pick() * 6.28, 1.22, .23, .54, .12, pick() * 10000);
  }
}

export const tamozawaVilla = buildWhole(tamozawaVillaSlices);
export function* tamozawaVillaSlices(b: CityMeshBuilder, layout: PeriodCityLayout, site: PeriodLandmark) {
  const at = poseAt(layout.course, site.p), s = Math.sin(at.heading), c = Math.cos(at.heading);
  b.frame(at.x, at.y, at.z, at.heading + Math.PI / 2);
  const grade: Grade = (x, z) => {
    const y = layout.groundHeightAt(at.x - x * s + z * c, at.z - x * c - z * s);
    return (y !== null && Number.isFinite(y) ? y : poseAt(layout.course, site.p - x).y - .08) - at.y;
  };
  const x = site.p - 3009, z = 11.7, pick = seeded(1917);
  // The long boundary rises roughly eight metres. Set the blocks in
  // short courses, turning the line gently with the road at its west end.
  function depth(u: number) {
    const a = poseAt(layout.course, site.p - u);
    const bend = (a.x - at.x) * c - (a.z - at.z) * s;
    return 11.7 + bend - Math.min(3, Math.max(0, (u - x - 4) / 24));
  }
  for (const [start, end] of [[-site.length / 2, x - 3.27], [x + 3.27, site.length / 2]] as const) {
    const n = Math.ceil((end - start) / 3), width = (end - start) / n;
    for (let i = 0; i < n; i++) {
      const a = start + i * width, m = a + width * .5, d = depth(m), y = grade(m, d);
      b.tint(pick() < .42 ? '#676656' : '#74705e').box('stone', a, a + width, y - .62, y + 1.96, d - .36, d + .35);
      b.tint('#938a75').box('granite', a, a + width, y + 1.96, y + 2.14, d - .43, d + .42);
      if (pick() < .4) b.tint('#515d34').front('wall', a + .1, a + width - .08, y + 1.78, y + 1.95, d - .37);
      for (let j = 0; j < 3; j++) {
        const u = a + pick() * width;
        b.plant(FLORA_KIND.grass, u, grade(u, d - .77) - .03, d - .77, pick() * 6, .81, .28, .36, .11, pick() * 100);
      }
    }
  }
  gate(b, x, z, grade, grade(x, z));
  yield;
  yield* villa(b, grade, pick);
  yield;
  // Irregular stands shelter the rear garden and frame the court. Keep
  // both the visitor path and the large copper roofs clear of tree trunks.
  for (let a = -106; a < 106; a += 2.35) {
    for (const row of [0, 1, 2, 3]) {
      const u = a + 1.7 * pick(), d = depth(u) + 2.4 + row * 4.44 + pick() * 2.7;
      if (u > 1 && u < 34 && (row >= 1 || u > 18) || row >= 2 && Math.abs(u) < 20) continue;
      const bush = row === 0 || pick() < .59;
      const kind = bush ? FLORA_KIND.bush : pick() < .61 ? FLORA_KIND.cedar : FLORA_KIND.maple;
      b.plant(kind, u, grade(u, d) - .09, d, 6.28 * pick(), bush ? 1.38 + pick() : .83 + pick() * .71,
        .24, .37 + .39 * pick(), .12, pick() * 1000);
    }
    if (Math.abs(a) > 66) for (const d of [37, 49, 62, 78, 92]) {
      if (pick() < .47) continue;
      b.plant(FLORA_KIND.cedar, a, grade(a, d) - .12, d, 6.28 * pick(), .93 + pick() * .77, .18, .36, .13, pick() * 1000);
    }
  }
  yield;
  garden(b, grade, pick, x);
  yield;
  weepingCherry(b, grade, !!layout.course.storySummer);
  stop(b, -40, grade(-40, 7.9), 7.9);
  b.frame(0, 0, 0, 0);
}
