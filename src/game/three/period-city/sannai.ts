import type { CityMeshBuilder, Vec3 } from './geometry';
import { kasugaLantern } from './kasuga-lantern';
import { poseAt, type PeriodCityLayout } from './layout';
import { paperLamp } from './town-eaves';

/** An interpretation of the shrine approaches on the Sannai hill above
 * the Daiya. Its opening and the breaks in the old bank share one station. */
export const SANNAI = 2032;

const lacquer = '#be4828', gilt = '#e4aa49', dark = '#39283a', tile = '#485e60';
const lanternStations = [1927, 1951, 1975, 1999, 2015, SANNAI, 2049, 2065, 2089, 2113, 2137,
  2185, 2209, 2233, 2317, 2341, 2365, 2389];

/** A copper roof with a pronounced kick at the corners. Both ends are
 * hipped, so the sloping end stays visible almost until the gate passes. */
function copperRoof(b: CityMeshBuilder): void {
  const point = (x: number, t: number, side: number, rise = 0): Vec3 => [
    x * (3.6 + 3.42 * t),
    8.42 - 3.86 * t + 1.42 * t * t + .71 * t * (x * side) ** 6 + rise,
    side * t * 3.42,
  ];
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const a = k / 6, c = (k + 1) / 6;
      const slope = (3.86 - 1.42 * (a + c)) / 3.42;
      const ny = 1 / Math.hypot(1, slope);
      for (let i = -8; i < 8; i++) {
        const x = i / 8, u = x + .125;
        b.tint(i % 2 ? tile : '#526f70').face('roof',
          [point(x, a, s), point(u, a, s), point(u, c, s), point(x, c, s)], [0, ny, s * slope * ny]);
        b.tint(tile).face('roof', a === 0
          ? [point(s, a, x), point(s, c, u), point(s, c, x)]
          : [point(s, a, x), point(s, a, u), point(s, c, u), point(s, c, x)], [s * slope * ny, ny, 0]);
      }
      for (const d of [-1, 1]) {
        // Raised seams along each hip.
        b.tint('#76918b').face('metal',
          [point(s, a, d, .13), point(.947 * s, a, d, -.02), point(.947 * s, c, d, -.02), point(s, c, d, .13)],
          [0, ny, d * slope * ny]);
        b.face('metal', [point(s, a, d, .13), point(s, a, d * .92), point(s, c, d * .92), point(s, c, d, .13)],
          [s * slope * ny, ny, 0]);
      }
    }
    for (let i = -8; i < 8; i++) {
      const x = i / 8, u = x + .125;
      const fascia = (h: number, low: number, color: string) => {
        b.tint(color).face('metal', [point(x, 1, s, h), point(u, 1, s, h), point(u, 1, s, low),
          point(x, 1, s, low)], [0, 0, s]);
        b.face('metal', [point(s, 1, x, h), point(s, 1, u, h), point(s, 1, u, low), point(s, 1, x, low)], [s, 0, 0]);
      };
      fascia(0, -.22, dark);
      fascia(-.22, -.31, gilt);
      fascia(-.31, -.48, lacquer);
      b.tint('#4a2530').face('metal', [point(x, 1, s, -.48), point(u, 1, s, -.48), [0, 5.5, 0]], [0, -1, 0]);
      b.face('metal', [point(s, 1, x, -.48), point(s, 1, u, -.48), [0, 5.5, 0]], [0, -1, 0]);
    }
    b.tint(dark).box('roof', s * 3.6 - .23, s * 3.6 + .23, 8.36, 9.09, -.36, .36);
    b.tint(gilt).box('metal', s * 3.6 - .16, s * 3.6 + .16, 9.08, 9.23, -.25, .25);
  }
  b.tint(tile).box('roof', -3.66, 3.66, 8.32, 8.84, -.24, .24);
}

function gate(b: CityMeshBuilder): void {
  // The first riser stands beyond the verge. The side courses carry the
  // flanking lanterns, and the top landing closes the slope below the sill.
  b.tint('#78706b').box('stone', -5.95, 5.95, -.67, 1.44, -2.58, 4);
  for (let j = 0; j < 9; j++) {
    const z = -6.72 + j * .46, h = .16 * (j + 1);
    b.tint('#958779').box('stone', -3.38, 3.38, -.52, h, z, z + .46, 'bk');
    b.tint('#bdb09b').box('wall', -3.4, 3.4, h - .046, h + .011, z - .027, z + .43, 'bk');
  }
  copperRoof(b);
  b.tint('#612d31').box('metal', -5.96, 5.96, 5.17, 5.62, -2.19, 2.19);
  // Pale rafter ends catch light under the eaves.
  for (let i = -13; i <= 13; i++) {
    const x = i * .46, bottom = 5.27 + .34 * (i / 13) ** 6;
    b.tint('#982e25').box('metal', x - .088, x + .088, bottom, bottom + .21, -3.09, 3.09);
    b.tint('#edc38d').front('metal', x - .074, x + .074, bottom + .028, bottom + .18, -3.1);
  }
  for (const s of [-1, 1]) {
    const x = 4.06 * s;
    b.tint('#9b8977').box('stone', x - .68, x + .68, -.54, 1.47, -5, -2.58);
    b.tint('#552632').box('metal', x - 1.22, x + 1.22, 1.44, 5.14, -.21, .21);
    for (let i = -4; i <= 4; i++) {
      const u = x + i * .262;
      b.tint(lacquer).box('metal', u - .068, u + .068, 1.45, 5.03, -.35, -.21, 'btk');
    }
    for (const y of [1.83, 4.31]) b.tint('#a43d2b').box('metal', x - 1.25, x + 1.25, y, y + .18, -.44, -.32);
    for (const px of [s * 2.68, s * 5.39]) for (const z of [-1.52, 1.52]) {
      b.tint('#b7a496').box('stone', px - .35, px + .35, 1.4, 1.74, z - .35, z + .35);
      b.tint(lacquer).cylinder('metal', px, 1.72, z, .243, 3.57, 10, false);
      b.tint(dark).cylinder('metal', px, 1.73, z, .26, .43, 10);
      b.tint(gilt).cylinder('metal', px, 2.17, z, .26, .071, 10);
      for (let j = 0; j < 3; j++) {
        const r = .32 + j * .14, h = 4.93 + j * .22;
        b.tint(j === 1 ? gilt : lacquer).box('metal', px - r, px + r, h, h + .22, z - r, z + r);
      }
    }
    b.tint(lacquer).box('metal', -6.23, 6.23, 4.7, 5.03, s * 1.52 - .16, s * 1.52 + .16);
    b.tint(lacquer).box('metal', s * 5.39 - .17, s * 5.39 + .17, 4.7, 5.03, -2.56, 2.56);
    b.tint('#72262a').box('metal', -6.45, 6.45, 5.35, 5.73, s * 2.39 - .15, s * 2.39 + .15);
    paperLamp(b, x, 5.35, -2.4, false, 1.63, true);
  }
  b.tint(gilt).box('metal', -1.09, 1.09, 4.49, 5.24, -1.93, -1.64);
  b.tint('#282231').front('metal', -1.03, 1.03, 4.55, 5.18, -1.94);
  // Three gilt blossom crests on the lintel.
  b.tint(gilt);
  for (const centre of [-.6, 0, .6]) for (let i = 0; i < 5; i++) {
    const petal = (r: number, offset: number): Vec3 => {
      const angle = i * Math.PI * .4 + offset;
      return [centre + r * Math.sin(angle), 4.865 + r * Math.cos(angle), -1.95];
    };
    b.face('metal', [petal(.02, 0), petal(.18, -.52), petal(.25, 0), petal(.18, .52)], [0, 0, -1]);
  }
}

/** The lanterns follow the grade independently of the level gateway. */
export function sannai(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number): void {
  for (const p of lanternStations) {
    if (p < from || p >= to || p > layout.course.length) continue;
    const a = poseAt(layout.course, p), r = a.width + (p === SANNAI ? 10.9 : 5.96);
    const x = a.x - Math.cos(a.heading) * r, z = a.z + Math.sin(a.heading) * r;
    // The steps angle toward traffic climbing out of town.
    const yaw = a.heading - Math.PI / 2 + (p === SANNAI ? .31 : 0);
    const y = layout.groundHeightAt(x, z) ?? a.y - .08;
    b.frame(x, y, z, yaw);
    if (p !== SANNAI) {
      kasugaLantern(b, .87 + .09 * Math.sin(p));
      continue;
    }
    gate(b);
    for (const s of [-1, 1]) {
      b.frame(x + s * 4.06 * Math.cos(yaw) - 4.02 * Math.sin(yaw), y + 1.47,
        z - s * 4.06 * Math.sin(yaw) - 4.02 * Math.cos(yaw), yaw);
      kasugaLantern(b, 1.21);
    }
  }
  b.frame(0, 0, 0, 0);
}
