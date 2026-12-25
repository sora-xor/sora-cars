import { type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';

/**
 * FM Center at Hanzōmon, October 1985. The 11 storeys, glass corner, dark
 * crown and striped mast follow the photograph in 建設通信新聞, 27 June 1994
 * https://www.socon.co.jp/asset/pdf/kentsu_20_sd.pdf#page=12
 * L-shaped plan estimated from https://www.openstreetmap.org/way/68523634
 * Floor heights and mast dimensions are estimates. The station adopted the
 * TOKYO FM name in 1990, so leave the later rooftop lettering off.
 * https://tfm.co.jp/company/pdf/news000013.pdf
 */
const CAP = '#694d44', FRAME = '#334546', PALE = '#bdb5a2';
const FIRST = 4.7, PITCH = 3.82, TOP = FIRST + 10 * PITCH;

/** Reflective blue-green curtain wall. The joints continue unbroken across
 * the splayed corner. Opaque spandrels separate the studio windows. */
function curtain(b: CityMeshBuilder, random: () => number, x: number, z: number, endX: number, endZ: number, bays: number) {
  const dx = endX - x, dz = endZ - z, length = Math.hypot(dx, dz);
  const normal: Vec3 = [dz / length, 0, -dx / length];
  const panel = (left: number, right: number, low: number, high: number, colour: string, glass = false) => {
    const p = (t: number, y: number): Vec3 => [x + dx * t, y, z + dz * t];
    b.tint(colour).face(glass ? 'glass' : 'metal', [p(left, low), p(right, low), p(right, high), p(left, high)], normal);
  };
  const inset = .048 / length;
  panel(0, 1, TOP, TOP + 4.5, CAP);
  for (let i = 0; i < bays; i++) {
    const l = i / bays, r = (i + 1) / bays;
    panel(l, l + inset, FIRST, TOP, FRAME);
    panel(r - inset, r, FIRST, TOP, FRAME);
    for (let floor = 0; floor < 10; floor++) {
      const y = FIRST + floor * PITCH;
      panel(l + inset, r - inset, y, y + .94, '#537376');
      panel(l + inset, r - inset, y + .94, y + 1.05, FRAME);
      b.window = [random(), floor === 9 ? WINDOW_KIND.dark : WINDOW_KIND.office];
      panel(l + inset, r - inset, y + 1.05, y + PITCH - .14, '#5e878d', true);
      panel(l + inset, r - inset, y + PITCH - .14, y + PITCH, FRAME);
    }
  }
}

/** Rooftop service tower and the narrow mast visible above the glass. */
function aerial(b: CityMeshBuilder) {
  b.tint('#786b62').box('wall', -11.4, 4.6, 44, 49.3, 26, 36);
  b.tint('#a9957f').box('metal', -11.45, 4.65, 49.3, 49.56, 25.94, 36.06);
  for (let i = 0; i < 8; i++) {
    const y = 49.56 + i * 2.4;
    b.tint(i % 2 ? '#b54131' : '#ded9cd').cylinder('metal', -6, y, 30, i < 3 ? .64 : .16, 2.4, 8);
  }
  for (let i = 0; i < 8; i++) {
    const y = 50 + i * .84;
    b.tint('#713d32').cylinder('metal', -6, y, 30, .98, .22, 8);
  }
  b.colour.setRGB(3.8, .09, .05);
  b.cylinder('lamp', -6, 68.76, 30, .16, .32, 6);
  b.beacon(-6, 68.96, 30, 3.8, .09, .05, .45);
}

export function fmCenter(b: CityMeshBuilder, random: () => number) {
  // The rear half spans the full property. Its equipment core rises above
  // the wall of glass on the north flank facing the approaching cars.
  b.pattern = WALL_PATTERN.panels;
  b.tint('#675c55').box('wall', -14.9, 15, -.48, 44.6, 24, 42);
  b.tint('#75655a').box('wall', -15.6, -14.86, -.48, 47.65, 28.8, 38.8);
  b.tint('#403e3a').box('metal', -15.72, -15.59, 4.5, 46.9, 30.2, 30.9);
  b.tint(CAP).box('wall', 14.86, 15.2, 3.9, 46.5, 29, 42.1);
  b.pattern = WALL_PATTERN.plain;
  // The narrow front wing cantilevers out above the recessed lobby.
  b.tint(CAP).front('metal', -15, -1, 44.6, TOP + 4.5, 24, 1);
  curtain(b, random, -15, 24, -15, 5, 12);
  curtain(b, random, -15, 5, -11, 1, 3);
  curtain(b, random, -11, 1, -1, 1, 6);
  curtain(b, random, -1, 1, -1, 24, 14);
  for (const y of [FIRST, TOP + 4.5]) {
    const face: -1 | 1 = y === FIRST ? -1 : 1;
    b.tint(CAP).flat('metal', -15, -1, 5, 24, y, face);
    b.flat('metal', -11, -1, 1, 5, y, face);
    b.face('metal', [[-15, y, 5], [-11, y, 1], [-11, y, 5]], [0, face, 0]);
  }
  // A low entrance canopy and deep bronze surrounds below the blue grid.
  b.tint('#403934').box('wall', -13, -1.2, -.5, FIRST, 3.82, 24, 'btk');
  b.tint(PALE).box('wall', -10.98, 13.8, 3.18, FIRST - .01, .19, 5.9, '');
  b.tint('#766456').box('metal', -11, 13.85, 3.05, 3.2, .15, 5.96, '');
  for (const x of [-10.5, -4.65, 1.2, 7.05, 13.2])
    b.tint(PALE).box('wall', x - .3, x + .3, -.5, 3.12, .64, 1.24);
  for (let i = 0; i < 8; i++) {
    const x = -11.8 + i * 1.32;
    b.window = [random(), WINDOW_KIND.lobby];
    b.tint('#334748').front('glass', x, x + 1.24, .08, 3.05, 3.78);
    b.colour.setRGB(1.36, 1.02, .62);
    if (i) b.flat('lamp', x, x + 1.24, 2.41, 2.65, 3.04, -1);
  }
  b.tint('#a79b88').box('wall', 8.3, 14, -.5, 3.08, .34, 5.8);
  b.tint('#8e8274').box('stone', -12, 14.8, -.55, .12, .1, 7.5);
  aerial(b);
}
