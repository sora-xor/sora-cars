import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';
import { siteBoard } from './signs';
import { isRealPicture } from '../graphics';
import { lacquerCase, misoTub } from './aizu-trades';
import { paperLamp } from './town-eaves';

/** Two storehouses on the way out of Ōmachi. Dimensions are estimates. The site records and
 * the distinction between the original shops and later restorations are in aizu-wakamatsu-1986.md. */
function shopBoard(b: CityMeshBuilder, name: 'shirokiya' | 'mitsutaya', x: number, y: number, z: number, width: number) {
  const left = x - width / 2, right = x + width / 2;
  b.tint('#382922').box('metal', left, right, y, y + .84, z, z + .18, '');
  const old = b.print;
  b.print = siteBoard(name);
  b.tint('#f7ead2').front('sign', left + .05, right - .05, y + .05, y + .79, z - .02);
  b.print = old;
}

/** Shirokiya's 1914 plaster shop, with the lower exhibition storehouse to its west (+X). */
export function shirokiya(b: CityMeshBuilder, random: () => number): void {
  const plaster = '#d6c4b5', stone = '#ebddc9', trim = '#85554b', sash = '#59423b';
  b.tint('#dfdacf').box('wall', 2, 8, -.25, 6.2, 1.6, 14);
  b.gableEnds('wall', 2, 8, 1.6, 14, 6.2, 2.05);
  b.tint('#48474c').gableRoof('roof', 2, 8, 1.6, 14, 6.2, 2.05, .4);
  b.box('roof', 2, 8.2, 2.94, 3.18, .48, 1.66, '');
  for (const x of [3.6, 6.4]) {
    b.tint(sash).front('wall', x - .64, x + .64, 4.1, 5.38, 1.55);
    b.window = [random(), WINDOW_KIND.shop];
    b.tint('#564134').front('glass', x - 1.15, x + 1.15, .3, 2.86, 1.54);
    for (let i = -2; i <= 2; i++) b.tint(sash).front('wall', x + i * .46 - .04, x + i * .46 + .04, .3, 2.86, 1.49);
  }
  b.tint(plaster).box('wall', -8, 2.1, -.25, 11.22, 1, 14.4);
  b.tint('#514b4b').box('roof', -8.15, 2.25, 11.2, 11.46, .65, 14.55);
  for (const y of [0, 3.96, 7.45, 10.8]) {
    b.tint(stone).box('stone', -8.12, 2.22, y, y + .28, .57, 14.47);
    b.tint(trim).box('stone', -8.2, 2.3, y + .28, y + .39, .45, 14.52, '');
  }
  for (const x of [-7.72, -4.58, -1.42, 1.72]) {
    b.tint(stone).box('stone', x - .21, x + .21, .38, 10.8, .69, 1.02);
    for (const y of [3.66, 7.15, 10.5]) b.box('stone', x - .34, x + .34, y, y + .32, .53, 1.03, '');
  }
  for (const x of [-6.15, -3, .15]) {
    b.window = [random(), WINDOW_KIND.shop];
    b.tint('#654c38').front('glass', x - 1.27, x + 1.27, x === -3 ? .08 : .43, 3.28, .95);
    b.tint(sash).front('wall', x - .055, x + .055, .11, 3.28, .89);
    for (const y of [4.84, 8.26]) {
      b.tint(stone).box('stone', x - 1.06, x + 1.06, y - .16, y, .57, 1.03);
      b.tint(sash).front('wall', x - .85, x + .85, y, y + 1.99, .94);
      b.window = [random(), y < 8 ? WINDOW_KIND.lobby : WINDOW_KIND.dark];
      for (const dx of [-.39, .39]) b.tint('#3c3936').front('glass', x + dx - .34, x + dx + .34, y + .09, y + 1.88, .9);
      b.tint(sash).front('wall', x - .82, x + .82, y + 1.21, y + 1.29, .86);
      b.tint(stone).box('stone', x - .96, x + .96, y + 1.98, y + 2.12, .69, 1.01, '');
    }
  }
  // A shallow segmental pediment over the central bay.
  const arc = (i: number, radius: number): Vec3 =>
    [-3 + radius * Math.sin((i - 5) * .2), 10.36 + radius * Math.cos((i - 5) * .2), .39];
  for (let i = 0; i < 10; i++) {
    b.tint(stone).face('stone', [[-3, 10.36, .39], arc(i, 1.66), arc(i + 1, 1.66)], [0, 0, -1]);
    b.tint(trim).face('stone', [arc(i, 1.66), arc(i + 1, 1.66), arc(i + 1, 1.84), arc(i, 1.84)], [0, 0, -1]);
  }
  shopBoard(b, 'shirokiya', -3, 3.08, .28, 3.84);
  if (isRealPicture()) for (const x of [-6.15,.15]) lacquerCase(b,x);
}

/** Mitsutaya. A dark tiled shop canopy joins the two white miso storehouses. */
export function mitsutaya(b: CityMeshBuilder, random: () => number): void {
  const timber = '#463128', tile = '#404046';
  for (const centre of [-3.04, 3.04]) {
    const left = centre - 2.78, right = centre + 2.78, y = centre < 0 ? 6.5 : 6;
    b.tint('#e4ded0').box('wall', left, right, -.25, y, 1.84, 15.3);
    b.gableEnds('wall', left, right, 1.84, 15.3, y, 2.16);
    b.tint(tile).gableRoof('roof', left, right, 1.84, 15.3, y, 2.16, .24);
    for (const dx of [-1.25, 1.25]) {
      const x = centre + dx;
      b.tint(timber).box('wall', x - .66, x + .66, y - 2.09, y - .62, 1.71, 1.85);
      b.tint('#201e1c').front('wall', x - .54, x + .54, y - 1.95, y - .75, 1.67);
      for (let i = -2; i <= 2; i++) b.tint('#afa59a').front('stone', x + i * .2 - .033, x + i * .2 + .033, y - 1.95, y - .75, 1.61);
    }
  }
  b.tint(timber).box('wall', -6, 6, -.25, 3.04, 1.45, 2.04);
  b.tint(tile).box('roof', -6.3, 6.3, 2.9, 3.13, .14, 2.08, '');
  for (let i = -2; i <= 2; i++) {
    const x = i * 2.33;
    b.window = [random(), WINDOW_KIND.shop];
    b.tint('#754b32').front('glass', x - 1.06, x + 1.06, i ? .47 : .06, 2.62, 1.39);
    if (i) for (let j = -5; j <= 5; j++) b.tint(timber).front('wall', x + j * .19 - .037, x + j * .19 + .037, .47, 2.62, 1.33);
  }
  for (const x of [-5.86, -1.17, 1.17, 5.86]) b.tint(timber).box('wall', x - .09, x + .09, 0, 2.94, .41, .59);
  for (const x of [-.76, 0, .76]) b.tint('#252d42').box('wall', x - .36, x + .36, 1.62, 2.74, .62, .66, '');
  shopBoard(b, 'mitsutaya', 0, 3.13, .71, 2.78);
  if (isRealPicture()) for (const side of [-1,1]) {
    for (const x of [3.62,4.78]) misoTub(b,side*x);
    paperLamp(b,side*1.64,2.92,.57,true,1.29);
  }
}
