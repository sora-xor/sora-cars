import { type CityMeshBuilder, WINDOW_KIND } from './geometry';
import { paintedFront, paintedSide } from './painted-shops';
import { paperLamp } from './town-eaves';

/** Metres along Shijō from the middle of the site: Hanamikōji's mouth, then the teahouse on its south-east corner. */
export const HANAMIKOJI = { from: -13.6, to: -7.4 } as const;

/** The teahouse's crest on the gate curtain, 万 in a ring, in brush-width bars. */
function crest(b: CityMeshBuilder, x: number, z: number, y: number, r: number): void {
  const at = (u: number, v: number) => [x, y + v * r, z + u * r] as const;
  b.tint('#221c1b');
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8, c = a + Math.PI / 8;
    b.face('wall', [at(Math.cos(a), Math.sin(a)), at(Math.cos(c), Math.sin(c)), at(.88 * Math.cos(c), .88 * Math.sin(c)), at(.88 * Math.cos(a), .88 * Math.sin(a))], [-1, 0, 0]);
  }
  // A viewer in the lane looks along +x, with +z to their right.
  for (const [u0, v0, u1, v1] of [[-.56, .46, .56, .46], [-.1, .46, -.5, -.56], [-.17, .08, .4, .08], [.4, .08, .3, -.5], [.3, -.5, .08, -.4]] as const) {
    const d = Math.hypot(u1 - u0, v1 - v0), nx = -(v1 - v0) / d * .085, ny = (u1 - u0) / d * .085;
    b.face('wall', [at(u0 + nx, v0 + ny), at(u1 + nx, v1 + ny), at(u1 - nx, v1 - ny), at(u0 - nx, v0 - ny)], [-1, 0, 0]);
  }
}

/**
 * Ichiriki (一力亭), the ochaya of the Chūshingura plays, at the corner of Shijō and Hanamikōji: two storeys behind walls
 * of red bengara plaster over dark boards, bamboo guards along the foot, and its gate on the lane under a curtain with
 * the house crest. From photographs of the lane side; the plan and the heights are estimates.
 */
export function ichiriki(b: CityMeshBuilder): void {
  const red = '#cf4a2e', board = '#33231f', post = '#291c1a', tile = '#3a3d44', west = HANAMIKOJI.to + .25, east = 13.8;
  const front = .7, depth = 13, back = 33, upper = 3.25, eaves = 6.1;
  // The lane's granite setts and its drain stones.
  b.tint('#77706a').box('stone', HANAMIKOJI.from, HANAMIKOJI.to, -.4, .1, -3.2, back, 'b');
  b.tint('#a39a8e');
  for (const x of [HANAMIKOJI.from + .5, HANAMIKOJI.to - .62]) b.flat('stone', x, x + .24, -3.2, back, .108);
  // The main house on the corner.
  b.tint(red).box('wall', west, east, 0, eaves, front, depth, 'bt');
  b.tint('#8f877c').box('stone', west - .06, east + .06, -.5, .34, front - .06, depth, 'b');
  b.tint(board).front('wall', west, east, .34, 1.75, front - .03);
  b.side('wall', west - .03, front, depth, .34, 1.75, -1);
  for (let x = west; x <= east + .01; x += (east - west) / 8) b.tint(post).box('metal', x - .09, x + .09, .34, eaves, front - .1, front + .02, 'bkt');
  for (let z = front; z <= depth + .01; z += (depth - front) / 5) b.tint(post).box('metal', west - .1, west + .02, .34, eaves, z - .09, z + .09, 'brt');
  b.tint(post).box('metal', west - .11, east + .1, 1.72, 1.86, front - .12, front, 'k');
  b.box('metal', west - .12, west, 1.72, 1.86, front, depth, 'r');
  const bay = (east - west) / 8;
  for (let i = 0; i < 8; i++) {
    const x = west + bay * i;
    // Close-set lattice at the street, and reed blinds hung outside the upstairs rooms.
    if (i % 3 !== 2) paintedFront(b, 'slats', x + .16, x + bay - .16, 1.92, 2.95, front - .05, .72);
    if (i % 4 !== 3) {
      paintedFront(b, 'shoji', x + .16, x + bay - .16, 3.95, 5.55, front - .05, .85);
      b.tint('#a58a58').front('wall', x + .22, x + bay - .22, 4.72, 5.6, front - .3);
      b.tint(post).front('metal', x + .16, x + bay - .16, 3.86, 4.32, front - .34);
    }
  }
  for (let i = 0; i < 5; i++) {
    const z = front + (depth - front) / 5 * i, w = (depth - front) / 5;
    if (i % 2 === 0) paintedSide(b, 'shoji', west - .05, z + .18, z + w - .18, 3.95, 5.55, -1, .85);
    if (i % 2) paintedSide(b, 'slats', west - .05, z + .18, z + w - .18, 1.92, 2.95, -1, .72);
  }
  // Tiled pent roof along both streets, then the main roof with its gable to the lane.
  b.tint(tile).face('roof', [[west - .95, upper - .3, front - .95], [east, upper - .3, front - .95], [east, upper + .3, front], [west, upper + .3, front]], [0, .85, -.53]);
  b.face('roof', [[west - .95, upper - .3, front - .95], [west - .95, upper - .3, depth], [west, upper + .3, depth], [west, upper + .3, front]], [-.53, .85, 0]);
  b.tint(post).box('metal', west - .95, east, upper - .4, upper - .3, front - .95, front, 'k');
  b.box('metal', west - .95, west, upper - .4, upper - .3, front, depth, 'r');
  b.tint(post).box('metal', west - .4, east + .4, eaves - .32, eaves - .2, front - .7, front - .6, '');
  b.tint('#8a5a3c');
  for (let x = west; x < east; x += .72) b.box('metal', x, x + .09, eaves - .24, eaves - .13, front - .62, front, 'bk');
  b.tint(tile).gableRoof('roof', west, east, front, depth, eaves, 2.75, .72);
  b.tint(red).gableEnds('wall', west, east, front, depth, eaves, 2.75);
  b.tint('#2e3036').box('roof', west - .5, east + .5, eaves + 2.68, eaves + 3.02, (front + depth) / 2 - .19, (front + depth) / 2 + .19);
  // Bamboo guards (犬矢来) lean against the foot of the wall on the lane.
  b.tint('#7c6a44');
  for (const [z0, z1] of [[front + .2, depth - .2], [20.4, 32.6]] as const) {
    b.face('wall', [[west - .82, .12, z0], [west - .82, .12, z1], [west - .06, 1.12, z1], [west - .06, 1.12, z0]], [-.8, .6, 0]);
    b.tint('#4f4229');
    for (let z = z0; z < z1; z += .42) b.face('wall', [[west - .83, .13, z], [west - .83, .13, z + .07], [west - .07, 1.13, z + .07], [west - .07, 1.13, z]], [-.8, .6, 0]);
    b.tint('#7c6a44');
  }
  // The gate: heavy posts, a tiled hood and the curtain, with a lit court behind.
  const gate0 = depth + 1.2, gate1 = depth + 5.4;
  b.tint(post);
  for (const z of [gate0, gate1]) b.box('metal', west - .18, west + .18, 0, 3.35, z - .17, z + .17, 'b');
  b.box('metal', west - .16, west + .16, 2.95, 3.3, gate0, gate1);
  b.tint(tile).face('roof', [[west - 1.05, 3.3, gate0 - .5], [west - 1.05, 3.3, gate1 + .5], [west, 4.05, gate1 + .5], [west, 4.05, gate0 - .5]], [-.58, .81, 0]);
  b.face('roof', [[west + 1.05, 3.3, gate0 - .5], [west + 1.05, 3.3, gate1 + .5], [west, 4.05, gate1 + .5], [west, 4.05, gate0 - .5]], [.58, .81, 0]);
  b.tint('#a83a26').side('wall', west - .03, gate0 + .18, gate1 - .18, 1.35, 2.94, -1);
  crest(b, west - .05, (gate0 + gate1) / 2, 2.14, .66);
  b.tint('#ffc98a').side('lamp', west + 2.4, gate0 + .5, gate1 - .5, .3, 1.5, -1);
  // Garden wall on to the end of the plot, and the rear rooms over it.
  for (const [z0, z1] of [[depth, gate0], [gate1, back]] as const) {
    b.tint(red).box('wall', west, west + .3, 1.6, 2.7, z0, z1, 'b');
    b.tint(board).box('wall', west - .02, west + .32, 0, 1.6, z0, z1, 'b');
    b.tint(tile).box('roof', west - .3, west + .6, 2.7, 2.92, z0, z1);
  }
  b.tint(red).box('wall', west + 5, east, 0, 5.6, depth + 3, back - 1, 'bt');
  b.tint(tile).gableRoof('roof', west + 5, east, depth + 3, back - 1, 5.6, 2.9, .6);
  b.tint(red).gableEnds('wall', west + 5, east, depth + 3, back - 1, 5.6, 2.9);
  b.window = [.7, WINDOW_KIND.home];
  for (const z of [18, 22, 26, 29.6]) b.tint('#6b5a44').side('glass', west + 4.96, z - .8, z + .8, 3.4, 4.9, -1);
  paperLamp(b, west - .62, 3.02, gate0 - .5, false, .8);
  paperLamp(b, west - .5, 2.96, front - .5, true, .72);
}
