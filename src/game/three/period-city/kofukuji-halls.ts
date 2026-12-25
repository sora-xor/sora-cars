import { FLORA_KIND } from './flora';
import type { CityMaterialKey, CityMeshBuilder, Vec3 } from './geometry';
import { poseAt, seeded, type PeriodCityCourse } from './layout';

/**
 * Kōfuku-ji's halls as they stood in 1986, north of Sanjō-dōri behind the pagoda. Centres, outlines and angles are
 * OpenStreetMap's; roof shapes are read from the GSI aerial survey of 1984-86 (gazo3) and ground heights from GSI's
 * elevation model. Wall heights, bays and colours are estimates (world/research/routes/nara-1986.md). The Central
 * Golden Hall standing there now was finished in 2018: in 1986 its site held the temporary hall of 1819.
 */
export type KofukujiHall = 'tokondo' | 'temporary' | 'lecture' | 'treasure' | 'hokuendo';
interface Site {
  /** East and north of the course's origin, metres. */
  readonly east: number; readonly north: number;
  /** The way its front looks. */
  readonly faces: 'south' | 'west';
  /** The roof's outline: along its front, and front to back. */
  readonly width: number; readonly depth: number;
  /** Ground above the road at the pagoda. */
  readonly ground: number;
}
export const KOFUKUJI_HALLS: Readonly<Record<KofukujiHall, Site>> = {
  tokondo: { east: 1218.5, north: 103.1, faces: 'west', width: 32, depth: 21.6, ground: 1.85 },
  temporary: { east: 1121.6, north: 138, faces: 'south', width: 30, depth: 22, ground: 2.6 },
  lecture: { east: 1121.7, north: 180.5, faces: 'south', width: 33, depth: 21, ground: 2.65 },
  treasure: { east: 1247.7, north: 172.4, faces: 'south', width: 40.8, depth: 36.4, ground: 2.45 },
  hokuendo: { east: 1007.8, north: 163.5, faces: 'south', width: 19.6, depth: 19.6, ground: 1.65 },
};
/** The pagoda, whose road height the grounds are measured from. */
const PAGODA = 1221;
/** The halls are built with the ground beside this point of the road. */
export const KOFUKUJI_CHUNK = 1150;
/** The temple's level ground: the road climbs 9 m past it from the pond, so a bank stands between them, highest at the
 * west. Along the road, then the bank's foot and brow and the far edge, metres from the road's centre. */
const TERRACE = { from: 985, to: 1290, foot: 55, brow: 69, back: 196, top: 1.6 } as const;

const PLASTER = '#e4ddcb', TILE = '#4b4d52', TILE_EDGE = '#6b6c6e', STONE = '#918a7d';
/** Unpainted old timber, and the worn vermilion that named the temporary hall 赤堂. */
const TIMBER = { frame: '#5a4335', shade: '#33261f', lattice: '#4b5f4c' }, RED = { frame: '#a44a30', shade: '#4a2219', lattice: '#50684c' };

function quad(b: CityMeshBuilder, key: CityMaterialKey, p: readonly [Vec3, Vec3, Vec3, Vec3], out: Vec3): void {
  const [a, c, , e] = p, u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const, v = [e[0] - a[0], e[1] - a[1], e[2] - a[2]] as const;
  let n: [number, number, number] = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(...n) || 1, s = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? -1 / l : 1 / l;
  n = [n[0] * s, n[1] * s, n[2] * s];
  b.face(key, p, n);
}

/** A tiled hipped roof centred on (0, z): concave slopes, corners turned up, the eaves' underside, the ridge and hips. */
export function hipped(b: CityMeshBuilder, z: number, ex: number, ez: number, wx: number, wz: number, eave: number, ridge: number): void {
  const long = ex >= ez, rx = long ? ex - ez : 0, rz = long ? 0 : ez - ex, steps = 3, cuts = 6;
  const height = (t: number) => eave + (ridge - eave) * (.62 * t + .38 * t * t);
  const at = (side: number, u: number, t: number, lift = 0): Vec3 => {
    const hx = rx + (ex - rx) * (1 - t), hz = rz + (ez - rz) * (1 - t), y = height(t) + .75 * u ** 4 * (1 - t) ** 3 + lift;
    return side === 0 ? [u * hx, y, z - hz] : side === 1 ? [hx, y, z + u * hz] : side === 2 ? [-u * hx, y, z + hz] : [-hx, y, z - u * hz];
  };
  const out: readonly Vec3[] = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
  for (let side = 0; side < 4; side++) {
    const o = out[side]!, wall = (u: number): Vec3 => side % 2 ? [o[0] * wx, eave + .25, z + (side === 1 ? u : -u) * wz] : [(side ? -u : u) * wx, eave + .25, z + o[2] * wz];
    for (let i = 0; i < cuts; i++) {
      const a = 2 * i / cuts - 1, c = 2 * (i + 1) / cuts - 1;
      for (let k = 0; k < steps; k++) {
        b.tint(k ? TILE : '#53555a');
        quad(b, 'roof', [at(side, a, k / steps), at(side, c, k / steps), at(side, c, (k + 1) / steps), at(side, a, (k + 1) / steps)], [o[0], 2, o[2]]);
      }
      b.tint(TILE_EDGE); quad(b, 'roof', [at(side, a, 0, -.34), at(side, c, 0, -.34), at(side, c, 0), at(side, a, 0)], o);
      b.tint('#3a2c25'); quad(b, 'wall', [at(side, a, 0, -.34), at(side, c, 0, -.34), wall(c), wall(a)], [0, -1, 0]);
    }
    // The raised course of tiles down each hip.
    for (let k = 0; k < steps; k++) {
      const p = at(side, 1, k / steps), q = at(side, 1, (k + 1) / steps), n = Math.SQRT1_2 * .3;
      const dx = Math.sign(p[0]) * n, dz = Math.sign(p[2] - z) * n;
      b.tint(TILE_EDGE);
      for (const s of [-1, 1])
        quad(b, 'roof', [[p[0] - s * dx, p[1], p[2] + s * dz], [q[0] - s * dx, q[1], q[2] + s * dz], [q[0], q[1] + .42, q[2]], [p[0], p[1] + .42, p[2]]], [-s * dx, .6, s * dz]);
    }
  }
  const half = Math.max(rx, rz) + .3;
  b.tint(TILE_EDGE);
  if (long) b.box('roof', -half, half, ridge - .1, ridge + .75, z - .32, z + .32); else b.box('roof', -.32, .32, ridge - .1, ridge + .75, z - half, z + half);
  for (const s of [-1, 1]) if (long) b.box('roof', s * half - .3, s * half + .3, ridge + .75, ridge + 1.5, z - .28, z + .28);
  else b.box('roof', -.28, .28, ridge + .75, ridge + 1.5, z + s * half - .3, z + s * half + .3);
}

/** Posts, plaster and brackets on all four sides, doors across the middle of the front and barred windows at its ends. */
function walls(b: CityMeshBuilder, z: number, hx: number, hz: number, low: number, top: number, bays: number, ends: number, paint: typeof TIMBER, porch: number): void {
  b.tint(PLASTER).box('wall', -hx, hx, low, top, z - hz + porch, z + hz, 'bt');
  if (porch) b.tint(paint.shade).flat('wall', -hx, hx, z - hz, z - hz + porch, top - .9, -1);
  const bay = 2 * hx / bays, front = z - hz + porch - .03;
  for (let i = 0; i < bays; i++) {
    const x = -hx + i * bay, door = i > 0 && i < bays - 1;
    if (door) {
      b.tint(paint.frame).front('wall', x + .25, x + bay - .25, low, low + 3.5, front);
      b.tint(paint.shade); b.front('wall', x + bay / 2 - .05, x + bay / 2 + .05, low, low + 3.5, front - .03);
      for (const y of [low + .9, low + 1.8, low + 2.7]) b.front('wall', x + .25, x + bay - .25, y, y + .07, front - .03);
    } else {
      b.tint(paint.lattice).front('wall', x + .5, x + bay - .5, low + 1.2, low + 3, front);
      b.tint(paint.shade); for (let u = x + .62; u < x + bay - .55; u += .26) b.front('wall', u, u + .11, low + 1.2, low + 3, front - .03);
    }
  }
  // The end bays of either flank carry barred windows too, between plain plaster.
  for (const s of [-1, 1] as const) for (const v of [-1, 1]) {
    const c = z + v * (hz - hz / ends);
    b.tint(paint.lattice).side('wall', s * (hx + .03), c - .9, c + .9, low + 1.2, low + 3, s);
  }
  // Tie beams, then bracket arms and the plaster between them.
  b.tint(paint.frame);
  for (const y of [low + 3.6, top - .95]) b.box('wall', -hx - .12, hx + .12, y, y + .34, z - hz - .12, z + hz + .12, '');
  b.box('wall', -hx - .55, hx + .55, top - .28, top, z - hz - .55, z + hz + .55, '');
  const post = (x: number, w: number) => b.tint(paint.frame).box('wall', x - .24, x + .24, low, top - .28, w - .24, w + .24, 'bt');
  const arm = (x: number, w: number) => b.tint(paint.shade).box('wall', x - .62, x + .62, top - .62, top - .3, w - .62, w + .62, 't');
  for (let i = 0; i <= bays; i++) for (const w of [z - hz, z + hz]) { post(-hx + i * bay, w); arm(-hx + i * bay, w); }
  for (let i = 1; i < ends; i++) for (const x of [-hx, hx]) { const w = z - hz + i * 2 * hz / ends; post(x, w); arm(x, w); }
}

function podium(b: CityMeshBuilder, z: number, hx: number, hz: number, top: number, steps: number): void {
  b.tint(STONE).box('stone', -hx, hx, -3, top - .16, z - hz, z + hz, 'bt');
  b.tint('#b1a998').box('stone', -hx - .12, hx + .12, top - .16, top, z - hz - .12, z + hz + .12);
  const count = Math.max(3, Math.round(top / .2));
  for (let i = 0; i < count; i++) b.tint(i % 2 ? '#a19a8b' : '#989182').box('stone', -steps, steps, -1, top - (i + 1) * top / (count + 1), z - hz - .12 - (i + 1) * .34, z - hz, 'kb');
}

/** Tōkondō (1415): a long hipped roof on dark old timber and white plaster, its front bay an open porch. */
function tokondo(b: CityMeshBuilder): void {
  podium(b, 0, 14.4, 9.4, 1.15, 3.4);
  walls(b, 0, 12.4, 7.2, 1.15, 7.2, 7, 4, TIMBER, 3);
  hipped(b, 0, 16, 10.8, 12.4, 7.2, 7.1, 13.6);
}
/** The temporary Central Golden Hall (1819), painted red and smaller than the podium it stood on. */
function temporary(b: CityMeshBuilder): void {
  podium(b, 0, 19.5, 14, 1.5, 4.4);
  walls(b, 0, 11.6, 7.8, 1.5, 7, 7, 4, RED, 0);
  hipped(b, 0, 15, 11, 11.6, 7.8, 6.9, 12.9);
}
/** The hall set up on the lecture hall's site in 1975, brought from Yakushi-ji. */
function lecture(b: CityMeshBuilder): void {
  podium(b, 0, 16, 10, .9, 3.6);
  walls(b, 0, 12.9, 7, .9, 6.9, 7, 4, TIMBER, 0);
  hipped(b, 0, 16.5, 10.5, 12.9, 7, 6.8, 12.8);
}
/** The treasure hall (1959): concrete, after the refectory that stood there, with its lower front hall before it. */
function treasure(b: CityMeshBuilder): void {
  const paint = { frame: '#7b5a48', shade: '#4a372d', lattice: '#5a6c58' };
  podium(b, -1, 19.6, 17.4, .9, 5);
  walls(b, 5.6, 17.2, 9, .9, 9.2, 9, 5, paint, 0);
  hipped(b, 5.6, 20.4, 12.6, 17.2, 9, 9.1, 15.4);
  walls(b, -11.6, 18, 3.6, .9, 5.7, 9, 2, paint, 0);
  b.tint(TILE).gableRoof('roof', -20.4, 20.4, -17, -6.6, 5.7, 2.7, .1); b.tint(PLASTER).gableEnds('wall', -18, 18, -15.2, -8, 5.7, 2);
  b.tint(TILE_EDGE).box('roof', -20.4, 20.4, 8.3, 8.9, -12.1, -11.5);
}
/** Hokuendō (about 1210): a single-storeyed octagon under a jewel. */
function hokuendo(b: CityMeshBuilder): void {
  const ring = (key: CityMaterialKey, tint: string, r0: number, y0: number, r1: number, y1: number, up = 0) => {
    b.tint(tint);
    for (let i = 0; i < 8; i++) {
      const a = (i + .5) * Math.PI / 4, c = a + Math.PI / 4, m = a + Math.PI / 8, f = 1 / Math.cos(Math.PI / 8);
      const at = (r: number, y: number, t: number): Vec3 => [r * f * Math.cos(t), y, r * f * Math.sin(t)];
      quad(b, key, [at(r0, y0, a), at(r0, y0, c), at(r1, y1, c), at(r1, y1, a)], [Math.cos(m), up, Math.sin(m)]);
    }
  };
  ring('stone', STONE, 7.9, -3, 7.9, 1.05); ring('stone', '#b1a998', 7.9, 1.05, 5.6, 1.05, 9);
  ring('wall', PLASTER, 5.7, 1.05, 5.7, 6);
  for (const y of [1.05, 3.9, 5.1]) ring('wall', TIMBER.frame, 5.8, y, 5.8, y + .36);
  ring('wall', TIMBER.shade, 5.8, 5.46, 7.2, 6.1);
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) * Math.PI / 4, r = 5.8 / Math.cos(Math.PI / 8);
    b.tint(TIMBER.frame).cylinder('wall', r * Math.cos(a), 1.05, r * Math.sin(a), .25, 4.9, 8, false);
  }
  // Doors on the four main sides, barred windows between them. The octagon's sides face south, west, north and east.
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, dx = Math.sin(a), dz = -Math.cos(a), r = 5.75, half = i % 2 ? 1.1 : 1.5, low = i % 2 ? 2.2 : 1.41, high = 3.9;
    const at = (u: number, y: number): Vec3 => [dx * r - dz * u, y, dz * r + dx * u];
    b.tint(i % 2 ? TIMBER.lattice : TIMBER.frame).face('wall', [at(-half, low), at(half, low), at(half, high), at(-half, high)], [dx, 0, dz]);
  }
  ring('wall', '#3a2c25', 5.7, 6.2, 9.8, 5.95, -9); ring('roof', TILE_EDGE, 9.8, 5.95, 9.8, 6.3);
  for (const [r0, y0, r1, y1] of [[9.8, 6.3, 6.4, 7.6], [6.4, 7.6, 3.2, 9.6], [3.2, 9.6, .7, 11.9]] as const) ring('roof', TILE, r0, y0, r1, y1, 2);
  b.tint('#5b5546').cylinder('metal', 0, 11.8, 0, .8, .5, 8); b.tint('#a9854a').cylinder('metal', 0, 12.3, 0, .42, 1, 8);
}

const BUILD: Readonly<Record<KofukujiHall, (b: CityMeshBuilder) => void>> = { tokondo, temporary, lecture, treasure, hokuendo };

/** Where a hall stands in the course's frame (+x is west, +z north), and the height of its ground. */
export function kofukujiPlace(course: PeriodCityCourse, hall: KofukujiHall): { x: number; y: number; z: number; yaw: number } {
  const site = KOFUKUJI_HALLS[hall];
  return { x: -site.east, y: poseAt(course, PAGODA).y + site.ground, z: site.north, yaw: site.faces === 'west' ? -Math.PI / 2 : 0 };
}

function terrace(b: CityMeshBuilder, course: PeriodCityCourse): void {
  const top = poseAt(course, PAGODA).y + TERRACE.top, summer = !!course.storySummer, random = seeded(710);
  const at = (p: number, lateral: number, y: (road: number) => number): Vec3 => {
    const s = poseAt(course, p);
    return [s.x + Math.cos(s.heading) * lateral, y(s.y), s.z - Math.sin(s.heading) * lateral];
  };
  b.frame(0, 0, 0, 0);
  for (let p = TERRACE.from; p < TERRACE.to; p += 15.25) {
    const q = p + 15.25, low = (road: number) => Math.min(top, road + .2), level = () => top;
    b.colour.setRGB(summer ? .5 : .66, summer ? 1.05 : .74, .34);
    quad(b, 'ground', [at(p, TERRACE.foot, low), at(q, TERRACE.foot, low), at(q, TERRACE.brow, level), at(p, TERRACE.brow, level)], [0, 1, 0]);
    b.colour.setRGB(1.9, 1.75, 1.35);
    quad(b, 'ground', [at(p, TERRACE.brow, level), at(q, TERRACE.brow, level), at(q, TERRACE.back, level), at(p, TERRACE.back, level)], [0, 1, 0]);
    for (let i = 0; i < 4; i++) {
      const u = random(), [x, y, z] = at(p + random() * 15, TERRACE.foot + 1.5 + u * 11, road => low(road) + (top - low(road)) * (1.5 + u * 11) / 14);
      b.plant(FLORA_KIND.bush, x, y - .1, z, random() * 6.28, 1.3 + random() * .9, .12 + random() * .08, .2 + random() * .1, .05, Math.floor(random() * 1000));
    }
  }
  // Old pines and maples up the bank, clear of the view to the Eastern Golden Hall between the pagoda and Nan'endō.
  for (const [from, to] of [[988, 1080], [1244, 1288]] as const) for (let p = from, i = 0; p < to; p += 7.5, i++) {
    const back = [1.5, 8, 15][i % 3]! + random() * 3, u = Math.min(1, back / (TERRACE.brow - TERRACE.foot));
    const [x, y, z] = at(p + random() * 3, TERRACE.foot + back, road => Math.min(top, road + .2) * (1 - u) + top * u);
    const pine = i % 3 !== 1, warm = random();
    b.plant(pine ? FLORA_KIND.pine : FLORA_KIND.maple, x, y - .15, z, random() * 6.28, pine ? 1.1 + random() * .4 : .95 + random() * .3,
      pine ? .13 : summer ? .17 : .6 + warm * .25, pine ? .28 : summer ? .4 : .12 + warm * .22, .07, Math.floor(random() * 1000));
  }
}

export function kofukujiHalls(b: CityMeshBuilder, course: PeriodCityCourse): void {
  terrace(b, course);
  for (const hall of Object.keys(BUILD) as KofukujiHall[]) {
    const { x, y, z, yaw } = kofukujiPlace(course, hall);
    b.frame(x, y, z, yaw);
    BUILD[hall](b);
  }
  b.frame(0, 0, 0, 0);
}
