import { Color, Vector3 } from 'three';
import { parkedCar } from './buildings';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';
import { siteBoard } from './signs';

export const NARA_TRACK_SKEW = Math.PI / 9;

const biscuit = '#c5ad8a', trim = '#e3d6bb', slate = '#455053', bronze = '#45534b', sash = '#443d33';
type Random = () => number;

/** The 1934 JNR hall, before its move. Square tile roof with a low sweep at the eaves,
 * white rafter ends, corner bells and nine rings on the bronze finial. */
function hallRoof(b: CityMeshBuilder): void {
  const tiers = [[12, 11.1], [8.8, 11.64], [1.08, 14.6]];
  b.tint(sash).box('wall', -12, 12, 10.76, 11.1, -12, 12, 't');
  for (const s of [-1, 1] as const) {
    for (let i = 1; i < tiers.length; i++) {
      const [r, y] = tiers[i - 1], [q, h] = tiers[i], slope = (h - y) / (r - q);
      b.tint(slate).face('roof', [[-r, y, s * r], [r, y, s * r], [q, h, s * q], [-q, h, s * q]], [0, 1, s * slope]);
      b.face('roof', [[s * r, y, -r], [s * r, y, r], [s * q, h, q], [s * q, h, -q]], [s * slope, 1, 0]);
      for (const t of [-1, 1]) {
        const rib = (w: number, v: number, a: number): Vec3 => [s * (w + a), v + .11, t * (w - a)];
        b.tint('#626965').face('roof', [rib(r, y, -.13), rib(r, y, .13), rib(q, h, .13), rib(q, h, -.13)], [s * slope / 2, 1, t * slope / 2]);
      }
    }
    for (let i = -18; i <= 18; i++) {
      const x = i * .64;
      b.tint(trim).front('wall', x - .1, x + .1, 10.83, 11, s * 12.03, s);
      b.side('wall', s * 12.03, x - .1, x + .1, 10.83, 11, s);
    }
    for (const t of [-1, 1]) {
      b.tint(bronze).cylinder('metal', s * 11.66, 10.15, t * 11.66, .04, .62, 6);
      b.cylinder('metal', s * 11.66, 9.92, t * 11.66, .16, .28, 8);
    }
  }
  b.tint(slate).box('roof', -1.13, 1.13, 14.44, 15.05, -1.13, 1.13);
  b.tint(bronze).cylinder('metal', 0, 15, 0, .15, 4.53);
  for (let i = 0; i < 9; i++) b.cylinder('metal', 0, 15.45 + i * .39, 0, .59 - .021 * i, .145);
  b.cylinder('metal', 0, 19.2, 0, .37, .57);
  b.cylinder('metal', 0, 19.77, 0, .09, .56);
}

/** Local -Z faces out over the plaza. -X is the short side seen from Sanjō-dōri. */
function stationHouse(b: CityMeshBuilder, random: Random): void {
  b.tint(biscuit).box('floodlit', -9.45, 9.45, -.8, 10.8, -9.45, 9.45);
  b.tint(trim).box('wall', -9.72, 9.72, 8.86, 9.17, -9.72, 9.72, '');
  for (const s of [-1, 1] as const) {
    for (let i = -3; i <= 3; i++) {
      const x = i * 2.52;
      b.window = [random(), WINDOW_KIND.office];
      b.tint('#413732').front('glass', x - .91, x + .91, 9.2, 10.43, s * 9.49, s);
      b.side('glass', s * 9.49, x - .91, x + .91, 9.2, 10.43, s);
      b.tint(trim).front('wall', x - .095, x + .095, 9.2, 10.43, s * 9.52, s);
      b.side('wall', s * 9.52, x - .095, x + .095, 9.2, 10.43, s);
    }
    // Flat-roofed office wings, a deep sheltered walk and projecting entrance bays.
    const centre = s * 20.45;
    b.tint(biscuit).box('floodlit', centre - 11, centre + 11, -.8, 7.3, -6, 7.5);
    b.tint(trim).box('wall', centre - 11.3, centre + 11.3, 7.28, 7.65, -6.33, 7.8, '');
    b.tint(slate).box('roof', centre - 11, centre + 11, 3.46, 3.75, -9.15, -5.95, '');
    for (let i = 0; i < 8; i++) {
      const x = centre + (i - 3.5) * 2.68;
      b.window = [random(), WINDOW_KIND.home];
      b.tint(sash).front('glass', x - .71, x + .71, 4.39, 6.62, -6.05);
      b.tint(trim).front('wall', x - .89, x + .89, 4.2, 4.39, -6.09);
      b.window = [random(), WINDOW_KIND.hall];
      b.tint(sash).front('glass', x - 1.14, x + 1.14, .2, 3.2, -6.05);
      if (i % 2 === 0) b.tint(trim).box('stone', x - .19, x + .19, -.1, 3.46, -8.85, -8.47);
    }
    for (let i = -2; i <= 2; i++) {
      const z = i * 2.55 + .58;
      b.window = [random(), WINDOW_KIND.office];
      b.tint(sash).side('glass', s * 31.49, z - .72, z + .72, 4.39, 6.62, s);
      b.side('glass', s * 31.49, z - .72, z + .72, 1.04, 3.13, s);
    }
    const x = s * 10.6;
    b.tint(biscuit).box('wall', x - 3.3, x + 3.3, -.55, 7.9, -10.2, -5.45);
    b.tint(trim).box('wall', x - 3.47, x + 3.47, 7.78, 8.14, -10.45, -5.25, '');
    for (let i = -1; i <= 1; i++) {
      const u = x + i * 1.73;
      b.window = [random(), WINDOW_KIND.home];
      b.tint(sash).front('glass', u - .55, u + .55, .92, 3.14, -10.23);
      b.front('glass', u - .55, u + .55, 4.46, 6.72, -10.23);
      b.tint(trim).front('wall', u - .77, u + .77, 6.97, 7.54, -10.24);
    }
  }
  for (let i = -2; i <= 2; i++) {
    const x = i * 2.78;
    b.window = [random(), WINDOW_KIND.hall];
    b.tint(trim).front('wall', x - 1.22, x + 1.22, 4.4, 8.65, -9.51);
    b.tint(sash).front('glass', x - .96, x + .96, 4.64, 8.46, -9.56);
    b.front('glass', x - 1.29, x + 1.29, .16, 3.48, -9.52);
    b.tint(sash).front('metal', x - .07, x + .07, .16, 3.48, -9.57);
  }
  b.tint('#cfc9b8').box('stone', -14.05, 14.05, 0, .15, -14.2, -9.36);
  b.tint(sash).box('wall', -11, 11, 3.58, 3.91, -13.9, -9.38, '');
  b.tint('#ffe7ba').soffit(-10.88, 10.88, -13.8, -10.25, 3.55);
  for (const x of [-9.24, -5.55, 5.55, 9.24]) b.tint(trim).cylinder('stone', x, .15, -13.22, .25, 3.44);
  b.tint(slate).face('roof', [[-11, 3.91, -13.9], [11, 3.91, -13.9], [7.35, 4.55, -9.45], [-7.35, 4.55, -9.45]], [0, 1, -.14]);
  for (const s of [-1, 1]) b.face('roof', [[11 * s, 3.91, -13.9], [11 * s, 3.91, -9.45], [7.35 * s, 4.55, -9.45]], [s * .18, 1, 0]);
  const print = b.print;
  b.tint('#293742').box('metal', -13.8, -8.08, 8.14, 9.51, -10.17, -9.54, '');
  b.print = siteBoard('naraStation');
  b.tint('#fff7e8').front('sign', -13.7, -8.18, 8.19, 9.46, -10.21);
  b.tint('#293742').box('metal', -13.8, -13.38, 8.14, 9.51, -9.54, -3, '');
  b.print = siteBoard('naraStationEnglish');
  b.tint('#fff7e8').side('sign', -13.84, -9.56, -3.1, 8.19, 9.46, -1);
  b.print = print;
  hallRoof(b);
}

/** The square pool and low dark fence visible in the library's 1973 photograph. */
function fountain(b: CityMeshBuilder, x: number, z: number): void {
  b.tint('#a49c87').box('stone', x - 5, x + 5, .07, .31, z - 5, z + 5);
  b.tint('#618683').flat('water', x - 4.6, x + 4.6, z - 4.6, z + 4.6, .35);
  for (const s of [-1, 1]) {
    const a = x + s * 4.79, c = z + s * 4.79;
    b.tint('#393c37');
    for (let i = -10; i <= 10; i++) {
      const u = i * .48;
      b.front('metal', x + u - .04, x + u + .04, .31, 1.04, c, 1);
      b.side('metal', a, z + u - .04, z + u + .04, .31, 1.04, 1);
    }
    for (const y of [.48, .91]) {
      b.box('metal', x - 4.84, x + 4.84, y, y + .06, c - .04, c + .04);
      b.box('metal', a - .04, a + .04, y, y + .06, z - 4.84, z + 4.84);
    }
  }
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
    const u = x + 2.8 * i, v = z + 2.8 * j, h = !i && !j ? 1.55 : .9;
    b.tint('#938977').cylinder('stone', u, .34, v, .32, h * .37, 8);
    b.tint('#d4e2df').cylinder('water', u, .34 + h * .37, v, .15, h * .63, 6);
    for (let k = 0; k < 6; k++) {
      const rim = (a: number): Vec3 => [u + .69 * Math.cos(a * Math.PI / 3), .39, v + .69 * Math.sin(a * Math.PI / 3)];
      b.face('water', [[u, h + .34, v], rim(k + .11), rim(k + .89)], [0, 1, 0]);
    }
  }
}

/** Low service buildings at the south end where the cut-down station yard
 * meets the surrounding town. Width and window rhythm are scenic estimates. */
function southEnd(b: CityMeshBuilder, random: Random): void {
  for (const [from, to, high, front, colour] of [
    [17, 36, 6.9, -33, '#aa9786'], [36.1, 55, 7.7, -32.1, '#c1b49f'], [55.1, 75, 6.2, -37, '#978575'],
    [75.1, 94, 9.65, -37.8, '#a8a594'], [94.1, 117, 7.66, -37.2, '#b8a38c'],
  ] as const) {
    b.tint(colour).box('wall', -43.5, front, -.7, high, from, to);
    b.tint(slate).box('roof', -43.75, front + .4, high, high + .28, from, to, '');
    b.tint(sash).box('metal', front, front + .86, 2.72, 2.95, from + .5, to - .5, '');
    for (let z = from + 1.95; z < to - 1; z += 3.1) {
      for (let y = 1; y + 1.57 < high; y += 3.15) {
        b.window = [random(), WINDOW_KIND.home];
        b.tint('#43403a').side('glass', front + .045, z - .92, z + .92, y, y + 1.57, 1);
      }
    }
  }
}

function forecourt(b: CityMeshBuilder, random: Random): void {
  // The forecourt ends obliquely beneath the back of the station, short of the tracks.
  b.tint('#77746c').face('ground', [[-44, 0, 12], [44, 0, 44], [44, 0, 124], [-44, 0, 124]], [0, 1, 0]);
  b.side('stone', 44, 44, 124, -1, 0, 1);
  b.side('stone', -44, 12, 124, -1, 0, -1);
  b.front('stone', -44, 44, -1, 0, 124, 1);
  b.tint('#bcb4a4').box('stone', -13, 42.7, 0, .095, 63, 103);
  b.tint('#c7c0af').box('stone', 9, 42.7, 0, .095, 103, 117);
  b.box('stone', -13, 12, 0, .095, 52, 63);
  fountain(b, 27.5, 84);
  southEnd(b, random);
  // Trimmed beds flank the walk. Keep the centre open down to the entrance.
  for (const [x, z, tree] of [[38, 72, 1], [38, 95, 1], [38, 107, 0], [18, 79, 0], [18, 94, 1], [17, 107, 1], [-9, 91, 1]]) {
    b.tint('#ded3bb').box('stone', x - 1.4, x + 1.4, .09, .41, z - 4.5, z + 4.5);
    b.tint('#584b37').flat('ground', x - 1.24, x + 1.24, z - 4.34, z + 4.34, .425);
    for (let i = -2; i <= 2; i++) {
      if (tree && !i) {
        b.plant(FLORA_KIND.maple, x, .42, z, random() * 6.28, .64 + random() * .16, .26, .42, .12, x + z);
      } else b.plant(FLORA_KIND.bush, x, .42, z + i * 1.64, random() * 6.28, .94, .13, .29, .07, i + z);
    }
  }
  for (const [x, z] of [[39, 81], [39, 102], [12, 71], [12, 101], [-10, 70], [-10, 101]]) {
    b.tint('#cac4b3').cylinder('metal', x, .09, z, .094, 6.01, 7);
    b.box('metal', x - .06, x + .06, 5.99, 6.1, z - 1.34, z + 1.34);
    for (const c of [z - 1.24, z + 1.24]) {
      b.tint(sash).cylinder('metal', x, 5.86, c, .35, .14, 8);
      b.tint('#ffeec7').cylinder('lamp', x, 5.54, c, .23, .32, 8);
    }
  }
  // Taxi queue and narrow passenger shelters on the south side of the plaza.
  for (const x of [-20, -34]) {
    b.tint('#b5ae9c').box('stone', x - 1.83, x + 1.83, 0, .15, 67, 109);
    b.tint('#656c68').box('metal', x - 1.62, x + 1.62, 3.15, 3.45, 68, 108, '');
    b.tint('#ffe8ba').soffit(x - 1.5, x + 1.5, 68.15, 107.85, 3.13);
    for (let z = 70; z < 108; z += 6) b.tint('#6d6557').cylinder('metal', x, .15, z, .12, 3, 6);
    for (let i = 0; i < 4; i++) {
      const z = 76 + 6 * i;
      parkedCar(b, x + 3.44, z, new Color(i % 2 ? '#455f52' : '#303535'));
      b.tint('#f2e7c6').box('metal', x + 3.12, x + 3.76, 1.35, 1.61, z + 2, z + 2.28);
    }
  }
}

/** Lot +X points north to the road, +Z east towards the station-front intersection.
 * The platform and the hall follow the same skew as the JNR crossing at p60. */
export function naraStation(b: CityMeshBuilder, random: Random): void {
  const origin = b.world(new Vector3()), direction = b.world(new Vector3(0, 0, 1)).sub(origin);
  const yaw = Math.atan2(direction.x, direction.z);
  b.frame(origin.x, origin.y + .41, origin.z, yaw);
  forecourt(b, random);
  const mid = b.world(new Vector3(3, 0, 40));
  b.frame(mid.x, mid.y, mid.z, yaw + Math.PI - NARA_TRACK_SKEW);
  stationHouse(b, random);
  // Back of the concourse and ticket gates, visible from west of the tracks.
  for (let j = -10; j <= 10; j++) {
    const x = j * (Math.abs(j) > 3 ? 2.86 : 2.72), z = Math.abs(j) > 3 ? 7.55 : 9.51;
    b.window = [random(), WINDOW_KIND.office];
    b.tint(sash).front('glass', x - .83, x + .83, 4.48, 6.52, z, 1);
    b.window = [random(), WINDOW_KIND.hall];
    b.front('glass', x - 1.14, x + 1.14, Math.abs(j) > 3 ? 1.7 : .62, 3.37, z, 1);
    b.tint(trim).front('stone', x - 1.14, x + 1.14, 3.37, 3.62, z + .06, 1);
    if (Math.abs(j) <= 3) b.tint('#706355').box('metal', x - .26, x + .26, .61, 1.53, 9.65, 11.16);
  }
  b.tint('#898578').box('stone', -30, 37, -1, .61, 7.3, 20.25);
  b.tint('#e8e0c6').flat('stone', -30, 37, 19.59, 19.83, .63);
  b.tint('#656960').box('metal', -29, 36, 4.22, 4.54, 10.01, 19.52, '');
  for (let x = -27; x <= 34; x += 6) {
    b.tint('#665d50').box('metal', x - .11, x + .11, .61, 4.22, 14.35, 14.66);
    b.box('metal', x - .095, x + .095, 4.02, 4.22, 10.19, 19.35);
  }
  const print = b.print;
  for (const x of [-21, 21]) {
    for (const u of [x - 1.44, x + 1.44]) b.tint(sash).cylinder('metal', u, 3.53, 18.51, .052, .69, 6);
    b.tint('#30302b').box('metal', x - 2.03, x + 2.03, 2.41, 3.57, 18.44, 18.67, '');
    b.print = siteBoard('naraStation');
    b.tint('#edead7').front('sign', x - 1.96, x + 1.96, 2.47, 3.51, 18.71, 1);
  }
  b.print = print;
  b.frame(origin.x, origin.y, origin.z, yaw);
}
