import type { CityMeshBuilder, Vec3 } from './geometry';
import { FLORA_KIND } from './flora';
import { SAKAIMACHI, hashInts, periodCityReach, poseAt, seeded, type PeriodCityLayout, type PeriodOpenRun } from './layout';
import type { Section } from './open-ground';
import { paperLamp } from './town-eaves';

// The roof and timberwork are visual approximations at the scale of the avenue.
const TIMBER = '#81432a', OAK = '#b57646', IRON = '#362a2b', TILE = '#655f75';
const UP: Vec3 = [0, 1, 0];

/** The gate roof flattens at the eaves and turns up at the ends. Each
 * run of tiles and the fascia below it share the same curved profile. */
function gateRoof(b: CityMeshBuilder): void {
  const half = 7.24, ridge = 8.47, depth = 4.33;
  const point = (x: number, t: number, face: number, lift = 0): Vec3 =>
    [x, ridge - 3.52 * t + .93 * t * t + .55 * (x / half) ** 6 * (.44 + .56 * t) + lift, face * t * depth];
  for (const s of [-1, 1] as const) {
    for (let i = 0; i < 24; i++) {
      const x0 = (i / 12 - 1) * half, x1 = ((i + 1) / 12 - 1) * half;
      for (let k = 0; k < 4; k++) {
        const t = k / 4, u = t + .25;
        const a = point(x0, t, s), c = point(x1, t, s), d = point(x0, u, s);
        const slope = (a[1] - d[1]) * 4 / depth, side = (a[1] - c[1]) / (x1 - x0);
        const ny = 1 / Math.hypot(side, 1, slope);
        b.tint(TILE).face('roof', [a, c, point(x1, u, s), d], [ny * side, ny, s * slope * ny]);
        // A narrow raised tile course. The projecting ends show up against the sky.
        if (i % 3 === 0 || i === 23) {
          const x = i === 23 ? x1 - .14 : x0;
          b.tint('#8a8694').face('roof', [point(x, t, s, .12), point(x + .14, t, s, .12),
            point(x + .14, u, s, .12), point(x, u, s, .12)], [ny * side, ny, s * slope * ny]);
          b.tint('#494256').face('roof', [point(x, t, s), point(x, t, s, .12), point(x, u, s, .12), point(x, u, s)], [-1, 0, 0]);
          b.face('roof', [point(x + .14, t, s), point(x + .14, t, s, .12), point(x + .14, u, s, .12), point(x + .14, u, s)], [1, 0, 0]);
        }
        if (i === 0) {
          const x = s * half;
          for (const f of [-1, 1]) {
            b.tint('#ae7345').face('metal', [point(x, t, f, -.29), point(x, u, f, -.29),
              point(x, u, f, .08), point(x, t, f, .08)], [s, 0, 0]);
          }
        }
      }
      b.tint('#3b3241').face('roof', [point(x0, 1, s), point(x1, 1, s), point(x1, 1, s, -.23), point(x0, 1, s, -.23)], [0, 0, s]);
      b.tint('#ae7345').face('metal', [point(x0, 1, s, -.23), point(x1, 1, s, -.23), point(x1, 1, s, -.36), point(x0, 1, s, -.36)], [0, 0, s]);
      b.tint('#462b26').face('metal', [point(x0, 1, s, -.36), point(x1, 1, s, -.36), point(x1, 0, s, -.36), point(x0, 0, s, -.36)], [0, -1, 0]);
      const rafter = (x0 + x1) / 2, y = point(rafter, 1, s)[1];
      b.tint(OAK).box('metal', rafter - .075, rafter + .075, y - .58, y - .33, s < 0 ? -4.22 : 2.43, s < 0 ? -2.43 : 4.22, 't');
    }
  }
  b.tint('#585368').box('roof', -7.46, 7.46, 8.38, 8.91, -.26, .26);
  b.tint('#89889a').box('roof', -7.59, 7.59, 8.9, 9.02, -.34, .34);
  for (const s of [-1, 1]) {
    const x = 7.17 * s;
    b.tint('#493f4e').box('roof', x - .28, x + .28, 8.65, 9.33, -.41, .41);
    b.tint('#bc9957').box('metal', x - .13, x + .13, 9.31, 9.58, -.13, .13);
  }
}

function gate(b: CityMeshBuilder): void {
  gateRoof(b);
  b.tint('#ddb985').gableEnds('wall', -5.84, 5.84, -2.85, 2.85, 5.5, 2.53);
  // Central clear passage with two smaller timber bays and a tiled wing wall.
  for (const s of [-1, 1] as const) {
    const mid = s * 13.38;
    b.tint('#cec1a0').box('tsuiji', mid - 7.76, mid + 7.76, 0, 2.72, -.37, .37);
    b.tint('#786858').box('stone', mid - 7.76, mid + 7.76, -.4, .6, -.51, .51);
    b.tint(TILE).gableRoof('roof', mid - 7.76, mid + 7.76, -.37, .37, 2.85, .37, .38);
    b.box('roof', mid - 7.96, mid + 7.96, 3.12, 3.33, -.12, .12);
    b.tint(TIMBER).box('metal', mid - 7.92, mid + 7.92, 2.46, 2.69, -.67, .67, 't');
    const x = s * 4.37;
    b.tint('#472825').box('wall', x - 1.24, x + 1.24, .06, 4.84, -.13, .17);
    for (let j = -4; j <= 4; j++) {
      const post = x + j * .27;
      b.tint(OAK).box('metal', post - .09, post + .09, .23, 4.74, -.23, -.13, 'btk');
    }
    for (const y of [.5, 1.36, 3.6, 4.3]) b.tint(IRON).box('metal', x - 1.19, x + 1.19, y, y + .15, -.31, -.2, 'k');
    for (const px of [s * 3, s * 5.71]) {
      for (const z of [-2.05, 0, 2.05]) {
        b.tint('#998779').box('wall', px - .39, px + .39, -.17, .33, z - .39, z + .39);
        b.tint(TIMBER).box('metal', px - .26, px + .26, .33, 5.33, z - .26, z + .26, 'bt');
        b.tint(IRON).box('metal', px - .28, px + .28, .33, .81, z - .28, z + .28, 'b');
        b.tint(OAK).box('metal', px - .42, px + .42, 4.86, 5.16, z - .49, z + .49);
      }
      b.tint(TIMBER).box('metal', px - .22, px + .22, 5.13, 5.52, -3.78, 3.78);
      b.tint('#dda458').front('metal', px - .13, px + .13, 5.21, 5.44, -3.79);
    }
    for (let i = -2; i <= 2; i++) {
      const z = i * .76;
      b.tint(TIMBER).box('metal', s * 5.86 - .08, s * 5.86 + .08, 5.45, 8.12 - Math.abs(z) * .85, z - .08, z + .08, 'bt');
    }
    b.tint(TIMBER).box('metal', -6.75, 6.75, 4.59, 5.02, 2.15 * s - .18, 2.15 * s + .18);
    b.tint(OAK).box('metal', -7.11, 7.11, 5.18, 5.43, 3.2 * s - .19, 3.2 * s + .19);
    paperLamp(b, x, 5.18, -3.21, false, 1.58);
  }
  b.tint('#754435').box('wall', -5.83, 5.83, 5.42, 6.07, -2.84, 2.84, '');
  b.tint('#3e2925').box('metal', -6.17, 6.17, 4.38, 4.64, -.32, .32, '');
  b.tint('#c1a568').box('metal', -1, 1, 4.36, 5.09, -2.39, -2.32, 'k');
  b.tint('#322830').front('metal', -.92, .92, 4.43, 5.02, -2.4);
  // Brass chrysanthemum on the lintel.
  b.tint('#f5bc64');
  for (let i = 0; i < 16; i++) {
    const petal = (a: number, r: number): Vec3 =>
      [r * Math.cos((i + a) * Math.PI / 8), 4.73 + r * Math.sin((i + a) * Math.PI / 8), -2.42];
    b.face('metal', [petal(0, 0), petal(-.47, .19), petal(0, .26), petal(.47, .19)], [0, 0, -1]);
  }
}

/** A stone-faced bank with a wide splay at the gravel avenue. The two courses
 * taper away into the crossing, so the gravel is continuous through the opening. */
export function gyoen(b: CityMeshBuilder, layout: PeriodCityLayout, run: PeriodOpenRun,
  list: readonly Section[], lantern: (b: CityMeshBuilder, scale: number) => void): void {
  const summer = !!layout.course.storySummer;
  const near = list[0]!.p, far = list.at(-1)!.p;
  const distance = (p: number) => Math.abs(p - SAKAIMACHI);
  const bank = (p: number) => Math.min(1, Math.max(0, (distance(p) - 13) / 11),
    Math.max(0, Math.min(p - run.start, run.end - p) / 12));
  const point = (s: Section, d: number, y: number): Vec3 =>
    [s.x + s.cx * (s.width + d), s.y + y, s.z + s.cz * (s.width + d)];
  const slope = (s: Section) => {
    const h = bank(s.p);
    return [point(s, 1.67, -.05), point(s, 3.72, -.05), point(s, 3.91, .53 * h - .05),
      point(s, 4.12, 1.16 * h - .05), point(s, 4.69, 1.16 * h - .05),
      point(s, 8.3, 1.62 * h - .05), point(s, 16.4, 1.33 * h - .05), point(s, Math.min(63, s.reach - 2), -.05)] as const;
  };
  for (let i = 1; i < list.length; i++) {
    const s = list[i - 1]!, t = list[i]!, a = slope(s), c = slope(t), p = (s.p + t.p) / 2;
    const face: Vec3 = [-s.cx * .95, .31, -s.cz * .95];
    const light = .5 + .5 * Math.cos((p - SAKAIMACHI) * Math.PI / 16);
    for (let j = 0; j + 1 < a.length; j++) {
      const stone = j >= 1 && j <= 3 && bank(p) > 0;
      if (stone) {
        // Stagger the joints of the two courses, preserving the sloped ends.
        const edge = (k: number, t: number): Vec3 => {
          const l = a[k]!, r = c[k]!;
          return [l[0] + t * (r[0] - l[0]), l[1] + t * (r[1] - l[1]), l[2] + t * (r[2] - l[2])];
        };
        const count = Math.max(1, Math.round((t.p - s.p) / (j === 2 ? 1.3 : 1)));
        for (let k = 0; k < count; k++) {
          const u = k / count, v = (k + 1) / count;
          const warm = .44 * light + .22 * Math.sin(p * 2 + k * 11 + j);
          b.colour.setRGB(.69 + warm, .66 + .65 * warm, .71 + .36 * warm);
          b.face('granite', [edge(j, u), edge(j, v), edge(j + 1, v), edge(j + 1, u)], j < 3 ? face : UP);
        }
        continue;
      }
      if (j === 0 || distance(p) <= 13) b.colour.setRGB(2.82, 2.52, 2.21);
      else b.colour.setRGB(summer ? .53 : 1.26, 1.27, .46);
      b.face('ground', [a[j]!, c[j]!, c[j + 1]!, a[j + 1]!], UP);
    }
  }
  const place = (p: number, d: number, y: number) => {
    const pose = poseAt(layout.course, p), yaw = pose.heading - Math.PI / 2;
    b.frame(pose.x + (pose.width + d) * Math.sin(yaw), pose.y + y, pose.z + (pose.width + d) * Math.cos(yaw), yaw);
  };
  // Use the route's metre marks, independent of the streaming chunk. Keep the
  // entrance low so its lanterns, portal and the avenue of pines show through.
  const start = Math.ceil((near - SAKAIMACHI) / 4);
  for (let i = start; SAKAIMACHI + i * 4 < far; i++) {
    const p = SAKAIMACHI + i * 4;
    if (p < run.start + 6 || p > run.end - 6) continue;
    const reach = periodCityReach(layout, p, -1, 66);
    const rng = seeded(hashInts(i, 1986, 310)), h = bank(p), d = distance(p);
    if (i === 0 && reach >= 32) {
      place(p, 23.4, -.06);
      gate(b);
    }
    if (d === 8) for (const depth of [5.5, 15.4, 32, 46]) {
      if (depth > reach - 3) continue;
      place(p, depth, -.09);
      lantern(b, 1.1);
    }
    if (d < 16 || reach < 21) continue;
    place(p, 4.78, h * 1.16 - .11);
    if (i % 8 === 0 || d === 16) lantern(b, d === 16 ? 1.4 : .79);
    for (let j = 0; j < 2; j++) {
      const ochre = !summer && rng() < .29;
      b.plant(FLORA_KIND.bush, -1.48 + j * 2.02 + .8 * rng(), .08, .48 + rng(), rng() * 6.28, .92 + .93 * rng(),
        ochre ? .86 : .08, ochre ? .27 : .235, .047, Math.floor(rng() * 1000));
    }
    const maple = (z: number, y: number, scale: number) =>
      b.plant(FLORA_KIND.maple, rng() * 2 - 1, y, z, rng() * 6.28, scale,
        summer ? .14 : 1.08, summer ? .46 : .06 + rng() ** 2 * .47, .043, Math.floor(rng() * 1000));
    const approach = i < 0 && d <= 52;
    if (!approach) {
      if (rng() < .23) b.plant(FLORA_KIND.pine, .8 - 2 * rng(), .34 * h, 3 + 2 * rng(), rng() * 6.28,
        .76 + .49 * rng(), .13, .295, .087, Math.floor(rng() * 1000));
      else if (rng() < .52) maple(6 + 3 * rng(), .23 * h, .98 + .61 * rng());
    }
    if (reach < 48) continue;
    if (d >= 28 && !approach && i % 2 !== 0) maple(13 + rng() * 6, -.21, 1.38 + rng() * .79);
    // Short, overlapping crowns close the gaps under occasional taller cedars.
    if (i % 2 === 0) maple(26 + rng() * 9, -.72 * h, 1.36 + .97 * rng());
    if (rng() < .49 && reach > 60) b.plant(FLORA_KIND.cedar, rng() * 3 - 1, -1.04 * h, 36 + rng() * 13,
      rng() * 6.28, .61 + .81 * rng() ** 2, .14, .25, .12, Math.floor(rng() * 1000));
  }
  b.frame(0, 0, 0, 0);
}
