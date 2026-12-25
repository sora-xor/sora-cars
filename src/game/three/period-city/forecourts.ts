import type { CityMeshBuilder } from './geometry';
import type { PeriodCityLayout, PeriodLot } from './layout';
import { roadEdgeAt, type PoolRoad } from './shop-light';

export type GroundSampler = PeriodCityLayout['groundHeightAt'];

/** The floor is level with the high side of the lot. The pavement can drop
 * several metres across the facade, so sample the yard separately. */
export function yardLevel(lot: PeriodLot, sample: GroundSampler | undefined, x: number, z: number): number {
  if (!sample) return 0;
  const c = Math.cos(lot.yaw), s = Math.sin(lot.yaw);
  const y = sample(lot.x + c * x + s * z, lot.z - s * x + c * z);
  return (y ?? lot.base) - (lot.base + lot.rise + .1);
}

/** The upper landing takes the front step, potted plants and bicycle. Sample
 * the gate separately so the last tread meets the garden even on a slope. */
export function hamletLanding(b: CityMeshBuilder, lot: PeriodLot, x: number, terrain?: GroundSampler) {
  const left = x - 3.45, right = x + 1.32;
  const edge = -1.68, gate = 2.1 - lot.clearance;
  const level = (u: number, z: number) => yardLevel(lot, terrain, u, z);
  const low = Math.min(0, level(x, gate));
  const base = Math.min(low, level(left, edge), level(right, edge), -.12) - .22;
  const colour = b.colour.clone();
  b.tint('#645e57').box('stone', left, right, base, -.045, edge, 0, 'bk');
  // Split paving and thin mortar joints. A cast drainage grate finishes
  // the edge on the bicycle side, clear of the stand and both tyres.
  const pitch = (right - left) / 9;
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) {
    const a = left + i * pitch, z = j * edge / 4;
    b.tint(['#938b7e', '#93897c', '#8e887e'][(i * i + j) % 3]!)
      .box('stone', a + .003, a + pitch - .003, -.047, 0, z + edge / 4 + .003, z - .003, 'b');
  }
  b.tint('#262628').box('metal', left + .12, left + 2.35, -.01, .004, edge + .03, edge + .15, 'b');
  for (let i = 0; i < 46; i++) {
    const u = left + .14 + i * .048;
    b.tint('#685f56').box('metal', u, u + .021, .004, .009, edge + .026, edge + .154, 'b');
  }
  const count = Math.min(Math.ceil(-low / .155), Math.floor((edge - gate) / .26));
  for (let i = 1; i <= count; i++) {
    const z = edge - .26 * i, top = low * i / (count + 1);
    b.tint('#756e65').box('stone', x - .64, x + .64, base, top, z, z + .26, 'bk');
    b.tint('#b2a798').box('stone', x - .65, x + .65, top - .036, top + .004, z - .014, z + .242, 'bk');
  }
  b.colour.copy(colour);
}

/** Masonry in short level courses up the hill, with a recessed stair to
 * the raised portico. Keep the gate piers behind the line of street trees. */
export function civicEntrance(b: CityMeshBuilder, lot: PeriodLot, road: PoolRoad | null, terrain?: GroundSampler): void {
  const half = lot.width / 2, gate = 3.45;
  let depth = lot.clearance - 3.7;
  const samples = Math.ceil(half);
  if (road) for (let i = 0; i <= samples; i++) {
    const edge = roadEdgeAt(road, lot, -half + lot.width * i / samples);
    if (edge !== null) depth = Math.min(depth, edge - 3.3);
  }
  const level = (x: number) => yardLevel(lot, terrain, x, -depth);
  const landing = -2.63, low = Math.min(-.05, yardLevel(lot, terrain, 0, landing));
  b.tint('#a29b8f').box('stone', -4.34, 4.34, low - .44, .015, landing, 0, 'bk');
  const steps = Math.min(14, Math.ceil(-low / .16), Math.floor((depth + landing - .28) / .3));
  for (let i = 0; i < steps; i++) {
    const h = low * (i + 1) / (steps + 1), z = landing - .3 * (i + 1);
    b.tint('#968e83').box('stone', -2.9, 2.9, low - .42, h, z, z + .3, 'bk');
    b.tint('#c7bbab').box('wall', -2.91, 2.91, h - .045, h + .006, z - .028, z + .28, 'bk');
  }
  if (half <= gate + .34 || depth < 2.95) return;
  const bays = Math.ceil((half - gate) / 3.8), pitch = (half - gate - .34) / bays;
  for (const s of [-1, 1]) {
    const post = s * gate, foot = level(post);
    b.tint('#817c76').box('stone', post - .34, post + .34, foot - .35, foot + 1.54, -depth - .37, .37 - depth);
    b.tint('#c4b7a8').box('wall', post - .41, post + .41, foot + 1.54, foot + 1.65, -depth - .44, .44 - depth);
    b.tint('#ffcd83').box('lamp', post - .19, post + .19, foot + 1.65, foot + 2.04, -depth - .19, .19 - depth, 'bt');
    b.tint('#363135').box('metal', post - .24, post + .24, foot + 2.04, foot + 2.12, -depth - .24, .24 - depth);
    for (let i = 0; i < bays; i++) {
      const a = s * (gate + .34 + pitch * i), c = a + s * pitch, x0 = Math.min(a, c), x1 = Math.max(a, c);
      const l = level(x0), r = level(x1), base = Math.min(l, r) - .28, h = (l + r) / 2 + .74;
      b.tint('#918779').box('stone', x0, x1, base, h, -depth - .19, .19 - depth, 'bt');
      b.tint('#beb6a4').box('wall', x0, x1, h, h + .1, -depth - .23, .23 - depth);
      b.tint('#574b40').box('metal', x0, x1, h + .43, h + .49, -depth - .04, .04 - depth);
      for (let j = 0; j < 8; j++) {
        const x = x0 + pitch * (j + .5) / 8;
        b.box('metal', x - .026, x + .026, h + .1, h + .43, -depth - .027, .027 - depth, 'bt');
      }
    }
  }
}

/** Cast iron postal box. The collection card and 〒 face the pavement. */
export function pillarBox(b: CityMeshBuilder, x: number, y: number, z: number): void {
  if (b.frontage?.pillar(x, y, z)) {
    // Keep the below-grade portion of the plinth on sloping streets.
    b.tint('#514443').cylinder('metal', x, y - .1, z, .264, .105, 14);
    return;
  }
  b.tint('#514443').cylinder('metal', x, y - .1, z, .277, .19, 12);
  b.tint('#b12c23').cylinder('metal', x, y + .09, z, .223, 1.08, 16, false);
  for (const h of [.12, .66, 1.1]) b.tint('#80271e').cylinder('metal', x, y + h, z, .239, .031, 16);
  b.tint('#c73b29').cylinder('metal', x, y + 1.165, z, .28, .068, 16);
  b.cylinder('metal', x, y + 1.23, z, .231, .05, 16);
  b.cylinder('metal', x, y + 1.28, z, .145, .035, 12);
  const plate = (color: string, width: number, lo: number, hi: number, d: number) =>
    b.tint(color).box('metal', x - width, x + width, y + lo, y + hi, z - d, z - .158);
  plate('#571b19', .147, .93, 1.054, .23);
  plate('#281e22', .122, .951, 1.036, .236);
  plate('#d34730', .161, 1.045, 1.091, .278);
  plate('#592321', .103, .335, .572, .232);
  plate('#edd7ac', .089, .348, .56, .238);
  for (let j = 0; j < 3; j++) plate('#6a5453', .068, .385 + j * .058, .398 + j * .058, .242);
  for (const h of [.796, .852]) plate('#fff4df', .092, h, h + .027, .23);
  plate('#fff4df', .015, .709, .796, .23);
}
