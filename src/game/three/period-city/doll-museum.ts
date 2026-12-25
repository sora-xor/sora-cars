import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';

/**
 * The Yokohama Doll Museum (横浜人形の家, Sakakura Associates), opened on 1 June 1986 at the harbour end of Yamashita-chō:
 * pale walls of a pinkish-lilac grey block under gabled roofs, five storeys, on a plan that narrows away from the road.
 * Position and outline are OpenStreetMap's. The colour, the tall arched oriel, the grey stone triangles and the dark glass
 * stair behind its red lattice are read off photographs; how the gables divide is an estimate
 * (world/research/arcade/yokohama-waterfront.md). The lot begins at the back of the pavement; the building stands 20 m in.
 */
type Random = () => number;
const FRONT = 20, BLOCK = '#cbbfc0', TRIM = '#e6dfdd', ROOF = '#7f8a92', STONE = '#8f8d8c', RED = '#a03a30';

/** One gabled bay, its end to the road. */
function house(b: CityMeshBuilder, random: Random, x0: number, x1: number, z0: number, z1: number, eave: number, rise: number, floors: number, oriel = false): void {
  const mid = (x0 + x1) / 2, w = x1 - x0, step = (eave - 4.6) / Math.max(1, floors - 1);
  b.tint(STONE).box('stone', x0 - .1, x1 + .1, -1.5, .5, z0 - .1, z1 + .1, 'b');
  b.tint(BLOCK).box('wall', x0, x1, .5, eave, z0, z1, 'fbt');
  b.face('wall', [[x0, eave, z1], [x1, eave, z1], [mid, eave + rise, z1]], [0, 0, 1]);
  // The game lights the gable ends from the court, or their colour would be lost at night (no source records such lamps).
  b.front('floodlit', x0, x1, .5, eave, z0);
  b.face('floodlit', [[x0, eave, z0], [x1, eave, z0], [mid, eave + rise, z0]], [0, 0, -1]);
  b.tint(TRIM).box('wall', x0 - .12, x1 + .12, 4.2, 4.55, z0 - .12, z1 + .12, '');
  // Two planes meeting on a ridge that runs back from the road.
  const n = Math.hypot(rise, w / 2 + .6), y0 = eave - .6 * rise / (w / 2);
  for (const s of [-1, 1]) {
    const edge = mid + s * (w / 2 + .6);
    b.tint(ROOF).face('roof', [[edge, y0, z0 - .7], [edge, y0, z1 + .5], [mid, eave + rise + .12, z1 + .5], [mid, eave + rise + .12, z0 - .7]], [s * rise / n, (w / 2 + .6) / n, 0]);
    b.tint(TRIM).face('wall', [[edge, y0 - .45, z0 - .72], [edge, y0, z0 - .72], [mid, eave + rise + .12, z0 - .72], [mid, eave + rise - .4, z0 - .72]], [0, 0, -1]);
    b.tint('#8a7a72').face('wall', [[edge, y0 - .02, z0 - .7], [edge, y0 - .02, z0], [mid, eave + rise + .08, z0], [mid, eave + rise + .08, z0 - .7]], [0, -1, 0]);
  }
  // Glass along the ground floor, then square windows in white frames like a house's.
  for (let i = 0; i < 3; i++) {
    const a = x0 + .7 + i * (w - 1.4) / 3;
    b.window = [.6 + random() * .4, WINDOW_KIND.hall]; b.tint('#5c5a55').front('glass', a + .15, a + (w - 1.4) / 3 - .15, .6, 3.9, z0 - .04);
  }
  const square = (key: 'x' | 'z', c: number, y: number, at: number, facing: -1 | 1) => {
    b.tint(TRIM); if (key === 'x') b.front('wall', c - .95, c + .95, y - .15, y + 1.95, at + facing * .03, facing); else b.side('wall', at + facing * .03, c - .95, c + .95, y - .15, y + 1.95, facing);
    b.window = [random(), WINDOW_KIND.hall]; b.tint('#4b5358');
    if (key === 'x') b.front('glass', c - .75, c + .75, y, y + 1.8, at + facing * .06, facing); else b.side('glass', at + facing * .06, c - .75, c + .75, y, y + 1.8, facing);
    b.tint(TRIM); if (key === 'x') b.front('wall', c - .05, c + .05, y, y + 1.8, at + facing * .08, facing); else b.side('wall', at + facing * .08, c - .05, c + .05, y, y + 1.8, facing);
  };
  // Few windows: a pair high on the front, one to a floor along the flanks.
  for (let floor = 1; floor < floors; floor++) {
    const y = 4.6 + (floor - 1) * step + (step - 1.8) / 2;
    if (!oriel && floor === floors - 1) for (const u of [-.24, .24]) square('x', mid + u * w, y, z0, -1);
    for (let z = z0 + 5; z < z1 - 3; z += 11) { square('z', z, y, x0, -1); square('z', z, y, x1, 1); }
  }
  // Grey stone triangles let into the wall under the gable.
  b.tint(STONE).face('stone', [[mid - 1.7, eave + .35, z0 - .05], [mid + 1.7, eave + .35, z0 - .05], [mid, eave + .35 + 3.4 * rise / w, z0 - .05]], [0, 0, -1]);
  if (!oriel) return;
  // The tall oriel: glass on three sides under a round arch, standing out on stone brackets.
  const half = 1.55, low = 9.2, high = eave - 3.4, out = z0 - .95, arch = 8, at = (a: number, z: number): Vec3 => [mid + half * Math.cos(a), high + half * Math.sin(a), z];
  b.window = [.8, WINDOW_KIND.hall]; b.tint('#4b5358').front('glass', mid - half, mid + half, low, high, out);
  for (const s of [-1, 1] as const) b.side('glass', mid + s * half, out, z0, low, high, s);
  for (let i = 0; i < arch; i++) {
    const a = i * Math.PI / arch, c = a + Math.PI / arch, m = (a + c) / 2;
    b.tint('#4b5358').face('glass', [[mid, high, out], at(a, out), at(c, out)], [0, 0, -1]);
    b.tint(TRIM).face('wall', [at(a, out - .1), at(c, out - .1), at(c, z0), at(a, z0)], [Math.cos(m), Math.sin(m), 0]);
  }
  b.tint(TRIM); for (const x of [mid - half, mid, mid + half]) b.box('wall', x - .07, x + .07, low, high, out - .1, out, 'k');
  for (let y = low + 1.9; y < high + .1; y += 1.9) b.box('wall', mid - half, mid + half, y - .06, y + .06, out - .08, out, 'k');
  b.box('wall', mid - half - .15, mid + half + .15, low - .3, low, out - .15, z0, 'k');
  b.tint(STONE); for (const x of [mid - 1.1, mid + 1.1]) { b.box('stone', x - .2, x + .2, low - .85, low - .3, out + .1, z0, 'k'); b.box('stone', x - .2, x + .2, low - 1.4, low - .85, out + .5, z0, 'k'); }
}

/** The stair between the gabled blocks: dark glass behind a red lattice. */
function stair(b: CityMeshBuilder, x0: number, x1: number, z0: number, z1: number, top: number): void {
  b.tint('#5b5d60').box('wall', x0, x1, 3.9, top, z0, z1, 'fb'); b.tint(ROOF).box('wall', x0, x1, top, top + .4, z0 - .1, z1, 'k');
  b.window = [.35, WINDOW_KIND.hall]; b.tint('#2f3940').front('glass', x0, x1, 4.1, top, z0);
  b.tint(RED); for (let x = x0 + .1; x < x1; x += .92) b.box('metal', x - .05, x + .05, 4.1, top, z0 - .16, z0 - .06, 'btk');
  for (let y = 4.1; y < top + .1; y += .92) b.box('metal', x0, x1, y - .05, y + .05, z0 - .18, z0 - .06, 'klr');
}

export function dollMuseum(b: CityMeshBuilder, random: Random): void {
  // The paved court before it, with planting along the pavement.
  b.tint('#a3948a').box('wall', -20, 20, -.4, .06, .1, FRONT, 'b');
  b.tint('#c2b3a6'); for (let x = -18; x <= 18; x += 4) b.flat('wall', x - .12, x + .12, .3, FRONT, .075);
  for (let x = -19; x < 19; x += 1.7) if (Math.abs(x) > 3.4)
    b.plant(FLORA_KIND.bush, x, .02, 1.2, random() * 6.28, .95 + random() * .25, .12, .25, .07, Math.floor(random() * 1000));
  for (const [x, z, s] of [[-15, 6, .9], [-9, 9.5, .75], [10, 5.5, .8], [16, 9, .9]] as const)
    b.plant(FLORA_KIND.beech, x, .02, z, random() * 6.28, s, .15, .26, .07, Math.floor(random() * 1000));
  // The tallest bay runs the plan's whole depth; the next two step down and stop short of its slanting east side.
  house(b, random, -16.6, -5.2, FRONT, FRONT + 54, 23.6, 7.6, 5, true);
  stair(b, -5.2, -.2, FRONT + 2.2, FRONT + 30, 19.6);
  house(b, random, -.2, 9.4, FRONT + .8, FRONT + 38, 16.8, 5.8, 4);
  house(b, random, 9.5, 17.6, FRONT, FRONT + 20, 12.2, 5, 3);
  // The canopy over the way in, below the stair.
  b.tint(TRIM).box('wall', -3.4, 5.8, 3.7, 4.05, FRONT - 2.4, FRONT + 1.4, '');
  for (const x of [-2.9, 5.3]) b.tint('#c9beb2').cylinder('wall', x, 0, FRONT - 2, .22, 3.7, 10, false);
  b.tint('#ffe2b6').soffit(-2.6, 5, FRONT - 1.8, FRONT + 1, 3.68);
}
