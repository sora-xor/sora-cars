import { cherryBough } from './boughs';
import { FLORA_KIND } from './flora';
import type { CityMeshBuilder } from './geometry';
import { hashInts, poseAt, seeded, type PeriodCityLayout } from './layout';
import { paintedFront, paintedQuad, paintedSide, type InnArt } from './painted-shops';
import { neonPrint, noboriIndex, printSlice, signPrint, verticalIndex, verticalWordSlice, vneonIndex } from './signs';
import { crossGable, paperLamp } from './town-eaves';

// The first houses are on piles. Leave the full sightline up the Daiya and
// open the right-hand street onto the water again at the bends.
const HAKONE = [-4, 13, 32, 48, 70, 90, 112, 129, 150, 169, 190, -13];
const NIKKO = [-4, 65, 88, 110, 137, 154, 177, 207];
const DINING: InnArt[] = ['tea', 'counter', 'dining', 'lounge', 'library', 'banquet'];
const PRIVATE: InnArt[] = ['shoji', 'curtain', 'slats', 'corner', 'curtain', 'blind'];
const BEAMS = '#492632', WOOD = '#8f4834', RIDGE = '#333041';

/** A tiled awning with a chamfered drip edge, gilded sill and rafter ends. */
function eaves(b: CityMeshBuilder, y: number, w: number, bays: number) {
  const end = w + .62, step = 2 * end / bays;
  for (let j = 0; j < bays; j++) {
    const x = -end + j * step;
    paintedQuad(b, 'tile', [[x + step,y,-1.62],[x,y,-1.62],[x,y+.52,0],[x + step,y+.52,0]], [0,.952,-.306], 1.54);
    for (let i = 0; i < 5; i++) {
      const tip = x + (i + .5) * step / 5;
      b.tint(WOOD).box('metal', tip - .07, tip + .07, y - .23, y - .08, -1.54, -1.04, 't');
    }
  }
  b.tint(RIDGE).box('metal', -end, end, y - .14, y, -1.63, -.04, 't');
  b.colour.setRGB(.23,.077,.012);
  b.front('lamp', -end, end, y - .12, y - .091, -1.64);
}

function galleries(b: CityMeshBuilder, y: number, w: number, bays: number, random: () => number, spring: boolean) {
  const room = (i: number): InnArt => {
    if (y === 0 && i === 1) return 'corner';
    const pool = (y === 0 || random() < .35) ? DINING : PRIVATE;
    return pool[Math.floor(random() * pool.length)]!;
  };
  const step = 2 * w / bays;
  const level = () => (y && random() < .29 ? .09 : .82 + .38 * random()) * (spring ? .94 : 1);
  b.tint(BEAMS).box('metal', -w - .29, w + .29, y + .08, y + .25, -1.21, 6, '');
  for (let i = 0; i < bays; i++) {
    const x = -w + step * i;
    paintedFront(b, room(i), x + .07, x + step - .07, y + .42, y + 2.79, -.05, level());
    b.tint(WOOD).box('metal', x - .071, x + .071, y + .25, y + 2.98, -.24, 0, 'bt');
    if (y === 0 && i === 1) {
      paintedFront(b, 'noren', x + .05, x + step - .05, y + 1.56, y + 2.7, -.44, 1.33);
      b.tint('#dda970').box('metal', x, x + step, y + 2.69, y + 2.75, -.48, -.42);
    } else if (y) {
      paintedFront(b, 'balustrade', x, x + step, y + .21, y + 1.15, -1.13, 1.24);
      b.box('metal', x - .075, x + .075, y + .21, y + 3.04, -1.19, -1.04, 'bt');
    }
  }
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 3; i++) {
      const z = i * 2;
      paintedSide(b, room(i + 2), side * (w + .05), z + .13, z + 1.91, y + .53, y + 2.79, side, level());
      b.tint(BEAMS).box('metal', side * w - .14, side * w + .14, y + .25, y + 3.09, z - .097, z + .13, 'bt');
    }
    paintedSide(b, 'boards', side * (w + .06), 0, 6, y + 2.8, y + 3.33, side, 1.5);
    if (y) for (let i = 0; i < 24; i++) {
      const z = i * .29 - .98;
      b.tint(WOOD).side('metal', (w + .29) * side, z, z + .074, y + .24, y + 1.14, side);
    }
    b.tint(BEAMS).side('metal', side * (w + .3), -1.14, 6, y + 1.13, y + 1.25, side);
    b.box('metal', side * w - .26, side * w + .26, y + 2.94, y + 3.1, -.98, 6, '');
  }
  if (y) b.tint(WOOD).box('metal', -w - .37, w + .37, y + 1.11, y + 1.24, -1.23, -1.05, '');
  eaves(b, y + 3.07, w, bays);
}

/** Double-sided enamel sign at right angles to the traffic. */
function blade(b: CityMeshBuilder, x: number, id: number, night: boolean) {
  const y = id % 2 ? 3.23 : 4.91, z = -2.97;
  const art = id % 3 ? 'ryokan' : 'onsen';
  b.tint(BEAMS).box('metal', x - .15, x + .15, y, y + 2.84, z, z + 1.46, '');
  for (const h of [y + .33, y + 2.53]) b.box('metal', x - .07, x + .07, h, h + .118, z + 1.34, 0);
  for (const s of [-1, 1] as const) {
    if (night && id % 3 === 1) {
      b.print = neonPrint('vneon', vneonIndex(id % 2 ? 'ホテル' : '喫茶'));
      b.colour.setRGB(1,.82,.84);
      b.side('neon', x + s * .16, z + .12, z + 1.34, y + .1, y + 2.74, s);
    } else paintedSide(b, art, x + s * .16, z + .12, z + 1.34, y + .1, y + 2.74, s, 1.2);
  }
  b.colour.setRGB(.65,.142,.028);
  b.front('lamp', x - .04, x + .04, y + .07, y + 2.77, z - .01);
}

/** Twin illuminated Kanji panels, standing on a rack above the corner
 * of the eaves. Reuse the street sign lettering cut at the type baseline. */
function roofSign(b: CityMeshBuilder, x: number, y: number, word: string) {
  const index = verticalIndex(word);
  const [low,high] = verticalWordSlice(index, 10);
  const source = signPrint('vertical',index);
  for (const z of [-1.06,1.06]) {
    b.tint('#473845').box('metal', x - .08, x + .08, y - .5, y + 1.63, z - .07, z + .07);
  }
  b.tint('#732849').box('metal', x - .16, x + .16, y + .76, y + 2.32, -1.57, 1.57, '');
  for (const side of [-1,1] as const) {
    b.colour.setRGB(.47,.014,.127);
    for (const h of [.79,2.24]) b.side('lamp', x + side * .19,-1.52,1.52, y + h,y + h + .054,side);
    b.colour.setRGB(1.12,.49,.91);
    for (const i of [0,1]) {
      b.print = printSlice(source, high - (i + 1) * (high - low) / 2, high - i * (high - low) / 2);
      const z = side * (i ? -.728 : .728);
      b.side('sign', x + side * .18, z - .72, z + .72, y + .86, y + 2.22, side);
    }
  }
  b.beacon(x - .21,y + 1.52,0,1.48,.062,.325,1.24);
}

export function gorgeInns(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number): void {
  if (!layout.street.riverside) return;
  const nikko = layout.street.riverside === 'nikko', saved = b.print;
  const row = nikko ? NIKKO : HAKONE;
  for (const [id,p] of row.entries()) {
    if (p < from || p >= to) continue;
    const a = poseAt(layout.course, p), random = seeded(hashInts(391, p));
    const setback = a.width + 4.72 + random() * .51;
    // A narrow bathhouse over the corner of the crossing closes the gap
    // between the bank and the first inn, seen from the starting grid.
    const corner = !nikko && p === -13;
    const bays = corner ? 3 : id === 0 ? 4 : 5 + Math.floor(random() * 2);
    const w = bays * 1.12, height = (nikko && id === 1) || id % 3 === 2 ? 6.8 : 10.2;
    b.frame(a.x - setback * Math.cos(a.heading), a.y, a.z + setback * Math.sin(a.heading), a.heading - Math.PI / 2);
    b.tint('#695263').box('stone', -w, w, -5.2, -.3, -1.03, 2.92);
    for (const x of [-w + .23, 0, w - .23]) b.box('stone', x - .28, x + .28, -7.6, .14, 5, 5.78);
    b.tint('#59463f').box('stone', -w - .2, w + .2, -.46, .15, -3.73, 6.3, '');
    b.tint('#815141').box('wall', -w, w, .14, height, 0, 6);
    for (let y = 0; y < height - .5; y += 3.4) galleries(b, y, w, bays, random, nikko);
    b.tint('#bc9676').gableEnds('wall', -w, w, 0, 6, height, 1.81);
    b.tint(RIDGE).gableRoof('roof', -w, w, 0, 6, height, 1.81, .81);
    b.box('metal', -w - .92, w + .92, height + 1.73, height + 1.97, 2.86, 3.14);
    if (id % 2 === 0) crossGable(b, .63, height - .47, -1.69, w * .59, 2.1);
    blade(b, corner ? w - .48 : -w + .57, id, !nikko);
    if (!nikko && [1, 3, 6, 9].includes(id)) roofSign(b, -w + .49, height, id % 2 ? '温泉' : '旅館');
    for (const x of [-w + .44, -w + 4.85, w - .51]) {
      paperLamp(b,x,2.87,-1.33, x > 0 || !nikko, corner ? 1.32 : .94, corner);
      b.wallLamp(x,2.32,-1.33,.87,p);
      b.beacon(x,2.32,-1.36,1.46,.18,.038,.51);
    }
    b.colour.setRGB(.27,.87,0);
    b.print = neonPrint('nobori', noboriIndex(['そば','酒','みやげ','甘味処','温泉'][id % 5]!));
    b.side('flag', w - .6, -2.47, -1.73, .51, 2.69, -1);
    b.tint(BEAMS).box('metal', w - .63, w - .56, .15, 2.77, -2.51, -2.45);
    // Trees and foliage are kept by the walks, clear of the eaves.
    b.tint('#726277').box('stone', w + .26, w + 2.21, -4.88, .31, -3.29, -1.74);
    b.tint('#48313a').flat('ground', w + .37, w + 2.1, -3.15, -1.89, .324);
    const tree = nikko && !layout.course.storySummer;
    const tint = tree ? [1.22,.64,.81] as const : [.78,.51,.09] as const;
    b.plant(tree ? FLORA_KIND.sakura : FLORA_KIND.maple, w + 1.24, .23, -2.55, p, tree ? 1.08 : .91, tint[0], tint[1], tint[2], p);
    if (tree) {
      const z = w + 1.24;
      b.frame(a.x + z * Math.sin(a.heading), a.y + .23, a.z + z * Math.cos(a.heading), a.heading);
      cherryBough(b, 2.55 - setback, -1, p);
    }
  }
  b.print = saved;
  b.frame(0,0,0,0);
}
