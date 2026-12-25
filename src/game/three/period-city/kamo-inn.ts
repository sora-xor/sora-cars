import type { CityMeshBuilder, Vec3 } from './geometry';
import { paintedFront, paintedSide, type InnArt } from './painted-shops';
import { crossGable, paperLamp } from './town-eaves';

const timber = '#683928', vermilion = '#9b4025', chestnut = '#a8683d', tile = '#41425a';
const sides = [-1, 1] as const;

/** The inn's facade turns at the bridge. An open veranda wraps the corner,
 * with a deeper gallery for the dining tables facing the water. */
function gallery(b: CityMeshBuilder, river: boolean, floor: number, summer: boolean) {
  const ground = !floor, y = ground ? .55 : floor === 1 ? 3.94 : 7.23;
  const bays = river ? 7 : 10, wall = river ? (ground ? -10.52 : -11.8) : (ground ? 1.3 : .6);
  const start = river ? (ground ? 1.3 : .6) : (ground ? -10.52 : -11.8);
  const end = river ? 19.4 : 14, edge = river ? -14.31 : -.63, corner = river ? -.63 : -14.31;
  const pitch = (end - start) / bays, high = y + 2.68;
  const beam = (a: number, c: number, bottom: number, top: number, d: number, depth: number) => {
    if (river) b.box('floodlit', d, d + depth, bottom, top, a, c, 'r');
    else b.box('floodlit', a, c, bottom, top, d, d + depth, 'k');
  };
  const pane = (art: InnArt, a: number, c: number, low: number, top: number, d: number, gain = 1) => {
    if (river) paintedSide(b, art, d, a, c, low, top, -1, gain);
    else paintedFront(b, art, a, c, low, top, d, gain);
  };
  const rooms: InnArt[] = ground
    ? ['banquet', 'slats', 'counter', 'lounge', 'dining', 'corner', 'tea', 'shoji', 'library', 'curtain']
    : ['shoji', 'curtain', 'slats', 'shoji', 'corner', 'shoji', 'blind', 'shoji'];
  const entry = (i: number) => ground && !river && i === 7;
  b.tint(chestnut);
  beam(corner, end, y - .22, y, edge - .11, .24);
  b.tint(timber);
  beam(corner, end, high, high + (floor === 2 ? .36 : .26), edge - .11, .25);
  // Lower rails leave the windows visible, with reflected light on the handrail.
  const rail = (a: number, c: number) => {
    b.tint(vermilion);
    beam(a, c, y + .83, y + .96, edge - .08, .16);
    b.tint(chestnut);
    beam(a, c, y + .13, y + .22, edge - .06, .12);
    b.colour.setRGB(.37, .116, .018);
    if (river) b.side('lamp', edge - .09, a, c, y + .92, y + .96, -1);
    else b.front('lamp', a, c, y + .92, y + .96, edge - .09);
  };
  if (ground && !river) {
    rail(corner, start + 7 * pitch);
    rail(start + 8 * pitch, end);
  } else rail(corner, end);
  for (let i = 0; i < bays; i++) {
    const a = start + i * pitch, c = a + pitch, mid = (a + c) / 2;
    const k = floor * 5 + i + (river ? 2 : 0);
    const art = entry(i) ? 'slats' : rooms[k % rooms.length]!;
    pane(art, a, c, y + .04, high, wall - .022, .93 + .14 * (k % 4));
    b.tint(timber);
    beam(a - .075, a + .075, y, high + .06, wall - .2, .22);
    if (!ground) {
      const drop = summer ? 1.28 : .76;
      if ((i + floor) % 4 === 1) pane('blind', a + .1, c - .1, high - drop, high, wall - .23);
    }
    if (!entry(i)) {
      const lo = i === 0 ? corner : a;
      // The first bay is wider where the deck turns the corner.
      if (i === 0) pane('balustrade', lo, a, y + .22, y + .83, edge);
      pane('balustrade', a, c, y + .22, y + .83, edge);
      b.tint(vermilion);
      beam(mid - .045, mid + .045, y + .19, y + .84, edge - .053, .08);
    }
    b.tint(chestnut);
    beam(a - .08, a + .08, y, i % 2 ? y + 1.03 : high, edge - .09, .18);
    if (i % 2 === 0) {
      b.tint(timber);
      beam(a - .22, a + .22, high - .22, high, edge - .18, .36);
      b.tint(chestnut);
      beam(a - .47, a + .47, high - .13, high, edge - .26, .45);
    }
    // A short pair of exposed timber ends and the glow underneath.
    for (const v of [a + .36, c - .36]) {
      b.tint(timber);
      beam(v - .084, v + .084, high + .046, high + .21, edge - .38, .32);
      b.colour.setRGB(.52, .149, .031);
      if (river) b.side('lamp', edge - .39, v - .063, v + .063, high + .072, high + .17, -1);
      else b.front('lamp', v - .063, v + .063, high + .072, high + .17, edge - .39);
    }
    if (ground && river) {
      // Low lacquer tables and warm individual lights on the dining deck.
      const x = -12.46;
      b.tint('#402529').box('wall', x - .43, x + .43, y, y + .53, mid - .44, mid + .44);
      b.tint('#b46539').box('floodlit', x - .58, x + .58, y + .53, y + .61, mid - .65, mid + .65);
      b.colour.setRGB(1.65, .63, .14);
      b.box('lamp', x - .104, x + .104, y + .61, y + .89, mid - .104, mid + .104);
    }
    if (floor === 1 && river && i % 2 === 0) {
      paperLamp(b, edge, high, mid, i % 4 === 0, 1.08);
      b.beacon(edge, high - .58, mid, 1.41, .54, .105, .56);
    }
  }
  for (const v of [corner, end]) {
    b.tint(timber);
    beam(v - .12, v + .12, y, high, edge - .12, .24);
  }
  b.tint(vermilion);
  if (river) b.box('floodlit', edge, wall, y + .83, y + .96, end - .08, end + .08);
  else b.box('floodlit', end - .08, end + .08, y + .83, y + .96, edge, wall);
}

/** A blue-grey hip and a smaller cross gable over the entrance. */
function roof(b: CityMeshBuilder) {
  const top = 10.48, peak = 14.04, z = 9.4;
  const a: Vec3 = [-14.9, top, -1.16], c: Vec3 = [14.8, top, -1.16];
  const d: Vec3 = [14.8, top, 19.96], e: Vec3 = [-14.9, top, 19.96];
  const left: Vec3 = [-6, peak, z], right: Vec3 = [6, peak, z];
  b.tint(tile);
  b.face('roof', [a, c, right, left], [0, .948, -.32]);
  b.face('roof', [e, d, right, left], [0, .948, .32]);
  b.face('roof', [a, e, left], [-.371, .929, 0]);
  b.face('roof', [c, d, right], [.371, .929, 0]);
  b.tint('#323045').box('roof', -14.9, 14.8, top - .23, top, -1.16, 19.96, 't');
  b.tint('#666276').box('roof', -6.4, 6.4, peak - .12, peak + .34, z - .18, z + .18);
  for (const s of sides) {
    b.tint('#525064').cylinder('roof', s * 6.33, peak + .34, z, .22, .19, 8);
    b.tint(chestnut).box('floodlit', s * 5.88 - .16, s * 5.88 + .16, peak - .01, peak + .39, z - .21, z + .21);
  }
  crossGable(b, 7.87, top, -1.19, 3.07, 5.8);
}

/** A period-inspired riverside inn at the Marutamachi crossing. */
export function kamoInn(b: CityMeshBuilder, summer: boolean): void {
  b.tint('#988579').box('granite', -14.56, 14.11, -.63, .51, -.76, 19.52);
  b.tint('#3f2925').box('wall', -10.52, 14, .49, 3.94, 1.3, 19.4);
  b.tint('#52342c').box('wall', -11.8, 14, 3.94, 10.31, .6, 19.4);
  for (const [floor, y] of [[0, .55], [1, 3.94], [2, 7.23]] as const) {
    b.tint('#4a2b28').box('wall', -14.4, 14, y - .32, y - .017, -.72, 19.42, '');
    for (const river of [true, false]) gallery(b, river, floor, summer);
    if (floor === 2) continue;
    const h = y + 2.94;
    b.tint(tile).box('roof', -14.85, 14.39, h, h + .17, -1.15, 19.9, '');
    b.tint('#c08955').box('floodlit', -14.81, 14.35, h - .08, h, -1.11, 19.84, 'bt');
  }
  roof(b);

  // Offset door, indigo noren, twin hanging lanterns and an illuminated
  // projecting blade. The characters read from the bridge.
  const x = 7.87;
  for (let i = 0; i < 3; i++)
    b.tint(i === 2 ? '#c1b4a3' : '#a49a8d').box('granite', x - 1.35, x + 1.35, -.52, .18 * (i + 1), -1.39 + i * .23, -.56);
  paintedFront(b, 'noren', x - 1.16, x + 1.16, 2.19, 3.26, -.74, 1.27);
  for (const s of sides) paperLamp(b, x + s * 1.67, 3.26, -.85, true, 1.03);
  b.tint('#4e3026').box('metal', -10.16, -9.82, 6.99, 10.05, -1.34, .39, '');
  paintedSide(b, 'ryokan', -10.174, -1.22, .28, 7.12, 9.93, -1, 1.72);
  b.colour.setRGB(1.22, .53, .11);
  b.front('lamp', -10.07, -9.91, 7.14, 9.92, -1.35);
}
