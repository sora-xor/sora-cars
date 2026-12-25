import { tozanCoach } from './deyama';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';
import { hydrangea } from './hakone-verge';
import { poseAt, seeded, type PeriodCityCourse, type PeriodCityPose } from './layout';
import { MIYA, PLATFORM, stationLane } from './miyanoshita-plan';
import { shopPools } from './shop-light';
import { siteBoard } from './signs';
import { face } from './valley-bank';

const signs = [-1, 1] as const;
const wood = '#57392a', cream = '#e5dbc4', slate = '#535555';

/** The station stands above the downhill end of the village. A driver
 * turning in from Route 1 makes a tight right turn in this local frame,
 * passing behind the row of shops on the way up to the ticket hall. */
function ramp(b: CityMeshBuilder, course: PeriodCityCourse, at: PeriodCityPose) {
  const cuts: ((side: number, more?: number, lift?: number) => Vec3)[] = [];
  const c = Math.cos(at.heading), s = Math.sin(at.heading);
  cuts.push((side, more = 0, lift = 0) => {
    const a = poseAt(course, MIYA + side * (3.5 + more)), d = a.width + .36;
    const x = a.x + d * Math.cos(a.heading) - at.x, z = a.z - d * Math.sin(a.heading) - at.z;
    return [c * x - s * z, a.y - at.y + .009 + lift, s * x + c * z];
  });
  for (let i = 0; i <= 8; i++) {
    const t = i * Math.PI / 16, u = Math.sin(t), v = Math.cos(t);
    cuts.push((side, more = 0, lift = 0) => {
      const r = 6 + side * (2.7 - .05 * i + more);
      return [8 + u * r, .14 + .056 * i + lift, -6 + v * r];
    });
  }
  for (const z of [-11, -20, -30, -38, -48, -60, -75, -88, -100, -109.5, -113.7, -118, -126, -132]) {
    const { x, y } = stationLane(z);
    cuts.push((side, more = 0, lift = 0) => [x + side * (2.3 + more), y + lift, z]);
  }
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1]!, d = cuts[i]!;
    face(b.tint('#69686a'), 'ground', [a(-1), d(-1), d(1), a(1)]);
    if (shopPools.value) {
      // Map a single wash round the elbow. Restarting the falloff on
      // each segment painted radial dark seams across the entry.
      b.print = [i < 10 ? (i - 1) / 9 : .25, 0, i < 10 ? i / 9 : .75, 1];
      b.colour.setRGB(i <= 10 ? 1.3 : .78, .12, 2.63);
      face(b, 'pool', [a(1, 0, .025), d(1, 0, .025), d(-1, 0, .025), a(-1, 0, .025)]);
    }
    for (const side of signs) {
      const p = (v = 0, h = 0) => a(side, v, h), q = (v = 0, h = 0) => d(side, v, h);
      face(b.tint('#ada595'), 'stone', [p(), q(), q(.42, .06), p(.42, .06)]);
      face(b.tint('#d5ccb9'), 'floodlit', [p(-.23, .012), p(-.15, .012), q(-.15, .012), q(-.23, .012)]);
      face(b.tint('#918572'), 'granite', [p(.42, .06), q(.42, .06), q(.42, -26), p(.42, -26)], [side, 0, 0]);
      if (i < 10 || side === 1 || i >= cuts.length - 2) continue;
      const [x, y, z] = p(.23);
      if (z === -109.5) continue;
      b.tint('#b3a797').cylinder('metal', x, y, z, .05, .85, 6);
      face(b.tint('#d3c3a6'), 'metal', [p(.23, .77), q(.23, .77), q(.23, .85), p(.23, .85)], [-1, 0, 0]);
    }
  }
  // The raised outer bank and a low railing wrap round the turn.
  // Keep the bases of the stones and the plants on the same ledge.
  const rand = seeded(436);
  for (let i = 2; i <= 9; i++) {
    const a = cuts[i - 1]!, d = cuts[i]!;
    const height = (k: number) => .48 + .12 * k;
    const edge = (k: number) => cuts[k]!(1, .65, height(k));
    const left = edge(i - 1), right = edge(i);
    const normal: Vec3 = [-Math.sin(i * .17), 0, -Math.cos(i * .17)];
    face(b.tint('#b49977'), 'floodlit', [a(1, .5, -.47), d(1, .5, -.47), right, left], normal);
    face(b.tint('#807e53'), 'ground', [left, right, d(1, 4.6, height(i)), a(1, 4.6, height(i - 1))]);
    for (const h of [0, .68]) face(b.tint('#645044'), 'metal',
      [a(1, .74, height(i - 1) + h), d(1, .74, height(i) + h),
        d(1, .74, height(i) + h + .07), a(1, .74, height(i - 1) + h + .07)], normal);
    const [x, y, z] = d(1, .74, height(i));
    b.tint(wood).box('metal', x - .067, x + .067, y - .12, y + .83, z - .067, z + .067);
    if (i === 4 || i === 8) {
      b.colour.setRGB(1.86, 1.22, .57);
      b.box('lamp', x - .16, x + .16, y + .82, y + 1.34, z - .16, z + .16);
      b.tint(wood).box('metal', x - .23, x + .23, y + 1.34, y + 1.46, z - .23, z + .23);
      b.wallLamp(x, y + .94, z, .83, MIYA + z);
    }
    if (i > 2) hydrangea(b, d(1, 1.51, height(i) - .19), 1, 2, 748 + i);
    if (i === 6 || i === 9) {
      const root = d(1, 3.75, height(i) - .25);
      b.plant(FLORA_KIND.maple, ...root, rand() * 6, 1, .21, .37, .13, 189 + i);
    }
  }
  // Freestanding station pointer, with a smaller board for approaching traffic.
  b.tint('#284049').box('metal', 6.04, 6.25, -.28, 4.85, 3.89, 4.11);
  b.box('metal', 5.18, 7.15, 2.86, 3.71, 3.83, 4.17, '');
  b.print = siteBoard('miyanoshita');
  b.tint('#fff6e3').front('sign', 5.24, 7.09, 2.93, 3.64, 3.81);
  b.tint('#5b4d3b').box('metal', 6.02, 6.32, 4.03, 5.11, 3.81, 8.11, '');
  b.tint('#ffecc6').side('sign', 5.99, 3.88, 8.04, 4.1, 5.03, -1);
  b.wallLamp(6.01, 3.5, 3.55, .93, MIYA + 4);
  if (shopPools.value) {
    b.print = [0, 0, 1, 1];
    b.colour.setRGB(.47, .28, 2.3);
    face(b, 'pool', [cuts[0]!(-1, 0, .012), cuts[0]!(1, 0, .012), cuts[1]!(1, 0, .012), cuts[1]!(-1, 0, .012)]);
  }
}

/** The station was a terminus for the access lane, with two opposing
 * platforms on the level bench. The railway crosses the contour behind it. */
function platforms(b: CityMeshBuilder, at: PeriodCityPose) {
  const base = PLATFORM - .96;
  b.tint('#746f67').box('stone', 38, 54, -2, base - .19, -138, -38);
  for (const [a, d] of [[38, 42.2], [49.8, 54]]) {
    b.tint('#887e75').box('stone', a, d, base - .2, PLATFORM, -124, -60);
    b.tint('#e7debe').flat('floodlit', a + .21, d - .21, -124, -60, PLATFORM + .02);
  }
  for (const x of [44, 48]) {
    // Bring the running rails together in the trees beyond the platform ends.
    const track = (z: number, offset: number, y: number): Vec3 => {
      const d = Math.max(0, Math.abs(z + 92) - 34);
      return [46 + (x - 46) * Math.max(0, 1 - d / 18) + offset + d * d * .008, base + y, z];
    };
    for (let z = -162; z < -22; z += 2) {
      if (x === 48 && Math.abs(z + 93) > 52) continue;
      const span = (r: number, w: number, y: number) => [
        track(z, r - w, y), track(z, r + w, y), track(z + 2, r + w, y), track(z + 2, r - w, y)];
      face(b.tint('#67564a'), 'stone', span(0, 1.7, -.12));
      for (const side of signs) face(b.tint('#a99d8c'), 'metal', span(.7175 * side, .056, 0));
      face(b.tint('#5e5648'), 'metal', span(0, .025, 4.95));
    }
  }
  for (const z of [-125, -104, -83, -62]) {
    for (const x of [41.3, 50.7]) b.tint('#878178').cylinder('stone', x, base, z, .11, 6.28, 8);
    b.tint('#4b5752').box('metal', 41.1, 50.9, base + 5.5, base + 5.77, z - .09, z + .09);
    for (const x of [44, 48]) b.box('metal', x - .04, x + .04, base + 4.95, base + 5.5, z - .04, z + .04);
  }
  // Waiting shelter on the far platform, lit name boards and a timber crossing.
  for (const z of [-111, -103, -95, -87]) {
    b.tint(wood).box('wall', 52, 52.18, PLATFORM, PLATFORM + 2.95, z, z + .16);
    b.colour.setRGB(1.27, 1.18, .89);
    b.side('lamp', 52, z + .2, z + 2.2, PLATFORM + 2.42, PLATFORM + 2.55, -1);
  }
  b.tint(slate).box('roof', 49.79, 54, PLATFORM + 2.81, PLATFORM + 3.04, -112, -84, '');
  for (const z of [-118, -84, -68]) {
    b.tint('#564d44').box('wall', 52, 52.17, PLATFORM + .91, PLATFORM + 1.92, z, z + 3.85);
    b.print = siteBoard('miyanoshita');
    b.tint('#ded6c8').side('sign', 51.98, z + .06, z + 3.79, PLATFORM + .98, PLATFORM + 1.85, -1);
  }
  for (let i = 0; i < 12; i++) b.tint(i % 2 ? '#947758' : '#886848').box('wall', 39, 53,
    base - .1, base - .015, -131 + i * .23, -130.78 + i * .23);
  const c = Math.cos(at.heading), s = Math.sin(at.heading);
  for (const end of signs) {
    const z = -89 - end * 7.14;
    b.frame(at.x + 48 * c + z * s, at.y + base, at.z - 48 * s + z * c, at.heading + Math.PI / 2);
    tozanCoach(b, end);
  }
  b.frame(at.x, at.y, at.z, at.heading);
}

function ticketHall(b: CityMeshBuilder) {
  const y = PLATFORM;
  b.tint('#898074').box('stone', 37.36, 41.6, 0, y, -133, -105);
  b.tint(cream).box('wall', 38.78, 41.46, y, y + 3.24, -125.5, -113.1);
  b.tint('#476d61').box('roof', 37.29, 41.84, y + 3.24, y + 3.48, -126.1, -107.4, '');
  for (const s of signs) {
    const x = 39.55 + s * 2.36;
    face(b.tint('#53796c'), 'roof', [[x, y + 3.46, -126.2], [39.55, y + 4.61, -124],
      [39.55, y + 4.61, -109.62], [x, y + 3.46, -107.36]]);
    face(b, 'roof', [[37.19, y + 3.46, -116.78 + s * 9.42], [41.91, y + 3.46, -116.78 + s * 9.42],
      [39.55, y + 4.61, -116.78 + s * 7.2]]);
  }
  for (let z = -125; z < -108; z += 2.8) {
    b.tint(wood).box('wall', 38.44, 38.6, y, y + 3.24, z - .092, z + .092);
    b.colour.setRGB(1.36, 1.07, .68);
    b.soffit(37.37, 39.54, z, z + 2.4, y + 3.19);
    if (z >= -114) continue;
    b.colour.setRGB(.88, .54, .22);
    b.side('lamp', 38.73, z + .12, z + 2.66, y + .75, y + 2.51, -1);
    b.tint(wood).side('wall', 38.71, z + 1.35, z + 1.43, y + .75, y + 2.51, -1);
    b.side('wall', 38.68, z, z + 2.76, y + 2, y + 2.09, -1);
  }
  for (const z of [-112.4, -110.7, -109]) b.tint('#9b815d').box('metal', 38.76, 40.7, y, y + 1, z, z + .25);
  b.tint(wood).box('wall', 37.19, 37.49, y + 2.46, y + 3.86, -113.04, -108.1);
  b.print = siteBoard('miyanoshita');
  b.tint('#fff7dc').side('sign', 37.16, -112.93, -108.21, y + 2.55, y + 3.77, -1);
  b.wallLamp(37.27, y + 2.8, -111, .9, MIYA - 111);
}

/** A former Naraya staff residence on the valley side of the ramp.
 * Each floor opens on a wooden gallery, looking out over the road. */
function residence(b: CityMeshBuilder, rand: () => number) {
  const top = PLATFORM + 5.91;
  b.tint('#837865').box('stone', 18, 26, -4, PLATFORM - 8, -118, -97);
  b.tint('#caa67c').box('wall', 18, 26, PLATFORM - 8, top, -118, -97);
  for (const s of signs) {
    const x = 22 + s * 5.26;
    face(b.tint('#565c59'), 'roof', [[x, top, -118.91], [22, top + 2, -118.91], [22, top + 2, -96.09], [x, top, -96.09]]);
    const z = s === 1 ? -97 : -118;
    face(b.tint(wood), 'wall', [[18, top, z], [26, top, z], [22, top + 2, z]], [0, 0, s]);
  }
  for (let floor = -2; floor < 2; floor++) {
    const y = PLATFORM + floor * 2.88;
    b.tint(wood).box('wall', 16.9, 18.12, y - .12, y, -118, -97);
    for (let i = 0; i < 8; i++) {
      const z = -117.78 + i * 2.59;
      b.window = [rand(), i === 3 && floor === 0 ? WINDOW_KIND.lobby : WINDOW_KIND.home];
      b.tint('#f9dba4').side('glass', 17.94, z, z + 2.36, y + .32, y + 2.32, -1);
      b.tint(wood).box('wall', 17.1, 17.24, y, y + 2.9, z - .14, z);
      b.side('wall', 17.87, z + 1.15, z + 1.23, y + .32, y + 2.32, -1);
      for (const h of [.3, .91]) b.side('wall', 17, z - .2, z + 2.47, y + h, y + h + .09, -1);
      if (rand() < .23) {
        b.colour.setRGB(.42, .21, .063);
        b.side('lamp', 17.88, z, z + 2.36, y + 1.86, y + 2.32, -1);
      }
    }
    for (const x of [18.7, 22.46]) {
      b.window = [rand(), WINDOW_KIND.home];
      b.tint(cream).front('glass', x, x + 2.87, y + .79, y + 2.45, -118.05);
      b.tint(wood).front('wall', x + 1.39, x + 1.48, y + .79, y + 2.45, -118.08);
    }
  }
  const link = (z: number): Vec3 => {
    const lane = stationLane(z);
    return [lane.x - 2.46, lane.y + .069, z];
  };
  face(b.tint('#957053'), 'wall', [[26, PLATFORM, -113.7], link(-113.7), link(-109.5), [26, PLATFORM, -109.5]]);
  b.tint('#cfb183').side('wall', 26.04, -113.62, -109.76, PLATFORM, PLATFORM + 2.59, 1);
}

function laneGarden(b: CityMeshBuilder, rand: () => number) {
  for (let z = -116; z <= -8; z += 3) {
    const { x, y } = stationLane(z);
    if (z > -26 && z < -14) continue;
    const high = Math.min(2.2, Math.max(.26, (z + 116) * .06));
    b.tint('#827567').box('stone', x + 2.56, x + 6.6, y - 3.25, y + high, z - 1.6, z + 1.6);
    if (z < -99) continue;
    if (rand() < .35 && z > -71) {
      b.plant(rand() < .5 ? FLORA_KIND.maple : FLORA_KIND.beech, x + 5.63, y + high - .43, z,
        4 * rand(), 1.03, .23, .38, .15, z);
    } else hydrangea(b, [x + 3.27, y + high - .08, z], 1, 6, 731 + z);
  }
  for (const z of [-99, -72, -44, -12]) {
    const { x, y } = stationLane(z);
    b.tint('#47372d').cylinder('metal', x - 2.48, y, z, .071, 3.87, 7);
    b.colour.setRGB(2, 1.31, .65);
    b.box('lamp', x - 2.65, x - 2.31, y + 3.28, y + 3.79, z - .17, z + .17);
    b.tint(wood).box('metal', x - 2.78, x - 2.18, y + 3.79, y + 3.9, z - .3, z + .3);
    b.wallLamp(x - 2.37, y + 3.44, z, .74, MIYA + z);
  }
}

// Small cab-over produce truck on a pull-off beside the climb, inspired
// by a visitor's account of shopping from a truck on this lane in 1976.
function produce(b: CityMeshBuilder) {
  const y = stationLane(-20).y, x = 18;
  b.tint('#958979').box('stone', 16.42, 22, y - 3.55, y, -23.5, -16);
  if (shopPools.value) {
    b.colour.setRGB(.85, .06, 3.8);
    b.print = [0, 0, 1, 1];
    b.flat('pool', 16.5, 22, -16.05, -23.46, y + .02);
  }
  b.tint('#4c4641').box('metal', x - .6, x + .6, y + .26, y + .61, -22, -18.86);
  for (const z of [-21.3, -19.53]) for (const s of signs) {
    const a = x + s * .63;
    b.tint('#342d2a').box('metal', a - .075, a + .075, y, y + .51, z - .24, z + .24);
    b.tint('#b9b5a8').side('metal', a + .082 * s, z - .13, z + .13, y + .12, y + .39, s);
  }
  b.colour.setRGB(.37, .33, .23);
  b.box('lamp', x - .69, x + .69, y + .48, y + 1.76, -20.06, -18.86);
  b.tint('#293d46').front('metal', x - .61, x + .61, y + 1.07, y + 1.67, -18.838, 1);
  for (const side of signs) {
    b.tint('#25343c').side('metal', x + side * .7, -19.95, -19.03, y + .96, y + 1.68, side);
    b.tint('#fff2c9').front('floodlit', x + side * .47 - .12, x + side * .47 + .12, y + .78, y + .94, -18.81, 1);
  }
  b.colour.setRGB(.93, .67, .37);
  for (const s of signs) b.front('lamp', x + s * .46 - .11, x + s * .46 + .11, y + .79, y + .93, -18.797, 1);
  b.tint('#f1be40').front('floodlit', x - .17, x + .17, y + .52, y + .71, -18.81, 1);
  b.tint('#ded4c0').box('floodlit', x - .68, x + .68, y + .48, y + .72, -22.04, -20.07);
  for (let i = 0; i < 3; i++) for (const s of signs) {
    const u = x + s * .32, z = -20.43 - i * .61;
    b.colour.setRGB(.33, .18, .073);
    b.box('lamp', u - .29, u + .29, y + .72, y + 1, z - .28, z + .28);
    b.tint(i === 0 ? '#ed7e27' : i === 1 ? '#87ae4e' : '#bb4332');
    for (const dx of [-.14, .07]) for (const dz of [-.14, .06])
      b.box('lamp',
        u + dx - .072, u + dx + .091, y + 1, y + 1.13, z + dz - .073, z + dz + .09);
  }
}

export function miyanoshitaStation(b: CityMeshBuilder, course: PeriodCityCourse) {
  const at = poseAt(course, MIYA), rand = seeded(191906);
  const { print, window } = b;
  b.frame(at.x, at.y, at.z, at.heading);
  ramp(b, course, at);
  laneGarden(b, rand);
  produce(b);
  residence(b, rand);
  platforms(b, at);
  ticketHall(b);
  b.print = print;
  b.window = window;
  b.frame(0, 0, 0, 0);
}
