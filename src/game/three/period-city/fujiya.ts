import { FLORA_KIND } from './flora';
import { COURT, FUJIYA_EXIT, FUJIYA_GATE } from './fujiya-plan';
import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';
import { hydrangea } from './hakone-verge';
import { poseAt, seeded, type PeriodCityCourse, type PeriodCityLayout, type PeriodLandmark } from './layout';
import { siteBoard } from './signs';
import { face } from './valley-bank';

/** Fujiya at Miyanoshita. +X heads back down Route 1 and +Z follows
 * the entrance drive uphill. See world/research/arcade/hakone-route-1.md. */
const sides = [-1, 1] as const;
const wood = '#543125', ivory = '#f3e6c8', tile = '#47635e', red = '#bd3426', bronze = '#744528';
type Random = () => number;

function hotelFrame(course: PeriodCityCourse) {
  const at = poseAt(course, FUJIYA_GATE), c = Math.cos(at.heading), s = Math.sin(at.heading);
  return (p: number) => {
    const a = poseAt(course, p);
    return (x: number, h: number): Vec3 => {
      const dx = a.x - at.x + Math.cos(a.heading) * (a.width + x);
      const dz = a.z - at.z - Math.sin(a.heading) * (a.width + x);
      return [-dx * s - dz * c, a.y - at.y + h, dx * c - dz * s];
    };
  };
}
type Street = ReturnType<typeof hotelFrame>;

/** The long roof has a very shallow outward sweep below its steeper
 * upper pitch. A narrow strip of dark lacquer shows below the eaves. */
function hip(b: CityMeshBuilder, x: number, z: number, w: number, d: number, y: number, h: number) {
  const end = Math.min(d, w) * .88;
  for (const side of sides) {
    const edge = (s: number, inset: number, height: number): Vec3 =>
      [x + s * (w - inset), height, z + side * (d - inset)];
    const a = edge(-1, 0, y), c = edge(1, 0, y);
    const u = edge(-1, end * .36, y + h * .21), v = edge(1, end * .36, y + h * .21);
    const m: Vec3 = [x - (w - end), y + h, z], n: Vec3 = [x + (w - end), y + h, z];
    const other = (p: Vec3): Vec3 => [p[0], p[1], 2 * z - p[2]];
    face(b.tint(tile), 'roof', [a, c, v, u]);
    face(b, 'roof', [u, v, n, m]);
    const p = side < 0 ? a : c, q = side < 0 ? u : v;
    face(b, 'roof', [p, other(p), other(q), q]);
    face(b, 'roof', [q, other(q), side < 0 ? m : n]);
  }
  b.tint(wood).box('wall', x - w, x + w, y - .19, y, z - d, z + d, 't');
  b.tint('#85927c').box('metal', x - w + end - .31, x + w - end + .31, y + h - .14, y + h + .24, z - .23, z + .23);
}

/** Chidori gables on the Flower Palace, or an ogee on the porte-cochère.
 * Extrude the bargeboards separately to catch the light under the lip. */
function gable(b: CityMeshBuilder, x: number, y: number, z: number, w: number, h: number, d: number, ogee = false) {
  const point = (f: number, dy: number, dz: number): Vec3 => {
    const t = Math.abs(f);
    const rise = ogee ? .48 + .52 * Math.cos(Math.PI * t) + .13 * Math.cos(2 * Math.PI * t) : (1 - t) ** 1.31;
    return [x + f * w, y + rise * h + dy, z + dz];
  };
  for (let i = -8; i < 8; i++) {
    const p = i / 8, q = (i + 1) / 8;
    face(b.tint(tile), 'roof', [point(p, 0, 0), point(q, 0, 0), point(q, 0, d), point(p, 0, d)]);
    const band = (low: number, high: number, offset: number, colour: string) =>
      face(b.tint(colour), 'floodlit', [point(p, low, offset), point(q, low, offset),
        point(q, high, offset), point(p, high, offset)], [0, 0, -1]);
    band(-.42, .03, -.035, wood);
    band(-.26, -.19, -.052, '#ddae62');
    // Light caught by the gilded ridge trim, following both curves.
    b.colour.setRGB(.43, .205, .058);
    face(b, 'lamp', [point(p, -.254, -.066), point(q, -.254, -.066),
      point(q, -.19, -.066), point(p, -.19, -.066)], [0, 0, -1]);
    b.colour.setRGB(ogee ? 2.1 : .48, ogee ? 1.51 : .27, ogee ? .93 : .14);
    face(b, 'floodlit', [point(p, -.39, .01), point(q, -.39, .01),
      [x + q * w, y - .64, z + .01], [x + p * w, y - .64, z + .01]], [0, 0, -1]);
  }
  for (let i = -2; i <= 2; i++) {
    const p = point(i * .23, -.4, 0);
    b.tint(ogee ? wood : ivory).front('floodlit', p[0] - .069, p[0] + .069, y - .59, p[1], z - .01);
  }
  b.tint('#d6ae5c').cylinder('metal', x, y + h, z + .28, .17, .5, 6);
}

function lantern(b: CityMeshBuilder, x: number, y: number, z: number, size = 1) {
  const r = size * .23;
  b.tint(bronze).cylinder('metal', x, y - .09, z, r + .04, .09, 6);
  b.colour.setRGB(2.38, 1.46, .61);
  b.cylinder('lamp', x, y, z, r, size * .54, 6);
  b.tint(wood).cylinder('metal', x, y + size * .54, z, r + .12, .103, 6);
  b.cylinder('metal', x, y + size * .54 + .1, z, r * .27, .24, 5);
  b.beacon(x, y + .26, z, 1.4, .78, .27, .4 * size);
  b.wallLamp(x, y + .23, z, .41 * size, FUJIYA_GATE - x);
}

function casements(b: CityMeshBuilder, rand: Random, x0: number, x1: number, y: number, z: number,
  n: number, trim: string, lobby = false) {
  const width = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const l = x0 + width * (i + .11), r = l + width * .78, seed = rand();
    b.window = [seed, lobby ? WINDOW_KIND.hall : seed > .81 ? WINDOW_KIND.dark : WINDOW_KIND.home];
    b.tint(trim).front('floodlit', l - .14, r + .14, y - .1, y + 2.42, z - .04);
    b.tint('#fce3bd').front('glass', l, r, y, y + 2.28, z - .079);
    b.tint(trim).front('wall', (l + r) / 2 - .045, (l + r) / 2 + .045, y, y + 2.28, z - .11);
    b.front('wall', l, r, y + 1.76, y + 1.84, z - .12);
    b.box('floodlit', l - .19, r + .19, y - .13, y, z - .29, z, 'bk');
  }
}

/** Slender vermilion rails, with a second ledge and taller newel posts. */
function balcony(b: CityMeshBuilder, left: number, right: number, z: number, y: number, colour = red) {
  b.tint(wood).box('wall', left - .14, right + .14, y - .2, y, z - .91, z + .03, 'k');
  b.tint(colour);
  for (const h of [.26, .81]) b.box('floodlit', left, right, y + h, y + h + .1, z - .93, z - .78);
  const n = Math.ceil((right - left) / .77);
  for (let i = 0; i <= n; i++) {
    const x = left + (right - left) * i / n;
    b.front('floodlit', x - .066, x + .066, y, y + (i % 3 ? .8 : 1.06), z - .86);
  }
  for (const x of [left, right]) {
    b.box('floodlit', x - .076, x + .076, y + .8, y + .92, z - .89, z);
    b.tint('#c39d42').cylinder('metal', x, y + .92, z - .86, .11, .16, 5);
    b.tint(colour);
  }
}

/** The 1891 main façade has projecting octagonal bays on either side of
 * the central porch. Put glass and a transom in each of their facets. */
function bayWindow(b: CityMeshBuilder, rand: Random, x: number) {
  const point = (i: number, y: number, dr = 0): Vec3 => {
    const a = (i - 2.5) * Math.PI / 4;
    return [x + Math.sin(a) * (3.94 + dr), y, 46.7 - Math.cos(a) * (3.94 + dr)];
  };
  for (let i = 0; i < 5; i++) {
    const normal: Vec3 = [Math.sin((i - 2) * Math.PI / 4), 0, -Math.cos((i - 2) * Math.PI / 4)];
    const panel = (a: number, d: number, bottom: number, top: number, r: number, glass = false) => {
      const panelPoint = (t: number, y: number): Vec3 => {
        const l = point(i, y, r), q = point(i + 1, y, r);
        return [l[0] + (q[0] - l[0]) * t, y, l[2] + (q[2] - l[2]) * t];
      };
      b.face(glass ? 'glass' : 'floodlit', [panelPoint(d, bottom), panelPoint(a, bottom), panelPoint(a, top),
        panelPoint(d, top)], normal);
    };
    b.colour.setRGB(1.95, 1.69, 1.02);
    panel(0, 1, 3.9, 13.8, 0);
    for (const y of [5.85, 9.95]) {
      b.window = [rand(), y < 7 ? WINDOW_KIND.lobby : WINDOW_KIND.home];
      b.tint('#fce8c3');
      panel(.11, .89, y, y + 2.87, .051, true);
      b.tint(ivory);
      panel(.11, .89, y + 2.24, y + 2.35, .11);
      for (const t of [.31, .66]) panel(t, t + .027, y, y + 2.87, .13);
      b.tint(bronze);
      panel(0, 1, y - .47, y - .26, .18);
    }
    face(b.tint(tile), 'roof', [point(i, 13.8, 1.2), point(i + 1, 13.8, 1.2), [x, 16.6, 46.7]]);
    b.tint(ivory);
    panel(0, 1, 13.53, 13.81, 1.2);
  }
}

function mainHouse(b: CityMeshBuilder, rand: Random) {
  b.colour.setRGB(1.45, 1.24, .93);
  b.box('floodlit', -15, 15, 3.7, 13.75, 47, 64);
  for (const y of [5.99, 10.12]) casements(b, rand, -7.4, 7.4, y, 47, 6, ivory, true);
  hip(b, 0, 55.5, 16.8, 9.4, 13.83, 4.38);
  for (const side of sides) {
    bayWindow(b.tint(ivory), rand, 11.45 * side);
    for (const x of [3.98, 7]) b.tint(ivory).cylinder('floodlit', side * x, 5.1, 46.1, .18, 8.6, 8);
    const chimney = side * 12.9;
    b.tint('#975238').box('wall', chimney - .47, chimney + .47, 14, 17.33, 52.4, 53.34);
    b.tint('#ad7d5a').box('wall', chimney - .6, chimney + .6, 17.06, 17.45, 52.26, 53.48);
  }
  b.tint(wood).box('wall', -3.4, 3.4, 5.03, 9.3, 46.56, 47);
  for (const x of [-1, 1]) {
    b.window = [rand(), WINDOW_KIND.lobby];
    b.tint('#ffdeaa').front('glass', x - .92, x + .92, 5.18, 8.57, 46.5);
    b.tint(ivory).front('wall', x - .055, x + .055, 5.2, 8.6, 46.43);
    lantern(b, x * 2.72, 7.1, 46.16);
  }
  balcony(b, -7.8, 7.8, 47, 9.35, ivory);
  for (const x of [-4.22, 4.22]) for (const z of [40.4, 45.4]) {
    b.tint('#837367').cylinder('stone', x, 4.95, z, .48, .7, 8);
    b.tint(ivory).cylinder('floodlit', x, 5.58, z, .29, 4.3, 10);
    for (const y of [5.72, 9.37]) b.tint(bronze).cylinder('metal', x, y, z, .39, .2, 8);
  }
  // The paired cusps of the upper gable and the covered carriage stop.
  gable(b, 0, 14.18, 44.91, 5.73, 2.51, 7.1, true);
  gable(b, 0, 10.1, 39.09, 5.51, 2.19, 7.38, true);
  b.tint(wood).box('wall', -5.52, 5.52, 9.27, 9.74, 39.03, 46.97, '');
  b.tint('#ffdb8d').soffit(-3.7, 3.7, 39.34, 46.53, 9.25);
  b.print = siteBoard('fujiyaEnglish');
  b.tint('#ffdca4').front('sign', -2.55, 2.55, 9.63, 10.68, 39.03);
  for (const x of [-3, 3]) lantern(b, x, 8.52, 40.22, .78);
}

/** The two forward bays have red balcony rails, dark framing, a small
 * rail to each upper room and crossed gables over the green roof. */
function flowerPalace(b: CityMeshBuilder, rand: Random) {
  const cream = '#ffcc85';
  b.tint('#6d6558').box('stone', 9, 46, -2.5, 1.46, 11.65, 29);
  b.tint(cream).box('floodlit', 9.34, 45.66, 1.46, 12.95, 15, 29, 't');
  hip(b, 27.5, 22, 20, 8.09, 13.06, 4.29);
  for (const x of [15.1, 39.9]) {
    b.tint(cream).box('floodlit', x - 6, x + 6, 1.4, 13.19, 11.72, 24.6, 't');
    hip(b, x, 18.3, 7.56, 7.8, 13.26, 4.04);
    gable(b, x, 13.68, 10.25, 6.44, 4.72, 7.48);
    for (const k of sides) {
      const u = x + k * 6;
      for (let j = 0; j < 4; j++) {
        const z = 12.58 + 3.91 * j;
        b.tint(wood).side('wall', u + k * .08, z - .34, z - .06, 1.4, 13.17, k);
        for (const y of [2.14, 6.07, 9.88]) {
          b.window = [rand(), y < 3 ? WINDOW_KIND.lobby : WINDOW_KIND.home];
          b.tint(wood).side('floodlit', u + k * .05, z, z + 3, y - .11, y + 2.57, k);
          b.tint('#fceaba').side('glass', u + k * .09, z + .13, z + 2.87, y, y + 2.42, k);
          b.tint(wood).side('wall', u + k * .13, z + 1.42, z + 1.55, y, y + 2.46, k);
        }
      }
      for (const y of [1.59, 5.48]) {
        const t = u + k * .7;
        for (const h of [.26, .81]) b.tint(red).box('floodlit', t - .089, t + .089, y + h, y + h + .1, 10.8, 26);
        for (let p = 11; p <= 26; p += .84) b.side('floodlit', t, p, p + .09, y, y + .96, k);
      }
    }
  }
  for (const x of [15.1, 27.5, 39.9]) {
    const z = x === 27.5 ? 15 : 11.72;
    for (const y of [2.14, 6.07, 9.88]) {
      casements(b, rand, x - 6, x + 6, y, z, 3, wood, y < 3);
      b.tint(wood).box('wall', x - 6.03, x + 6.03, y + 2.59, y + 2.9, z - .2, z, 'bk');
    }
    for (const u of [-6, -2, 2, 6]) b.tint(wood).box('wall', x + u - .14, x + u + .14, 1.44, 13.05, z - .17, z, 'bk');
    for (const u of [-4, 0, 4]) balcony(b, x + u - 1.48, x + u + 1.48, z, 9.56, wood);
    for (const y of [1.59, 5.48]) balcony(b, x - 6.69, x + 6.69, z, y);
    hip(b, x, z + 1.25, 6.94, 2.88, 5.15, .71);
    for (const k of sides) lantern(b, x + 6 * k, 6.44, z - .84, .66);
  }
}

function wings(b: CityMeshBuilder, rand: Random) {
  // Two cottages face the court. The third, still standing in 1986, is
  // partly concealed by the trees immediately behind them.
  for (const [x, z] of [[-37, 48], [-23.2, 48], [-32, 62]] as const) {
    b.tint('#f5ead1').box('floodlit', x - 6.13, x + 6.13, 3.6, 13.31, z, z + 12);
    hip(b, x, z + 6, 6.87, 6.84, 13.4, 3.86);
    for (const y of [6.31, 10.34]) {
      casements(b, rand, x - 5.7, x + 5.7, y, z, 4, '#895944');
      for (const t of [1.02, 4.89, 8.77]) {
        b.window = [rand(), WINDOW_KIND.home];
        b.tint('#fbdfad').side('glass', x - 6.16, z + t, z + t + 2.28, y, y + 2.26, -1);
      }
    }
    gable(b, x, 9.04, z - 2, 2.53, 1.19, 2.13, true);
    for (const k of sides) b.tint(wood).cylinder('wall', x + k * 1.9, 4.88, z - 1.43, .108, 3.98, 6);
  }
  // High dining room behind the Flower Palace. A ridge turret and the
  // pitched roof stand above the enclosed passage between the wings.
  b.tint('#ead6aa').box('floodlit', 16, 41, 3.11, 13.55, 44.5, 65);
  hip(b, 28.5, 54.75, 13.84, 11.36, 13.61, 5.69);
  gable(b, 28.5, 14.18, 42.66, 7.46, 5.06, 9.57);
  for (const y of [6.64, 10.49]) casements(b, rand, 16.43, 40.57, y, 44.5, 9, wood, true);
  b.tint(wood).box('wall', 26, 31, 18, 21, 52.6, 57);
  casements(b, rand, 26, 31, 18.42, 52.6, 3, bronze);
  hip(b, 28.5, 54.8, 3.57, 3.39, 21, 1.53);
  b.tint('#bc9958').cylinder('metal', 28.5, 22, 54.8, .13, 2.65, 6);
  b.tint('#f7dbb0').box('floodlit', 29, 43, 1.35, 9, 28.7, 45.1);
  hip(b, 36, 36.92, 7.84, 8.77, 9.05, 2.73);
  // 1960 Forest Lodge with the fifth floor added before the race year.
  b.tint('#b9ad94').box('wall', -20, 38, 3.14, 24.19, 68, 79);
  b.tint('#796b5b').box('roof', -20.47, 38.47, 24.17, 24.56, 67.38, 79.18);
  for (let j = 0; j < 5; j++) {
    const y = 8.28 + 3.17 * j;
    for (let i = 0; i < 19; i++) {
      const x = -19.6 + i * 3;
      b.window = [rand(), rand() < .42 ? WINDOW_KIND.dark : WINDOW_KIND.home];
      b.tint('#efdcc1').front('glass', x, x + 2.65, y, y + 2.01, 67.95);
    }
    b.tint(ivory).box('wall', -20, 38, y - .29, y, 67.26, 68);
  }
}

/** Roadside flower bed and dressed stone curb. Follow the actual curve
 * round to the other side of the site. Both cuts align with the dropped
 * kerbs, including the crossfall at the lower end of the main drive. */
function boundary(b: CityMeshBuilder, street: Street, rand: Random) {
  for (let p = 6236; p < 6416; p++) {
    if (p >= 6283 && p < 6313 || p >= 6366 && p < 6374) continue;
    const a = street(p), c = street(p + 1), h = p < 6277 ? .93 : .69;
    const e = a(2, 0), f = c(2, 0);
    const normal: Vec3 = [e[2] - f[2], 0, f[0] - e[0]];
    face(b.tint('#7f7666'), 'stone', [a(1.81, -.23), c(1.81, -.23), c(2, h), a(2, h)], normal);
    face(b.tint('#c2af92'), 'stone', [a(1.9, h - .11), c(1.9, h - .11), c(1.9, h + .05), a(1.9, h + .05)], normal);
    face(b, 'stone', [a(1.9, h + .05), c(1.9, h + .05), c(2.4, h + .05), a(2.4, h + .05)]);
    face(b.tint('#5b6139'), 'ground', [a(2.4, h), c(2.4, h), c(4.11, h - .4), a(4.11, h - .4)]);
    face(b.tint('#585238'), 'ground', [a(4.11, h - .4), c(4.11, h - .4), c(4.11, -2), a(4.11, -2)],
      [-normal[0], 0, -normal[2]]);
    if (p === 6313) continue;
    const [x, y, z] = a(3, h - .34);
    if (!(p % 5)) hydrangea(b, [x, y, z], 1, z, p);
    else if (p % 2) b.plant(FLORA_KIND.bush, x, y, z, rand() * 6, 1.26 + rand() * .4, .19, .39, .13, p);
    if (p % 17 === 1) {
      const [u, v, w] = a(2.16, h);
      b.tint('#9b8e78').box('stone', u - .31, u + .31, v - .09, v + .59, w - .31, w + .31);
      lantern(b, u, v + .6, w, .84);
    }
  }
}

function carriageway(b: CityMeshBuilder, street: Street) {
  const ramp = (z: number, y: number, half: number) =>
    (side: number, dx = 0, dy = 0): Vec3 => [side * (half + dx), y + dy, z];
  const rand = seeded(1886);
  const slices = [
    (side: number, dx = 0, dy = 0) => street(FUJIYA_GATE - side * (4.3 + dx))(.03, .043 + dy),
    ramp(7, .39, 3.74), ramp(10, .88, 3.56), ramp(24, 3.36, 3.56),
    ramp(31, 4.63, 4.35), ramp(34, COURT, 6.91),
  ];
  for (let i = 1; i < slices.length; i++) {
    const a = slices[i - 1]!, c = slices[i]!;
    face(b.tint('#7c7770'), 'ground', [a(-1), c(-1), c(1), a(1)]);
    for (const k of sides) {
      // The lamps throw a narrow glow onto the sloping drive. Sample
      // the same pitched sections so that glints clear the pavement.
      const surface = (t: number, offset: number): Vec3 => {
        const q = a(k, -offset), r = c(k, -offset);
        return [q[0] + t * (r[0] - q[0]), q[1] + t * (r[1] - q[1]) + .046, q[2] + t * (r[2] - q[2])];
      };
      b.print = [.21, 0, .79, 1];
      // The light from either side fades over the entire width, including
      // the two flared ends. Use the same diagonal as the asphalt.
      const left = a(-1, 0, .033), right = a(1, 0, .033);
      const farLeft = c(-1, 0, .033), farRight = c(1, 0, .033);
      const nearWidth = right[0] - left[0], farWidth = farRight[0] - farLeft[0];
      b.colour.setRGB(.94, 0, -1);
      b.poolMetres = k < 0 ? [0, 0, farWidth, nearWidth] : [nearWidth, farWidth, 0, 0];
      face(b, 'pool', [left, farLeft, farRight, right]);
      b.poolMetres = null;
      for (let j = 0; j < 39; j++) {
        const t = rand() * .96, x = .22 + rand() ** 1.6 * 2.95, width = .064 + rand() * .42;
        const z = surface(t, x)[2], phase = Math.cos((z - 10) * Math.PI / 4);
        b.colour.setRGB(.49, .26, .079).multiplyScalar((.78 + .6 * phase) / (1 + (x - .6) ** 2));
        face(b, 'lamp', [surface(t, x), surface(t, x + width), surface(t + .026, x + width * .95),
          surface(t + .019, x + width * .32)]);
      }
      face(b.tint('#c0ad8f'), 'stone', [a(k), c(k), c(k, .14, .147), a(k, .14, .147)], [-k, 1, 0]);
      face(b, 'stone', [a(k, .14, .147), c(k, .14, .147), c(k, .44, .147), a(k, .44, .147)]);
      face(b.tint('#696250'), 'stone', [a(k, .44, .147), c(k, .44, .147), c(k, .5, -1.7), a(k, .5, -1.7)], [k, 0, 0]);
      face(b.tint('#3c512a'), 'ground', [a(k, .44, .09), c(k, .44, .09), c(k, 2.5, -.28), a(k, 2.5, -.28)]);
    }
  }
  const exit = (side: number) => street(FUJIYA_EXIT + side * 3.13)(.03, .093);
  const court = (side: number): Vec3 => [-43, COURT, 41 + side * 3.13];
  const elbow = (side: number): Vec3 => [-46.5, 5.14 + side * .12, 41 + side * 3.13];
  face(b.tint('#777169'), 'ground', [exit(-1), exit(1), elbow(1), elbow(-1)]);
  face(b, 'ground', [elbow(-1), elbow(1), court(1), court(-1)]);
  for (const k of sides) {
    const a = exit(k), c = court(k), m = elbow(k);
    const foot = (p: Vec3): Vec3 => [p[0], p[1] - 1.9, p[2]];
    face(b.tint('#837868'), 'stone', [a, m, foot(m), foot(a)], [0, 0, k]);
    face(b, 'stone', [m, c, foot(c), foot(m)], [0, 0, k]);
  }
  b.tint('#766f62').box('ground', -43, 28, 2.69, COURT, 34, 66);
  b.print = [0, 0, 1, 1];
  b.colour.setRGB(1.75, 0, 10);
  b.flat('pool', -16, 16, 45.96, 35.96, COURT + .035);
  for (const k of sides) {
    for (const t of [8, 16, 23]) {
      const x = k * t;
      b.tint('#c3b294').box('stone', x - .36, x + .36, 4.36, 5.91, 33.25, 33.93);
      lantern(b, x, 5.93, 33.61, 1.2);
      b.colour.setRGB(1.49, 0, 4);
      b.flat('pool', x - 3.3, x + 3.3, 34.03, 38.03, COURT + .033);
    }
  }
  b.tint('#776452').box('stone', -43, -6.91, 1.08, COURT, 33.86, 34.12);
  b.box('stone', 6.91, 28, 1.08, COURT, 33.86, 34.12);
  for (const k of sides) {
    for (const [z, y] of [[10, .88], [18, 2.3], [26, 3.72]] as const) {
      const x = k * (z > 24 ? 4.74 : 4.46);
      b.tint(bronze).cylinder('metal', x, y - .15, z, .078, 2.07, 7);
      lantern(b, x, y + 1.92, z);
      for (let i = 1; i < 6; i++) {
        const t = (z < 26 ? i : i * .67);
        b.plant(FLORA_KIND.bush, x + k * (.47 + (z > 24 ? .28 * t : 0)),
          y + .179 * t - .34, z + t, z + i, 1.31, .14, .28, .11, 70 + z + i);
      }
    }
    // Gateposts, a hotel name in both scripts and a brass-framed lamp.
    const x = k * 5.23, y = .09 - k * .3;
    b.tint('#827669').box('stone', x - .61, x + .61, y - .47, y + 1.94, 5.6, 6.88);
    for (const h of [.2, 1.92]) b.tint('#ccbb9c').box('stone', x - .69, x + .69, y + h, y + h + .18, 5.53, 6.94);
    lantern(b, x, y + 2.1, 6.25, 1.44);
  }
  b.tint('#7e6c51').box('stone', 5.71, 11.04, -1.09, 1.43, 5.77, 6.41);
  b.tint('#d7c5a5').box('stone', 5.72, 11.19, 1.42, 1.54, 5.63, 6.47);
  b.print = siteBoard('fujiya');
  b.tint('#ffefcc').front('sign', 5.92, 10.88, .27, 1.34, 5.74);
  b.print = siteBoard('fujiyaEnglish');
  b.front('sign', 5.92, 10.88, -.32, .27, 5.74);
}

/** Picot stood on Route 1 on the junction side of the drive. The present
 * bakery was refitted in 2010. Give this shop a low, simpler glass front. */
function picot(b: CityMeshBuilder, rand: Random) {
  b.tint('#877966').box('stone', -22, -6.36, 0, 1.42, 6.13, 17);
  b.tint('#e5d6b6').box('floodlit', -21.28, -7.24, 1.42, 5.38, 7.54, 16.54);
  hip(b, -14.26, 12.04, 7.81, 5.57, 5.46, 1.89);
  casements(b, rand, -21.03, -7.48, 1.99, 7.54, 5, wood, true);
  // Bread loaves and round buns stacked in lit, timber display bays.
  for (const i of [0, 1, 3, 4]) {
    const x = -21.03 + (i + .5) * 2.71;
    for (const y of [2.17, 2.85]) {
      b.tint(wood).box('wall', x - 1.05, x + 1.05, y - .09, y, 7.06, 7.44);
      b.colour.setRGB(.84, .49, .21);
      b.front('lamp', x - .96, x + .96, y, y + .029, 7.07);
      for (let j = 0; j < 5; j++) {
        const q = x - .76 + .38 * j;
        b.colour.setRGB(.59, .265, .076).multiplyScalar(.59 + rand() * .61);
        b.cylinder('lamp', q, y + .03, 7.26, .158, .128 + rand() * .097, 7);
        b.colour.setRGB(.83, .52, .29);
        b.front('lamp', q - .05, q + .05, y + .095, y + .14, 7.094);
      }
    }
  }
  for (const k of sides) {
    const x = k > 0 ? -7.24 : -21.28;
    for (const z of [8.07, 10.87, 13.67]) {
      b.tint(wood).side('wall', x + k * .046, z, z + 2.42, 1.88, 4.67, k);
      b.window = [rand(), WINDOW_KIND.lobby];
      b.tint('#ffe2a4').side('glass', x + k * .087, z + .12, z + 2.3, 2, 4.49, k);
      b.tint(wood).side('wall', x + k * .13, z + 1.16, z + 1.26, 2, 4.51, k);
    }
  }
  b.tint(wood).box('wall', -15.79, -12.66, 1.43, 4.71, 7.27, 7.54);
  for (const x of [-14.93, -13.52]) {
    b.window = [rand(), WINDOW_KIND.lobby];
    b.tint('#ffe9ad').front('glass', x - .6, x + .6, 1.74, 4.02, 7.24);
  }
  for (const x of [-21.12, -16, -12.44, -7.49]) {
    b.tint(wood).box('wall', x - .12, x + .12, 1.42, 5.13, 6.76, 7.08);
    lantern(b, x, 3.66, 6.49, .79);
  }
  for (let i = 0; i < 3; i++)
    b.tint('#c7b28f').box('stone', -16.9, -11.39, .44, 1.41 - i * .17, 5.88 - i * .28, 6.13 - i * .28);
  b.tint('#732d22').box('wall', -21.79, -6.78, 4.68, 5.35, 6.36, 7.54, '');
  b.print = siteBoard('picot');
  b.tint('#ffe6b3').front('sign', -16.64, -11.88, 4.37, 5.53, 6.32);
  b.tint('#ebc58f').soffit(-20.7, -7.86, 6.4, 7.48, 4.66);
}

function garden(b: CityMeshBuilder, rand: Random) {
  b.tint('#466032').box('ground', -42.75, -9, .21, 4.92, 24, 33.9);
  for (const [x, z, y, height] of [[-35, 25, 4.52, 1.5], [-28, 29, 4.52, 1], [-18, 27, 4.52, 1.2],
    [-9.9, 30, 4.52, .84], [-31, 17, .61, 1.12], [-37, 19, .59, .86], [-41, 20, 1.8, 1.13],
    [13.3, 31, 2.14, .93], [23.3, 31, 2.1, 1.1], [31, 7.16, -1.09, .88], [41, 3.8, -2.31, 1.28]] as const) {
    b.plant(x < -30 ? FLORA_KIND.pine : FLORA_KIND.maple, x, y - .36, z, 5.7 * rand(), height, .2, .34, .16, 65 + z);
  }
  for (let x = -42; x < -9; x += 1.42)
    b.plant(FLORA_KIND.bush, x, 4.6, 32.63, x, .96 + rand() * .67, .16, .34, .17, 105 + x);
  // The garden projects from the level base of the Flower Palace,
  // with a deep retaining face at the downhill end.
  b.tint('#7a725c').box('stone', 8.58, 46.5, -3.88, 1.11, 8.9, 11.8);
  b.tint('#5e6b38').flat('ground', 8.58, 46.5, 8.9, 11.7, 1.129);
  for (let x = 9; x < 46; x += 1.22) {
    b.plant(FLORA_KIND.bush, x, .86, 10, x, 1.39 + rand() * .92, .13, .33, .14, 32 + x);
  }
}

export function fujiyaHotel(b: CityMeshBuilder, layout: PeriodCityLayout, l: PeriodLandmark) {
  const at = poseAt(layout.course, l.p), street = hotelFrame(layout.course);
  const print = b.print, window = b.window, rand = seeded(18911936);
  b.frame(at.x, at.y, at.z, at.heading + Math.PI / 2);
  mainHouse(b, rand);
  flowerPalace(b, rand);
  wings(b, rand);
  carriageway(b, street);
  picot(b, rand);
  boundary(b, street, rand);
  garden(b, rand);
  b.print = print;
  b.window = window;
  b.frame(0, 0, 0, 0);
}
