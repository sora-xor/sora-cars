import { FLORA_KIND } from './flora';
import { type CityMaterialKey, type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { poseAt, seeded, type PeriodCityCourse, type PeriodLandmark } from './layout';
import { shopPools } from './shop-light';
import { type PrintRect, siteBoard } from './signs';
import { face } from './valley-bank';

/** Tōnosawa Ichinoyu Honkan, above Tamanoo-bashi. The entrance is on −Z,
 * the river on −X. Dimensions inferred from the roof plan and photographs
 * cited in world/research/arcade/hakone-route-1.md. */
const plaster = '#ece0cd', cedar = '#45312b', trim = '#30251f', copper = '#60817c', iron = '#615c59';
const floor = .38, footing = -9.8;

/** Reuse the three 45 px full-width glyphs of the horizontal fascia for
 * the lightbox and curtain. Crop blank space above and below 一 so that
 * its one thin stroke survives minification on the bridge approach. */
function glyph([u0, v0, u1, v1]: PrintRect, i: number): PrintRect {
  const width = (u1 - u0) * 45 / 255, left = (u0 + u1) / 2 + (i - 1.5) * width;
  const pad = i === 0 ? (v1 - v0) * .28 : 0;
  return [left, v0 + pad, left + width, v1 - pad];
}

/** A low hipped roof, or the hipped skirt under an exposed gable. */
function roof(b: CityMeshBuilder, x0: number, x1: number, z0: number, z1: number, y: number,
  metal: string, gable = false) {
  const r = Math.min(z1 - z0, x1 - x0) / 2, d = gable ? r * .4 : r, h = y + .37 * d;
  const a = x0 + d, c = x1 - d, u = z0 + d, v = z1 - d;
  const ring: Vec3[] = [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
  const crown: Vec3[] = [[a, h, u], [c, h, u], [c, h, v], [a, h, v]];
  b.tint(trim).box('wall', x0, x1, y - .18, y, z0, z1, 't');
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const l = crown[i]!, m = crown[j]!;
    const skirt = [ring[i]!, ring[j]!, m];
    if (Math.hypot(m[0] - l[0], m[2] - l[2]) > .001) skirt.push(l);
    face(b.tint(metal), 'roof', skirt);
    const p = ring[i]!;
    face(b.tint(iron), 'metal', [[p[0] - .1, y + .05, p[2]], [p[0] + .1, y + .05, p[2]],
      [l[0] + .1, h + .05, l[2]], [l[0] - .1, h + .05, l[2]]]);
  }
  if (!gable) {
    b.tint(iron).box('metal', a - .18, c + .18, h - .06, h + .14, u - .12, v + .12);
    return;
  }
  const mid = (u + v) / 2, rise = .46 * (v - u) / 2;
  b.tint(plaster).gableEnds('wall', a, c, u, v, h, rise);
  b.tint(metal).gableRoof('roof', a, c, u, v, h, rise, .38);
  for (const x of [a, c]) {
    b.tint(trim).box('wall', x - .1, x + .1, h, h + rise, mid - .085, mid + .085);
    b.box('wall', x - .13, x + .13, h, h + .14, u, v);
  }
  b.tint(iron).box('metal', a - .48, c + .48, h + rise - .08, h + rise + .19, mid - .14, mid + .14, '');
}

/** Groups of shoji behind sliding glass. The projecting veranda has a low
 * timber rail, with short brackets supporting the sill and strips of plaster
 * between rooms. */
function rooms(b: CityMeshBuilder, random: () => number, side: -1 | 0 | 1, plane: number,
  lo: number, hi: number, bottom: number, bays: number, veranda = true) {
  const strip = (key: CityMaterialKey, a: number, c: number, y0: number, y1: number, out: number) => {
    if (side) b.side(key, plane + side * out, a, c, bottom + y0, bottom + y1, side);
    else b.front(key, a, c, bottom + y0, bottom + y1, plane - out);
  };
  const pitch = (hi - lo) / bays, sill = veranda ? .49 : .95;
  for (let i = 0; i < bays; i++) {
    const start = lo + i * pitch, margin = veranda ? .105 : .32;
    const a = start + margin, c = start + pitch - margin;
    // Leave some guestrooms dark. The occupied screens can catch the
    // silhouette of someone passing on the other side.
    const seed = random();
    b.shojiMood = bottom > 1 && seed < .16 ? 1 : 2;
    b.window = [seed, WINDOW_KIND.home];
    b.tint('#e1c8a2');
    strip('glass', a, c, sill, 2.43, .04);
    b.tint(cedar);
    for (const x of [a, (a + c) / 2, c]) strip('wall', x - .047, x + .047, sill - .06, 2.52, .095);
    for (const y of [sill - .08, 2.03, 2.43]) strip('wall', a - .1, c + .1, y, y + .085, .11);
    if (!veranda) continue;
    b.tint(trim);
    for (let j = 0; j < 6; j++) {
      const x = start + pitch * j / 6;
      strip('wall', x, x + .041, .24, 1.01, .32);
    }
    strip('wall', a - .08, a + .065, .04, .33, .35);
  }
  b.tint(trim);
  if (veranda) {
    for (const y of [.26, .94]) strip('wall', lo, hi, y, y + .085, .38);
    if (side) b.box('wall', Math.min(plane, plane + side * .44), Math.max(plane, plane + side * .44), bottom + .14, bottom + .26, lo, hi, '');
    else b.box('wall', lo, hi, bottom + .14, bottom + .26, plane - .44, plane, '');
  }
  strip('wall', lo, hi, 2.69, 2.83, .12);
}

/** The two-storey corner pavilion carries a vertical three-character
 * lightbox across the angle, legible both from the bridge and the road. */
function pavilion(b: CityMeshBuilder, random: () => number) {
  b.tint('#855638').box('wall', -11.52, -6.4, floor, 3.25, .39, 4.96);
  b.tint(plaster).box('wall', -11.52, -6.4, 3.22, 6.27, .39, 4.96);
  rooms(b, random, 0, .39, -11.17, -6.58, 3.22, 2, false);
  rooms(b, random, -1, -11.52, .89, 4.8, 3.22, 2, false);
  // Woven split-reed blinds on the return wall above the river path.
  for (let j = 0; j < 3; j++) {
    const z = .55 + j * 1.42;
    b.tint('#ae834d').side('wall', -11.565, z, z + 1.37, 1, 2.99, -1);
    for (let k = 0; k < 11; k++)
      b.tint('#755837').side('metal', -11.595, z, z + 1.37, 1.07 + .17 * k, 1.09 + .17 * k, -1);
    b.tint(cedar).box('wall', -11.65, -11.47, floor, 3.14, z - .055, z + .035);
  }
  b.shojiMood = 2;
  for (let i = 0; i < 3; i++) {
    b.window = [random(), WINDOW_KIND.home];
    const x = -11.2 + i * 1.48;
    b.tint('#d1ab82').front('glass', x, x + 1.37, 1.33, 2.84, .326);
    for (let j = 0; j < 5; j++)
      b.tint(cedar).front('wall', x + j * .29, x + j * .29 + .044, .45, 2.93, .255);
  }
  b.tint(trim).box('wall', -11.65, -6.29, 3.15, 3.32, .26, 5.08, '');
  roof(b, -12.2, -5.84, -.25, 5.63, 6.19, iron);
  const sign = siteBoard('ichinoyuCorner');
  for (let i = 0; i < 3; i++) {
    const y = 5.05 - i * .825;
    b.print = glyph(sign, i);
    b.tint('#d5c7af').face('sign', [[-11.4, y, -.17], [-12.02, y, .45], [-12.02, y + .825, .45],
      [-11.4, y + .825, -.17]], [-Math.SQRT1_2, 0, -Math.SQRT1_2]);
  }
  b.tint(trim).front('metal', -12.02, -11.5, 3.39, 5.89, .45, 1);
  b.side('metal', -11.4, -.17, .39, 3.39, 5.89, 1);
  for (const y of [3.37, 5.89]) b.box('metal', -12.06, -11.32, y, y + .067, -.2, .51, '');
}

/** The road rises by almost a metre along the building. The paving fans
 * out to meet it, with a dropped kerb opposite the vestibule. */
function frontage(b: CityMeshBuilder, course: PeriodCityCourse, l: PeriodLandmark) {
  const at = poseAt(course, l.p), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const half = (l.approach ?? 4.8) / 2;
  function edge(dp: number, lift = 0): Vec3 {
    const a = poseAt(course, l.p + dp), d = a.width + .42;
    const x = a.x - Math.cos(a.heading) * d - at.x, z = a.z + Math.sin(a.heading) * d - at.z;
    const drop = Math.min(1, Math.max(0, Math.abs(dp) - half));
    return [s * x + c * z, a.y - at.y + .007 + drop * .18 + lift, s * z - c * x - at.width - l.clearance];
  }
  const run = [-12, -9, -6, -half - 1, -half, 0, half, half + 1, 6, 9, 12];
  for (let i = 1; i < run.length; i++) {
    const x0 = run[i - 1]!, x1 = run[i]!, p = edge(x0), q = edge(x1);
    const u: Vec3 = [p[0], .19, .05], v: Vec3 = [q[0], .19, .05];
    face(b.tint('#aba092'), 'ground', [p, q, v, u]);
    if (shopPools.value && x0 >= -6 && x1 <= 6) {
      b.print = [.5 + p[0] / 14, 0, .5 + q[0] / 14, 1];
      b.colour.setRGB(.24, 1.75, 2.12);
      face(b, 'pool', [[p[0], .206, .05], [q[0], .206, .05], edge(x1, .016), edge(x0, .016)]);
    }
  }
  for (const dp of [-12, 12]) {
    const [x, y, z] = edge(dp);
    face(b.tint('#625c54'), 'stone', [[x, y, z], [x, .19, .05], [x, -2, .05], [x, -2, z]], [Math.sign(dp), 0, 0]);
  }
}

function entry(b: CityMeshBuilder, p: number) {
  b.tint('#938476').box('stone', -6.34, 12.95, -.2, floor, .04, .4);
  b.tint('#c1b4a0').box('stone', -2.65, 2.65, -.09, .295, -.31, .045);
  b.tint(cedar).box('wall', -6.42, 12.93, floor, 3.39, 2.48, 5.57);
  b.window = [.61, WINDOW_KIND.shop];
  b.shoji = false;
  b.tint('#e4ca9d').front('glass', -2.71, 2.71, .42, 2.87, 2.423);
  for (let i = -2; i <= 2; i++) {
    const x = 1.34 * i;
    b.tint(trim).box('wall', x - .049, x + .049, floor, 2.95, 2.34, 2.47);
  }
  b.tint(trim).box('wall', -2.73, 2.73, 2.15, 2.24, 2.32, 2.44);
  for (const h of [.56, .65, 1.03]) b.front('wall', -2.71, 2.71, h, h + .058, 2.313);
  for (const x of [-4.74, 4.83, 8.23, 11.45]) {
    b.window = [.91, WINDOW_KIND.shop];
    b.tint('#a48c78').front('glass', x - 1.18, x + 1.18, .86, 2.62, 2.433);
    for (let k = -5; k <= 5; k++) b.tint(cedar).front('wall', x + k * .22 - .029, x + k * .22 + .029, .77, 2.68, 2.354);
  }
  for (const x of [-6.3, -2.82, 2.82, 6.47, 9.75, 12.84]) {
    b.tint('#827669').box('stone', x - .2, x + .2, floor, .73, .36, .78);
    b.tint(trim).box('wall', x - .145, x + .145, .72, 3.36, .426, .71);
    b.box('wall', x - .203, x + .203, 2.88, 3.14, .2, 2.55);
  }
  // Continuous pent roof across the covered entrance walk.
  b.tint(trim).box('wall', -6.58, 13.23, 3.08, 3.24, -.44, 2.04, '');
  face(b.tint(iron), 'roof', [[-6.58, 3.24, -.44], [13.23, 3.24, -.44], [13.23, 3.85, 1.76], [-6.58, 3.85, 1.76]]);
  for (let i = 0; i < 43; i++) {
    const x = -6.42 + i * .46;
    b.tint('#74716c').front('metal', x - .083, x + .083, 3.15, 3.27, -.454);
  }
  b.tint('#78583b').box('wall', -1.32, 1.32, 2.55, 3.14, .276, .474, '');
  const sign = siteBoard('ichinoyu');
  b.print = sign;
  b.tint('#f7d09b').front('sign', -1.22, 1.22, 2.61, 3.06, .246);
  // Indigo curtain beside the doors and a pair of rectangular lamps.
  b.tint('#574068').box('wall', -2.57, -1.43, .64, 2.68, .92, .997, '');
  for (let i = 0; i < 3; i++) {
    const y = 1.7 - i * .39;
    b.print = glyph(sign, i);
    b.tint('#8e91de').front('sign', -2.18, -1.82, y, y + .39, .902);
  }
  b.tint('#bc9e67').box('metal', -2.75, -1.27, 2.68, 2.72, .93, 1.02);
  for (const x of [-3.14, 3.14]) {
    b.tint(cedar).box('wall', x - .22, x + .22, 2.07, 2.82, .046, .56, '');
    b.colour.setRGB(2.16, 1.45, .7);
    b.box('lamp', x - .175, x + .175, 2.145, 2.74, .011, .59, '');
    b.tint(trim).front('wall', x - .015, x + .015, 2.12, 2.76, -.019);
    b.beacon(x, 2.45, 0, 1.51, .81, .27, .36);
    b.wallLamp(x, 2.45, .07, 1, p);
  }
  b.colour.setRGB(.96, .73, .44);
  b.soffit(-2.66, 2.66, .72, 2.43, 3.036);
  if (shopPools.value) {
    b.print = [0, 0, 1, 1];
    b.colour.setRGB(.43, 0, 2.37);
    b.flat('pool', -6.58, 6.58, 2.45, .04, floor + .017);
  }
  b.shoji = true;
}

function riverside(b: CityMeshBuilder, random: () => number) {
  // The river path turns behind the low corner pavilion on the retaining wall.
  b.tint('#948779').box('stone', -13.35, -10.47, footing, .29, .085, 29.55);
  b.tint('#b6afa1').box('stone', -13.5, -10.49, -.06, floor, .04, 29.61);
  for (let i = 0; i < 17; i++) {
    const z = .14 + 1.83 * i;
    b.tint(trim).box('wall', -13.31, -13.21, floor, 1.4, z - .043, z + .043);
    if (i >= 16) continue;
    for (let k = 1; k < 8; k++)
      b.side('metal', -13.282, z + .229 * k, z + .229 * k + .047, floor, 1.32, -1);
  }
  b.tint(cedar).box('wall', -13.36, -13.18, 1.31, 1.43, .03, 29.55, '');
  b.tint(plaster).box('wall', -10.77, -6.32, floor, 9.26, 4.88, 18.04);
  for (const y of [floor, 3.32, 6.26]) rooms(b, random, -1, -10.77, 5, 17.92, y, 6, y > 1);
  rooms(b, random, 0, 4.88, -10.65, -6.54, 6.26, 2);
  roof(b, -11.53, -4.8, 4.13, 18.65, 9.16, copper);
  b.tint('#bcab95').box('wall', -10.66, 12.27, floor, 9.52, 17.89, 28.83);
  for (const y of [floor, 3.32, 6.26]) rooms(b, random, -1, -10.66, 18.12, 28.64, y, 5);
  roof(b, -11.38, 13, 17.27, 29.6, 9.5, iron, true);
  for (const z of [5.14, 13.8, 23.5]) {
    b.tint('#755e47').box('stone', -12.53, -11.4, floor, .71, z - 1.25, z + 1.25);
    for (let j = -1; j <= 1; j++) b.plant(FLORA_KIND.bush, -11.97, .67, z + j * .69, j, .88, .16, .31, .12, j + 37);
    if (z > 10) b.plant(FLORA_KIND.maple, -12.02, .66, z, z * .6, .52, .24, .38, .12, z);
  }
}

export function ichinoyu(b: CityMeshBuilder, course: PeriodCityCourse, l: PeriodLandmark): void {
  const at = poseAt(course, l.p), d = at.width + l.clearance, random = seeded(1922);
  const { shoji, shojiMood, pattern, window, print } = b;
  b.frame(at.x - d * Math.cos(at.heading), at.y, at.z + d * Math.sin(at.heading), at.heading - Math.PI / 2);
  b.pattern = WALL_PATTERN.plain;
  b.shoji = true;
  frontage(b, course, l);
  b.tint('#827b6e').box('stone', -10.49, 13.25, footing, .19, .05, 29.6);
  b.tint('#a6998c').box('stone', -10.49, 13.25, .19, floor, .4, 29.6);
  // The street sees the high white gable above the overhanging fourth floor.
  b.tint(plaster).box('wall', -6.48, 12.95, 3.26, 12.26, 1.52, 18.22);
  b.tint('#cec0ad').box('wall', -6.46, 12.95, floor, 3.26, 4.56, 18.2);
  for (const y of [3.32, 6.26]) {
    rooms(b, random, 0, 1.52, -6.26, -1.4, y, 2, false);
    rooms(b, random, 0, 1.52, -.24, 4.81, y, 2, false);
    rooms(b, random, 0, 1.52, 5.66, 12.87, y, 3, false);
    rooms(b, random, 1, 12.95, 2.07, 13.72, y, 5, false);
  }
  for (const x of [-6.33, -.83, 5.31, 12.84]) {
    b.tint('#58645b').cylinder('metal', x, 3.61, 1.36, .055, 5.75, 6);
    for (const h of [3.89, 6.85, 8.89]) b.box('metal', x - .08, x + .08, h, h + .047, 1.28, 1.56);
  }
  b.tint(plaster).box('wall', -6.85, 13.12, 9.26, 12.24, .94, 18.56, '');
  rooms(b, random, 0, .94, -6.69, 13, 9.26, 8);
  rooms(b, random, -1, -6.85, 1.14, 18.4, 9.26, 7);
  rooms(b, random, 1, 13.12, 1.14, 15.58, 9.26, 6);
  roof(b, -7.55, 13.89, .12, 19.37, 12.17, copper, true);
  pavilion(b, random);
  riverside(b, random);
  entry(b, l.p);
  b.frame(0, 0, 0, 0);
  b.pattern = pattern;
  b.window = window;
  b.shoji = shoji;
  b.shojiMood = shojiMood;
  b.print = print;
}
