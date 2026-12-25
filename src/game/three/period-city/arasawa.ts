import { Vector3 } from 'three';
import { span, type Section } from './bridge-section';
import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { periodCityReach, poseAt, seeded, type PeriodCityLayout, type PeriodCrossing } from './layout';
import { face, rapid, rock } from './valley-bank';

const WATER = -7;

// A small pumping hall on the downstream bank. Its deep base continues
// below the waterline, with the high windows lit above the flood level.
function riverWorks(b: CityMeshBuilder, half: number): void {
  const a = 11, c = 27, f = half - 1.2, rear = f + 12, h = 7.55, ridge = (f + rear) / 2;
  const BRICK = '#8e5040', STONE = '#bab098', SASH = '#293835', ROOF = '#3e5153';
  b.tint('#6c6965').box('stone', a - 1, c + 1, WATER - 1, 1.41, f - .93, rear + 1);
  b.tint(STONE).box('stone', a - 1.12, c + 1.12, 1.15, 1.5, f - 1.02, rear + 1);
  b.tint(BRICK).box('wall', a, c, 1.5, h, f, rear);
  b.gableEnds('wall', a, c, f, rear, h, 2.55);
  b.tint(ROOF).gableRoof('metal', a, c, f, rear, h, 2.55, .44);
  b.tint('#343b3a').box('metal', a - .3, c + .3, h - .36, h - .08, f - .5, f + .16);
  b.box('metal', a - .35, c + .35, h + 2.46, h + 2.61, ridge - .14, ridge + .14);
  for (let x = a; x <= c; x += .8) {
    const seam = (z: number, level: number): Section => (u, v) => [x + u, level + v, z];
    span(b.tint('#4e6363'), 'metal', seam(f - .44, h - .17), seam(ridge, h + 2.55), -.035, .035, -.03, .052);
  }
  // Raised roof ventilator. A shallow row of open louvres breaks the skyline.
  b.tint(SASH).box('metal', a + 3, c - 3, 9.46, 10.87, ridge - 1, ridge + 1);
  for (let i = 0; i < 4; i++) b.tint('#737b6e').box('metal', a + 3, c - 3, 10.06 + i * .21, 10.11 + i * .21, ridge - 1.12, ridge);
  b.tint(ROOF).gableEnds('metal', a + 3, c - 3, ridge - 1, ridge + 1, 10.87, .61);
  b.gableRoof('metal', a + 3, c - 3, ridge - 1, ridge + 1, 10.87, .61, .18);
  for (const y of [1.67, 6.91]) b.tint(STONE).box('stone', a - .16, c + .16, y, y + .17, f - .23, rear + .08);
  for (let i = 0; i <= 4; i++) {
    const u = a + i * 4;
    b.tint('#854534').box('wall', u - .23, u + .23, 1.5, 6.91, f - .36, f + .24);
    b.tint(STONE).box('stone', u - .29, u + .29, 6.58, 6.91, f - .44, f + .29);
    b.tint('#6b6759').box('stone', u - .32, u + .32, WATER - .6, 1.22, f - 1.34, f - .91);
    b.tint('#45423a').cylinder('metal', u, 1.51, f - .47, .078, 5.6, 7);
    for (const y of [2.14, 5.68]) b.tint('#756e5b').cylinder('metal', u, y, f - .47, .104, .13, 7);
    if (i === 4) break;
    const x = u + 2;
    for (const y of [2.38, 6.35]) b.tint(STONE).box('stone', x - 1.37, x + 1.37, y, y + .16, f - .21, f + .12);
    b.tint(SASH).front('metal', x - 1.19, x + 1.19, 2.54, 6.35, f - .055);
    for (let k = 0; k < 4; k++) for (let j = 0; j < 6; j++) {
      const left = x - 1.12 + k * .57, y = 2.62 + .61 * j;
      const obscured = j <= (i * 3 + k) % 3 || (i % 2 === 0 && k === 3 && j < 5);
      const light = (.13 + .082 * j) * (obscured ? .2 : (i + k * 3 + j) % 7 ? 1 : .52);
      b.colour.setRGB(1.35 * light, .76 * light, .31 * light);
      b.front('lamp', left, left + .515, y, y + .55, f - .074);
    }
    for (const y of [-2, -.78, .44]) b.tint('#4d4c47').box('metal', u + .26, u + 3.74, y, y + .08, f - 1.03, f - .91);
    for (const y of [1.89, 2.25]) b.tint('#424e4c').box('metal', u, u + 4, y, y + .048, f - .84, f - .79);
    for (let j = 0; j < 4; j++) b.box('metal', u + j - .028, u + j + .028, 1.49, 2.32, f - .85, f - .78);
    b.tint('#444440').front('metal', x - 1.2, x + 1.2, WATER, -2.27, f - .96);
    for (let k = -4; k <= 4; k++) b.tint('#62645c').box('metal', x + k * .26 - .04, x + k * .26 + .04, WATER, -2.27, f - 1.09, f - .94);
  }
  // Recessed doors and wired fanlight on the gable end.
  b.tint('#3c4948').box('metal', a - .17, a + .08, 1.5, 5.88, ridge - 1.95, ridge + 1.95);
  for (const sign of [-1, 1]) {
    const z = ridge + sign * .9;
    b.tint('#496f66').side('metal', a - .19, z - .86, z + .86, 1.54, 5.12, -1);
    for (let i = -1; i <= 1; i++) b.tint('#efc391').side('lamp', a - .22, z + i * .56 - .24, z + i * .56 + .24, 5.22, 5.72, -1);
    b.tint('#483f39').cylinder('metal', a - .21, 1.47, ridge + sign * 5.38, .097, 5.85, 7);
  }
  b.tint('#615947').box('metal', a - 1.4, a, 5.86, 6, ridge - 2.36, ridge + 2.36, '');
  b.tint('#ffcc97').flat('lamp', a - 1.13, a - .67, ridge - .84, ridge + .84, 5.82, -1);
  for (let k = -4; k <= 4; k++)
    b.tint('#303732').side('metal', a - .035, ridge - .94, ridge + .94, 8 + k * .112, 8.069 + k * .112, -1);
  for (let i = 0; i < 9; i++) b.tint('#797773').box('granite', a - 1.31 - .28 * i, a - .99 - .28 * i,
    -.35, 1.48 - .153 * i, ridge - 2, ridge + 2);
}

// Utility crossing upstream of the road. The chords and diagonals share
// bearing points, including the short sloping end panels of the truss.
function pipeBridge(b: CityMeshBuilder, x: number, half: number, grade: (z: number) => number): void {
  const panels = 10, end = half + 1.6;
  const node = (i: number) => -end + i * 2 * end / panels;
  const joint = (i: number, height: number): Section => (dx, dy) =>
    [x + dx, grade(node(i)) + height + dy, node(i)];
  const chord = (i: number) => i === 0 || i === panels ? .28 : 3.34 + .65 * Math.sin(Math.PI * (i - 1) / (panels - 2));
  for (const sign of [-1, 1]) {
    const z = end * sign, h = grade(z);
    b.tint('#746c5e').box('granite', x - 2, x + 2, WATER - .6, h - .43, z - 1.46, z + 1.46);
    b.tint('#9c9382').box('stone', x - 2.08, x + 2.08, h - .72, h - .41, z - 1.58, z + 1.58);
    // The pipe ends disappear into concrete valve chambers on the banks.
    const stop = z + sign * 3;
    b.tint('#787970').box('stone', x - 1.78, x + 1.78, -2.2, h + 1.73, stop - 2.16, stop + 2.16);
    b.tint('#909086').box('stone', x - 1.93, x + 1.93, h + 1.73, h + 1.95, stop - 2.27, stop + 2.27);
    b.tint('#376558').box('metal', x - .85, x + .85, h + 1.95, h + 2.12, stop - .95, stop + .95);
    for (const side of [-1, 1]) {
      const ax = x + side * 1.22;
      b.tint('#35302d').box('metal', ax - .23, ax + .23, h - .44, h, z - .29, z + .29);
    }
  }
  const member = (a: Section, c: Section, centre: number, r: number, h: number, colour: string) =>
    span(b.tint(colour), 'metal', a, c, centre - r, centre + r, -h, h);
  for (let i = 0; i <= panels; i++) {
    const z = node(i), h = grade(z), top = h + chord(i);
    b.tint('#6a3027').box('metal', x - 1.22, x + 1.22, h - .09, h + .11, z - .15, z + .15);
    if (i && i < panels) b.tint('#ac4930').box('metal', x - 1.22, x + 1.22, top - .12, top + .05, z - .075, z + .075);
    for (const dx of [-1.22, 1.22]) {
      const ax = x + dx;
      if (i && i < panels) b.tint('#ae3d27').box('metal', ax - .085, ax + .085, h, top, z - .102, z + .102);
      for (const y of i && i < panels ? [h + .22, top] : [h + .22]) {
        b.tint('#923424').box('metal', ax - .148, ax + .148, y - .23, y + .21, z - .28, z + .28);
        if (dx > 0) for (const offset of [-.16, .16]) {
          b.tint('#d0724d').box('metal', ax + .14, ax + .18, y - .048, y + .048, z + offset - .04, z + offset + .04);
        }
      }
      if (!i) continue;
      member(joint(i - 1, .1), joint(i, .1), dx, .14, .22, '#90301f');
      member(joint(i - 1, .36), joint(i, .36), dx, .168, .043, '#df6340');
      member(joint(i - 1, chord(i - 1)), joint(i, chord(i)), dx, .135, .154, '#c64a2c');
      if (i > 1 && i < panels) {
        member(joint(i - 1, i % 2 ? .25 : chord(i - 1)), joint(i, i % 2 ? chord(i) : .25), dx, .089, .145, '#c1452d');
      }
    }
  }
  // A pair of grey pipes in the shadow of the bottom chords, with raised coupling rings.
  for (const dx of [-.47, .47]) for (let j = 0; j < 10; j++) {
    const rim = (z: number, k: number, r: number): Vec3 => [x + dx + r * Math.sin(k * Math.PI / 5),
      grade(z) + .59 + r * Math.cos(k * Math.PI / 5), z];
    const shell = (z0: number, z1: number, r: number) => {
      const a = (j + .5) * Math.PI / 5;
      face(b, 'metal', [rim(z0, j, r), rim(z1, j, r), rim(z1, j + 1, r), rim(z0, j + 1, r)], [Math.sin(a), Math.cos(a), 0]);
    };
    b.tint('#84918a'); shell(-end - 1.3, end + 1.3, .41);
    b.tint('#53605c');
    for (let i = 1; i < panels; i += 2) shell(node(i) - .11, node(i) + .11, .46);
  }
}

function parapets(b: CityMeshBuilder, edge: number, half: number, grade: (z: number) => number): void {
  const section = (z: number): Section => (x, y) => [x, grade(z) + y, z];
  const start = section(-half), end = section(half);
  span(b.tint('#6a6860'), 'stone', start, end, -edge, edge, -.67, -.17);
  for (const side of [-1, 1]) {
    const x = (edge + .22) * side;
    span(b.tint('#989180'), 'stone', start, end, x - .49, x + .49, -.56, .23);
    span(b.tint('#42554d'), 'metal', start, end, x - .31, x + .31, -1.45, -.55);
    for (const y of [.52, .86, 1.22]) span(b.tint(y > 1 ? '#abb7a5' : '#62817a'), 'metal', start, end, x - .067, x + .067, y, y + .09);
    for (let i = -9; i <= 9; i++) {
      const z = i * half / 9, y = grade(z);
      if (Math.abs(i) < 9) {
        b.tint('#45635e').box('metal', x - .08, x + .08, y + .2, y + 1.33, z - .068, z + .068);
        continue;
      }
      b.tint('#73736d').box('stone', x - .43, x + .43, -1.84, y + 1.63, z - .49, z + .49);
      b.tint('#928f83').box('stone', x - .49, x + .49, y + 1.52, y + 1.72, z - .54, z + .54);
      b.tint('#302f28').box('metal', x - .31, x + .31, y + .75, y + 1.28, z - .505, z + .505);
      b.tint('#3f4a41').cylinder('metal', x, y + 1.7, z, .19, .76, 8);
      b.cylinder('metal', x, y + 2.39, z, .37, .09, 8);
      b.tint('#ffdca0').cylinder('lamp', x, y + 2.48, z, .26, .51, 8);
      b.beacon(x, y + 2.73, z, 1, .56, .18, .49);
      b.tint('#3e5049').cylinder('metal', x, y + 2.99, z, .42, .13, 8);
      b.cylinder('metal', x, y + 3.12, z, .18, .18, 8);
    }
  }
}

/** Arasawa has a much deeper cut on the uphill side. Follow the sampled
 * terrain all the way out to the treeline, including the ragged edge of the
 * ground grid. Dipping the last row into the hillside hides the join. */
export function arasawa(b: CityMeshBuilder, layout: PeriodCityLayout, c: PeriodCrossing): void {
  const at = poseAt(layout.course, c.p), half = c.half ?? 20, edge = at.width + 1.7;
  const low = poseAt(layout.course, c.p - half).y - at.y, high = poseAt(layout.course, c.p + half).y - at.y;
  const grade = (z: number) => low + (high - low) * (.5 + z / (2 * half));
  b.frame(at.x, at.y, at.z, at.heading);
  const random = seeded(4567);
  parapets(b, edge, half, grade);
  riverWorks(b, half);
  const pipe = -edge - 6.3;
  pipeBridge(b, pipe, half, grade);
  for (const end of [-1, 1]) {
    const z = (half + 1.65) * end;
    b.tint('#716b5e').box('stone', -edge - 1.2, edge + 1.2, WATER - 2, grade(z) - .21, z - 2.5, z + 2.5);
  }
  for (const side of [-1, 1] as const) {
    const reach = at.width + periodCityReach(layout, c.p, side, c.span), steps = Math.ceil((reach - edge) / 3.25);
    b.tint('#ffffff').flat('water', Math.min(0, reach * side), Math.max(0, reach * side), -half - 3, half + 3, WATER);
    for (const end of [-1, 1]) {
      let last: Vec3[] = [];
      for (let i = 0; i <= steps; i++) {
        const d = edge + (reach - edge) * i / steps, x = side * d;
        const h = (offset: number) => {
          const v = b.world(new Vector3(x, 0, end * (half + offset)));
          const ground = layout.groundHeightAt(v.x, v.z);
          return ground === null ? null : ground - at.y;
        };
        const rim = Math.max(WATER + 1.35, (h(9) ?? h(15) ?? grade(end * half)) - .22);
        const foot = half - 3 - random() * 4, lip = half + 2.6 + random() * 1.6;
        const row: Vec3[] = [
          [x, WATER - 1.4, end * foot],
          [x, WATER + (rim - WATER) * (.21 + .29 * random()), end * (foot + 3.1)],
          [x, rim, end * lip],
          [x, rim + .12, end * (half + 8)],
          [x, (h(14) ?? rim) - .34, end * (half + 14)],
          [x, (h(22) ?? rim) - 1.1, end * (half + 22)],
        ];
        if (i) for (let k = 1; k < row.length; k++) {
          b.colour.set(k < 3 ? 0x656456 : 0x797741).multiplyScalar(.51 + random() * .47);
          const key = k < 3 ? 'granite' : 'ground', normal: Vec3 = [0, 1, k < 3 ? -end : 0];
          face(b, key, [last[k - 1]!, row[k - 1]!, row[k]!], normal);
          face(b, key, [last[k - 1]!, row[k]!, last[k]!], normal);
        }
        last = row;
        if (i < 1) continue;
        if (end > 0 && x > 8 && x < 31) continue;
        if (i % 2 || d < 36) {
          const shoulder = row[1]!;
          rock(b, shoulder, 1.8 + random(), Math.min(4, (rim - shoulder[1]) * (.54 + random() * .77)), i % 3 !== 0, random, .42);
          if (d > 19) b.plant(FLORA_KIND.bush, ...shoulder, random() * 6.28, 3.9, .1, .16, .052, i * 377);
        }
        if (Math.abs(x - pipe) < 2.75) continue;
        const z = end * (lip + 1);
        const plant = (kind: number, y: number, scale: number) =>
          b.plant(kind, x, y, z, random() * 6.28, scale, .12, .26, .085, Math.floor(random() * 8192));
        plant(FLORA_KIND.bush, rim - .21, 1.5 + random() * 2);
        if (d > 10 && d < 68 && random() < .81)
          plant(random() < .44 ? FLORA_KIND.cedar : FLORA_KIND.maple, rim - .36, .71 + random() * .6);
      }
    }
    if (side > 0) for (let i = 0; i < 11; i++) {
      b.plant(FLORA_KIND.bush, 9 + random() * 1.15, -.1, half + random() * 2.6, i, 1.6 + random(), .14, .21, .064, i * 213);
    }
    // Dark rock heads and narrow white tails, flowing from the mountain
    // toward the Daiya. Keep the turbulence out of the bridge shadow.
    for (let i = 0; i < 43; i++) {
      const x = (edge + 2.3 + random() * (reach - edge - 5)) * side, z = (random() - .5) * (2 * half - 8);
      const r = .42 + random() * 1.31;
      if (i % 3) rock(b, [x, WATER, z], r, r * .69, false, random, .53);
      rapid(b, (p, u, y) => [-p, y, u], -x, z, 1.6 * r, 3.8 * r, random() - .5, i % 3 !== 0, random);
    }
  }
  b.frame(0, 0, 0, 0);
}
