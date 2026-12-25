import { buildWhole } from './build-slices';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';
import { KANAYA, KANAYA_COURT as court, kanayaDrive } from './kanaya-plan';
import { poseAt, seeded, type PeriodCityLayout } from './layout';
import { flowerBox } from './mountain-shops';
import { siteBoard } from './signs';
import { face, rock } from './valley-bank';

/** The hillside above Hatsuishi. The driver sees the stone at the foot
 * first, then the white upper windows through the trees on the bend.
 * See world/research/arcade/nikko-route-119-120.md. */
const sides = [-1, 1] as const;
const white = '#f0e5c9', bronze = '#463d32', pine = '#304641', oya = '#baaf96', wood = '#552d23';
type Random = () => number;

function lamp(b: CityMeshBuilder, x: number, y: number, z: number, height: number) {
  b.tint(pine).cylinder('metal', x, y, z, .076, height, 7);
  b.cylinder('metal', x, y + height - .16, z, .155, .18, 7);
  b.tint('#ffe6b0').cylinder('lamp', x, y + height, z, .27, .51, 6);
  b.tint(pine).cylinder('metal', x, y + height + .51, z, .39, .081, 6);
  b.cylinder('metal', x, y + height + .58, z, .22, .11, 6);
  b.cylinder('metal', x, y + height + .68, z, .048, .18, 6);
  for (const side of sides) b.box('metal', x + .23 * side - .029, x + .23 * side + .029,
    y + height, y + height + .51, z - .144, z - .089);
}

/** The splayed opening lies between the last row of shops and the
 * approach to Shinkyō. Both drain lines follow the winding drive. */
function incline(b: CityMeshBuilder, rand: Random) {
  const knots = [5.25, 6.5, 8];
  for (let z = 10; z <= 116; z += 2) knots.push(z);
  function section(z: number) {
    const { x, y, half } = kanayaDrive(z);
    return (side: number, offset = 0, h = 0): Vec3 => [x + side * (half + offset), y + h, z];
  }
  for (let i = 1; i < knots.length; i++) {
    const z = knots[i - 1], a = section(z), d = section(knots[i]);
    face(b.tint('#726c64'), 'ground', [a(-1), a(1), d(1), d(-1)]);
    for (const k of sides) {
      const p = (u: number, v: number) => a(k, u, v);
      const q = (u: number, v: number) => d(k, u, v);
      const top = z < 8 ? .018 : .136;
      face(b.tint('#a5937c'), 'stone', [p(0, 0), q(0, 0), q(0, top), p(0, top)], [-k, 0, 0]);
      face(b.tint('#cac1a9'), 'stone', [p(0, top), p(.37, top), q(.37, top), q(0, top)]);
      face(b.tint('#675f54'), 'stone', [p(.37, top), q(.37, top), q(.37, -1.4), p(.37, -1.4)], [k, 0, 0]);
      if (z < 10 || z >= 112) continue;
      face(b.tint('#48443c'), 'metal', [p(-.23, .012), p(-.077, .012), q(-.077, .012), q(-.23, .012)]);
      if (z < 16) continue;
      // Low retaining walls behind clipped shrubbery.
      const [x, h] = p(.99, 0);
      face(b.tint('#7b796a'), 'stone', [p(.38, -.2), q(.38, -.2), q(.65, .54), p(.65, .54)], [-k, .1, 0]);
      face(b.tint('#827c60'), 'ground', [p(.65, .54), q(.65, .54), q(1.6, .54), p(1.6, .54)]);
      face(b.tint('#71614c'), 'stone', [p(1.6, .54), q(1.6, .54), q(1.6, -1.5), p(1.6, -1.5)], [k, 0, 0]);
      if (z % 22 === (k === 1 ? 0 : 10)) lamp(b, x, h + .53, z, 2.08);
      else if (rand() > .24) b.plant(FLORA_KIND.bush, x, h + .44, z,
        rand() * 6, .79 + rand() * .61, .13, .31, .11, 21 + x * k + z);
    }
  }
}

/** Bronze memorial on a granite plinth, in the planted pocket beside the
 * drive. The outline is deliberately simple at road-view distances. */
function memorial(b: CityMeshBuilder) {
  const x = 9.4, z = 12.4;
  for (const [y, width, height] of [[1.16, 1.57, .32], [1.48, 1.31, .24], [1.72, .97, .24],
    [1.96, .81, 1.7], [3.66, .97, .17], [3.83, .87, .1]])
    b.tint(y > 1.9 ? '#86796b' : '#a69a82').box('granite', x - width, x + width, y, y + height, z - width, z + width);
  b.tint('#4b4437').front('metal', x - .24, x + .24, 2.16, 3.48, z - .827);
  for (let i = 0; i < 5; i++) b.tint('#bf9853').front('metal', x - .09, x + .09, 2.33 + .217 * i, 2.421 + .217 * i, z - .84);
  b.tint('#414f41').cylinder('metal', x, 3.93, z, .61, .112, 9);
  for (const k of sides) {
    b.cylinder('metal', x + .18 * k, 4, z + k * .089, .13, 1.02, 6);
    b.cylinder('metal', x + .384 * k, 5.14, z, .115, .66, 6);
  }
  b.cylinder('metal', x, 4.78, z, .37, 1.02, 7);
  b.cylinder('metal', x, 5.76, z, .29, .21, 7);
  b.tint('#526050').cylinder('metal', x, 5.94, z, .195, .43, 8);
  b.tint('#394535').cylinder('metal', x, 6.33, z, .215, .11, 8);
  b.cylinder('metal', x - .12, 5.84, z - .139, .095, .32, 6);
}

function entrance(b: CityMeshBuilder, rand: Random) {
  for (const k of sides) {
    const x = k * 4.68;
    b.tint('#796d5b').box('stone', x - .54, x + .54, -.35, 1.9, 7.64, 8.72);
    for (const y of [.29, 1.85])
      b.tint(oya).box('stone', x - .63, x + .63, y, y + .17, 7.56, 8.8);
    lamp(b, x, 2.02, 8.12, .24);
    const lo = k < 0 ? -14.84 : 5.08, hi = k < 0 ? -5.08 : 28.8;
    b.tint('#716e5c').box('stone', lo, hi, -.5, 1.11, 8.03, 10.48);
    b.tint('#515c33').box('ground', lo, hi, -.65, 1.21, 8.36, 16.3);
    const n = Math.floor((hi - lo) / 1.22);
    for (let j = 0; j < n; j++) {
      const x0 = lo + (hi - lo) * j / n, x1 = x0 + (hi - lo) / n;
      b.tint(j % 4 === 1 ? '#ad9981' : '#bfb39b').box('stone', x0, x1 - .02, 1.08, 1.27, 7.91, 8.55);
      b.plant(FLORA_KIND.bush, x0 + .5, 1.09, 9.13, j, .78 + .43 * rand(), .15, .34, .14, 4 + j);
    }
    if (k === 1) {
      for (let i = 0; i < 15; i++) {
        const x = 14 + i * .96;
        rock(b, [x, 1.19, 10.77 + rand() * 1.5], .6 + rand() * .47, .38 + rand() * 1.39, i % 4 === 0, rand);
      }
    }
  }
  memorial(b);
  // The projecting double-faced blade reads along the last block of Route 119.
  b.tint('#4e3424').box('wall', -10.87, -5.36, 1.13, 3.01, 8.02, 8.43);
  b.tint('#384739').box('roof', -11.12, -5.13, 2.95, 3.16, 7.78, 8.67);
  b.print = siteBoard('kanaya');
  b.tint('#fff0c9').front('sign', -10.72, -5.51, 1.97, 2.91, 7.99);
  b.print = siteBoard('kanayaEnglish');
  b.front('sign', -10.72, -5.51, 1.31, 1.97, 7.99);
  b.tint(bronze).cylinder('metal', 5.82, .12, 8.13, .092, 4.99, 8);
  b.box('metal', 5.65, 6, 3.27, 4.87, 6.04, 10.17);
  for (const k of sides) {
    b.print = siteBoard('kanaya');
    b.tint('#fff3c4').side('sign', 5.82 + k * .2, 6.11, 10.1, 3.89, 4.8, k);
    b.print = siteBoard('kanayaEnglish');
    b.side('sign', 5.82 + k * .2, 6.11, 10.1, 3.33, 3.89, k);
  }
}

/** Dark seamed roofs with a broad overhang, shallow flared eaves and a
 * narrower crest. The long casements below follow the dining room bays. */
function roof(b: CityMeshBuilder, x0: number, x1: number, z0: number, z1: number, y: number, rise: number) {
  const mid = (z0 + z1) / 2, inset = Math.min((x1 - x0) * .41, (z1 - z0) * .33);
  const a: Vec3 = [x0 + inset, y + rise, mid], d: Vec3 = [x1 - inset, y + rise, mid];
  for (const z of [z0, z1]) {
    face(b.tint('#4a5654'), 'roof', [[x0, y, z], [x1, y, z], d, a]);
    const direction = z === z1 ? 1 : -1;
    face(b.tint('#616864'), 'roof', [[x0, y, z], [x1, y, z], [x1 + .71, y - .12, z + direction * .86],
      [x0 - .71, y - .12, z + direction * .86]]);
    b.tint(bronze).box('wall', x0 - .76, x1 + .76, y - .35, y - .11, z - .98, z + .98);
  }
  for (const x of [x0, x1]) {
    face(b.tint('#454d50'), 'roof', [[x, y, z0], [x, y, z1], x === x0 ? a : d]);
    b.tint(bronze).box('wall', x - .76, x + .76, y - .35, y, z0, z1);
  }
  b.tint(pine).box('metal', a[0] - .36, d[0] + .36, y + rise - .13, y + rise + .16, mid - .19, mid + .19);
}

function panes(b: CityMeshBuilder, rand: Random, x: number, y: number, z: number, width: number, frame: string, lobby = false) {
  const a = x - width / 2, d = x + width / 2;
  b.tint(frame).front('wall', a - .08, d + .08, y - .11, y + 2.34, z - .03);
  b.window = [rand(), lobby ? WINDOW_KIND.lobby : WINDOW_KIND.home];
  b.tint(lobby ? '#eed5ad' : '#c6b091').front('glass', a + .08, d - .08, y + .05, y + 2.24, z - .08);
  b.tint(frame).front('wall', a, d, y + 1.67, y + 1.76, z - .12);
  for (const k of [-1, 0, 1]) {
    const u = x + k * width / 4;
    b.front('wall', u - .04, u + .04, y, y + 2.26, z - .11);
  }
  b.box('wall', a - .14, d + .14, y - .19, y - .071, z - .26, z + .02, 'bk');
}

function mainHouse(b: CityMeshBuilder, rand: Random) {
  const c = court;
  // The old timber floors rest on the extra level excavated below
  // them in the 1930s. The stepped stone porch covers the revolving door.
  b.tint(oya).box('stone', -8, 44, c - 4, c + 4.04, 127, 141);
  b.tint(white).box('wall', -8, 44, c + 4.03, c + 11.95, 127, 141);
  for (let i = 0; i < 13; i++) {
    const x = -6 + 4 * i;
    if (Math.abs(x - 18) >= 8) panes(b, rand, x, c + .81, 127, 2.67, wood, true);
    panes(b, rand, x, c + 4.9, 127, 3.49, bronze, true);
    panes(b, rand, x, c + 8.74, 127, 2.7, '#777464');
    b.tint(white).box('wall', x - 2.14, x - 1.85, c + 4.08, c + 11.93, 126.65, 127, 'bk');
  }
  for (const h of [4, 7.99, 11.65]) {
    b.tint(h === 4 ? oya : white).box('stone', -8.23, 44.23, c + h - .19, c + h + .19, 126.52, 127.1);
    b.tint(bronze).box('metal', -8.28, 44.28, c + h + .18, c + h + .28, 126.42, 126.97);
  }
  for (const k of sides) for (let i = 0; i < 4; i++) {
    const x = k < 0 ? -8 : 44, z = 127.55 + i * 3.35;
    for (const y of [c + .84, c + 4.92, c + 8.74]) {
      b.window = [rand(), WINDOW_KIND.home];
      b.tint('#554d42').side('wall', x + .04 * k, z, z + 2.76, y - .09, y + 2.4, k);
      b.tint('#ccb796').side('glass', x + .083 * k, z + .12, z + 2.64, y, y + 2.27, k);
      b.tint(white).side('wall', x + .11 * k, z + 1.33, z + 1.42, y, y + 2.27, k);
    }
  }
  roof(b, -8.54, 44.54, 126.8, 141.6, c + 12.05, 3.45);
  b.tint(wood).box('wall', 12.8, 23.2, c - .1, c + 3.74, 126.35, 127);
  for (const x of [14.78, 21.22]) panes(b, rand, x, c + .47, 126.35, 2.28, wood, true);
  b.tint('#321f1b').cylinder('wall', 18, c, 126.22, 1.41, 3.29, 16);
  b.window = [.3, WINDOW_KIND.lobby];
  b.tint('#cea06b').cylinder('glass', 18, c + .19, 126.22, 1.44, 2.54, 16);
  for (let i = -3; i <= 3; i++) {
    const t = i * Math.PI / 7;
    b.tint(wood).cylinder('wall', 18 + 1.44 * Math.sin(t), c + .05, 126.22 - 1.44 * Math.cos(t), .081, 2.85, 6);
  }
  b.tint('#8a3630').flat('ground', 16.34, 19.66, 122.04, 125.7, c + .032);
  for (const x of [12.78, 23.22]) for (const z of [119.9, 125.4]) {
    b.tint(oya).box('stone', x - .48, x + .48, c, c + 3.74, z - .55, z + .55);
    for (const h of [.19, 2.97, 3.54])
      b.tint('#83725e').box('stone', x - .63, x + .63, c + h, c + h + .14, z - .64, z + .64);
    if (z < 121) {
      b.tint(bronze).box('metal', x - .13, x + .13, c + .94, c + 1.05, z - .99, z - .48);
      lamp(b, x, c + 1.02, z - .86, .84);
    }
  }
  b.tint(oya).box('stone', 11.48, 24.52, c + 3.66, c + 4.84, 118.41, 126.73, '');
  b.tint(bronze).box('metal', 11.23, 24.77, c + 4.83, c + 5.03, 118.16, 126.82);
  b.tint('#f1cf90').soffit(12.11, 23.89, 119.17, 126.21, c + 3.62);
  b.print = siteBoard('kanayaEnglish');
  b.tint('#ffe6ae').front('sign', 14.13, 21.87, c + 3.76, c + 4.74, 118.36);
}

function annex(b: CityMeshBuilder, rand: Random) {
  // The projecting return of the main house, with a small timber gallery.
  b.tint(oya).box('stone', -11, 2.6, court - 8, court + 3.31, 109, 130);
  b.tint(white).box('wall', -11, 2.6, court + 3.3, court + 10.05, 109, 130);
  for (const y of [.62, 3.86, 7.14]) {
    for (const x of [-8.6, -4.16, .22]) panes(b, rand, x, court + y, 109, 3.31, wood);
    for (let j = 0; j < 5; j++) {
      const z = 109.4 + j * 3.49;
      b.tint(wood).side('wall', 2.65, z, z + 2.99, court + y - .09, court + y + 2.36, 1);
      b.window = [rand(), WINDOW_KIND.home];
      b.tint('#cfa979').side('glass', 2.69, z + .09, z + 2.91, court + y, court + y + 2.24, 1);
      b.tint(white).side('wall', 2.71, z + 1.47, z + 1.56, court + y, court + y + 2.28, 1);
    }
  }
  roof(b, -11.47, 3, 108.48, 130.54, court + 10.13, 2.66);
  for (const h of [3.28, 6.52]) {
    const y = court + h;
    b.tint(white).box('wall', -11.54, 3.04, y - .12, y + .18, 107.87, 109);
    for (const rail of [.39, 1.09])
      b.tint(wood).box('wall', -11.36, 2.96, y + rail, y + rail + .092, 107.88, 108.04);
    for (let j = 0; j <= 26; j++) {
      const x = -11.22 + j * .54;
      b.tint(wood).front('wall', x - .052, x + .052, y + .15, y + 1.12, 107.91);
    }
  }
  for (let j = 0; j <= 3; j++) {
    const x = -11.17 + j * 4.6;
    b.tint(white).box('wall', x - .14, x + .14, court - 8, court + 9.96, 107.91, 108.2);
  }

  const x0 = 42, x1 = 77;
  b.tint('#817362').box('stone', x0, x1, court - 10, court + .8, 110, 126.6);
  b.tint('#f4e6ce').box('wall', x0, x1, court + .8, court + 11.88, 110, 126.6);
  for (let j = 0; j < 10; j++) {
    const x = x0 + 3.5 * j;
    b.tint(wood).box('wall', x - .129, x + .129, court + .44, court + 11.77, 109.57, 110);
    for (const y of [1.45, 5.03, 8.73]) panes(b, rand, x + 1.75, court + y, 110, 2.68, wood);
  }
  for (const y of [4.28, 7.92, 11.57]) {
    b.tint(wood).box('wall', 41.66, 77.34, court + y - .17, court + y + .14, 109.51, 110);
    b.tint(pine).box('roof', 41.29, 77.71, court + y + .09, court + y + .29, 109.19, 110);
  }
  for (const k of sides) {
    const x = k === 1 ? x1 : x0;
    for (const h of [1.45, 5.03, 8.73]) {
      const y = court + h;
      for (let i = 0; i < 4; i++) {
        const z = 110.76 + 4 * i;
        b.tint(wood).side('wall', x + .061 * k, z, z + 2.95, y - .13, y + 2.47, k);
        b.window = [rand(), WINDOW_KIND.home];
        b.tint('#caba9b').side('glass', x + .123 * k, z + .16, z + 2.79, y + .04, y + 2.33, k);
        b.tint(wood).side('wall', x + .16 * k, z + 1.43, z + 1.52, y, y + 2.34, k);
      }
      b.tint(wood).side('wall', x + .13 * k, 109.52, 126.61, y + 2.67, y + 2.97, k);
    }
  }
  roof(b, 41.71, 77.29, 109.7, 126.9, court + 12, 4.13);
  b.tint(wood).box('wall', 38.81, 44, court, court + 3.31, 126.58, 127.81);
  b.tint(pine).gableRoof('roof', 38.13, 44.27, 126.09, 128.25, court + 3.31, .82);
}


function forecourt(b: CityMeshBuilder, rand: Random) {
  b.tint('#847d70').box('stone', -11.4, 77.16, court - 10, court - .13, 116, 142);
  b.tint('#b8ab95').flat('ground', -11.4, 77.16, 116, 142, court);
  b.tint('#867865').front('stone', -11.4, 77.16, court - .16, court, 116);
  // A low garden pool with a run of dark edging stones.
  const x = 32.4, z = 121.53;
  b.tint('#5f793e').box('ground', 26.9, 38.34, court, court + .21, 116.84, 125.84);
  const at = (i: number): Vec3 => [x + Math.cos(i * Math.PI / 14) * 3.79, court + .27, z + Math.sin(i * Math.PI / 14) * 2.65];
  for (let i = 0; i < 28; i++) {
    const p = at(i);
    face(b.tint('#8fb0a7'), 'water', [[x, court + .27, z], p, at(i + 1)]);
    rock(b, p, .47 + rand() * .17, .26 + rand() * .18, i % 3 === 0, rand);
    if (i % 3) b.plant(FLORA_KIND.bush, x + (p[0] - x) * 1.28, court + .13,
      z + (p[2] - z) * 1.28, rand() * 6, .77 + rand() * .44, .16, .33, .08, i + 141);
  }
  lamp(b, 5.08, court, 117.51, 2.76);
  lamp(b, 26.12, court, 117.51, 2.76);
}

function garden(b: CityMeshBuilder, layout: PeriodCityLayout, rand: Random) {
  const at = poseAt(layout.course, KANAYA), c = Math.cos(at.heading), s = Math.sin(at.heading);
  // Here the hillside rolls too steeply between ground vertices to
  // sample the continuous surface. Place roots on the rendered triangle
  // instead, using the 8 m grid and diagonal of createArcadeGround.
  function root(x: number, z: number) {
    const wx = at.x - x * s + z * c, wz = at.z - x * c - z * s;
    const x0 = Math.floor(wx / 8) * 8, z0 = Math.floor(wz / 8) * 8;
    const u = (wx - x0) / 8, v = (wz - z0) / 8, height = layout.vegetationGroundHeightAt;
    const a = height(x0, z0), d = height(x0 + 8, z0 + 8);
    const middle = u > v ? height(x0 + 8, z0) : height(x0, z0 + 8);
    if (a === null || d === null || middle === null) return null;
    return a * (1 - Math.max(u, v)) + middle * Math.abs(u - v) + d * Math.min(u, v);
  }
  // The last row of dark conifers closes the view behind the gallery
  // at the outer edge of the ground mesh.
  for (let x = -10; x < 75; x += 5.1) {
    const z = 143.3 + rand() * 1.38, y = root(x, z);
    if (y !== null) b.plant(FLORA_KIND.cedar, x, y - at.y - .72, z, rand() * 6, 1.35 + rand() * .71, .1, .25, .1, 137 + x);
  }
  for (const [x, z] of [[6, 99], [44.2, 91.7]]) {
    const y = root(x, z);
    if (y === null) continue;
    if (layout.course.storySummer) b.plant(FLORA_KIND.beech, x, y - at.y - .42, z, x, 1.19, .14, .33, .11, z);
    else b.plant(FLORA_KIND.sakura, x, y - at.y - .42, z, x, 1.05, 1.15, .74, .84, z);
  }
  for (let v = 19; v < 108; v += 5.2) {
    for (let u = -12; u < (v < 55 ? 27 : 77); u += 5.7) {
      const x = u + (rand() - .5) * 2.1, z = v + (rand() - .5) * 2.9;
      const offset = Math.abs(x - kanayaDrive(z).x);
      if (offset < 6.85 || (z > 101 && (x < 5 || x > 37))
        || (Math.abs(x - 6) < 5 && Math.abs(z - 99) < 5) || (Math.abs(x - 44.2) < 5 && Math.abs(z - 91.7) < 5)) continue;
      const h = root(x, z);
      if (h === null) continue;
      // Keep a break in the canopy through which to see the upper galleries.
      const lower = Math.abs(x - z * .16) < 9 && z > 30;
      if (!lower && rand() < .65) {
        const kind = rand() < .52 ? FLORA_KIND.cedar : rand() < .57 ? FLORA_KIND.maple : FLORA_KIND.beech;
        b.plant(kind, x, h - at.y - .58, z, rand() * 6, .77 + rand() * .83, .12, .29, .11, Math.floor(rand() * 9999));
      } else {
        b.plant(FLORA_KIND.bush, x, h - at.y - .29, z, rand() * 6, 1 + rand() * 1.63, .14, .28, .07, Math.floor(rand() * 9999));
      }
    }
  }
  // The front garden is held above the pavement by its own retaining wall.
  for (const [x, z, scale] of [[-13.1, 13.52, .93], [16.45, 13.47, .89], [24.1, 14.19, 1.07]]) {
    b.plant(x < 0 ? FLORA_KIND.pine : FLORA_KIND.maple, x, .87, z, 4.7 * rand(), scale, .15, .34, .13, 31 + x);
  }
}

export const kanaya = buildWhole(kanayaSlices);
export function* kanayaSlices(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  if (!layout.street.nikkoStations || from > KANAYA || to <= KANAYA) return;
  const at = poseAt(layout.course, KANAYA), rand = seeded(1893);
  const print = b.print, window = b.window;
  b.frame(at.x, at.y, at.z, at.heading + Math.PI / 2);
  incline(b, rand);
  yield;
  entrance(b, rand);
  yield;
  for (const x of [-11.86, 13.08]) flowerBox(b, x, 1.259, 8.18, !layout.course.storySummer, x);
  forecourt(b, rand);
  yield;
  mainHouse(b, rand);
  yield;
  annex(b, rand);
  yield;
  garden(b, layout, rand);
  b.window = window;
  b.print = print;
  b.frame(0, 0, 0, 0);
}
