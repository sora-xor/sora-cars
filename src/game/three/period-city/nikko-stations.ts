import { Color } from 'three';
import { isRealPicture } from '../graphics';
import { parkedCar } from './buildings';
import { shopTileIndex, shopTilePrint } from './shop-tiles';
import { counterNoren } from './noren';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3 } from './geometry';
import { buildLandmark } from './landmarks';
import { hashInts, poseAt, seeded, type PeriodCityCourse, type PeriodLandmark } from './layout';
import { siteBoard } from './signs';
import { stationBus } from './station-bus';

const asphalt = '#777679', line = '#f3ebd9', concrete = '#c5bdb1', post = '#394749';
const level = .33;

/** The squares sit on the flat railway platforms. Join the full width of
 * the drive to the actual lowered kerb, including the bend outside Tōbu.
 * +X follows the race and +Z runs from the road edge to the platforms. */
function approach(b: CityMeshBuilder, course: PeriodCityCourse, site: PeriodLandmark, y: number): void {
  const a = poseAt(course, site.p), c = Math.cos(a.heading), s = Math.sin(a.heading);
  const half = site.approach! / 2, mid = site.approachOffset!, depth = site.clearance;
  const point = (x: number, d: number, lift = 0): Vec3 => {
    const at = poseAt(course, site.p + x);
    const dx = at.x - Math.cos(at.heading) * (at.width + .35) - a.x;
    const dz = at.z + Math.sin(at.heading) * (at.width + .35) - a.z;
    const z = dz * s - dx * c - a.width, t = (d - .35) / (depth - .35);
    const road = at.y - y + .012;
    return [(dz * c + dx * s) * (1 - t) + t * x, road * (1 - t) + level * t + lift, z * (1 - t) + t * depth];
  };
  // The two ends are at different grades. Split the ramp into short
  // strips, carrying the white lines and raised sidewalks on the same grade.
  const strip = (x0: number, x1: number, from: number, to: number, lift: number, colour: string) => {
    const step = 4;
    for (let d = from; d < to; d += step) {
      const end = Math.min(d + step, to);
      b.tint(colour).face(lift ? 'wall' : 'ground',
        [point(x0, d, lift), point(x1, d, lift), point(x1, end, lift), point(x0, end, lift)], [0, 1, 0]);
    }
  };
  for (let x = -half; x < half; x += 2) strip(mid + x, mid + Math.min(half, x + 2), .35, depth, 0, asphalt);
  for (const side of [-1, 1] as const) {
    const outside = mid + half * side, edge = outside - side * 2.5;
    strip(edge, outside, 1.5, depth, .13, concrete);
    // Keep the upslope walk continuous to the loading island.
    b.tint(concrete).box('stone', Math.min(edge, outside), Math.max(edge, outside), level, level + .13, depth, depth + 2.5);
    for (const x of [edge, outside]) {
      const drop = x === edge ? -.04 : -2;
      b.tint('#898078').face('stone', [point(x, 1.5, .13), point(x, depth, .13), point(x, depth, drop), point(x, 1.5, drop)],
        [x === edge ? -side : side, 0, 0]);
    }
    b.tint('#a5a19a').face('stone', [point(edge, 1.5), point(edge, 1.5, .13), point(outside, 1.5, .13), point(outside, 1.5)], [0, 0, -1]);
    strip(edge - side * .4, edge - side * .58, 1.9, depth, .034, line);
    // Low masonry planters keep the entrance visible. Each base follows
    // the ramp instead of standing level with the station on the hill.
    for (let d = 10; d < depth - 8; d += 6) {
      const [x, h, z] = point(outside - side * .52, d, .13);
      b.tint('#948777').box('stone', x - .43, x + .43, h - .11, h + .31, z - 1.51, z + 1.51);
      b.tint('#493632').flat('ground', x - .35, x + .35, z - 1.4, z + 1.4, h + .32);
      for (const offset of [-1, 0, 1])
        b.plant(FLORA_KIND.bush, x, h + .29, z + offset, offset * .83, .75, .25, .44, .19, d + offset);
    }
    for (const d of [4, depth - 5]) {
      const [x, h, z] = point(edge + side * .66, d, .13);
      b.tint('#756d62').cylinder('stone', x, h, z, .25, .54, 8);
      b.tint(post).cylinder('metal', x, h + .51, z, .086, 5.56, 8);
      b.box('metal', x - .86, x + .86, h + 6, h + 6.14, z - .21, z + .21);
      b.colour.setRGB(1.8, 1.5, 1.05);
      b.box('lamp', x - .79, x + .79, h + 5.84, h + 6, z - .17, z + .17);
      if (d !== 4) continue;
      b.tint(post).box('metal', x - 1.28, x + 1.28, h + 3.16, h + 3.91, z - .19, z + .02);
      b.print = siteBoard(site.kind === 'nikko-station' ? 'nikkoStation' : 'tobuNikko');
      b.tint('#fffdf0').front('sign', x - 1.21, x + 1.21, h + 3.22, h + 3.85, z - .21);
    }
  }
  for (let d = 7.5; d < depth - 5; d += 6) strip(mid - .08, mid + .08, d, d + 3, .028, line);
  for (let x = mid - half + 3.5; x < mid + half - 3.5; x += .94) strip(x, x + .46, 3, 6, .035, line);
  strip(mid + .5, mid + half - 3, 6.7, 7, .032, line);
}

/** Rounded concrete tree beds in the turning circle. Keep the centre low
 * so the two entrances can be seen from the main street. */
function bed(b: CityMeshBuilder, x: number, z: number, radius: number, summer: boolean, tree: boolean): void {
  b.tint(concrete).cylinder('stone', x, level, z, radius, .27, 16);
  b.tint('#54412d').cylinder('ground', x, level + .25, z, radius - .2, .04, 16);
  for (let i = 0; i < 10; i++) {
    const t = i * Math.PI / 5, r = radius - .63;
    b.plant(FLORA_KIND.bush, x + r * Math.sin(t), level + .27, z + r * Math.cos(t), t, .83, .35, .52, .16, i);
  }
  if (!tree) {
    // Painted ring around the refuge, visible above the surface at grazing angles.
    const edge = (i: number, r: number): Vec3 =>
      [x + Math.cos(i * Math.PI / 12) * r, level + .023, z + Math.sin(i * Math.PI / 12) * r];
    for (let i = 0; i < 24; i++)
      b.tint(line).face('wall', [edge(i, radius + .48), edge(i, radius + .67), edge(i + 1, radius + .67), edge(i + 1, radius + .48)], [0, 1, 0]);
    return;
  }
  if (summer) b.plant(FLORA_KIND.maple, x, level + .27, z, x, 1.14, .36, .55, .21, z);
  else b.plant(FLORA_KIND.sakura, x, level + .27, z, x, 1.05, 1.15, .74, .84, z);
}

/** The passenger doors face the raised waiting strip, with a route board,
 * a bench and a narrow folded steel canopy over the queue. */
function stop(b: CityMeshBuilder, x: number, z: number): void {
  stationBus(b, x, z, 'nikko');
  b.tint(concrete).box('stone', x - 6, x + 6, level, .51, z - 4.2, z - 1.46);
  for (const dx of [-4.4, 0, 4.4]) b.tint(post).box('metal', x + dx - .07, x + dx + .07, .5, 3.14, z - 3.85, z - 3.71);
  b.tint('#77898b').box('metal', x - 5.3, x + 5.3, 3.13, 3.3, z - 4.15, z - 1.5);
  b.tint('#ffdfaa').soffit(x - 5.1, x + 5.1, z - 4, z - 1.8, 3.11);
  b.tint('#91513c').box('wall', x - 3.8, x - .6, .88, 1.02, z - 3.6, z - 3.13);
  for (const dx of [-3.46, -.97]) b.tint(post).box('metal', x + dx, x + dx + .12, .5, .9, z - 3.56, z - 3.18);
  b.tint(post).box('metal', x + 1, x + 3.6, 2.4, 3.14, z - 4, z - 3.8);
  b.print = siteBoard('nikkoBus');
  b.tint('#fffcea').front('sign', x + 1.06, x + 3.54, 2.46, 3.08, z - 4.02);
  b.tint(line).flat('wall', x - 6, x + 6, z + 1.6, z + 1.77, level + .02);
}

/** Dormer windows break the long slate roof either side of the clock. */
function dormers(b: CityMeshBuilder): void {
  for (const x of [-14, -9, 9, 14]) {
    b.tint('#f7f3dd').box('floodlit', x - 1.1, x + 1.1, 7.85, 9.36, 6.03, 9.2);
    b.tint(post).front('metal', x - .8, x + .8, 8.06, 9.31, 6);
    for (const dx of [-.68, .08]) b.tint('#ebbe81').front('lamp', x + dx, x + dx + .6, 8.21, 9.15, 5.98);
    b.tint('#ebe5cb').face('wall', [[x - 1.1, 9.35, 6], [x + 1.1, 9.35, 6], [x, 10.3, 6]], [0, 0, -1]);
    for (const side of [-1, 1]) {
      const end = x + side * 1.37;
      b.tint(post).face('roof', [[end, 9.18, 5.73], [x, 10.37, 5.73], [x, 10.37, 10.6], [end, 9.18, 10.6]], [side, 1, 0]);
    }
  }
}

/** The lodge entrance has deep bargeboards, vertical framing and a
 * recessed glazed gable. The older station has a projecting clock bay. */
function entrance(b: CityMeshBuilder, tobu: boolean): void {
  if (!tobu) dormers(b);
  else {
    for (const side of [-1, 1]) {
      for (const x of [2, 4, 6, 8, 10, 12]) {
        const dx = x * side;
        b.tint('#42352e').box('metal', dx - .11, dx + .11, 4.4, 14.96 - .814 * x, 5.35, 5.65);
      }
      const eave = 15 * side;
      b.tint('#efe4ce').face('floodlit', [[0, 15.45, 4.94], [eave, 3, 4.94], [eave, 2.54, 4.94], [0, 14.99, 4.94]], [0, 0, -1]);
    }
    b.tint('#554338').box('metal', -.14, .14, 4.4, 14.95, 5.31, 5.6);
    b.tint('#694937').box('metal', -12, 12, 4.05, 4.56, 5.24, 6);
    for (const x of [-8, -4, 4, 8]) b.tint(post).box('metal', x - .14, x + .14, 0, 3.5, 1.3, 1.58);
    // Ticket lobby and concessions behind the eaves.
    if (isRealPicture()) {
      const rooms = ['soba', 'souvenirs', 'travel', 'lounge', 'reception', 'buns', 'tea', 'kissaten'];
      for (const [i, room] of rooms.entries()) {
        const x = (i - 4) * 4.8;
        b.print = shopTilePrint(shopTileIndex(room));
        b.colour.setRGB(.11 + i * .02, 1.3, 0);
        b.front('shop', x, x + 4.64, .18, 3.24, 5.76);
        b.tint('#ffe0a4').front('lamp', x, x + 4.64, 3.24, 3.41, 5.72);
        b.tint(post).box('metal', x - .16, x, .16, 3.52, 5.59, 6.04);
        if (room === 'soba') counterNoren(b, x + 2.32, 3.02, 5.76, 'そば');
      }
    }
    // Light through the upper triangular panes, separated by the timber uprights.
    for (let x = -5; x < 5; x++) {
      const left = x + .085, right = x + .915;
      const top = (u: number) => 9.4 - .89 * Math.abs(u);
      b.colour.setRGB(.65, .32, .113);
      b.face('lamp', [[left, 5, 5.5], [right, 5, 5.5], [right, top(right), 5.5], [left, top(left), 5.5]], [0, 0, -1]);
    }
    for (const h of [5.6, 6.89, 8.18]) {
      const r = (9.4 - h) / .89;
      b.tint(post).box('metal', -r, r, h, h + .11, 5.28, 5.58);
    }
  }
  const z = tobu ? .94 : -1.26, top = tobu ? 5.41 : 4.68, w = tobu ? 3.58 : 2.45;
  b.tint(post).box('metal', -w, w, 3.42, top, z, z + .37);
  b.print = siteBoard(tobu ? 'tobuNikko' : 'nikkoStation');
  b.tint('#fffaed').front('sign', -w + .11, w - .11, 3.53, top - .11, z - .025);
}

export function nikkoStationSquare(b: CityMeshBuilder, course: PeriodCityCourse, site: PeriodLandmark): void {
  if (site.kind !== 'nikko-station' && site.kind !== 'tobu-nikko-station') return;
  const print = b.print, pane = b.window, tobu = site.kind === 'tobu-nikko-station';
  const { x, z, heading, width } = poseAt(course, site.p), yaw = heading - Math.PI / 2;
  const c = Math.cos(heading), s = Math.sin(heading), half = site.length / 2;
  const y = poseAt(course, site.p + half).y + .14;
  b.frame(x - c * width, y, z + s * width, yaw);
  approach(b, course, site, y);
  const near = site.clearance, end = near + site.depth;
  b.tint('#908b81').box('stone', -half, half, -4.5, level, near, end, 'bt');
  b.tint(asphalt).flat('ground', -half, half, near, end, level);
  b.tint('#a6a195').box('stone', half - 2.8, half, level, .49, near, end);
  b.box('stone', -half, -half + 2.8, level, .49, near, end);
  const summer = !!course.storySummer;
  bed(b, -half + 6, near + 5, 2.46, summer, true);
  bed(b, half - 6, near + 5, 2.46, summer, true);
  bed(b, tobu ? 2 : 11, near + 9, 2.25, summer, false);
  if (tobu) {
    stop(b, 21, 51);
    stop(b, -20, 39);
  } else {
    stop(b, -11, 57);
  }
  // Aisle behind the standing bays and the track-side edge of the square.
  for (const side of [-1, 1]) {
    const a = (half - 4) * side;
    for (let d = near + 10; d < end - 6; d += 7)
      b.tint(line).flat('wall', a, a + .18, d, d + 3, level + .02);
    for (let d = near + 16; d < end - 17; d += 12)
      b.plant(FLORA_KIND.pine, (half - 1.38) * side, .47, d, d * .6, .87, .25, .39, .22, d);
  }
  platform(b, half, end, site.p);
  b.frame(x - c * width, y + level, z + s * width, yaw);
  taxiRank(b, tobu);
  const depth = width + (tobu ? 61 : 85);
  b.frame(x - c * depth, y + level, z + s * depth, yaw - (tobu ? .54 : .39));
  b.tint(concrete).box('stone', -22, 22, -.04, .16, -2, 21);
  b.tint('#969087').box('stone', -7, 7, -.04, .08, -2.65, -1.99);
  buildLandmark(b, site.kind, seeded(hashInts(site.p, site.side, 1986)));
  entrance(b, tobu);
  b.window = pane;
  b.print = print;
  b.frame(0, 0, 0, 0);
}

/** A short section of platform, the covered walk and the two overhead
 * wire supports visible past the ends of each station. */
function platform(b: CityMeshBuilder, half: number, end: number, seed: number): void {
  const z = end - 13, random = seeded(seed), span = half - 3;
  b.tint('#b4aea0').box('stone', -span, span, level, 1.13, z - 3.5, z + 1.9);
  b.tint('#405554').box('metal', -span, span, 4.45, 4.84, z - 3.8, z + 1.96);
  b.tint('#ecdebc').front('floodlit', -span, span, 4.48, 4.8, z - 3.84);
  for (let x = 1 - span; x < span; x += 6) {
    b.tint(post).box('metal', x - .13, x + .13, 1.11, 4.47, z - 2, z - 1.74);
    b.tint('#ffeac5').box('lamp', x - .86, x + .86, 4.31, 4.45, z - 3.4, z - 3.18);
  }
  b.tint('#736c66').box('ground', -half, half, level, .48, z + 2, z + 7);
  for (const rail of [3.6, 4.67]) b.tint('#564f4d').box('metal', -half, half, .48, .61, z + rail, z + rail + .08);
  for (const x of [-span + 6, 0, span - 6]) {
    b.tint('#535655').box('metal', x - .14, x + .14, .47, 9.22, z + 2, z + 2.27);
    for (const y of [7, 8.4]) b.box('metal', x - .08, x + .08, y, y + .12, z + 2, z + 6.3);
  }
  for (const y of [6.94, 8.32]) b.box('metal', -half, half, y, y + .055, z + 4.1, z + 4.16);
  b.tint('#68733d').box('ground', -half, half, level, .64, z + 7.2, end);
  for (let x = 2 - half; x < half - 1; x += 2.5 + random() * 2.2) {
    const tall = random() > .54;
    b.plant(tall ? FLORA_KIND.cedar : FLORA_KIND.maple, x, .62, end - 1.2 - random() * 2.2,
      random() * 6.28, .71 + random() * .46, tall ? .21 : .38, tall ? .36 : .53, .21, x * 44);
  }
}

function taxiRank(b: CityMeshBuilder, tobu: boolean): void {
  const start = tobu ? 6 : -25, z = tobu ? 37 : 65, count = tobu ? 4 : 6;
  const colours = ['#322e33', '#b8482f', '#ddd7b9', '#465654'];
  for (let i = 0; i <= count; i++) {
    const x = start + i * 2.7;
    b.tint(line).flat('wall', x, x + .13, z, z + 5.4, .026);
    if (i === count || i === 2) continue;
    parkedCar(b, x + 1.4, z + .4, new Color(colours[i % colours.length]));
    b.tint('#ffcc69').box('lamp', x + 1.17, x + 1.63, 1.36, 1.54, z + 2.41, z + 2.68);
    b.tint('#fff3cf').front('metal', x + 1.21, x + 1.59, .48, .66, z + .38);
  }
  b.tint(line).flat('wall', start, start + count * 2.7, z + 5.4, z + 5.53, .026);
}
