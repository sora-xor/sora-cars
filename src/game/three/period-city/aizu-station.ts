import { Color } from 'three';
import { parkedCar } from './buildings';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, WINDOW_KIND } from './geometry';
import { aizuStationSquare, seeded, type PeriodCityPose } from './layout';
import { signIndex, signPrint, siteBoard, verticalIndex } from './signs';
import { stationBus } from './station-bus';

/** Aizu-Wakamatsu before the 2001 remodelling. Dimensions and colours are
 * estimates from the aerial and photographs in aizu-wakamatsu-1986.md.
 * The long side of the 1961 station follows the tracks, oblique to the street. */
const TRACK_YAW = 1.43;
const cream = '#e7ddc3', steel = '#5b5958', kerb = '#b9b5ac';

/** Paired patches let a lamp light both sides of the kerb. Its raised
 * stone walk obscures the patch at road level. */
function lamplight(b: CityMeshBuilder, x: number, z: number, y: number, reach: number): void {
  b.print = [0, 0, 1, 1];
  b.colour.setRGB(1.24, 0, 4.6);
  for (const side of [-1, 1]) b.flat('pool', x - reach, x + reach, z, z + reach * side, y);
}

function canopy(b: CityMeshBuilder, x0: number, x1: number, z: number, depth: number, y: number): void {
  b.tint('#336969').box('metal', x0, x1, y, y + .39, z, z + depth);
  b.tint(cream).front('floodlit', x0, x1, y + .05, y + .31, z - .025);
  b.colour.setRGB(.5, .42, .32);
  b.soffit(x0, x1, z, z + depth, y);
  for (let x = x0 + 1; x < x1; x += 6) {
    b.tint(cream).box('floodlit', x - .12, x + .12, .13, y, z + .71, z + .95);
    b.tint(steel).box('metal', x - .16, x + .16, .13, .81, z + .67, z + .99);
  }
  b.print = [0, 0, 1, 1];
  b.colour.setRGB(.52, 0, depth);
  b.flat('pool', x0, x1, z + depth, z, .18);
  b.colour.setRGB(1.15, 0, 6);
  b.flat('pool', x0, x1, z, z - 6, .035);
}

function jnrHall(b: CityMeshBuilder, random: () => number): void {
  b.tint(kerb).box('stone', -64, 32, 0, .15, -7, 21);
  b.tint('#cfc5b2').box('floodlit', -60, 30, .15, 8.38, 0, 20);
  b.tint(steel).box('metal', -60.35, 30.35, 8.36, 8.62, -.45, 20.4, '');
  b.tint(cream).box('wall', -60.25, 30.25, 8.61, 9.13, -.23, 20.3);
  for (let x = -57; x < 30; x += 6) {
    // A double door and glazed transom in each entrance bay.
    const entrance = Math.abs(x) < 6;
    b.window = [random() * .46, entrance ? WINDOW_KIND.hall : WINDOW_KIND.shop];
    b.tint('#73593f').front('glass', x - 2.72, x + 2.72, entrance ? .18 : .61, 3.95, -.05);
    b.tint(steel).front('metal', x - 2.78, x + 2.78, 2.6, 2.75, -.1);
    for (const dx of [-1.35, 0, 1.35]) b.front('metal', x + dx - .07, x + dx + .07, .18, 3.94, -.13);
    if (entrance) continue;
    b.window = [random(), WINDOW_KIND.office];
    b.tint('#504439').front('glass', x - 2.65, x + 2.65, 5.45, 7.84, -.05);
    b.tint(steel).front('metal', x - 2.69, x + 2.69, 7.28, 7.37, -.09);
    for (const dx of [-1.34, 0, 1.34]) b.front('metal', x + dx - .05, x + dx + .05, 5.45, 7.84, -.1);
    b.tint(cream).box('wall', x - 2.76, x + 2.76, 5.25, 5.45, -.34, 0);
  }
  for (let z = 1; z < 18; z += 3) {
    for (const y of [.85, 5.45]) {
      b.window = [random(), WINDOW_KIND.office];
      b.tint('#564638').side('glass', 30.06, z, z + 2.2, y, y + 2.11, 1);
      b.tint(steel).side('metal', 30.1, z + 1.04, z + 1.16, y, y + 2.11, 1);
    }
  }
  canopy(b, -56, 29, -5.4, 5.4, 4.08);
  b.tint(steel).box('metal', -6.15, 6.15, 5.18, 8.26, -.61, 0, '');
  b.print = siteBoard('aizuStation');
  b.tint(cream).front('sign', -5.96, 5.96, 5.33, 8.11, -.65);

  // Rooftop service rooms and advertising frames. 花春 is visible in a
  // late-Shōwa photograph. The second panel uses a fictional period print.
  for (const x of [-46, -11, 16]) {
    b.tint('#b9afa2').box('wall', x - 6, x + 6, 9.13, 11.4, 8, 16);
    b.tint(steel).box('metal', x - 6.26, x + 6.26, 11.36, 11.58, 7.74, 16.26);
  }
  for (const [x, half, print] of [[-18, 6, siteBoard('aizuSake')], [13, 5, signPrint('board', signIndex('board', '東雲電気'))]] as const) {
    for (const dx of [-half + .4, 0, half - .4]) b.tint(steel).box('metal', x + dx - .1, x + dx + .1, 9.13, 14, 1.5, 1.72);
    b.tint(steel).box('metal', x - half, x + half, 9.81, 14.6, 1, 1.5, '');
    b.print = print;
    b.tint(cream).front('sign', x - half + .15, x + half - .15, 9.96, 14.45, .96);
  }
  // The platform roofs, their open ends and overhead line supports project
  // past both ends of the station. Keep their silhouettes low against Bandai.
  for (const z of [26, 41]) {
    b.tint(kerb).box('stone', -88, 44, 0, .85, z - 3.5, z + 3.5);
    for (let x = -83; x <= 44; x += 9) b.tint(steel).box('metal', x - .16, x + .16, .84, 4.65, z - .25, z + .25);
    b.tint('#616b6a').gableRoof('roof', -88, 44, z - 3.5, z + 3.5, 4.36, .62);
  }
  for (let x = -84; x < 46; x += 32) {
    for (const z of [22, 50]) b.tint(steel).box('metal', x - .16, x + .16, 0, 8.7, z, z + .32);
    for (const y of [7.73, 8.54]) b.box('metal', x - .14, x + .14, y, y + .15, 22, 50.32, '');
    for (let z = 24; z < 50; z += 2) b.side('metal', x, z, z + .09, 7.74, 8.6, 1);
  }
  // Service sheds at the north end and across the tracks. Freight
  // handling at the station continued into the 1990s.
  for (const [left, right, z, height] of [[-92, -66, -7, 6.4], [-90, -46, 60, 7], [-44, 2, 60, 8.3], [4, 47, 60, 7.6]]) {
    b.tint('#817c71').box('wall', left, right, 0, height, z, z + 13);
    b.tint('#465654').gableRoof('roof', left, right, z, z + 13, height, 1.76);
    for (let x = left + 1; x < right - 4; x += 5) {
      b.window = [((x + 93) % 13) / 13, WINDOW_KIND.office];
      b.tint('#443b33').front('glass', x, x + 3.9, height - 2.05, height - .63, z - .06);
      b.tint('#484744').front('metal', x, x + 3.9, .03, height - 2.39, z - .07);
    }
  }
}

function taxiPool(b: CityMeshBuilder): void {
  const fleet = ['#25242a', '#a52d28', '#fff3d1', '#23272f'];
  for (const x of [-24, -21, -18, -15, -12, -9, 9, 12, 15, 18]) {
    b.tint(cream).flat('metal', x - 1.58, x - 1.42, -18, -12, .024);
    if (x === -12 || x === 15) continue;
    parkedCar(b, x, -17.4, new Color(fleet[Math.abs(x / 3) % fleet.length]));
    b.colour.setRGB(1, .74, .35);
    b.box('lamp', x - .21, x + .21, 1.36, 1.51, -15.19, -14.97);
  }
  for (let x = -2; x < 2; x += .9) b.tint(cream).flat('metal', x, x + .46, -12.3, -7.35, .024);
  for (const x of [-27, 21]) squareLamp(b, x, -6.3);
  b.tint(cream).flat('metal', -48, 26, -20.25, -20, .024);
  for (let x = -48; x < 25; x += 7) b.flat('metal', x, x + 3.6, -24.09, -23.91, .024);
  b.tint(kerb).box('stone', -45, -5, 0, .15, -34, -30);
  canopy(b, -44, -6, -33.7, 3.4, 3.25);
  for (const x of [-35, -15]) {
    b.print = siteBoard('aizuBus');
    b.tint(cream).front('sign', x - 2.1, x + 2.1, 2.58, 3.56, -33.74);
  }
}

function squareLamp(b: CityMeshBuilder, x: number, z: number, walk = true): void {
  lamplight(b, x, z, .037, 5.6);
  if (walk) lamplight(b, x, z, .17, 2.4);
  b.tint(kerb).cylinder('stone', x, 0, z, .24, .85, 8);
  b.tint(steel).cylinder('metal', x, .12, z, .1, 6.83, 7);
  b.box('metal', x - .93, x + .93, 6.86, 7.05, z - .08, z + .08, '');
  for (const a of [x - .79, x + .79]) {
    b.tint('#dad5c9').box('metal', a - .24, a + .24, 6.88, 7.13, z - .28, z + .28);
    b.colour.setRGB(1.65, 1.23, .72);
    b.cylinder('lamp', a, 6.62, z, .225, .27, 8, false);
    b.flat('lamp', a - .16, a + .16, z - .16, z + .16, 6.62, -1);
  }
}

/** Ekimae Park opened in 1970. Low flower beds frame the fountain,
 * leaving the diagonal from the first corner to the station open. */
function park(b: CityMeshBuilder, random: () => number, autumn: boolean): void {
  b.tint(kerb).box('stone', 18, 60, 0, .15, 1.8, 20);
  for (const x of [28, 41, 54]) lamplight(b, x, 12, .172, 7.2);
  b.tint('#776d65').cylinder('stone', 41, .15, 12, 4.2, .53, 28);
  b.tint(cream).cylinder('stone', 41, .68, 12, 4.32, .17, 28);
  b.tint('#415766').cylinder('water', 41, .85, 12, 4.01, .023, 28);
  b.tint(kerb).cylinder('stone', 41, .86, 12, .62, 1.12);
  b.cylinder('stone', 41, 1.98, 12, 1.44, .23, 20);
  b.tint('#738f98').cylinder('water', 41, 2.21, 12, 1.34, .03, 20);
  for (const x of [33, 49]) {
    for (const z of [9, 14]) {
      for (const foot of [z, z + 1.5]) b.tint(steel).box('metal', x - .23, x + .23, .15, .57, foot, foot + .1);
      for (const dx of [-.22, 0, .22]) b.tint('#966038').box('wall', x + dx - .09, x + dx + .09, .57, .65, z - .2, z + 1.8);
    }
  }
  for (const [x, z, pine] of [[23, 6, true], [29, 15, false], [54, 7, false], [55, 16, true],
    [35, 64, true], [48, 69, false], [63, 39, false], [78, 43, true]] as const) {
    b.tint(kerb).box('stone', x - 3.7, x + 3.7, 0, .52, z - 1.62, z + 1.62);
    b.tint('#665747').flat('ground', x - 3.5, x + 3.5, z - 1.42, z + 1.42, .54);
    for (let i = -3; i <= 3; i++) {
      b.plant(FLORA_KIND.bush, x + i, .54, z - .65, random() * 6, .83, .13, .3, .05, i + 3);
      b.plant(FLORA_KIND.grass, x + i, .54, z + .83, random() * 6, 1.1, .33, .45, .1, i + 4);
    }
    const gold = .19 + random() * .3;
    const tint: [number, number, number] = autumn ? [.83, gold, .04] : [.23, .42, .08];
    if (pine) b.plant(FLORA_KIND.pine, x, .54, z, random() * 6, .78, .13, .26, .11, 5);
    else b.plant(FLORA_KIND.maple, x, .54, z, random() * 6, .85, ...tint, 3);
  }
  for (const x of [19, 58]) squareLamp(b, x, 18);
  for (const [x, z] of [[59.7, 38], [31.7, 63], [81.3, 42], [51.3, 68]]) squareLamp(b, x, z, false);
}

/** Painted breaks at the junction leave room for a bus turning out.
 * The parallel refuges and their rails guide pedestrians across the
 * diagonal approach to the taxi rank. */
function approach(b: CityMeshBuilder): void {
  b.tint(cream);
  for (const z of [-5.8, 5.8]) b.flat('metal', 7, 58, z - .11, z + .11, .024);
  for (let x = 12; x < 56; x += 8) b.flat('metal', x, x + 4.3, -.105, .105, .024);
  for (const x of [4, 58]) {
    for (let z = -5.22; z <= 5; z += .9) b.flat('metal', x, x + 3.57, z, z + .44, .024);
  }
  for (const side of [-1, 1]) {
    const z = side * 7.63;
    b.tint(kerb).box('stone', 13, 42, 0, .15, z - 1.3, z + 1.3);
    b.tint(cream).flat('metal', 13, 42, z - 1.3, z - 1.04, .162);
    b.flat('metal', 13, 42, z + 1.04, z + 1.3, .162);
    const rail = z - side * .91;
    for (let x = 17; x <= 38; x += 3) b.tint('#b4b0a2').box('metal', x - .06, x + .06, .15, 1.09, rail - .06, rail + .06);
    for (const y of [.58, 1.02]) b.tint(cream).box('metal', 17, 38, y, y + .095, rail - .04, rail + .04, '');
    squareLamp(b, side > 0 ? 14 : 41, z);
  }
}

/** Low, narrow premises with occasional taller concrete offices. Draw
 * the edges of the square only. The regular town takes over at the grid. */
function frontage(b: CityMeshBuilder, length: number, random: () => number, shops: readonly string[], corner?: string): void {
  b.tint(kerb).box('stone', 0, length, 0, .15, -3.4, 16);
  let i = 0;
  for (let x = .4; x < length - 6; i++) {
    const width = Math.min(7 + random() * 8, length - x - .4), end = x + width;
    const depth = 11 + random() * 4, floors = random() < .52 ? 2 : 3 + Math.floor(random() * 2);
    const y = 1.3 + floors * 3.17, z = random() * 1.8;
    b.tint(['#c9bba1', '#93816f', '#dcd6cb', '#866149'][Math.floor(random() * 4)]!).box('wall', x, end, .14, y, z, depth);
    const gable = floors === 2 && random() < .6;
    if (gable) b.tint('#534b49').gableRoof('roof', x, end, z, depth, y, 1.71);
    else {
      b.tint('#bfb1a2').box('stone', x - .2, end + .2, y - .32, y + .12, z - .33, depth + .24, '');
      b.tint('#6a655f').box('metal', x + 1.1, x + 4.4, y + .12, y + 1.69, z + 4, z + 7);
    }
    const bays = Math.floor(width / 2.6), bay = width / bays;
    for (let j = 0; j < bays; j++) {
      const left = x + j * bay;
      b.window = [random() * .78, WINDOW_KIND.shop];
      b.tint('#795231').front('glass', left + .24, left + bay - .24, .42, 2.98, z - .065);
      for (let floor = 1; floor < floors; floor++) {
        const base = 1.62 + floor * 3.17;
        b.window = [random(), gable ? WINDOW_KIND.home : WINDOW_KIND.office];
        b.tint('#4a4038').front('glass', left + .42, left + bay - .42, base, base + 1.72, z - .065);
        b.tint(steel).front('metal', left + bay / 2 - .057, left + bay / 2 + .057, base, base + 1.72, z - .1);
      }
    }
    // The driver's view from the grid is along the cross street and
    // catches the side walls of the shops by the pedestrian crossing.
    const atEnd = end + 8 >= length;
    if (!i || atEnd) {
      const side = i ? 1 : -1, edge = i ? end : x;
      for (let v = z + 1; v < depth - 2.3; v += 2.88) {
        for (let floor = 0; floor < floors; floor++) {
          const h = floor ? 1.62 + floor * 3.17 : .56;
          b.window = [random() * .75, floor ? WINDOW_KIND.home : WINDOW_KIND.shop];
          b.tint('#654332').side('glass', edge + .057 * side, v, v + 2.15, h, h + (floor ? 1.79 : 2.28), side);
          b.tint(steel).side('metal', edge + .09 * side, v + 1, v + 1.1, h, h + (floor ? 1.79 : 2.28), side);
        }
      }
      if (corner && atEnd) {
        const signX = edge + .34;
        b.tint(steel).box('metal', edge, signX, 2.37, 7.33, z + .17, z + 1.68, '');
        b.print = signPrint('vertical', verticalIndex(corner));
        b.tint(cream).side('sign', signX + .035, z + .23, z + 1.62, 2.43, 7.27, 1);
      }
    }
    b.tint(gable ? '#68432f' : '#386162').box('metal', x, end, 3, 3.32, z - 1.32, z, '');
    b.colour.setRGB(.31, .26, .2);
    b.soffit(x, end, z - 1.3, z, 2.98);
    b.print = [0, 0, 1, 1];
    b.colour.setRGB(.82, 0, z + 3.4);
    b.flat('pool', x, end, z, -3.4, .17);
    if (shops[i]) {
      const mid = (x + end) / 2;
      b.print = signPrint('fascia', signIndex('fascia', shops[i]!));
      b.tint(cream).front('sign', mid - 2.34, mid + 2.34, 3.2, 4.32, z - 1.36);
    }
    if (!(i % 3)) squareLamp(b, x + 1, -2.8);
    x = end + .55 + random() * 1.3;
  }
}

export function buildAizuStation(b: CityMeshBuilder, start: PeriodCityPose, station: { x: number; z: number }, autumn: boolean): void {
  const print = b.print, window = b.window;
  const random = seeded(1961);
  // The last metres before the survey begins. Local +Z now runs back into
  // the square. Keep the race ribbon and its level at the first sample.
  const { yaw } = aizuStationSquare(start), s = Math.sin(yaw), c = Math.cos(yaw);
  function frame(x: number, z: number, turn: number): void {
    b.frame(start.x + x * c + z * s, start.y, start.z - x * s + z * c, yaw + turn);
  }
  frame(0, 0, 0);
  const w = start.width;
  // Carry the darker Ōmachi-dōri tarmac past the stop line. The apron
  // picks up a little more reflection from the lit station front.
  b.tint('#605b61').flat('metal', -54, -w, 0, 220, 0);
  b.flat('metal', w, 194, 0, 220, 0);
  b.tint('#272438').flat('metal', -w, w, 0, 21, 0);
  b.tint('#46424e').flat('metal', -w, w, 21, 220, 0);
  b.tint(cream);
  for (const x of [-w, w]) {
    b.flat('metal', x - .09, x + .09, 0, 21, .021);
    b.flat('metal', x - .09, x + .09, 53, 175, .021);
  }
  for (let z = 2; z < 170; z += 9) if (z < 17 || z > 52) b.flat('metal', -.09, .09, z, z + 4, .021);
  for (let x = -w + .48; x < w - .45; x += .86) b.flat('metal', x, x + .44, 21, 24.5, .021);
  b.flat('metal', 0, w, 19.2, 19.59, .021);
  b.flat('metal', 17, 60, 21.08, 21.31, .021);
  for (let x = 69; x < 109; x += 3.2) b.flat('metal', x, x + .16, 25, 30.7, .021);
  for (const x of [70.6, 80.2, 83.4, 96.2, 102.6]) parkedCar(b, x, 25.63, new Color(x > 81 ? '#2b2324' : '#cbc4ac'));
  park(b, random, autumn);
  frame(10, 34, -Math.atan2(2, 3));
  approach(b);
  frame(-10, 5, -Math.PI / 2);
  frontage(b, 162, random, ['純喫茶 夕凪', '小林薬局', '中華料理 龍門', '旅館 山水']);
  frame(158, 21, Math.PI);
  frontage(b, 94, random, ['居酒屋 さくら', '丸山時計店', '', '旅館 山水', '喫茶 白鳥', 'やきとり 鳥八', 'そば処 長寿庵'], 'みやげ');
  frame(-36, 186, 0);
  frontage(b, 159, random, []);
  frame(12, 166, Math.PI / 2);
  frontage(b, 105, random, ['松風書店', '寿司 政', '', 'とんかつ 平八', '喫茶 白鳥'], '会津塗');
  frame(53, 102, -Math.PI / 2);
  frontage(b, 61, random, []);
  b.tint('#416f61').box('metal', 0, 61, 3.55, 3.94, -3.4, 0, '');
  b.frame(station.x, start.y, station.z, TRACK_YAW);
  jnrHall(b, random);
  taxiPool(b);
  b.frame(station.x, start.y - .33, station.z, TRACK_YAW);
  for (const x of [-35, -15]) stationBus(b, x, -28.2, 'aizu');
  b.window = window;
  b.print = print;
  b.frame(0, 0, 0, 0);
}
