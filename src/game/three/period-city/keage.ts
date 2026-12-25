import { FLORA_KIND } from './flora';
import { WALL_PATTERN, type CityMeshBuilder, type CityMaterialKey, type Vec3 } from './geometry';
import { KEAGE_BACK, KEAGE_EDGE as EDGE, KEAGE_PASSAGE, keageApproach, keageFootprint, poseAt, seeded, type PeriodCityLayout } from './layout';

/**
 * The visible middle of the boat incline. Kyoto City records two restored tracks
 * and a 30-koku boat on a carriage in 1977 (world/research/routes/kyoto-1986.md).
 * https://www2.city.kyoto.lg.jp/somu/rekishi/fm/nenpyou/htmlsheet/toshi27.html
 * Gauge follows the 2.54 m figure in https://rail.hobidas.com/feature/534034/
 * The slope is the mean fall over 582 m. The wall, planting and display position
 * are estimates fitted to the connector. Local +Z runs downhill, +X faces traffic.
 */
const FALL = 36 / 582, TRACK = 1.95, HALF_GAUGE = 1.27;
const grade = (z: number) => -z * FALL;

/** Three exposed faces of a member on the grade. */
function beam(b: CityMeshBuilder, key: CityMaterialKey, x0: number, x1: number, z0: number, z1: number, low: number, high: number, opening?: number) {
  const p = (x: number, y: number, z: number): Vec3 => [x, grade(z) + y, z];
  b.face(key, [p(x0, high, z0), p(x1, high, z0), p(x1, high, z1), p(x0, high, z1)], [0, .998, FALL]);
  const side = (x: number, a: number, c: number) => {
    if (a < c) b.face(key, [p(x, low, a), p(x, low, c), p(x, high, c), p(x, high, a)], [x === x0 ? -1 : 1, 0, 0]);
  };
  side(x0, z0, z1);
  if (opening === undefined) side(x1, z0, z1);
  else {
    side(x1, z0, Math.min(z1, opening - 2.2));
    side(x1, Math.max(z0, opening + 2.2), z1);
  }
}

/** Brick portal of the Nejiri Manpo pedestrian passage opposite the power station.
 * https://japan-heritage.bunka.go.jp/ja/culturalproperties/result/5145/ */
function portal(b: CityMeshBuilder, z: number, bottom: number, end: number) {
  const x = EDGE + .02, y = bottom + 1.75, back = KEAGE_BACK;
  b.tint('#797461').face('stone', [[EDGE, y + 2.1, z - 2.2], [EDGE, y + 2.1, z + 2.2],
    [EDGE, grade(z + 2.2), z + 2.2], [EDGE, grade(z - 2.2), z - 2.2]], [1, 0, 0]);
  b.tint('#151313').side('wall', back, z - 1.46, z + 1.46, bottom - .3, y, 1);
  // Paving continues under the arch. A stone border separates the slabs
  // from the grasses and the threshold darkens into the brick passage.
  b.tint('#67605c').box('stone', back, end, bottom - .5, bottom, z - 1.48, z + 1.48);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    const step = (end - x) / 5, a = x + i * step, c = z - 1.4 + j * .93;
    b.tint((i + j) % 2 ? '#aaa18e' : '#948e7e').flat('wall', a + .012, a + step - .012, c, c + .91, bottom + .014);
  }
  b.pattern = WALL_PATTERN.brick;
  for (const d of [-1, 1]) {
    const mid = z + d * 1.83;
    b.tint('#a99b86').box('stone', x + .4, end, bottom - .31, bottom + .1, z + 1.5 * d - .1, z + 1.5 * d + .1);
    b.tint('#633f32').front('wall', back, EDGE, bottom, y, z + d * 1.45, d === 1 ? -1 : 1);
    b.tint('#925646').box('wall', EDGE, x + .4, bottom - .4, y, mid - .38, mid + .38);
    b.tint('#bcab8b').box('stone', EDGE, x + .45, y - .14, y, mid - .43, mid + .43);
  }
  b.pattern = WALL_PATTERN.plain;
  const arch = (i: number, r: number, depth = .4): Vec3 =>
    [x + depth, y + r * Math.sin(i * Math.PI / 17), z + r * Math.cos(i * Math.PI / 17)];
  for (let i = 0; i < 17; i++) {
    const a = i * Math.PI / 17;
    b.tint('#151313').face('wall', [[back, y, z], arch(i, 1.46, back - x), arch(i + 1, 1.46, back - x)], [1, 0, 0]);
    b.tint('#4b2d26').face('wall', [arch(i, 1.45), arch(i + 1, 1.45), arch(i + 1, 1.45, back - x), arch(i, 1.45, back - x)],
      [0, -Math.sin(a), -Math.cos(a)]);
    b.tint(i === 8 ? '#c2b69e' : i % 2 ? '#ac6750' : '#8b4939');
    b.face('wall', [arch(i, 1.45), arch(i + 1, 1.45), arch(i + 1, 2.17), arch(i, 2.17)], [1, 0, 0]);
    b.face('stone', [arch(i, 2.17), arch(i + 1, 2.17), arch(i + 1, 2.17, 0), arch(i, 2.17, 0)], [0, Math.sin(a), Math.cos(a)]);
  }
  b.pattern = WALL_PATTERN.brick;
  for (const d of [-1, 1]) for (let i = 0; i < 8; i++) {
    const t = i * Math.PI / 16, u = (i + 1) * Math.PI / 16;
    const p = (a: number, top: boolean): Vec3 => [x + .28, y + (top ? 2.18 : 2.05 * Math.sin(a)), z + d * 2.21 * Math.cos(a)];
    b.tint('#754134').face('wall', [p(t, false), p(u, false), p(u, true), p(t, true)], [1, 0, 0]);
  }
  b.pattern = WALL_PATTERN.plain;
  b.tint('#b4a58e').box('stone', EDGE, x + .44, y + 2.16, y + 2.36, z - 2.4, z + 2.4);
}

/** The wheels follow the grade under a level iron cradle. Planked sides flare
 * outwards and rise to the two ends of the shallow canal boat. */
function boat(b: CityMeshBuilder, z: number) {
  const deck = grade(z) + 1.42;
  const hull = (side: number, i: number, h: number): Vec3 => [TRACK + side * (.81 + h * .43) * (1 - .84 * (i / 4) ** 4),
    deck + h + .52 * (i / 4) ** 4, z + i * (1.64 + .18 * h)];
  for (const side of [-1, 1]) {
    const x = TRACK + side * HALF_GAUGE;
    b.tint('#333332');
    beam(b, 'metal', x - .09, x + .09, z - 5.9, z + 5.9, .63, .78);
    b.box('metal', x - .12, x + .12, deck - .15, deck, z - 5.9, z + 5.9, '');
    for (let i = -5; i <= 5; i += 2) {
      const w = z + i;
      b.tint('#413b35').box('metal', x - .07, x + .07, grade(w) + .67, deck - .1, w - .07, w + .07);
      if (Math.abs(i) !== 5) continue;
      const wheel = (j: number, r: number, dx: number): Vec3 =>
        [x + dx, grade(w) + .49 + r * Math.sin(j * Math.PI / 6), w + r * Math.cos(j * Math.PI / 6)];
      for (let j = 0; j < 12; j++) {
        b.tint('#2e2a29').face('metal', [wheel(j, .3, .1), wheel(j + 1, .3, .1), wheel(j + 1, .3, -.1), wheel(j, .3, -.1)],
          [0, Math.sin(j * Math.PI / 6), Math.cos(j * Math.PI / 6)]);
        b.tint('#5b534a').face('metal', [wheel(0, 0, .1), wheel(j, .3, .1), wheel(j + 1, .3, .1)], [1, 0, 0]);
      }
    }
    for (let i = -4; i < 4; i++) {
      for (const [lo, hi, tint] of [[0, .36, '#795038'], [.36, .66, '#a37045'], [.66, .91, '#ba8956'], [.91, 1, '#543c2e']] as const) {
        const face = [hull(side, i, lo), hull(side, i, hi), hull(side, i + 1, hi), hull(side, i + 1, lo)];
        b.tint(tint).face('wall', face, [side * .92, -.39, 0]);
        b.tint('#684834').face('wall', face, [-side * .92, .39, 0]);
      }
    }
    const end = side * 4;
    b.tint('#64422c').face('wall', [hull(-1, end, 0), hull(1, end, 0), hull(1, end, 1), hull(-1, end, 1)], [0, -.58, side * .81]);
  }
  for (let i = -4; i < 4; i++) b.tint('#724d35').face('wall',
    [hull(-1, i, 0), hull(-1, i + 1, 0), hull(1, i + 1, 0), hull(1, i, 0)], [0, 1, 0]);
  for (let i = -5; i <= 5; i += 2) {
    b.tint('#443d38').box('metal', TRACK - 1.3, TRACK + 1.3, deck - .13, deck, z + i - .1, z + i + .1, '');
    b.tint('#bc935f').box('wall', TRACK - .95, TRACK + .95, deck + .71, deck + .8, z + i - .13, z + i + .13);
  }
}

/** Bare spreading branches in late November. In the summer story, clusters of
 * green leaves grow at those same forks. */
function cherry(b: CityMeshBuilder, x: number, z: number, summer: boolean) {
  const random = seeded(Math.floor(z * 107) + (x < 0 ? 7 : 0)), y = grade(z);
  const branch = (a: Vec3, c: Vec3, r0: number, r1: number) => {
    const corner = (p: Vec3, r: number, angle: number): Vec3 => [p[0] + r * Math.cos(angle), p[1], p[2] + r * Math.sin(angle)];
    for (let i = 0; i < 4; i++) {
      const t = i * Math.PI / 2, u = t + Math.PI / 2;
      b.tint(i === 0 ? '#675043' : '#493833').face('wall',
        [corner(a, r0, t), corner(c, r1, t), corner(c, r1, u), corner(a, r0, u)], [Math.cos(t + .785), 0, Math.sin(t + .785)]);
    }
  };
  const scale = .78 + random() * .46, turn = random() * 6.28;
  const knee: Vec3 = [x + random() * .43 - .21, y + .95 * scale, z + random() * .6 - .3];
  const fork: Vec3 = [x + random() * .83 - .41, y + 1.55 * scale + random() * .85, z + random() * 1.1 - .55];
  branch([x, y - .05, z], knee, .34 * scale, .255 * scale);
  branch(knee, fork, .26 * scale, .2 * scale);
  for (let i = 0; i < 6; i++) {
    const angle = turn + i * 2.4 + random(), r = .75 + random() * 1.19;
    const joint: Vec3 = [x + r * Math.cos(angle), fork[1] + scale * (.7 + random() * 1.52), z + r * Math.sin(angle)];
    const elbow: Vec3 = [(fork[0] + joint[0]) / 2 + random() * .5 - .25,
      fork[1] + (joint[1] - fork[1]) * (.27 + random() * .43), (fork[2] + joint[2]) / 2 + random() * .64 - .32];
    branch(fork, elbow, .14 * scale, .11 * scale);
    branch(elbow, joint, .11 * scale, .074);
    for (const dir of [-1, 1]) {
      const a = angle + dir * (.48 + random() * .45);
      const tip: Vec3 = [joint[0] + 1.15 * Math.cos(a), joint[1] + scale * (.62 + random() * 1.24), joint[2] + 1.15 * Math.sin(a)];
      branch(joint, tip, .078, .032);
      for (const d of [-1, 1]) branch(tip, [tip[0] + .58 * Math.cos(a + d), tip[1] + random() + .41, tip[2] + .67 * Math.sin(a + d)], .035, .009);
      if (summer) b.plant(FLORA_KIND.bush, tip[0], tip[1] - .7, tip[2], a, 1.87, .18, .4 + i * .021, .09, i);
    }
  }
}

export function keageIncline(b: CityMeshBuilder, layout: PeriodCityLayout, g: { from: number; to: number }, from: number, to: number) {
  const { course } = layout, f = keageFootprint(course, g.from, g.to);
  const base = poseAt(course, g.to).y + .02, mid = (g.from + g.to) / 2;
  const lo = Math.max(from, g.from) - mid, hi = Math.min(to, g.to) - mid;
  b.frame(f.x, base + f.halfZ * FALL, f.z, f.yaw);
  b.tint('#797461');
  const walk = keageApproach(course, f);
  beam(b, 'stone', -EDGE, EDGE, lo, hi, -10, 0, walk.z);
  b.tint('#968979');
  beam(b, 'ground', -3.82, 3.82, lo, hi, 0, .025);
  for (const side of [-1, 1]) {
    b.tint('#a29a87');
    beam(b, 'stone', side * 4.97 - .17, side * 4.97 + .17, lo, hi, -.17, .1);
    for (const rail of [-1, 1]) {
      const x = side * TRACK + rail * HALF_GAUGE;
      b.tint('#694634');
      beam(b, 'metal', x - .05, x + .05, lo, hi, .08, .16);
      b.tint('#99928a');
      beam(b, 'metal', x - .064, x + .064, lo, hi, .16, .19);
    }
    for (let z = Math.ceil(lo); z < hi; z++) {
      b.tint(z % 3 ? '#614f3e' : '#4f4136').box('wall', side * TRACK - 1.72, side * TRACK + 1.72,
        grade(z) + .01, grade(z) + .083, z - .115, z + .115);
    }
    for (let row = -117 + side * 2; row < f.halfZ - 2; row += 9) {
      const z = row + seeded(row * 89)() * 2 - 1;
      if (z < lo || z >= hi || (side > 0 && Math.abs(mid + z - 5364) < 10)) continue;
      cherry(b, side * 4.31, z, !!course.storySummer || !layout.street.autumn);
    }
  }
  if (from <= KEAGE_PASSAGE && to > KEAGE_PASSAGE) portal(b, walk.z, walk.y - base - f.halfZ * FALL, walk.end);
  if (from <= 5364 && to > 5364) boat(b, 5364 - mid);
  b.frame(0, 0, 0, 0);
}
