import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';
import { hydrangea } from './hakone-verge';
import { poseAt, seeded, type PeriodCityCourse, type PeriodCityLayout, type PeriodSide } from './layout';
import { MIYA, MIYA_FORK } from './miyanoshita-plan';
import { miyanoshitaStation } from './miyanoshita-station';
import { flowerBox } from './mountain-shops';
import { shopPools } from './shop-light';
import { shopTileIndex, shopTilePrint } from './shop-tiles';
import { siteBoard } from './signs';
import { paperLamp } from './town-eaves';
import { face } from './valley-bank';

const timber = '#543326', cream = '#eadac0', metal = '#514b49';
const signs = [-1, 1] as const;
type Board = Parameters<typeof siteBoard>[0];

// Pockets of frontage on the road below the station, with a narrow
// wedge of land at the near corner of the steep station lane.
type Front = readonly [number, PeriodSide, number, number, number, number, string, Board?];
const fronts: Front[] = [
  [5848, 1, 8.5, 6.2, 3, 2, 'townhouse'],
  [5860, 1, 7.6, 7, 3.7, 2, 'shutter'],
  [5874, 1, 10.3, 7.1, 3.1, 2, 'townhouse'],
  [5889, 1, 11.4, 8.2, 3, 2, 'pottery'],
  [5907, 1, 16.2, 10, 4, 3, 'inn', 'miyaBaths'],
  [5929, 1, 8, 6.4, 3.1, 2, 'wagashi'],
  [5941, 1, 10, 7, 2.8, 2, 'kissaten', 'miyaTea'],
  [5954, 1, 9.4, 6.7, 3.5, 2, 'tea'],
  [5965, 1, 8.1, 7, 3, 2, 'tobacco'],
  [5977, 1, 10.4, 6, 2.92, 2, 'souvenirs', 'miyaSouvenirs'],
  [5989, 1, 9.2, 4.3, 2.8, 2, 'lacquer', 'miyaWood'],
  [6009, 1, 8.3, 7, 3.15, 2, 'cameras', 'miyaPhoto'],
  [5910, -1, 9, 7, 3.2, 2, 'townhouse'],
  [5947, -1, 10.7, 7, 4, 2, 'shutter'],
  [5961, -1, 8, 7, 3, 2, 'bookshop'],
  [5978, -1, 10, 7.5, 3.2, 2, 'pharmacy'],
  [5992, -1, 9, 6.4, 3.25, 2, 'records'],
];

function roadFrame(b: CityMeshBuilder, course: PeriodCityCourse, p: number, side: PeriodSide, offset: number) {
  const a = poseAt(course, p), d = side * (a.width + offset);
  b.frame(a.x + d * Math.cos(a.heading), a.y, a.z - d * Math.sin(a.heading), a.heading + side * Math.PI / 2);
}

function shop(b: CityMeshBuilder, course: PeriodCityCourse, front: Front) {
  const [p, side, width, depth, setback, floors, tile, board] = front;
  const rand = seeded(p * 67), w = width / 2, wood = rand() < .45 ? '#483129' : '#7b4c30';
  const top = 3.63 + (floors - 1) * 2.91 + rand() * .53, flat = tile === 'shutter' || tile === 'records' || tile === 'kissaten';
  const plaster = [cream, '#cebaa5', '#b58269', '#c3b7a6', '#d8c7a2'][Math.floor(rand() * 5)]!;
  const inn = tile === 'inn', closed = tile === 'townhouse' || tile === 'shutter';
  roadFrame(b, course, p, side, setback);
  b.tint('#807569').box('stone', -w, w, -4, .29, -.45, depth);
  b.tint(plaster).box('wall', -w, w, .27, top, 0, depth, 't');
  if (flat) {
    b.tint(cream).box('wall', -w - .13, w + .13, top - .21, top + .18, -.17, depth + .2);
    b.tint('#8c8c80').box('metal', -.89, 1.27, top, top + .91, 1.43, 2.56);
  } else {
    b.gableEnds('wall', -w, w, 0, depth, top, depth * .21);
    b.tint(p % 3 ? '#554f4e' : '#496460').gableRoof('roof', -w, w, 0, depth, top, depth * .21, .61);
    b.tint(wood).box('wall', -w - .36, w + .36, top - .36, top - .13, -.61, .07, '');
    b.tint('#4a4442').box('roof', -w - .39, w + .39, top + depth * .21 - .08, top + depth * .21 + .14, depth / 2 - .15, depth / 2 + .15);
  }
  const rooms = Math.ceil(width / (flat ? 3.5 : 2.2)), pitch = (width - .54) / rooms;
  for (let j = 1; j < floors; j++) {
    const y = 3.53 + (j - 1) * 2.91;
    b.tint(wood).front('wall', -w, w, y + .15, y + .29, -.04);
    for (let i = 0; i < rooms; i++) {
      const x = -w + .27 + pitch * i, a = x + .12, d = x + pitch - .12;
      b.window = [rand(), rand() < .23 ? WINDOW_KIND.dark : WINDOW_KIND.home];
      b.tint(wood).front('wall', x, x + pitch - .03, y + .54, y + 2.43, -.065);
      b.tint('#f3cf9e').front('glass', a, d, y + .61, y + 2.33, -.093);
      b.tint(flat ? metal : wood).front('wall', (a + d) / 2 - .045, (a + d) / 2 + .045, y + .59, y + 2.39, -.119);
      if (!flat) {
        b.front('wall', x, x + pitch, y + 2, y + 2.08, -.12);
        b.front('wall', x - .05, x + .07, y + .33, y + 2.8, -.14);
      }
      if (inn || board === 'miyaWood') {
        for (let k = 0; k < 8; k++) {
          const u = x + k * pitch / 8;
          b.front('wall', u, u + .047, y + .24, y + 1.09, -.46);
        }
        b.box('wall', x, x + pitch, y + 1.07, y + 1.17, -.51, -.39);
      }
    }
    for (const s of signs) for (let z = .74; z + 1.32 < depth; z += 2.45) {
      b.window = [rand(), WINDOW_KIND.home];
      b.tint('#e2c597').side('glass', s * (w + .024), z, z + 1.32, y + .83, y + 2.13, s);
      b.tint(wood).side('wall', s * (w + .045), z + .63, z + .71, y + .83, y + 2.13, s);
    }
  }
  const bays = Math.max(1, Math.round(width / 4.75)), step = (width - .48) / bays;
  for (let k = 0; k < bays; k++) {
    const x = -w + .24 + k * step;
    b.print = shopTilePrint(shopTileIndex(tile));
    b.colour.setRGB(.1 + .69 * rand(), closed ? .47 : .95, rand() * .42);
    b.front('shop', x, x + step, .26, 2.91, -.08);
    b.tint(wood).box('wall', x - .11, x + .08, .26, 3.02, -.25, .01);
    b.front('wall', x, x + step, 2.36, 2.44, -.16);
    b.front('wall', x + step / 2, x + step / 2 + .075, .29, 2.41, -.15);
    if (!closed) b.wallLamp(x + step / 2, 2.7, -.62, .88, p - side * (x + step / 2));
  }
  const shade = tile === 'kissaten' ? '#294638' : tile === 'souvenirs' ? '#a93221' : flat ? '#627075' : wood;
  b.tint(shade).box('wall', -w - .13, w + .13, 2.85, 3.5, -1, .06, '');
  if (!flat) {
    face(b.tint('#474a48'), 'roof', [[-w - .23, 3.5, -1.14], [w + .23, 3.5, -1.14],
      [w + .23, 3.86, .07], [-w - .23, 3.86, .07]]);
  }
  if (board) {
    b.print = siteBoard(board);
    b.tint('#ffe3b1').front('sign', -1.8, 1.8, 2.87, 3.49, -1.021);
    if (board === 'miyaWood') {
      b.print = siteBoard('miyaCraft');
      b.tint(timber).box('wall', w - .18, w + .08, 3.36, 4.15, -1.71, .96, '');
      b.tint('#f8cc87').side('sign', w + .1, -1.65, .87, 3.4, 4.08, 1);
      b.print = siteBoard(board);
      b.tint('#ffdfa5').side('sign', -w - .056, .38, 3.85, 2.55, 3.34, -1);
    }
  }
  if (inn || tile === 'wagashi' || tile === 'tea') for (const s of signs)
    paperLamp(b, s * (w - .63), 2.85, -.8, tile !== 'tea', .84);
  if (closed || tile === 'kissaten') flowerBox(b, w - 1.18, .3, -.67, false, p);
  if (!closed) {
    b.colour.setRGB(.98, .74, .41);
    b.soffit(-w + .17, w - .17, -.96, -.03, 2.83);
    if (shopPools.value) {
      b.print = [0, 0, 1, 1];
      b.colour.setRGB(.31, .75, 2.41);
      // End each strip at the actual pavement, including the inside of
      // the curve where a straight projection would reach the asphalt.
      const a = poseAt(course, p), c = Math.cos(a.heading), s = Math.sin(a.heading);
      const edge = (x: number): Vec3 => {
        const point = poseAt(course, p - side * x), d = side * (point.width + .54);
        const u = point.x + d * Math.cos(point.heading) - a.x, v = point.z - d * Math.sin(point.heading) - a.z;
        return [-side * (s * u + c * v), point.y - a.y + .198, side * (u * c - v * s) - a.width - setback];
      };
      for (let k = 0; k < bays; k++) {
        const x = -w + .24 + k * step;
        face(b, 'pool', [[x, .2, -.15], [x + step, .2, -.15], edge(x + step), edge(x)]);
      }
    }
  }
}

function policeBox(b: CityMeshBuilder, course: PeriodCityCourse) {
  // A small street office on the triangular parcel across from the station.
  // A side window and the red globe make the corner visible on the approach.
  roadFrame(b, course, 5928, -1, 4.55);
  b.tint('#81796e').box('stone', -5, 5, -3, .23, -2.1, 9);
  b.tint('#ddcfb5').box('wall', -3.58, 3.58, .23, 3.49, 0, 6);
  b.tint('#42635d').gableRoof('roof', -3.58, 3.58, 0, 6, 3.49, 1.52);
  b.tint(cream).gableEnds('wall', -3.58, 3.58, 0, 6, 3.49, 1.52);
  b.window = [.26, WINDOW_KIND.lobby];
  for (const x of [-3.1, 1.11]) {
    b.tint('#b5ced1').front('glass', x, x + 2, .94, 2.55, -.028);
    b.tint('#4b5152').front('metal', x + .97, x + 1.03, .91, 2.6, -.057);
    b.front('metal', x, x + 2, 2.23, 2.29, -.064);
  }
  b.tint('#495455').box('metal', -.93, .93, .23, 2.61, -.07, .07);
  b.tint('#c6dfe6').front('glass', -.81, .81, .39, 2.47, -.082);
  b.tint(metal).front('metal', -.04, .04, .23, 2.58, -.09);
  b.box('metal', -1.81, 1.81, 2.58, 3.23, -.9, .08, '');
  b.print = siteBoard('miyaPolice');
  b.tint('#edf1e8').front('sign', -1.74, 1.74, 2.63, 3.19, -.93);
  b.tint(metal).cylinder('metal', -3.87, .19, -1.24, .048, 2.56);
  b.colour.setRGB(3.6, .055, .009);
  b.cylinder('lamp', -3.87, 2.74, -1.24, .173, .29);
  b.wallLamp(0, 2.6, -1.33, .83, 5928);
  for (const s of signs) {
    b.tint('#9fbdc5').side('glass', s * 3.609, .58, 2.89, .95, 2.56, s);
    b.tint(metal).side('metal', s * 3.62, 1.65, 1.72, .95, 2.56, s);
    hydrangea(b, [s * 4.33, .2, 1.52], -1, 6, 5928 + s);
  }
}

function busStop(b: CityMeshBuilder, course: PeriodCityCourse) {
  roadFrame(b, course, 5959, 1, 1.59);
  b.tint('#8a8374').cylinder('stone', 0, .09, 0, .29, .36, 8);
  b.tint('#ebdcbd').cylinder('metal', 0, .37, 0, .054, 2.28);
  b.tint('#a53627').box('metal', -.074, .074, 1.96, 2.56, -.4, .4);
  b.tint('#e5d5b4').box('metal', -.069, .069, .82, 1.81, -.29, .29);
  b.print = siteBoard('miyaBus');
  for (const s of signs) {
    b.tint('#f5ecd2').side('sign', s * .084, -.36, .36, 2.05, 2.46, s);
    for (let i = 0; i < 8; i++) b.tint(i ? metal : '#963e2c').side('metal', s * .076, -.24, .24,
      1.68 - .1 * i, 1.724 - .1 * i, s);
  }
}

/** Route 1 turns left. Route 138 continues towards Gotemba through
 * the gap on the right in the run-off, past the hotel entrance. */
function fork(b: CityMeshBuilder, course: PeriodCityCourse) {
  const at = poseAt(course, MIYA_FORK), c = Math.cos(at.heading), s = Math.sin(at.heading);
  b.frame(at.x, at.y, at.z, at.heading);
  const start = (f: number): Vec3 => {
    const a = poseAt(course, MIYA_FORK + 7 * f), d = a.width + .36;
    const x = a.x - d * Math.cos(a.heading) - at.x, z = a.z + d * Math.sin(a.heading) - at.z;
    return [x * c - z * s, a.y - at.y + .009, x * s + z * c];
  };
  let prev = start;
  for (let i = 0; i <= 12; i++) {
    const r = 5.22 - Math.min(1, i / 2) * 1.23, x = 11 + i * 4;
    const z = 2.6 + i * 2.4, y = .04 + i * .12;
    const next = (f: number): Vec3 => [-x + f * r * .5, y, z + f * r * .866];
    for (const side of signs) {
      const a = (t: number, lift = 0): Vec3 => {
        const [x, y, z] = prev(t * side);
        return [x, y + lift, z];
      };
      const d = (t: number, lift = 0): Vec3 => {
        const [x, y, z] = next(t * side);
        return [x, y + lift, z];
      };
      face(b.tint('#434044'), 'ground', [a(0), a(1), d(1), d(0)]);
      face(b.tint('#b3ae9d'), 'floodlit', [a(.89, .018), a(.923, .018), d(.923, .018), d(.89, .018)]);
      face(b.tint('#968879'), 'stone', [a(1), a(1, .18), d(1, .18), d(1)]);
      if (i === 0) continue;
      face(b.tint('#948979'), 'stone', [a(1, .18), a(1.42, .18), d(1.42, .18), d(1, .18)]);
      face(b, 'stone', [a(1.42, .18), a(1.42, -12), d(1.42, -12), d(1.42, .18)], [0, 0, side]);
      if (shopPools.value) {
        b.print = [.11, 0, .89, 1];
        b.colour.setRGB(.34 + .24 * Math.cos(i * 1.59), .34, 5);
        face(b, 'pool', [a(1, .028), d(1, .028), d(0, .028), a(0, .028)]);
      }
    }
    if (i > 0) face(b.tint('#b89245'), 'floodlit', [prev(-.014), prev(.014), next(.014), next(-.014)]
      .map(([x, y, z]): Vec3 => [x, y + .022, z]));
    prev = next;
  }
  // Set the marker back from the corner lamp and point both enamel
  // boards towards drivers climbing the last bend from the hotel.
  b.tint('#8b897a').cylinder('metal', -8.74, -.9, 12.1, .096, 6);
  for (const [i, name] of (['miyaGotemba', 'miyaAshi'] as const).entries()) {
    const h = 4.18 - i * .92;
    b.tint(metal).box('metal', -10.54, -6.94, h, h + .9, 11.91, 12.04, '');
    b.print = siteBoard(name);
    b.tint('#adbfdf').front('sign', -10.48, -7, h + .04, h + .86, 11.9);
  }
  b.frame(at.x - 11 * c + 2.6 * s, at.y, at.z + 11 * s + 2.6 * c, at.heading - Math.atan2(1, .6));
  kikkaso(b);
}

// Keep the same order of faces and lamp records across arbitrary chunk cuts.
type Site = [number, (b: CityMeshBuilder, course: PeriodCityCourse) => void];
const sites: Site[] = fronts.map(front => [front[0], (b, course) => shop(b, course, front)]);
sites.push([5928, policeBox], [5959, busStop], [MIYA, miyanoshitaStation], [MIYA_FORK, fork]);
sites.sort(([a], [b]) => a - b);

export function miyanoshita(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  if (!layout.street.hakone1986 || from > MIYA_FORK || to <= 5840) return;
  const { course } = layout, { window, print } = b;
  const contains = (p: number) => p >= from && p < to;
  for (const [p, build] of sites) if (contains(p)) build(b, course);
  b.window = window;
  b.print = print;
  b.frame(0, 0, 0, 0);
}

/** Kikka-sō's timber gate in the wedge of land between the two roads.
 * Local Z now heads along Route 138, with the hotel grounds on the left. */
function kikkaso(b: CityMeshBuilder) {
  b.tint('#817363').box('stone', 5.55, 15.6, -4, .46, 4.83, 24);
  b.tint('#aa9d8c').flat('ground', 5.51, 15.71, 4.86, 19, .48);
  for (const side of signs) {
    const x = 10.2 + 2.38 * side;
    b.tint('#b6aa96').box('stone', x - .29, x + .29, .43, .86, 6.42, 6.98);
    b.tint(timber).box('wall', x - .185, x + .185, .8, 3.86, 6.5, 6.91);
    b.box('wall', x - .13, x + .13, .45, 3.44, 8.64, 8.93);
    b.box('wall', x - .21, x + .21, 3.13, 3.39, 5.5, 9.22);
    b.colour.setRGB(1.25, .79, .28);
    b.box('lamp', x - .2, x + .2, 2.13, 2.77, 6.09, 6.47);
    b.tint(timber).box('wall', x - .25, x + .25, 2.77, 2.88, 6.01, 6.55);
    for (const y of [2.09, 2.44]) b.box('wall', x - .21, x + .21, y, y + .056, 6.04, 6.5);
    for (let j = 0; j < 15; j++) {
      const u = x + side * j * .164;
      b.tint('#774c2e').box('wall', u, u + .12, .46, 2.24, 6.69, 6.83);
    }
    hydrangea(b, [x + 1.58 * side, .4, 5.66], -1, 2, 414 + side);
  }
  b.tint(timber).box('wall', 6.89, 13.51, 3.36, 3.91, 6.58, 8.28);
  b.tint('#485454').gableRoof('roof', 6.87, 13.53, 5.86, 8.9, 3.78, 1.25, .6);
  b.box('roof', 6.34, 14.06, 4.89, 5.15, 7.21, 7.58);
  b.tint('#563b24').box('wall', 9.04, 11.36, 3.02, 3.85, 6.37, 6.69);
  b.print = siteBoard('kikkaso');
  b.tint('#f1c88f').front('sign', 9.14, 11.26, 3.1, 3.77, 6.34);
  b.wallLamp(10.2, 3.2, 6.28, .91, MIYA_FORK + 11);
  if (shopPools.value) {
    b.print = [0, 0, 1, 1];
    b.colour.setRGB(1.15, .14, 4.3);
    b.flat('pool', 5.9, 14.8, 5, 9.7, .502);
  }
  // The side street bends right behind a row of two-storey premises.
  for (let i = 0; i < 4; i++) {
    const z = .7 + 12.1 * i, h = .29 + i * .31;
    b.tint(i % 2 ? '#8a7055' : '#d3bfa7').box('wall', -15, -6.56, -4, h + 6.66, z, z + 11.49);
    b.tint('#4e5352').box('roof', -15.4, -6.07, h + 6.6, h + 6.87, z - .27, z + 11.75);
    b.tint(timber).box('wall', -6.62, -5.75, h + 2.66, h + 3.08, z, z + 11.49);
    for (let j = 0; j < 4; j++) {
      const u = z + .26 + j * 2.77;
      b.window = [((i * 7 + j * 5) % 13) / 13, WINDOW_KIND.home];
      b.tint(cream).side('glass', -6.52, u, u + 2.36, h + 3.87, h + 5.71, 1);
      b.tint(timber).side('wall', -6.48, u + 1.14, u + 1.22, h + 3.87, h + 5.71, 1);
    }
    for (const k of [0, 1]) {
      b.print = shopTilePrint(shopTileIndex(['pottery', 'souvenirs', 'shutter', 'lacquer'][i]!));
      b.colour.setRGB(.29, .77, .16);
      b.side('shop', -6.52, z + k * 5.6 + .22, z + k * 5.6 + 5.69, h, h + 2.68, 1);
    }
    b.tint('#716854').cylinder('metal', -5.17, h - .26, z + .32, .07, 4.75, 8);
    b.colour.setRGB(1.6, 1.23, .76);
    b.box('lamp', -5.31, -5.03, h + 4.47, h + 4.86, z + .17, z + .47);
  }
  // The continuing arm of the road leaves the field of view around
  // a wooded outcrop. Keep the road behind it open rather than capping it.
  const end = 48 * Math.hypot(1, .6);
  const bend = (t: number, off: number, up = 0): Vec3 => {
    const angle = t * .025, r = 40 + off;
    return [r * Math.cos(angle) - 40, 1.48 + .031 * t + up, end + r * Math.sin(angle)];
  };
  const rand = seeded(1895);
  for (let t = 0; t < 42; t += 3) {
    face(b.tint('#434044'), 'ground', [bend(t, -4), bend(t, 4), bend(t + 3, 4), bend(t + 3, -4)]);
    face(b.tint('#b89245'), 'floodlit', [bend(t, -.06, .03), bend(t, .06, .03),
      bend(t + 3, .06, .03), bend(t + 3, -.06, .03)]);
    for (const side of signs) {
      const u = 4 * side;
      face(b.tint('#978b7c'), 'stone', [bend(t, u, .17), bend(t, u, -18),
        bend(t + 3, u, -18), bend(t + 3, u, .17)], [-side, 0, 0]);
      // The road disappears into a bank. Carry the ground under the whole
      // grove even where this arm leaves the main road's terrain mesh.
      const bank = (d: number, out: number): Vec3 => bend(d, side * out, .12 + .25 * (out - 4));
      face(b.tint('#625942'), 'ground', [bank(t, 4), bank(t + 3, 4), bank(t + 3, 20), bank(t, 20)]);
      for (let row = 0; row < 3; row++) {
        const r = 6.16 + row * 4.4 + rand() * 2.22;
        const [x, y, z] = bank(t + rand() * 2.97, r);
        const shrub = row === 0;
        const kind = shrub ? FLORA_KIND.bush : rand() < .54 ? FLORA_KIND.cedar : FLORA_KIND.beech;
        b.plant(kind, x, y - .39, z, rand() * 6.28, (shrub ? 2.36 : .79) + .69 * rand(),
          .14, .26 + rand() * .11, .12, t * 4 + row);
      }
    }
  }
  for (let j = 0; j <= 9; j++) {
    const z = 17 + 4 * j, h = .024 * z;
    b.tint('#817768').box('stone', 5.85, 7.26, h - 2, h + 1.28, z, z + 4.07);
    b.tint(timber).box('wall', 6, 6.32, h + 1.27, h + 2.31, z, z + 4.07);
    b.tint('#5e5e59').box('roof', 5.89, 6.52, h + 2.28, h + 2.51, z, z + 4.07);
    b.tint('#696542').box('ground', 6.5, 16, h - 5, h + .42, z, z + 4.1);
    b.plant(j % 3 === 0 ? FLORA_KIND.pine : FLORA_KIND.maple, 10.77 + rand() * 2, h + .16,
      z + .6 + 2 * rand(), rand() * 6, .82 + .44 * rand(), .15, .37, .11, 54 + j);
    if (j % 3 === 1) {
      b.colour.setRGB(.72, .43, .15);
      b.box('lamp', 5.72, 5.93, h + 1.43, h + 2.08, z + .5, z + .82);
    }
  }
}
