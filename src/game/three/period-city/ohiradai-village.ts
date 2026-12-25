import { isRealPicture } from '../graphics';
import { REAL_VENDING_FRONTS, realTilePrint } from '../real/city';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { poseAt, seeded, type PeriodCityCourse, type PeriodCityLayout } from './layout';
import { flowerBox } from './mountain-shops';
import { shopPools } from './shop-light';
import { shopTileIndex, shopTilePrint } from './shop-tiles';
import { siteBoard } from './signs';
import { paperLamp } from './town-eaves';
import { face } from './valley-bank';

/** The lane for the baths leaves the uphill side of Route 1 at the bus
 * stop. X returns towards the station, Z goes uphill from the road edge.
 * See the 1979–83 and 1987–90 aerials in the Hakone route notes. */
export const OHIRADAI_LANE = 4457;
const timber = '#563a2b', eaves = '#534849', iron = '#544f48', plaster = '#e3d7bf';
const sides = [-1, 1] as const;

function laneHeight(x: number, z: number) {
  // A banked mouth, easing into the straight climb beyond the shop.
  return .112 - .056 * x + .015 * z + .116 * Math.max(0, z - 18);
}

function street(b: CityMeshBuilder, course: PeriodCityCourse) {
  const at = poseAt(course, OHIRADAI_LANE), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const kerb = (p: number): Vec3 => {
    const a = poseAt(course, OHIRADAI_LANE - p), d = a.width + .36;
    const dx = a.x - at.x + Math.cos(a.heading) * d, dz = a.z - at.z - Math.sin(a.heading) * d;
    const lift = .18 * Math.min(1, Math.max(0, Math.abs(p) - 3.5));
    return [-dx * s - dz * c, a.y - at.y + .009 + lift, dx * c - dz * s - at.width];
  };
  const paving = (x: number, z: number): Vec3 => [x, laneHeight(x, z), z];
  // The two edges diverge quickly on this bend. Keep each paving strip
  // tied to the kerb curve and relieve it at the mouth of the side road.
  const cuts = [-31, -29, -26, -23, -19, -15, -11, -7, -4.5, -3.5, 0, 3.5, 4.5, 6, 9, 13, 17, 21, 24, 27, 30];
  for (let j = 1; j < cuts.length; j++) {
    const a = cuts[j - 1]!, d = cuts[j]!;
    const l = kerb(a), r = kerb(d), u = paving(l[0], 3.4), v = paving(r[0], 3.4);
    const opening = a >= -3.5 && d <= 3.5;
    face(b.tint(opening ? '#756f66' : '#b6a994'), 'ground', [l, r, v, u]);
    if (shopPools.value && a >= 4.5 && d <= 17) {
      b.print = [(a - 4.5) / 12.5, 0, (d - 4.5) / 12.5, 1];
      b.colour.setRGB(1.27, .14, 2.64);
      const lift = ([x, y, z]: Vec3): Vec3 => [x, y + .01, z];
      b.face('pool', [lift(u), lift(v), lift(r), lift(l)], [0, 1, 0]);
    }
    if (j === 1 || j === cuts.length - 1) {
      const [k, m] = j === 1 ? [l, u] : [r, v];
      face(b.tint('#635c50'), 'stone', [k, m, [m[0], -3, m[2]], [k[0], -3, k[2]]], [k[0], 0, 0]);
    }
  }
  const levels = [3.4, 8, 13, 18, 23, 28, 35, 42, 45];
  const section = (d: number, z: number) => paving(d * (z <= 8 ? 2.55 + .19 * (8 - z) : 2.55), z);
  for (let j = 1; j < levels.length; j++) {
    const z = levels[j - 1]!, w = levels[j]!;
    const strip = (a: number, d: number, tint: string) =>
      face(b.tint(tint), 'ground', [section(a, z), section(d, z), section(d, w), section(a, w)]);
    strip(-.91, .91, '#746e64');
    for (const side of sides) {
      strip(.91 * side, side, '#c5beaf');
      strip(side, 1.82 * side, '#9d917e');
      const a = section(1.82 * side, z), d = section(1.82 * side, w);
      face(b.tint('#605647'), 'stone', [a, d, [d[0], -2, w], [a[0], -2, z]], [side, 0, 0]);
    }
  }
}

/** Small lamps above the side doors cast separate pools across the
 * climbing lane. Split at the change of grade to keep the light on it. */
function sideDoors(b: CityMeshBuilder) {
  for (const [x, z, y, tone] of [[4.36, 10, 0, false], [-5.65, 12, 1.48, true], [4.38, 21, .81, true],
    [-4.37, 24, 1.82, false], [5.18, 32, 2.08, true], [-4.85, 34, 3.22, false]] as const) {
    const side = x > 0 ? -1 : 1;
    b.tint(timber).side('wall', x + side * .14, z - .96, z + .96, y, y + 2.64, side);
    b.colour.setRGB(.71, .39, .19);
    b.side('lamp', x + side * .17, z - .84, z + .84, y + .39, y + 2.42, side);
    b.tint('#432b20');
    for (let i = -4; i <= 4; i++)
      b.side('wall', x + side * .19, z + i * .17 - .025, z + i * .17 + .025, y + .35, y + 2.43, side);
    b.side('wall', x + side * .19, z - .91, z + .91, y + 1.94, y + 2, side);
    const left = Math.min(x, x + side * 1.39), right = Math.max(x, x + side * 1.39);
    b.tint('#635449').box('wall', left, right, y + 2.58, y + 2.79, z - 1.52, z + 1.52, '');
    // A flat doorstep meets the sloping side of the street. Short runs of
    // stone treads absorb the step between successive properties.
    const outer = -side * 2.88;
    const low = laneHeight(outer, z), rise = y + .08 - low;
    const steps = Math.max(1, Math.ceil(rise / .18));
    for (let j = 0; j < steps; j++) {
      const u = outer - side * .29 * j;
      const v = j === steps - 1 ? x : u - side * .29;
      b.tint(j % 2 ? '#afa28e' : '#897864').box('stone', Math.min(u, v), Math.max(u, v), -1,
        low + rise * (j + 1) / steps, z - 1.29, z + 1.29);
    }
    const px = -side * 3.51, pz = z + 2.02;
    b.tint('#78644e').box('stone', px - .56, px + .56, -.8, laneHeight(px, pz) + .11, pz - .36, pz + .36);
    flowerBox(b, px, laneHeight(px, pz) + .11, pz, false, z);
    b.tint(timber).box('metal', left, right, y + 2.54, y + 2.59, z - 1.63, z - 1.46, '');
    const lamp = x + side * 1.06;
    paperLamp(b, lamp, y + 2.61, z - .92, tone, .84);
    b.wallLamp(lamp, y + 2.14, z - .92, .51, OHIRADAI_LANE - x);
  }
  // Cover the two narrow stone drains in short panels between the porches.
  for (const side of sides) {
    const gutter = (d: number, z: number): Vec3 => [d * side, laneHeight(d * side, z) + .027, z];
    for (let z = 7; z < 39; z++) {
      const end = z + .945;
      face(b.tint(z % 3 ? '#c9c0aa' : '#9c9a8e'), 'floodlit', [gutter(2.36, z), gutter(2.62, z),
        gutter(2.62, end), gutter(2.36, end)]);
    }
  }
  for (let j = 0; j < 10; j++) {
    const z = 39.3 + j * .36;
    b.tint('#938473').box('stone', -3.4, 3.4, 2.9, 3.46 + j * .16, z, z + .37);
    b.tint('#c7bda7').front('floodlit', -3.39, 3.39, 3.41 + j * .16, 3.46 + j * .16, z - .008);
  }
  for (const side of sides) {
    const x = side * 3.22;
    b.tint(iron).box('metal', x - .06, x + .06, 3.04, 5.63, 42.1, 42.22);
    b.tint('#685347').box('wall', x - .31, x + .31, 5.54, 5.67, 41.87, 42.45, '');
    b.colour.setRGB(1.27, .68, .23);
    b.box('lamp', x - .21, x + .21, 5.06, 5.55, 41.96, 42.36, '');
  }
  if (!shopPools.value) return;
  for (const [z, side, reach, level] of [[4, -1, 5, .95], [9, 1, 5.5, .68], [12.9, -1, 4.6, .86],
    [20, 1, 6.1, .62], [23, -1, 5.46, 1.03], [31, 1, 7, .74], [36, -1, 4.9, .84]] as const) {
    const piece = (u: number, v: number) => {
      const pos = (x: number, w: number): Vec3 => [x * side, laneHeight(x * side, w) + .018, w];
      b.print = [.5 + (u - z) / (2 * reach), 0, .5 + (v - z) / (2 * reach), 1];
      b.colour.setRGB(level, 0, 11.4);
      b.face('pool', [pos(4.35, u), pos(4.35, v), pos(-4.35, v), pos(-4.35, u)], [0, 1, 0]);
    };
    const u = Math.max(3.41, z - reach), v = z + reach;
    if (u < 18 && v > 18) { piece(u, 18); piece(18, v); }
    else piece(u, v);
  }
}

function welcome(b: CityMeshBuilder) {
  const x = -3.97, z = 4.85, base = laneHeight(x, z);
  // The sign reads around the corner. Each character sits on a separate
  // enamel box with a steel frame behind it. The crosspiece says 歓迎.
  const [u, v, r, t] = siteBoard('ohiradaiBaths'), step = (r - u) * 45 / 255;
  b.tint('#797567').box('stone', x - .64, x + .64, -.7, base + .66, z - .62, z + .62);
  b.tint(iron).box('metal', x - .47, x + .47, base, base + 5.92, z - .46, z + .46);
  for (let i = 0; i < 5; i++) {
    const y = base + 4.45 - i * .92, mid = (u + r) / 2 + (i - 2) * step;
    b.tint('#705946').box('metal', x - .53, x + .53, y, y + .89, z - .52, z + .52, '');
    b.print = [mid - step * .5, v, mid + step * .5, t];
    b.tint('#e6caa0').front('sign', x - .5, x + .5, y + .045, y + .845, z - .54);
    for (const side of sides) b.side('sign', x + side * .55, z - .48, z + .48, y + .045, y + .845, side);
  }
  b.tint(iron).box('metal', x - 1.46, x + .68, base + 5.42, base + 6.29, z - .58, z + .58, '');
  b.print = siteBoard('ohiradaiWelcome');
  b.tint('#d7ae86').front('sign', x - 1.40, x + .62, base + 5.48, base + 6.22, z - .60);
  b.wallLamp(x, base + 2, z - .7, .48, OHIRADAI_LANE);
}

function busStop(b: CityMeshBuilder) {
  // A painted bus stop and a small printed timetable, on the shop side.
  const x = 4.44, z = 1.24, y = laneHeight(x, z) + .06;
  b.tint('#8a8074').cylinder('stone', x, y - .27, z, .31, .48, 8);
  b.tint('#efe9cf').cylinder('floodlit', x, y, z, .049, 2.31, 8);
  b.tint('#e0d2aa').box('floodlit', x - .084, x + .084, y + .75, y + 1.78, z - .24, z + .24, '');
  b.tint('#ac3e2a').box('metal', x - .09, x + .09, y + 1.91, y + 2.48, z - .37, z + .37, '');
  for (const s of sides) {
    for (let i = 0; i < 9; i++)
      b.tint(i ? '#675e52' : '#953b27').side('floodlit', x + s * .094, z - .20, z + .20, y + 1.63 - i * .09, y + 1.67 - i * .09, s);
    b.print = siteBoard('ohiradaiBus');
    b.tint('#ceb38a').side('sign', x + s * .106, z - .338, z + .338, y + 2.03, y + 2.36, s);
  }
}

function grocery(b: CityMeshBuilder) {
  // Two floors, a rust-red shop canopy, panels on the upper floor, a
  // balustrade around the flat roof and a pair of machines at the corner.
  const x0 = 4.36, x1 = 16.36, y = .005;
  b.tint('#867d71').box('stone', 3.53, 16.56, -1.55, y, 2.36, 15);
  for (let j = 0; j < 3; j++) b.box('stone', 7.61, 10.27, -1.21, -.48 + j * .16,
    1.36 + j * .34, 2.37);
  b.tint(timber).box('wall', x0, x1, y, 2.96, 3.51, 15);
  b.pattern = WALL_PATTERN.panels;
  b.tint('#995e50').box('floodlit', x0, x1, 2.96, 6.84, 3.39, 15, '');
  b.pattern = WALL_PATTERN.plain;
  b.tint('#615859').box('metal', x0, x1, 6.84, 6.98, 3.39, 15);
  for (const z of [3.68, 14.78]) {
    b.tint(iron).box('metal', x0, x1, 7.53, 7.59, z, z + .068, '');
    for (let x = x0; x <= x1; x += .6) b.box('metal', x, x + .044, 6.91, 7.55, z, z + .055);
  }
  for (const x of [x0, x1 - .045]) {
    b.box('metal', x, x + .051, 7.53, 7.59, 3.68, 14.8, '');
    for (let z = 4.28; z < 14.79; z += .6) b.box('metal', x, x + .045, 6.91, 7.55, z, z + .05);
  }
  const rand = seeded(1894);
  for (const x of [5.02, 9.02, 13.02]) {
    b.tint(iron).front('metal', x, x + 2.62, 4, 5.63, 3.34);
    b.window = [rand(), WINDOW_KIND.home];
    b.front('glass', x + .05, x + 2.57, 4.06, 5.58, 3.31);
    b.tint(iron).front('metal', x + 1.24, x + 1.32, 4, 5.63, 3.27);
    b.box('metal', x + 1.11, x + 1.47, 5.83, 5.99, 3.03, 3.42, '');
  }
  for (const z of [4.16, 8.02, 11.91]) {
    b.window = [rand(), WINDOW_KIND.home];
    b.tint(iron).side('metal', 4.33, z, z + 2.47, 4, 5.63, -1);
    b.side('glass', 4.30, z + .05, z + 2.42, 4.07, 5.56, -1);
    b.side('metal', 4.26, z + 1.18, z + 1.26, 4, 5.63, -1);
  }
  for (const [i, name] of ['liquor', 'greengrocer'].entries()) {
    const x = 6.53 + i * 4.84;
    b.print = shopTilePrint(shopTileIndex(name));
    b.colour.setRGB(.12, .89, .15);
    b.front('shop', x, x + 4.77, .038, 2.58, 3.45);
    b.tint(iron).front('metal', x + .12, x + 4.69, 2.16, 2.205, 3.39);
    b.front('metal', x + 2.35, x + 2.42, .02, 2.57, 3.37);
    b.wallLamp(x + 2.4, 2.31, 3.06, .88, OHIRADAI_LANE - x - 2.4);
  }
  b.tint('#a52b24').box('floodlit', 4.06, 16.58, 2.59, 3.53, 2.34, 3.54, '');
  b.print = siteBoard('ohiradaiShop');
  b.tint('#fff0da').front('sign', 7.48, 11.52, 2.65, 3.46, 2.315);
  b.colour.setRGB(.76, .63, .45);
  b.soffit(4.08, 16.56, 2.36, 3.52, 2.57);
  for (const [i, x] of [4.63, 5.83].entries()) {
    b.tint(i ? '#365887' : '#fff6ed').box('metal', x - .58, x + .58, y, 1.92, 2.58, 3.51);
    b.print = isRealPicture() ? realTilePrint('vending-row', ...REAL_VENDING_FRONTS[i]!)
      : shopTilePrint(shopTileIndex('vending-row'), .48, i);
    b.colour.setRGB(2, .89, 0);
    b.front('shop', x - .56, x + .56, y + .045, 1.895, 2.563);
  }
  b.wallLamp(5.21, 1.63, 2.46, -.84, OHIRADAI_LANE - 5.21);
  // Wrap the recessed milk-crate shelf around the corner.
  b.tint('#6b4431').box('wall', 4, 4.4, .12, 1.79, 6.27, 7.81);
  b.tint('#b3865e').box('wall', 3.91, 4.4, 1.77, 1.91, 6.15, 7.94, '');
  for (let i = 0; i < 3; i++) {
    const h = .25 + i * .49;
    b.tint('#9d754e').box('wall', 3.91, 4.35, h, h + .087, 6.31, 7.75, '');
    b.colour.setRGB(.54, .39, .17);
    b.side('lamp', 3.99, 6.37, 7.71, h + .095, h + .41, -1);
    for (let j = 0; j < 7; j++) {
      const z = 6.45 + j * .184;
      b.tint(j < 3 ? '#eac6a0' : '#b6bda1').cylinder('floodlit', 3.91, h + .087, z, .061, .22, 7);
      b.tint('#b2392d').cylinder('metal', 3.91, h + .307, z, .04, .033, 7);
    }
  }
  // Freestanding red postbox just round the corner, facing the lane.
  b.tint('#4e4940').cylinder('metal', 3.9, y, 5.34, .1, .89, 8);
  b.tint('#bf3424').box('floodlit', 3.66, 4.15, .78, 1.51, 5.08, 5.6, '');
  b.tint('#492f28').side('metal', 3.648, 5.17, 5.51, 1.32, 1.39, -1);
  b.tint('#fff4ce').side('floodlit', 3.648, 5.25, 5.43, .97, 1.17, -1);
}

/** Small tiled houses and family-run inns above retaining walls. Their
 * porches follow the road or turn into the lane, one step above the walk. */
function house(b: CityMeshBuilder, x0: number, x1: number, z0: number, z1: number,
  floor: number, roof: string, paint: string, inn: boolean) {
  const rand = seeded(Math.round(x0 * 10 + z1 * 3)), height = floor + (inn ? 6.56 : 5.95);
  b.tint('#70685d').box('stone', x0 - .17, x1 + .17, -2.16, floor, z0 - .48, z1 + .21);
  b.tint(paint).box('wall', x0, x1, floor, height, z0, z1);
  b.gableEnds('wall', x0, x1, z0, z1, height, 1.82);
  b.tint(roof).gableRoof('roof', x0, x1, z0, z1, height, 1.82, .76);
  b.tint(eaves).box('metal', x0 - .44, x1 + .44, height - .38, height - .16, z0 - .82, z0 - .69, '');
  for (const x of [x0, x1 - .13]) {
    b.tint(timber).box('wall', x, x + .13, floor, height, z0 - .16, z0);
    b.tint(iron).cylinder('metal', x + .05, floor - .28, z0 - .25, .058, height - floor, 6);
  }
  b.shoji = inn;
  b.shojiMood = 2;
  const bays = Math.round((x1 - x0) / 2.66), width = (x1 - x0 - .8) / bays;
  for (let i = 0; i < bays; i++) {
    const x = x0 + .42 + i * width;
    const door = i === Math.floor(bays / 2);
    for (const y of [floor + (door ? .07 : .68), height - 2.31]) {
      const h = y > floor + 1 ? 1.84 : door ? 2.26 : 1.54;
      b.tint(timber).front('wall', x, x + width - .14, y, y + h, z0 - .022);
      b.window = [rand(), WINDOW_KIND.home];
      b.front('glass', x + .09, x + width - .22, y + .08, y + h - .08, z0 - .047);
      for (const t of [.33, .66]) b.front('wall', x + t * width - .12, x + t * width - .06, y, y + h, z0 - .079);
    }
    if (door && inn) {
      paperLamp(b, x + .13, height - 3.3, z0 - .69, false, .79);
      b.wallLamp(x + .13, height - 3.78, z0 - .76, .53, OHIRADAI_LANE - x);
    }
    if (inn) {
      for (let k = 0; k < 12; k++)
        b.box('wall', x + k * width / 12, x + k * width / 12 + .057, height - 2.81, height - 1.94, z0 - .47, z0 - .39);
    }
  }
  const side = x0 > 0 ? -1 : 1, x = side > 0 ? x1 : x0;
  for (let z = z0 + .75; z < z1 - 2.38; z += 2.8) {
    for (const y of [floor + .84, height - 2.15]) {
      if (y < floor + 1 && z0 > 5) continue;
      b.window = [rand(), WINDOW_KIND.home];
      b.tint(timber).side('wall', x + side * .04, z, z + 2.1, y, y + 1.45, side);
      b.side('glass', x + side * .08, z + .08, z + 2, y + .08, y + 1.38, side);
      b.side('wall', x + side * .11, z + .99, z + 1.09, y, y + 1.45, side);
    }
  }
  b.shoji = false;
  const h = height - 2.83;
  b.tint(timber).box('wall', x0 - .4, x1 + .4, h - .48, h - .27, z0 - 1.26, z0, '');
  face(b.tint(roof), 'roof', [[x0 - .42, h, z0], [x1 + .42, h, z0],
    [x1 + .42, h - .3, z0 - 1.31], [x0 - .42, h - .3, z0 - 1.31]]);
  if (inn) {
    b.tint(timber).box('wall', x0, x1, h + .81, h + .92, z0 - .52, z0 - .37, '');
    b.colour.setRGB(.51, .36, .21);
    b.soffit(x0, x1, z0 - 1.22, z0 - .06, h - .49);
  }
}

function gardens(b: CityMeshBuilder, terrain: (x: number, z: number) => number) {
  // The front plot next to the welcome sign is enclosed, with clipped
  // evergreens. Stone steps connect the front pathway to the rising walk.
  b.tint('#6e6758').box('stone', -17.8, -5.42, -1.31, 1.38, 3.40, 9);
  b.tint('#93785e').flat('ground', -17.73, -5.53, 3.62, 8.94, 1.39);
  for (const [l, r] of [[-17.8, -9.9], [-7.33, -5.42]] as const) {
    b.tint('#6a675d').box('stone', l, r, 1.38, 1.88, 3.58, 3.87);
    b.tint('#cdc1a5').box('stone', l - .04, r + .04, 1.88, 1.97, 3.54, 3.91);
    for (let x = l + .55; x < r; x += .78)
      b.plant(FLORA_KIND.bush, x, 1.27, 4.58, x, 1.46, .19, .38, .15, -x * 11);
  }
  b.plant(FLORA_KIND.pine, -12.04, 1.22, 5.91, .42, .94, .16, .31, .15, 18);
  for (let j = 0; j < 5; j++)
    b.tint('#9b8a74').box('stone', -9.88, -7.36, .12, .81 + j * .145, 2.14 + j * .3, 3.7);
  for (const x of [-7.23, -6.12]) flowerBox(b, x, 1.39, 5.94, false, -x * 4);
  flowerBox(b, 15.5, 0, 2.86, false, 37);
  const rand = seeded(568);
  for (const [x, z] of [[29, 14.4], [20.74, 15.4], [-22.8, 16.6], [-19.17, 25], [17.6, 31], [-14.3, 41], [10, 44]] as const) {
    b.plant(FLORA_KIND.maple, x, terrain(x, z) - .37, z, rand() * 6.28, .91, .21, .45, .16, 16 + x);
    for (const s of sides) b.plant(FLORA_KIND.bush, x + s, terrain(x + s, z) - .21, z,
      rand() * 6.28, 1.73, .19, .38, .15, 52 + x + s);
  }
}

export function ohiradaiVillage(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  if (!layout.street.hakone1986 || OHIRADAI_LANE < from || OHIRADAI_LANE >= to) return;
  const at = poseAt(layout.course, OHIRADAI_LANE);
  const { pattern, print, shoji, shojiMood, window } = b;
  b.frame(at.x + Math.cos(at.heading) * at.width, at.y, at.z - Math.sin(at.heading) * at.width,
    at.heading + Math.PI / 2);
  b.pattern = WALL_PATTERN.plain;
  b.shoji = false;
  street(b, layout.course);
  grocery(b);
  busStop(b);
  welcome(b);
  house(b, -17.3, -5.65, 7.45, 16.56, 1.48, '#625e61', plaster, false);
  house(b, -29.84, -19.38, 2.16, 12.51, 2.14, '#6b7a76', '#d7b198', true);
  house(b, 18.04, 29.2, 1.97, 10.68, -.59, '#486c69', '#c9b696', false);
  house(b, 4.38, 15.4, 17.48, 26.82, .81, '#484858', '#d0b897', true);
  house(b, -15.52, -4.37, 18.79, 28.42, 1.82, '#515853', plaster, true);
  house(b, 5.18, 13.72, 29.12, 37.95, 2.08, '#7d4336', '#d5d1bc', false);
  house(b, -16.78, -4.85, 30.78, 37.41, 3.22, '#4d5957', '#c59c6e', true);
  house(b, -9.58, 3.72, 43.26, 51.85, 4.9, '#455560', '#dec699', true);
  sideDoors(b);
  const c = Math.cos(at.heading), s = Math.sin(at.heading);
  gardens(b, (x, z) => {
    const h = layout.groundHeightAt(at.x + c * (z + at.width) - s * x, at.z - s * (z + at.width) - c * x);
    return h == null || !Number.isFinite(h) ? laneHeight(x, z) : h - at.y;
  });
  b.pattern = pattern;
  b.print = print;
  b.shoji = shoji;
  b.shojiMood = shojiMood;
  b.window = window;
  b.frame(0, 0, 0, 0);
}
