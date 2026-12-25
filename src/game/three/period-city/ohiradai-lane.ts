import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';
import { poseAt, seeded, type PeriodCityLayout } from './layout';
import { CURVE_ANCHOR, CURVE_DRIVE, CURVE_HALF, LODGE, laneX } from './ohiradai-curve-plan';
import { face, rock } from './valley-bank';

type Slice = readonly [Vec3, Vec3];
const timber = '#503a30', eaves = '#6c4836', copper = '#678985';

/** The pair of green roofs below the turn appear on the 1970s and
 * 1980s photographs. Keep the entrance anonymous. The present lodge
 * name dates from 2021 and the two wings' old elevations are uncertain. */
function lodge(b: CityMeshBuilder) {
  const rand = seeded(1975);
  const { window, shoji } = b;
  b.shoji = true;
  b.tint('#6f6357').box('stone', -9.2, 9.2, -8, -.07, -20, 16);
  b.tint('#a29983').flat('ground', -9.2, 9.2, -20, -12, -.04);
  for (const [x0, x1, start, end] of [[-8.2, -1.6, -10, 13], [-1.6, 8.2, -15, 15]] as const) {
    const h = start === -10 ? 6.23 : 6.7;
    b.tint('#977e60').box('stone', x0, x1, -.14, .12, start, end);
    b.tint('#ecdebe').box('wall', x0, x1, .12, h, start, end);
    // Sheet-metal hips with a narrow capped ridge along the long axis.
    const m = (x1 + x0) / 2, rise = (x1 - x0) * .19;
    const near: Vec3 = [m, h + rise, start + 3], far: Vec3 = [m, h + rise, end - 3];
    const a: Vec3 = [x0 - .68, h, start - .74], c: Vec3 = [x1 + .68, h, start - .74];
    const d: Vec3 = [x1 + .68, h, end + .74], e: Vec3 = [x0 - .68, h, end + .74];
    b.tint(eaves).box('wall', a[0], c[0], h - .21, h, a[2], d[2]);
    b.tint(copper);
    face(b, 'roof', [a, c, near]);
    face(b, 'roof', [a, near, far, e]);
    face(b, 'roof', [c, d, far, near]);
    face(b, 'roof', [d, e, far]);
    b.box('metal', m - .14, m + .14, h + rise - .09, h + rise + .13, near[2], far[2]);

    const bays = Math.round((x1 - x0) / 1.85), width = (x1 - x0 - .5) / bays;
    for (const y of [.19, 3.32]) {
      for (let i = 0; i < bays; i++) {
        const x = x0 + .25 + i * width, z = start - .05;
        const entrance = y < 1 && start === -15;
        const hue = rand();
        b.window = [hue, entrance ? WINDOW_KIND.lobby : hue < .72 ? WINDOW_KIND.home : WINDOW_KIND.dark];
        b.tint('#e6cfab').front('glass', x, x + width - .09, entrance ? y : y + .53, y + 2.45, z);
        b.tint(timber).front('wall', x - .076, x + .02, y, y + 2.77, z - .05);
        b.front('wall', x + width / 2 - .035, x + width / 2 + .035, y, y + 2.45, z - .05);
        b.front('wall', x, x + width, y + 2, y + 2.07, z - .05);
      }
      const side = start === -10 ? -1 : 1, edge = side === 1 ? x1 : x0;
      for (let z = start + .54; z < end - 2; z += 2.25) {
        const hue = rand();
        b.window = [hue, hue < .7 ? WINDOW_KIND.home : WINDOW_KIND.dark];
        b.tint('#f5e2b9').side('glass', edge + .04 * side, z, z + 1.84, y + .66, y + 2.28, side);
        b.tint(timber).side('wall', edge + .09 * side, z + .89, z + .96, y + .66, y + 2.28, side);
      }
    }
    b.tint(eaves).box('wall', x0 - .33, x1 + .33, 3.01, 3.21, start - .46, end + .38);
  }
  b.tint('#9a8b7c').box('stone', -1.63, 8.22, -.17, .17, -17.12, -14.98);
  b.tint(eaves).box('wall', -1.96, 8.55, 2.95, 3.18, -18.21, -15);
  b.tint(copper).flat('roof', -1.96, 8.55, -18.21, -15, 3.2);
  for (const x of [-1.37, 7.94]) b.tint(timber).box('wall', x - .12, x + .12, -.06, 3, -17.7, -17.47);
  b.colour.setRGB(1.41, 1.01, .64);
  b.soffit(-1.16, 7.7, -17.85, -15.08, 2.95);
  b.wallLamp(2.7, 2.8, -16.51, .92, CURVE_DRIVE);
  b.window = window;
  b.shoji = shoji;
}

/** Short stone gateposts either side of the single-track entry.
 * A small warm lamp in a louvred timber case picks out the turn at night. */
function pillar(b: CityMeshBuilder, x: number, z: number) {
  b.tint('#766c61').box('stone', x - .45, x + .45, -2, .3, z - .45, z + .45);
  b.tint('#ad9f8f').box('stone', x - .33, x + .33, .3, 1.12, z - .33, z + .33);
  b.tint('#57463c').box('metal', x - .36, x + .36, 1.12, 1.2, z - .36, z + .36);
  b.colour.setRGB(2.43, 1.36, .55);
  b.box('lamp', x - .204, x + .204, 1.2, 1.75, z - .204, z + .204);
  b.tint(timber);
  for (const y of [1.31, 1.61, 1.75]) b.box('metal', x - .24, x + .24, y, y + .033, z - .24, z + .24);
  for (const dx of [-.205, .205]) for (const dz of [-.205, .205])
    b.box('metal', x + dx - .034, x + dx + .034, 1.2, 1.8, z + dz - .034, z + dz + .034);
  b.tint('#6e776e').box('roof', x - .37, x + .37, 1.78, 1.89, z - .37, z + .37);
  b.beacon(x, 1.48, z, 2.2, 1.45, .84, .74);
  b.wallLamp(x, 1.43, z, .79, CURVE_DRIVE);
}

export function ohiradaiLane(b: CityMeshBuilder, layout: PeriodCityLayout) {
  const at = poseAt(layout.course, CURVE_ANCHOR), c = Math.cos(at.heading), s = Math.sin(at.heading);
  b.frame(at.x, at.y, at.z, at.heading);
  // Meet the tapered pavement of the main road, accounting for both
  // the change of heading across the driveway and the uphill kerb.
  const lip = (u: number, depth: number): Vec3 => {
    const a = poseAt(layout.course, CURVE_DRIVE + u), off = a.width + depth;
    const dx = a.x - at.x - Math.cos(a.heading) * off, dz = a.z - at.z + Math.sin(a.heading) * off;
    return [dx * c - dz * s, a.y - at.y - .004, dx * s + dz * c];
  };
  for (let i = 0; i < 10; i++) {
    const a = (i / 5 - 1) * CURVE_HALF, d = ((i + 1) / 5 - 1) * CURVE_HALF;
    face(b.tint('#8c857c'), 'ground', [lip(a, .31), lip(d, .31), lip(d, 1.71), lip(a, 1.71)]);
  }
  const rows: Slice[] = [
    [lip(-CURVE_HALF, 1.71), lip(CURVE_HALF, 1.71)],
    [[-9.9, .14, 3.88], [-5.82, .31, 11.6]],
    [[-12.52, .08, 7.94], [-7.69, .16, 13.73]],
  ];
  for (const z of [15, 20, 25, 30, 35, 40, 45]) {
    const x = laneX(z), y = Math.max(-.814, .08 - (z - 15) * .032);
    rows.push([[x - 2.25, y, z], [x + 2.25, y, z]]);
  }
  const rand = seeded(4165);
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1]!, d = rows[i]!;
    face(b.tint('#918978'), 'ground', [a[0], a[1], d[1], d[0]]);
    if (i >= 5 && i % 2) {
      const side = i === 7 ? 1 : -1;
      const [x, y, z] = d[side > 0 ? 1 : 0];
      const post = x + side * .25;
      b.tint(timber).box('wall', post - .145, post + .145, y + .11, y + .73, z - .13, z + .13);
      b.colour.setRGB(1.72, 1.08, .58);
      b.box('lamp', post - .119, post + .119, y + .73, y + 1.04, z - .11, z + .11);
      b.tint('#565552').box('metal', post - .175, post + .175, y + 1.04, y + 1.12, z - .17, z + .17);
      // Broken reflections along the single-track lane, following the
      // pitched road instead of projecting through the raised borders.
      const point = (off: number, t: number): Vec3 => [x - side * off + t * .4,
        y + .021 + t * (a[0][1] - y), z - 5 * t];
      for (let j = 0; j < 23; j++) {
        const t = rand() * .95, u = rand() ** 2 * 1.52, w = .03 + rand() * .38;
        b.colour.setRGB(.46, .24, .081).multiplyScalar((1 - t) ** 2 / (1 + u * u * 2));
        face(b, 'lamp', [point(u, t), point(u + w, t), point(u + w * .73, t + .013), point(u, t + .009)]);
      }
    }
    for (const k of [0, 1] as const) {
      const side = k ? 1 : -1;
      const p = (row: Slice, r: number, h: number): Vec3 => {
        const [x, y, z] = row[k], [u, , v] = row[k ? 0 : 1];
        const off = r / Math.hypot(x - u, z - v);
        return [x + (x - u) * off, y + h, z + (z - v) * off];
      };
      face(b.tint('#8b7d6d'), 'stone', [p(a, .06, -3), p(d, .06, -3), p(d, .06, .14), p(a, .06, .14)], [-side, 0, 0]);
      face(b.tint('#aea492'), 'stone', [p(a, 0, .14), p(d, 0, .14), p(d, .46, .14), p(a, .46, .14)]);
      face(b.tint('#736c5e'), 'stone', [p(a, .46, -3), p(d, .46, -3), p(d, .46, .14), p(a, .46, .14)], [side, 0, 0]);
      if (i < 2 || i > 7) continue;
      const [x, y, z] = p(d, 1.32, -.16);
      rock(b, [x, y - .63, z], 1.09, .94, true, rand);
      b.plant(FLORA_KIND.bush, x, y - .23, z, i, 1.42 + rand() * .5, .21, .41, .14, i + k);
      if ((i + k) % 3 === 0 && i > 2)
        b.plant(FLORA_KIND.maple, x + side * 1.3, y - .92, z, i, .84, .26, .45, .18, 39 + i);
    }
  }
  // Preserve sight through the centre of the lane. Low hedging hides
  // the bases of the gateposts where the road falls away on the outside.
  for (const [x, z] of [[-9.96, 2.52], [-10.81, 1.86], [-10.97, 2.94], [-4.23, 13.88], [-3.49, 13.15], [-5.77, 15.3]] as const)
    b.plant(FLORA_KIND.bush, x, -.59, z, z, 1.44 + rand() * .66, .18, .37, .11, x);
  pillar(b, -8.65, 2.69);
  pillar(b, -4.37, 12.18);
  b.frame(at.x + LODGE.x * c + LODGE.z * s, at.y + LODGE.level,
    at.z - LODGE.x * s + LODGE.z * c, at.heading + LODGE.yaw);
  lodge(b);
  b.frame(0, 0, 0, 0);
}
