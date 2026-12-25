import { Color } from 'three';
import { parkedCar } from './buildings';
import { type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { siteBoard } from './signs';

const TILE = '#904d38', BRONZE = '#584439', ALUMINIUM = '#bdb7a8';

/** Slim windows set back between cast aluminium ribs. Carry the same panel
 * around the corner onto the elevation facing the Imperial Theatre (-X). */
function panels(b: CityMeshBuilder, random: () => number, side: boolean) {
  const count = side ? 22 : 20;
  const point = (t: number, y: number, out: number): Vec3 => side ? [-19 - out, y, t + 2] : [t - 18, y, 1 - out];
  const normal: Vec3 = side ? [-1, 0, 0] : [0, 0, -1];
  for (let i = 0; i <= count; i++) {
    const t = i * 2.1;
    // Folded returns catch the sun at a glancing angle down Hibiya-dōri.
    for (const s of [-1, 1]) {
      const a = t + s * .38, c = t + s * .15;
      b.tint('#958c80').face('metal', [point(a, 9, .02), point(c, 9, .3), point(c, 30.6, .3), point(a, 30.6, .02)],
        side ? [-.635, 0, s * .773] : [s * .773, 0, -.635]);
    }
    b.tint(ALUMINIUM).face('metal', [point(t - .15, 9, .3), point(t + .15, 9, .3),
      point(t + .15, 30.6, .3), point(t - .15, 30.6, .3)], normal);
    if (i === count) continue;
    for (let row = 0; row < 6; row++) {
      const y = 9 + row * 3.6;
      b.window = [random(), row === 5 ? WINDOW_KIND.hall : WINDOW_KIND.office];
      b.tint('#40525b').face('glass', [point(t + .42, y + .56, .04), point(t + 1.68, y + .56, .04),
        point(t + 1.68, y + 3.14, .04), point(t + .42, y + 3.14, .04)], normal);
      b.tint(ALUMINIUM).face('metal', [point(t + .33, y + 3.18, .06), point(t + 1.77, y + 3.18, .06),
        point(t + 1.98, y + 3.6, .29), point(t + .12, y + 3.6, .29)], side ? [-.877, -.48, 0] : [0, -.48, -.877]);
    }
  }
}

/** A drop-off beside the south canopy. One private saloon and one of the
 * yellow taxis with the red waist stripe. Leave the centre clear for passing. */
function dropOff(b: CityMeshBuilder) {
  b.tint('#49494c').box('ground', -33.9, -25.33, -.33, .045, .25, 50);
  b.tint('#b1aba1').box('stone', -25.53, -25.31, -.3, .17, .25, 50);
  b.tint('#e3dece').flat('wall', -33.5, -33.36, .65, 49.5, .066);
  for (const z of [4, 7, 28, 31]) {
    b.tint(BRONZE).cylinder('metal', -24.7, .1, z, .105, .85, 8);
    b.tint('#c8a475').cylinder('metal', -24.7, .82, z, .11, .095, 8);
  }
  const x = -26.85;
  for (const taxi of [true, false]) {
    const z = taxi ? 4.55 : 14.9;
    b.tint('#232226').flat('ground', x - .79, x + .79, z + .11, z + 4.27, .064);
    parkedCar(b, x, z, new Color(taxi ? '#eacf55' : '#263044'));
    b.tint('#a4a4a2').box('metal', x - .87, x + .87, .39, .47, z - .06, z + .07);
    b.tint(taxi ? '#254736' : '#e6e2d4').front('metal', x - .18, x + .18, .49, .66, z);
    if (taxi) {
      b.tint('#b72c26').box('metal', x - .843, x + .843, .58, .71, z + .04, z + 4.36, 'bt');
      b.tint('#3f4143').box('metal', x - .32, x + .32, 1.35, 1.41, z + 1.95, z + 2.22);
      b.tint('#f3ebca').box('lamp', x - .27, x + .27, 1.41, 1.61, z + 1.98, z + 2.2);
    }
  }
}

/** Carriage entrance on the side street. The name board is an interpretation
 * of the historic name, separate from the pool of commercial signs. */
function entrance(b: CityMeshBuilder, random: () => number) {
  dropOff(b);
  b.tint('#a9a094').box('stone', -25.35, -18.6, -.35, .1, .25, 50);
  b.tint('#c2b9ac').box('stone', -24, -18.8, .1, .22, 8, 27);
  b.tint(BRONZE).box('metal', -19.24, -18.92, .21, 4.4, 9.6, 25.4);
  for (let i = 0; i < 10; i++) {
    const z = 9.85 + i * 1.54;
    b.window = [random(), WINDOW_KIND.lobby];
    b.tint('#624c39').side('glass', -19.28, z, z + 1.42, .32, 4.19, -1);
    if (i > 1 && i < 8) {
      b.tint('#c8a475').box('metal', -19.42, -19.23, .97, 1.89, z + .12, z + .18);
      b.box('metal', -19.35, -19.22, 2.82, 2.93, z, z + 1.42);
    }
  }
  b.tint(BRONZE).box('metal', -25.62, -18.9, 4.21, 4.94, 7.82, 27.18, '');
  b.tint('#c4a576').box('metal', -25.7, -18.91, 4.76, 4.89, 7.75, 27.25, '');
  b.tint('#ffddaf').soffit(-25.24, -19.34, 8.22, 26.78, 4.18);
  for (const z of [8.6, 26.4]) {
    b.tint('#b4a79a').cylinder('stone', -24.64, .1, z, .39, .51, 10);
    b.tint(BRONZE).cylinder('metal', -24.64, .61, z, .21, 3.6, 10);
  }
  const prev = b.print;
  b.print = siteBoard('tokyoKaikan');
  b.tint('#af8f63').box('metal', -25.83, -25.59, 4.09, 5.37, 15.1, 19.9, '');
  b.tint('#fff5dd').side('sign', -25.86, 15.2, 19.8, 4.16, 5.3, -1);
  b.tint('#af8f63').box('metal', -18.1, -13.3, 4.08, 5.38, .53, 1.01, '');
  b.tint('#fff5dd').front('sign', -18, -13.4, 4.16, 5.3, .49);
  b.print = prev;
}

/** Yoshiro Taniguchi's second Tokyo Kaikan (1971–2015). Two tiled floors,
 * six storeys of aluminium panels and four recessed upper floors. See the
 * route notes for the distinction between published facts and estimates. */
export function tokyoKaikan(b: CityMeshBuilder, random: () => number) {
  const pattern = b.pattern;
  b.pattern = WALL_PATTERN.tile;
  b.tint(TILE).box('wall', -19, 25, -.36, 9.12, 1, 49.2);
  b.tint('#4d413b').box('stone', -19.12, 25.12, -.42, .56, .87, 49.3);
  for (let i = 0; i < 10; i++) {
    const x = -17.83 + i * 4.2;
    for (const y of [.72, 5.49]) {
      const top = y < 1 ? 3.89 : 8.36;
      b.tint(BRONZE).box('metal', x, x + 3.86, y, top, .79, 1, 'bk');
      for (let j = 0; j < 3; j++) {
        const left = x + .1 + j * 1.24;
        b.window = [random(), WINDOW_KIND.lobby];
        b.tint('#5c4c42').front('glass', left, left + 1.18, y + .11, top - .1, .75);
      }
      b.tint('#b7a48e').box('stone', x - .12, x + 3.98, y - .12, y + .04, .58, 1.01);
    }
  }
  entrance(b, random);
  b.tint('#675d52').box('metal', -19, 25, 9.1, 30.8, 1, 49.2);
  panels(b, random, false);
  panels(b, random, true);
  for (const y of [8.77, 30.57]) b.tint(ALUMINIUM).box('metal', -19.47, 25.47, y, y + .43, .53, 49.59, '');
  b.tint(TILE).box('wall', -13, 24, 31, 46.4, 11, 48);
  for (let row = 0; row < 4; row++) {
    const y = 31.77 + row * 3.8;
    for (let i = 0; i < 14; i++) {
      const offset = 1.12 + i * 2.5;
      b.window = [random(), row === 1 ? WINDOW_KIND.dark : WINDOW_KIND.hall];
      b.tint('#374750').front('glass', offset - 13, offset - 10.78, y, y + 2.58, 10.93);
      b.side('glass', -13.07, offset + 11, offset + 13.22, y, y + 2.58, -1);
    }
  }
  b.tint('#796a61').box('roof', -13.36, 24.36, 46.32, 46.7, 10.64, 48.36);
  b.tint('#837569').box('wall', -3, 20, 46.7, 49.8, 24, 43);
  b.pattern = pattern;
}
