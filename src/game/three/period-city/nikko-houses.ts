import { FLORA_KIND } from './flora';
import { PAPER_LIGHT, type CityMeshBuilder } from './geometry';
import { hashInts, type PeriodLot } from './layout';
import { paintedFront, paintedQuad, paintedSide } from './painted-shops';
import { timberGable } from './town-eaves';

// Stained cedar, indigo boards, moss green, ochre and chalky plaster.
export const nikkoSiding = ['#895338', '#4e5265', '#606b56', '#c08249', '#e7d5b1', '#dad5cd', '#f0dfbd'];

const wood = '#482822', tile = '#354051';

/** A run of tiled eaves with joist ends under the edge. */
function eaves(b: CityMeshBuilder, a: number, c: number, y: number, depth: number): void {
  const pitch = .32, slope = Math.hypot(1, pitch);
  const count = Math.ceil((c - a) / 2.7), width = (c - a) / count;
  for (let i = 0; i < count; i++) {
    const x = c - width * i;
    paintedQuad(b, 'tile', [[x, y, -depth], [x - width, y, -depth], [x - width, y + depth * pitch, 0],
      [x, y + depth * pitch, 0]], [0, 1 / slope, -pitch / slope]);
  }
  b.tint(wood).box('metal', a, c, y - .15, y - .025, -depth + .048, 0, 'kt');
  b.tint(tile).box('roof', a - .035, c + .035, y - .07, y + .052, -depth - .044, -depth + .056, 'bk');
  b.tint('#ad6f53');
  const teeth = Math.ceil((c - a) / .46);
  for (let i = 0; i < teeth; i++) {
    const x = a + (i + .5) * (c - a) / teeth;
    b.front('metal', x - .051, x + .051, y - .136, y - .072, -depth);
  }
}

/** Upper road homes still show the gable before the front door. Preserve
 * the existing side adverts, kitchen windows and shutter boxes. */
export function nikkoEntry(b: CityMeshBuilder, lot: PeriodLot, h: number, rise: number, overhang: number, signs: boolean): void {
  const { width: w, side: s, depth: d } = lot, half = w / 2;
  const pick = hashInts(lot.seed, 2, 86) >>> 0;
  const trim = pick & 1 ? '#72422f' : '#382c2c';
  const open = (lot.realFlankGap?.[s < 0 ? 0 : 1] ?? 0) >= .95;
  if (open) {
    timberGable(b, lot, h, rise, overhang);
    const x = s * half;
    paintedSide(b, 'boards', x + .055 * s, .02, d - .22, .38, .71, s);
    for (const z of [.05, d * .5]) {
      if (signs && z > 1) continue;
      b.tint(wood).box('metal', Math.min(x, x + .11 * s), Math.max(x, x + .11 * s), .06, h,
        z - .075, z + .075, 'bt');
    }
    if (h > 4 && !signs) {
      const reach = s * (half + .41);
      b.tint(tile).box('roof', Math.min(x, reach), Math.max(x, reach), 2.82, 2.96, -.28, d - .04, '');
      paintedSide(b, 'timber', x + .05 * s, .12, d - .2, 2.6, 2.82, s);
    }
  }

  // Cedar uprights, and a three-leaf timber sash under a deep sunshade.
  const win = -w * .18, door = w * .27;
  for (const x of [-half + .08, half - .08, win - 1.22, win + 1.22]) {
    b.tint(trim).box('metal', x - .074, x + .074, .04, Math.abs(x) > half - .2 ? h - .15 : 2.48, -.174, .015, 'btk');
  }
  if (pick % 4 !== 0) {
    paintedFront(b, pick & 2 ? 'shoji' : 'curtain', win - 1.14, win + 1.14, .35, 2.2, -.074, .75);
    b.tint(wood);
    for (const dx of [-.38, .38]) b.box('metal', win + dx - .027, win + dx + .027, .35, 2.21, -.153, -.075, 'btk');
    b.box('metal', win - 1.16, win + 1.16, .89, .97, -.159, -.093, 'bk');
    paintedFront(b, 'boards', win - 1.14, win + 1.14, .35, .89, -.094);
  }
  eaves(b, win - 1.53, win + 1.53, 2.52, .69);
  if (h > 4) {
    b.tint(trim).box('metal', -half, half, 3.04, 3.19, -.17, 0, 'bk');
    // Shallow drying rails at sash height. Use the existing window
    // recesses on some rooms, a bamboo blind or lit paper screen on others.
    for (const side of [-1, 1]) {
      const x = side * w * .25, family = (pick >>> (side < 0 ? 3 : 6)) & 3;
      if (family === 1) {
        paintedFront(b, 'blind', x - .87, x + .87, 4.03, 4.97, -.13, .87);
        b.tint(wood).box('metal', x - .93, x + .93, 4, 4.07, -.18, -.115, 'bk');
      } else if (family > 1) {
        paintedFront(b, family === 2 ? 'shoji' : 'curtain', x - .84, x + .84, 3.75, 4.95, -.09, .67);
        b.tint(trim).box('metal', x - .035, x + .035, 3.75, 4.95, -.14, -.09, 'bkt');
      }
      if (side > 0 || family === 2) {
        b.tint(wood).box('metal', x - .99, x + .99, 4.06, 4.13, -.36, -.29, 'b');
        for (const edge of [-.94, .94]) b.box('metal', x + edge - .035, x + edge + .035, 3.63, 4.09, -.346, -.05, 'bk');
        for (let i = -4; i <= 4; i++) b.front('metal', x + .19 * i - .018, x + .19 * i + .018, 3.69, 4.07, -.338);
        b.box('metal', x - .99, x + .99, 3.63, 3.7, -.36, -.1, 'k');
      }
    }
  }

  // A low step and a porch lamp are already present on the house.
  b.tint(wood).box('metal', door - .75, door + .75, .17, 2.28, -.155, .015, 'bk');
  paintedFront(b, pick & 8 ? 'shoji' : 'slats', door - .63, door + .63, .56, 2.13, -.17, .81);
  paintedFront(b, 'boards', door - .63, door + .63, .21, .56, -.17);
  b.tint(trim);
  for (const dx of [-.45, -.225, 0, .225, .45])
    b.front('metal', door + dx - .028, door + dx + .028, .56, 2.13, -.19);
  b.tint('#bc9057').box('metal', door + .47, door + .515, .95, 1.32, -.236, -.17);
}

/** The gate and planting sit inside the garden wall, leaving the original
 * 1.4 m opening clear. Keep the opening, street poles and left carport free. */
export function nikkoFence(b: CityMeshBuilder, lot: PeriodLot, gate: number, z: number, summer: boolean): void {
  const half = lot.width / 2, pick = hashInts(lot.seed, 2, 87) >>> 0;
  for (const [a, c] of [[-half, gate - .7], [gate + .7, half]]) {
    b.tint(tile).box('roof', a, c, 1.2, 1.31, z - .159, z + .13);
    if (pick % 3) paintedFront(b, pick & 2 ? 'timber' : 'boards', a, c, .33, 1.18, z - .17, 1.35);
    const bays = Math.ceil((c - a) / 1.76);
    for (let i = 1; i < bays; i++) {
      const x = a + (c - a) * i / bays;
      b.tint(wood).front('metal', x - .055, x + .055, .04, 1.2, z - .186);
    }
  }
  for (const s of [-1, 1]) {
    const x = gate + .91 * s;
    b.tint('#675950').box('stone', x - .19, x + .19, -.15, 1.6, z - .21, z + .16);
    b.tint(tile).box('roof', x - .21, x + .21, 1.6, 1.72, z - .23, z + .18);
    if (s === lot.side) {
      // A nameplate and letter box on the approach post.
      b.tint('#ead8a6').front('metal', x - .133, x + .133, 1.35, 1.51, z - .22);
      b.tint(pick & 4 ? '#b43b25' : '#575759').box('metal', x - .17, x + .17, .82, 1.15, z - .28, z - .21, 'bk');
      b.tint('#241f26').front('metal', x - .135, x + .135, 1.035, 1.08, z - .286);
      if (pick % 4) {
        b.colour.setRGB(1.17, .54, .2);
        b.paperLight(PAPER_LIGHT.andon, () => b.box('lamp', x - .143, x + .143, 1.72, 2.08, z - .176, z + .11, 'bt'));
        b.tint(tile).box('roof', x - .194, x + .194, 2.08, 2.16, z - .21, z + .15);
      }
    }
  }
  if (lot.clearance < 5.15) return;
  const x = gate - 1.84;
  b.tint('#905137').box('wall', x - .57, x + .57, .02, 1.21, z + .02, z + .43);
  b.plant(FLORA_KIND.bush, x - .19, 1.15, z + .23, pick % 9, 1.14 + (pick % 3) * .21, .17, .36, .086, pick % 100);
  const bloom = !summer && pick % 3 !== 0;
  b.plant(FLORA_KIND.bush, x + .18, 1.26, z + .085, pick % 5, 1.06, bloom ? .98 : .22, .26, bloom ? .42 : .13, pick % 100 + 4);
}
