import { PAPER_LIGHT, type CityMeshBuilder, type Vec3 } from './geometry';
import { poseAt, type PeriodCityLayout } from './layout';

export const REAR_BRIDGE = -54;

const HALF = 16, BAYS = 24, EDGE = 2.08;
const SIDES = [-1, 1] as const;
const RED = '#fa4127', OXBLOOD = '#952832', TIMBER = '#40212a', IRON = '#262132', GOLD = '#f3af50';
const deck = (x: number) => 2.2 - 2.7 * (x / HALF) ** 2;

/** The thick timber ribs, deck and lacquered rails share their joints. Each is a solid section
 * between two successive posts, including the bottom faces visible from the river bend. */
function span(b: CityMeshBuilder, a: number, c: number, index: number): void {
  const lo = deck(a), hi = deck(c), slope = (hi - lo) / (c - a), up = 1 / Math.hypot(1, slope);
  const beam = (z: number, radius: number, bottom: number, top: number, paint: string, edge: string, shade: string) => {
    const l = z - radius, r = z + radius;
    const al = lo + bottom, ah = lo + top, cl = hi + bottom, ch = hi + top;
    b.colour.set(paint);
    b.face('floodlit', [[a, al, l], [c, cl, l], [c, ch, l], [a, ah, l]], [0, 0, -1]);
    b.face('floodlit', [[a, al, r], [c, cl, r], [c, ch, r], [a, ah, r]], [0, 0, 1]);
    b.tint(edge).face('metal', [[a, ah, l], [c, ch, l], [c, ch, r], [a, ah, r]], [-up * slope, up, 0]);
    b.tint(shade).face('metal', [[a, al, l], [c, cl, l], [c, cl, r], [a, al, r]], [up * slope, -up, 0]);
  };
  beam(0, 2.36, -.32, 0, '#ca3827', index % 2 ? '#8a4538' : '#7e3a30', TIMBER);
  for (const s of SIDES) {
    const z = s * EDGE;
    beam(s * 1.76, .33, -1.28, -.47, index % 3 ? '#803038' : '#712a37', TIMBER, '#24192b');
    beam(z, .16, -.67, -.31, TIMBER, OXBLOOD, IRON);
    beam(z, .17, .02, .26, '#e13825', '#ff7347', OXBLOOD);
    beam(z, .105, .71, .91, RED, '#ff9461', OXBLOOD);
    beam(z, .136, 1.38, 1.63, RED, '#ff9b68', '#af1f1b');
    // The sunset catches the proud bead of varnish, continuous along the top rail.
    const face = z + s * .14;
    b.colour.setRGB(.75, .102, .025);
    b.face('lamp', [[a, lo + 1.58, face], [c, hi + 1.58, face], [c, hi + 1.635, face], [a, lo + 1.635, face]], [0, 0, s]);
  }
  b.tint(TIMBER).box('metal', a - .093, a + .093, lo - .62, lo - .295, -2.4, 2.4, 't');
  for (const s of SIDES) {
    b.tint('#ae3233').front('metal', a - .087, a + .087, lo - .595, lo - .32, s * 2.41, s);
    b.tint(GOLD).front('metal', a - .041, a + .041, lo - .51, lo - .43, s * 2.415, s);
  }
}

/** The dark bronze gibōshi in the Nikkō illustration. A stepped collar, a bulb and a tiny
 * upright tip stay distinct against the distant mountain when the rail is foreshortened. */
function finial(b: CityMeshBuilder, x: number, y: number, z: number): void {
  const profile = [[.32, 0], [.29, .23], [.18, .32], [.275, .43], [.31, .59], [.235, .72], [.065, .84], [.035, .95]] as const;
  for (let j = 1; j < profile.length; j++) {
    const [r0, h0] = profile[j - 1]!, [r1, h1] = profile[j]!;
    const dy = (r0 - r1) / (h1 - h0), f = 1 / Math.hypot(1, dy);
    const point = (a: number, r: number, h: number): Vec3 => [x + r * Math.cos(a), y + h, z + r * Math.sin(a)];
    b.colour.set(j === 2 || j === 7 ? GOLD : j === 5 ? '#544052' : IRON);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, c = (i + 1) * Math.PI / 4, mid = (a + c) / 2;
      b.face('metal', [point(a, r0, h0), point(c, r0, h0), point(c, r1, h1), point(a, r1, h1)],
        [f * Math.cos(mid), dy * f, f * Math.sin(mid)]);
    }
  }
}

function upright(b: CityMeshBuilder, x: number, i: number): void {
  const y = deck(x), major = i === 0 || i === 3 || i === BAYS / 2 || i === BAYS - 3 || i === BAYS;
  const h = y + (major ? 1.89 : 1.45), r = major ? .285 : .111;
  for (const s of SIDES) {
    const z = s * EDGE;
    b.tint(RED).box('floodlit', x - r, x + r, y - .025, h, z - r, z + r, 'bt');
    b.tint('#ff8745').front('metal', x - r, x - r + .048, y + .05, h, z + s * (r + .004), s);
    if (major) {
      b.tint(OXBLOOD).box('metal', x - .327, x + .327, y - .18, y + .22, z - .327, z + .327, 'b');
      b.tint(GOLD).box('metal', x - .31, x + .31, h - .068, h + .02, z - .31, z + .31, 'b');
      finial(b, x, h + .02, z);
    } else {
      // A brass stud with a patinated copper backing on every rail joint.
      b.tint('#79282a').front('metal', x - .105, x + .105, y + 1.383, y + 1.61, s * 2.23, s);
      b.tint(GOLD).front('metal', x - .045, x + .045, y + 1.45, y + 1.54, s * 2.236, s);
    }
  }
}

/** A lantern set apart from the railing on each granite cheek of the approach. */
function landingLight(b: CityMeshBuilder, x: number, z: number): void {
  b.tint('#716275').box('granite', x - .32, x + .32, -.52, .03, z - .32, z + .32);
  b.tint('#756a74').box('granite', x - .16, x + .16, .01, 1.46, z - .16, z + .16);
  b.tint('#928078').box('granite', x - .34, x + .34, 1.4, 1.57, z - .34, z + .34);
  b.colour.setRGB(1.62, .73, .175);
  b.paperLight(PAPER_LIGHT.andon, () => b.box('lamp', x - .26, x + .26, 1.56, 2.17, z - .26, z + .26, 'bt'));
  b.tint(IRON).box('metal', x - .42, x + .42, 2.15, 2.25, z - .42, z + .42, '');
  for (const s of SIDES) {
    b.face('roof', [[x - .42, 2.25, z + s * .42], [x + .42, 2.25, z + s * .42], [x, 2.55, z]], [0, .814, s * .581]);
    b.face('roof', [[x + s * .42, 2.25, z - .42], [x + s * .42, 2.25, z + .42], [x, 2.55, z]], [s * .581, .814, 0]);
  }
  b.tint(GOLD).cylinder('metal', x, 2.5, z, .065, .19, 6);
}

function abutment(b: CityMeshBuilder, end: number): void {
  // Large uneven stone courses below a pair of inset cedar trestles, leaving an open central span.
  const x = end * 11.8;
  for (let j = 0; j < 7; j++) {
    const reach = 2.43 - .145 * j, y = -8.15 + j * .79;
    b.tint(j % 2 ? '#786772' : '#645b6b').box('stone', x - reach, x + reach, y, y + .8, -reach - .79, reach + .79);
    for (const s of SIDES) {
      const joint = x + (j % 2 ? .42 : -.51);
      b.tint('#322735').front('stone', joint - .033, joint + .033, y, y + .79, s * (reach + .8), s);
    }
  }
  b.tint('#8e7777').box('stone', x - 1.53, x + 1.53, -2.65, -2.31, -2.45, 2.45);
  const y = deck(x);
  for (const s of SIDES) {
    const z = 1.66 * s;
    b.tint(TIMBER).box('metal', x - .47, x + .47, -2.32, y - .93, z - .39, z + .39, 'bt');
    b.tint('#713032').box('metal', x - .73, x + .73, y - 1.71, y - 1.35, z - .46, z + .46, '');
    b.tint('#411d30').box('metal', x - 1.13, x + 1.13, y - 1.47, y - 1.04, z - .48, z + .48, '');
  }
  b.tint(OXBLOOD).box('metal', x - .45, x + .45, -2.32, -2.05, -2.08, 2.08);
  const landing = end * 16.51;
  b.tint('#715869').box('stone', landing - .72, landing + .72, -7.94, -.51, -2.38, 2.38);
  for (let i = 0; i < 3; i++) {
    const step = end * (16.2 + .4 * i);
    b.tint('#a58984').box('stone', step - .2, step + .2, -.55, -.37 + .14 * i, -2.51, 2.51);
  }
  for (const s of SIDES) landingLight(b, end * 16.79, s * 2.42);
}

/** A footbridge across Nikkō's ravine. Turn its own frame into the valley, with
 * the rear span following the outside of the hairpin. The entire approach stays beyond the kerb.
 * Only the chunk containing the entrance station emits the structure. */
export function valleyBridge(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number, p: number, side: -1 | 1): void {
  if (p < from || p >= to) return;
  const at = poseAt(layout.course, p), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const throwAlong = p === REAR_BRIDGE ? -3 : 5;
  const offset = side * (at.width + 19.5);
  b.frame(at.x + c * offset + s * throwAlong / 2, at.y, at.z - s * offset + c * throwAlong / 2,
    at.heading - Math.atan2(throwAlong, side * 2 * HALF));
  const pitch = 2 * HALF / BAYS;
  for (let i = 0; i <= BAYS; i++) {
    const x = i * pitch - HALF;
    if (i < BAYS) span(b, x, x + pitch, i);
    upright(b, x, i);
  }
  for (const end of SIDES) abutment(b, end);
}
