import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { seeded } from './layout';
import { face, rock } from './valley-bank';

type Random = () => number;
const mouth = 34;
const bed = (z: number) => z * .42 - .6;
const front: Vec3 = [0, 0, -1];

function grow(b: CityMeshBuilder, rand: Random, kind: number, [x, y, z]: Vec3, size: number, colour: Vec3): void {
  b.plant(kind, x, y, z, rand() * Math.PI * 2, size, ...colour, Math.floor(rand() * 10000));
}

// A dark recess behind the arch, with a projecting ring of dressed stones.
// The line had two tunnels. The visible portal and its masonry are estimates.
function portal(b: CityMeshBuilder, rand: Random, summer: boolean): void {
  const base = bed(mouth), spring = base + 2.43, top = base + 5.76;
  const radius = 2.1, back = mouth + 1.52, centre: Vec3 = [0, spring, back];
  const arc = (theta: number, r: number, z: number): Vec3 => [r * Math.cos(theta), spring + r * Math.sin(theta), z];
  b.tint('#100f0e').front('stone', -radius, radius, base, spring, back);
  b.tint('#292a23').flat('stone', -radius, radius, mouth, back, base);
  for (let i = 0; i < 15; i++) {
    const a = i * Math.PI / 15, c = (i + 1) * Math.PI / 15;
    const left = arc(a, radius, mouth), right = arc(c, radius, mouth);
    b.tint('#100f0e').face('stone', [centre, arc(a, radius, back), arc(c, radius, back)], front);
    b.tint('#24221d');
    face(b, 'stone', [left, right, arc(c, radius, back), arc(a, radius, back)], [0, -1, 0]);
    b.tint('#5c5850').face('stone', [left, right, [right[0], top, mouth], [left[0], top, mouth]], front);
    const r = i === 7 ? 2.92 : 2.69 + rand() * .08, z = mouth - (i === 7 ? .36 : .18 + rand() * .08);
    const innerA = arc(a + .005, radius, z), innerC = arc(c - .005, radius, z);
    const outerA = arc(a + .005, r, z), outerC = arc(c - .005, r, z);
    b.colour.set(i === 7 ? 0xbeb49e : 0x999581).multiplyScalar(.66 + .56 * rand());
    b.face('granite', [innerA, innerC, outerC, outerA], front);
    b.colour.multiplyScalar(.52);
    face(b, 'granite', [innerA, innerC, right, left], [0, -1, 0]);
    face(b, 'granite', [outerA, outerC, arc(c, r, mouth), arc(a, r, mouth)]);
  }
  for (const s of [-1, 1] as const) {
    b.tint('#24251e').side('stone', radius * s, mouth, back, base, spring, s === 1 ? -1 : 1);
    b.tint('#625f53').front('stone', 3.25 * s - 1.15, 3.25 * s + 1.15, base, top, mouth);
    b.side('stone', s * 4.4, mouth, 36, base, top, s);
    for (let i = 0; i < 5; i++) {
      const y = base + .486 * i;
      b.colour.set(0x8c897c).multiplyScalar(.68 + .44 * rand());
      b.box('granite', s * 2.425 - .325, s * 2.425 + .325, y, y + .46, mouth - .24, mouth);
    }
    b.tint('#999580').box('granite', s * 2.49 - .46, s * 2.49 + .46, spring - .21, spring + .03, mouth - .36, mouth);
    // Splayed wing wall tying each jamb into the cut.
    const a: Vec3 = [s * 4.15, top - .45, mouth], c: Vec3 = [s * 6.8, base + .56, 29];
    b.tint('#777363');
    face(b, 'stone', [a, c, [c[0], base - 2.5, c[2]], [a[0], base - 2.5, mouth]], front);
    b.tint('#888768');
    face(b, 'granite', [a, c, [c[0] + s * .67, c[1], c[2]], [a[0] + s * .67, a[1], mouth]]);
    for (let i = 0; i < 5; i++) {
      const t = (i + .35) / 5;
      grow(b, rand, FLORA_KIND.bush, [a[0] * (1 - t) + c[0] * t + s * .31, a[1] * (1 - t) + c[1] * t - .25, mouth - 5 * t],
        .84 + rand() * .86, summer ? [.12, .25, .07] : [.37, .24, .048]);
    }
  }
  b.tint('#686854').box('stone', -4.56, 4.56, top - .35, top, mouth - .2, 36);
  b.tint('#a09884').box('granite', -4.67, 4.67, top - .14, top + .13, mouth - .36, 36);
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * .68;
    grow(b, rand, FLORA_KIND.bush, [x, top - .07, mouth + rand()], .8 + rand() * 1.8, summer ? [.15, .28, .04] : [.33, .24, .04]);
  }
}

function trackBed(b: CityMeshBuilder, rand: Random, summer: boolean): void {
  const point = (x: number, z: number, h = 0): Vec3 => [x, bed(z) + h, z];
  b.tint('#cab393');
  face(b, 'ground', [point(-2.32, 0), point(2.32, 0), point(2.32, mouth), point(-2.32, mouth)]);
  b.tint('#716859').front('stone', -2.54, 2.54, -3.1, bed(0), 0);
  // Lichen on battered retaining walls. Slabs step back from the toe and
  // their individual capstones cast a thin broken shadow down both edges.
  for (const s of [-1, 1]) {
    const inner: Vec3 = [-s, 0, 0];
    // The approach side falls away from the cut, leaving only the coping
    // above the bed. The opposite wall retains the higher slope.
    const drop = s < 0 ? .94 : 0;
    b.tint('#544d40');
    b.face('stone', [point(s * 2.19, 0), point(s * 2.54, 0), point(s * 2.54, 0, 1.13 - drop), point(s * 2.48, 0, 1.13 - drop)], front);
    face(b, 'stone', [point(s * 2.19, 0), point(s * 2.19, mouth), point(s * 2.48, mouth, 1.13 - drop), point(s * 2.48, 0, 1.13 - drop)], inner);
    if (s < 0) {
      b.tint('#787366');
      face(b, 'stone', [point(-2.89, 0, .16), point(-2.89, mouth, .16), point(-3.16, mouth, -1.3), point(-3.16, 0, -1.3)], [-1, 0, 0]);
    }
    for (let i = 0; i < 22; i++) {
      const z = i * mouth / 22, end = (i + 1) * mouth / 22 - .035;
      const h = 1.18 + rand() * .075 - drop, low = .98 - drop;
      b.colour.set(rand() < .24 ? 0x848650 : 0x979281).multiplyScalar(.62 + .56 * rand());
      face(b, 'granite', [point(2.33 * s, z, low), point(2.33 * s, end, low), point(2.33 * s, end, h), point(2.33 * s, z, h)], inner);
      face(b, 'granite', [point(2.96 * s, z, low), point(2.96 * s, end, low), point(2.96 * s, end, h), point(2.96 * s, z, h)], [s, 0, 0]);
      face(b, 'granite', [point(2.33 * s, z, h), point(2.33 * s, end, h), point(2.96 * s, end, h), point(2.96 * s, z, h)]);
      face(b, 'granite', [point(2.33 * s, z, low), point(2.33 * s, z, h), point(2.96 * s, z, h), point(2.96 * s, z, low)], front);
    }
    // Broken patches of ballast and a ragged fringe of grass under the wall.
    for (let i = 0; i < 27; i++) {
      const z = 1 + i * 1.19, x = s * (.34 + 1.6 * rand());
      b.tint(rand() < .63 ? '#726242' : '#9d805c');
      face(b, 'ground', [point(x, z - .57, .026), point(x + .38, z + .2, .034), point(x - .15, z + .93, .03), point(x - .39, z + .14, .018)]);
      if (i % 3 === 1) rock(b, point(x, z), .17 + rand() * .21, .11 + rand() * .11, false, rand, .73);
      if (i % 2 === 0) grow(b, rand, FLORA_KIND.susuki, point(x, z, -.07), .49 + rand() * .56,
        summer ? [.26, .39, .055] : [.57, .38, .126]);
      if (i % 4 === 2) grow(b, rand, FLORA_KIND.bush, point(s * 2.05, z, -.18), .8 + rand() * .72, [.23, .28, .054]);
    }
  }
  // Remains of the service stair. Several flights disappear under scree.
  for (let i = 0; i < 68; i++) {
    if (i < 5 || (i > 16 && i < 26) || (i > 46 && i < 54) || rand() < .09) continue;
    const z = i * .5, y = bed(z + .5) + .042;
    b.colour.set(0x99927e).multiplyScalar(.68 + rand() * .5);
    b.box('granite', 1.25 + rand() * .13, 2.14, y - .27, y, z, z + .49, 'bk');
  }
}

// The finer growth has its own seed so it can be varied independently
// of the trees and larger outcrops. Use the actual edge of the terrain
// triangles as the planting line, even where the slope is near-vertical.
function scree(b: CityMeshBuilder, rand: Random, row: Vec3[], summer: boolean): void {
  for (let i = 1; i <= 3; i++) {
    const a = row[i - 1]!, c = row[i]!, t = .18 + rand() * .6;
    const x = a[0] + (c[0] - a[0]) * t, y = a[1] + (c[1] - a[1]) * t, z = a[2];
    if (i === 1 || rand() < .44) {
      const scale = .23 + .49 * rand();
      rock(b, [x, y - .09, z], scale, scale * (.83 + .51 * rand()), false, rand, .45 + .27 * rand());
    }
    const grass = i === 1 && rand() < .44, red = rand() < .46;
    grow(b, rand, grass ? FLORA_KIND.susuki : FLORA_KIND.bush, [x, y - .18, z], .71 + rand() * (grass ? .44 : 1.53),
      summer ? [.13, .26, .046] : grass ? [.61, .43, .18] : red ? [.52, .105, .028] : [.15, .22, .063]);
  }
}

// The open flank at -X lets the driver see across the bed. Growth on the
// far bank stands higher. Behind the portal the two banks join into a ridge.
function hillside(b: CityMeshBuilder, rand: Random, summer: boolean): void {
  const scatter = seeded(19320828);
  for (const s of [-1, 1]) {
    let last: Vec3[] = [];
    for (const z of [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 32, 34, 36, 39, 42, 46, 50, 55]) {
      const behind = z >= 36;
      const level = behind ? 22.6 - .124 * (z - 41) ** 2 : bed(z);
      const lift = (s > 0 ? 4.35 : -1.87) * Math.min(1, z * .12);
      const row: Vec3[] = [
        [behind ? 0 : s * 2.54, behind ? level : level + (s > 0 ? .99 : .03), z],
        [s * (4.42 + .36 * rand()), level + (behind ? .14 : (s > 0 ? .94 : -.26) + .51 * lift) + .46 * rand(), z],
        [s * (6.19 + 1.12 * rand()), level + (behind ? -.24 : lift) + rand() * 1.21, z],
        [s * (8.69 + 1.54 * rand()), level + lift * .65 - .86 + rand() * 1.7, z],
        [s * (11.52 + .48 * rand()), -2.6, z],
      ];
      if (z === 36) {
        row[0] = [0, bed(mouth) + 5.76, z];
        row[1] = [s * 4.4, bed(mouth) + 5.76, z];
      }
      if (z === 0 || z === 55) {
        // Turn both ends into the ground under the bushes.
        for (let i = 1; i < row.length; i++) row[i] = [row[i]![0], -2.6, z];
        b.tint('#625f4d');
        for (let i = 1; i < row.length; i++) {
          const a = row[i - 1]!, c = row[i]!;
          const n: Vec3 = z === 0 ? front : [0, 0, 1];
          b.face('stone', [a, c, [c[0], -3.1, z], [a[0], -3.1, z]], n);
        }
      }
      if (last.length) {
        for (let i = 1; i < row.length; i++) {
          const a = last[i - 1]!, c = last[i]!, d = row[i]!, e = row[i - 1]!;
          if (z === 36 && i === 1) continue; // Space occupied by the masonry portal.
          const cliff = i === row.length - 1 || rand() < .15;
          b.colour.set(cliff ? 0x81796e : summer ? 0x8d976f : 0xb49b81).multiplyScalar(.69 + .36 * rand());
          face(b, cliff ? 'stone' : 'ground', [a, c, d]);
          b.colour.multiplyScalar(.81 + .3 * rand());
          face(b, cliff ? 'stone' : 'ground', [a, d, e]);
        }
      }
      last = row;
      if (z < 3 || z > 50) continue;
      const [x, y, p] = row[2]!;
      if (z < 33 || z > 36) {
        if (z <= 30) scree(b, scatter, row, summer);
        rock(b, row[1]!, .66 + rand() * .89, .48 + .62 * rand(), z % 6 === 3, rand, .58);
        grow(b, rand, FLORA_KIND.bush, [x, y - .32, p], 1.94 + rand() * 2, summer ? [.17, .34, .052] : [.43, .28, .065]);
      }
      if (s < 0 && z > 3 && z < 34) continue;
      const cedar = rand() < .57, [tx, ty, tz] = row[3]!;
      const leaves: Vec3 = cedar ? [.08, .22, .12] : [.96, .06 + .44 * rand(), .023];
      grow(b, rand, cedar ? FLORA_KIND.cedar : FLORA_KIND.maple, [tx, ty - .63, tz],
        .65 + rand() * .62, summer ? [.13, .33, .1] : leaves);
    }
  }
}

/** The disused Tōbu incline in 1986, sixteen years after closure. The
 * cutting climbs at 420‰. No assumption of rails or cables surviving. */
export function irohaIncline(b: CityMeshBuilder, summer: boolean): void {
  const rand = seeded(19700401);
  hillside(b, rand, summer);
  trackBed(b, rand, summer);
  portal(b, rand, summer);
}
