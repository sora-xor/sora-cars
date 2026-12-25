import { Color } from 'three';
import { parkedCar } from './buildings';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';
import { hipped } from './kofukuji-halls';
import { placed, sloped } from './placed';
import { signPrint, verticalIndex } from './signs';

/**
 * Nara's smaller roadside sites of 1986: Kōfuku-ji's three-storey pagoda in the wood below the temple, the Uneme shrine
 * at Sarusawa pond, the rest house at Jikkoku-dai and the canopy of the Shin-Wakakusayama toll gate. Places and roof
 * outlines are the GSI aerial survey's of 1984-86. The pagoda and the shrine follow photographs; no photograph of the rest
 * house or the toll gate was found, so what is seen of those from the ground is an estimate
 * (world/research/routes/nara-1986.md).
 */
type Random = () => number;
const PLASTER = '#e3dccb', TIMBER = '#3f3029', BOARDS = '#33271f', SHADE = '#3a2a22', DOORS = '#241b16', STONE = '#8f887b', VERMILION = '#bf4630', BRONZE = '#5f6a58';

/** How far Sanjō-dōri climbs per metre beside the pond. */
const SANJO_GRADE = .0335;

/** A myōjin torii across x, its foot at y = 0. */
export function torii(b: CityMeshBuilder, half: number, height: number, paint: string, cap: string): void {
  const r = height * .042;
  b.tint(paint);
  for (const x of [-half, half]) b.cylinder('wall', x, -.4, 0, r, height * .86 + .4, 10, false);
  b.box('wall', -half - r * 3.4, half + r * 3.4, height * .66, height * .73, -r * .7, r * .7, '');
  b.box('wall', -r, r, height * .73, height * .86, -r * .6, r * .6, 'bt');
  b.box('wall', -half - r * 4.4, half + r * 4.4, height * .86, height * .92, -r * 1.2, r * 1.2, '');
  // The top beam rises toward its ends.
  b.tint(cap);
  const e = half + r * 6, low = height * .92, y = (x: number) => low + (x / e) ** 2 * r * 2.2, d = r * 1.6;
  for (let i = 0; i < 6; i++) {
    const a = -e + i * e / 3, c = a + e / 3, h = height * .075;
    b.face('wall', [[a, y(a) + h, -d], [c, y(c) + h, -d], [c, y(c) + h, d], [a, y(a) + h, d]], [0, 1, 0]);
    for (const s of [-1, 1]) b.face('wall', [[a, y(a), s * d], [c, y(c), s * d], [c, y(c) + h, s * d], [a, y(a) + h, s * d]], [0, 0, s]);
  }
  for (const s of [-1, 1] as const) b.side('wall', s * e, -d, d, y(e), y(e) + height * .075, s);
}

/** A stone lantern with a dim light. */
export function gardenLantern(b: CityMeshBuilder, x: number, y: number, z: number, scale: number): void {
  const s = scale;
  b.tint('#99958a').box('stone', x - .34 * s, x + .34 * s, y - .3, y + .2 * s, z - .34 * s, z + .34 * s, 'b');
  b.cylinder('stone', x, y + .2 * s, z, .13 * s, .95 * s, 8, false);
  b.box('stone', x - .27 * s, x + .27 * s, y + 1.15 * s, y + 1.27 * s, z - .27 * s, z + .27 * s, '');
  b.tint('#ffd9a0').box('lamp', x - .16 * s, x + .16 * s, y + 1.27 * s, y + 1.57 * s, z - .16 * s, z + .16 * s, 'bt');
  b.tint('#8b877c').box('stone', x - .36 * s, x + .36 * s, y + 1.57 * s, y + 1.7 * s, z - .36 * s, z + .36 * s, '');
  b.box('stone', x - .15 * s, x + .15 * s, y + 1.7 * s, y + 1.9 * s, z - .15 * s, z + .15 * s, 'b');
}

/**
 * A small shrine hall in the flowing (nagare) style, centred on the frame and facing -z: posts and boarded walls on a
 * raised floor, the front of the roof carried out over the steps.
 */
export function shrineHall(b: CityMeshBuilder, hx: number, hz: number, floor: number, eave: number, rise: number, bays: number, frame: string, wall: string, roof: string): void {
  const reach = hz * .95 + .5, front = -hz - reach, drop = reach * .36, over = .5 + hx * .12;
  b.tint(STONE).box('stone', -hx - .9, hx + .9, -.8, .22, front - .1, hz + .8, 'b');
  b.tint(SHADE).box('wall', -hx, hx, .22, floor, -hz, hz, 'bt');
  b.tint(wall).box('wall', -hx, hx, floor, eave, -hz, hz, 'bt');
  b.gableEnds('wall', -hx, hx, -hz, hz, eave, rise);
  b.tint(frame);
  b.box('wall', -hx - .3, hx + .3, floor - .1, floor + .02, -hz - .7, hz + .3, '');
  for (let i = 0; i <= bays; i++) {
    const x = -hx + i * 2 * hx / bays, r = .05 + hx * .022;
    for (const z of [-hz, hz]) b.box('wall', x - r, x + r, .22, eave, z - r, z + r, 'bt');
    // The posts that carry the roof over the steps.
    if (i === 0 || i === bays) b.box('wall', x - r, x + r, .22, eave - drop, front + .45 - r, front + .45 + r, 'bt');
    if (i === bays) break;
    const w = 2 * hx / bays;
    b.tint(SHADE).front('wall', x + r + .06, x + w - r - .06, floor + .08, eave - .32, -hz - .02);
    b.tint(frame); b.front('wall', x + w / 2 - .03, x + w / 2 + .03, floor + .08, eave - .32, -hz - .05);
    for (let y = floor + .45; y < eave - .4; y += .42) b.front('wall', x + r, x + w - r, y, y + .05, -hz - .05);
  }
  for (const [y0, y1] of [[eave - .28, eave - .06], [eave - drop - .22, eave - drop - .02]] as const)
    if (y1 > eave - .1) b.box('wall', -hx - .2, hx + .2, y0, y1, -hz - .08, hz + .08, 'bt'); else b.box('wall', -hx - .2, hx + .2, y0, y1, front + .36, front + .54, '');
  const steps = Math.max(2, Math.round((floor - .22) / .2));
  for (let i = 0; i < steps; i++) b.box('wall', -hx * .45, hx * .45, .22, floor - .06 - (i + 1) * (floor - .28) / (steps + 1), -hz - .7 - (i + 1) * .26, -hz - .7, 'kb');
  // The roof: the two slopes, then the flatter reach over the steps, with its thickness along the eaves.
  b.tint(roof);
  const run = hz + .55, slope = rise / hz, y = eave - .55 * slope, xe = hx + over, thick = .16 + hx * .02;
  const plane = (z0: number, y0: number, z1: number, y1: number, out: number) => {
    const n = Math.hypot(z1 - z0, y1 - y0), up: Vec3 = [0, Math.abs(z1 - z0) / n, out * Math.abs(y1 - y0) / n];
    b.face('roof', [[-xe, y0, z0], [xe, y0, z0], [xe, y1, z1], [-xe, y1, z1]], up);
    b.tint(SHADE).face('wall', [[-xe, y0 - thick, z0], [xe, y0 - thick, z0], [xe, y1 - thick, z1], [-xe, y1 - thick, z1]], [0, -1, 0]); b.tint(roof);
    for (const s of [-1, 1]) b.face('roof', [[s * xe, y0 - thick, z0], [s * xe, y0, z0], [s * xe, y1, z1], [s * xe, y1 - thick, z1]], [s, 0, 0]);
  };
  plane(-run, y, 0, eave + rise, -1); plane(run, y, 0, eave + rise, 1); plane(front, eave - drop, -run, y, -1);
  b.front('roof', -xe, xe, eave - drop - thick, eave - drop, front); b.front('roof', -xe, xe, y - thick, y, run, 1);
  b.tint('#39332f').box('roof', -xe - .05, xe + .05, eave + rise - .06, eave + rise + .22, -.17, .17);
}

/** One face-on storey of the pagoda, four sides alike. */
function storey(b: CityMeshBuilder, half: number, low: number, top: number, rail: boolean): void {
  b.tint(BOARDS).box('wall', -half, half, low, top, -half, half, 'bt');
  for (let side = 0; side < 4; side++) placed(b, 0, 0, 0, side * Math.PI / 2, () => {
    const bay = 2 * half / 3, z = -half;
    b.tint(TIMBER);
    for (let i = 0; i <= 3; i++) { const x = -half + i * bay; b.box('wall', x - .11, x + .11, low, top, z - .1, z + .02, 'bk'); }
    for (const y of [low + .05, top - .62, top - .2]) b.box('wall', -half - .1, half + .1, y, y + .16, z - .13, z, 'k');
    // White plaster shows only between the brackets; below it all is dark boards and doors.
    b.tint(PLASTER).front('wall', -half + .11, half - .11, top - .46, top - .2, z - .02);
    b.tint(TIMBER); for (let i = 0; i <= 3; i++) { const x = -half + i * bay; b.front('wall', x - .2, x + .2, top - .46, top - .2, z - .12); }
    b.tint(DOORS).front('wall', -bay / 2 + .16, bay / 2 - .16, low + .22, top - .64, z - .03);
    b.tint(TIMBER).front('wall', -.03, .03, low + .22, top - .64, z - .05);
    b.tint('#4a3a30'); for (const s of [-1, 1]) for (const u of [-.3, 0, .3]) b.front('wall', s * bay + u - .02, s * bay + u + .02, low + .25, top - .64, z - .03);
    // Bracket sets under the eave.
    b.tint(TIMBER); for (let i = 0; i <= 3; i++) { const x = -half + i * bay; b.box('wall', x - .34, x + .34, top - .05, top + .16, z - .5, z + .1, 'k'); }
    if (rail) for (const y of [low + .34, low + .6]) b.box('wall', -half - .5, half + .5, y, y + .07, z - .52, z - .45, '');
  });
}

/** The three-storey pagoda (early Kamakura, repaired 1979), 19.1 m to the tip of its finial. */
function threeStoreys(b: CityMeshBuilder): void {
  b.tint(STONE).box('stone', -3.6, 3.6, -1.6, .8, -3.6, 3.6, 'b');
  b.tint('#7f786c').box('stone', -1, 1, -1, .4, -4.3, -3.6, 'kb');
  // The dark picket fence round it, tiled along the top, its gate to the south.
  for (let side = 0; side < 4; side++) placed(b, 0, 0, 0, side * Math.PI / 2, () => {
    const r = 5.7;
    b.tint(STONE).box('stone', -r, r, -.6, .16, -r - .12, -r + .12, 'b');
    b.tint(BOARDS); for (let x = -r; x < r; x += .27) b.box('wall', x, x + .13, .16, 1.12, -r - .03, -r + .03, 'btlr');
    b.tint('#5b5d61').box('roof', -r - .16, r + .16, 1.12, 1.26, -r - .2, -r + .2, 'b');
  });
  storey(b, 2.4, .8, 3.95, false); hipped(b, 0, 4.45, 4.45, 2.4, 2.4, 4.1, 6.4);
  storey(b, 1.72, 5.35, 7.5, true); hipped(b, 0, 3.8, 3.8, 1.72, 1.72, 7.65, 9.7);
  storey(b, 1.42, 8.75, 10.8, true); hipped(b, 0, 3.35, 3.35, 1.42, 1.42, 10.95, 13.7);
  b.tint(BRONZE).box('metal', -.42, .42, 13.5, 14.35, -.42, .42, 'b'); b.cylinder('metal', 0, 14.3, 0, .06, 4.8, 6);
  for (let i = 0; i < 9; i++) b.cylinder('metal', 0, 14.75 + i * .33, 0, .34 - i * .018, .09, 10);
  b.cylinder('metal', 0, 18.05, 0, .16, .3, 8);
}

/**
 * The wooded foot of the temple along Sanjō-dōri, from the last shop to Nan'endō's stair: a stone revetment, the bank and
 * its old trees, with the pagoda among them. x falls along the drive; the ground climbs with the road.
 */
export function sanjunoto(b: CityMeshBuilder, random: Random): void {
  const g = -SANJO_GRADE, at = (x: number) => x * g, bank = 1.25, gate = 9;
  for (let x = -39; x < 38.9; x += 6) {
    const c = x + 6;
    if (c <= gate || x >= gate + 6) {
      b.tint(STONE).box('stone', x, c, at(c) - .6, at(x) + 1, .15, .7, 'b');
      b.tint('#a39c8d').box('stone', x, c, at(x) + 1, at(x) + 1.14, .1, .76, 'b');
    }
  }
  b.tint('#5d5038'); b.face('ground', [[-39, at(-39) + .95, .7], [gate, at(gate) + .95, .7], [gate, at(gate) + bank, 7], [-39, at(-39) + bank, 7]], [0, 1, 0]);
  b.face('ground', [[gate + 6, at(gate + 6) + .95, .7], [39, at(39) + .95, .7], [39, at(39) + bank, 7], [gate + 6, at(gate + 6) + bank, 7]], [0, 1, 0]);
  sloped(b, 'ground', -39, 39, 7, 45, bank, g);
  // The path in from the street, by a few steps, to the pagoda's court.
  for (let i = 0; i < 6; i++) b.tint(i % 2 ? '#9a9385' : '#8d8679').box('stone', gate + .1, gate + 5.9, at(gate + 3) - .5, at(gate + 3) + (i + 1) * bank / 6, .7 + i * .42, 7, 'bk');
  b.tint('#a39679'); b.face('wall', [[gate + .6, at(gate) + bank + .03, 6.9], [gate + 5.4, at(gate + 5) + bank + .03, 6.9], [gate + 5.4, at(gate + 5) + bank + .03, 27], [gate + .6, at(gate) + bank + .03, 27]], [0, 1, 0]);
  b.face('wall', [[gate + 5.4, at(gate + 5) + bank + .03, 17], [30, at(30) + bank + .05, 17], [30, at(30) + bank + .05, 31], [gate + 5.4, at(gate + 5) + bank + .03, 31]], [0, 1, 0]);
  placed(b, 22, at(22) + bank, 24.4, 0, () => threeStoreys(b));
  gardenLantern(b, gate - .6, at(gate) + bank, 9, 1.05); gardenLantern(b, gate + 6.6, at(gate + 6) + bank, 9, 1.05);
  // The wood hid most of it; the view in from the west is left a little thinner than the aerial shows.
  const trees: readonly (readonly [number, number, number])[] = [[-35, 5, 0], [-28, 10, 1], [-22, 4.6, 2], [-15, 9, 1], [-8, 4.8, 0], [-2, 11, 2], [4, 5.2, 1],
    [-33, 20, 2], [-24, 26, 0], [-13, 21, 1], [-3, 27, 2], [5, 34, 0], [-30, 37, 1], [-17, 38, 2], [-6, 39, 0], [14, 39, 1], [23, 40, 2], [33, 38, 0], [35.5, 27, 1], [19, 6, 2], [36, 12, 0],
    [29, 5.4, 0], [33, 19, 1], [15.5, 33.5, 0], [28.5, 33, 0], [6.4, 12, 0], [5.6, 20.5, 1], [-9, 15, 0], [-19, 14, 2], [-27, 31, 1], [-10, 33, 1], [2.5, 41, 1], [18.6, 35.5, 2]];
  for (const [x, z, kind] of trees) {
    const warm = random(), y = at(x) + bank - .15;
    if (kind === 0) b.plant(FLORA_KIND.pine, x, y, z, random() * 6.28, 1.1 + random() * .4, .13, .27, .08, Math.floor(random() * 1000));
    else if (kind === 1) b.plant(FLORA_KIND.beech, x, y, z, random() * 6.28, 1 + random() * .35, .14, .25, .06, Math.floor(random() * 1000));
    else b.plant(FLORA_KIND.maple, x, y, z, random() * 6.28, .95 + random() * .3, .55 + warm * .25, .13 + warm * .2, .06, Math.floor(random() * 1000));
  }
  // Undergrowth, clear of the path and the pagoda's court.
  for (let i = 0; i < 90; i++) {
    const x = -37 + random() * 74, z = 8 + random() * 34, size = .6 + random() * .7;
    if (x > gate - 1.5 && z < 33 && (x < gate + 7.5 || z > 15.5 && x < 32)) continue;
    b.plant(random() < .55 ? FLORA_KIND.bush : FLORA_KIND.grass, x, at(x) + bank - .05, z, random() * 6.28, size, .2 + random() * .2, .26, .07, Math.floor(random() * 1000));
  }
  for (let x = -37; x < 38; x += 2.1) if (x < gate - 1 || x > gate + 7)
    b.plant(FLORA_KIND.bush, x, at(x) + .95, 1.5 + random() * .8, random() * 6.28, .9 + random() * .35, .11, .23, .06, Math.floor(random() * 1000));
}

/**
 * The Uneme shrine (采女神社) at the pond's north-west corner. Its hall faces west, its back to the water. Vermilion fences
 * close the north and east sides, and the torii on the pond is shut by lattice doors. x runs along the drive, toward the
 * pond. Where the second gate and the shrine office stand is an estimate.
 */
export function unemeShrine(b: CityMeshBuilder, random: Random): void {
  const floor = .3;
  b.tint('#7d766a').box('stone', -7.7, 7.7, -1.2, floor, .2, 15.6, 'b');
  b.tint('#b3a88f').flat('ground', -7.5, 7.5, .4, 15.4, floor + .02);
  b.tint('#99917f').flat('wall', -7.4, .4, 8.7, 11.3, floor + .035);
  b.tint('#8f887a').box('stone', -8, -7.6, -1, .05, 8.4, 11.6, 'b');
  const picket = (x0: number, x1: number, z0: number, z1: number) => {
    const long = Math.max(x1 - x0, z1 - z0), along = x1 - x0 > z1 - z0, count = Math.round(long / .25);
    b.tint(VERMILION);
    for (const y of [floor + .3, floor + 1.1]) b.box('wall', x0 - (along ? 0 : .03), x1 + (along ? 0 : .03), y, y + .09, z0 - (along ? .03 : 0), z1 + (along ? .03 : 0), '');
    for (let i = 0; i <= count; i++) {
      // Wide flat pickets, and a square post at every seventh.
      const x = along ? x0 + i * long / count : x0, z = along ? z0 : z0 + i * long / count, post = i % 7 === 0;
      if (post) b.box('wall', x - .075, x + .075, floor, floor + 1.55, z - .075, z + .075, 'b');
      else if (along) b.box('wall', x - .08, x + .08, floor + .08, floor + 1.4, z - .045, z + .045, 'btlr'); else b.box('wall', x - .045, x + .045, floor + .08, floor + 1.4, z - .08, z + .08, 'btfk');
    }
  };
  /** Two leaves of green lattice facing -z, their lower panels braced with an X. */
  const doors = (half: number, high: number, frame: string) => {
    for (const s of [-1, 1]) {
      const a = Math.min(0, s * half), c = Math.max(0, s * half);
      b.tint(frame);
      for (const y of [.12, high * .42, high - .12]) b.box('wall', a, c, y, y + .1, -.05, .05, '');
      for (const x of [a, c - .09]) b.box('wall', x, x + .09, .12, high, -.05, .05, 'bt');
      b.tint('#3f7258'); for (let x = a + .18; x < c - .1; x += .15) b.box('wall', x - .022, x + .022, high * .42, high - .1, -.03, .03, 'btlr');
      for (let y = high * .42 + .22; y < high - .2; y += .24) b.box('wall', a, c, y, y + .035, -.032, .032, 'btlr');
      for (const face of [-1, 1] as const) for (const d of [-1, 1]) {
        const y0 = d < 0 ? .22 : high * .42, y1 = d < 0 ? high * .42 : .22;
        b.face('wall', [[a + .06, y0 - .05, face * .03], [c - .06, y1 - .05, face * .03], [c - .06, y1 + .05, face * .03], [a + .06, y0 + .05, face * .03]], [0, 0, face]);
      }
    }
  };
  picket(-7.3, -.1, .75, .75); picket(2.1, 7.2, .75, .75); picket(7.2, 7.2, .75, 8.45); picket(7.2, 7.2, 11.55, 15.1);
  // The torii over the pond's edge, shut; and the smaller gate on Sanjō-dōri, its posts capped in black.
  placed(b, 7.2, floor, 10, Math.PI / 2, () => { torii(b, 1.4, 3.5, VERMILION, '#332b29'); doors(1.22, 2.05, VERMILION); });
  placed(b, 1, floor, .75, 0, () => {
    doors(.95, 1.55, VERMILION);
    for (const x of [-1.08, 1.08]) { b.tint(VERMILION).box('wall', x - .1, x + .1, 0, 1.95, -.1, .1, 'bt'); b.tint('#26221f').box('wall', x - .13, x + .13, 1.95, 2.1, -.13, .13, ''); }
  });
  // The little hall: vermilion and white under a dark bark roof, on its stone base.
  b.tint(STONE).box('stone', 1.9, 5.4, 0, floor + .34, 8.2, 11.8, 'b');
  placed(b, 3.8, floor + .3, 10, Math.PI / 2, () => shrineHall(b, 1.05, .95, .8, 2.5, .85, 1, VERMILION, PLASTER, '#2f2a27'));
  // The shrine office, dark timber with white gable ends, behind the hall.
  placed(b, -3.9, floor, 13.3, 0, () => {
    b.tint(BOARDS).box('wall', -2.9, 2.9, 0, 2.5, -1.7, 1.7, 'bt'); b.tint(PLASTER).gableEnds('wall', -2.9, 2.9, -1.7, 1.7, 2.5, 1.2);
    b.tint('#4b4d52').gableRoof('roof', -2.9, 2.9, -1.7, 1.7, 2.5, 1.2, .5);
    for (const x of [-1.9, .5]) {
      b.window = [.6 + random() * .4, WINDOW_KIND.home]; b.tint('#6b5a40').front('glass', x, x + 1.5, .8, 1.95, -1.73);
      b.tint(TIMBER); for (let u = x; u < x + 1.55; u += .25) b.front('wall', u - .03, u + .03, .75, 2, -1.76);
    }
  });
  b.tint(BOARDS); for (const x of [-2.9, -1.5]) b.box('wall', x - .05, x + .05, floor, floor + 2, 1.45, 1.55, 'b');
  b.box('wall', -3.1, -1.3, floor + 1.95, floor + 2.05, 1.25, 1.75, ''); b.tint('#e8e1cf').box('wall', -2.85, -1.55, floor + .85, floor + 1.8, 1.46, 1.54, '');
  gardenLantern(b, -.8, floor, 7.9, .95); gardenLantern(b, -.8, floor, 12.1, .95);
  b.plant(FLORA_KIND.willow, 5.4, floor - .1, 4.2, random() * 6.28, .9, .2, .3, .08, Math.floor(random() * 1000));
  b.plant(FLORA_KIND.pine, -5.6, floor - .1, 4.2, random() * 6.28, .7, .13, .27, .08, Math.floor(random() * 1000));
  b.plant(FLORA_KIND.maple, 1.5, floor - .1, 13.9, random() * 6.28, .7, .68, .2, .06, Math.floor(random() * 1000));
}

/**
 * The rest house at Jikkoku-dai (十国台), inside the last bend but one. The aerial shows a pale flat roof some 20 m square
 * and a lower, greyer one along its west side, toward the road. x runs back down the drive; the car park is at -x.
 */
export function jikkokudai(b: CityMeshBuilder, random: Random): void {
  const floor = .5, low = floor + 2.95, roof = floor + 3.9, wall = '#d9d3c3', white = '#ebe8df', x0 = -9.8, x1 = 9.8, z0 = 8.4, z1 = 26;
  b.tint('#77736a').box('stone', -11, 11, -6.5, floor - .12, .3, 27, 'b');
  b.tint('#aaa498').flat('wall', -11, 11, .3, 27, floor - .1);
  b.tint(wall).box('wall', x0, x1, floor - .1, roof, z0, z1, 'bt');
  // Wide windows over a low wall; doors toward the car park.
  const pane = (along: 'x' | 'z', a: number, c: number, at: number, facing: -1 | 1, foot: number) => {
    b.window = [.3 + random() * .5, WINDOW_KIND.hall]; b.tint('#4b5358');
    if (along === 'x') b.front('glass', a, c, foot, floor + 2.7, at, facing); else b.side('glass', at, a, c, foot, floor + 2.7, facing);
    b.tint('#e8e4d8'); const m = (a + c) / 2;
    if (along === 'x') b.front('metal', m - .04, m + .04, foot, floor + 2.7, at + facing * .02, facing); else b.side('metal', at + facing * .02, m - .04, m + .04, foot, floor + 2.7, facing);
  };
  for (let i = 0; i < 7; i++) {
    const a = x0 + .25 + i * 2.75, c = z0 + .3 + i * 2.47;
    pane('x', a, a + 2.4, z0 - .04, -1, i === 3 ? floor : floor + .8); pane('x', a, a + 2.4, z1 + .04, 1, floor + .8);
    pane('z', c, c + 2.15, x0 - .04, -1, i === 2 || i === 3 ? floor : floor + .8); if (i > 1) pane('z', c, c + 2.15, x1 + .04, 1, floor + .8);
  }
  b.tint(white).box('wall', x0 - .7, x1 + .7, roof, roof + .5, z0 - .3, z1 + .8, ''); b.tint('#d8d5cb').flat('roof', x0 - .7, x1 + .7, z0 - .3, z1 + .8, roof + .51);
  b.tint('#a9a69c').box('wall', -3, -.6, roof + .5, roof + 1.6, 16, 18.6, 'b');
  // The lower roof over the terrace on the road side, on posts, with tables below.
  b.tint('#b9b7ae').box('wall', x0 - .6, x1 + .6, low, low + .32, .9, z0, 'k'); b.tint('#a3a29a').flat('roof', x0 - .6, x1 + .6, .9, z0, low + .33);
  b.tint('#ffe2b6').soffit(x0, x1, 1.5, z0 - .3, low - .02);
  b.tint('#cfc9ba'); for (const x of [x0, -3.3, 3.3, x1]) b.box('metal', x - .08, x + .08, floor - .1, low, 1.3, 1.46, 'bt');
  for (const x of [-7, -1.2, 4.6]) {
    b.tint('#c7b592').box('wall', x - .45, x + .45, floor + .62, floor + .7, 3.4, 5.4, ''); b.tint('#8a8578').box('metal', x - .2, x + .2, floor - .1, floor + .62, 4.2, 4.6, 'bt');
    b.tint('#b0533a'); for (const s of [-1, 1]) b.box('wall', x + s * .85 - .17, x + s * .85 + .17, floor + .33, floor + .4, 3.5, 5.3, '');
  }
  // Rails along the terrace, open at the steps, and a souvenir banner on the car park's side.
  b.tint('#b9b5a9');
  for (const y of [floor + .5, floor + .95]) { b.box('metal', -10.8, -2, y, y + .06, .42, .5, ''); b.box('metal', 1.2, 10.8, y, y + .06, .42, .5, ''); b.box('metal', 10.76, 10.84, y, y + .06, .42, 26.8, ''); }
  for (let x = -10.8; x < 10.9; x += 2.16) if (x < -1.9 || x > 1.1) b.box('metal', x - .04, x + .04, floor - .1, floor + 1, .42, .5, 'b');
  for (let i = 0; i < 2; i++) { b.tint(i % 2 ? '#a39d90' : '#98928a').box('stone', -1.8, 1, -1, floor - .24 - i * .14, .3 - (i + 1) * .34, .3, 'kb'); b.box('stone', -11 - (i + 1) * .34, -11, -1, floor - .24 - i * .14, 12.6, 18.4, 'rb'); }
  const print = b.print;
  b.tint('#6b3a2c').box('wall', x0 - .22, x0 - .1, floor + .3, floor + 2.9, 11.4, 12.4); b.print = signPrint('vertical', verticalIndex('みやげ'));
  b.tint('#fff3d7').side('sign', x0 - .24, 11.46, 12.34, floor + .35, floor + 2.85, -1); b.print = print;
  for (const [x, z] of [[-10.4, 8.4], [-10.4, 24.4], [10.4, 9], [-6.6, 1], [6.2, 1]] as const) b.plant(FLORA_KIND.bush, x, floor - .15, z, random() * 6.28, .7 + random() * .25, .12, .25, .07, Math.floor(random() * 1000));
}

/** The rest house's car park, level with the road beside it; the slope falls away behind. */
export function jikkokudaiYard(b: CityMeshBuilder): void {
  b.tint('#6f6c66').box('stone', -11, 11, -5.5, .02, .3, 19, 'bt'); b.tint('#55534f').flat('ground', -11, 11, -.55, 19, .05);
  b.tint('#d9d6cb'); for (let x = -9.6; x < 7; x += 2.7) b.flat('wall', x - .06, x + .06, 13, 18, .065);
  b.tint('#a7a397').box('stone', -11, 11, -.2, .34, 18.7, 19, 'b'); b.box('stone', -11, -10.7, -.2, .34, 1.5, 19, 'b');
  for (const [x, tone] of [[-8.25, '#d8d6cf'], [-2.85, '#7d2f2a'], [2.55, '#e4e2da']] as const) parkedCar(b, x, 13.6, new Color(tone));
}

/**
 * The toll gate's canopy over both lanes, 14 m by 7 m on the aerial. `w` is the half width of the road: its posts and the
 * collectors' office stand outside the kerbs, where the real booth may have stood between the lanes. x is to the left.
 */
export function tollCanopy(b: CityMeshBuilder, w: number): void {
  const half = 7.1, z = 3.5, low = 4.75;
  b.tint('#e4e1d6').box('wall', -half, half, low, low + .62, -z, z, ''); b.tint('#c9c6bc').flat('roof', -half, half, -z, z, low + .63);
  b.tint('#a8483a'); for (const s of [-1, 1] as const) b.front('wall', -half, half, low + .2, low + .38, s * (z + .02), s);
  for (const x of [-w * .5, w * .5]) for (const c of [-1.8, 1.8]) { b.tint('#cfccc2').box('metal', x - .16, x + .16, low - .09, low, c - 1.25, c + 1.25, 't'); b.tint('#ffeccc').box('lamp', x - .07, x + .07, low - .16, low - .09, c - 1.2, c + 1.2, 't'); }
  b.tint('#bdb9ad'); for (const x of [-w - 1.45, w + 1.45]) for (const s of [-1, 1]) b.box('wall', x - .19, x + .19, -.8, low, s * 2.7 - .19, s * 2.7 + .19, 'bt');
  // The office on the right-hand kerb, its window to the lane coming down.
  const x0 = -w - 4.6, x1 = -w - 1.9;
  b.tint('#8f8a7e').box('stone', x0 - .1, x1 + .1, -1.6, .16, -2.1, 2.1, 'b');
  b.tint('#d3cdbd').box('wall', x0, x1, .16, 2.75, -1.95, 1.95, 'b');
  b.window = [.7, WINDOW_KIND.office]; b.tint('#515a5e').side('glass', x1 + .03, -1.3, 1.3, 1.15, 2.2, 1); b.front('glass', x0 + .5, x1 - .5, 1.15, 2.2, -1.98); b.front('glass', x0 + .5, x1 - .5, 1.15, 2.2, 1.98, 1);
  b.tint('#6f6a60'); b.side('metal', x1 + .05, -.04, .04, 1.15, 2.2, 1); b.box('metal', x1, x1 + .28, 1.05, 1.13, -1.35, 1.35, '');
  // The barrier, raised for the race.
  const bx = w + 1.05;
  b.tint('#c9a13a').box('metal', bx - .16, bx + .16, -.4, 1.05, -.75, -.4, 'b');
  for (let i = 0; i < 7; i++) b.tint(i % 2 ? '#e9e5da' : '#b23a2c').box('metal', bx - .04, bx + .04, 1 + i * .48, 1.48 + i * .48, -.62, -.54, i === 6 ? 'b' : 'bt');
}
