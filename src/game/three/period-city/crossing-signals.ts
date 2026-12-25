import type { CityMeshBuilder, Vec3 } from './geometry';
import type { PeriodSide } from './layout';

const STEEL = '#7b8489', ALLOY = '#b0b4aa', SEAM = '#373b3e', RUBBER = '#171c21';
const LENS_Y = 5.12, POLE_Z = -1.2;
export const STOP_GLASS = '#d92a1c', STOP_FIGURE = '#ffeede';
const WALK_GLASS = '#1c3b3c', WALK_FIGURE = '#5f7571';

/** Domed incandescent lens inside a black seal. The deep half hood has
 * a painted outside and a dark underside visible from the driver's seat. */
function lens(b: CityMeshBuilder, x: number, colour: string, lit: boolean): void {
  const segments = 16, step = Math.PI * 2 / segments;
  const ring = (r: number, z: number) => Array.from({ length: segments }, (_, i): Vec3 =>
    [x + r * Math.cos(i * step), LENS_Y + r * Math.sin(i * step), z]);
  const glass = ring(.157, -1.375), core = ring(.106, -1.392), seal = ring(.193, -1.366);
  const hood = ring(.184, -1.597);
  const previous = b.animation;
  // Steady daylight emitters stay visible in the golden hours when the
  // street lamps switch off. The two unlit glasses take the street light.
  if (lit) b.animation = [0, 3];
  const key = lit ? 'lamp' : 'metal';
  for (let i = 0; i < segments; i++) {
    const j = (i + 1) % segments, angle = (i + .5) * step, u = Math.cos(angle), v = Math.sin(angle);
    b.tint(colour).face(key, [[x, LENS_Y, -1.398], core[i]!, core[j]!], [.06 * u, .06 * v, -.998]);
    b.colour.multiplyScalar(lit ? .72 : .58);
    b.face(key, [core[i]!, glass[i]!, glass[j]!, core[j]!], [.316 * u, .316 * v, -.949]);
    b.tint(RUBBER).face('metal', [glass[i]!, seal[i]!, seal[j]!, glass[j]!], [.242 * u, .242 * v, -.97]);
    if (i < segments / 2) {
      const visor = [seal[i]!, hood[i]!, hood[j]!, seal[j]!];
      b.face('metal', visor, [-u, -v, 0]);
      b.tint(STEEL).face('metal', visor, [u, v, 0]);
    }
  }
  b.animation = previous;
}

/** The two aspects of a filament pedestrian signal toward the opposite kerb. A
 * lamp behind the whole coloured glass left the figure clear: white on a lit
 * red (or green) field. The coloured figure on black came with the LED heads,
 * whose standard dates from 1996. The walking aspect below stays unlit for the
 * full race, its glass a dull blue-green in the street light. */
function pedestrianHead(b: CityMeshBuilder, pole: number, side: PeriodSide): void {
  const x = pole - side * .07, face = x - side * .122, z = POLE_Z + .38, out = side === 1 ? -1 : 1;
  for (const h of [2.54, 3.05]) b.tint(STEEL).box('metal', pole - .04, pole + .04, h, h + .06, POLE_Z, z, '');
  b.tint(ALLOY).box('metal', x - .115, x + .115, 2.45, 3.2, z - .186, z + .186, '');
  for (const h of [2.49, 2.85]) {
    b.tint(RUBBER).side('metal', face, z - .155, z + .155, h, h + .30, out);
    b.tint(SEAM).box('metal', face - .12, face + .12, h + .30, h + .325, z - .17, z + .17, '');
  }
  const pane = (key: 'lamp' | 'metal', depth: number, offset: number, half: number, lo: number, hi: number) =>
    b.side(key, face - side * depth, z + offset - half, z + offset + half, lo, hi, out);
  b.tint(WALK_GLASS); pane('metal', .004, 0, .137, 2.508, 2.772);
  // Mid-stride: one leg forward and an arm behind.
  b.tint(WALK_FIGURE);
  const walk = (offset: number, half: number, lo: number, hi: number) => pane('metal', .008, offset, half, 2.49 + lo, 2.49 + hi);
  walk(0, .029, .209, .262); walk(0, .036, .112, .201);
  walk(-.052, .013, .121, .188); walk(.054, .013, .14, .188);
  walk(-.038, .017, .034, .112); walk(.036, .017, .056, .112); walk(.068, .017, .034, .062);
  const previous = b.animation;
  b.animation = [0, 3];
  b.tint(STOP_GLASS); pane('lamp', .004, 0, .137, 2.868, 3.132);
  b.tint(STOP_FIGURE);
  const bar = (offset: number, half: number, lo: number, hi: number) => pane('lamp', .008, offset, half, 2.85 + lo, 2.85 + hi);
  bar(0, .03, .209, .264);
  bar(0, .045, .222, .235);
  bar(0, .036, .108, .201);
  for (const s of [-1, 1]) {
    bar(s * .052, .011, .106, .19);
    bar(s * .022, .015, .033, .108);
  }
  b.animation = previous;
  // Yellow push-button box on the crossing side of the pole.
  b.tint('#c59233').box('metal', pole - .09, pole + .09, 1.12, 1.39, POLE_Z + .07, POLE_Z + .20, '');
  b.tint(RUBBER).front('metal', pole - .054, pole + .054, 1.17, 1.278, POLE_Z + .205, 1);
  b.tint('#c0402b').box('metal', pole - .032, pole + .032, 1.19, 1.254, POLE_Z + .205, POLE_Z + .23, '');
}

/** One horizontal head from each kerb. Shorten the arms on narrow streets
 * so the housings still have the gap they have on a seven-metre road. */
export function crossingSignals(b: CityMeshBuilder, width: number): void {
  const arm = Math.min(1, (width - .1) / 3.4);
  for (const side of [-1, 1] as const) {
    const pole = side * (width + 1), head = pole - side * (side < 0 ? 4.2 : 2.6) * arm;
    b.tint(STEEL).cylinder('metal', pole, 0, POLE_Z, .094, 5.8, 10);
    b.tint('#646662').cylinder('metal', pole, 0, POLE_Z, .16, .44, 10);
    for (const y of [.44, 5.38, 5.72]) b.tint(ALLOY).cylinder('metal', pole, y, POLE_Z, .116, .095, 10);
    // Cantilever and suspension brackets. A diagonal stay ends at the
    // inner clamp, with the pivot free to set the head angle.
    const tip = head - side * .51, clamp = head + side * .42;
    b.tint(STEEL).box('metal', Math.min(pole, tip), Math.max(pole, tip), 5.37, 5.48, -1.254, -1.146, '');
    for (const z of [-1.224, -1.176]) {
      b.face('metal', [[pole, 5.74, z], [pole, 5.79, z], [clamp, 5.49, z], [clamp, 5.44, z]], [0, 0, z < POLE_Z ? -1 : 1]);
    }
    for (const x of [clamp, head - side * .42]) b.tint(ALLOY).box('metal', x - .04, x + .04, 5.29, 5.51, -1.28, -1.12, '');
    b.tint(SEAM).box('metal', head - .647, head + .647, 4.91, 5.33, -1.308, -1.034, '');
    // Positive X is the driver's left. The through movement stays green.
    for (const [dx, colour] of [[.42, '#3cf0a0'], [0, '#4a3a18'], [-.42, '#40141a']] as const) {
      const x = head + dx;
      b.tint(ALLOY).box('metal', x - .205, x + .205, 4.905, 5.335, -1.36, -1.29, 'k');
      lens(b, x, colour, dx > 0);
    }
    pedestrianHead(b, pole, side);
  }
}
