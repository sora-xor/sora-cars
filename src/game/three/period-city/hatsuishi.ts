import { Color } from 'three';
import { parkedCar } from './buildings';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { poseAt, seeded, type PeriodCityCourse, type PeriodCityLayout, type PeriodSide } from './layout';
import { flowerBox } from './mountain-shops';
import { shopPools } from './shop-light';
import { shopTileIndex, shopTilePrint } from './shop-tiles';
import { signPrint, siteBoard, verticalIndex } from './signs';
import { face } from './valley-bank';

const WOOD = '#583326', EAVE = '#383637', SIDES = [-1, 1] as const;
const YUZAWAYA = 1253, MITSUYAMA = 1486;

/** Set a level floor behind a sloping pavement. Local +X points back down
 * the street for the two confectioners, up the street for the car park. */
function frontage(b: CityMeshBuilder, course: PeriodCityCourse, p: number, side: PeriodSide, setback: number, floor: number) {
  const at = poseAt(course, p), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const origin = side * (at.width + setback);
  b.frame(at.x + c * origin, at.y + floor, at.z - s * origin, at.heading + side * Math.PI / 2);
  return (x: number, offset: number, lift: number): Vec3 => {
    const point = poseAt(course, p - side * x), d = side * (point.width + offset);
    const dx = point.x + Math.cos(point.heading) * d - at.x, dz = point.z - Math.sin(point.heading) * d - at.z;
    return [-side * (dx * s + dz * c), point.y - at.y + lift - floor, side * (dx * c - dz * s - origin)];
  };
}

/** A recessed doorway between two counters. Shelves of small wrapped
 * yōkan bars and cedar steamers sit behind the sliding glass panels. */
function sweetShop(b: CityMeshBuilder, course: PeriodCityCourse, p: number, w: number, buns: boolean) {
  const edge = frontage(b, course, p, 1, 3.72, .42);
  const random = seeded(p), timber = buns ? WOOD : '#6e442a';
  b.tint('#867d74').box('stone', -w, w, -1.2, 0, -.42, 11);
  b.tint(timber).box('wall', -w, w, 0, 3.11, 1.28, 11);
  for (const side of SIDES) {
    const x = side * (w - .17);
    b.tint(timber).box('wall', x - .17, x + .17, 0, 3.1, -.08, 1.34);
  }
  for (let bay = -1; bay <= 1; bay++) {
    const left = bay === -1 ? -w + .33 : bay === 0 ? -1.1 : 1.1;
    const right = bay === 1 ? w - .33 : bay === 0 ? 1.1 : -1.1;
    const centre = (left + right) / 2;
    b.print = shopTilePrint(shopTileIndex(buns ? 'buns' : 'wagashi'), bay === 0 ? .55 : 1, .5, bay === -1);
    b.colour.setRGB(.12 + random() * .55, .95, buns ? .55 : .27);
    b.front('shop', left, right, 0, 2.92, 1.24);
    b.tint(timber).front('wall', left, right, 2.19, 2.29, -.085);
    if (bay) {
      b.tint('#693727').box('wall', left, right, 0, .68, .17, 1.27);
      b.tint('#b48758').box('wall', left, right, .67, .73, .12, 1.27);
      b.box('wall', left, right, 1.12, 1.17, .22, 1.27, '');
      if (buns) {
        for (let tier = 0; tier < 3; tier++) {
          const y = 1.17 + tier * .16;
          b.tint('#d69d5d').cylinder('wall', centre, y, .69, .4, .16);
          b.tint('#8e5838').cylinder('metal', centre, y + .107, .69, .404, .025);
        }
      }
      for (let i = 0; i < 6; i++) {
        const pos = centre + (i - 2.5) * .34;
        b.tint(['#dacfb3', '#86412f', '#d9b371', '#466452'][i % 4]!)
          .box('wall', pos - .153, pos + .153, .74, .93, .31, .78);
        b.tint('#fff1d6').front('wall', pos - .038, pos + .038, .74, .93, .30);
      }
    }
    for (let i = 0; i < 4; i++) {
      const x = left + (right - left) / 4 * i;
      b.tint(timber).box('wall', x - .036, x + .036, 0, 2.9, -.09, .04, 'bt');
    }
    b.wallLamp(centre, 2.69, -.56, .88, p - centre);
    // Join the higher step to the sloped pavement individually at each bay.
    const a = edge(left, 2.36, .174), d = edge(right, 2.36, .174);
    face(b.tint('#aba499'), 'stone', [a, d, [right, 0, -.41], [left, 0, -.41]]);
    if (shopPools.value) {
      b.colour.setRGB(.33, .74, 2.35);
      b.print = [0, 0, 1, 1];
      face(b, 'pool', [edge(left, 2.36, .195), edge(right, 2.36, .195), edge(right, .5, .195), edge(left, .5, .195)]);
    }
  }
  b.tint(timber).box('wall', -w, w, 2.81, 3.23, -.96, 1.4);
  b.colour.setRGB(.98, .74, .45);
  b.soffit(-w + .2, w - .2, -.91, 1.16, 2.79);
}

/** Green fabric on either side of the old shop and the taller, seven-character
 * inscription on the other building. Read one full-width glyph at a time from
 * the 256 x 64 Mincho fascia, retaining its upright orientation. */
function inscription(b: CityMeshBuilder, name: 'sakeManju' | 'mitsuyama', x: number, top: number, size: number, z: number) {
  const [u, v, right, upper] = siteBoard(name);
  const count = name === 'mitsuyama' ? 7 : 3;
  const step = Math.min(45, 238 / count) * (right - u) / 255;
  const start = (right + u - count * step) / 2;
  for (let i = 0; i < count; i++) {
    b.print = [start + step * i, v, start + step * (i + 1), upper];
    b.tint(name === 'mitsuyama' ? '#dfc7ad' : '#f6dcac')
      .front('sign', x - size / 2, x + size / 2, top - (i + 1) * size, top - i * size, z);
  }
}

/** Along the narrow passages, sliding sashes sit between the uprights.
 * The rainwater pipes wrap around the end of the projecting eaves. */
function flank(b: CityMeshBuilder, width: number, top: number, tiled: boolean) {
  const count = tiled ? 2 : 1, timber = tiled ? '#633b2e' : WOOD;
  for (const s of SIDES) {
    const u = s * (width + .04);
    b.tint('#483937').cylinder('metal', s * (width + .14), -.24, .12, .061, top + .33, 6);
    for (let j = 0; j < count; j++) {
      const y = 3.86 + j * 3.05;
      for (const z of [1.06, 4.32, 7.69]) {
        b.tint(timber).side('wall', u, z, z + 1.88, y, y + 1.78, s);
        b.window = [(z + j * .32) % 1, j ? WINDOW_KIND.dark : WINDOW_KIND.home];
        b.tint('#d9ae8b').side('glass', u + s * .03, z + .09, z + 1.79, y + .09, y + 1.68, s);
        b.tint(timber).side('wall', u + s * .07, z + .88, z + .96, y + .05, y + 1.72, s);
        b.side('wall', u + s * .07, z + .03, z + 1.82, y + 1.19, y + 1.28, s);
        b.tint(tiled ? '#b8946e' : timber).box('wall', u - .16, u + .16, y - .07, y + .06, z - .08, z + 1.96, '');
      }
    }
    if (!tiled) {
      b.tint(timber).side('wall', u, 0, 11, 3.16, 3.32, s);
      b.side('wall', u, 0, 11, 6.02, 6.21, s);
      for (const z of [.24, 3.46, 6.96, 10.58]) b.side('wall', u + .02 * s, z, z + .15, .02, 6.16, s);
      for (let i = 0; i < 14; i++) b.side('wall', u + .03 * s, 4.27 + i * .17, 4.35 + i * .17, 6.46, 7.2, s);
    }
  }
}

/** The wooden shop before the 2021 rebuild. The adjoining stone kura is
 * still a storehouse, with a shuttered opening and a delivery yard. */
function yuzawaya(b: CityMeshBuilder, course: PeriodCityCourse, summer: boolean) {
  const w = 5.28;
  sweetShop(b, course, YUZAWAYA, w, true);
  b.tint('#dcc7a3').box('wall', -w, w, 3.15, 6.22, 0, 11);
  b.gableEnds('wall', -w, w, 0, 11, 6.22, 2.07);
  flank(b, w, 6.2, false);
  b.tint(EAVE).gableRoof('roof', -w, w, 0, 11, 6.22, 2.07, .64);
  b.box('roof', -5.78, 5.78, 8.23, 8.47, 5.35, 5.65, '');
  face(b, 'roof', [[-5.6, 3.24, -1.23], [5.6, 3.24, -1.23], [5.6, 3.65, .03], [-5.6, 3.65, .03]]);
  b.tint(WOOD).box('wall', -5.56, 5.56, 3.13, 3.25, -1.23, 0, '');
  b.box('wall', -5.55, 5.55, 5.99, 6.2, -.61, .05, '');
  for (let i = -2; i <= 2; i++) {
    const x = i * 2;
    b.window = [.13 * (i + 3), WINDOW_KIND.home];
    b.tint(WOOD).front('wall', x - 1, x + 1, 3.75, 5.85, -.045);
    b.tint('#dcbe83').front('glass', x - .91, x + .91, 3.84, 5.69, -.082);
    b.tint(WOOD).box('wall', x - 1.07, x - .95, 3.53, 6.18, -.22, -.01);
    for (let j = -4; j <= 4; j++) b.front('wall', x + .2 * j - .027, x + .2 * j + .027, 3.77, 5.8, -.133);
    b.front('wall', x - 1, x + 1, 5.19, 5.28, -.153);
  }
  b.tint('#4a2819').box('wall', -1.71, 1.71, 2.72, 3.55, -1.33, -1.18, '');
  b.print = siteBoard('yuzawaya');
  b.tint('#ffd38b').front('sign', -1.57, 1.57, 2.77, 3.5, -1.345);
  for (const side of SIDES) {
    const x = side * 3.93;
    b.tint('#918155').cylinder('metal', x + .31, 0, -.39, .034, 2.74, 6);
    b.tint('#2b5533').box('wall', x - .3, x + .3, .44, 2.64, -.42, -.36, '');
    inscription(b, 'sakeManju', x, 2.43, .58, -.44);
    b.tint('#8c281b').box('wall', x - .89, x + .89, .32, .41, -.63, -.12, '');
    for (const offset of [-.68, .68]) b.tint(WOOD).box('wall', x + offset - .07, x + offset + .07, -.18, .32, -.6, -.17);
  }
  // A pair of fireproof shutters folded back against the stonework.
  b.tint('#a29b84').box('stone', 5.94, 10.94, -1.24, 6.13, 6, 14.7);
  b.gableEnds('wall', 5.94, 10.94, 6, 14.7, 6.13, 1.68);
  b.tint(EAVE).gableRoof('roof', 5.94, 10.94, 6, 14.7, 6.13, 1.68, .4);
  b.tint('#3c342c').front('wall', 7.02, 9.9, -.34, 2.67, 5.94);
  for (let i = 0; i <= 10; i++) b.tint('#654835').front('wall', 7.06 + .27 * i, 7.22 + .27 * i, -.33, 2.61, 5.91);
  b.tint('#604835').box('wall', 6.66, 10.26, 2.67, 2.85, 5.48, 6.06, '');
  b.tint('#ffdd94').box('lamp', 8.22, 8.71, 2.49, 2.65, 5.52, 5.81, '');
  b.wallLamp(8.46, 2.5, 5.42, .75, YUZAWAYA - 8.46);
  b.tint('#3c342c').front('wall', 7.74, 9.14, 3.94, 5.31, 5.94);
  for (let i = 0; i < 6; i++) b.tint('#77695a').front('wall', 7.84 + .21 * i, 7.91 + .21 * i, 3.95, 5.33, 5.88);
  for (const side of SIDES) {
    const x = 8.44 + side * 1.18;
    b.tint('#ccc1a8').box('stone', x - .39, x + .39, 3.86, 5.4, 5.74, 6.01);
    b.tint('#383730').front('metal', x - .36, x + .36, 4.51, 4.6, 5.715);
  }
  b.tint('#898475').box('ground', 5.46, 11.16, -1.12, -.36, -.52, 5.98);
  flowerBox(b, 6.44, -.36, .36, !summer, 217);
  b.tint('#81513d').box('wall', -11.18, -5.8, -1, 1.62, -.15, .18);
  for (let j = 0; j < 7; j++) b.tint(WOOD).box('wall', -11.16 + j * .86, -11.04 + j * .86, -.45, 1.58, -.19, .04);
  b.tint(EAVE).box('roof', -11.31, -5.78, 1.56, 1.73, -.25, .28, '');
  b.tint('#7c746b').box('wall', -10.94, -6.11, -1.13, 4.7, 3.2, 12.28);
  b.window = [.08, WINDOW_KIND.home];
  b.tint('#efd8a9').front('glass', -10.25, -6.81, 2.36, 3.93, 3.15);
  for (let i = 0; i <= 4; i++) b.tint(WOOD).front('wall', -10.29 + i * .86, -10.2 + i * .86, 2.3, 4, 3.1);
  b.tint(EAVE).gableRoof('roof', -10.94, -6.11, 3.2, 12.28, 4.7, 1.9, .45);
  b.tint('#a4957d').gableEnds('wall', -10.94, -6.11, 3.2, 12.28, 4.7, 1.9);
}

/** The yōkan shop is a three-storey early Shōwa timber building, faced
 * with russet tiles. The two window stacks flank the name down its centre. */
function mitsuyama(b: CityMeshBuilder, course: PeriodCityCourse) {
  const w = 4.32, brown = '#916344', stone = '#ceb393';
  sweetShop(b, course, MITSUYAMA, w, false);
  b.pattern = WALL_PATTERN.tile;
  b.tint(brown).box('wall', -w, w, 3.16, 10, 0, 11);
  b.pattern = WALL_PATTERN.plain;
  flank(b, w, 10, true);
  b.tint('#664e38').box('stone', -4.41, 4.41, 3.18, 3.49, -1.02, .08, '');
  b.tint(stone).box('stone', -4.47, 4.47, 3.45, 3.61, -1.09, .21, '');
  b.box('stone', -4.4, 4.4, 9.85, 10.07, -.21, 11.15, '');
  b.tint('#555050').box('metal', -4.46, 4.46, 10.07, 10.16, -.28, 11.23, '');
  for (const side of SIDES) {
    const x = side * 2.17;
    for (const y of [4, 7.07]) {
      b.tint(stone).box('stone', x - 1.32, x + 1.32, y - .1, y + .09, -.46, .11, '');
      b.box('stone', x - 1.23, x + 1.23, y + 1.91, y + 2.1, -.29, .11, '');
      b.tint(WOOD).front('wall', x - 1.13, x + 1.13, y, y + 1.97, -.04);
      b.window = [side < 0 ? .15 : .73, y === 4 ? WINDOW_KIND.home : WINDOW_KIND.dark];
      for (const dx of [-.53, .53]) b.tint('#efd9ba').front('glass', x + dx - .49, x + dx + .49, y + .11, y + 1.87, -.08);
      b.tint(WOOD).front('wall', x - 1.12, x + 1.12, y + 1.37, y + 1.45, -.14);
    }
    b.tint('#c78c5e').box('wall', side * 4.17 - .08, side * 4.17 + .08, 3.54, 9.89, -.09, .08);
  }
  b.tint('#644a34').box('wall', -.56, .56, 3.62, 9.79, -.21, .08, '');
  inscription(b, 'mitsuyama', 0, 9.69, .85, -.235);
  // Double-sided projecting enamel sign, legible from the approach.
  b.tint('#5b4334').box('metal', 4.02, 4.21, 3.87, 6.02, -1.62, .12, '');
  b.print = signPrint('vertical', verticalIndex('羊羹'));
  for (const side of SIDES) b.tint('#edc895').side('sign', side > 0 ? 4.235 : 4, -1.55, -.8, 3.94, 5.97, side);
  for (const y of [4, 5.84]) b.tint('#4c433b').box('metal', 3.91, 4.3, y, y + .08, -.76, .07);
}

/** The neighbouring bays step with the street, each on its own plinth. */
function neighbour(b: CityMeshBuilder, course: PeriodCityCourse, p: number, closed: boolean) {
  const w = 4.78, timber = closed ? '#4f3827' : '#734831', top = closed ? 5.9 : 6.41;
  frontage(b, course, p, 1, closed ? 3.52 : 3.47, .4);
  b.tint('#86786b').box('stone', -w, w, -1.5, 0, -.43, 10.24);
  b.tint(closed ? '#c6ae93' : '#d9ceb1').box('wall', -w, w, 0, top, 0, 10.24);
  b.gableEnds('wall', -w, w, 0, 10.24, top, 1.9);
  b.tint(closed ? '#4a5b5a' : EAVE).gableRoof('roof', -w, w, 0, 10.24, top, 1.9, .51);
  for (const side of SIDES) {
    const x = 2.31 * side;
    b.print = shopTilePrint(shopTileIndex(closed ? 'townhouse' : 'pottery'), 1, .5, side < 0);
    b.colour.setRGB(side < 0 ? .13 : .62, closed ? .36 : .85, .35);
    b.front('shop', x - 2.29, x + 2.29, .02, 2.82, -.055);
    b.tint(timber).box('wall', x * 2 - .11, x * 2 + .11, 0, top, -.17, .08);
    b.front('wall', x - 2.02, x + 2.02, 3.47, 5.4, -.06);
    b.window = [side < 0 ? .6 : .2, closed ? WINDOW_KIND.dark : WINDOW_KIND.home];
    b.tint('#ead3af').front('glass', x - 1.9, x + 1.9, 3.59, 5.26, -.09);
    b.tint(timber).box('wall', x - 2.16, x + 2.16, 3.57, 3.72, -.46, -.04, '');
    for (let i = -3; i <= 3; i++) b.front('wall', x + .49 * i - .04, x + .49 * i + .04, 3.7, 5.33, -.14);
    if (!closed) b.wallLamp(x, 2.78, -.49, .65, p - x);
  }
  b.tint(timber).box('wall', -.1, .1, .02, top, -.24, .06);
  b.box('wall', -w - .18, w + .18, 2.78, 3.07, -.88, 0, '');
  face(b.tint(EAVE), 'roof', [[-5, 3.08, -.98], [5, 3.08, -.98], [5, 3.38, .02], [-5, 3.38, .02]]);
}

/** Weathered, upturned-bowl profile of the rock that gave the post town
 * its name. Keep its small timber label by the stone inside the yard. */
function bowlStone(b: CityMeshBuilder) {
  const rand = seeded(443), x = -2.65, z = 8.47;
  b.tint('#88755e').cylinder('ground', x, .005, z, 1.61, .1, 18);
  const ring = (radius: number, h: number): Vec3[] => Array.from({ length: 12 }, (_, i) => {
    const theta = i * Math.PI / 6, r = radius * (.95 + .12 * rand());
    return [x + r * Math.sin(theta), h + .05 * rand(), z + .94 * r * Math.cos(theta)];
  });
  const bands = [ring(1.06, .035), ring(.98, .43), ring(.79, .73), ring(.39, .89)];
  for (let j = 0; j < 12; j++) {
    const next = (j + 1) % 12;
    for (let i = 1; i < bands.length; i++) {
      const lo = bands[i - 1]!, hi = bands[i]!, a = lo[j]!;
      b.colour.set(i === 3 ? '#636955' : '#595755').multiplyScalar(.72 + .48 * rand());
      face(b, 'granite', [a, lo[next]!, hi[next]!, hi[j]!], [a[0] - x, 1, a[2] - z]);
    }
    face(b, 'granite', [bands[3]![j]!, bands[3]![next]!, [x, .96, z]]);
  }
  b.tint(WOOD).box('wall', -.99, -.88, 0, 1.23, 7.32, 7.45);
  b.box('wall', -1.46, -.41, .85, 1.25, 7.25, 7.34, '');
  b.print = siteBoard('hatsuishi');
  b.tint('#dfcfad').front('sign', -1.42, -.45, .88, 1.22, 7.23);
  for (let j = 0; j < 6; j++) b.plant(FLORA_KIND.bush, x - 1.05 + .41 * j, .04, z + 1.52,
    j * 2.5, .5 + .36 * rand(), .36, .47, .14, 79 + j);
}

function yard(b: CityMeshBuilder, course: PeriodCityCourse) {
  const edge = frontage(b, course, MITSUYAMA, -1, 0, .43);
  // Finish the unbroken lowered entrance at the exact width of the gap
  // in the rail. The steeper end of the street sits on the right here.
  const asphalt = '#676567', columns = [.75, 2.25, 3.75, 5.25];
  for (let i = 1; i < columns.length; i++) {
    const a = columns[i - 1]!, c = columns[i]!;
    face(b.tint(asphalt), 'ground', [edge(a, .35, .019), edge(c, .35, .019), [c, 0, 5], [a, 0, 5]]);
  }
  b.tint(asphalt).box('ground', -8.37, 8.37, -1.15, 0, 5, 16.74);
  for (const side of SIDES) {
    const x = side * 8.3;
    b.tint('#94887a').box('stone', x - .09, x + .09, -.71, .77, 4.82, 16.78);
    for (let j = 0; j < 5; j++) {
      const z = 5.1 + j * 2.85;
      b.box('stone', x - .15, x + .15, 0, .83, z, z + .26);
    }
  }
  b.tint('#8f8775').box('stone', -8.34, 8.34, 0, .77, 16.55, 16.8);
  // The rear hedge, pine and maple close the downhill garden end.
  b.tint('#746c60').box('stone', -8.03, -.25, 0, .33, 14.16, 16.47);
  b.tint('#433425').flat('ground', -7.92, -.38, 14.27, 16.33, .346);
  for (let i = 0; i < 10; i++) b.plant(FLORA_KIND.bush, -7.4 + .73 * i, .31, 14.95,
    i * 2.03, 1.18, .31, .46, .18, 1479 + i);
  b.plant(FLORA_KIND.pine, -6.15, .33, 15.25, .31, .87, .24, .37, .15, 1507);
  b.plant(FLORA_KIND.maple, -2.8, .33, 15.47, .97, .73, .31, .48, .16, 1529);
  b.tint('#473e36').cylinder('metal', -.68, .33, 14.43, .063, 3.53, 8);
  b.box('metal', -1.13, -.23, 3.84, 3.97, 14.16, 14.59, '');
  b.tint('#ffe1ab').box('lamp', -1.04, -.32, 3.65, 3.84, 14.21, 14.54, '');
  b.wallLamp(-.68, 3.7, 14.32, 1, MITSUYAMA - .68);
  for (let i = 3; i <= 6; i++) {
    const x = -7.7 + 2.55 * i;
    b.tint('#d6cdbc').flat('wall', x, x + .093, 11.34, 16.2, .016);
    if (i !== 6) b.tint('#938c84').box('stone', x + .37, x + 2.16, 0, .13, 15.59, 15.81);
  }
  parkedCar(b, 1.22, 11.29, new Color('#beb5a2'));
  parkedCar(b, 6.24, 11.17, new Color('#414955'));
  bowlStone(b);
}

export function hatsuishi(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number): void {
  if (!layout.street.nikkoStations || to <= YUZAWAYA || from > MITSUYAMA + 10.42) return;
  const { print, window, pattern } = b;
  const here = (p: number) => p >= from && p < to;
  if (here(YUZAWAYA)) yuzawaya(b, layout.course, !!layout.course.storySummer);
  if (here(MITSUYAMA - 10.42)) neighbour(b, layout.course, MITSUYAMA - 10.42, true);
  if (here(MITSUYAMA)) {
    mitsuyama(b, layout.course);
    yard(b, layout.course);
  }
  if (here(MITSUYAMA + 10.42)) neighbour(b, layout.course, MITSUYAMA + 10.42, false);
  b.print = print;
  b.window = window;
  b.pattern = pattern;
  b.frame(0, 0, 0, 0);
}
