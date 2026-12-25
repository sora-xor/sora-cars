import { Color, Vector3 } from 'three';
import { parkedCar } from './buildings';
import { FLORA_KIND } from './flora';
import { isRealPicture } from '../graphics';
import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';

/**
 * Nara's Prefectural Office and the National Museum's main hall. Plans follow OpenStreetMap's outlines and the GSI
 * aerial survey of 1984-86 (gazo3); heights, bays and colours are estimates from photographs
 * (world/research/routes/nara-1986.md).
 */
type Random = () => number;

/** The office's site, along the road from the middle of its frontage (+x back toward Noborioji-dōri, +z into the site). */
export const PREFECTURE = {
  /** How far the road falls northward, per metre along it. */
  grade: .0262,
  /** Noborioji-dōri meets the road at the site's south edge. */
  avenue: { from: 51, to: 59 },
  /** The open car park between the road and the east wing (a bus terminal since 2019). */
  carPark: { x0: -60, x1: 31, z0: 8, z1: 65 },
  /** Its rows run away from the road: where each stands, and whether cars face each other across it. */
  rows: [[-50.8, false], [-37.4, true], [-21.3, true], [-5.4, true], [10.1, true], [27.4, false]], bay: 2.6,
} as const;
/** The museum's ground falls with the road past it, by this much per metre. */
const LAWN_GRADE = .0121;
/** Where the lawn meets the park's own planted bank, and the drive's line up to the door. */
const LAWN = { from: -90, drive: -.6, circle: { x: -4.5, z: -65, radius: 19, island: 12 } } as const;

const CONCRETE = '#c8c2b2', SOFFIT = '#8f8a7e', TILE = '#e9e6dc', DARK = '#33363a', LOUVRE = '#6f6a60', ROOFING = '#a2988a';
/** Family paint of the early 1980s. */
const PAINT = ['#e8e4da', '#dcd8cc', '#b9b7b0', '#c8b07a', '#34435f', '#6e2a2c', '#2a2a2e', '#7d93a6'];

/** A quad on ground that falls evenly along x. */
function sloped(b: CityMeshBuilder, key: 'ground' | 'wall' | 'stone', x0: number, x1: number, z0: number, z1: number, lift: number, grade: number): void {
  const n = Math.hypot(1, grade);
  b.face(key, [[x0, x0 * grade + lift, z0], [x1, x1 * grade + lift, z0], [x1, x1 * grade + lift, z1], [x0, x0 * grade + lift, z1]], [-grade / n, 1 / n, 0]);
}

/** The real picture's ground is a dark scan of soil: turf and gravel are tinted past white to stand against it, as in
 * the park (kasuga-park.ts), and asphalt takes the smooth wall finish instead. */
function turf(b: CityMeshBuilder, summer: boolean): void {
  if (isRealPicture()) b.colour.setRGB(summer ? .58 : 1.5, summer ? 1.93 : 1.5, .46); else b.tint(summer ? '#6f8f45' : '#9a9456');
}
function gravel(b: CityMeshBuilder): void { if (isRealPicture()) b.colour.setRGB(2.5, 2.45, 2.1); else b.tint('#c9b78f'); }

/** A run of office glazing between concrete bands, on a face across x (`side`) or across z. */
function glazing(b: CityMeshBuilder, random: Random, along: 'x' | 'z', at: number, facing: -1 | 1, from: number, to: number, y0: number, y1: number, step: number): void {
  const count = Math.max(1, Math.round((to - from) / step)), w = (to - from) / count;
  for (let i = 0; i < count; i++) {
    const a = from + i * w;
    b.window = [random(), WINDOW_KIND.office]; b.tint('#46525a');
    if (along === 'x') b.front('glass', a, a + w - .16, y0, y1, at, facing); else b.side('glass', at, a, a + w - .16, y0, y1, facing);
    b.tint(DARK);
    if (along === 'x') b.front('metal', a + w - .16, a + w, y0, y1, at, facing); else b.side('metal', at, a + w - .16, a + w, y0, y1, facing);
  }
}

/** The low wings: two storeys over open pillars, a white tiled band and a long flat roof standing well out. The
 * surveyed outline is the roof's, so the walls stand inside it. */
function wing(b: CityMeshBuilder, random: Random, west: number, east: number, near: number, far: number, base: number, open: boolean): void {
  const eave = open ? 1.4 : 2, x0 = west + eave, x1 = east - eave, z0 = near + eave, z1 = far - eave;
  const slab = base + 3.7, gallery = base + 8.3, top = base + 11.2;
  if (!open) {
    b.tint('#6b675e').box('wall', x0 + 2.4, x1 - 2.4, base - 3.4, slab, z0 + 2.4, z1 - 2.4, 'bt');
    glazing(b, random, 'z', x1 - 2.36, 1, z0 + 4, z1 - 4, base + .7, base + 3.2, 5);
    glazing(b, random, 'x', z0 + 2.36, -1, x0 + 4, x1 - 4, base + .7, base + 3.2, 5);
  }
  // The body: glass set back between a tiled parapet and the gallery's rail.
  b.tint(DARK).box('metal', x0 + 1.6, x1 - 1.6, slab + .5, top - .5, z0 + 1.6, z1 - 1.6, 'bt');
  b.tint(SOFFIT).flat('wall', x0, x1, z0, z1, slab, -1);
  b.tint(TILE).box('wall', x0, x1, slab, slab + 1.9, z0, z1);
  b.tint(CONCRETE).box('wall', x0 - .5, x1 + .5, gallery - .5, gallery + .35, z0 - .5, z1 + .5, '');
  for (const y of [gallery + .75, gallery + 1.15]) b.box('metal', x0 - .4, x1 + .4, y, y + .1, z0 - .4, z1 + .4, 'bt');
  for (const [face, facing] of [[z0 + 1.55, -1], [z1 - 1.55, 1]] as const) {
    glazing(b, random, 'x', face, facing, x0 + 2, x1 - 2, slab + 2, gallery - .6, 4.2);
    glazing(b, random, 'x', face, facing, x0 + 2, x1 - 2, gallery + .4, top - .6, 4.2);
  }
  for (const [face, facing] of [[x0 + 1.55, -1], [x1 - 1.55, 1]] as const) {
    glazing(b, random, 'z', face, facing, z0 + 2, z1 - 2, slab + 2, gallery - .6, 4.2);
    glazing(b, random, 'z', face, facing, z0 + 2, z1 - 2, gallery + .4, top - .6, 4.2);
  }
  b.tint(SOFFIT).flat('wall', west, east, near, far, top - .5, -1);
  b.tint(CONCRETE).box('wall', west, east, top - .5, top + .35, near, far, 'bt');
  b.tint(ROOFING).flat('roof', west, east, near, far, top + .35);
  // Square pillars under the edges, down to the falling ground.
  b.tint('#bdb7a8');
  for (let x = x0 + .7; x <= x1 - .69; x += (x1 - x0 - 1.4) / Math.max(1, Math.round((x1 - x0) / 7)))
    for (const z of [z0 + .7, z1 - .7]) b.box('wall', x - .38, x + .38, base - 3.4, slab, z - .38, z + .38, 'bt');
  for (let z = z0 + 7.5; z < z1 - 4; z += 7) for (const x of [x0 + .7, x1 - .7]) b.box('wall', x - .38, x + .38, base - 3.4, slab, z - .38, z + .38, 'bt');
}

/** One of the tower's three round openings: a dished square with a dark drum in it. */
function roundel(b: CityMeshBuilder, u: number, y: number, at: number, facing: -1 | 1): void {
  const point = (r: number, a: number, d: number): Vec3 => [at + facing * d, y + r * Math.sin(a), u + r * Math.cos(a)];
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, c = a + Math.PI / 6;
    b.tint('#a39d8f').face('wall', [point(2.25, a, .03), point(2.25, c, .03), point(1.5, c, .06), point(1.5, a, .06)], [facing, 0, 0]);
    b.tint('#24272b').face('metal', [point(0, 0, .08), point(1.5, a, .08), point(1.5, c, .08)], [facing, 0, 0]);
  }
}

/** Painted bays and the cars left in them, more of them toward the road. */
function carRows(b: CityMeshBuilder, random: Random): void {
  const { grade, carPark, rows, bay } = PREFECTURE;
  const origin = b.world(new Vector3()), ahead = b.world(new Vector3(0, 0, 1)).sub(origin), yaw = Math.atan2(ahead.x, ahead.z);
  const cars: { at: Vector3; yaw: number; paint: Color }[] = [];
  b.tint('#dedacd');
  for (const [row, facing] of rows) for (const side of facing ? [-1, 1] as const : [1] as const) {
    const x = facing ? row + side * 2.5 : row;
    for (let z = carPark.z0; z <= carPark.z1; z += bay) {
      sloped(b, 'wall', x - 2.4, x + 2.4, z - .05, z + .05, .075, grade);
      const roll = random(), paint = new Color(PAINT[Math.floor(random() * PAINT.length)]), nose = random() < .7 ? side : -side;
      if (z + bay <= carPark.z1 && roll < .42 - z * .005)
        cars.push({ at: b.world(new Vector3(x, x * grade + .05, z + bay / 2)), yaw: yaw + nose * Math.PI / 2, paint });
    }
  }
  for (const car of cars) { b.frame(car.at.x, car.at.y, car.at.z, car.yaw); parkedCar(b, 0, -2.2, car.paint); }
  b.frame(origin.x, origin.y, origin.z, yaw);
}

/**
 * Nara Prefectural Office (Katayama Mitsuo, 1965): two-storey wings on pillars round a court, laid out like a temple's
 * cloister, a six-storey slab in the middle under an open concrete eave, and a tower with a crown of round openings.
 * It stands behind the open car park, which the invented offices had covered.
 */
export function naraPrefecture(b: CityMeshBuilder, random: Random): void {
  const { grade, avenue, carPark } = PREFECTURE, base = 1, kerb = avenue.from - 3.4;
  // Noborioji-dōri runs off west; the car park and the grounds lie north of it.
  b.tint('#626366'); sloped(b, 'wall', avenue.from, avenue.to, -.4, 238, .05, grade);
  b.tint('#d9d6cb');
  for (let z = 6; z < 232; z += 10) sloped(b, 'wall', 54.93, 55.07, z, z + 5, .075, grade);
  b.tint('#a7a195');
  for (const [x, end] of [[kerb, avenue.from], [avenue.to, avenue.to + 1]] as const) {
    sloped(b, 'stone', x, end, 0, 238, .17, grade);
    for (const edge of [x, end]) b.side('stone', edge, 0, 238, edge * grade - .1, edge * grade + .17, edge === x ? -1 : 1);
  }
  b.tint('#5d5d5f'); sloped(b, 'wall', carPark.x0, 34, 0, 74, .05, grade);
  turf(b, false); sloped(b, 'ground', 34, kerb, 0, 74, .06, grade);
  b.tint('#85827a'); sloped(b, 'wall', -60, kerb, 74, 238, .05, grade);
  carRows(b, random);
  // The wings: east along the car park, south along the avenue with the open gateway, and west beyond the court.
  wing(b, random, -47.5, 26.4, 84, 114, base, false);
  wing(b, random, 26, 36, 84, 238, base, true);
  wing(b, random, -45, 26.4, 208, 238, base, false);
  // A low white-roofed annex off the east wing's north end.
  b.tint('#b9b4a6').box('wall', -59.5, -48.6, -2.6, 6.2, 93, 112, 'bt');
  b.tint('#dfe0da').gableRoof('metal', -59.5, -48.6, 93, 112, 6.2, 1.1, .4); b.gableEnds('wall', -59.5, -48.6, 93, 112, 6.2, 1.1);
  // The assembly hall's roof over the west wing: two long planes, each falling south from a raised edge.
  for (const [x0, x1, rise] of [[-38.5, -18.5, 4.6], [-18.5, 2.5, 3.6]] as const) {
    const low = base + 11.55, high = low + rise, n = Math.hypot(x1 - x0, rise - .4);
    b.tint('#8f928d').face('metal', [[x0, high, 212], [x1, low + .4, 212], [x1, low + .4, 236], [x0, high, 236]], [(rise - .4) / n, (x1 - x0) / n, 0]);
    b.tint(CONCRETE).side('wall', x0, 212, 236, low, high, -1);
    for (const [z, facing] of [[212, -1], [236, 1]] as const) b.face('wall', [[x0, low, z], [x1, low, z], [x1, low + .4, z], [x0, high, z]], [0, 0, facing]);
  }
  // The court: two lawns and a round pool on the paving between them.
  turf(b, true);
  for (const [z0, z1] of [[117, 144], [178, 201]] as const) sloped(b, 'ground', 2.3, 21, z0, z1, .12, grade);
  b.tint('#b4b0a4').cylinder('stone', 14, -.2, 161, 6.4, .95, 20); b.tint('#39464a').cylinder('metal', 14, .7, 161, 4.6, .08, 20);
  // The slab: continuous balconies, a dark ribbon behind each, and the open eave carried on fins.
  const x0 = -42, x1 = -12, z0 = 119, z1 = 199, floor = 3.85, roof = base + floor * 6;
  b.tint('#7c776c').box('wall', x0, x1, base - 3, roof, z0, z1, 'bt');
  for (let i = 0; i < 6; i++) {
    const y = base + i * floor;
    glazing(b, random, 'z', x1 + .04, 1, z0 + .6, z1 - .6, y + 1.05, y + 3.1, 5);
    glazing(b, random, 'x', z0 - .04, -1, x0 + .6, x1 - .6, y + 1.05, y + 3.1, 5);
    b.window = [random(), WINDOW_KIND.office];
    b.tint('#46525a').side('glass', x0 - .04, z0 + .6, z1 - .6, y + 1.05, y + 3.1, -1);
    if (!i) continue;
    b.tint(CONCRETE).box('wall', x0 - 1.5, x1 + 1.5, y - .3, y + .85, z0 - 1.5, z1 + 1.5, '');
    b.tint(DARK).box('metal', x0 - 1.52, x1 + 1.52, y + .22, y + .4, z0 - 1.52, z1 + 1.52, 'bt');
  }
  b.tint(CONCRETE);
  for (let z = z0; z <= z1 + .1; z += 5) for (const x of [x0 - 1.1, x1 + 1.1]) b.box('wall', x - .28, x + .28, base - 3, roof, z - .28, z + .28, 'bt');
  b.tint(ROOFING).flat('roof', x0, x1, z0, z1, roof + .3);
  // Rafters out to the eave's edge beam, open to the sky between.
  b.tint(CONCRETE);
  for (let z = z0; z <= z1 + .1; z += 5) {
    b.box('wall', x0 - 5, x0, roof - .5, roof + .35, z - .35, z + .35, '');
    b.box('wall', x1, x1 + 5, roof - .5, roof + .35, z - .35, z + .35, '');
  }
  for (let x = x0; x <= x1 + .1; x += 5) for (const [a, c] of [[z0 - 5, z0], [z1, z1 + 5]] as const) b.box('wall', x - .35, x + .35, roof - .5, roof + .35, a, c, '');
  // Cut corners make each opening in the eave an octagon.
  const corner = (x: number, z: number, dx: number, dz: number) =>
    b.face('wall', [[x, roof - .3, z], [x + dx, roof - .3, z], [x, roof - .3, z + dz]], [0, -1, 0]);
  for (let z = z0; z < z1 - .1; z += 5) for (const x of [x0 - 4.6, x1 + .1]) for (const u of [0, 1]) for (const w of [0, 1])
    corner(x + u * 4.5, z + .35 + w * 4.3, u ? -1.1 : 1.1, w ? -1.1 : 1.1);
  for (let x = x0; x < x1 - .1; x += 5) for (const z of [z0 - 4.6, z1 + .1]) for (const u of [0, 1]) for (const w of [0, 1])
    corner(x + .35 + u * 4.3, z + w * 4.5, u ? -1.1 : 1.1, w ? -1.1 : 1.1);
  for (const [a, c, d, e] of [[x0 - 5.6, x0 - 4.6, z0 - 5.6, z1 + 5.6], [x1 + 4.6, x1 + 5.6, z0 - 5.6, z1 + 5.6], [x0 - 4.6, x1 + 4.6, z0 - 5.6, z0 - 4.6], [x0 - 4.6, x1 + 4.6, z1 + 4.6, z1 + 5.6]] as const)
    b.box('wall', a, c, roof - .6, roof + .75, d, e, '');
  // The tower: louvred shaft, a railed deck, then the crown between posts that rise past it.
  const t0 = 149.5, t1 = 168.5, s0 = -34, s1 = -20;
  b.tint(LOUVRE).box('wall', s0, s1, roof, roof + 5, t0, t1, 'bt');
  b.tint('#57534b');
  for (let y = roof + .8; y < roof + 5; y += .7) for (const [x, f] of [[s0 - .03, -1], [s1 + .03, 1]] as const) b.side('wall', x, t0, t1, y, y + .22, f);
  b.tint(CONCRETE).box('wall', s0 - 2, s1 + 2, roof + 5, roof + 5.7, t0 - 2, t1 + 2, '');
  b.box('wall', s0 - 1.9, s1 + 1.9, roof + 6.2, roof + 7, t0 - 1.9, t1 + 1.9, '');
  b.tint('#a9a395').box('wall', s0, s1, roof + 5.7, roof + 13.2, t0, t1, 'b');
  for (const [x, f] of [[s0, -1], [s1, 1]] as const) for (const z of [152.7, 159, 165.3]) roundel(b, z, roof + 10, x, f);
  b.tint('#d6d0c1');
  for (const z of [t0, 155.85, 162.15, t1]) for (const x of [s0, s1]) {
    const end = z === t0 || z === t1;
    b.box('wall', x - .5, x + .5, roof + 5.7, roof + (end ? 16.2 : 14), z - .42, z + .42, 'b');
  }
  // Two white fins on the slab's roof.
  b.tint(TILE);
  for (const z of [141, 177]) b.box('wall', -38, -32, roof + .3, roof + 6.4, z - .45, z + .45, 'b');
  // Pines at the corner of the car park and along the avenue either side of the gateway.
  const pine = (x: number, z: number, scale: number) =>
    b.plant(FLORA_KIND.pine, x, x * grade, z, random() * 6.28, scale, .13, .3, .08, Math.floor(random() * 1000));
  for (const [x, z, scale] of [[44, 9, 1.05], [38, 15, .92], [43, 24, 1.15], [37, 33, .95], [44, 40, 1.1], [39, 51, 1.05], [44, 60, .9], [38, 68, 1.1]] as const) pine(x, z, scale);
  for (let z = 80; z < 234; z += 9) if (z < 144 || z > 176) pine(43 + random() * 1.6, z + random() * 2, .78 + random() * .26);
  // A clipped hedge between the pavement and the car park, open at the entrance.
  for (let x = carPark.x0 + 1; x < 33; x += 1.7) if (Math.abs(x) > 5)
    b.plant(FLORA_KIND.bush, x, x * grade - .12, .9, random() * 6.28, .95 + random() * .2, .12, .27, .06, Math.floor(random() * 1000));
}

/** A round arch filled from its springing up, its wedges facing the road. */
function arch(b: CityMeshBuilder, key: 'wall' | 'metal' | 'glass', x: number, y: number, radius: number, z: number, inner = 0): void {
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 10, c = a + Math.PI / 10;
    const at = (r: number, t: number): Vec3 => [x + r * Math.cos(t), y + r * Math.sin(t), z];
    b.face(key, inner ? [at(inner, a), at(radius, a), at(radius, c), at(inner, c)] : [at(0, 0), at(radius, a), at(radius, c)], [0, 0, -1]);
  }
}

/**
 * The National Museum's main hall (Katayama Tōkuma, 1894), the 本館 of 1986: yellow plaster scored into courses between
 * grey stone, its west front a triumphal arch with paired columns under a curved pediment, long top-lit galleries
 * behind low walls, and a copper-roofed lantern. One lawn and a straight drive run down to the park.
 */
export function naraMuseumHall(b: CityMeshBuilder, random: Random): void {
  const plaster = '#dcb35a', course = '#a5823f', stone = '#a2a8a6', shade = '#767d7a', slate = '#565b5c', copper = '#7fa294';
  const base = .75;
  /** A scored wall between a plinth and a cornice. */
  const block = (x0: number, x1: number, z0: number, z1: number, top: number) => {
    b.tint(stone).box('wall', x0 - .15, x1 + .15, -1.6, base + .55, z0 - .15, z1 + .15, 'b');
    b.tint(plaster).box('wall', x0, x1, base + .55, top - .9, z0, z1, 'bt');
    b.tint(course);
    for (let y = base + 1.1; y < top - 1.2; y += .62) {
      b.front('wall', x0, x1, y, y + .07, z0 - .02);
      b.side('wall', x0 - .02, z0, z1, y, y + .07, -1); b.side('wall', x1 + .02, z0, z1, y, y + .07, 1);
    }
    b.tint(stone).box('wall', x0 - .2, x1 + .2, top - .9, top - .3, z0 - .2, z1 + .2, '');
    b.tint(shade).box('wall', x0 - .55, x1 + .55, top - .3, top, z0 - .55, z1 + .55, '');
  };
  const pilaster = (x: number, half: number, z: number, top: number) => b.tint(stone).box('wall', x - half, x + half, base + .55, top - .9, z - .16, z, 'bk');
  // The galleries: low outer walls with blank panels, and the top-lit hall rising behind their parapet.
  block(-26.5, 26.8, 8.3, 32.6, 6.4);
  for (const s of [-1, 1]) {
    for (const x of [9.6, 14.6, 19.6, 25.6]) pilaster(s * x, .5, 8.3, 6.4);
    for (const x of [12.1, 17.1]) {
      b.tint(stone).front('wall', s * x - 1.5, s * x + 1.5, 3, 4.6, 8.24);
      b.tint('#cfae68').front('wall', s * x - 1.2, s * x + 1.2, 3.25, 4.35, 8.2);
    }
    b.tint(stone).front('wall', s * 22.6 - 1.15, s * 22.6 + 1.15, 1.7, 4.9, 8.22);
    b.window = [random(), WINDOW_KIND.dark];
    b.tint('#3b4446').front('glass', s * 22.6 - .72, s * 22.6 + .72, 1.95, 4.3, 8.18);
    // End porches to the north and south.
    b.tint(plaster).box('wall', s > 0 ? 26.8 : -29.9, s > 0 ? 29.6 : -26.5, base, 6.1, 18, 23.5, 'b');
    b.tint(stone).box('wall', s > 0 ? 26.8 : -30.2, s > 0 ? 29.9 : -26.5, 6.1, 6.6, 17.7, 23.8, '');
  }
  b.tint(plaster).box('wall', -23.6, 23.9, 6.4, 8.9, 11.6, 29.4, 'b');
  b.tint(stone).box('wall', -24, 24.3, 8.9, 9.35, 11.2, 29.8, '');
  for (let x = -22; x <= 22; x += 3.4) if (Math.abs(x) > 8.6) {
    b.window = [random(), WINDOW_KIND.hall];
    b.tint('#6b7a7a').front('glass', x - 1.1, x + 1.1, 6.9, 8.4, 11.56);
  }
  // Slate roofs over each wing with a glazed monitor on the ridge, and iron cresting along it.
  for (const s of [-1, 1]) {
    const x0 = s > 0 ? 5.4 : -23.8, x1 = s > 0 ? 24.1 : -6.6, middle = (x0 + x1) / 2 + s * 1.2;
    b.tint(slate).gableRoof('roof', x0, x1, 11.4, 29.6, 9.35, 1.9, .2); b.gableEnds('wall', x0, x1, 11.4, 29.6, 9.35, 1.9);
    b.window = [.6, WINDOW_KIND.hall]; b.tint('#93a3a1').box('glass', middle - 3, middle + 3, 10.4, 11.9, 18.2, 22.8, 'bt');
    b.tint('#aab4b0').gableRoof('metal', middle - 3, middle + 3, 18.2, 22.8, 11.9, .7, .15);
    b.tint('#c3cbc6').box('metal', x0, x1, 11.75, 11.82, 20.46, 20.54, 'b');
    for (let x = x0 + .3; x < x1; x += 1.1) if (Math.abs(x - middle) > 3.2) b.box('metal', x - .05, x + .05, 11.2, 12.15, 20.46, 20.54, 'bt');
  }
  // The entrance bay.
  block(-8.9, 7.7, 2.6, 11.6, 10.6);
  block(-8.7, 8.5, 32.6, 37.9, 7.4);
  const mid = -.6;
  for (const s of [-1, 1]) {
    pilaster(mid + s * 7.35, .85, 2.6, 10.6);
    // Statue niche, and a cartouche above it.
    b.tint(stone).front('wall', mid + s * 4.9 - .98, mid + s * 4.9 + .98, 1.6, 4.4, 2.56); arch(b, 'wall', mid + s * 4.9, 4.4, .98, 2.56);
    b.tint(shade).front('wall', mid + s * 4.9 - .68, mid + s * 4.9 + .68, 1.9, 4.4, 2.52); arch(b, 'wall', mid + s * 4.9, 4.4, .68, 2.52);
    b.tint(stone); arch(b, 'wall', mid + s * 4.9, 7.5, .92, 2.55);
    b.face('wall', [[mid + s * 4.9 - .92, 7.5, 2.55], [mid + s * 4.9 + .92, 7.5, 2.55], [mid + s * 4.9, 6.3, 2.55]], [0, 0, -1]);
    // Paired columns on a shared pedestal.
    b.box('wall', mid + s * 2.95 - .95, mid + s * 2.95 + .95, .1, 1.9, .5, 2.6, 'bk');
    for (const x of [2.45, 3.45]) {
      b.tint('#b4b5a7').cylinder('wall', mid + s * x, 1.9, 1.3, .33, 6.7, 10, false);
      b.tint(stone).box('wall', mid + s * x - .45, mid + s * x + .45, 8.5, 8.95, .85, 1.75, '');
      b.box('wall', mid + s * x - .42, mid + s * x + .42, 1.9, 2.15, .88, 1.72, 'b');
    }
  }
  b.tint(stone).box('wall', mid - 4.2, mid + 4.2, 8.95, 9.9, .4, 2.7, 'k');
  b.tint(shade).box('wall', mid - 4.5, mid + 4.5, 9.9, 10.25, .1, 2.7, 'k');
  // The doorway under its arch.
  b.tint(stone).front('wall', mid - 1.95, mid + 1.95, .75, 4.3, 2.55); arch(b, 'wall', mid, 4.3, 1.95, 2.55);
  b.tint('#23201d').front('metal', mid - 1.5, mid + 1.5, .75, 4.3, 2.5); arch(b, 'metal', mid, 4.3, 1.5, 2.5);
  b.tint('#ffdca6').front('lamp', mid - .55, mid + .55, 1, 3.2, 2.45);
  for (let i = 0; i < 4; i++) b.tint('#b9b7a9').box('stone', mid - 2.2, mid + 2.2, -.8, .7 - i * .17, 1.7 - i * .42, 2.6, 'bk');
  // The curved pediment: stone rim, carved field and a finial.
  const top = 10.25, field = (x: number) => 2.25 * (1 - (x / 4.5) ** 2);
  for (let i = 0; i < 12; i++) {
    const x0 = -4.5 + i * .75, x1 = x0 + .75, y0 = top + field(x0), y1 = top + field(x1), n = Math.hypot(.75, y1 - y0);
    b.tint('#96988a').face('wall', [[mid + x0, top, .5], [mid + x1, top, .5], [mid + x1, y1, .5], [mid + x0, y0, .5]], [0, 0, -1]);
    b.tint('#b9baac').face('wall', [[mid + x0, y0, .1], [mid + x1, y1, .1], [mid + x1, y1 + .4, .1], [mid + x0, y0 + .4, .1]], [0, 0, -1]);
    b.tint(copper).face('roof', [[mid + x0, y0 + .4, .1], [mid + x1, y1 + .4, .1], [mid + x1, y1 + .4, 6.4], [mid + x0, y0 + .4, 6.4]], [(y0 - y1) / n, .75 / n, 0]);
  }
  b.tint(stone).cylinder('wall', mid, top + 2.6, .5, .36, .7, 8);
  arch(b, 'wall', mid, top + .25, 1.1, .46, .75);
  // Balustrade over the bay.
  b.tint(stone).box('wall', -8.9, 7.7, 11.45, 11.65, 2.4, 2.65, 'b');
  for (let x = -8.7; x < 7.7; x += .62) if (Math.abs(x - mid) > 4.4) b.box('wall', x - .11, x + .11, 10.6, 11.45, 2.42, 2.62, 'bt');
  // The nave runs front to back under a low copper roof, a glazed lantern along its ridge.
  const hip = (half: number, z0: number, z1: number, y: number, rise: number, inset: number) => {
    const cx = mid, n = Math.hypot(rise, inset), up = inset / n, out = rise / n, r = half - inset, a = z0 + inset, c = z1 - inset;
    b.tint(copper);
    for (const s of [-1, 1]) b.face('roof', [[cx + s * half, y, z0], [cx + s * half, y, z1], [cx + s * r, y + rise, c], [cx + s * r, y + rise, a]], [s * out, up, 0]);
    b.face('roof', [[cx - half, y, z0], [cx + half, y, z0], [cx + r, y + rise, a], [cx - r, y + rise, a]], [0, up, -out]);
    b.face('roof', [[cx - half, y, z1], [cx + half, y, z1], [cx + r, y + rise, c], [cx - r, y + rise, c]], [0, up, out]);
    b.face('roof', [[cx - r, y + rise, a], [cx + r, y + rise, a], [cx + r, y + rise, c], [cx - r, y + rise, c]], [0, 1, 0]);
  };
  b.tint(plaster).box('wall', mid - 5.6, mid + 5.6, 8.9, 11.4, 11.6, 33, 'b');
  b.tint(stone).box('wall', mid - 6, mid + 6, 11.4, 11.75, 11.6, 33.4, '');
  hip(6, 11.6, 33.4, 11.75, 1.3, 3);
  b.tint('#c9cdc2').box('wall', mid - 2.9, mid + 2.9, 12, 15.2, 13, 31.6, 'b');
  b.window = [.8, WINDOW_KIND.hall];
  b.tint('#8ea2a0').front('glass', mid - .8, mid + .8, 12.9, 14.2, 12.95); arch(b, 'glass', mid, 14.2, .8, 12.95);
  for (const [x, f] of [[mid - 2.94, -1], [mid + 2.94, 1]] as const) for (let z = 14; z < 31; z += 2.4) {
    b.window = [.7 + random() * .3, WINDOW_KIND.hall]; b.tint('#8ea2a0').side('glass', x, z, z + 1.7, 13.1, 14.8, f);
  }
  b.tint(copper).box('metal', mid - 3.3, mid + 3.3, 15.2, 15.5, 12.6, 32, '');
  hip(3.3, 12.6, 32, 15.5, 1.4, 1.9);
  b.tint('#c3cbc6').cylinder('metal', mid, 16.9, 14.6, .06, 1.9, 5);
}

/** The lawn between Nara Park and the hall, turned with the season, its straight drive and the old pines beside it. */
export function museumLawn(b: CityMeshBuilder, summer: boolean): void {
  turf(b, summer); sloped(b, 'ground', -30, 30, LAWN.from, 40, .04, -LAWN_GRADE);
  // The gravel circle before the hall, its round island, and the drive on either side of it.
  const { x, z, radius, island } = LAWN.circle;
  gravel(b);
  sloped(b, 'ground', x - 4, x + 4, LAWN.from, z - radius + 2, .09, -LAWN_GRADE);
  sloped(b, 'ground', LAWN.drive - 3.4, LAWN.drive + 3.4, z + radius - 2, -1, .09, -LAWN_GRADE);
  sloped(b, 'ground', -13, 13, -7, 2.4, .08, -LAWN_GRADE);
  const at = (r: number, a: number, lift: number): Vec3 => { const u = x + r * Math.cos(a); return [u, lift - u * LAWN_GRADE, z + r * Math.sin(a)]; };
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12, c = a + Math.PI / 12;
    gravel(b); b.face('ground', [at(island, a, .1), at(radius, a, .1), at(radius, c, .1), at(island, c, .1)], [0, 1, 0]);
    turf(b, summer); b.face('ground', [at(0, 0, .42), at(island, a, .14), at(island, c, .14)], [0, 1, 0]);
  }
  // The pine wood round it, open along the drive.
  for (const [u, w, s] of [[-5, -70, 1.05], [-1, -73, .9], [-15, -14, 1.15], [-24, -6, 1.3], [-27, -26, 1.1], [-20, -36, 1.2], [-28, -48, 1.25], [-27, -68, 1.1],
    [-24, -83, 1], [16, -9, 1.2], [25, -18, 1.05], [14, -28, 1.15], [24, -38, 1.25], [18, -50, 1.1], [27, -60, 1.2], [20, -74, 1.05], [26, -86, 1.1]] as const)
    b.plant(FLORA_KIND.pine, u, -u * LAWN_GRADE, w, u + w, s, .13, .3, .08, Math.abs(Math.round(u * 13 + w)));
}

/** The museum's bronze hall (青銅器館) as it stood south of the main hall: a plain storehouse under one tiled roof, its
 * ridge across the road, joined to the main hall by a short link. Outline from OpenStreetMap, roof from the aerial. */
export function naraBronzeHall(b: CityMeshBuilder, random: Random): void {
  const wall = '#d5c49a', tile = '#565a5d', stone = '#9b9a91';
  b.tint(stone).box('wall', -14, -1, -1.6, 1.1, .2, 28, 'b');
  b.tint(wall).box('wall', -13.6, -1.4, 1.1, 7.2, .6, 27.6, 'bt');
  // The ridge runs back from the road, so the gable faces it.
  for (const [z, facing] of [[.6, -1], [27.6, 1]] as const) b.face('wall', [[-13.6, 7.2, z], [-1.4, 7.2, z], [-7.5, 11, z]], [0, 0, facing]);
  const run = Math.hypot(7.2, 4.5);
  for (const s of [-1, 1]) b.tint(tile).face('roof', [[-7.5 + s * 7.2, 6.62, -.4], [-7.5 + s * 7.2, 6.62, 28.6], [-7.5, 11.12, 28.6], [-7.5, 11.12, -.4]], [s * 4.5 / run, 7.2 / run, 0]);
  b.tint('#75797b').box('roof', -7.8, -7.2, 11, 11.6, -.4, 28.6);
  b.tint(stone).box('wall', -13.75, -1.25, 6.5, 6.9, .45, 27.75, '');
  for (const x of [-10.6, -7.5, -4.4]) { b.window = [random(), WINDOW_KIND.dark]; b.tint('#3b4446').front('glass', x - .55, x + .55, 3, 5.2, .56); }
  // The link to the main hall.
  b.tint(wall).box('wall', -1.4, 14, -1.6, 5.2, 9.8, 17.4, 'b');
  b.tint(tile).box('roof', -1.2, 14, 5.2, 5.6, 9.4, 17.8);
}

/** The museum's new hall of 1972 (Yoshimura Junzō; the west one of today's pair): one storey of ribbed concrete raised
 * off the ground like a storehouse, a flat strip along its middle and a wide sheet-metal roof falling away on each side. */
export function naraNewHall(b: CityMeshBuilder, random: Random): void {
  const roof = '#6b554e', concrete = '#a69c8b', shade = '#5b544a', floor = 2.6, eave = 7.2, top = 12.2, x0 = -20.8, x1 = 20.8, z0 = .3, z1 = 64.8;
  b.tint(shade).box('wall', x0 + 7, x1 - 7, -1.5, floor, z0 + 7, z1 - 7, 'bt');
  b.tint(concrete).box('wall', x0 + 3.4, x1 - 3.4, floor, top - 1.6, z0 + 3.4, z1 - 3.4, 't');
  // Level ribs, after the log walls of an old storehouse.
  b.tint('#8a8172');
  for (let y = floor + .5; y < eave + .6; y += .62) {
    b.front('wall', x0 + 3.4, x1 - 3.4, y, y + .12, z0 + 3.36);
    for (const s of [-1, 1] as const) b.side('wall', s * 17.44, z0 + 3.4, z1 - 3.4, y, y + .12, s);
  }
  b.window = [.7 + random() * .3, WINDOW_KIND.hall]; b.tint('#4a5457').front('glass', -3.2, 3.2, floor + .1, eave, z0 + 3.3);
  for (const s of [-1, 1]) {
    const edge = s < 0 ? x0 : x1, inner = s * 1.6, n = Math.hypot(19.2, top - eave);
    b.tint(roof).face('metal', [[edge, eave, z0], [edge, eave, z1], [inner, top, z1], [inner, top, z0]], [s * (top - eave) / n, 19.2 / n, 0]);
    b.tint('#47403a').face('wall', [[edge, eave - .3, z0], [edge, eave - .3, z1], [s * 17.4, eave + .55, z1], [s * 17.4, eave + .55, z0]], [0, -1, 0]);
    b.tint('#55443e').side('metal', edge, z0, z1, eave - .3, eave, s as -1 | 1);
    for (const [z, facing] of [[z0, -1], [z1, 1]] as const) {
      b.tint('#8f8575').face('wall', [[edge, eave - .3, z], [inner, eave - .3, z], [inner, top, z], [edge, eave, z]], [0, 0, facing]);
    }
  }
  b.tint('#7d7469').box('metal', -1.6, 1.6, top - .5, top - .1, z0, z1, 'b');
  b.tint(shade);
  for (let z = z0 + 8; z < z1 - 6; z += 8) for (const s of [-1, 1]) b.box('wall', s * 15.6 - .35, s * 15.6 + .35, -1.5, floor, z - .35, z + .35, 'bt');
}
