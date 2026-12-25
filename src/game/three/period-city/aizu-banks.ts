import { type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';

/** The two former bank buildings at Ōmachi. Plan proportions and elevations
 * follow the Fukushima Architects' Association survey drawings linked from
 * aizu-wakamatsu-1986.md. South is the side street at the first site and
 * the front of the second. Neither building carries a bank trading sign. */
type Random = () => number;

const trim = '#e3daca', frame = '#443f39';

/** Steel sash above a stone sill. On the corner lot the doorway faces
 * along the cross street, on the -X side of the building. */
function windowBay(b: CityMeshBuilder, random: Random, centre: number, width: number,
  low: number, high: number, plane: number, side = false) {
  const pane = (key: 'metal' | 'glass' | 'stone', a: number, c: number, y: number, top: number, out: number) => {
    if (side) b.side(key, plane - out, centre + a, centre + c, y, top, -1);
    else b.front(key, centre + a, centre + c, y, top, plane - out);
  };
  const w = width / 2, mid = (low + high) / 2;
  b.tint(frame);
  pane('metal', -w - .06, w + .06, low - .06, high + .06, .04);
  b.window = [random(), WINDOW_KIND.office];
  b.tint('#554c44');
  pane('glass', -w, w, low, high, .07);
  b.tint(frame);
  pane('metal', -w, w, mid - .045, mid + .045, .1);
  b.tint(trim);
  pane('stone', -w - .14, w + .14, low - .18, low - .07, .1);
}

/** Former Kōriyama Commercial Bank. The three sash bays on Ōmachi
 * turn the corner into the taller portal on the south elevation. */
export function koriyamaBank(b: CityMeshBuilder, random: Random): void {
  b.pattern = WALL_PATTERN.brick;
  b.tint('#805646').box('wall', -4.6, 4.6, -.6, 10.23, .72, 11.44);
  b.pattern = WALL_PATTERN.plain;
  for (const [lo, hi, lip] of [[-.6, 1.28, .09], [8.44, 9.68, .06], [10.16, 10.38, .16]] as const) {
    b.tint(lo < 0 ? '#ae9d89' : trim).box('stone', -4.6 - lip, 4.6 + lip, lo, hi, .72 - lip, 11.44 + lip);
  }
  for (const x of [-2.7, 0, 2.7]) {
    windowBay(b, random, x, .98, 1.67, 3.66, .72);
    windowBay(b, random, x, .98, 6.22, 8.36, .72);
    b.tint(trim).box('stone', x - .57, x + .57, 3.73, 6, .56, .73);
    for (let i = -2; i <= 2; i++) b.tint('#a89781').front('stone', x + i * .16 - .028, x + i * .16 + .028, 4.47, 5.76, .53);
    b.tint(frame).front('metal', x - .48, x + .48, .08, .46, .59);
  }
  for (const z of [2.29, 9.87]) {
    windowBay(b, random, z, 1.06, 1.63, 3.63, -4.6, true);
    windowBay(b, random, z, 1.06, 6.22, 8.36, -4.6, true);
    b.tint(trim).side('stone', -4.67, z - .57, z + .57, 3.71, 6, -1);
  }
  b.tint(trim).box('stone', -4.8, -4.59, .04, 10.56, 3.7, 8.46);
  for (const z of [4.18, 7.98]) b.box('stone', -5.1, -4.77, .04, 10.54, z - .44, z + .44);
  for (const z of [5.46, 6.7]) windowBay(b, random, z, .88, 6.28, 8.57, -4.8, true);
  for (let i = 0; i < 4; i++) b.tint('#a99f91').box('stone', -6.14 + .31 * i, -4.76, -.45, .16 * (i + 1), 5, 7.16);
  b.window = [random(), WINDOW_KIND.lobby];
  b.tint('#674a3b').side('glass', -4.87, 5.14, 7.02, .64, 3.37, -1);
  b.tint(frame).side('metal', -4.91, 6.04, 6.12, .64, 3.37, -1);
  b.tint(trim).box('stone', -5.62, -4.74, 3.37, 3.62, 4.91, 7.25, '');
}

/** A pair of Ionic volutes on a stone capital. */
function capital(b: CityMeshBuilder, x: number) {
  b.tint(trim).box('stone', x - .57, x + .57, 8.68, 9.02, .32, 1.49, '');
  for (const sign of [-1, 1]) {
    const point = (angle: number, radius: number): Vec3 =>
      [x + sign * (.37 + radius * Math.cos(angle)), 8.71 + radius * Math.sin(angle), .28];
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * i / 6, c = Math.PI * (i + 1) / 6;
      b.tint('#af9f86').face('stone', [point(0, 0), point(a, .22), point(c, .22)], [0, 0, -1]);
      const spiral = (k: number): Vec3 => [x + sign * (.37 + (.21 - k * .013) * Math.cos(k * .64)),
        8.71 + (.21 - k * .013) * Math.sin(k * .64), .26];
      const [ax, ay] = spiral(i), [cx, cy] = spiral(i + 1);
      const length = Math.hypot(cx - ax, cy - ay), u = (cy - ay) * .026 / length, v = (ax - cx) * .026 / length;
      b.tint(trim).face('stone', [[ax + u, ay + v, .26], [cx + u, cy + v, .26],
        [cx - u, cy - v, .26], [ax - u, ay - v, .26]], [0, 0, -1]);
    }
  }
}

/** 1927 former Hashimoto bank building, Takiya offices by 1980.
 * Reserve the narrow gap up to Shirokiya, keeping the six columns centred at 1037 m. */
export function takiyaOffice(b: CityMeshBuilder, random: Random): void {
  const centre = -3;
  b.pattern = WALL_PATTERN.plain;
  b.tint('#cbbfa9').box('wall', centre - 6.2, centre + 6.2, -.7, 10.17, 1.62, 15.55);
  for (const [y, height, width] of [[-.7, 1.14, 6.32], [9, .34, 6.42], [9.34, .76, 6.5], [10.1, .22, 6.65]] as const) {
    b.tint(y < 0 ? '#aaa193' : trim).box('stone', centre - width, centre + width, y, y + height, .18, 15.78, '');
  }
  for (let i = 0; i < 6; i++) {
    const x = centre + (i - 2.5) * 2.22;
    b.tint('#c0b7a5').box('stone', x - .55, x + .55, .43, .66, .34, 1.47);
    b.tint('#ddd2ba').cylinder('stone', x, .64, .91, .39, 8.13, 12);
    capital(b, x);
  }
  for (let i = -2; i <= 2; i++) {
    const x = centre + i * 2.22;
    windowBay(b, random, x, i ? .91 : 1.18, 6.72, 8.64, 1.62);
    b.tint(trim).box('stone', x - .61, x + .61, 3.95, 6.51, 1.45, 1.65);
    b.tint('#b6a993').front('stone', x - .44, x + .44, 4.11, 6.33, 1.42);
    if (!i) continue;
    windowBay(b, random, x, .94, 1.08, 3.82, 1.62);
    for (let k = -2; k <= 2; k++) b.tint(frame).front('metal', x + k * .17 - .02, x + k * .17 + .02, 1.08, 3.82, 1.48);
  }
  for (const z of [3.25, 6.72, 10.62]) {
    windowBay(b, random, z, .97, 1.08, 3.82, centre - 6.2, true);
    windowBay(b, random, z, .97, 6.72, 8.64, centre - 6.2, true);
  }
  b.tint('#7b4332').box('metal', centre - .84, centre + .84, .43, 3.21, 1.41, 1.66);
  b.window = [random(), WINDOW_KIND.lobby];
  for (const s of [-1, 1]) {
    const x = centre + s * .39;
    b.tint('#54423b').front('glass', x - .33, x + .33, .68, 3.02, 1.37);
  }
  b.tint(trim).box('stone', centre - 1, centre + 1, 3.21, 3.36, .54, 1.65, '');
  b.tint('#a99f91').box('stone', centre - 1, centre + 1, -.45, .22, .03, .44);
}
