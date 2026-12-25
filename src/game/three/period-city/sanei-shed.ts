import { WALL_PATTERN, WINDOW_KIND, type CityMeshBuilder, type Vec3 } from './geometry';
import { hashInts, seeded } from './layout';
import { shopTileIndex, shopTilePrint } from './shop-tiles';
import { lateRoomSeed } from './window-suites';
import { printSlice, signIndex, signPrint } from './signs';
import { REAL_QUAY_SIGN } from '../real/city';
import { QUAY_BOARD } from '../real/city-quay';

const steel = '#4a4b61', blue = '#16428e', brass = '#d09947', iron = '#242333';

/** The name is painted right across the folds of the blue sheet metal. Keep
 * the two parts of the existing print on either side of the hoist girders.
 * Narrow returns in the sheet cast a dark seam when seen along the wharf. */
function lettering(b: CityMeshBuilder, top: boolean) {
  const paint = signPrint('board', signIndex('board', '三栄海運'));
  const { left, width, folds, margin, upper, lower } = QUAY_BOARD;
  const { bottom: lo, top: hi, v0, v1 } = top ? upper : lower;
  const [u, v, right, high] = printSlice(paint, v0, v1);
  // Four facets per rib, with sloped returns. The UV runs continuously
  // over the folds so the sign remains legible head-on and foreshortens
  // as the chase camera draws level with the loading bay.
  const fold = [[0, -.28], [.62, -.28], [.71, -.325], [.91, -.325], [1, -.28]] as const;
  const at = (f: number) => right - (right - u) * (margin + (1 - 2 * margin) * f / folds);
  b.colour.setRGB(...REAL_QUAY_SIGN);
  for (let i = 0; i < folds; i++) {
    for (let j = 1; j < fold.length; j++) {
      const [a, z0] = fold[j - 1], [c, z1] = fold[j];
      const x0 = left + width * (i + a) / folds, x1 = left + width * (i + c) / folds;
      const len = Math.hypot(x1 - x0, z1 - z0);
      b.print = [at(i + c), v, at(i + a), high];
      b.face('sign', [[x1, lo, z1], [x0, lo, z0], [x0, hi, z0], [x1, hi, z1]], [(z1 - z0) / len, 0, (x0 - x1) / len]);
    }
  }
  for (const y of [lo - .12, hi]) b.tint(iron).box('metal', -13.8, 5.85, y, y + .12, -.39, -.04);
}

/** A slatted export case on skids. The end grain and top catch the lamp
 * above the loading door. Most of the side stays in the shadow of the straps. */
function crate(b: CityMeshBuilder, x: number, y: number, z: number, lit: number) {
  // Separate cedar planks and steel strapping. Each face picks up the
  // loading light at its own angle, including the lid seen from above.
  const pattern = b.pattern;
  b.pattern = WALL_PATTERN.siding;
  const batch = hashInts(Math.round(x * 100), Math.round(y * 100), 31);
  const timber = (.5 + 1.5 * lit) * (.73 + (batch % 37) / 86);
  b.colour.setRGB(.49 * timber, .26 * timber, .11 * timber);
  b.box('wall', x, x + 1.42, y + .09, y + 1.24, z, z + 1.07, 'bl');
  b.colour.multiplyScalar(.68);
  b.side('wall', x, z, z + 1.07, y + .09, y + 1.24, -1);
  b.pattern = pattern;
  for (let i = 1; i < 6; i++) {
    const h = y + .09 + i * .192;
    b.tint('#3b2c24').front('metal', x, x + 1.42, h, h + .014, z - .012);
    b.side('metal', x - .013, z, z + 1.07, h, h + .014, -1);
  }
  for (const u of [x + .15, x + 1.16]) {
    b.tint(iron).box('metal', u, u + .096, y, y + 1.26, z - .036, z + 1.09);
  }
  for (const h of [y + .095, y + 1.13]) b.tint('#bb8245').box('metal', x - .045, x + .009, h, h + .108, z, z + 1.07);
  if (batch % 3) {
    // A diagonal brace across the side panel, fitted between the skids
    // and carrying the load to the upper batten.
    const brace = (dy: number, dz: number): Vec3 => [x - .024, y + dy, z + dz];
    b.tint('#976544').face('wall', [brace(.203, 0), brace(.203, .14), brace(1.13, 1.07), brace(1.13, .93)], [-1, 0, 0]);
  }
  const tag = z + (batch % 3 ? .084 : .46);
  b.tint('#d0c4a2').side('metal', x - .031, tag, tag + .43, y + .73, y + .99, -1);
  for (const [off, length] of [[.052, .29], [.094, .14], [.147, .23]]) {
    b.tint(iron).side('metal', x - .038, tag + .05, tag + .05 + length, y + .73 + off, y + .75 + off, -1);
  }
  // A paper manifest at one end of the broad face, behind the straps.
  if (batch % 4 !== 0) {
    b.tint('#bfac83').front('metal', x + .3, x + .61, y + .65, y + .97, z - .022);
    for (const h of [.72, .78, .89]) b.tint('#49362e').front('metal', x + .34, x + .57, y + h, y + h + .023, z - .033);
  }
}

/** The first two bays are shut. The third gives a view past a stack
 * of parcels to the lit back wall and the beams over the sorting floor. */
function loadingBay(b: CityMeshBuilder, x: number, open: boolean) {
  const light = x - 1.22, z = open ? 5.64 : -.09;
  b.tint(steel).box('metal', x - 3.31, x + 3.31, 4.83, 5.09, -.42, 0);
  for (const dx of [-3.22, 3.22]) {
    b.tint(steel).box('metal', x + dx - .11, x + dx + .11, .22, 4.83, -.39, 6.04);
    for (let i = 0; i < 6; i++) {
      b.tint(i % 2 ? iron : brass).box('metal', x + dx - .13, x + dx + .13, .23 + i * .29, .52 + i * .29, -.46, -.065);
    }
  }
  // Galvanised sheet closes the door or backs the open sorting room.
  // The wall lamp drives its hot spot and the reflections move over the ribs.
  const oldPattern = b.pattern;
  b.pattern = WALL_PATTERN.sheet;
  b.tint(open ? '#baa38a' : '#777681').front('wall', x - 3.21, x + 3.21, .21, 4.85, z);
  b.pattern = oldPattern;
  for (let i = 0; i < 7; i++) {
    const l = x - 3.15 + i * .9;
    b.tint(steel).box('metal', l, l + .044, .23, 4.83, z - .074, z + .004, 'bk');
  }
  if (!open) {
    // A glazed strip above the shutter lock admits light from the aisle
    // behind the sheet. The ends of each shutter are left in shadow.
    const saved = b.window;
    b.tint(iron).box('metal', x - 2.84, x + 1.32, 3.48, 4.23, z - .102, z - .077, 'bk');
    for (let i = 0; i < 4; i++) {
      const start = x - 2.77 + i * 1.02;
      b.window = [.057 + .037 * i, i === 0 && x < -8 ? WINDOW_KIND.dark : WINDOW_KIND.office];
      b.tint('#926751').front('glass', start, start + .955, 3.55, 4.16, z - .114);
    }
    b.window = saved;
    // Irregularly worn lower kick plate with its hasp, pull and vent.
    b.tint('#62564b').box('metal', x - 3.12, x + 3.12, .24, .43, z - .093, z);
    b.tint(iron).box('metal', x - .045, x + .045, .31, 4.8, z - .139, z);
    b.tint('#8b8076').box('metal', x - .22, x + .22, .91, 1.03, z - .196, z - .115);
    b.tint(brass).box('metal', x + .076, x + .17, .83, .985, z - .22, z - .15);
    b.tint(iron).front('metal', x + 1.46, x + 2.16, 3.52, 3.96, z - .05);
    for (let k=0; k<6; k++) {
      const h = 3.545 + k * .068;
      b.tint('#777265').front('metal', x + 1.5, x + 2.12, h, h + .026, z - .069);
    }
  }
  if (open) {
    for (let i = 0; i < 4; i++) {
      const u = x + 1.2 - 1.49 * i;
      crate(b, u, .214, 3.15, .10);
      if (i !== 1) crate(b, u, 1.48, 3.18, .17);
    }
    b.tint(iron).box('metal', x - 3.22, x + 3.22, 4.61, 4.83, 3, 3.23);
    b.colour.setRGB(3.78, 2.56, .92);
    b.box('lamp', x - 2.5, x + 2.5, 4.53, 4.62, 3.01, 3.22, '');
  }
  b.tint(iron).box('metal', light - .06, light + .06, 4.52, 4.68, -1.24, .01);
  b.cylinder('metal', light, 4.36, -1.17, .41, .19, 9);
  b.colour.setRGB(4.8, 1.82, .43);
  b.cylinder('lamp', light, 4.24, -1.17, .34, .13, 9);
  b.wallLamp(light, 4.23, -1.19, 2.7, 45 + x);
  b.beacon(light, 4.26, -1.2, 4.1, 1.75, .39, .54);
}

function dispatch(b: CityMeshBuilder) {
  const grain = seeded(6316), previous = b.window;
  b.tint('#716678').box('wall', 5.91, 13.92, .22, 10.37, 0, 16);
  for (const y of [.45, 4.24, 7.47]) {
    b.tint(steel).box('metal', 5.82, 14, y + 2.63, y + 2.76, -.36, .05);
    b.tint(iron).box('metal', 6.22, 13.5, y, y + 2.65, -.19, .02);
    for (let i = 0; i < 3; i++) {
      const u = 6.36 + 2.37 * i;
      b.window = [lateRoomSeed(.055 + grain() * .22, .1 + .09 * i, .83), i === 2 && y > 6 ? WINDOW_KIND.dark : WINDOW_KIND.office];
      b.tint('#8c6348').front('glass', u, u + 2.23, y + .22, y + 2.48, -.209);
      b.tint(steel).box('metal', u - .13, u + .008, y, y + 2.66, -.31, -.19);
      b.tint(iron).front('metal', u, u + 2.23, y + 1.81, y + 1.87, -.22);
      // Keep the transom transparent. The traced workroom supplies
      // ceiling tubes, cabinets and blinds that shift past the metal bars.
      b.tint(iron).box('metal', u + 1.09, u + 1.14, y + .22, y + 2.48, -.263, -.21, 'bkt');
      if (i === 1 && y > 4) {
        for (let j = 0; j < 7; j++) b.tint('#a57f69').front('metal', u, u + 2.23, y + 1.72 + .11 * j, y + 1.785 + .11 * j, -.236);
      }
    }
    b.tint('#a98780').box('stone', 6.13, 13.66, y, y + .12, -.39, .04);
  }
  b.window = previous;
  b.tint('#494051').box('roof', 5.79, 14, 10.33, 10.54, -.52, 16.3);
  b.tint(steel).box('metal', 5.98, 13.94, 3.44, 3.62, -2.44, 0);
  b.colour.setRGB(1.82, .87, .21);
  for (const x of [7.66, 11.62]) b.box('lamp', x - .64, x + .64, 3.31, 3.44, -2.38, -2.19);
}

/** An I-beam projects out over the open bay. Behind the chain and
 * travelling block the night crew's lamp grazes the inner corrugations. */
function hoist(b: CityMeshBuilder) {
  const print = b.print;
  b.print = shopTilePrint(shopTileIndex('forklift'), .72);
  b.colour.setRGB(.048, 1, 0);
  b.side('shop', 5.445, .04, 5.8, .23, 4.78, -1);
  b.print = print;
  for (const z of [.22, 2.87, 5.64])
    b.tint('#8c643e').box('metal', 5.29, 5.44, .23, 4.78, z, z + .09, 'bt');
  for (const y of [.28, 2.36, 4.5]) b.tint(steel).box('metal', 5.35, 5.44, y, y + .075, .07, 5.9);
  for (const y of [4.4, 4.77]) b.tint('#786255').box('metal', 3.02, 3.37, y, y + .07, -2.78, 5.85, '');
  b.tint(steel).box('metal', 3.15, 3.25, 4.47, 4.77, -2.74, 5.8);
  const bar = (y: number, z: number): Vec3 => [3.2, y, z];
  b.face('metal', [bar(4.84, -2.59), bar(5.86, -.32), bar(6, -.32), bar(4.98, -2.59)], [-1, 0, 0]);
  b.tint(brass).box('metal', 2.95, 3.43, 3.92, 4.56, -2.49, -1.89);
  for (const z of [-2.38, -2.02]) b.tint(iron).cylinder('metal', 3.2, 2.54, z, .033, 1.42, 5);
  b.tint('#a34833').box('metal', 3.08, 3.31, 2.42, 2.76, -2.43, -1.97);
  for (const h of [2.47, 2.64]) {
    b.colour.setRGB(.83, .38, .046);
    b.side('lamp', 3.069, -2.42, -1.98, h, h + .066, -1);
  }
}

/** Two berths under a common raised roof, with the dispatch office on the
 * far end. The loading apron ends on the original stone quay line. */
export function saneiShed(b: CityMeshBuilder) {
  const saved = b.print, pattern = b.pattern;
  b.tint('#736776').box('stone', -14, 14, -3.1, .21, -3.08, 17);
  b.tint('#b89174').box('stone', -14, 14, -.17, .226, -3.14, -2.78);
  b.pattern = WALL_PATTERN.sheet;
  b.tint(blue).box('wall', -13.95, 5.91, .21, 11.94, 6, 16);
  b.box('wall', -13.95, 5.91, 4.86, 11.94, -.04, 6);
  b.box('wall', -13.95, -13.73, .21, 4.89, -.04, 6);
  b.pattern = WALL_PATTERN.plain;
  lettering(b, true);
  lettering(b, false);
  b.tint(steel).box('roof', -14, 5.92, 11.99, 12.22, -.56, 16.14);
  b.tint(iron).box('metal', -13.92, 5.92, 6.89, 7.17, -.69, .03);
  for (const x of QUAY_BOARD.lamps) {
    b.tint(steel).box('metal', x - .09, x + .09, 11.6, 11.69, -1.25, .1);
    b.tint(iron).box('metal', x - .87, x + .87, 11.42, 11.68, -1.39, -.97);
    b.colour.setRGB(2.9, 1.96, 1.19);
    const { height, standoff } = QUAY_BOARD;
    b.box('lamp', x - .78, x + .78, height, height + .1, -.28 - standoff - .15, -.28 - standoff + .15, '');
  }
  for (const x of [-13.82, 5.78]) {
    b.tint(steel).box('metal', x - .1, x + .1, .21, 12.06, -.53, -.12);
    b.cylinder('metal', x, .24, -.64, .115, 11.68, 7);
  }
  for (const x of [-10.51, -4.07, 2.37]) loadingBay(b, x, x > 0);
  hoist(b);
  for (const x of [-12, -4.8, .96, 3.87, 6.37]) crate(b, x, .213, -1.72, .16);
  crate(b, -4.62, 1.47, -1.61, .22);
  crate(b, 4.41, .212, -2.84, .08);
  dispatch(b);
  b.print = saved;
  b.pattern = pattern;
}
