import { FLORA_KIND } from './flora';
import { PAPER_LIGHT, type CityMeshBuilder, type Vec3 } from './geometry';
import { CHION } from './kyoto-sites';
import { buildLandmark } from './landmarks';
import { hashInts, periodCityPlantingClear, seeded, type PeriodCityLayout } from './layout';
import { at, SIDEWALK, strip, UP, type Section } from './open-ground';
import { paperLamp } from './town-eaves';

const OAK = '#aa6037', CHESTNUT = '#663423', BRASS = '#e1ad64', TILE = '#5d5b6b';
type Lantern = (b: CityMeshBuilder, scale: number) => void;

/** Turn the tile courses up at each corner, with a band of reflected light
 * between the dark ceramic lip and the exposed ends of the rafters. */
function eaves(b: CityMeshBuilder, span: number, depth: number, y: number): void {
  for (const side of [-1, 1] as const) {
    const edge = (i: number, h: number, z = 0): Vec3 =>
      [i * span / 12, y + h + 1.03 * (i / 12) ** 8, 6 + side * (depth + z)];
    const normal: Vec3 = [0, 0, side];
    for (let i = -12; i < 12; i++) {
      const a = edge(i, 0, .86), c = edge(i + 1, 0, .86);
      const back = (p: Vec3): Vec3 => [.89 * p[0], y + 1.41, p[2] - side * 2.72];
      b.tint(TILE).face('roof', [a, c, back(c), back(a)], [0, .9, .44 * side]);
      const lip = (h: number) => [edge(i, h, .86), edge(i + 1, h, .86)] as const;
      const [l, r] = lip(-.29), [lo, ro] = lip(-.51);
      b.tint('#858094').face('roof', [a, c, r, l], normal);
      b.tint(OAK).face('floodlit', [l, r, ro, lo], normal);
      b.colour.setRGB(.31, .097, .023);
      b.face('lamp', [lo, ro, edge(i + 1, -.59, .86), edge(i, -.59, .86)], normal);
      b.tint(CHESTNUT).face('wall', [edge(i, -.59, .86), edge(i + 1, -.59, .86),
        edge(i + 1, -.59, -2), edge(i, -.59, -2)], [0, -1, 0]);
    }
    // Return the fascia around the corners, visible end-on down the avenue.
    const tip = (i: number, h: number): Vec3 =>
      [side * span, y + h + 1.03 * (i / 6) ** 8, 6 + (depth + .86) * i / 6];
    for (let i = -6; i < 6; i++) {
      const end: Vec3 = [side, 0, 0];
      const a = tip(i, 0), c = tip(i + 1, 0);
      const back = (p: Vec3): Vec3 => [p[0] - side * 1.86, y + 1.41, p[2]];
      b.tint(TILE).face('roof', [a, c, back(c), back(a)], [.59 * side, .81, 0]);
      b.tint('#858094').face('roof', [a, c, tip(i + 1, -.29), tip(i, -.29)], end);
      b.tint(OAK).face('floodlit', [tip(i, -.29), tip(i + 1, -.29), tip(i + 1, -.51), tip(i, -.51)], end);
      b.colour.setRGB(.31, .097, .023);
      b.face('lamp', [tip(i, -.51), tip(i + 1, -.51), tip(i + 1, -.59), tip(i, -.59)], end);
    }
  }
}

/** A Sanmon in the view up the Chion-in approach. Share the five-bay
 * structural frame with Nara, then add the open gallery, screens, bracket
 * clusters and lamps. The distance to the gate is compressed for this view. */
function sanmon(b: CityMeshBuilder): void {
  buildLandmark(b, 'nandaimon', seeded(1621));
  eaves(b, 17.5, 9.4, 12.66);
  eaves(b, 17, 9, 19.06);
  b.tint('#362e3b').box('roof', -9.24, 9.24, 25.25, 25.91, 5.62, 6.38);
  b.tint('#7f7a86').box('roof', -9.57, 9.57, 25.89, 26.13, 5.53, 6.47);
  for (const side of [-1, 1] as const) {
    const x = 9.16 * side;
    b.tint(TILE).box('roof', x - .41, x + .41, 25.41, 26.58, 5.35, 6.65);
    b.tint(BRASS).box('metal', x - .19, x + .19, 26.58, 26.89, 5.81, 6.19);
    // The stair wings are screened, leaving the three central passages open.
    const bay = side * 10.4;
    b.tint('#431e20').box('wall', bay - 2.14, bay + 2.14, 1, 10.25, .72, 10);
    for (let i = -4; i <= 4; i++) {
      const post = bay + i * .41;
      b.tint(OAK).box('floodlit', post - .105, post + .105, 1.55, 9.71, .48, .72, 'btk');
    }
    for (const y of [1.48, 3.4, 8.7]) b.tint(CHESTNUT).box('wall', bay - 2.32, bay + 2.32, y, y + .36, .23, .52);
    b.tint(CHESTNUT).box('wall', side * 13 - .33, side * 13 + .33, 9.94, 10.69, -2.52, 14.52, '');
    paperLamp(b, side * 13, 9.96, 3.28, false, 1.82);
    for (const z of [.6, 6, 11.4]) {
      b.tint(OAK).box('floodlit', side * 13 - 1.33, side * 13 + 1.33, 10.76, 11.42, z - .71, z + .71);
      b.tint(CHESTNUT).box('wall', side * 13 - 2.71, side * 13 + 2.71, 11.46, 12, z - .47, z + .47, '');
    }
  }
  b.tint(CHESTNUT).box('wall', -15.5, 15.5, 9.64, 10.64, -.37, .83, '');
  b.tint(OAK).box('floodlit', -16.37, 16.37, 11.45, 12.15, -2.27, -1.56, '');
  b.tint(BRASS).front('floodlit', -15.49, 15.49, 10.13, 10.34, -.4);
  for (let i = 0; i < 6; i++) {
    const x = i * 5.2 - 13;
    b.tint('#898174').box('stone', x - .86, x + .86, 1, 1.61, -.26, 1.46);
    b.tint(OAK).front('floodlit', x - .55, x + .55, 1.61, 9.64, .026);
    b.tint('#452533').box('metal', x - .6, x + .6, 1.61, 2.52, 0, 1.2);
    for (let j = 0; j < 3; j++) {
      const w = .78 + j * .36, z = -.71 - j * .55, y = 10.57 + j * .43;
      b.tint(j === 1 ? CHESTNUT : OAK).box('floodlit', x - w, x + w, y, y + .42, z, 1.27, '');
      b.tint(BRASS).front('metal', x - .22, x + .22, y, y + .41, z - .02);
    }
    if (i < 5) paperLamp(b, x + 2.6, 9.67, -.08, i === 0 || i === 4, i === 2 ? 3.18 : 2.3);
  }
  // Lit shōji under the upper roof, behind an open balustrade.
  b.tint(CHESTNUT).box('wall', -14.08, 14.08, 15.01, 15.43, -1.42, 12, '');
  b.tint('#452533').flat('wall', -17, 17, -3, 15, 18.98, -1);
  for (let i = -3; i <= 3; i++) {
    const x = i * 3.35;
    b.colour.setRGB(.67, .28, .065);
    b.paperLight(PAPER_LIGHT.shoji, () => {
      b.front('lamp', x - 1.33, x + 1.33, 15.52, 18.59, .88);
      b.side('lamp', -12.63, x * .42 + 5.41, x * .42 + 6.59, 15.52, 18.51, -1);
    });
    b.tint(CHESTNUT).box('wall', x - .08, x + .08, 15.48, 18.71, .67, .9, 'btk');
  }
  for (let i = -8; i <= 8; i++) {
    const x = i * 1.7;
    b.tint(OAK).box('metal', x - .09, x + .09, 15.43, 16.81, -1.31, -1.12);
    b.tint(BRASS).box('metal', x - .13, x + .13, 16.81, 17.03, -1.35, -1.07);
  }
  for (const y of [15.68, 16.47]) b.tint(OAK).box('floodlit', -14, 14, y, y + .17, -1.54, -1.28, '');
  for (let i = 0; i < 7; i++) {
    const z = .56 + i * 1.87;
    b.tint(OAK).box('metal', -13.69, -13.51, 15.43, 16.81, z - .09, z + .09);
    b.tint(BRASS).box('metal', -13.73, -13.47, 16.81, 17.03, z - .13, z + .13);
  }
  for (const y of [15.68, 16.47]) b.tint(OAK).box('floodlit', -13.9, -13.65, y, y + .17, -1.26, 12, '');
}

function approach(b: CityMeshBuilder, s: Section, lantern: Lantern): void {
  // A slight turn presents the front of the gate to the bend. Keep the
  // lantern pairs on the same frame as the splayed granite walk and stair.
  const [x, y, z] = at(s, 27, .14), yaw = Math.atan2(s.cx, s.cz) + .18;
  b.frame(x, y, z, yaw);
  b.tint('#928477').box('stone', -16, 16, -.49, 1.73, -.98, 13);
  // The plaster walls close the far edge of the garden between the two
  // groves. Continue the stone plinth beneath their short tiled roofs.
  for (const mid of [-30, 30]) {
    b.tint('#988274').box('stone', mid - 14, mid + 14, -.61, .85, 1.56, 2.94);
    b.tint('#dfc89d').box('tsuiji', mid - 14, mid + 14, .85, 3.7, 1.78, 2.72);
    b.gableEnds('tsuiji', mid - 14, mid + 14, 1.78, 2.72, 3.7, .36);
    b.tint(TILE).gableRoof('roof', mid - 14, mid + 14, 1.78, 2.72, 3.43, .63, .62);
    b.box('roof', mid - 14.34, mid + 14.34, 3.92, 4.24, 2.03, 2.47);
    b.tint(OAK).box('floodlit', mid - 14.2, mid + 14.2, 2.91, 3.1, 1.19, 3.31);
    for (let i = -3; i <= 3; i++) {
      const post = mid + i * 4;
      b.tint(CHESTNUT).box('wall', post - .13, post + .13, .83, 3.18, 1.53, 1.79, 'btk');
      if (i % 2) {
        b.tint('#4f342b').box('wall', post - .32, post + .32, 1.94, 2.94, 1.18, 1.68);
        b.colour.setRGB(.54, .21, .048);
        b.paperLight(PAPER_LIGHT.andon, () => b.front('lamp', post - .22, post + .22, 2.05, 2.83, 1.15));
      }
    }
  }
  const width = (d: number) => 6.9 + .1 * (d - 9);
  for (let i = 0; i < 10; i++) {
    const a = 9 + i * 1.43, c = a + 1.43;
    b.tint(i % 2 ? '#ccbfb4' : '#baa998').face('granite',
      [[-width(a), 0, -a], [width(a), 0, -a], [width(c), 0, -c], [-width(c), 0, -c]], UP);
  }
  b.tint('#938571').front('granite', -width(23.3), width(23.3), -.4, 0, -23.3);
  for (const side of [-1, 1]) {
    const a = side * width(23.3), c = side * width(9);
    b.face('granite', [[a, -.4, -23.3], [c, -.4, -9], [c, 0, -9], [a, 0, -23.3]], [side, 0, .1]);
  }
  for (let i = 0; i < 15; i++) {
    const d = -9 + i * 8 / 15, h = .18 * (1 + i);
    b.tint(i % 2 ? '#c6b7a3' : '#ada392').box('granite', -9.5, 9.5, -.41, h, d, d + 8 / 15, 'bk');
    b.colour.setRGB(.18, .104, .064);
    b.front('lamp', -8.2, 8.2, h - .055, h, d - .02);
  }
  b.frame(x, y + 1.7, z, yaw);
  sanmon(b);
  for (const side of [-1, 1]) for (const d of [10, 16, 22]) {
    const u = side * (width(d) + .86);
    b.frame(x + u * Math.cos(yaw) - d * Math.sin(yaw), y, z - u * Math.sin(yaw) - d * Math.cos(yaw), yaw);
    b.tint('#afa196').box('granite', -.93, .93, -.46, .24, -.93, .93);
    lantern(b, d === 22 ? 1.49 : 1.2);
  }
}

/** The bank between Yasaka and the Higashiōji shopfronts. Keep a broad
 * opening in the near crowns looking up the approach to the Sanmon. */
export function maruyama(b: CityMeshBuilder, layout: PeriodCityLayout, list: readonly Section[], lantern: Lantern): void {
  const summer = layout.course.storySummer;
  for (let i = 0; i + 1 < list.length; i++) {
    const a = list[i]!, c = list[i + 1]!, p = a.p;
    const court = p < 3556 || p >= CHION - 16 && p < CHION + 12;
    const fence = !court && p < 3756;
    b.colour.setRGB(2.35, 2.23, 2.06);
    strip(b, 'ground', a, c, () => SIDEWALK, -.05, () => 4.5, -.05, () => UP);
    if (!court) b.colour.setRGB(summer ? .48 : 1.06, 1.25, .42);
    strip(b, 'ground', a, c, () => 4.5, -.05, () => 44, -.05, () => UP);
    b.colour.setRGB(.37, .65, .23);
    strip(b, 'ground', a, c, () => 44, -.05, s => s.reach, 3.7, () => UP);
    if (fence) {
      const front = (s: Section): Vec3 => [-s.cx, 0, -s.cz];
      b.tint('#9b8874');
      strip(b, 'granite', a, c, () => 3.5, -.12, () => 3.5, .47, front);
      strip(b, 'granite', a, c, () => 3.5, .47, () => 4.23, .47, () => UP);
      b.tint(OAK);
      for (const h of [.74, 1.04]) {
        strip(b, 'floodlit', a, c, () => 3.73, h, () => 3.73, h + .12, front);
        strip(b, 'wall', a, c, () => 3.73, h + .12, () => 3.88, h + .12, () => UP);
      }
    }
    const yaw = Math.atan2(a.cx, a.cz), station = p / 4;
    const rng = seeded(hashInts(p, 1621));
    if (p === CHION) approach(b, a, lantern);
    if (fence || p === CHION - 16 || p === 3756) {
      b.frame(...at(a, 3.86, 0), yaw);
      b.tint('#b8ad9f').box('granite', -.21, .21, -.18, 1.38, -.24, .24);
      b.tint('#dec8ac').box('granite', -.25, .25, 1.38, 1.48, -.28, .28);
      if (station % 6 === 1 && fence) {
        b.frame(...at(a, 5.39, -.1), yaw);
        lantern(b, .92);
      } else if (fence) {
        for (const x of [1, 2.94]) b.plant(FLORA_KIND.bush, x, -.1, 1.43 + .72 * rng(), rng() * 6.28,
          1.01 + .86 * rng(), summer ? .1 : .27, .27, .043, Math.floor(rng() * 1000));
      }
    }
    const grove = (d: number, kind: number, scale: number) => {
      if (d + 4 > a.reach) return;
      const base = at(a, d, -.16 + Math.max(0, d - 44) * 3.75 / (a.reach - 44));
      if (!periodCityPlantingClear(layout, base[0], base[2], 3)) return;
      const red = kind === FLORA_KIND.maple && !summer, gold = .082 + rng() ** 2 * .47;
      b.frame(...base, yaw);
      b.plant(kind, 0, 0, 0, rng() * 6.28, scale, red ? 1.22 : .12, red ? gold :
        kind === FLORA_KIND.maple ? .46 : .32, red ? .027 : .062, Math.floor(rng() * 1000));
    };
    const clear = p > CHION - 64 && p < CHION + 20;
    if (!clear && p >= 3564 && station % 5 < 3)
      grove(8 + rng() * 7, station % 5 === 1 ? FLORA_KIND.pine : FLORA_KIND.maple, 1.08 + rng() * .78);
    if (Math.abs(p - CHION) >= 28 && station % 2)
      grove(Math.abs(p - CHION) < 48 ? 39 + rng() * 3 : 26 + rng() * 8, FLORA_KIND.maple, 1.4 + rng() * .93);
    if (station % 3 !== 2) grove(49 + rng() * 10, station % 3 ? FLORA_KIND.cedar : FLORA_KIND.maple,
      station % 3 ? .93 + rng() * .58 : 1.32 + rng() * .73);
    b.frame(0, 0, 0, 0);
  }
}
