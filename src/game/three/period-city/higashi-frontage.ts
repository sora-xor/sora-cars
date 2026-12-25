import { FLORA_KIND } from './flora';
import type { CityMaterialKey, CityMeshBuilder, Vec3 } from './geometry';
import { higashiAmidaGate } from './higashi-honganji';
import { HIGASHI, hashInts, landmarkFootprint, poseAt, seeded, type PeriodCityLayout, type PeriodLandmark } from './layout';

// Karasuma curves east around an island. The side street, moat and temple wall
// run due north behind it. Distances are scaled from the 1979–83 GSI aerial.
const AMIDA = -78, UP: Vec3 = [0, 1, 0], EAST: Vec3 = [-1, 0, 0];
interface Row { edge: number; wall: number; z: number; y: number }

function paving(b: CityMeshBuilder, a: Row, c: Row, centre: number): void {
  const d = (a.z + c.z) / 2 - centre;
  const gate = Math.abs(d) < 10.5 || Math.abs(d - AMIDA) < 3.45;
  const walk = Math.abs(d) < 8.5 || Math.abs(d - AMIDA) < 3.45;
  // Offsets measured east (-) or west (+) of the wall. Clamp each strip
  // to the pavement as the island disappears at either end of the bend.
  const strip = (key: CityMaterialKey, tint: string, x: number, y: number, x1: number, y1: number, normal: Vec3 = UP) => {
    if (Math.max(x, x1) <= Math.min(a.edge - a.wall, c.edge - c.wall)) return;
    const at = (r: Row, u: number, h: number): Vec3 => [Math.max(r.edge, r.wall + u), r.y + h, r.z];
    const p = at(a, x, y), q = at(c, x, y), r = at(c, x1, y1), s = at(a, x1, y1);
    b.tint(tint);
    if (key === 'ground') b.colour.multiplyScalar(3);
    if (y === y1 && p[0] === s[0]) b.face(key, [p, q, r], normal);
    else if (y === y1 && q[0] === r[0]) b.face(key, [p, q, s], normal);
    else b.face(key, [p, q, r, s], normal);
  };
  // The lotus fountain occupies a break between the two groves. Keep
  // both sides of the through street visible in the foreground.
  const approach = Math.abs(d) < 14 || Math.abs(d - AMIDA) < 5;
  if (approach) {
    // Slabs lead from the kerb to the local lane on either side of the fountain.
    for (let x = -56; x < -26; x += 2) {
      strip('stone', x % 4 ? '#beb2a7' : '#b3aa9c', x, .17, x + 1.96, .17);
      strip('stone', '#776c68', x + 1.96, .17, x + 2, .17);
    }
  } else {
    strip('ground', '#9b9a5c', -80, .17, -26, .17);
    if (a.edge < a.wall - 28 && c.edge < c.wall - 28) {
      const rim = (r: Row, x: number, y: number): Vec3 => [r.edge + x, r.y + y, r.z];
      b.tint('#b4a994').face('granite', [rim(a, 0, .17), rim(c, 0, .17), rim(c, .12, .32), rim(a, .12, .32)], EAST);
      b.tint('#c8b8a3').face('granite', [rim(a, .12, .32), rim(c, .12, .32), rim(c, .43, .32), rim(a, .43, .32)], UP);
      b.tint('#817867').face('granite', [rim(a, .43, .32), rim(c, .43, .32), rim(c, .53, .17), rim(a, .53, .17)], [1, 0, 0]);
    }
  }
  strip('granite', '#b9b0a0', -26, .17, -25.69, .11);
  strip('wall', '#46434d', -25.69, .11, -25.25, .11);
  strip('wall', '#bab3a6', -25.25, .11, -25.12, .11);
  strip('wall', '#46434d', -25.12, .11, -16.78, .11);
  strip('wall', '#bab3a6', -16.78, .11, -16.65, .11);
  strip('wall', '#46434d', -16.65, .11, -12.95, .11);
  strip('granite', '#cec3ae', -12.95, .11, -12.65, .22);
  strip('stone', '#a89b90', -12.65, .22, -7.25, .22);
  if (walk) {
    strip('stone', '#cfc4b4', -7.25, .22, 0, .26);
  } else {
    strip('granite', '#a69883', -7.25, .22, -6.9, .52);
    strip('granite', '#cac0ae', -6.9, .52, -6.48, .52);
    strip('stone', '#73675b', -6.48, .52, -6.35, .015, [1, 0, 0]);
    strip('water', '#d9e4db', -6.35, .015, -1.24, .015);
    strip('granite', '#73675b', -1.24, .015, -.81, .88, EAST);
    strip('stone', '#a69586', -.81, .88, 0, .88);
  }
  strip('ground', '#afa08e', 0, .1, 68, .1);
  if (gate) return;
  strip('stone', '#73645d', 0, .06, 0, 1.15, EAST);
  strip('tsuiji', '#d9c9a1', 0, 1.15, 0, 3.48, EAST);
  for (const y of [1.5, 1.83, 2.16, 2.49, 2.82]) strip('tsuiji', '#ffedd5', -.015, y, -.015, y + .085, EAST);
  strip('wall', '#513c32', -.065, 3.11, -.065, 3.52, EAST);
  strip('wall', '#322c2c', -.66, 3.31, -.66, 3.53, EAST);
  strip('roof', '#5d5d6c', -.66, 3.53, .53, 4.12, [-.444, .896, 0]);
  strip('roof', '#424052', .53, 4.12, 1.74, 3.53, [.438, .899, 0]);
  strip('roof', '#393740', .4, 4.03, .4, 4.24, EAST);
}

/** Low stone balustrades and pairs of lanterns at the two crossings. */
function bridge(b: CityMeshBuilder, half: number): void {
  for (const x of [-half, half]) {
    b.tint('#ada498').box('granite', x - .18, x + .18, 0, .47, -7.47, .29);
    for (const y of [.62, 1]) b.tint('#cabfac').box('granite', x - .12, x + .12, y, y + .14, -7.41, .21, '');
    for (const z of [-7.35, -4.93, -2.51, -.09])
      b.tint('#c5b9ab').box('granite', x - .21, x + .21, .4, 1.35, z - .21, z + .21);
    b.tint('#948a7c').box('granite', x - .77, x + .77, .15, .43, -9.61, -8.07);
  }
}

/** The circular basin and bronze lotus on the old island, dating to 1914. */
function fountain(b: CityMeshBuilder): void {
  b.tint('#918579').cylinder('granite', 0, -.16, 0, 4.35, .47, 24);
  b.tint('#cabca5').cylinder('granite', 0, .31, 0, 4.05, .21, 24);
  b.tint('#efefff').cylinder('water', 0, .52, 0, 3.69, .025, 24);
  b.tint('#615e52').cylinder('stone', 0, .54, 0, .97, .35, 10);
  b.tint('#4a6761').cylinder('metal', 0, .89, 0, .22, 1.21, 10);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, cos = Math.cos(a), sin = Math.sin(a);
    const p = (r: number, y: number, x = 0): Vec3 => [cos * r - sin * x, y, r * sin + x * cos];
    const petal = [p(.16, 1.36), p(.65, 1.97, .23), p(1.1, 2.38 + .14 * (i % 2)), p(.65, 1.97, -.23)];
    b.tint(i % 2 ? '#598678' : '#8ca395').face('metal', petal, [cos * .75, -.66, sin * .75]);
    b.tint('#acc7aa').face('metal', petal, [-cos * .75, .66, -sin * .75]);
    for (let j = 0; j < 7; j++) {
      const jet = (t: number, offset: number) => p(.5 + 2.92 * t, 2.16 + 3.4 * t - 5.02 * t * t, offset);
      const u = j / 7, v = (j + 1) / 7;
      b.colour.setRGB(.065, .093, .145);
      b.face('lamp', [jet(u, -.031), jet(v, -.031), jet(v, .031), jet(u, .031)], UP);
    }
  }
}

/** Period high-window coaches in the lay-by, with luggage lockers and a rooftop air conditioner. */
function coach(b: CityMeshBuilder, band: string): void {
  b.tint('#322f30').flat('ground', -5.31, 5.31, -1.39, 1.39, .06);
  b.tint('#e5d8b9').box('wall', -5.49, 5.49, .51, 3.06, -1.23, 1.23);
  b.tint(band).box('metal', -5.51, 5.51, .84, 1.29, -1.25, 1.25);
  b.tint('#9f4630').front('wall', -5.48, 5.48, 1.34, 1.48, -1.25);
  b.tint('#bdb8ac').box('metal', -2.1, 1.84, 3.06, 3.35, -.94, .94);
  for (const x of [-5.52, 5.52]) {
    b.tint('#2c3c46').side('metal', x, -1.13, 1.13, 1.54, 2.91, x > 0 ? 1 : -1);
    b.tint('#929192').box('metal', x - .08, x + .08, .43, .61, -1.24, 1.24);
  }
  for (let i = 0; i < 8; i++) {
    const x = -5.39 + i * 1.35;
    b.tint('#26313c').front('metal', x, x + 1.27, 1.54, 2.9, -1.265);
    b.tint('#54606a').front('metal', x + .05, x + 1.22, 1.91, 2.8, -1.28);
    if (i >= 2 && i < 6) b.tint('#6e6056').front('metal', x, x + .03, .53, .85, -1.258);
  }
  for (const x of [-3.6, 3.12]) for (const r of [.53, .29]) {
    for (let i = 0; i < 12; i++) {
      const point = (j: number): Vec3 => [x + r * Math.cos(j * Math.PI / 6), .53 + r * Math.sin(j * Math.PI / 6), -1.36 + (r - .29) * .2];
      b.tint(r > .3 ? '#252329' : '#a7a09b').face('metal', [[x, .53, point(0)[2]], point(i), point(i + 1)], [0, 0, -1]);
    }
  }
}

export function higashiFrontage(b: CityMeshBuilder, layout: PeriodCityLayout, gate: PeriodLandmark, from: number, to: number,
  lantern: (b: CityMeshBuilder, scale: number) => void): void {
  const course = layout.course, centre = landmarkFootprint(course, gate);
  const row = (p: number): Row => {
    const pose = poseAt(course, p), dx = Math.cos(pose.heading), dz = -Math.sin(pose.heading);
    const k = Math.min(1, (p - HIGASHI.start) / 27, (HIGASHI.end - p) / 27);
    const end = pose.x + dx * (pose.width + 4.8);
    const z = pose.z + dz * (pose.width + 4.8 - k * 3.13);
    return { edge: pose.x + (pose.width + 1.65 - dz * (z - pose.z)) / dx, z,
      y: pose.y, wall: end + (centre.x - 7 - end) * k };
  };
  const splits = [AMIDA - 5, AMIDA - 3.45, AMIDA + 3.45, AMIDA + 5, -14, -10.5, -8.5, 8.5, 10.5, 14];
  let a = row(from);
  for (let p = from; p < to;) {
    p = Math.min(to, p + 4);
    const c = row(p);
    for (const d of splits) {
      const z = centre.z + d;
      if (z <= a.z || z >= c.z) continue;
      const t = (z - a.z) / (c.z - a.z);
      const mid = { z, y: a.y + t * (c.y - a.y), edge: a.edge + t * (c.edge - a.edge), wall: a.wall + t * (c.wall - a.wall) };
      paving(b, a, mid, centre.z);
      a = mid;
    }
    paving(b, a, c, centre.z);
    a = c;
  }
  const here = (p: number) => from <= p && p < to;
  for (const p of [455, gate.p]) if (here(p)) {
    const main = p === gate.p, half = main ? 8.5 : 3.45, r = row(p), z = centre.z + (main ? 0 : AMIDA);
    b.frame(r.wall, r.y, z, Math.PI / 2);
    bridge(b, half);
    if (!main) higashiAmidaGate(b);
    for (const side of [-1, 1]) {
      b.frame(r.wall - 8.84, r.y + .43, z + half * side, Math.PI / 2);
      lantern(b, main ? 1.36 : 1.06);
      b.frame(r.wall, r.y, z + (main ? 13.9 : 4.9) * side, Math.PI / 2);
      const end = Math.ceil(r.edge - r.wall) + 2;
      b.tint('#c7bdb0').box('granite', -.16, .16, .09, .33, end, -26);
      for (let j = -27; j > end; j -= 3) {
        b.tint('#aba39d').box('granite', -.17, .17, .22, .91, j - .17, j + .17);
        b.tint('#675b4c').box('metal', -.18, .18, .91, .98, j - .18, j + .18);
      }
    }
    if (main) {
      b.frame(r.wall - 38, r.y + .17, z, Math.PI / 2);
      fountain(b);
    }
  }
  for (const p of [492, 598]) if (here(p)) {
    const r = row(p);
    b.frame(r.wall - 15.08, r.y + .11, r.z, Math.PI / 2);
    coach(b, p === 492 ? '#35495f' : '#90533f');
  }
  for (let p = 364; p < HIGASHI.end - 16; p += 8) if (here(p)) {
    const r = row(p), d = r.z - centre.z, rng = seeded(hashInts(1911, p)), summer = course.storySummer;
    const space = r.wall - 26 - r.edge;
    b.frame(r.wall, r.y, r.z, Math.PI / 2);
    if (space > 0 && Math.abs(d) > 16 && Math.abs(d - AMIDA) > 6) {
      b.tint('#8e8578').box('granite', -.12, .12, .14, .88, -7.22, -6.84);
      if ((p - 364) % 32 === 0) {
        b.tint('#6d6457').cylinder('metal', 0, .2, -12, .095, 4.31, 6);
        b.tint('#5f533d').cylinder('metal', 0, 4.48, -12, .36, .13, 8);
        b.colour.setRGB(.95, .512, .186);
        b.cylinder('lamp', 0, 4.61, -12, .28, .44, 8);
        b.tint('#413c36').cylinder('metal', 0, 5.05, -12, .38, .12, 8);
      }
    }
    const tree = (z: number, y: number, scale: number, pine: boolean) => {
      const turn = rng() * 6.28, seed = Math.floor(rng() * 1000), green = rng();
      if (pine) b.plant(FLORA_KIND.pine, 0, y, z, turn, scale, .115, .261, .09, seed);
      else b.plant(FLORA_KIND.maple, 0, y, z, turn, scale, summer ? .15 : .94, summer ? .41 : .12 + green * .44, .04, seed);
    };
    if (Math.abs(d) > 25 && Math.abs(d - AMIDA) > 12 && rng() < .63)
      tree(5 + rng() * 6, .1, 1.24 + rng() * .62, rng() < .72);
    if (space < 5 || Math.abs(d) < 18 || Math.abs(d - AMIDA) < 10) continue;
    if ((p - 364) % 16 === 0) tree(-26 - space * (.3 + .38 * rng()), .17, 1.3 + .5 * rng(), rng() < .27);
    for (let i = 0; i < 3; i++) {
      b.plant(FLORA_KIND.bush, i * 1.37 - 1.37, .17, -26 - space * (.55 + .14 * rng()), rng() * 6.28,
        .66 + .41 * rng(), .19, .32, .095, Math.floor(rng() * 1000));
    }
  }
  b.frame(0, 0, 0, 0);
}
