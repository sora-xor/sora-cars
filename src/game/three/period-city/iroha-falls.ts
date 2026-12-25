import { Sphere, Vector3 } from 'three';
import { fallingSpray } from './falling-spray';
import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { CASCADE } from './iroha-sites';
import { poseAt, seeded, type PeriodCityCourse } from './layout';
import { face, rock } from './valley-bank';

type Random = () => number;
const FRONT: Vec3 = [0, 0, -1];
const POOL = .75;
const drops: [Vec3, Vec3, number][] = [
  [[.91, 11.93, 12.7], [-.09, 6.82, 10.52], 1.68],
  [[-.26, 11.89, 12.82], [-1.29, 6.82, 11.06], .26],
  [[-.81, 6.83, 9.4], [-1.48, 3.64, 8.02], 1.49],
  [[1.21, 6.82, 9.44], [1.76, 2.8, 8.39], .64],
  [[-1.52, 3.64, 7.1], [-.99, POOL, 4.91], 1.46],
  [[1.63, 2.8, 7.39], [1.55, POOL, 4.83], .76],
];

export function cascadeFrame(course: PeriodCityCourse) {
  const at = poseAt(course, CASCADE), yaw = at.heading + Math.PI / 2, d = at.width + 8;
  return { x: at.x + d * Math.sin(yaw), y: at.y + 1.1, z: at.z + d * Math.cos(yaw), yaw: yaw - .56 };
}

/** Narrow threads moving down the six streams, then a shorter, rising
 * fan of droplets at each landing. Both use the ledges of the solid mesh. */
export function irohaSpray(course: PeriodCityCourse, origin: { x: number; z: number },
  clock: { value: number }, night: { value: number }) {
  const rand = seeded(33181986), starts: number[] = [], motion: number[] = [], timing: number[] = [];
  for (const [[x, y, z], [u, h, v], width] of drops) {
    const count = Math.ceil(width * 310);
    for (let i = 0; i < count; i++) {
      const across = rand() - .5, offset = width * across;
      const bounce = i % 4 === 0;
      const speed = bounce ? 1.1 + 2.47 * rand() : -.33 - .57 * rand();
      const flight = (speed + Math.sqrt(speed * speed + (bounce ? 0 : 19.62 * (y - h)))) / 9.81;
      if (bounce) {
        starts.push(u + offset, h + .13, v - .2);
        motion.push(across * 1.6, speed, -.25 - rand() * 1.09, flight);
      } else {
        starts.push(x + offset, y, z - .2 + .27 * Math.sin(across * 6));
        motion.push(u - x + across * .59, speed, v - z - rand() * .51, flight);
      }
      timing.push((i + rand()) / count, .27 + .71 * rand(), bounce ? 1 : .82);
    }
  }
  const points = fallingSpray('Irohazaka cascade', new Sphere(new Vector3(0, 6, 8), 9),
    starts, motion, timing, clock, night);
  const at = cascadeFrame(course);
  points.position.set(at.x - origin.x, at.y, at.z - origin.z);
  points.rotation.y = at.yaw;
  return points;
}

/** A projecting bed of rock. Follow the same bedding plane across the gully,
 * but break the leading edge and vary the amount of undercut at each joint. */
function ledge(b: CityMeshBuilder, rand: Random, x: number, bottom: number, top: number,
  z: number, radius: number, depth: number, wet = false): void {
  const foot: Vec3[] = [], seam: Vec3[] = [], brow: Vec3[] = [], rim: Vec3[] = [];
  const tilt = wet ? .024 : .13 + .15 * rand();
  const split = bottom + (top - bottom) * (.37 + .31 * rand());
  const shoulder: Vec3 = [x, top + (wet ? 0 : .32), z + depth * .45];
  const outline = [[-1, .43], [-.76, .12], [-.24, .03], [.64, .07], [.95, .33], [.78, .93], [-.82, 1]];
  for (const [u, v] of outline) {
    const dx = radius * u, front = z + depth * v;
    const y = top + tilt * (dx + rand() - .5), crack = split + dx * .24 + .37 * rand();
    rim.push([x + dx * (.74 + .24 * rand()), y, front + (rand() - .5) * (wet ? .08 : .83)]);
    brow.push([x + dx * .94, crack + .18, front - .51 * rand()]);
    seam.push([x + dx * .87, crack, front + .17 + .51 * rand()]);
    foot.push([x + dx - .19, bottom, front + (rand() - .63) * .9]);
  }
  const hue = wet ? 0x414d54 : rand() < .6 ? 0x67635e : 0x595965;
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length;
    for (const [lo, hi] of [[foot, seam], [seam, brow], [brow, rim]]) {
      const a = lo[i], c = lo[j], d = hi[j], e = hi[i];
      b.colour.set(hue).multiplyScalar(lo === seam ? .47 : .52 + .6 * rand());
      const outward: Vec3 = [c[2] - a[2], 0, a[0] - c[0]];
      face(b, 'granite', [a, c, d], outward);
      b.colour.multiplyScalar(1.1 + .42 * rand());
      face(b, 'granite', [a, d, e], outward);
    }
    b.colour.set(wet ? 0x516769 : 0x889254).multiplyScalar(.62 + rand() * .71);
    face(b, 'granite', [rim[i], rim[j], shoulder]);
  }
}

/** The reflected water material assumes a horizontal plane. As in the Daiya
 * rapids, use lit facets for the aerated water and let only the pool reflect. */
function spill(b: CityMeshBuilder, rand: Random, start: Vec3, end: Vec3, width: number): void {
  const [x, y, z] = start, [ex, ey, ez] = end;
  const count = Math.ceil(width * 7) + 4, steps = Math.ceil(y - ey) + 3;
  for (let i = 0; i < count; i++) {
    const across = (i + .5) / count - .5;
    const w = width / count, run = ez - z + (rand() - .5) * .76;
    const drift = ex - x + across * .54 + (rand() - .5) * .57;
    const shade = .34 + rand() * .69, lip = y - .07 * rand();
    const lipZ = z + .27 * Math.sin(across * 6) + (rand() - .5) * .18;
    // Sample equal time intervals. The jets accelerate off the lip, open
    // dark seams as they stretch, then break into spray just above impact.
    const feed = y > 10 ? 15.63 : z + 1.34;
    let a: Vec3 = [x + width * across - w - drift * .23, lip, feed];
    let c: Vec3 = [a[0] + w * 2, lip, feed];
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      const px = x + width * across + drift * t + (rand() - .5) * t * .18;
      const py = lip + (ey - lip - .04) * t * (.09 + .91 * t);
      const pz = lipZ + run * t + (rand() - .5) * .09;
      const half = w * (.87 - .57 * t + .8 * t ** 5) * (.57 + 1.1 * rand());
      const d: Vec3 = [px + half, py, pz + w * .24], e: Vec3 = [px - half, py, pz - w * .24];
      const white = t * .54 + rand() * .41;
      b.colour.setRGB(.13 + white, .31 + white, .37 + white).multiplyScalar(shade);
      face(b, 'metal', [a, c, d, e], FRONT);
      if (j && rand() < .5) {
        b.colour.setRGB(.83, .96, 1.02).multiplyScalar(.58 + .5 * rand());
        face(b, 'metal', [[a[0], a[1], a[2] - .016], [px, py, pz - .03], [e[0], py, e[2] - .017]], FRONT);
      }
      a = e; c = d;
    }
  }

  // Short crests fanning out from each landing, trailing into the next run.
  const pool = ey === POOL;
  const spray = seeded(Math.round(ez * 100));
  for (let i = 0; i < count * 2; i++) {
    const dx = (rand() - .5) * (width + .61);
    const ox = ex + dx, oz = ez + .33 - rand() * .72;
    const length = (.45 + rand()) * (pool ? 1.64 : .82), w = .06 + rand() * .22;
    const h = ey + .08 + rand() * .27, drift = dx * .46 + rand() * .32;
    const a: Vec3 = [ox - w, h, oz - .23], c: Vec3 = [ox + w, h - .057, oz - .19];
    b.colour.setRGB(.73, .89, .95).multiplyScalar(.52 + rand() * .76);
    face(b, 'metal', [[ox, ey, oz + .35], a, c]);
    b.colour.multiplyScalar(.6 + .41 * rand());
    const tail: Vec3 = [ox + drift, ey + .018, oz - length];
    face(b, 'metal', [a, c, tail]);
    // A lower, curling wake either side of the white core.
    if (pool) {
      b.colour.setRGB(.16, .47, .51).multiplyScalar(.41 + .74 * spray());
      face(b, 'metal', [tail, [tail[0] + w, ey + .036, tail[2] + .41],
        [tail[0] + w + .83 * drift, ey + .019, tail[2] + .18]]);
    }
    const sx = ox + (spray() - .5) * .9, sy = h + spray() ** 2 * .51;
    const sz = oz - spray() * .71, r = .016 + spray() * .043;
    b.colour.setRGB(.73, .92, 1).multiplyScalar(.5 + spray() * .69);
    face(b, 'metal', [[sx, sy, sz], [sx + r, sy + r, sz - r], [sx + r + .14 * drift, sy - r * 2, sz - r]], FRONT);
  }
  // Low windblown spray. Keep the vapour concentrated at the foot of the jet.
  b.colour.setRGB(.59, .69 + rand() * .11, .86);
  b.front('steam', ex - width, ex + width, ey - .19, ey + 1.27, ez - .46);
}

function basin(b: CityMeshBuilder, rand: Random): void {
  const centre: Vec3 = [0, POOL, 4.4];
  const bank = (i: number, radius: number, y: number): Vec3 => {
    const a = i * Math.PI / 16, r = radius * (1 + .082 * Math.sin(3 * a) + .039 * Math.cos(7 * a));
    return [4.78 * Math.cos(a) * r, y, 4.4 + 2.89 * Math.sin(a) * r];
  };
  // Paired triangles share the four corners expected by nature-water.
  b.colour.setRGB(1, 1, .75);
  for (let i = 0; i < 32; i += 2) {
    b.face('water', [centre, bank(i, 1, POOL), bank(i + 1, 1, POOL), bank(i + 2, 1, POOL)], [0, 1, 0]);
  }
  const ridge = Array.from({ length: 32 }, (_, i) => bank(i, 1.06, POOL + .08 + rand() * .26));
  const foot = (i: number) => bank(i, 1.26 + .11 * Math.sin(i * 5), -1.29);
  for (let i = 0; i < ridge.length; i++) {
    const j = (i + 1) % ridge.length, [x, , z] = ridge[i];
    b.tint('#646662');
    face(b, 'granite', [bank(i, .82, POOL - .18), bank(j, .82, POOL - .18), ridge[j], ridge[i]]);
    b.tint(['#514f42', '#474937', '#3e3c37', '#505045'][i % 4]);
    face(b, 'granite', [ridge[i], ridge[j], foot(j), foot(i)]);
    const r = .42 + rand() * .63;
    rock(b, [x, POOL - .09, z], r, r * (.39 + .56 * rand()), i % 3 === 0, rand, .53);
    if (i % 2) rock(b, bank(i + .63, .76 + .22 * rand(), POOL - .08), .19 + .25 * rand(), .24, false, rand, .58);
  }
}

/** Scree fans out along the grade on the approach side. Smaller stones
 * and trailing azaleas obscure the exposed foot of the pool as it turns. */
function scree(b: CityMeshBuilder, summer: boolean): void {
  const rand = seeded(3318);
  for (const [x, y, z, radius] of [
    [10.21, 2.36, 7.47, 1.39], [9.76, 1.34, 5.21, 1.64], [10.65, .7, 3.91, .9],
    [8.11, .79, 3.95, 1.51], [7.23, .26, 2.78, 1.07], [6.12, .62, 4.12, 1.34],
    [5.33, .21, 3.03, .76], [4.56, .15, 2.07, .98], [3.58, .03, 1.45, .71],
    [2.36, -.19, 1.26, .68], [1.12, -.28, 1.08, .55], [.24, -.32, 1, .56],
    [-1.02, -.16, 1.15, .62], [-2.14, -.12, 1.19, .73], [-3.4, -.05, 1.64, .98],
    [-4.66, .07, 2.45, 1.16], [-5.33, .24, 3.65, 1.24], [-7.31, .07, 3.51, 1.3],
    [-8.72, -.01, 3.91, .82], [-9.88, .22, 4.46, 1.17],
  ]) {
    rock(b, [x, y, z], radius, radius * (1.06 + .68 * rand()), rand() < .42, rand, .46);
    const golden = rand() < .51 && !summer;
    b.plant(FLORA_KIND.bush, x + radius * .34, y + radius * .5, z - radius * .27,
      rand() * 6.28, radius * (1.63 + rand()), golden ? .94 : .13, .22 + rand() * .12, .04, Math.floor(rand() * 1000));
  }
  b.plant(FLORA_KIND.maple, 9.52, 3.15, 5.8, 2.3, .94, summer ? .16 : 1.02, summer ? .47 : .34, .034, 803);
}

/** A side stream in the wooded cut above the climb. +Z runs uphill. */
export function irohaFalls(b: CityMeshBuilder, summer: boolean): void {
  const rand = seeded(19861107);
  basin(b, rand);
  // The central notch steps forward. A standing fin splits the second
  // plunge and the two arms run down shelves of different heights.
  ledge(b, rand, 0, -3, 6.67, 9.43, 4.35, 5.77, true);
  ledge(b, rand, .75, 5.83, 11.78, 12.76, 3.33, 2.62, true);
  ledge(b, rand, -1.77, -2, 3.48, 7.13, 2.54, 4.83, true);
  ledge(b, rand, 1.92, -2, 2.66, 7.49, 2.2, 4.72, true);
  ledge(b, rand, .52, .31, 5.31, 7.72, .81, 3.92);

  for (const side of [-1, 1]) {
    const high = side > 0;
    for (const [x, low, y, z, r, depth] of [
      [6.7, -3, 5.8, 8.62, 4.87, 6.6], [5.6, 4.2, high ? 10 : 8.7, 10.74, 3.6, 4.36],
      [3.7, 6.12, high ? 12.5 : 13, 12.23, 2.14, 3.22], [7.1, 6.8, high ? 11.8 : 9.4, 12, 2.46, 3.16],
      [9.5, -2, high ? 6.9 : 4.2, 7.6, 2.23, 6.52], [4.48, .8, high ? 6.72 : 5.2, 9.33, 1.86, 3.7],
      [6.3, -2, high ? 3.57 : 4.42, 6.43, 2.65, 4.54], [8.56, -2, 2.51, 4.2, 2.95, 5.72],
      [4.81, -2, 2.41, 5.7, 1.47, 4.86],
    ]) {
      const front = z + (rand() - .5) * .5;
      ledge(b, rand, x * side, low, y, front, r, depth);
      rock(b, [x * side, y - .08, front + .57], .73 + rand() * .48, .45 + rand() * .61, true, rand);
      b.plant(FLORA_KIND.bush, x * side, y, front + .85, rand() * 6.28, .91 + rand() * 1.24,
        summer ? .12 : .37, .23 + rand() * .19, .046, Math.floor(rand() * 1000));
    }
    b.plant(FLORA_KIND.maple, side * 6.3, high ? 3.32 : 4.2, 7.84, rand() * 6.28, high ? .94 : .75,
      summer ? .12 : 1.13, summer ? .41 : high ? .09 : .36, .032, Math.floor(rand() * 1000));
  }
  for (const [x, y, z, r] of [
    [-.72, 11.76, 13.54, .67], [2.28, 11.67, 13.6, .65], [-1.97, 6.63, 10.5, .87],
    [.47, 6.63, 9.91, .54], [2.37, 6.57, 10.36, .83], [-2.88, 3.42, 7.93, 1.02],
    [-.13, 3.39, 7.67, .73], [2.73, 2.6, 8, .75], [.34, .78, 6.17, 1.1], [-2.42, .65, 5.22, .54],
  ]) rock(b, [x, y, z], r, r * 1.18, false, rand, .64);

  for (const [start, end, width] of drops) spill(b, rand, start, end, width);
  scree(b, summer);
}
