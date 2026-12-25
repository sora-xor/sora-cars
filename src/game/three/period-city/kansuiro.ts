import { type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { paperLamp } from './town-eaves';

/** Kansuirō at Tamanoo-bashi. Three registered buildings occupy the wedge
 * between Route 1 and the Haya-kawa. See world/research/arcade/hakone-route-1.md
 * for the survey descriptions, entrance photographs and aerial estimates.
 * +X faces back toward the bridge, -Z faces the road. */
type Random = () => number;
const timber = '#372722', plaster = '#d3b8a1', iron = '#494648', copper = '#496566';

/** A hipped skirt below the gable, with its plaster triangle visible from the bridge. */
function irimoya(b: CityMeshBuilder, x0: number, x1: number, z0: number, z1: number, y: number, metal: string) {
  const inset = (z1 - z0) * .21, eave = y + inset * .32, rise = (z1 - z0) * .145;
  const floor: Vec3[] = [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
  const upper: Vec3[] = [[x0 + inset, eave, z0 + inset], [x1 - inset, eave, z0 + inset],
    [x1 - inset, eave, z1 - inset], [x0 + inset, eave, z1 - inset]];
  b.tint(timber).box('wall', x0, x1, y - .2, y, z0, z1, 't');
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, a = floor[i]!, c = floor[j]!, length = Math.hypot(c[0] - a[0], c[2] - a[2]);
    const norm = Math.hypot(1, .32);
    b.tint(metal).face('roof', [a, c, upper[j]!, upper[i]!],
      [(c[2] - a[2]) * .32 / length / norm, 1 / norm, (a[0] - c[0]) * .32 / length / norm]);
  }
  const a = x0 + inset, c = x1 - inset, front = z0 + inset, back = z1 - inset, mid = (front + back) / 2;
  b.tint('#e7ddc8').gableEnds('wall', a, c, front, back, eave, rise);
  b.tint(timber).box('wall', a - .1, c + .1, eave, eave + rise, mid - .09, mid + .09);
  b.tint(metal).gableRoof('roof', a, c, front, back, eave, rise, .32);
  b.tint('#61594d').box('metal', a - .36, c + .36, eave + rise - .05, eave + rise + .2, mid - .14, mid + .14, '');
}

/** Enclosed timber galleries. The river-facing rooms wrap onto the street at the end of the hall. */
function gallery(b: CityMeshBuilder, random: Random, from: number, to: number, y: number, plane: number, river = false) {
  const bays = Math.max(1, Math.round((to - from) / 1.8)), span = (to - from) / bays;
  const strip = (key: 'glass' | 'wall', a: number, c: number, low: number, high: number, out: number) => {
    if (river) b.side(key, plane + out, a, c, y + low, y + high, 1);
    else b.front(key, a, c, y + low, y + high, plane - out);
  };
  const previous = b.shoji;
  b.shoji = true;
  for (let i = 0; i < bays; i++) {
    const x = from + i * span;
    b.window = [.48 + random() * .5, WINDOW_KIND.home];
    b.tint('#dac7ac');
    strip('glass', x + .07, x + span - .07, .52, 2.64, .045);
    b.tint(timber);
    strip('wall', x - .07, x + .07, .04, 3.1, .09);
    strip('wall', x + span / 2 - .027, x + span / 2 + .027, .52, 2.64, .1);
    if (y > 1) for (let k = 0; k < 4; k++) {
      const u = x + span * k / 4;
      strip('wall', u, u + .055, .14, .88, .28);
    }
  }
  b.shoji = previous;
  b.tint(timber);
  strip('wall', from, to, 2.14, 2.22, .13);
  strip('wall', from, to, .02, .18, .34);
  if (y > 1) strip('wall', from, to, .85, .95, .32);
  if (river) b.box('wall', plane, plane + .47, y + 2.91, y + 3.08, from - .07, to + .07, '');
  else b.box('wall', from - .07, to + .07, y + 2.91, y + 3.08, plane - .47, plane, '');
}

/** 1919 north wing. The roadside entrance is on the second floor above
 * the river. The projecting stack of rooms flanks a recessed plaster bay. */
export function kansuiro(b: CityMeshBuilder, random: Random): void {
  b.pattern = WALL_PATTERN.plain;
  b.tint('#6e635b').box('stone', -10.7, 10.7, -4.2, .48, 3, 18);
  b.tint(plaster).box('wall', -10.6, 10.6, .46, 9.98, 3.1, 17.9);
  b.tint(timber).box('wall', -10.6, -3.4, -.96, 9.98, 1.2, 3.12);
  for (const y of [.47, 3.61, 6.75]) {
    gallery(b, random, 3.18, 17.84, y, 10.6, true);
    gallery(b, random, -10.48, -3.53, y, 1.2);
  }
  gallery(b, random, -3.35, 10.48, 6.75, 3.1);
  for (const x of [-3.25, 3.55, 7.14, 10.45]) b.tint(timber).box('wall', x - .12, x + .12, .45, 6.91, 2.91, 3.13);
  irimoya(b, -11.42, 11.42, .38, 18.63, 9.93, iron);
  // Deep entrance canopy, front gable, a low step up from the road and a lit vestibule.
  b.tint('#968b7a').box('stone', -2.51, 3.3, -.7, .28, .1, 3.21);
  b.tint(timber).box('wall', -2.28, 3.18, .26, 3.46, 2.84, 3.2);
  b.window = [random(), WINDOW_KIND.lobby];
  b.tint('#805536').front('glass', -2.12, 3, .36, 3.28, 2.78);
  for (const x of [-2.15, -.42, 1.3, 3]) b.tint(timber).box('wall', x - .065, x + .065, .26, 3.29, 2.66, 2.81);
  for (const x of [-2.17, 3.03]) {
    b.tint(timber).box('wall', x - .135, x + .135, .21, 3.47, .47, .74);
    paperLamp(b, x + (x < 0 ? .54 : -.54), 3.28, .71, false, .76);
  }
  b.tint(timber).box('wall', -2.72, 3.58, 3.28, 3.5, .05, 3.16, '');
  b.tint('#cbbca2').face('wall', [[-2.55, 3.48, .17], [3.41, 3.48, .17], [.43, 4.62, .17]], [0, 0, -1]);
  for (const s of [-1, 1]) {
    const edge = .43 + 3.14 * s;
    b.tint(iron).face('roof', [[edge, 3.44, .03], [.43, 4.67, .03], [.43, 4.67, 3.16], [edge, 3.44, 3.16]],
      [s * .365, .931, 0]);
  }
  b.tint('#ffe3a2').flat('lamp', -.4, 1.25, 1.4, 1.61, 3.26, -1);
  // 1924 south hall behind the entrance, its higher copper roof seen upriver.
  b.tint(timber).box('wall', -4, 4, -3.4, 9, 17.75, 22);
  b.box('wall', -10.6, 10.6, -4.2, 11, 21, 36.8);
  b.box('wall', -1, 10.6, -4.2, 10.2, 36.76, 42.6);
  for (const y of [1.15, 4.29, 7.43]) gallery(b, random, 21.2, 36.6, y, 10.6, true);
  irimoya(b, -11.48, 11.48, 20.2, 37.48, 10.95, copper);
  irimoya(b, -1.7, 11.31, 36.34, 43.27, 10.17, copper);
}

/** The separate Taishō annex follows the next tangent of Route 1. */
export function kansuiroAnnex(b: CityMeshBuilder, random: Random): void {
  b.pattern = WALL_PATTERN.plain;
  b.tint('#75695a').box('stone', -9, 9, -2.2, .48, 1.2, 22);
  b.tint('#664937').box('wall', -8.96, 8.96, .46, 9.9, 1.34, 21.94);
  for (const y of [.47, 3.61, 6.75]) {
    gallery(b, random, -8.8, 8.8, y, 1.34);
    gallery(b, random, 1.51, 14.17, y, 8.96, true);
  }
  irimoya(b, -9.78, 9.78, .48, 22.75, 9.88, iron);
}
