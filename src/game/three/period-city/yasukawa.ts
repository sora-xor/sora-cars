import { buildWhole } from './build-slices';
import { Color } from 'three';
import { isRealPicture } from '../graphics';
import { parkedCar } from './buildings';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, REAL_CLOTH_PATTERN, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { poseAt, seeded, type PeriodCityLayout, type PeriodSide } from './layout';
import { flowerBox } from './mountain-shops';
import { kaikanMarker, nikkoKaikanSlices } from './nikko-kaikan';
import { roadPlantingClear } from './planting';
import { shopTileIndex, shopTilePrint } from './shop-tiles';
import { siteBoard } from './signs';
import { stationBus } from './station-bus';
import { face, rock } from './valley-bank';
import { COACH_COURT, HALL_COURT, KAIKAN_DRIVE, OMOTE_SANDO } from './yasukawa-plan';

// Along the river the dark roofs on the GSI 1974–78 photographs sit
// back from the kerb. Dimensions in road metres from the centreline.
const trades = [
  ['nikkoYuba', 'buns', '#6f3926'], ['nikkoWood', 'lacquer', '#473f35'],
  ['nikkoSoba', 'townhouse', '#2f454d'], ['nikkoFood', 'tea', '#a2442c'],
  ['nikkoGifts', 'souvenirs', '#3d5954'],
] as const;
type Shop = readonly [p: number, side: PeriodSide, width: number, setback: number, depth: number, trade: number, storeys: number];
const shops: readonly Shop[] = [
  [2001, -1, 12, 12, 12, 4, 1], [2017, -1, 15, 13, 11, 2, 2], [2035, -1, 12, 10, 12, 0, 1],
  [2048, -1, 11, 9, 11, 1, 2], [2061, -1, 11, 10, 13, 3, 1], [2084, -1, 15, 9, 10, 2, 2],
  [2100, -1, 12, 9, 11, 4, 1], [2115, -1, 13, 7.8, 10, 3, 2], [2130, -1, 12, 7, 13, 1, 1],
  [2145, -1, 15, 8, 13, 0, 2], [2169, -1, 12, 9, 11, 4, 2], [2183, -1, 13, 9, 10, 2, 1],
  [2199, -1, 14, 7.5, 12, 3, 1], [2149, 1, 13, 9.5, 10, 2, 2], [2168, 1, 15, 9, 11, 1, 1],
  [2187, 1, 16, 9, 13, 4, 2], [2205, 1, 14, 8.5, 14, 0, 1], [2223, 1, 17, 9, 13, 3, 2],
  [2375, -1, 13, 7, 12, 0, 2], [2398, -1, 12, 7, 11, 2, 1], [2416, -1, 17, 7.6, 12, 4, 2],
];

function point(layout: PeriodCityLayout, p: number, d: number, lift: number): Vec3 {
  const at = poseAt(layout.course, p);
  return [at.x + d * Math.cos(at.heading), at.y + lift, at.z - d * Math.sin(at.heading)];
}

// Local X follows the road on the north side. Z points back into the plot.
function place(b: CityMeshBuilder, layout: PeriodCityLayout, p: number, side: PeriodSide, d: number, lift: number, turn = 0) {
  const [x, y, z] = point(layout, p, side * d, lift);
  b.frame(x, y, z, poseAt(layout.course, p).heading + side * Math.PI / 2 + turn);
}

// Stone at the sill, cast concrete below. The narrow recessed strip
// underneath each nosing keeps the steps legible in the shade of the eaves.
function tread(b: CityMeshBuilder, a: number, c: number, y: number, z: number, back: number) {
  b.tint('#655f56').box('wall', a, c, -1.42, y - .026, z + .027, back, 'bkt');
  b.tint('#413932').front('wall', a, c, y - .061, y - .027, z + .019);
  b.tint('#9c9486').box('wall', a, c, y - .03, y, z, back, 'bk');
}

// A display stand in the lee of the awning. Sealed tea canisters,
// lacquerware and paper-wrapped boxes interrupt the long runs of glazing.
function stand(b: CityMeshBuilder, x: number, trade: number, seed: number) {
  const rand = seeded(seed * 347), tin = trade === 3, lacquer = trade === 1, real = isRealPicture();
  for (const u of [x - 1.29, x + 1.29]) {
    b.tint('#55402b').box('wall', u - .063, u + .063, .04, .75, -.78, -.23);
  }
  b.tint('#2f221c').box('wall', x - 1.41, x + 1.41, .18, .73, -.81, -.24);
  for (let i = 0; i < 6; i++) {
    const u = x - 1.4 + i * .47;
    b.tint(i % 3 === 1 ? '#745139' : '#69442e').front('wall', u, u + .453, .22, .69, -.82);
  }
  b.tint('#957046').box('wall', x - 1.49, x + 1.49, .71, .78, -.91, -.19);
  b.tint('#745337').box('wall', x - 1.39, x + 1.39, .78, .92, -.52, -.23);
  for (let j = 0; j < 8; j++) {
    const u = x - 1.16 + .33 * j + rand() * .018;
    const high = .96 + rand() * .11;
    if (tin || lacquer) {
      const coat = lacquer ? j % 2 ? '#521b16' : '#211917' : j % 3 ? '#47533a' : '#a5452e';
      b.tint(coat).cylinder('metal', u, .78, -.697, .119, high - .78, 8);
      b.tint(tin ? '#bdab72' : '#813224').cylinder('metal', u, high, -.697, .123, .024, 8);
      if (tin) b.tint('#ddc9a8').front('wall', u - .042, u + .042, .813, high - .02, -.821);
      if (real && lacquer && j % 3 === 1) {
        // Cream stock cards clipped to the lip below the lacquerware.
        b.tint('#e7d5ac').front('wall', u - .124, u + .124, .676, .795, -.924);
        b.tint('#9d402d').front('wall', u - .111, u - .072, .691, .728, -.93);
        b.tint('#574133').front('wall', u - .053, u + .091, .724, .748, -.93);
      }
    } else {
      const n = 1 + Math.floor(rand() * 3);
      for (let k = 0; k < n; k++) {
        const y = .78 + .089 * k;
        b.tint(j % 3 ? '#b18757' : '#d6c5a2').box('wall', u - .15, u + .15, y, y + .084, -.86, -.53, 'bk');
        b.tint('#7e3f2c').front('wall', u - .04, u + .04, y, y + .084, -.864);
      }
    }
    b.tint(j % 3 ? '#947040' : '#c0ac84').box('wall', u - .146, u + .146, .92, high + .087, -.514, -.25);
  }
}

// The tiled ridge and stepped timber verge follow the two pitches of
// gableRoof. The ends above the narrow alleys are visible from the bend.
function verge(b: CityMeshBuilder, half: number, depth: number, h: number, timber: string, roof: string) {
  const mid = depth / 2, peak = h + 1.52, eave = h - 1.52 * .6 / (mid + .6);
  b.tint(roof).box('roof', -half - .44, half + .44, peak - .056, peak + .123, mid - .154, mid + .154);
  for (const side of [-1, 1]) {
    const x = side * (half + .36);
    for (const z of [-.6, depth + .6]) {
      const trim = (offset: number, top: number, below: number) => {
        const u = x + side * offset;
        b.face('wall', [[u, peak + top, mid], [u, eave + top, z],
          [u, eave + below, z], [u, peak + below, mid]], [side, 0, 0]);
      };
      b.tint(timber);
      trim(0, .005, -.185);
      b.tint('#9d907e');
      trim(.018, .035, -.033);
      face(b.tint('#3e332d'), 'wall', [[x, eave - .185, z], [x, peak - .185, mid],
        [half * side, peak - .185, mid], [half * side, eave - .185, z]], [0, -1, 0]);
    }
  }
}

// The first return beside the shop is bare plaster between a post and
// the kitchen window. Mount the meter and its conduit on this pier.
function services(b: CityMeshBuilder, half: number, s: PeriodSide, depth: number, h: number, seed: number) {
  const x = s * half, coat = seed % 2 ? '#898980' : '#79817b';
  const block = (reach: number, bottom: number, top: number, a: number, c: number) => {
    const end = x + s * reach;
    b.box('metal', Math.min(x, end), Math.max(x, end), bottom, top, a, c, s < 0 ? 'r' : 'l');
  };
  const old = b.pattern;
  b.pattern = seed % 2 ? WALL_PATTERN.siding : WALL_PATTERN.tile;
  b.tint(seed % 2 ? '#624e3e' : '#726a5e').side('wall', x + s * .028, .14, depth, .08, 1.06, s);
  b.pattern = old;
  b.tint('#a69f92').side('wall', x + s * .041, .14, depth, -.54, .11, s);
  b.tint('#554d48');
  block(.1, 1.04, 1.113, .14, depth);
  const z = .89 + (seed % 4) * .104;
  b.tint('#5a5650');
  block(.072, 2.07, h > 4 ? 3.16 : h - .076, z - .045, z + .016);
  const bend = h > 4 ? 3.1 : h - .12;
  block(.15, bend, bend + .061, z - .045, z + .016);
  block(.076, -.92, 1.63, z - .078, z - .013);
  block(.1, 1.55, 2.15, z - .226, z + .226);
  b.tint(coat);
  block(.284, 1.62, 2.08, z - .195, z + .195);
  b.tint('#49463f');
  block(.34, 2.07, 2.125, z - .243, z + .243);
  b.tint('#292826').side('metal', x + s * .29, z - .131, z + .131, 1.8, 2.014, s);
  b.tint('#c4bd9f').side('metal', x + s * .295, z - .096, z + .096, 1.908, 1.964, s);
}

// Hanging cotton panels bow forward at the hem, with a small gap
// between leaves. Leave the hardware and display bays clear.
function doorway(b: CityMeshBuilder, x: number, trade: number, seed: number) {
  const old = b.pattern, n = trade === 0 ? 4 : 3, step = 1.91 / n;
  const cloth = trade === 0 ? '#424a63' : trade === 2 ? '#3f524b' : '#7d443b';
  b.tint('#68503b').box('wall', x - 1.08, x + 1.08, 2.095, 2.153, -.246, -.082, 'k');
  b.pattern = REAL_CLOTH_PATTERN;
  for (let j = 0; j < n; j++) {
    const u = x - .955 + step * j, low = (trade === 0 ? 1.75 : 1.44) + .062 * (seed % 3) + .015 * ((j + seed) % 2);
    const z = -.231 - .078 * Math.sin(j * 4.3 + seed);
    for (const s of [-1, 1]) {
      const edge = u + step * .5 + s * (step * .5 - .008), mid = u + step * .5;
      face(b.tint(cloth), 'wall', [[edge, 2.121, -.251], [mid, 2.121, -.251],
        [mid, low, z - .056], [edge + .026, low + .019, z]], [0, 0, -1]);
    }
  }
  b.pattern = old;
}

function shop(b: CityMeshBuilder, layout: PeriodCityLayout, [p, side, width, d, depth, trade, storeys]: Shop) {
  const real = isRealPicture();
  const half = width / 2, pick = seeded(p * 71), high = storeys === 2, h = high ? 6.05 : 3.5;
  const grade = poseAt(layout.course, p + half).y - poseAt(layout.course, p).y;
  place(b, layout, p, side, d, .11 + grade);
  const [sign, tile, canvas] = trades[trade]!;
  const timber = trade % 2 ? '#594130' : '#3f3129', roof = ['#56686c', '#514748', '#3b5558', '#665148'][p % 4]!;
  const wall = ['#ded2bb', '#bbac91', '#b8b7ae', '#e6ddc8'][trade % 4]!;
  b.tint('#635e55').box('stone', -half, half, -1.48, .02, -.73, depth);
  tread(b, -half, half, .05, -.84, .34);
  b.tint(wall).box('wall', -half, half, .02, h, 0, depth);
  b.gableEnds('wall', -half, half, 0, depth, h, 1.52);
  b.tint(roof).gableRoof('roof', -half, half, 0, depth, h, 1.52, .6);
  if (real) {
    verge(b, half, depth, h, timber, roof);
    services(b, half, side, depth, h, p);
  }
  // Rear chimney pots, rain gutters, and the low shed roof over the pavement.
  const vent = half * (pick() - .5);
  b.tint('#797672').box('metal', vent - .31, vent + .31, h + .81, h + 2.18, depth * .6, depth * .6 + .53);
  b.tint('#393636').box('metal', vent - .39, vent + .39, h + 2.17, h + 2.29, depth * .6 - .09, depth * .6 + .61);
  b.tint(timber).box('wall', -half - .35, half + .35, h - .23, h + .03, -.66, .02);
  const n = Math.round(width / 4.3), w = width / n;
  const joinery = seeded(43 * p);
  const metal = p % 3 === 1 ? '#747366' : '#534d46';
  b.tint(metal).box('metal', -half - .24, half + .24, h - .19, h - .055, -.746, -.61);
  b.tint('#242321').flat('wall', -half - .22, half + .22, -.734, -.62, h - .048);
  for (let x = -half; x <= half; x += .57)
    b.tint(timber).box('wall', x - .042, x + .042, h - .278, h - .177, -.57, .01, 'kt');
  // Some two-storey shops retain a band of weatherboards above the canopy.
  if (high && p % 3) for (let j = 0; j < 4; j++) {
    const y = 3.15 + j * .119;
    b.tint(j % 2 ? '#624533' : timber).box('wall', -half, half, y, y + .11, -.11, .01, 'k');
  }
  for (let i = 0; i < n; i++) {
    const a = i * w - half, c = a + w, x = (a + c) / 2, shut = (p + i) % 13 === 0;
    b.print = shopTilePrint(shopTileIndex(shut ? 'shutter' : i === 0 && n > 2 ? 'pottery' : tile), 1, .5, i % 2 === 0);
    b.colour.setRGB(.07 + pick() * .57, shut ? .2 : .89, .34);
    b.front('shop', a + .08, c - .08, .06, 2.89, -.042);
    b.tint(timber).box('wall', a - .04, a + .11, 0, h, -.13, .07);
    // Each threshold has its own descent to the sloping verge.
    const gap = grade + .16 + poseAt(layout.course, p).y - poseAt(layout.course, p - side * x).y;
    const steps = Math.ceil(gap / .17);
    for (let j = 1; j < steps; j++) {
      const z = -.84 - j * .35;
      tread(b, a, c, .05 - gap * j / steps, z, z + .38);
    }
    if (!shut) {
      b.wallLamp(x, 2.68, -.78, .53, p - side * x);
      // Transom, sliding door tracks and the vertical meeting rail.
      b.tint(timber).box('wall', a + .11, c - .04, 2.095, 2.17, -.096, -.01, 'k');
      b.tint(metal).box('metal', a + .11, c - .04, .062, .154, -.094, -.01);
      if (w > 3.36) {
        b.tint(timber).box('wall', x - .026, x + .026, .15, 2.11, -.099, -.03);
        b.tint('#b7aa8d').box('metal', x - .017, x + .017, .94, 1.24, -.146, -.095);
      }
      if (real) {
        const door = i === Math.floor(n / 2);
        if (door && (trade === 0 || trade === 2 || trade === 3)) doorway(b, x, trade, p);
        // The shop window stands on a planked kickboard. Keep the
        // central doorway level and omit boards behind outdoor stands.
        if (!door && (i < n - 1 || trade === 2)) {
          const y = .36 + .073 * ((i + p) % 4);
          const old = b.pattern;
          b.pattern = WALL_PATTERN.siding;
          b.tint(timber).front('wall', a + .106, c - .037, .132, y, -.118);
          b.pattern = old;
          b.tint('#8d7252').box('wall', a + .095, c - .026, y - .05, y + .019, -.206, -.041, 'k');
        }
        // Outer sliding leaves sit in front of the fixed transom.
        for (const dx of [-.241, .241]) {
          const u = x + w * dx;
          b.tint(timber).box('wall', u - .024, u + .024, .15, 2.137, -.117, -.033, 'bkt');
          b.front('wall', u - .022, u + .022, 2.17, 2.73, -.088);
        }
      }
    }
    if (high) {
      b.tint(timber).box('wall', a + .23, c - .23, 3.67, 5.5, -.14, .08);
      const room = pick(), panes = w > 4.6 ? 4 : 3, pitch = (w - .66) / panes;
      b.window = [room, WINDOW_KIND.home];
      if (real) {
        // Keep a single room projection behind the sliding sashes.
        b.tint(joinery() < .32 ? '#a1a39a' : '#d3c9b7').front('glass', a + .33, c - .33, 3.8, 5.38, -.161);
      }
      for (let j = 0; j < panes; j++) {
        const u = a + .33 + j * pitch;
        const recess = j % 2 ? -.159 : -.201;
        if (!real) b.tint(joinery() < .32 ? '#a1a39a' : '#d3c9b7').front('glass', u + .03, u + pitch - .03, 3.8, 5.38, recess);
        b.tint(timber).box('wall', u - .035, u + .035, 3.76, 5.41, -.244, -.126, 'bk');
        if (p % 3 !== 1) b.front('wall', u, u + pitch, 5, 5.051, recess - .017);
      }
      if (real && i === p % n && !(i === 0 && p % 2)) {
        // A storm shutter left partly closed, behind the balcony rail.
        const l = p % 2 ? a + .27 : c - .27 - pitch;
        const old = b.pattern;
        b.pattern = WALL_PATTERN.siding;
        b.tint(p % 2 ? '#715541' : '#674b3a').box('wall', l, l + pitch, 3.78, 5.46, -.319, -.237, 'bk');
        b.pattern = old;
        for (const u of [l, l + pitch])
          b.tint(timber).box('wall', u - .039, u + .039, 3.75, 5.49, -.358, -.238, 'bkt');
      }
      b.tint('#4b392e').box('wall', a + .18, c - .18, 3.64, 3.77, -.32, -.08, 'k');
      if (p % 4 === 0 || trade === 2) {
        b.tint(metal).box('metal', a + .24, c - .24, 4.24, 4.29, -.48, -.422, 'b');
        for (let u = a + .28; u < c - .23; u += .213)
          b.box('metal', u, u + .026, 3.71, 4.25, -.45, -.415, 'bt');
        b.box('metal', a + .24, c - .24, 3.68, 3.74, -.46, -.29);
      }
      b.tint(roof).box('metal', a + .12, c - .12, 5.49, 5.57, -.47, .08);
      if (i === 0 && p % 2) flowerBox(b, x, 3.56, -.39, !layout.course.storySummer, p);
    }
    if (i === n - 1 && !shut && trade !== 2) stand(b, x, trade, p);
  }
  b.tint(timber).box('wall', half - .1, half, 0, h, -.13, .07);
  const lip = p % 3 === 0 ? 1.74 : 1.13;
  face(b.tint(canvas), 'wall', [[-half, 3.28, 0], [half, 3.28, 0], [half, 2.74, -lip], [-half, 2.74, -lip]]);
  if (real) {
    // The stitched hem dips between the projecting arms. The rolled
    // edge and return flaps hide the front track from the pavement.
    const old = b.pattern;
    b.pattern = REAL_CLOTH_PATTERN;
    const drop = .168 + .049 * ((p + trade) % 4);
    for (let i = 0; i < n; i++) {
      const x = i * w - half, y = 2.74 - drop;
      for (const s of [-1, 1]) {
        const u = x + w * .5, edge = u + s * w * .5;
        const hem = (a: number, c: number, tint: string, dip = .045) =>
          face(b.tint(tint), 'wall', [[edge, a, -lip], [u, a - .045, -lip - .035],
            [u, c - dip, -lip - .035], [edge, c, -lip]], [0, 0, -1]);
        hem(y + .041, 2.74, canvas, 0);
        hem(y + .014, y + .041, '#d6c49d');
        hem(y - .016, y + .014, canvas);
      }
    }
    b.pattern = old;
    b.tint(metal).box('metal', -half - .035, half + .035, 2.705, 2.782, -lip - .048, -lip + .064, 'k');
    for (const s of [-1, 1]) {
      const u = half * s;
      b.tint(canvas).face('wall', [[u, 2.74 - drop, -lip], [u, 2.74, -lip],
        [u, 3.28, 0], [u, 2.68, 0]], [s, 0, 0]);
      b.tint(metal).box('metal', u - .058, u + .058, 2.53, 2.82, -.18, .018, 'k');
    }
  } else {
    b.front('wall', -half, half, 2.48, 2.75, -lip);
    b.tint('#d6c49d').front('wall', -half, half, 2.51, 2.54, -lip - .012);
  }
  // Pale seams are stitched down the deeper canvas awnings.
  if (lip > 1.5) for (let i = 1; i < width; i++) {
    const x = i - half;
    face(b.tint('#d1b791'), 'wall', [[x, 3.29, 0], [x + .041, 3.29, 0], [x + .041, 2.75, -lip], [x, 2.75, -lip]]);
  }
  for (let i = 0; i <= n; i++) {
    const x = i * w - half;
    b.tint('#cdc4aa').box('metal', x - .023, x + .023, 2.67, 2.73, -lip, .04);
  }
  const board = sign === 'nikkoWood' ? 1.68 : 2.03;
  b.tint(timber).box('wall', -board - .1, board + .1, 2.77, 3.67, -lip - .08, -lip + .2);
  b.print = siteBoard(sign);
  b.tint('#fff6df').front('sign', -board, board, 2.85, 3.59, -lip - .09);
  if (real) {
    // Separate zinc flashing, end brackets and brass fixing heads.
    b.tint('#81796e').box('metal', -board - .158, board + .158, 3.654, 3.723, -lip - .177, -lip + .273);
    for (const s of [-1, 1]) {
      const x = s * (board + .045);
      b.tint(metal).box('metal', x - .031, x + .031, 2.726, 3.701, -lip + .171, -lip + .253, 'bt');
      for (const y of [2.894, 3.498])
        b.tint('#ba9f68').front('metal', x - .023, x + .023, y, y + .047, -lip - .104);
    }
  }
  for (const s of [-1, 1] as const) {
    const x = s * (half + .018);
    const pipeX = x + s * .087;
    b.tint(metal).cylinder('metal', pipeX, -.9, .24, .062, h + .76, 7);
    b.box('metal', pipeX - .055, pipeX + .055, h - .23, h - .099, -.692, .3);
    if (real) {
      b.tint('#524e48').box('metal', pipeX - .106, pipeX + .106, h - .345, h - .166, -.768, -.552, 't');
      b.tint('#978e81').box('metal', pipeX - .13, pipeX + .13, h - .225, h - .178, -.79, -.533, 'bt');
      b.tint('#70685b').cylinder('metal', pipeX, -.176, .24, .086, .288, 7);
    }
    for (let y = .42; y < h - .36; y += 1.64) {
      b.tint('#898379').cylinder('metal', pipeX, y, .24, .076, .058, 7);
      b.box('metal', x - .09, x + .09, y, y + .044, .182, .3, 'b');
    }
    const x0 = x + s * .12;
    const end = (a: number, c: number, y: number, top: number, color: string) =>
      b.tint(color).side('wall', x0, a, c, y, top, s);
    // Exposed end grain of the gable, vented below the ridge.
    end(.02, depth, h - .16, h + .06, timber);
    end(depth / 2 - .12, depth / 2 + .12, h, h + 1.45, timber);
    for (let i = -3; i <= 3; i++) {
      const u = depth / 2 + i * .23;
      end(u - .063, u + .063, h + .24, h + .89, '#524942');
    }
    for (let j = 0; j < 5; j++) {
      const z = .11 + j * (depth - .22) / 4;
      b.tint(timber).box('wall', x - .075, x + .075, -.17, h, z - .073, z + .073);
    }
    if (high) {
      end(0, depth, 3.04, 3.24, timber);
      end(.17, depth - .17, 3.47, 5.71, '#6e5340');
      const pitch = (depth - .7) / 10;
      for (let i = 0; i < 10; i++) {
        const u = .35 + i * pitch;
        b.window = [pick(), WINDOW_KIND.home];
        if (real && i % 2) {
          const edge = x0 + s * .076;
          b.tint(timber).box('wall', edge - .046, edge + .046, 3.66, 5.54, u - .039, u + .039, 'bt');
        } else {
          b.tint('#d2bfaa').side('glass', x0 + s * .02, u, u + pitch * (real ? 2 : 1) - .073, 3.71, 5.51, s);
        }
      }
      if (real) {
        const edge = x0 + s * .054;
        b.tint(timber).box('wall', edge - .121, edge + .121, 3.62, 3.734, .22, depth - .22, 'b');
        b.tint(roof).box('metal', edge - .194, edge + .194, 5.53, 5.627, .14, depth - .14, 't');
      }
    }
    for (let j = 0; j < 3; j++) {
      // The first wall bay carries the meter. Seat the kitchen windows
      // in the next three bays, between the posts rather than across them.
      const z = real ? .11 + (j + 1.5) * (depth - .22) / 4 - 1.05 : 1.65 + j * 2.9;
      b.tint(timber).side('wall', x, z, z + 2.1, 1.24, 2.45, s);
      b.window = [real ? joinery() : .43, WINDOW_KIND.dark];
      b.tint('#b3b6ae').side('glass', x + s * .03, z + .11, z + 1.99, 1.35, 2.34, s);
      if (real && s === side) {
        b.tint(timber).side('wall', x + s * .071, z + 1.008, z + 1.092, 1.31, 2.39, s);
        b.tint('#726457').side('metal', x + s * .102, z - .072, z + 2.172, 1.19, 1.27, s);
        const sill = x + s * .044;
        b.flat('metal', sill - .058, sill + .058, z - .072, z + 2.172, 1.27);
      }
    }
  }
}

// Paint each run on a single sloping parking surface. The cars and buses
// face across the slope, with a clear aisle opposite the dropped kerb.
function* carPark(b: CityMeshBuilder, layout: PeriodCityLayout, side: PeriodSide) {
  const north = side < 0;
  const { start, end, depth } = north ? COACH_COURT : HALL_COURT;
  const carpet = (a: number, c: number, low: number, high: number, color: string, rise = -.03) => {
    b.frame(0, 0, 0, 0);
    face(b.tint(color), 'ground', [point(layout, a, low * side, rise), point(layout, c, low * side, rise),
      point(layout, c, high * side, rise), point(layout, a, high * side, rise)]);
  };
  for (let p = start; p < end; p += 2) {
    carpet(p, p + 2, 5.1, depth, north ? '#736c62' : '#756f65');
    const a = point(layout, p, side * depth, -.03), c = point(layout, p + 2, side * depth, -.03);
    face(b.tint('#71695c'), 'stone', [a, c, [c[0], c[1] - 1.5, c[2]], [a[0], a[1] - 1.5, a[2]]], [side, 0, 0]);
    if (Math.abs(p + 1 - KAIKAN_DRIVE) > 7) carpet(p, p + 2, 5.84, 6.11, '#afaa9b', .035);
  }
  // Keep the road edge permeable. The short rails are confined to
  // the bays, leaving the dropped kerbs and the bus stop unobstructed.
  for (let p = start + 2; p < end - 2; p += 3) {
    if (Math.abs(p - KAIKAN_DRIVE) < 10 || !north && Math.abs(p - 2332) < 5) continue;
    place(b, layout, p, side, 6.12, -.03);
    b.tint('#5a5a52').cylinder('metal', 0, 0, 0, .056, .72, 6);
    b.tint('#e1d6ad').cylinder('metal', 0, .59, 0, .061, .095, 6);
    if (p + 3 >= end - 2 || Math.abs(p + 3 - KAIKAN_DRIVE) < 10 || !north && Math.abs(p + 3 - 2332) < 5) continue;
    b.frame(0, 0, 0, 0);
    for (let i = 0; i < 6; i++) {
      const chain = (k: number, h: number) => point(layout, p + k * .5, side * 6.12, .5 - .21 * Math.sin(k * Math.PI / 6) + h);
      face(b.tint('#a19a83'), 'metal', [chain(i, 0), chain(i, .027), chain(i + 1, .027), chain(i + 1, 0)],
        [-side, 0, 0]);
    }
  }
  yield;
  const markings = '#e8dcbd';
  const paints = ['#c5c3b9', '#525758', '#dcd4c0', '#283550', '#892e26', '#d9d5c2', '#506f74'];
  const pick = seeded(north ? 2236 : 2388);
  for (let p = start + 3; p < end - 3; p += 2.7) {
    yield;
    if (Math.abs(p - KAIKAN_DRIVE) < 11) continue;
    for (const row of (north ? [8] : [8, 21, 32])) {
      if (!north && row === 8 && p > 2317 && p < 2345) continue;
      if (row === 8 && p < 2253) continue;
      carpet(p - 1.31, p - 1.2, row, row + 5.2, markings, -.004);
      carpet(p - 1.31, p + 1.39, row + 5.1, row + 5.2, markings, -.004);
      place(b, layout, p, side, row, -.03);
      b.tint('#bfbab1').box('wall', -.83, .83, 0, .1, 4.1, 4.31);
      if (pick() > (row === 8 ? .35 : .64)) continue;
      // Keep the contact patch on the actual grade, even for a car facing
      // downhill. Separate random stream so the occupied bays don't move.
      const bay = seeded(Math.round(p * 731 + row * 17));
      const at = p + .24 * (bay() - .5), back = row + .14 + .24 * bay();
      carpet(at - .93, at + .93, back, back + 4.42, '#514a43', -.021);
      carpet(at - .8, at + .8, back + .13, back + 4.27, '#302d2a', -.011);
      const reverse = bay() < .31;
      place(b, layout, at, side, back + (reverse ? 4.4 : 0), -.033, (reverse ? Math.PI : 0) + .066 * (bay() - .5));
      parkedCar(b, 0, 0, new Color(paints[Math.floor(pick() * paints.length)]!), Math.floor(bay() * 20));
    }
  }
  if (north) {
    for (const p of [2249, 2253, 2257, 2261, 2265, 2274, 2278, 2282, 2324, 2328, 2332, 2344, 2348, 2352]) {
      carpet(p - 1.82, p - 1.7, 19, 31, markings, -.003);
      if (p === 2253 || p === 2274 || p === 2328 || p === 2344) {
        place(b, layout, p, side, 25, -.36, Math.PI / 2);
        stationBus(b, 0, 0, 'nikko');
      }
    }
  } else {
    place(b, layout, KAIKAN_DRIVE + 7.4, side, 7, -.03);
    kaikanMarker(b, 0, 0);
  }
  // Paired short guide lines taper into the unmarked circulation aisle.
  for (const p of [KAIKAN_DRIVE - 4.8, KAIKAN_DRIVE + 4.8]) carpet(p, p + .13, 6.1, 16, markings, -.002);
  for (let d = 6; d < 16; d += 3) carpet(KAIKAN_DRIVE - .07, KAIKAN_DRIVE + .07, d, d + 1.5, markings, -.002);
  // A ticket booth on the edge of each forecourt.
  place(b, layout, KAIKAN_DRIVE - 8.6, side, 12, -.03);
  b.tint('#75756a').box('stone', -1.32, 1.32, -.15, .18, -1.6, 1.6);
  b.tint('#e8dfc8').box('wall', -1.14, 1.14, .18, 2.59, -1.5, 1.5);
  b.window = [.19, WINDOW_KIND.home];
  b.tint('#eadcc6').front('glass', -.93, .93, 1.03, 2.25, -1.52);
  for (const s of [-1, 1] as const) {
    b.side('glass', s * 1.16, -1.33, 1.09, 1.03, 2.25, s);
    b.tint('#504337').box('wall', s * 1.16 - .05, s * 1.16 + .05, .94, 2.4, -.2, -.12);
  }
  b.tint('#455955').box('roof', -1.54, 1.54, 2.52, 2.78, -1.83, 1.83);
  b.tint('#504231').box('wall', -1.27, 1.27, 2.61, 3.34, -1.86, -1.65);
  b.print = siteBoard(north ? 'coaches' : 'nikkoParking');
  b.tint('#fffbe7').front('sign', -1.22, 1.22, 2.65, 3.29, -1.872);
}

function steps(b: CityMeshBuilder, layout: PeriodCityLayout, p: number, half: number) {
  place(b, layout, p, -1, 5.18, -.03);
  b.tint('#9d998b').box('ground', -half, half, -.58, .045, 0, 4.3);
  for (let i = 0; i < 42; i++) {
    const z = 4.3 + i * .64, y = .045 + (i + 1) * .16;
    b.tint(i % 3 ? '#918f81' : '#817e74').box('granite', -half, half, -.64, y, z, z + .64, 'bk');
    b.tint('#b1ab99').box('stone', -half, half, y - .059, y + .008, z - .015, z + .1);
    for (const side of [-1, 1]) {
      const x = side * (half + .18);
      b.tint('#636053').box('stone', x - .18, x + .18, -.7, y + .31, z, z + .64);
      if (i % 6 === 0) b.tint('#8c8978').box('granite', x - .2, x + .2, y + .27, y + .89, z + .14, z + .5);
    }
  }
  b.tint('#736a5e').box('ground', -half, half, -.46, 6.76, 31.18, 49);
  if (p !== OMOTE_SANDO) return;
  b.tint('#7b7463').box('stone', -half - 1.3, -half - .25, -.41, 2.6, 1.4, 2.17);
  b.print = siteBoard('omoteSando');
  b.tint('#fff0d2').front('sign', -half - 1.28, -half - .26, 1.83, 2.27, 1.38);
}

function stop(b: CityMeshBuilder, layout: PeriodCityLayout) {
  place(b, layout, 2332, 1, 6.15, -.07);
  b.tint('#82786c').cylinder('granite', 0, 0, 0, .26, .29, 10);
  b.tint('#b0a794').cylinder('metal', 0, .26, 0, .048, 2.73, 8);
  b.tint('#f1e8db').box('wall', -.23, .23, .8, 1.56, -.128, -.04);
  for (let i = 0; i < 8; i++) b.tint('#757372').front('wall', -.16, .16, .91 + i * .062, .92 + i * .062, -.13);
  b.tint('#a53921').box('metal', -.68, .68, 2.13, 2.81, -.1, .1);
  b.print = siteBoard('kaikanStop');
  b.tint('#fceccf').front('sign', -.62, .62, 2.25, 2.69, -.105);
  for (let i = 0; i < 3; i++) b.tint('#684835').box('wall', .83, 3.11, .39, .46, -.07 + i * .18, .095 + i * .18);
  for (const x of [1.12, 2.8]) b.tint('#565248').box('metal', x - .09, x + .09, -.16, .39, -.04, .41);
}

// Plant in the road's frame, but use the actual cut bank for the ground
// level. The view of each entrance stays open from both directions.
function plant(b: CityMeshBuilder, layout: PeriodCityLayout, p: number, d: number, bush: boolean, bloom = false) {
  const [x, , z] = point(layout, p, d, 0), h = layout.groundHeightAt(x, z);
  if (h === null || !roadPlantingClear(layout.course, x, z, bush ? 2 : 4.5)) return;
  const pick = seeded(Math.round(p * 83 + d * 159));
  b.frame(0, 0, 0, 0);
  const kind = bloom && !layout.course.storySummer ? FLORA_KIND.sakura : bush ? FLORA_KIND.bush :
    bloom || pick() > .7 ? FLORA_KIND.maple : FLORA_KIND.cedar;
  const size = bush ? .64 + pick() * .53 : kind === FLORA_KIND.cedar ? 1.13 + pick() * 1.13 : .81 + pick() * .36;
  if (kind === FLORA_KIND.sakura) b.plant(kind, x, h - .07, z, pick() * 6.28, size, 1.05, .83, .88, pick() < .5 ? 1 : 0);
  else b.plant(kind, x, h - .1, z, pick() * 6.28, size, .22 + pick() * .11, .44 + pick() * .25, .14, pick() * 10000);
}

// Mixed dwarf bamboo, low shrubs and exposed cobble between the cedars.
// Leave breaks through to the water. Sample the cut bank independently at
// every stem because a common plane floats above the river bend.
function understorey(b: CityMeshBuilder, layout: PeriodCityLayout, p: number) {
  const pick = seeded(p * 1403 + 1986);
  if (pick() < .19) return;
  const distance = 8.4 + pick() * 3.7, mass = .82 + pick() * .79;
  b.frame(0, 0, 0, 0);
  for (let i = 0; i < 9; i++) {
    const [x, , z] = point(layout, p + (pick() - .5) * 5, distance + (pick() - .5) * 3.6, 0);
    const h = layout.groundHeightAt(x, z);
    if (h === null || !roadPlantingClear(layout.course, x, z, 4.1)) continue;
    if (i === 0) {
      const r = .18 + pick() ** 2 * .57;
      rock(b, [x, h - r * .17, z], r, r * (.51 + pick() * .53), true, pick, .38);
      continue;
    }
    const bush = i < 3, green = .32 + pick() * .32;
    const size = mass * (bush ? .79 + pick() * .68 : .44 + pick() * .47);
    b.plant(bush ? FLORA_KIND.bush : FLORA_KIND.sward, x, h - .06, z, pick() * 6.28,
      size, green * (.52 + pick() * .39), green, green * .32, pick() * 10000);
  }
}

export const yasukawa = buildWhole(yasukawaSlices);
export function* yasukawaSlices(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  if (!layout.street.nikkoStations || to <= 1930 || from >= 2430) return;
  const owns = (p: number) => p >= from && p < to, saved = b.print, window = b.window;
  // Shallow gravel aprons taper into the shop fronts. The buttresses
  // behind the southern row stop short of the river bank.
  for (let p = 1990; p < 2430; p += 2) if (owns(p)) {
    for (const side of [-1, 1] as const) {
      if (side === 1 && (p < 2140 || p >= 2234) || side === -1 && p >= 2238 && p < 2366) continue;
      // Stop the apron at the foot of the steps. The trees beside them
      // grow in the exposed bank, clear of the shop thresholds.
      const bed = side === 1 || p < 2076 ? 24 : p >= 2208 && p < COACH_COURT.start ? 9 : 21;
      b.frame(0, 0, 0, 0);
      face(b.tint('#988874'), 'ground', [point(layout, p, side * 5.14, -.04), point(layout, p, side * bed, -.04),
        point(layout, p + 2, side * bed, -.04), point(layout, p + 2, side * 5.14, -.04)]);
    }
  }
  for (const p of [OMOTE_SANDO, 2387]) if (owns(p)) steps(b, layout, p, p === OMOTE_SANDO ? 3.4 : 2.1);
  for (const lot of shops) if (owns(lot[0])) { shop(b, layout, lot); yield; }
  if (owns(KAIKAN_DRIVE)) for (const side of [-1, 1] as const) { yield* carPark(b, layout, side); yield; }
  if (owns(2332)) stop(b, layout);
  yield* nikkoKaikanSlices(b, layout, from, to);
  // The municipal car park interrupts the line of shops. A slope
  // behind the roofs carries the dark canopy above the street.
  for (let p = 1989; p < 2428; p += 4) if (owns(p)) {
    const pick = seeded(p);
    for (const r of [29, 39, 54, 71]) {
      if (r === 29 && p >= 2233 && p < 2369) continue;
      if (r < 54 && (Math.abs(p - OMOTE_SANDO) < 7 || Math.abs(p - 2387) < 6)) continue;
      plant(b, layout, p, -r - pick() * 4, false);
      if (pick() < .42) plant(b, layout, p + .7, -r + 1.2, true);
    }
  }
  for (let p = 1930; p < 2140; p += 3) if (owns(p)) {
    if (p < 2135) understorey(b, layout, p);
    const pick = seeded(p * 47);
    plant(b, layout, p, 6.5 + pick() * 2, true);
    if (pick() < .4) plant(b, layout, p + 1, 8.4 + pick() * 1.1, true);
    if (p >= 2058 && p % 2 === 0 && Math.abs(p - 2098) > 8) plant(b, layout, p, 10 + pick() * 3, false);
  }
  // The dense wooded bank returns behind the municipal grounds.
  for (let p = 2140; p < 2425; p += 4) if (owns(p)) {
    const pick = seeded(17 * p);
    if (p < 2228) plant(b, layout, p, 24.5 + pick() * 3, false);
    const rear = p < 2258 ? 45 : p < 2270 ? 65 : p < 2374 ? 114 : 61;
    for (let i = 0; i < 3; i++) plant(b, layout, p + pick() * 1.74, rear + pick() * 6 + i * 6, false);
    if (p > 2235 && p < 2390) {
      if (Math.abs(p - KAIKAN_DRIVE) > 10 && Math.abs(p - 2332) > 5) plant(b, layout, p, 6.89, true);
      if (p < 2264 || p > 2372) plant(b, layout, p, 41, false);
    }
    if (p > 2239 && p < 2363 && Math.abs(p - KAIKAN_DRIVE) > 12) plant(b, layout, p, -6.84, true);
    if (p > 2218 && p < 2236) {
      plant(b, layout, p, -11 - pick() * 4, true);
      plant(b, layout, p, -18 - pick() * 4, false);
    }
  }
  for (const p of [2097, 2269]) if (owns(p)) plant(b, layout, p, p === 2097 ? 9.83 : -35.1, false, true);
  b.print = saved;
  b.window = window;
  b.frame(0, 0, 0, 0);
}
