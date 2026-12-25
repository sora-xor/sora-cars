import type { CityMeshBuilder, Vec3 } from './geometry';
import { paintedFront, type InnArt } from './painted-shops';
import { signPrint, verticalIndex } from './signs';

const sides = [-1, 1] as const;
const wood = '#653020', beam = '#43282a', brass = '#d6aa65', tin = '#4b5356';
const slate = '#34434b', blue = '#24455b', milk = '#f1ddbb', oxblood = '#812e24';
const out: Vec3 = [0, 0, -1];

/** The station clock is set at 4:40 in the afternoon. Its enamel face
 * and recessed brass bezel sit just above the existing rooftop board. */
function cupola(b: CityMeshBuilder): void {
  const x = -4.5, y = 13.04;
  b.tint(wood).box('wall', x - 1.82, x + 1.82, 8.86, 14.71, -3.65, -.01, 'bt');
  b.tint(beam).box('metal', x - 1.94, x + 1.94, 11.2, 11.45, -3.77, .11);
  b.box('metal', x - 2.17, x + 2.17, 14.58, 14.83, -4, .34, '');
  for (const s of sides) {
    const u = x + s * 1.73;
    b.tint(brass).box('metal', u - .07, u + .07, 11.45, 14.58, -3.73, -3.58, 'bt');
    for (let j = 0; j < 5; j++)
      b.tint(tin).side('metal', x + s * 1.84, -3, -.66, 11.94 + j * .43, 12.23 + j * .43, s);
  }
  const pitch = Math.atan(1.78 / 1.84);
  for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    const p = (u: number, v: number, h: number): Vec3 =>
      [x + dx * v + dz * u, h, -1.83 + dz * v - dx * u];
    b.tint('#475e62').face('roof', [p(-2.36, 2.36, 14.83), p(2.36, 2.36, 14.83),
      p(.52, .52, 16.61), p(-.52, .52, 16.61)], [dx * Math.sin(pitch), Math.cos(pitch), dz * Math.sin(pitch)]);
    b.tint(brass).face('metal', [p(-2.36, 2.36, 14.71), p(2.36, 2.36, 14.71),
      p(2.36, 2.36, 14.83), p(-2.36, 2.36, 14.83)], [dx, 0, dz]);
  }
  b.tint(slate).box('metal', x - .56, x + .56, 16.57, 16.79, -2.39, -1.27);
  b.tint(brass).cylinder('metal', x, 16.78, -1.83, .116, 1.02, 6);
  b.cylinder('metal', x, 17.44, -1.83, .22, .23, 8);

  const angle = Math.PI / 12;
  const point = (n: number, radius: number, z: number, w = 0): Vec3 => {
    const s = Math.sin(n * angle), c = Math.cos(n * angle);
    return [x - s * radius + w * c, y + c * radius + w * s, z];
  };
  for (let i = 0; i < 24; i++) {
    b.tint(brass).face('metal', [point(i, 1.51, -3.66), point(i + 1, 1.51, -3.66),
      point(i + 1, 1.34, -3.86), point(i, 1.34, -3.86)], out);
    b.colour.setRGB(1.51, 1.23, .67);
    b.face('lamp', [point(i, 1.34, -3.86), point(i + 1, 1.34, -3.86), [x, y, -3.86]], out);
  }
  const stroke = (n: number, start: number, end: number, width: number, z: number) =>
    b.tint('#282735').face('metal', [point(n, start, z, -width), point(n, start, z, width),
      point(n, end, z, width), point(n, end, z, -width)], out);
  for (let i = 0; i < 24; i += 2) stroke(i, i % 6 ? 1.08 : .91, 1.25, .066, -3.887);
  stroke(28 / 3, -.15, .79, .111, -3.91);
  stroke(16, -.18, 1.02, .079, -3.94);
}

/** The outer dormers straddle the two slope breaks, returning into
 * the pitched roof behind. Their front cheeks continue the timber bays. */
function dormer(b: CityMeshBuilder, x: number): void {
  b.tint(milk).box('wall', x - 1.82, x + 1.82, 6.98, 8.99, -8.26, -3.2, 'bkt');
  b.face('wall', [[x - 1.82, 8.99, -8.26], [x + 1.82, 8.99, -8.26], [x, 10.31, -8.26]], out);
  for (const s of sides) {
    b.tint(oxblood).face('roof', [[x, 10.61, -8.82], [x, 10.61, -.26],
      [x + s * 2.35, 8.88, -.26], [x + s * 2.35, 8.88, -8.82]], [s * .593, .805, 0]);
    b.tint(beam).face('metal', [[x, 10.61, -8.82], [x + s * 2.35, 8.88, -8.82],
      [x + s * 2.35, 8.56, -8.82], [x, 10.29, -8.82]], out);
    b.tint(wood).front('wall', x + s * 1.62 - .13, x + s * 1.62 + .13, 7.16, 9.08, -8.32);
  }
  b.tint(beam).box('metal', x - 1.86, x + 1.86, 8.69, 8.91, -8.46, -8.24);
  b.box('metal', x - .105, x + .105, 8.91, 10.3, -8.42, -8.22, 'bt');
  b.colour.setRGB(2.13, .99, .27);
  b.front('lamp', x - 1.36, x + 1.36, 7.38, 8.68, -8.31);
  b.tint(wood);
  for (let i = -2; i <= 2; i++) b.front('metal', x + i * .54 - .057, x + i * .54 + .057, 7.36, 8.71, -8.38);
  b.front('metal', x - 1.42, x + 1.42, 8.23, 8.33, -8.39);
}

function nameBoard(b: CityMeshBuilder): void {
  for (const y of [7.82, 10.34]) {
    b.tint(beam).box('metal', -9.59, .59, y, y + .24, -8.93, -8.09, '');
    b.tint(brass).front('metal', -9.57, .57, y + .052, y + .124, -8.95);
  }
  for (const x of [-9.26, .26]) b.tint(beam).box('metal', x - .13, x + .13, 8.06, 10.34, -8.84, -8.16, 'bt');
  for (const x of [-8.25, -5.75, -3.25, -.75]) {
    b.tint(tin).box('metal', x - .051, x + .051, 10.5, 10.65, -9.57, -8.32, '');
    b.tint(slate).box('metal', x - .36, x + .36, 10.46, 10.71, -9.84, -9.33, '');
    b.colour.setRGB(2.65, 1.67, .83);
    b.front('lamp', x - .281, x + .281, 10.42, 10.51, -9.86);
  }
}

/** The eight original bays are three metres on centre. The doors
 * retain their glass and the dining room projects over the ground floor. */
function frontage(b: CityMeshBuilder): void {
  const upstairs: InnArt[] = ['corner', 'lounge', 'tea', 'dining', 'banquet', 'lounge', 'curtain', 'corner'];
  const shop: InnArt[] = ['counter', 'shoji', 'library', 'slats', 'slats', 'counter', 'tea', 'shoji'];
  for (let i = 0; i <= 8; i++) {
    const u = -16.5 + 3 * i;
    b.tint(beam).box('wall', u - .16, u + .16, 3.63, 7.07, -8.47, -7.99, 'bkt');
    b.tint(wood).front('metal', u - .096, u + .096, 3.67, 7.03, -8.49);
    b.tint(beam).box('wall', u - .14, u + .14, .13, 3.25, -8.32, -8, 'bkt');
    if (i % 2 === 0) {
      // Inset the last support to keep the sightline to the lower sign.
      const post = i === 8 ? u - .4 : u;
      b.tint('#796254').box('stone', post - .245, post + .245, .13, .78, -10.7, -10.2);
      b.tint(wood).box('wall', post - .15, post + .15, .78, 3.25, -10.62, -10.27, 'bt');
      b.tint(beam).box('metal', post - .38, post + .38, 3.01, 3.25, -10.76, -10.21, 't');
    }
    if (i === 8) break;
    const x = u + 1.5, door = i === 3 || i === 4;
    paintedFront(b, upstairs[i]!, x - 1.32, x + 1.32, 4.41, 6.61, -8.145, 1.25 + .11 * (i % 3));
    if (!door) paintedFront(b, shop[i]!, x - 1.33, x + 1.33, .66, 3.12, -8.15, 1.54);
    b.tint(beam);
    for (const h of [4.26, 5.97, 6.54]) b.box('metal', x - 1.34, x + 1.34, h, h + .114, -8.34, -8.13, 'k');
    for (const j of [-1, 0, 1]) {
      const v = x + j * .68;
      b.front('metal', v - .046, v + .046, 4.33, 6.58, -8.235);
    }
    b.front('metal', x - .063, x + .063, door ? .13 : .67, 3.12, -8.22);
    b.front('metal', x - 1.32, x + 1.32, 2.54, 2.67, -8.23);
    if (door) {
      for (const s of sides) b.tint(brass).box('metal', x + s * .22 - .032, x + s * .22 + .032,
        .88, 1.47, -8.31, -8.13, 'k');
    } else {
      b.tint('#786658').box('stone', x - 1.36, x + 1.36, .13, .58, -8.35, -8, 'bkt');
      b.tint(wood).box('wall', x - 1.4, x + 1.4, .58, .72, -8.56, -8.01, 'k');
    }
    // The glazed transoms below the eaves reflect a strip of warm light.
    b.colour.setRGB(2.01, .81, .22);
    b.front('lamp', x - 1.25, x + 1.25, 2.73, 2.91, -8.25);
    b.tint(beam).box('metal', x - .04, x + .04, 2.74, 3.23, -10.51, -10.42, 'bt');
    b.tint('#52352a').cylinder('metal', x, 2.69, -10.47, .29, .15, 8);
    b.colour.setRGB(5.71, 2.17, .43);
    b.cylinder('lamp', x, 2.24, -10.47, .234, .45, 8, false);
    b.beacon(x, 2.47, -10.47, 2.45, .94, .24, .47);
    b.tint(beam).cylinder('metal', x, 2.17, -10.47, .2, .07, 8);
  }
  b.tint(beam).box('metal', -17.55, 8.53, 6.76, 7.07, -8.93, -7.99, '');
  b.tint(wood).box('wall', -17, 8, 3.66, 3.93, -8.61, -8);
  for (const h of [3.31, 3.56]) b.tint(brass).front('metal', -16.5, 7.5, h, h + .055, -10.906);
  // A red-and-cream valance on the two outer wings. Leave the
  // centre clear so the double doors read as a single entrance.
  for (const centre of [-12, 3]) for (let i = 0; i < 15; i++) {
    const u = centre - 4.5 + i * .6;
    b.tint(i % 3 === 1 ? milk : oxblood).front('floodlit', u, u + .6, 2.92, 3.27, -10.94);
  }
  const print = b.print;
  for (const [x, label] of [[-10.51, 'みやげ'], [1.49, 'そば']] as const) {
    b.tint(beam).box('wall', x - .42, x + .42, .66, 2.95, -10.97, -10.57, '');
    b.print = signPrint('vertical', verticalIndex(label));
    b.tint('#fff3d7').front('sign', x - .36, x + .36, .73, 2.86, -10.99);
  }
  b.print = print;
}

function boardingQueue(b: CityMeshBuilder): void {
  b.tint(blue).box('metal', 8.1, 17.39, 2.91, 3.11, -10.62, -5.99, '');
  b.tint(brass).front('metal', 8.13, 17.36, 3.01, 3.07, -10.64);
  for (const x of [8.34, 16.95]) {
    b.tint(tin).box('stone', x - .26, x + .26, .13, .62, -10.55, -10.02);
    b.tint(slate).box('metal', x - .13, x + .13, .62, 2.91, -10.39, -10.13, 'bt');
    b.tint(blue).box('wall', x - .21, x + .21, .13, 5.31, -6.34, -5.92, 'bt');
  }
  b.tint(blue).box('metal', 8.15, 17.34, 5.15, 5.34, -6.68, -6, '');
  for (const x of [10, 12.5, 15]) {
    b.colour.setRGB(2.87, 1.94, .96);
    b.front('lamp', x - .97, x + .97, 2.77, 2.91, -10.49);
    b.beacon(x, 2.84, -10.49, 1.42, 1.03, .65, .47);
  }
  for (const [x, key] of [[9.92, 'counter'], [15.08, 'lounge']] as const)
    paintedFront(b, key, x - .81, x + .81, .73, 2.36, -6.16, 1.25);
  for (const x of [9.2, 11.22, 13.37, 15.39]) {
    for (const z of [-10.72, -9.21, -7.71]) {
      b.tint(tin).cylinder('metal', x, .13, z, .057, 1.04, 6, false);
      b.tint(brass).cylinder('metal', x, 1.17, z, .081, .09, 6);
    }
    b.tint(tin).box('metal', x - .044, x + .044, 1.09, 1.18, -10.73, -7.69, '');
  }
}

/** Artistic interpretation of the former funicular station. Add to
 * restHouse in its local frame, keeping the map pins and both boards. */
export function akechidairaFront(b: CityMeshBuilder): void {
  const previous = b.animation;
  b.animation = [0, 3];
  cupola(b);
  dormer(b, -13.11);
  dormer(b, 4.11);
  nameBoard(b);
  frontage(b);
  boardingQueue(b);
  b.animation = previous;
}
