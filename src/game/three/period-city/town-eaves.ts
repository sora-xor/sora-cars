import { PAPER_LIGHT, type CityMeshBuilder, type Vec3 } from './geometry';
import { isRealPicture } from '../graphics';
import { exposedEnd, fitBargeboard } from './hashira';
import { bronzeLamp, reedShade } from './amadare';
import { fitTiles } from './kairo';
import { eaveEnds, hangingLights, snowWindow } from './tategu';
import { cedarEaves } from './cedar-eaves';
import { diningBay } from './tsutsuji';
import { hashInts, type PeriodLot } from './layout';
import { shopTileIndex, shopTilePrint } from './shop-tiles';
import { paintedFront, paintedSide, paintedQuad, type InnArt } from './painted-shops';
import { diningScreen, supper } from './yumoto-supper';
import { lanternIndex, neonPrint, noboriIndex, printSlice, SIGN_REGIONS, SORA_NOBORI } from './signs';
import { photoCourse } from '../real/photo-course';

const mountain = (lot: PeriodLot) => lot.district === 'onsen' || lot.district === 'nikko';

/** Race cloths in the town paintings. Keep the vertical Yumoto print at its native 1:4
 * aspect and cut three strips for crest-only flags so the roundel stays circular. */
export function townCrest(b: CityMeshBuilder, lot: PeriodLot): void {
  const inn = lot.typology === 'ryokan', house = lot.typology === 'house';
  if (!inn && lot.typology !== 'machiya' && lot.typology !== 'shophouse' && !house) return;
  const pick = (hashInts(lot.seed, 1986, 211) >>> 0) % 100;
  if (lot.clearance < 2.55) return;
  // Club colours already run along the kerb lamps. Leave a full view into
  // smaller shops, and reserve the low pennants for occasional wide lots.
  if (!inn && (house ? pick >= 36 : lot.width < 6.4 || pick >= 17)) return;
  // Shijō already has a race banner on its street lamps. Keep a clear view of the shop windows.
  if (lot.character === 'gion' && !inn && pick > 18) return;
  const kyoto = b.signs === SIGN_REGIONS.kyoto, s = lot.side;
  // A house has its gate on the +X end. Leave the lanterns and the way through clear.
  const x = (house ? -1 : s) * (lot.width / 2 - .2);
  const z = house ? 1.6 - lot.clearance : -Math.min(lot.clearance - .6, 2.9), y = 2.4 + pick * .003;
  const previous = b.print;
  const sweets = b.signs === SIGN_REGIONS.aizu && lot.character === 'nanokamachi' && !house && pick % 3 !== 0;
  const yumoto = lot.character === 'yumoto' && lot.district === 'onsen';
  // Every other crest on Nikkō's inns and shops is the town's cloth for April. White club crests all the way up the
  // street were one flag printed over and over.
  const april = b.signs === SIGN_REGIONS.nikko && isRealPicture() && photoCourse.value > .5 && pick % 2 === 1;
  const width = yumoto || april ? 2.38 / 4 : .9;
  const print = sweets ? neonPrint('nobori', noboriIndex('甘味処'))
    : april ? neonPrint('nobori', noboriIndex(pick % 3 ? '桜まつり' : '歓迎'))
    : kyoto || yumoto ? neonPrint('nobori', SORA_NOBORI[0]!) : neonPrint('lantern', lanternIndex('SORA'));
  const centre = kyoto ? 1 - 120 / 512 : 1 - 92 / 256, half = kyoto ? .125 : .225;
  const bottom = y - 1.19, top = y + 1.19;
  b.colour.set('#a46434');
  b.box('metal', x - .035, x + .035, 0, top + .15, z - .035, z + .035);
  b.box('metal', x - .03, x + .03, top + .04, top + .09, z - .07, z + width + .14);
  b.colour.set('#ffe5ad');
  for (let i = 0; i < 5; i++) {
    const h = bottom + (top - bottom) * (.06 + .22 * i);
    b.box('metal', x - .044, x + .044, h - .03, h + .03, z - .045, z + .1, 'bt');
  }
  for (const f of [.1, .5, .9]) {
    const tie = z + .045 + width * f;
    b.box('metal', x - .04, x + .04, top - .015, top + .1, tie - .025, tie + .025, 'bt');
  }
  b.colour.setRGB(pick / 100, .68, s > 0 ? 1 : 0);
  const cloth = (lo: number, hi: number, v0: number, v1: number) => {
    b.print = printSlice(print, v0, v1);
    b.side('flag', x, z + .045, z + .045 + width, lo, hi, s);
  };
  if (sweets || yumoto || april) cloth(bottom, top, 0, 1);
  else {
    const hem = kyoto ? .92 : .87;
    cloth(bottom, y - width / 2, hem - .018, hem);
    cloth(y - width / 2, y + width / 2, centre - half, centre + half);
    cloth(y + width / 2, top, hem - .018, hem);
  }
  b.print = previous;
}

const simplePaper = [[-.395, .44], [-.285, .81], [-.14, .97], [.14, .97], [.285, .81], [.395, .44]] as const;
// The ends tuck under the turned rims. Keep the two seams of the printed
// panel at ±285 mm so the existing crest stays the same height.
const fittedPaper = [[-.395, .44], [-.352, .59], [-.285, .81], [-.14, .97], [0, 1],
  [.14, .97], [.285, .81], [.352, .59], [.395, .44]] as const;

/** Share smooth normals across paper ribs, print seams and the two material batches. */
function paperNormals(sides: number, profile: readonly (readonly [number, number])[]) {
  return Array.from({ length: sides }, (_, i) => {
    const a = i * Math.PI * 2 / sides;
    return profile.map((_, j): Vec3 => {
      const lo = profile[Math.max(0, j - 1)]!, hi = profile[Math.min(j + 1, profile.length - 1)]!;
      const rise = hi[0] - lo[0], taper = .336 * (lo[1] - hi[1]), length = Math.hypot(rise, taper);
      return [Math.sin(a) * rise / length, taper / length, Math.cos(a) * rise / length];
    });
  });
}
const plainNormals = paperNormals(16, fittedPaper), crestNormals = paperNormals(24, fittedPaper);
const simpleCrestNormals = paperNormals(12, simplePaper);

/** A ribbed paper chōchin. Map one continuous strip from cap to cap round its body. */
export function paperLamp(b: CityMeshBuilder, x: number, top: number, z: number, red: boolean, scale = 1, crest = false,
  frame?: CityMeshBuilder['paperFrame'], gain = 1, stamp = 0): void {
  const y = top - .54 * scale, r = .336 * scale, cap = .14 * scale;
  if (frame) frame(x, y, z, scale);
  else {
    b.colour.set('#231925');
    b.box('metal', x - .022, x + .022, top - .17 * scale, top + .02, z - .022, z + .022, 'bt');
    for (const h of [y - .45 * scale, y + .385 * scale])
      b.box('metal', x - cap, x + cap, h, h + .065 * scale, z - cap, z + cap, h > y ? 'b' : 't');
  }
  const rings = frame ? fittedPaper : simplePaper;
  const normals = frame ? (crest ? crestNormals : plainNormals) : crest && isRealPicture() ? simpleCrestNormals : undefined;
  const n = normals?.length ?? (crest ? 12 : 10), step = 2 * Math.PI / n;
  if (red) b.colour.setRGB(1.58, .074, .018);
  else b.colour.setRGB(1.32, .59, .155);
  b.colour.multiplyScalar(gain);
  b.paperLight(PAPER_LIGHT.chochin, () => {
    for (let i = 0; i < n; i++) {
      const a = i * step, m = a + step / 2;
      const point = (angle: number, ring: typeof rings[number]): Vec3 =>
        [x + Math.sin(angle) * r * ring[1], y + ring[0] * scale, z + Math.cos(angle) * r * ring[1]];
      for (let j = 0; j < rings.length - 1; j++) {
        const lo = rings[j]!, hi = rings[j + 1]!;
        const slope = r * (lo[1] - hi[1]) / (scale * (hi[0] - lo[0])), horizontal = 1 / Math.hypot(slope, 1);
        const points = [point(a, lo), point(a + step, lo), point(a + step, hi), point(a, hi)];
        const normal: Vec3 = [horizontal * Math.sin(m), slope * horizontal, horizontal * Math.cos(m)];
        const printed = crest && lo[0] >= -.285 && hi[0] <= .285;
        if (printed) {
          // A crest on each approach, with plain ribbed paper between the two.
          const divisions = n / 12, part = Math.floor(i / divisions) % 6;
          const u0 = part === 0 ? .006 : part === 5 ? .958 : (part - 1) * .23 + .04;
          const u1 = part === 0 ? .042 : part === 5 ? .994 : part * .23 + .04;
          const mid = (u0 + u1) * .5;
          paintedQuad(b, 'lantern', points, normal, gain, [
            divisions === 2 && i % 2 ? mid : u0, .5 + lo[0] / .57,
            divisions === 2 && !(i % 2) ? mid : u1, .5 + hi[0] / .57,
          ], stamp);
        } else {
          b.print = [i / n, .5 + lo[0] / .79, (i + 1) / n, .5 + hi[0] / .79];
          b.face('lamp', points, normal);
        }
        if (normals) {
          const left = normals[i]!, right = normals[(i + 1) % n]!;
          b.smoothPaper(printed ? 'painted' : 'lamp', left[j]!, right[j]!, right[j + 1]!, left[j + 1]!);
        }
      }
    }
  });
}

/** A stone sill and a small framed paper light at the garden entrance, on the house's own wall. */
export function gardenGate(b: CityMeshBuilder, gate: number, z: number): void {
  for (const s of [-1, 1]) {
    const x = gate + s * .94;
    b.colour.set('#635e61');
    b.box('stone', x - .23, x + .23, 0, 1.3, z - .32, z + .17);
    b.box('stone', x - .29, x + .29, 1.29, 1.42, z - .37, z + .22);
    const previous = b.animation;
    b.animation = [0, 3]; // Stone lanterns stay lit in the late afternoon.
    b.colour.setRGB(.98, .42, .094);
    b.box('lamp', x - .18, x + .18, 1.42, 1.89, z - .255, z + .105, 'bt');
    b.animation = previous;
    b.colour.set('#39242a');
    for (const u of [-.18, 0, .18]) {
      b.front('metal', x + u - .024, x + u + .024, 1.42, 1.89, z - .266);
      for (const side of [-1, 1] as const) b.side('metal', x + side * .19, z + u - .099, z + u - .051, 1.42, 1.89, side);
    }
    b.box('metal', x - .2, x + .2, 1.61, 1.66, z - .275, z + .125, 'bt');
    b.colour.set('#454255');
    b.box('stone', x - .31, x + .31, 1.88, 1.98, z - .385, z + .235);
    b.box('stone', x - .22, x + .22, 1.98, 2.09, z - .295, z + .145);
    b.box('stone', x - .085, x + .085, 2.09, 2.2, z - .16, z + .01);
  }
}

/** A short backlit screen in the timber frame at the outer end of a long inn window. Keep the
 * painted shop and its door visible beside it. Close bars have depth, so they occlude at grazing angles. */
export function latticeScreen(b: CityMeshBuilder, x0: number, x1: number, art?: InnArt): void {
  const cells = art ? 1 : Math.max(4, Math.round((x1 - x0) / .27));
  b.colour.set('#4d2420');
  b.box('metal', x0, x1, .04, 2.63, -.11, 0, 'bk');
  b.colour.setRGB(1.1, .44, .094);
  if (art) {
    paintedFront(b, art, x0, x1, .54, 2.48, -.13);
    paintedFront(b, 'boards', x0, x1, .04, .54, -.134);
  } else b.paperLight(PAPER_LIGHT.shoji, () => b.front('lamp', x0, x1, .54, 2.48, -.13));
  b.colour.set('#6a3020');
  for (let i = 0; i < cells; i++) {
    const a = x0 + (x1 - x0) * i / cells;
    b.box('metal', a - .04, a + .04, .38, 2.58, -.19, -.125, 'bkt');
  }
  b.box('metal', x1 - .045, x1 + .045, .38, 2.58, -.19, -.125, 'bkt');
  for (const y of art ? [.47, 2.46] : [.47, 1.28, 2.03, 2.46]) b.box('metal', x0 - .04, x1 + .04, y, y + .075, -.22, -.18, 'bk');
}

/** Indigo glazed tile rolls, copper edging, and the warm end grain of the rafters catching
 * the light of the rooms below. All levels share the chunk's existing roof, metal and lamp batches. */
export function eave(b: CityMeshBuilder, width: number, y: number, z: number, ground: boolean, back = 0, tiled = false, rolled = false): void {
  const half = width / 2 + .1, cedar = tiled && back === 0 && z < -.7 && isRealPicture();
  b.colour.set('#35416c');
  if (tiled) {
    const pieces = Math.max(1, Math.round(width / 2.6));
    for (let i = 0; i < pieces; i++) {
      const left = (i / pieces * 2 - 1) * half, right = left + 2 * half / pieces;
      paintedQuad(b, ground ? 'tile' : 'roof', [[right, y + .08, z], [left, y + .08, z], [left, y + .44, z + .85], [right, y + .44, z + .85]], [0, .92, -.39]);
      paintedFront(b, 'boards', left, right, y - (cedar ? .194 : .22), y - .08, z + .052);
    }
  } else b.face('roof', [[-half, y + .44, z + .85], [half, y + .44, z + .85], [half, y + .08, z], [-half, y + .08, z]], [0, .92, -.39]);
  b.box('roof', -half, half, y - .09, y + .08, z, z + .26, 'k');
  if (cedar) return cedarEaves(b, width, y, z, ground);
  b.colour.set('#843b21');
  b.box('metal', -half, half, y - .22, y - .08, z + .06, back, 'k');
  b.colour.setRGB(.36, .087, .012);
  b.front('lamp', -half, half, y - .19, y - .16, z + .04);
  // The model has its own rolled ends and rafters. Keep the continuous lip
  // behind them when the model drops out of view on the far side of a bend.
  if (rolled) return;
  const count = Math.max(1, Math.round(width / (ground ? .37 : .59)));
  for (let i = 0; i <= count; i++) {
    const x = width * (i / count - .5);
    b.colour.set('#6776a7');
    b.face('roof', [[x - .11, y + .02, z - .06], [x, y + .15, z - .06], [x, y + .49, z + .85], [x - .11, y + .36, z + .85]], [-.74, .63, -.24]);
    b.face('roof', [[x, y + .15, z - .06], [x + .11, y + .02, z - .06], [x + .11, y + .36, z + .85], [x, y + .49, z + .85]], [.74, .63, -.24]);
    b.face('roof', [[x - .11, y + .02, z - .06], [x + .11, y + .02, z - .06], [x, y + .15, z - .06]], [0, 0, -1]);
    b.colour.setRGB(ground || i % 2 === 0 ? .47 : .22, .125, .025);
    b.front('lamp', x - .04, x + .04, y - .076, y + .004, z - .01);
  }
}

/** Above Gion's low machiya, the inns open their end rooms onto the approach.
 * Wrap the shoji and copper-edged rail around the exposed upper storeys only. */
function gionGallery(b: CityMeshBuilder, lot: PeriodLot, levels: number): void {
  const s = lot.side, x = s * (lot.width / 2 + .095), end = lot.depth - .48;
  const bays = Math.max(2, Math.round((end - .3) / 2.55)), pitch = (end - .3) / bays;
  for (let floor = 2; floor < levels; floor++) {
    const y = 3.2 + (floor - 1) * 2.9;
    for (let i = 0; i < bays; i++) {
      const a = .3 + i * pitch, c = a + pitch, pick = hashInts(lot.seed, floor, i, 86) >>> 0;
      const panes = ['tea', 'curtain', 'dining', 'shoji', 'banquet'] as const;
      paintedSide(b, panes[pick % panes.length]!, x, a, c, y + .32, y + 2.04, s, .95 + (pick % 15) * .022);
      b.colour.setRGB(1.23, .57, .13);
      b.paperLight(PAPER_LIGHT.fanlight, () => b.side('lamp', x, a, c, y + 2.09, y + 2.48, s));
      b.tint('#562823');
      for (const z of [a, a + pitch / 2])
        b.box('metal', x - .076, x + .076, y + .25, y + 2.55, z - .05, z + .05, 'bt');
      for (let j = 0; j < 7; j++) {
        const z = a + j * pitch / 7;
        b.side('metal', x + .15 * s, z, z + .06, y + .25, y + .84, s);
      }
    }
    for (const h of [.22, .85, 2.08, 2.54])
      b.box('metal', x - .19, x + .19, y + h - .055, y + h + .055, .22, end + .08);
    b.colour.setRGB(.61, .19, .03);
    b.side('lamp', x + .195 * s, .23, end + .08, y + .85, y + .896, s);
  }
}

export function lanternBays(width: number): number {
  return Math.max(2, Math.min(7, Math.round(width / 2.95)));
}

/** Closer-spaced bays have smaller lamps with the hook still up at the
 * same rail. One stencil per inn, with a mix of house and festival lamps.
 * Vary bulb output by position, independent of the chunk and camera. */
function bayLamp(b: CityMeshBuilder, lot: PeriodLot, i: number, pitch: number, x: number, top: number, z: number, red: boolean) {
  if (!mountain(lot)) {
    const size = .79 + .042 * (hashInts(lot.seed, 1283) % 6);
    return paperLamp(b, x, top, z, red, size, false, undefined, .71 + .05 * (hashInts(lot.seed, i, 1285) % 6));
  }
  const scale = Math.min(1, Math.max(.76, pitch / 3));
  const seed = hashInts(lot.seed, i, 733) >>> 0;
  const house = 1 + (hashInts(lot.seed, 86, 127) >>> 0) % 5;
  const lamp = seed % 5 < 2 ? house : 0;
  const gain = .68 + .32 * ((seed >>> 8) % 83) / 82;
  paperLamp(b, x, top, z, red, scale, red, b.paperFrame, gain, lamp);
}

export function townEaves(b: CityMeshBuilder, lot: PeriodLot, levels: number): void {
  if (lot.clearance < 1.8) return;
  const inn = lot.typology === 'ryokan', y = inn ? 3.12 : 2.96;
  const gion = lot.character === 'gion';
  if (inn && gion && levels > 2) gionGallery(b, lot, levels);
  const rolled = b.frontage?.eaves(lot, lot.width + .2, y + .08, 1.6, .36, .85);
  eave(b, lot.width, y, -1.6, true, 0, mountain(lot), rolled);
  for (let i = 1; i < levels; i++) eave(b, lot.width, inn ? 3.2 + i * 2.9 - .52 : 5.23, inn ? -1.63 : -1.1, false, 0, mountain(lot));
  if (levels > 1) fitTiles(b, lot, inn ? 5.58 : 5.23, inn ? -1.63 : -1.1);
  eaveEnds(b, lot, y - .116);
  const count = lanternBays(lot.width);
  const red = (hashInts(lot.seed, 1986, 223) & 1) === 0;
  // Some proprietors light just the two outer bays or a pair either
  // side of the entrance. Keep the original rafter stations, including
  // the free centre bracket for a perpendicular sign in Gion.
  const pattern = hashInts(lot.seed, 1247) % 5;
  let hung = 0;
  for (let i = 0; i < count; i++) {
    if (inn && count >= 4) {
      if (pattern === 0 && i !== 0 && i !== count - 1) continue;
      if (pattern === 1 && (i === 0 || i === count - 1)) continue;
      if (pattern === 2 && count >= 5 && i % 2) continue;
    }
    if (!inn && count > 1 && pattern === 0 && i !== (lot.side > 0 ? 0 : count - 1)) continue;
    const x = lot.width * ((i + .5) / count - .5);
    const vermilion = (hung++ % 2 === 0) === red;
    bayLamp(b, lot, i, lot.width / count, x, y - .2, -1.27, vermilion);
  }
  // Open the upper rooms onto the street behind a shallow, projecting
  // bengara railing. Leave an occasional bay shuttered as in the original.
  if (lot.typology === 'machiya' && levels === 2 && (lot.character === 'gion' || lot.character === 'nanokamachi')) {
    const pitch = (lot.width - .6) / count;
    const rooms = ['dining', 'curtain', 'tea', 'shoji', 'banquet'] as const;
    for (let i = 0; i < count; i++) {
      const value = hashInts(lot.seed, i, 923) >>> 0;
      const a = .3 - lot.width / 2 + pitch * i, c = a + pitch;
      if (value % (gion ? 11 : 6) === 0) continue;
      paintedFront(b, rooms[value % rooms.length]!, a, c, 3.43, 4.93, -.104, (gion ? 1.06 : .81) + .036 * (value % 9));
      if (gion) {
        b.colour.setRGB(1.21, .51, .12);
        b.paperLight(PAPER_LIGHT.fanlight, () => b.front('lamp', a, c, 4.71, 4.97, -.124));
        b.tint('#5a241a').box('metal', a, c, 4.64, 4.71, -.21, -.09, 'bk');
      }
      b.tint('#4e1a17');
      for (const x of [a, c, a + pitch / 2]) b.box('metal', x - .042, x + .042, 3.38, 4.99, -.2, -.09, 'bkt');
      b.box('metal', a, c, 3.32, 3.46, -.56, -.075, 'bk');
      b.box('metal', a, c, 3.91, 3.99, -.58, -.48, 'bk');
      for (let j = 0; j < 7; j++) {
        const x = a + pitch * (j + .5) / 7;
        b.box('metal', x - .029, x + .029, 3.45, 3.92, -.54, -.5, 'bkt');
      }
      b.colour.setRGB(.49, .17, .031);
      b.front('lamp', a, c, 3.973, 3.993, -.59);
    }
  }
}

/** A half-drawn blind on one sliding leaf. A real gap between each pair
 * of slats lets the room, mullions and diners move behind it. The dark
 * cord and the bottom rail stand proud of the slats. All of the fittings
 * stay behind the balcony rail and fit the existing metal and lamp batches. */
function innBlind(b: CityMeshBuilder, left: number, right: number, top: number, seed: number, sash = false): void {
  const drop = 5 + (seed >>> 12) % 8;
  const foot = top - drop * .092;
  const z = sash ? -.307 : -.46 - .19 * ((seed >>> 8) % 3);
  if (sash) b.tint('#403534').box('metal', left, right, top, top + .064, z - .028, -.212, 'k');
  for (let i = 0; i < drop; i++) {
    const h = top - .092 * i;
    b.tint(i % 3 ? '#994f2b' : '#733c2d').front('metal', left, right, h - .066, h, z);
  }
  b.tint('#33232b');
  for (const x of [left + .115, right - .115]) b.front('metal', x - .014, x + .014, foot, top + .025, z - .009);
  b.box('metal', left - .025, right + .025, foot - .042, foot + .033, z - .042, z + .035, 'kt');
  b.colour.setRGB(.27, .079, .021);
  b.front('lamp', left, right, foot - .05, foot - .028, z - .046);
}

/** The inns' dining galleries. Some bays keep the actual shoji and silhouettes, while
 * open bays look into a parallax room with customers beyond the balcony, through sliding sashes. */
export function innGallery(b: CityMeshBuilder, lot: PeriodLot, floor: number, y: number, bays: number): void {
  const pitch = lot.width / bays, start = -lot.width / 2;
  // Keep the outside bays for projecting signs, blinds and the flower box.
  // One occupied room per floor along Yumoto, staggered up the facade.
  const dining = diningBay(lot, floor, bays);
  for (let i = 0; i < bays; i++) {
    const value = hashInts(lot.seed, 1986, floor, i) >>> 0;
    const teahouse = lot.character === 'gion' || lot.character === 'nanokamachi';
    if (value % 5 >= 3 && !mountain(lot) && !teahouse) continue;
    const a = start + pitch * i + .125, c = a + pitch - .25;
    const occupied = dining === i, room = !occupied && value % 5 === 1;
    // Project a window seat into a clear central bay. Leave the outside
    // bays for the blade sign, and keep the breakfast tables in place.
    const seated = mountain(lot) && lot.row === 1 && floor <= 2 && i > 0 && i < bays - 1 &&
      !occupied && value % 4 === 1 && b.windowSeat?.(value & 8 ? 'tsukimi' : 'tsubaki',
        (a + c) / 2, y + .13, .104, c - a, 0);
    if (seated) {
      b.colour.setRGB(.88, .398, .091);
      b.paperLight(PAPER_LIGHT.fanlight, () => b.front('lamp', a, c, y + 2.05, y + 2.44, .12));
      continue;
    }
    if (occupied) {
      diningScreen(b, a, c, y + .13, y + 2.03, .12, value);
      supper(b, (a + c) / 2, y, lot.side, value, 2.42);
    } else if (teahouse && !room) {
      const rooms = ['tea', 'dining', 'curtain', 'banquet', 'shoji'] as const;
      paintedFront(b, rooms[value % rooms.length]!, a, c, y + .13, y + 2.03, .12, .77 + (value % 29) / 100);
    } else if (mountain(lot) && !room) {
      const choices = lot.district === 'onsen' ? ['dining', 'curtain', 'banquet', 'shoji'] as const : ['library', 'shoji', 'lounge', 'corner'] as const;
      paintedFront(b, choices[(value + i) % choices.length]!, a, c, y + .13, y + 2.03, .12, .79 + (value % 31) / 100);
    } else if (room) {
      b.print = shopTilePrint(shopTileIndex(value & 8 ? 'lounge' : 'kissaten'), .67);
      b.colour.setRGB((value % 997) / 5000, 1.2, 0);
      b.front('shop', a, c, y + .13, y + 2.03, .12);
    } else {
      const glow = .72 + (value % 31) / 100;
      b.colour.setRGB(glow, .355 * glow, .092 * glow);
      b.paperLight(PAPER_LIGHT.shoji, () => b.front('lamp', a, c, y + .13, y + 2.03, .12));
    }
    // The fanlight belongs to this room. Vary both its wattage and the
    // height of the blind independently of the room art and lot stream.
    const glow = room || occupied ? 1.08 : .34 + .78 * ((value >>> 19) % 17) / 16;
    b.colour.setRGB(1.16 * glow, .51 * glow, .12 * glow);
    b.paperLight(PAPER_LIGHT.fanlight, () => b.front('lamp', a, c, y + 2.02, y + 2.44, .12));
    b.colour.set('#592928');
    const screened = !room && !occupied && floor < 3 && value % 3 === 0 &&
      snowWindow(b, lot, a, c, y + .13, y + 2.02, .12);
    const panes = screened ? 1 : room ? 3 : 2;
    for (let j = 1; j < panes; j++) {
      const x = a + j * (c - a) / panes;
      b.box('metal', x - .029, x + .029, y + .13, y + 2.44, .054, .125, 'bkt');
    }
    b.box('metal', a, c, y + 1.99, y + 2.05, .03, .11, 'bk');
    // Nikkō already has full-width reed shades in mountainShop.
    if ((teahouse || lot.district === 'onsen') && c - a > 1.52 && !room && !occupied && (value & 3) === 0) {
      const outer = (value & 4) ? a + .04 : (a + c) / 2;
      innBlind(b, outer, outer + (c - a) / 2 - .04, y + 2.415, value);
    }
  }
  // The mountain inns have a bevel on the cap of the rail.
  if (!mountain(lot)) {
    b.colour.setRGB(.27, .08, .019);
    b.front('lamp', start, -start, y + .89, y + .932, -1.16);
  }
}

/** A tall lit sign at right angles to the street, high enough to read over the shop lights. */
export function innBlade(b: CityMeshBuilder, lot: PeriodLot, height: number): void {
  if (lot.clearance < 2.8) return;
  const x = lot.side * (lot.width / 2 - .58), lo = height - 2.98, hi = height - .27;
  const z = -Math.min(3.15, lot.clearance - .3);
  if (b.innSign) {
    b.innSign(x, lo, -z, lot.seed);
    return;
  }
  b.colour.set('#49291f');
  b.box('metal', x - .11, x + .11, lo, hi, z, z + 1.38, '');
  for (const y of [lo + .3, hi - .3]) b.box('metal', x - .05, x + .05, y, y + .13, z + 1.35, 0);
  for (const s of [-1, 1] as const) paintedSide(b, 'ryokan', x + s * .123, z + .08, z + 1.3, lo + .1, hi - .1, s, 1.45);
  b.colour.setRGB(.81, .21, .046);
  b.front('lamp', x - .04, x + .04, lo + .12, hi - .12, z - .012);
}

/** A projecting cross gable. Its dark tiles turn up at the verge, over two nested
 * cedar bargeboards. The pale infill is set back from the carved timber ends. */
export function crossGable(b: CityMeshBuilder, x: number, y: number, z: number, radius: number, depth: number): void {
  const rise = radius * .53, back = z + depth;
  b.colour.set('#f3d49f');
  b.face('wall', [[x - radius, y, z + .24], [x, y + rise, z + .24], [x + radius, y, z + .24]], [0, 0, -1]);
  b.colour.set('#742d22');
  b.box('metal', x - radius, x + radius, y - .12, y + .09, z + .05, back, 'k');
  for (const i of [-2, -1, 0, 1, 2]) {
    const a = x + i * radius * .24;
    b.box('metal', a - .067, a + .067, y + .08, y + rise * (1 - Math.abs(i) * .24), z + .12, z + .25, 'bkt');
  }
  for (const s of [-1, 1] as const) {
    const knots = [[0, 1], [.72, .19], [1, .06], [1.13, .12]] as const;
    for (let i = 1; i < knots.length; i++) {
      const [u, v] = knots[i - 1]!, [u1, v1] = knots[i]!;
      const a = x + u * radius * s, c = x + u1 * radius * s, h = y + v * rise, h1 = y + v1 * rise;
      const dist = Math.hypot(c - a, h - h1);
      b.colour.set('#455786');
      b.face('roof', [[a, h + .2, z], [c, h1 + .2, z], [c, h1 + .2, back], [a, h + .2, back]], [s * (h - h1) / dist, Math.abs(c - a) / dist, 0]);
      b.colour.set('#64291a');
      b.face('metal', [[a, h - .03, z], [c, h1 - .03, z], [c, h1 + .19, z], [a, h + .19, z]], [0, 0, -1]);
      b.colour.set('#20213a');
      b.face('roof', [[a, h + .09, z - .04], [c, h1 + .09, z - .04], [c, h1 + .24, z - .04], [a, h + .24, z - .04]], [0, 0, -1]);
      b.colour.setRGB(.53, .198, .051);
      b.face('lamp', [[a, h + .016, z - .02], [c, h1 + .016, z - .02], [c, h1 + .053, z - .02], [a, h + .053, z - .02]], [0, 0, -1]);
    }
  }
  b.colour.set('#292a48');
  b.box('roof', x - .16, x + .16, y + rise + .09, y + rise + .42, z - .18, back);
  b.colour.setRGB(.87, .37, .067);
  b.face('lamp', [[x, y + rise + .14, z - .19], [x - .11, y + rise + .25, z - .19], [x, y + rise + .36, z - .19], [x + .11, y + rise + .25, z - .19]], [0, 0, -1]);
}

/** Timber bays with the upper floor carried on brackets. The plaster between them
 * and the doors, signs, laundry and balconies on the original frontage remain. */
export function merchantFront(b: CityMeshBuilder, lot: PeriodLot, ground: number, storey: number, front: number, bays: number, refit = false): void {
  if (lot.clearance < 1.88 || lot.storeys > 4) return;
  const width = lot.width, half = width / 2, pitch = width / bays;
  const pick = hashInts(lot.seed, 1986, 315) >>> 0;
  const red = b.signs === SIGN_REGIONS.kyoto;
  const trim = hashInts(lot.seed, 1263) >>> 0;
  const redLacquer = ['#752e22', '#943626', '#642721'];
  const cedar = ['#704732', '#51322a', '#73412b', '#583b34'];
  const wood = red ? redLacquer[trim % 3]! : cedar[trim % 4]!;
  // In a row of souvenir dealers, include shops refitted with a
  // copper- or aluminium-clad kanban over the original ground canopy.
  const metal = lot.character !== 'gion' && trim % 10 < (mountain(lot) ? 4 : 3);
  const frame = !metal ? wood : trim & 8 ? '#655247' : '#747b74';
  const y = ground + .22;
  eave(b, width, y, -1.73, true, 0, mountain(lot));
  fitTiles(b, lot, y, -1.73);
  eaveEnds(b, lot, y - .12);
  if (lot.storeys >= 2) hangingLights(b, lot, bays, ground + 2.436);
  // An independent false front replaces this roof trim. Retain the
  // canopy, lights and rooms behind the new piers and lintels.
  if (!refit && metal) {
    const lip = trim & 8 ? '#426560' : '#796356';
    b.tint(lip).box('metal', -half, half, front - .46, front + .02, -.375, .08, 'k');
    b.tint('#b6aa8b').box('metal', -half, half, front - .49, front - .43, -.473, -.23, 'k');
    b.tint('#433e37').box('metal', -half, half, front + .012, front + .092, -.417, .11, 'k');
    for (let i = 1; i < 2 * bays; i++) {
      const x = -half + pitch * i * .5;
      b.tint(frame).box('metal', x - .018, x + .018, front - .43, front, -.409, -.37, 'btk');
    }
  } else if (!refit) {
    eave(b, width, front - .12, -1.18, false, 0, mountain(lot));
    if (width > 4.8 && lot.storeys <= 3 && pick % 3 === 1)
      crossGable(b, 0, front, -1.36, Math.min(half * .78, 3.55), 2.55);
  }
  for (let i = 0; i <= bays; i++) {
    const a = -half + i * pitch;
    b.colour.set(wood);
    b.box('metal', a - .1, a + .1, i && i < bays ? ground : .14, refit ? front - .35 : front - .2, refit ? -.151 : -.25, .02, 'bkt');
    b.box('metal', a - .113, a + .113, y - .37, y - .18, -1.55, -.2, 'kt');
    b.box('metal', a - .15, a + .15, y - .52, y - .36, -1.09, -.19, 'kt');
    b.colour.setRGB(.68, .22, .037);
    b.front('lamp', a - .084, a + .084, y - .33, y - .23, -1.56);
    if (i === bays) break;
    const lantern = metal && lot.clearance >= 2.49 ? i === (lot.side > 0 ? 0 : bays - 1) : i === bays - 1 || i % 2 === 0;
    const centre = a + pitch / 2;
    // At a corner shop the first lamp hangs out at the eave. Its
    // bracket reaches back to the beam between the projecting rafters.
    const corner = lot.typology === 'shophouse' && lot.district === 'onsen' && lot.clearance > 3.16 &&
      pitch > 1.89 && i === (lot.side > 0 ? bays - 1 : 0) && exposedEnd(lot) &&
      bronzeLamp(b, lot, centre, y - .202, -1.712);
    if (lantern && !corner) {
      const vermilion = red || !!((pick + i) % 3);
      if (vermilion || lot.typology !== 'shophouse' || !bronzeLamp(b, lot, centre, y - .23, -1.33))
        bayLamp(b, lot, i, pitch, centre, y - .23, -1.33, vermilion);
    }
    for (let floor = 1; floor < lot.storeys; floor++) {
      const sill = ground + (floor - 1) * storey + .57, head = sill + 1.74;
      const glow = (hashInts(lot.seed, floor, i, 317) >>> 0) % 20;
      // Leave some rooms with clear glass. Backlit paper in the others.
      if (mountain(lot)) {
        const views = lot.district === 'onsen' ? ['dining', 'banquet', 'curtain', 'shoji', 'dining'] as const : ['shoji', 'lounge', 'library', 'curtain', 'shoji'] as const;
        paintedFront(b, views[(i + floor + pick) % views.length]!, a + .2, a + pitch - .2, sill, head, -.13, .73 + glow * .018);
        if (floor <= 2 && (glow + floor) % 2 === 0)
          snowWindow(b, lot, a + .2, a + pitch - .2, sill, head - .085, -.13);
      } else if (glow > 4) {
        const light = .18 + glow * .052;
        b.colour.setRGB(light, light * .45, light * .11);
        b.paperLight(PAPER_LIGHT.shoji, () => b.front('lamp', a + .2, a + pitch - .2, sill, head, -.13));
      }
      b.colour.set(frame);
      for (const dx of mountain(lot) && !metal ? [.15, pitch - .15] : [.15, pitch - .15, pitch / 2])
        b.box('metal', a + dx - .055, a + dx + .055, sill, head, -.19, -.07, 'bkt');
      // The centre bay of a wide shop has room for a full reed roll.
      // Mount the headrail to the lintel and leave both end bays open.
      const screen = floor === 1 && lot.district === 'onsen' && bays >= 3 && i === Math.floor(bays / 2) &&
        (width > 7 || trim % 3 === 0) && reedShade(b, lot, centre, head - .015, -.534,
          pitch - .31, .677 + .087 * (glow % 4));
      if (screen)
        b.tint(wood).box('metal', a + .118, a + pitch - .118, head + .011, head + .091, -.588, -.155, 'k');
      if (metal || refit) {
        // Projecting top-hung ventilator. Lift a blind on one sash only.
        b.tint(frame).box('metal', a + .15, a + pitch - .15, head - .37, head - .303, -.243, -.09, 'k');
        if (!screen && (trim + floor + i) % 3 === 0)
          innBlind(b, a + .231, a + pitch * .5 - .057, head - .39, hashInts(trim, floor, i), true);
      } else if (((trim >> 3) + i + floor) % 3 === 0) {
        // Narrow wooden subframe across one sliding leaf. The large
        // spaces in the other half of the room still show the interior.
        const span = pitch / 2 - .26;
        b.tint(wood).box('metal', a + .18, a + .226, sill, head, -.244, -.185, 'bkt');
        b.tint(wood).box('metal', a + .18, a + pitch / 2, sill + .7, sill + .755, -.266, -.189, 'k');
        for (let k = 1; k < 7; k++) {
          const x = a + .205 + k * span / 7;
          b.box('metal', x - .016, x + .016, sill, head, -.25, -.19, 'btk');
        }
      }
    }
  }
  for (let floor = 1; floor < lot.storeys; floor++) {
    const sill = ground + (floor - 1) * storey + .57;
    b.colour.set(frame);
    for (const h of [sill, sill + 1.84]) b.box('metal', -half, half, h - .14, h, -.26, 0, 'bk');
    b.colour.setRGB(.29, .069, .014);
    b.front('lamp', -half, half, sill - .072, sill - .047, -.27);
    if (floor + 1 < lot.storeys) {
      if (metal || refit) b.tint(frame).box('metal', -half, half, sill + 1.874, sill + 1.996, -.55, 0, 'k');
      else eave(b, width, sill + 2, -.91, false, 0, mountain(lot));
    }
  }
  const cornice = ground + (lot.storeys - 1) * storey - .15;
  for (let i = 0; i < bays; i++) {
    const x = -half + pitch * i;
    const glow = metal ? .29 : .51 + .072 * (trim % 5);
    b.colour.setRGB(glow, glow * (metal ? .59 : .338), glow * (metal ? .31 : .104));
    b.paperLight(PAPER_LIGHT.fanlight, () => b.front('lamp', x + .14, x + pitch - .14, cornice, front - .38, -.16));
  }
}

/** The gable facing approaching traffic. The sloped bargeboards and their
 * soffits run right to the outer corners of CityMeshBuilder.gableRoof. */
export function timberGable(b: CityMeshBuilder, lot: PeriodLot, h: number, rise: number, overhang: number,
  front = 0, extraWidth = 0): void {
  if (fitBargeboard(b, lot, h, rise, overhang, front)) return;
  const s = lot.side, half = lot.width / 2, end = lot.depth;
  const ridge = (front + end) / 2, run = (end - front) / 2 + overhang;
  const top = h + rise, eave = h - rise * overhang / run;
  const x = s * half, edge = s * (half + extraWidth + overhang * .6);
  const previous = b.colour.clone(), face: Vec3 = [s, 0, 0];
  for (const direction of [-1, 1]) {
    const z = ridge + direction * run;
    const board = (out: number, low: number, high: number, colour: string) => {
      const a = edge + s * out;
      b.tint(colour).face('metal', [[a, eave + low, z], [a, top + low, ridge],
        [a, top + high, ridge], [a, eave + high, z]], face);
    };
    board(0, -.23, 0, '#503228');
    board(.018, -.06, .085, '#303443');
    const length = Math.hypot(run, top - eave);
    b.tint('#332524').face('metal', [[x, eave - .23, z], [x, top - .23, ridge],
      [edge, top - .23, ridge], [edge, eave - .23, z]], [0, -run / length, direction * (eave - top) / length]);
  }
  // The tie beam and king posts divide the large expanse of plaster.
  // Keep all of the framing under the tiles and within the overhang.
  const timber = '#573429';
  const block = (a: number, c: number, bottom: number, head: number, depth: number, colour: string) =>
    b.tint(colour).box('metal', Math.min(x, x + s * depth), Math.max(x, x + s * depth),
      bottom, head, a, c, s < 0 ? 'r' : 'l');
  block(front, end, h - .085, h + .12, .115, timber);
  for (const i of [-2, -1, 1, 2]) {
    const z = ridge + i * (end - front) * .154;
    block(z - .067, z + .067, h + .12, h + rise * (1 - .308 * Math.abs(i)), .086, timber);
  }
  const w = Math.min(.77, (end - front) * .104), sill = h + .21, head = h + rise * .61;
  block(ridge - .087, ridge + .087, head, top, .11, timber);
  b.tint('#1e191c').side('metal', x + s * .02, ridge - w, ridge + w, sill, head, s);
  for (const z of [ridge - w, ridge + w]) block(z - .065, z + .065, sill, head, .09, timber);
  for (const y of [sill, head]) block(ridge - w - .08, ridge + w + .08, y - .05, y + .05, .122, '#704632');
  const slats = Math.floor((head - sill) / .17);
  for (let i = 1; i < slats; i++) {
    const y = sill + (head - sill) * i / slats;
    b.tint('#896048').face('metal', [[x + s * .117, y - .043, ridge - w], [x + s * .117, y - .043, ridge + w],
      [x + s * .04, y + .043, ridge + w], [x + s * .04, y + .043, ridge - w]], [s * .745, .667, 0]);
  }
  b.colour.copy(previous);
}

/** Only exposed ends of a row have windows. Keep the openings clear of adjacent roofs. */
export function galleryEnd(b: CityMeshBuilder, lot: PeriodLot, h: number): void {
  const s = lot.side, gap = lot.realFlankGap?.[s < 0 ? 0 : 1] ?? 0;
  if (gap < .95 || lot.depth < 4 || h < 5.2) return;
  const x = s * (lot.width / 2 + .065), z1 = Math.min(lot.depth - .4, 9.5), count = Math.floor(z1 / 2.2);
  for (let i = 0; i < count; i++) {
    const pitch = (z1 - .32) / count, a = .32 + i * pitch;
    const light = .25 + (hashInts(lot.seed, i, 319) >>> 0) % 37 / 56;
    b.colour.setRGB(light, light * .41, light * .129);
    b.paperLight(PAPER_LIGHT.shoji, () => b.side('lamp', x, a + .09, a + pitch - .09, 3.55, 4.95, s));
    b.colour.set('#572b22');
    b.box('metal', x - .1, x + .1, .08, 5.1, a - .1, a + .1, 'bt');
  }
  b.colour.set('#472123');
  for (const y of [3.4, 4.95]) b.box('metal', x - .12, x + .12, y, y + .16, .08, z1 + .12);
  b.colour.set('#383e5d');
  b.box('roof', x - .28, x + .28, 5.1, 5.26, .06, z1 + .16);
}

/** Aizu ware in the shop window. Three shelves, nested vermilion and black bowls
 * with thin gilt rims, each set out in front of the paper so that the displays
 * have depth even looking almost parallel to the shopfront. */
export function lacquerWindow(b: CityMeshBuilder, lot: PeriodLot): void {
  if (lot.width < 5 || lot.clearance < 1.85) return;
  const width = Math.min(2.32, lot.width * .31), x = lot.side * (lot.width / 2 - .75 - width / 2);
  const start = x - width / 2, end = x + width / 2;
  b.colour.setRGB(1.19, .59, .13);
  b.paperLight(PAPER_LIGHT.shoji, () => b.front('lamp', start, end, .42, 2.36, -.19));
  b.colour.set('#59271a');
  b.box('metal', start, end, .05, .52, -.75, -.12, 'bk');
  for (const a of [start, end]) b.box('metal', a - .054, a + .054, .05, 2.43, -.79, -.1, 'bk');
  for (let j = 0; j < 4; j++) {
    const y = .54 + j * .61;
    b.colour.set('#7c3923');
    b.box('metal', start, end, y - .082, y, -.78, -.19, 'k');
    b.colour.setRGB(.58, .211, .042);
    b.front('lamp', start, end, y - .048, y - .029, -.79);
    if (j === 3) break;
    for (let i = 0; i < 3; i++) {
      const a = start + width * (i + .5) / 3, r = Math.min(.225, width / 7.6) * (j === 1 ? .82 : 1);
      const red = (i + j) % 3 !== 0, h = y + r * 1.08;
      const point = (n: number, radius: number, py: number): Vec3 =>
        [a + Math.cos(n * Math.PI / 4) * radius, py, -.49 + Math.sin(n * Math.PI / 4) * radius];
      for (let n = 0; n < 8; n++) {
        const mid = (n + .5) * Math.PI / 4, normal: Vec3 = [.92 * Math.cos(mid), -.39, .92 * Math.sin(mid)];
        if (red) b.colour.setRGB(.54, .023, .008);
        else b.colour.setRGB(.038, .011, .018);
        b.colour.multiplyScalar(n === 5 ? 1.6 : n % 3 === 2 ? .9 : .55);
        b.face('lamp', [point(n, r * .52, y), point(n + 1, r * .52, y), point(n + 1, r, h), point(n, r, h)], normal);
        b.colour.setRGB(.92, .328, .045);
        b.face('lamp', [point(n, r, h), point(n + 1, r, h), point(n + 1, r, h + .023), point(n, r, h + .023)], normal);
        b.colour.set('#401308');
        b.face('metal', [[a, h, -.49], point(n, r, h + .023), point(n + 1, r, h + .023)], [0, 1, 0]);
      }
    }
  }
}
