import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { placed } from './placed';

/**
 * The Star Hotel (スターホテル横浜, 1984-2020) on the corner beside the Hotel New Grand, Yamashita Park-dōri: nine storeys and
 * 126 rooms, on OpenStreetMap's outline of 21 m by 33 m. Six rooms a floor look over the park and ten over the side
 * street, each behind a bowed balcony. The balconies, the flat eaves, the tower on the roof and the pink are read off
 * photographs; the podium's plan and the plain flanks are estimates (world/research/arcade/yokohama-waterfront.md).
 */
const PINK = '#d8b7a4', RIB = '#dcbfae', EAVE = '#e2d3c5', MARBLE = '#cfc3b6', DARK = '#3b3d40', GLASS = '#4d565b';
const X0 = -9.2, X1 = 10.4, Z0 = 3.4, Z1 = 34.6, GROUND = 4.7, STOREY = 2.95, FLOORS = 8, TOP = GROUND + FLOORS * STOREY;
const REACH = 1.05, BOW = .5;

/** One strip of a balcony between two points of its edge: the ribbed parapet, its rim, and the floor's underside. */
function edge(b: CityMeshBuilder, y: number, a: readonly [number, number], c: readonly [number, number], in0: readonly [number, number], in1: readonly [number, number]): void {
  const dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz), n: Vec3 = [dz / l, 0, -dx / l], low = y - .2, high = y + 1.05, rim = .14;
  b.pattern = WALL_PATTERN.seams;
  b.tint(RIB).face('floodlit', [[a[0], low, a[1]], [c[0], low, c[1]], [c[0], high, c[1]], [a[0], high, a[1]]], n);
  b.pattern = WALL_PATTERN.plain;
  b.tint(EAVE).face('wall', [[a[0], high, a[1]], [c[0], high, c[1]], [c[0] - n[0] * rim, high, c[1] - n[2] * rim], [a[0] - n[0] * rim, high, a[1] - n[2] * rim]], [0, 1, 0]);
  b.tint(PINK).face('wall', [[a[0], low, a[1]], [c[0], low, c[1]], [in1[0], low, in1[1]], [in0[0], low, in0[1]]], [0, -1, 0]);
}

/** A wall of rooms facing -z: `bays` balconies on every floor, from x = from to x = to, with dark fins between them. */
function rooms(b: CityMeshBuilder, random: () => number, from: number, to: number, bays: number): void {
  const w = (to - from) / bays, cuts = 4;
  for (let floor = 0; floor < FLOORS; floor++) {
    const y = GROUND + floor * STOREY;
    for (let i = 0; i < bays; i++) {
      const x = from + i * w, at = (k: number) => [x + w * k / cuts, -REACH - BOW * Math.sin(Math.PI * k / cuts)] as const;
      for (let k = 0; k < cuts; k++) edge(b, y, at(k), at(k + 1), [x + w * k / cuts, 0], [x + w * (k + 1) / cuts, 0]);
      b.tint('#a08f83').flat('wall', x, x + w, -REACH, 0, y + .02);
      b.window = [random(), WINDOW_KIND.home]; b.tint(GLASS).front('glass', x + .28, x + w - .28, y + .1, y + 2.2, -.04);
      b.tint(DARK).front('metal', x + w / 2 - .035, x + w / 2 + .035, y + .1, y + 2.2, -.07);
      b.box('wall', x + w - .05, x + w + .05, y, y + STOREY - .2, -REACH + .06, 0, 'btk');
    }
  }
}

export function starHotel(b: CityMeshBuilder, random: () => number): void {
  b.tint('#8f867b').flat('wall', -12.4, 12.4, .1, Z0, .05); b.flat('wall', -12.4, X0, Z0, 35.8, .05);
  b.tint(PINK).box('wall', X0, X1, GROUND - .3, TOP, Z0, Z1, 'bt');
  placed(b, 0, 0, Z0, 0, () => rooms(b, random, X0, X1, 6));
  placed(b, X0, 0, Z0, Math.PI / 2, () => rooms(b, random, -(Z1 - Z0), 0, 10));
  // The balconies run on round the corner of the two streets.
  for (let floor = 0; floor < FLOORS; floor++) for (let k = 0; k < 4; k++) {
    const at = (i: number) => { const a = i / 4 * Math.PI / 2, r = REACH + BOW * Math.sin(2 * a); return [X0 - r * Math.cos(a), Z0 - r * Math.sin(a)] as const; };
    edge(b, GROUND + floor * STOREY, at(k), at(k + 1), [X0, Z0], [X0, Z0]);
  }
  // The back and the flank toward the tower: a few small windows.
  for (let floor = 0; floor < FLOORS; floor++) {
    const y = GROUND + floor * STOREY + .85;
    for (const z of [12, 22]) { b.window = [random() * .7, WINDOW_KIND.home]; b.tint(GLASS).side('glass', X1 + .04, z, z + 1.3, y, y + 1.35, 1); }
    for (const x of [-6, 0, 6]) { b.window = [random(), WINDOW_KIND.home]; b.tint(GLASS).front('glass', x - .8, x + .8, y, y + 1.35, Z1 + .04, 1); }
  }
  // The flat roof reaches out over the top balconies. The tower stands toward the park, the cooling towers behind it.
  b.tint(EAVE).box('wall', X0 - 1.75, X1 + .3, TOP, TOP + .42, Z0 - 1.75, Z1 + .3, ''); b.tint('#a9a397').flat('roof', X0 - 1.6, X1 + .2, Z0 - 1.6, Z1 + .2, TOP + .44);
  b.tint(PINK).box('floodlit', -2.6, 2.2, TOP + .4, TOP + 7.4, 9, 15.4, 'b'); b.tint('#8e9294').cylinder('metal', 1.4, TOP + 7.4, 14.4, .05, 3, 6);
  b.tint(PINK).box('wall', -5, 5, TOP + .4, TOP + 3.4, 24, 32.5, 'b');
  for (const x of [-2.6, 2.4]) b.tint('#858b8e').box('metal', x - 1.5, x + 1.5, TOP + 3.4, TOP + 6, 26.4, 29.6, 'b');
  // The podium: pale stone, a flat band over round columns, and the restaurant and lobby lit behind glass.
  const px = X0 - .9, pz = Z0 - .5;
  b.tint(MARBLE).box('wall', px, X1, -1, GROUND - .3, pz, Z1, 'bt');
  b.tint(EAVE).box('floodlit', px - 1.5, X1 + .1, GROUND - .85, GROUND - .3, pz - 1.6, Z1, 'k');
  const pane = (along: 'x' | 'z', a: number, c: number) => {
    const m = (a + c) / 2;
    b.window = [.5 + random() * .5, WINDOW_KIND.hall]; b.tint('#6b675e');
    if (along === 'x') b.front('glass', a, c, .4, 3.45, pz - .04); else b.side('glass', px - .04, a, c, .4, 3.45, -1);
    b.tint(DARK); if (along === 'x') b.front('metal', m - .04, m + .04, .4, 3.45, pz - .07); else b.side('metal', px - .07, m - .04, m + .04, .4, 3.45, -1);
  };
  for (let i = 0; i < 6; i++) pane('x', px + .5 + i * 3.35, px + .5 + i * 3.35 + 2.95);
  for (let i = 0; i < 9; i++) if (i !== 5) pane('z', pz + .7 + i * 3.42, pz + .7 + i * 3.42 + 3);
  b.tint('#bdb0a3'); for (let i = 0; i < 6; i++) b.cylinder('stone', px - .7 + i * 4.05, -.3, pz - .95, .36, GROUND - .5, 12, false);
  for (let i = 1; i < 7; i++) b.cylinder('stone', px - .75, -.3, pz - .95 + i * 5.1, .36, GROUND - .5, 12, false);
  // The way in from the side street, under an awning.
  b.tint('#3a3128').side('wall', px - .05, 20.3, 23.1, .1, 3.2, -1); b.tint('#ffe2b6').soffit(px - 1.3, px - .1, 20.4, 23, 3.1);
  b.tint('#6b2f35').face('wall', [[px - 2, 2.75, 20.1], [px - 2, 2.75, 23.3], [px, 3.4, 23.3], [px, 3.4, 20.1]], [-.31, .95, 0]); b.side('wall', px - 2, 20.1, 23.3, 2.5, 2.75, -1);
  for (const x of [-7.6, -3.6, .5, 4.5, 8.4]) {
    b.tint('#8a8175').box('stone', x - 1.1, x + 1.1, -.2, .42, .5, 1.2, 'b');
    b.plant(FLORA_KIND.bush, x, .38, .85, random() * 6.28, .75, .11, .23, .07, Math.floor(random() * 1000));
  }
}
