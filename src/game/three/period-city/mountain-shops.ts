import { AWNING_VALANCE, awningFor, awningPrint, norenIndex } from './awnings';
import { hangNoren } from './noren';
import { PAPER_LIGHT, WINDOW_KIND, type CityMeshBuilder, type Vec3 } from './geometry';
import { hashInts, type PeriodLot } from './layout';
import { exposedEnd, fitAlley } from './hashira';
import { mountainHouse } from './house-court';
import type { GroundSampler } from './forecourts';
import { lightBay } from './asahi';
import { bronzeLamp, rainGallery, reedShade } from './amadare';
import { coffeeWindow, drinks } from './koharu';
import { shopCask } from './suzukaze';
import { galleryDisplay } from './kogishi';
import { upperGallery } from './mukuri';
import { fitRail } from './kairo';
import { porchScreen, snowWindow } from './tategu';
import { fitShelf, weatherboards } from './kumiko';
import { displayBay, stain } from './komorebi';
import { shopTileIndex, shopTilePrint } from './shop-tiles';
import { boxIndex, neonPrint, noboriIndex, printSlice } from './signs';
import { paperLamp } from './town-eaves';
import { paintedFront, paintedQuad, paintedSide, type InnArt } from './painted-shops';
import { balconyPlanter, diningScreen, supper, supperHouse } from './yumoto-supper';

const CEDAR = '#713826', LACQUER = '#a44b2b', BRONZE = '#462727', GOLD = '#ffc36c';
const SIDES = [-1, 1] as const;

/** The small pots in front of the Nikkō shops and purple hydrangeas under Hakone's
 * lamps. Each leaf has a folded spine. The flower heads break up into little facets. */
export function flowerBox(b: CityMeshBuilder, x: number, y: number, z: number, spring: boolean, seed: number): void {
  if (b.frontage?.garden(x, y, z, spring, seed)) return;
  b.tint('#694037').box('metal', x - .46, x + .46, y === 0 ? -.16 : y, y + .41, z - .205, z + .205);
  b.tint('#ad643c').box('metal', x - .5, x + .5, y + .36, y + .45, z - .23, z + .23);
  for (const dx of [-.36, .36]) b.tint('#372638').box('metal', x + dx - .032, x + dx + .032, y + .03, y + .37, z - .216, z + .216, 'bt');
  for (let j = 0; j < 14; j++) {
    const a = seed + j * 2.4, c = Math.cos(a), s = Math.sin(a);
    const xx = x + Math.sin(j * 4.31) * .33, h = y + .53 + (j % 4) * .072;
    const tip: Vec3 = [xx + .29 * c, h - .11, z + .34 * s];
    const mid: Vec3 = [xx + .13 * c, h + .052, z + .18 * s];
    for (const side of SIDES) {
      const edge: Vec3 = [mid[0] + side * s * .104, h - .03, mid[2] - side * c * .104];
      b.tint(side > 0 ? '#8f9f38' : '#496229');
      b.face('floodlit', [[xx, y + .42, z], edge, mid], [c * .71, .7, s * .71]);
      b.face('floodlit', [mid, edge, tip], [c * .71, .7, s * .71]);
    }
  }
  const pink = ['#ff91ae', '#f05880', '#ffd4bf'], purple = ['#9c83f2', '#8262bf', '#dd91c9'];
  for (let j = 0; j < 7; j++) {
    const a = seed + j * 2.4, xx = x + .39 * Math.sin(a), zz = z + .21 * Math.cos(a);
    const h = y + .66 + .22 * Math.sin(j * 2.1) ** 2, r = .105 + .024 * (j % 3);
    for (let k = 0; k < 5; k++) {
      const angle = a + 1.257 * k, c = Math.cos(angle), s = Math.sin(angle);
      const p = (u: number, v: number): Vec3 => [xx + (c * u - s * v) * r, h + .4 * u * r, zz + (s * u + c * v) * r];
      b.tint((spring ? pink : purple)[(j + k) % 3]!);
      b.face('floodlit', [[xx, h - r * .7, zz], p(1, -.61), p(1.1, .05), p(.79, .66)], [c * .98, -.2, s * .98]);
      b.face('floodlit', [p(1, -.61), p(.79, .66), [xx, h + r, zz]], [c * .58, .81, s * .58]);
      // The small florets around each head break its outline against the shop light.
      const py = h + ((j + k) % 3 - 1) * .38 * r;
      const petal = (u: number, v: number): Vec3 => [xx + (c - s * u) * r, py + r * v, zz + (s + c * u) * r];
      b.tint((spring ? pink : purple)[(j + k + 2) % 3]!);
      b.face('floodlit', [petal(-.5, .35), petal(0, -.29), petal(.47, .29), petal(.055, .68)], [c * .96, .28, s * .96]);
    }
  }
}

/** A freestanding menu. Both faces lean out on their hinges, with a replaceable
 * printed panel on the left and a vertical price list on the blackboard. */
function menu(b: CityMeshBuilder, x: number, z: number, word: string, seed: number): void {
  const height = 1.38 + .08 * (seed % 4);
  for (const s of SIDES) {
    const point = (u: number, h: number, inset = 0): Vec3 =>
      [x + s * (.32 - h * .18 + inset), h, z - s * u];
    const board = (left: number, right: number, bottom: number, top: number, depth: number, material: 'neon' | 'metal' | 'lamp' = 'metal') => {
      b.face(material, [point(left, bottom, depth), point(right, bottom, depth), point(right, top, depth),
        point(left, top, depth)], [s * .984, .177, 0]);
    };
    b.tint(seed % 2 ? '#c46b39' : '#733d2b');
    board(-.47, .47, .16, height, 0);
    for (const edge of [-.47, .39]) board(edge, edge + .08, -.14, .19, 0);
    b.tint('#251f29');
    board(-.409, .409, .226, height - .076, .008);
    b.print = neonPrint('nobori', noboriIndex(word));
    b.colour.setRGB(.23, 4, .71);
    board(-.37, .014, .265, height - .113, .02, 'neon');
    for (let row = 0; row < 6; row++) {
      b.tint(row === 0 ? '#f28e46' : '#c9a777');
      const h = height - .22 - row * .153;
      board(.075, row === 0 ? .36 : .21 + .037 * (row % 2), h - .037, h, .02, 'lamp');
      if (row) board(.295, .36, h - .037, h, .02, 'lamp');
    }
  }
  b.tint(BRONZE).box('metal', x - .085, x + .085, height - .04, height + .055, z - .515, z + .515, '');
  b.tint(GOLD).box('metal', x - .34, x + .34, .225, .272, z - .455, z - .425);
}

/** A cedar counter with a glass-fronted, illuminated case of wrapped sweets,
 * wooden trays and contrasting labels, below a split indigo shop curtain. */
function counter(b: CityMeshBuilder, x: number, z: number, seed: number): void {
  b.tint(CEDAR).box('metal', x - .98, x + .98, -.14, .78, z - .397, z + .397);
  for (let j = 0; j < 10; j++) {
    const a = x - .94 + j * .19;
    b.tint(LACQUER).front('metal', a, a + .148, .11, .74, z - .405);
  }
  b.colour.setRGB(.65, .255, .055);
  b.paperLight(PAPER_LIGHT.shoji, () => b.front('lamp', x - .95, x + .95, .81, 1.7, z + .35));
  const paper = ['#f7c396', '#b5361c', '#df9a39', '#7b955f', '#ffdda8'];
  for (let row = 0; row < 3; row++) {
    const h = .77 + row * .46;
    b.tint(BRONZE).box('metal', x - 1.01, x + 1.01, h, h + .092, z - .446, z + .405, '');
    b.colour.setRGB(.87, .36, .069);
    b.front('lamp', x - .98, x + .98, h + .025, h + .058, z - .453);
    if (row === 2) break;
    for (let j = 0; j < 5; j++) {
      const a = x - .9 + j * .37, high = h + .25 + .066 * ((seed + row + j) % 3);
      b.tint(paper[(j + row + seed) % 5]!).box('floodlit', a, a + .315, h + .09, high, z - .256, z + .2);
      b.tint('#ffe0a0').front('metal', a + .116, a + .2, h + .126, high, z - .267);
      b.tint('#f9d2ae').front('metal', a + .08, a + .26, h - .006, h + .102, z - .465);
    }
  }
  for (const a of [x - .96, x + .96]) b.tint(CEDAR).box('metal', a - .044, a + .044, .77, 1.78, z - .435, z - .35, 'bt');
}

const TRADES: Record<string, string> = {
  wagashi: '甘味処', souvenirs: 'みやげ', buns: '饅頭', tea: '甘酒', soba: 'そば', sweets: '団子',
  brewery: '酒', sake: '酒', kissaten: 'コーヒー', ramen: 'ラーメン', yakitori: '焼き鳥',
  sushi: '寿司', inn: '温泉', lounge: 'コーヒー', ryotei: '天ぷら', beer: 'ビール', tofu: '湯波',
};

/** Dress each concession around the platform roof supports, keeping its main doors open. */
export function stationKiosk(b: CityMeshBuilder, i: number, x: number, pitch: number, edge: number, trade: string, yumoto: boolean): void {
  const spring = !yumoto, word = TRADES[trade] ?? '営業中', sign = i % 2 ? -1 : 1;
  const post = x - pitch / 2, centre = trade === 'travel' || trade === 'reception' || trade === 'lounge';
  const z = spring && centre ? -.74 : edge;
  if (!centre) {
    // The second lamp sits opposite the single light on the original hall.
    paperLamp(b, x + sign * 1.51, 3.5, edge + .12, true, .83, true);
    const windows = ['library', 'counter', 'tea', 'lounge', 'corner', 'shoji', 'dining', 'counter', 'library'] as const;
    const back = yumoto ? 1.77 : 5.77;
    paintedBay(b, windows[i]!, x - pitch * .44, x + pitch * .44, .16, 2.89, back, i % 2 === 0);
    // A painted return runs from the timber post back into the concession.
    const face = post + .14;
    paintedSide(b, i % 2 ? 'corner' : 'library', face, edge + .52, back, .24, 2.84, 1);
    paintedSide(b, 'slats', face - .26, edge + .52, back, .24, 2.84, -1, .74);
    b.tint(CEDAR).box('metal', face - .28, face + .016, .15, 3.12, edge + .43, edge + .55, 'bt');
    const u = x - 1.15, v = x + 1.15;
    b.tint(BRONZE).box('metal', u - .12, v + .12, 3.39, 3.485, edge + .38, edge + .47);
    if (trade === 'soba' || trade === 'sweets' || trade === 'wagashi') {
      b.tint(trade === 'soba' ? '#26396a' : '#a52937');
      hangNoren(b, x, v - u, 2.42, 3.4, edge + .37, i, norenIndex(trade === 'soba' ? 'そば' : '甘味'));
    } else {
      const print = awningPrint(awningFor(trade === 'buns' ? '' : trade === 'souvenirs' ? 'みやげ' : trade === 'tea' ? '茶舗' : 'パン'));
      b.tint(i % 2 ? '#87373d' : '#254660');
      b.print = printSlice(print, AWNING_VALANCE, 1);
      b.face('awning', [[v, 2.64, edge - .26], [u, 2.64, edge - .26], [u, 3.4, edge + .43], [v, 3.4, edge + .43]], [0, .672, -.74]);
      b.print = printSlice(print, 0, AWNING_VALANCE);
      b.front('awning', u, v, 2.38, 2.64, edge - .26);
    }
    paintedFront(b, 'timber', post - .106, post + .106, .42, 3.35, edge - .01);
    counter(b, x + sign * .58, edge + .65, i);
    menu(b, x - sign * 1.48, edge - .45, word, i);
  }
  if (trade !== 'reception') flowerBox(b, post + .41, 0, z - .47, spring, i * 41);
  // Small projecting porcelain shop lights beneath the signs, with the shop's own crest.
  if (!centre && i % 2) {
    b.tint(CEDAR).box('metal', post - .105, post + .105, 2.48, 3.28, edge - .92, edge + .02, '');
    b.colour.setRGB(.31, 4, .24);
    b.print = neonPrint('box', boxIndex(trade === 'soba' ? '麺' : trade === 'tea' ? '茶' : 'SORA'));
    for (const s of SIDES) b.side('neon', post + s * .117, edge - .865, edge - .135, 2.515, 3.235, s);
  }
}

/** A balcony in building coordinates. On a return the run follows the side alley
 * back from the corner. Rails meet the front section at the same height. */
function veranda(b: CityMeshBuilder, lot: PeriodLot, start: number, end: number, y: number, wall: number, depth: number, side: -1 | 0 | 1,
  timber?: number): void {
  const box = (a: number, c: number, bottom: number, top: number, near: number, far: number, skip = '') => {
    if (side === 0) b.box('metal', a, c, y + bottom, y + top, wall - far, wall - near, skip);
    else {
      const x0 = wall + side * near, x1 = wall + side * far;
      b.box('metal', Math.min(x0, x1), Math.max(x0, x1), y + bottom, y + top, a, c, skip);
    }
  };
  b.colour.set(BRONZE);
  box(start, end, -.17, .04, 0, depth + .08);
  if (fitRail(b, lot, start, end, y, wall, depth, side)) {
    for (const x of [start, end]) {
      box(x - .063, x + .063, 0, 1.078, depth - .07, depth + .07, 'bt');
      box(x - .082, x + .082, 1.074, 1.122, depth - .088, depth + .088, 'b');
      box(x - .077, x + .077, -.29, -.14, 0, depth - .04, 't');
    }
    return;
  }
  box(start, end, .09, .19, depth - .057, depth + .057, 'b');
  const stained = timber !== undefined;
  const rail = stained ? [LACQUER, '#512c26', '#865338', '#58392d', '#713529'][timber % 5]! : LACQUER;
  b.colour.set(rail);
  box(start - .06, end + .06, .89, 1.015, depth - .082, depth + .082);
  // The metal cap picks up skylight and shop light along the top rail.
  b.tint('#8f6d50');
  box(start, end, 1.01, 1.038, depth - .088, depth + .088, 'b');
  if (stained) {
    // Thin overhanging drip edge and a dark rebate below the handrail.
    b.tint('#b08760');
    box(start, end, .985, 1.019, depth + .084, depth + .099, 'b');
    b.tint('#37211d');
    box(start, end, .854, .896, depth - .023, depth + .061, 'bt');
  }
  // Narrow balusters hide their inner face from the street.
  const count = Math.round((end - start) / .27), inside = side === 0 ? 'btk' : side === 1 ? 'btl' : 'btr';
  for (let i = 0; i <= count; i++) {
    const a = start + i * (end - start) / count, major = i % 7 === 0 || i === count;
    const r = major ? .065 : stained && timber % 2 ? .024 : .032;
    if (stained) b.colour.set(rail).multiplyScalar(.60 + (hashInts(timber, i, 93) % 71) * .01);
    else b.colour.set(i % 2 ? CEDAR : '#87422b');
    box(a - r, a + r, major ? 0 : .18, major ? 1.084 : .9, depth - r, depth + r, major ? 'bt' : inside);
    if (major) {
      b.colour.set(BRONZE);
      box(a - .084, a + .084, 1.048, 1.122, depth - .084, depth + .084, 'b');
      box(a - .077, a + .077, -.29, -.14, 0, depth - .04, 't');
      if (stained) {
        b.tint('#4e4840');
        box(a - .066, a + .066, .22, .328, depth - .072, depth + .073, 'bt');
        b.tint('#c59860');
        box(a - .017, a + .017, .257, .291, depth + .072, depth + .082, 'b');
      }
    }
  }
}

/** An alley reads as a second facade from the starting camera. The timber casing
 * is shallow where there is a neighbouring house, with open galleries on big gaps. */
function alley(b: CityMeshBuilder, lot: PeriodLot, trade: string, s: -1 | 1, upper: boolean, level: number, seed: number): void {
  const gap = lot.realFlankGap?.[s < 0 ? 0 : 1] ?? 0;
  if (gap < .5) return;
  const open = gap >= 1.45, wall = s * lot.width / 2, face = wall + s * .123;
  const long = Math.min(open ? 8.2 : 4.48, lot.depth - .36), bays = open ? 3 : 2;
  const pitch = long / bays;
  for (let i = 0; i < bays; i++) {
    const a = i * pitch + .12, c = a + pitch - .2;
    if (open && i === 0 && lot.typology !== 'house') {
      b.print = shopTilePrint(shopTileIndex(seed % 2 ? 'kissaten' : 'lounge'), .69);
      b.colour.setRGB(.05, 1.16, 0);
      b.side('shop', face, a, c, .27, 2.54, s);
    } else {
      const glow = .51 + .087 * ((i + seed) % 6);
      const view = ['dining', 'shoji', 'library', 'tea', 'corner'] as const;
      const coffee = open && i === 1 && s === lot.side && coffeeWindow(b, lot, trade, face, a, c);
      paintedSide(b, coffee ? 'counter' : view[(i + seed) % view.length]!, face, a, c, .49, 2.44, s, glow + .2);
    }
    b.colour.setRGB(.84, .35, .079);
    b.paperLight(PAPER_LIGHT.fanlight, () => b.side('lamp', face, a, c, 2.42, 2.79, s));
    if (upper) {
      // The middle sash on the return faces the approach between the two projecting bays.
      if (open && i === 1 && s === lot.side)
        snowWindow(b, lot, a, c, level + .25, level + 1.9, face, s);
      const glow = .33 + .14 * ((seed + i * 5) % 6);
      const view = ['banquet', 'curtain', 'shoji', 'lounge'] as const;
      paintedSide(b, view[(i + seed) % view.length]!, face, a, c, level + .25, level + 1.9, s, glow + .26);
      b.colour.setRGB(.87, .29, .069);
      b.paperLight(PAPER_LIGHT.fanlight, () => b.side('lamp', face, a, c, level + 1.9, level + 2.13, s));
    }
  }
  for (let i = 0; i <= bays; i++) {
    const z = .023 + pitch * i;
    b.tint(i % 2 ? CEDAR : LACQUER).box('metal', face - .075, face + .075, .12, upper ? level + 2.15 : 2.83, z - .11, z + .11, 'bt');
  }
  const tiled = open && upper && s === lot.side && fitAlley(b, lot, wall, long, level);
  const edge = open ? .495 : .092;
  b.tint(BRONZE).box('metal', face - .109, face + .109, .1, .49, 0, long + .12);
  for (const h of upper ? [2.81, level + 2.14] : [2.81]) {
    if (tiled && h > 2.81) continue;
    const lip = wall + s * (.14 + edge);
    b.tint('#394266').box('roof', Math.min(wall, lip), Math.max(wall, lip), h - .094, h + .064, -.13, long + .17, '');
    b.colour.setRGB(.37, .082, .02);
    b.side('lamp', lip + s * .01, -.1, long + .1, h - .058, h - .018, s);
  }
  if (open) {
    if (lot.storeys > 2 && (lot.typology === 'shophouse' || lot.typology === 'ryokan')) {
      const floor = level + (lot.typology === 'ryokan' ? 2.9 : 2.69);
      for (const y of [floor, floor + 2.05]) {
        b.tint(BRONZE).box('metal', face - .19, face + .19, y, y + .16, 0, long + .18);
        b.colour.setRGB(.31, .089, .026);
        b.side('lamp', face + s * .195, 0, long + .18, y + .07, y + .11, s);
      }
      for (let i = 0; i <= bays; i++) {
        const dz = i * pitch;
        b.tint(CEDAR).box('metal', face - .104, face + .104, floor, floor + 2.05, dz - .08, dz + .08, 'bt');
        if (i === bays) continue;
        const glow = .35 + .21 * ((seed + i) % 4);
        paintedSide(b, i % 2 === 0 ? 'curtain' : 'dining', face, dz + .1, dz + pitch - .1, floor + .16, floor + 2.05, s, glow + .11);
      }
    }
    if (upper) veranda(b, lot, -1.08, long, level, wall, .59, s);
    // Shift the pendants out under the drip edge to clear the projecting sash.
    if (tiled) rainGallery(b, lot, wall, long, level);
    const hook = wall + s * (tiled ? .62 : .43);
    for (const dz of [.53, long - .44]) {
      const bronze = tiled && (lot.typology === 'house' || (dz < 1 && seed % 3 !== 2));
      if (!bronze || !bronzeLamp(b, lot, wall + s * .676, 2.704, dz, s))
        paperLamp(b, hook, 2.73, dz, dz < 1 || seed % 3 !== 0, .78);
    }
  }
}

/** Sliding windows on the Nikkō houses and merchants' upper floors.
 * Keep both leaves in one room, with a sill and a projecting meeting rail. */
function slidingLight(b: CityMeshBuilder, l: number, r: number, bottom: number, top: number, seed: number) {
  const { window, shoji } = b, mid = .5 * (l + r);
  b.window = [(seed % 127) / 127, WINDOW_KIND.home];
  b.shoji = seed % 4 === 0;
  b.tint('#c6bfaa').front('glass', l, r, bottom, top, -.126);
  b.window = window;
  b.shoji = shoji;
  b.tint('#594335').box('metal', mid - .033, mid + .033, bottom, top, -.21, -.118, 'bkt');
  b.box('metal', l, r, bottom - .055, bottom + .036, -.254, -.025, 'bk');
  b.front('metal', l, r, top - .313, top - .27, -.183);
}

/** A reed screen suspended from a balcony soffit, with a weighted
 * wooden roller and two straps. Its lower edge hangs clear of the rail. */
function shadeScreen(b: CityMeshBuilder, l: number, r: number, y: number, z: number, seed: number) {
  const drop = .34 + (seed % 13) * .087, front = z - .087;
  const foot = y - drop, len = Math.hypot(.087, drop);
  const normal: Vec3 = [0, .087 / len, -drop / len];
  paintedQuad(b, 'blind', [[r, foot, front], [l, foot, front], [l, y, z], [r, y, z]], normal,
    .71 + .086 * (seed % 5), [0, 0, 1, drop / 1.5]);
  b.tint('#584833').box('metal', l - .031, r + .031, foot - .036, foot + .029, front - .042, front + .034, '');
  for (const x of [l + .16, r - .16]) {
    b.tint('#473a30').face('metal', [[x, foot, front - .012], [x + .026, foot, front - .012],
      [x + .026, y, z - .012], [x, y, z - .012]], normal);
    b.box('metal', x - .013, x + .039, y - .018, y + .046, z - .026, .035, 'kt');
  }
}

/** A broken run of shades and rainwater fittings gives the inn its own
 * profile. The bays follow the sliding door rhythm in the ryokan mesh. */
function innShades(b: CityMeshBuilder, lot: PeriodLot, level: number, seed: number) {
  const bays = Math.max(3, Math.round(lot.width / 2.6)), pitch = lot.width / bays, half = lot.width / 2;
  const reach = Math.min(lot.clearance - 1.13, 1.45);
  const downpipe = -lot.side * (half - .18);
  // The end bays have no window seat, diners or standing guests.
  // A room already on the sliding screen track is fitted in snowWindow.
  if (lot.row === 1 && !lot.roadFront && lot.character !== 'gion') {
    const i = lot.side > 0 ? bays - 1 : 0;
    const view = hashInts(lot.seed, 1986, 1, i);
    if (view % 5 === 1 || view % 3 !== 0)
      lightBay(b, lot, (i + .5) * pitch - half, level + .13, .022, pitch - .25, 1.87);
  }
  for (let j = 1; j < lot.storeys; j++) {
    const y = level + (j - 1) * 2.9 + 2.32;
    for (let i = 0; i < bays; i++) {
      const value = hashInts(seed, j, i) >>> 0;
      if (value % 5 > 1) continue;
      const a = i * pitch - half;
      if (j > 1 || !reedShade(b, lot, a + pitch * .5, y, -.905, pitch - .248, .34 + (value % 13) * .087))
        shadeScreen(b, a + .124, a + pitch - .124, y, -.935, value);
    }
    b.tint('#4a4b46').box('metal', -half, half, y - .085, y + .036, -reach, -reach + .14, 'k');
    b.tint('#797565').box('metal', downpipe - .081, downpipe + .081, y - .15, y - .039, -reach + .025, -1.19);
    b.tint('#68675e').cylinder('metal', downpipe, y - 2.99, -1.254, .054, 2.91, 6, false);
  }
  b.tint('#68675e').cylinder('metal', downpipe, -.09, -1.254, .054, level - .58, 6, false);
}

function houseFront(b: CityMeshBuilder, lot: PeriodLot, upper: boolean): void {
  const half = lot.width / 2;
  b.tint(CEDAR).box('metal', -half, half, 2.54, 2.76, -.84, .03, 'k');
  b.tint('#323955').box('roof', -half - .08, half + .08, 2.76, 2.91, -.98, 0, 'k');
  const x = -lot.width * .18;
  paintedFront(b, 'dining', x - 1.18, x + 1.18, .43, 2.24, -.12);
  paintedFront(b, 'corner', half * .27, half * .82, .07, 2.27, -.11);
  const display = mountainHouse(lot) && ((lot.width < 8.9 &&
    b.joinery?.('marumado', x, .43, -.356, 2.29 / 2.72, 1.81 / 1.96, stain(lot))) ||
    fitShelf(b, lot, x - 1.18, x + 1.18, .43, 2.24, -.187));
  if (display) {
    weatherboards(b, lot, -half + .14, x - 1.296);
    weatherboards(b, lot, x + 1.296, half * .247);
    weatherboards(b, lot, half * .843, half - .14);
  }
  for (const a of [-half + .07, x - 1.23, x, x + 1.23, half - .07])
    b.tint(CEDAR).box('metal', a - .069, a + .069, a === x && display ? 2.25 : .14, upper ? 5.39 : 2.73, -.24, -.03, 'bkt');
  if (upper) {
    // Wrap the exposed house's eave around the corner. The forward
    // sash sits beyond the original rain hood with room behind the leaves.
    const open = exposedEnd(lot) && lot.width >= 6 && lot.width <= 11.4;
    for (const s of SIDES) {
      const centre = s * half / 2;
      const framed = (!open && mountainHouse(lot) && s !== lot.side &&
        lightBay(b, lot, centre, 3.43, -.184, 2.064, 1.55)) ||
        open && b.joinery?.('tsumado', centre, 3.43, -.287, 2.04 / 2.16, 1.55 / 2.30, stain(lot));
      if (framed) paintedFront(b, s < 0 ? 'lounge' : 'tea', centre - 1.02, centre + 1.02, 3.43, 4.98, -.146, .85);
      else if (lot.district === 'nikko') slidingLight(b, centre - 1.02, centre + 1.02, 3.43, 4.98, (lot.seed + s) >>> 0);
      else paintedFront(b, s < 0 ? 'shoji' : 'curtain', centre - 1.02, centre + 1.02, 3.43, 4.98, -.13);
    }
    if (!open || !b.joinery?.('hisashi', 0, 5.224, -.192, (lot.width + .17) / 7.12, 1, stain(lot)))
      b.tint('#333a58').box('roof', -half - .075, half + .075, 5.21, 5.38, -.87, 0, 'k');
  }
  paperLamp(b, half - .59, 2.6, -.51, false, .76);
}

/** Additional architecture of the two mountain streets. Vegetation and signs
 * use stable lot hashes, independent of the original building's random stream. */
export function mountainShop(b: CityMeshBuilder, lot: PeriodLot, trade: string, occupied: readonly [number, number] | null,
  terrain?: GroundSampler): void {
  if (lot.clearance < 2.49 || lot.width < 4 || lot.depth < 4) return;
  const house = lot.typology === 'house', inn = lot.typology === 'ryokan', merchant = lot.typology === 'shophouse';
  if (!house && !inn && !merchant && lot.typology !== 'machiya') return;
  const half = lot.width / 2, spring = lot.district === 'nikko', seed = hashInts(lot.seed, 1986, 511) >>> 0;
  const upper = !house || lot.storeys > 1, level = house ? 2.95 : inn ? 3.2 : merchant ? 3.62 : 3.2;
  porchScreen(b, lot, occupied);
  if (house) houseFront(b, lot, upper);
  if (spring && inn && lot.storeys > 1) innShades(b, lot, level, seed);
  // The two Yumoto supper houses have their own dining gallery.
  // Use the first non-dining room on the approach behind the outer rail.
  if (inn && lot.storeys > 1 && supperHouse(lot)) {
    const bays = Math.round(lot.width / 2.6), pitch = lot.width / bays;
    const i = bays - 2 - ((bays - 2) % 3 === 0 ? 1 : 0);
    if (i > 0) lightBay(b, lot, (i + .5) * pitch - half, level + .116, -.121, pitch - .23, 1.792);
  }
  if (lot.typology === 'machiya') {
    const n = Math.max(2, Math.round(lot.width / 2.35)), pitch = (lot.width - .47) / n;
    const views = ['lounge', 'shoji', 'dining', 'banquet', 'shoji'] as const;
    // Keep the half-drawn blind in the first bay and the flower box at the
    // far end free. Seat one pair beneath a lower pendant in the other shops.
    const dining = !spring && lot.character === 'yumoto' && lot.row === 1 && pitch >= 1.9 && seed % 3 !== 0
      ? (n > 2 ? 1 + (seed >>> 8) % (n - 2) : lot.side > 0 ? 1 : 0) : -1;
    for (let i = 0; i < n; i++) {
      const a = -half + .235 + i * pitch;
      if (i === dining) {
        diningScreen(b, a, a + pitch, 3.38, 5.02, -.135, seed);
        supper(b, a + pitch / 2, level, lot.side, seed, 1.93, true);
      } else if (!displayBay(b, lot, a, pitch, i, n, dining, seed)) {
        if (lot.row === 1 && !lot.roadFront && i === (seed >>> 11) % n && !b.frontage?.hasKoshi(lot) &&
            lightBay(b, lot, a + pitch / 2, 3.38, -.164, pitch - .117, 1.64))
          paintedFront(b, views[(seed + i) % views.length]!, a, a + pitch, 3.38, 5.02, -.135, .91);
        else if (spring) slidingLight(b, a, a + pitch, 3.38, 5.02, seed + i);
        else paintedFront(b, views[(seed + i) % views.length]!, a, a + pitch, 3.38, 5.02, -.135, .93);
      }
      b.tint(CEDAR).box('metal', a - .057, a + .057, 3.3, 5.09, -.24, -.02, 'bkt');
    }
    if (spring && seed % 3 !== 1) {
      const a = -half + .32 + pitch * (seed % n);
      if (!reedShade(b, lot, a + (pitch - .17) / 2, 5.08, -.61, pitch - .17, .34 + (seed % 13) * .087))
        shadeScreen(b, a, a + pitch - .17, 5.08, -.61, seed);
    } else if (!spring && seed % 3 === 0) paintedFront(b, 'blind', -half + .27, -half + pitch + .23, 4.37, 5.05, -.271);
  }
  if (upper && !inn) {
    // The first balcony runs across the shop, turning the corner where the
    // neighbouring alley is wide. Inns already have a deep timber balcony.
    const left = (lot.realFlankGap?.[0] ?? 0) >= 1.45 ? .59 : -.14;
    const right = (lot.realFlankGap?.[1] ?? 0) >= 1.45 ? .59 : -.14;
    veranda(b, lot, -half - left, half + right, level, 0, 1.08, 0, lot.row === 1 ? seed : undefined);
    if (merchant && lot.character === 'yumoto' && lot.row === 1 && seed % 3 !== 2) {
      const offset = 1.06 + .096 * ((seed >>> 7) % 5);
      balconyPlanter(b, -lot.side * (half - offset), level + 1.038, -1.08, seed);
    }
    if (merchant && lot.storeys > 2) veranda(b, lot, -half + .23, half - .23, level + 2.69, 0, .86, 0);
  }
  for (const s of SIDES) alley(b, lot, trade, s, upper, level, seed);
  if (upper) {
    upperGallery(b, lot, level);
    galleryDisplay(b, lot, level, seed);
  }
  const free = (x: number, radius: number) => !occupied || x - radius > occupied[1] || x + radius < occupied[0];
  if (house) {
    if (lot.clearance > 4.8) flowerBox(b, -half + .97, 0, 1.53 - lot.clearance, spring, seed);
    return;
  }
  const sign = lot.side, x = sign * (half - 1.17), z = -Math.min(1.75, lot.clearance - 1.17);
  if (free(x, .45) && (inn || !drinks(b, lot, trade, x, z + .16, 'ramunebako', terrain)))
    menu(b, x, z, TRADES[trade] ?? (inn ? '温泉' : '営業中'), seed);
  if (!inn && lot.width >= 7.6 && seed % 3 === 1 && free(-x, 1.04)) counter(b, -x, -.59, seed);
  else if (free(-x, .55) && (inn || (!shopCask(b, lot, -x, z + .31, terrain) &&
      !drinks(b, lot, trade, -x, z + .31, 'sakabako', terrain)))) flowerBox(b, -x, 0, z + .31, spring, seed);
  if (upper && seed % 3 === 2) flowerBox(b, -x, level + .03, -.59, spring, seed + 17);
}


/** A covered firebox on the existing granite plinths at the two sides of an inn door. */
export function innGateLight(b: CityMeshBuilder, x: number): void {
  b.tint('#5e4443').box('stone', x - .34, x + .34, -.21, .28, -1.64, -.96, 'b');
  b.colour.setRGB(1.23, .53, .142);
  b.paperLight(PAPER_LIGHT.andon, () => b.box('lamp', x - .249, x + .249, 1.249, 1.694, -1.549, -1.051, 'bt'));
  for (const s of SIDES) for (const t of SIDES) {
    const a = x + s * .256, c = -1.3 + t * .256;
    b.tint(BRONZE).box('metal', a - .032, a + .032, 1.25, 1.71, c - .032, c + .032, 'bt');
  }
  b.tint('#513f49').box('stone', x - .361, x + .361, 1.687, 1.785, -1.661, -.939, '');
  b.tint('#856052').box('stone', x - .244, x + .244, 1.78, 1.872, -1.544, -1.056);
}

/** Project a cedar casing over the shop window, with a separate sliding
 * door on wider fronts and a low guard rail across dining windows. */
export function paintedBay(b: CityMeshBuilder, key: InnArt, a: number, c: number, base: number, top: number, z: number, swap: boolean) {
  if (c - a < 1.15 || top - base < 1.7) return;
  const sill = base + .42, sash = top - .09;
  const split = c - a > 2.82, side = Math.min(1.16, .32 * (c - a));
  const left = split && !swap ? a + side : a, right = split && swap ? c - side : c;
  // Keep the photographic room and its view-dependent depth through
  // the opening. Only the wooden skirting and casing need an opaque print.
  paintedFront(b, 'boards', left, right, base, sill, z - .032, 1.25);
  if (split) {
    const u = swap ? right : a, v = swap ? c : left;
    b.tint(BRONZE).box('metal', u, v, .02 + base, .153 + base, z - .116, z + .044, 'bk');
    b.box('metal', u, v, sash - .325, sash - .276, z - .103, z + .044, 'bk');
    const pull = swap ? u + .084 : v - .084;
    b.tint('#b6a17d').box('metal', pull - .021, pull + .021, base + .86, base + 1.2, z - .087, z + .07);
  }
  const jamb = (x: number) => {
    b.tint(CEDAR).box('metal', x - .062, x + .062, base, top, z - .17, z + .012, 'bkt');
    paintedFront(b, 'timber', x - .062, x + .062, base, top, z - .178);
  };
  jamb(a); jamb(c);
  if (split) jamb(swap ? right : left);
  b.tint(BRONZE).box('metal', left, right, sill - .09, sill + .02, z - .21, z, 'bk');
  b.tint(CEDAR).box('metal', a, c, sash, top, z - .19, z, 'bkt');
  if (key === 'dining' || key === 'tea' || key === 'banquet') {
    const h = sill + .28;
    b.tint(CEDAR).box('metal', left, right, h, h + .067, z - .255, z - .136, '');
    const n = Math.max(3, Math.floor((right - left) / .32));
    for (let j = 0; j <= n; j++) {
      const x = left + (right - left) * j / n;
      b.box('metal', x - .031, x + .031, sill - .05, h + .01, z - .23, z - .165, 'bkt');
    }
  }
  return { left, right, sill, sash };
}
