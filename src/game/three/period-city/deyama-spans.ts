import { DEYAMA, DEYAMA_DRIVE, DEYAMA_RAIL as RAIL, DEYAMA_WIRE as WIRE, suspensionZ as zAt } from './deyama-plan';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { poseAt, type PeriodCityLayout, type PeriodCityPose } from './layout';
import { siteBoard } from './signs';
import { face } from './valley-bank';
import { deyamaBanks } from './deyama-banks';

const STEEL = '#496362', RIM = '#789289', IRON = '#414344';
const SIDES = [-1, 1] as const;
const START = -10, END = START - 61;

/** Prismatic railings, bracing and sloping chords, including the faces
 * visible at shallow angles from the road under the bridge. */
function beam(b: CityMeshBuilder, a: Vec3, c: Vec3, half: number) {
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2];
  const r = Math.hypot(dx, dy), l = Math.hypot(r, dz);
  const u: Vec3 = r ? [-dy / r, dx / r, 0] : [0, 1, 0];
  const v: Vec3 = [-u[1] * dz / l, u[0] * dz / l, r / l];
  function corner(p: Vec3, s: number, t: number): Vec3 {
    return [p[0] + half * (s * u[0] + t * v[0]), p[1] + half * (s * u[1] + t * v[1]), p[2] + half * t * v[2]];
  }
  for (const sign of SIDES) {
    b.face('floodlit', [corner(a, sign, -1), corner(c, sign, -1), corner(c, sign, 1), corner(a, sign, 1)],
      [sign * u[0], sign * u[1], 0]);
    b.face('floodlit', [corner(a, -1, sign), corner(c, -1, sign), corner(c, 1, sign), corner(a, 1, sign)],
      [sign * v[0], sign * v[1], sign * v[2]]);
  }
}

/** One through span between the bearings. The sloping end posts cut
 * back the upper chord by a panel at either end. Intermediate diagonals
 * cross without the regular verticals of an ordinary girder. */
function ironBridge(b: CityMeshBuilder) {
  const panels = 12, post = (i: number) => START - 61 * i / panels, low = RAIL - .47, high = RAIL + 5.89;
  for (const side of SIDES) {
    const z = 2.21 * side;
    b.tint(STEEL).box('metal', END, START, low - .35, low + .13, z - .15, z + .15, '');
    b.box('metal', post(panels - 1), post(1), high - .34, high + .1, z - .22, z + .22, '');
    b.tint(RIM).box('floodlit', END, START, low + .12, low + .17, z - .24, z + .24, '');
    b.box('floodlit', post(panels - 1), post(1), high + .09, high + .15, z - .27, z + .27, '');
    for (let i = 0; i < panels; i++) {
      const x = post(i), next = post(i + 1);
      b.tint(STEEL);
      if (i < panels - 1) beam(b, [x, low, z - .06], [next, high - .13, z - .06], i ? .095 : .197);
      if (i > 0) beam(b, [x, high - .13, z + .06], [next, low, z + .06], i < panels - 1 ? .095 : .197);
      b.tint('#566d6b').box('metal', x - .23, x + .23, low - .16, low + .28, z - .19, z + .19);
      // Walk alongside the track and its high, thin rail.
      b.tint(IRON).box('metal', x - .032, x + .032, RAIL - .1, RAIL + 1.04, z * .87 - .03, z * .87 + .03);
      if (i && i < panels - 1) {
        b.tint(STEEL);
        beam(b, [x, high - .14, z], [next, high - .14, -z], .059);
      }
    }
    for (const y of [RAIL + .46, RAIL + 1.04])
      b.tint(IRON).box('metal', END, START, y, y + .045, z * .87 - .02, z * .87 + .02);
    b.tint('#5a594c').box('metal', END, START, RAIL - .18, RAIL - .11, z * .74 - .24, z * .74 + .24, '');
  }
  for (let i = 0; i <= panels; i++) {
    const x = post(i);
    b.tint(STEEL).box('metal', x - .17, x + .17, low - .28, low + .1, -2.1, 2.1, '');
    if (i === 0 || i === panels) continue;
    b.box('metal', x - .103, x + .103, high - .24, high + .06, -2.21, 2.21, '');
    if (i % 2) b.tint(IRON).cylinder('metal', x, WIRE, 0, .047, high - WIRE, 6);
    for (const side of SIDES)
      beam(b, [x, high - 1.1, side * 2.19], [x, high - .16, side * 1.34], .09);
  }
}

/** Plate girder across the road. Support the far bearing from the valley
 * wall and leave the open floor beams visible between the plates. */
function overpass(b: CityMeshBuilder, w: number) {
  const seat = 6.52, inner = w + 2.05, length = 18.1;
  for (const s of SIDES) {
    const a = s < 0 ? -11.15 : inner, c = s < 0 ? -inner : 8.9;
    b.tint('#807e72').box('stone', a, c, s < 0 ? -12 : -1.8, seat, -2.95, 2.95);
    b.tint('#c9bd9d').box('stone', a - .15, c + .15, seat - .44, seat, -3.06, 3.06, '');
    b.tint('#98938c').box('stone', a - .09, c + .09, 0, .87, -3.04, 3.04);
    for (const side of SIDES) {
      const x = s * (inner + .79), z = side * 1.7;
      b.tint(IRON).box('metal', x - .48, x + .48, seat, seat + .23, z - .39, z + .39);
    }
    const z = s * 1.7;
    b.tint(STEEL).box('floodlit', START, START + length, seat + .23, RAIL + .44, z - .094, z + .094, '');
    for (const h of [seat + .2, RAIL + .42])
      b.tint(RIM).box('floodlit', START, START + length, h, h + .075, z - .19, z + .19, '');
    for (let i = 0; i <= 13; i++) {
      const x = START + length * i / 13;
      b.tint('#90a894').box('floodlit', x - .047, x + .047, seat + .27, RAIL + .43, z - .16, z + .16, '');
      if (s === -1) b.tint(STEEL).box('metal', x - .104, x + .104, RAIL - .99, RAIL - .4, -1.7, 1.7, '');
    }
    // Lamps beneath the crossbeams throw warm light along the masonry.
    const x = s * (w + .27);
    b.tint(IRON).box('metal', x - .24, x + .24, 7.09, 7.4, -1.1, 1.1, '');
    b.colour.setRGB(2.7, 1.62, .73);
    b.box('lamp', x - .18, x + .18, 6.96, 7.08, -.91, .91, '');
    b.wallLamp(x, 6.9, 0, .91, DEYAMA);
  }
  b.tint('#716758').box('stone', END - 3.45, END + 1.4, -20, 7.04, -3.06, 3.06);
  b.tint('#958c7d').box('stone', END - 3.74, END + 1.6, 6.99, 7.44, -3.36, 3.36, '');
}

/** Dark voussoirs and a dressed masonry head over a single-track bore.
 * The black recess behind the portal masks the moving train's ends. */
export function deyamaPortal(b: CityMeshBuilder, x: number, direction: -1 | 1) {
  const back = x - direction * 6.4, seat = RAIL - .55, spring = RAIL + 3.18, radius = 2.39;
  const at = (i: number, r: number, d: number): Vec3 =>
    [x + direction * d, spring + r * Math.sin(i * Math.PI / 16), r * Math.cos(i * Math.PI / 16)];
  const lo = Math.min(back, x), hi = Math.max(back, x);
  for (const side of SIDES) {
    const z = 3.67 * side;
    face(b.tint('#716a5e'), 'stone', [[x, spring, side * radius], [x, spring, side * 4.95],
      [x, spring + 3.6, side * radius * 2.07]], [direction, 0, 0]);
    b.tint('#696964').box('stone', lo, hi, seat, spring, z - 1.28, z + 1.28);
    b.tint('#968f7f').box('stone', x - .21, x + .21, seat, spring, 2.64 * side - .25, 2.64 * side + .25);
  }
  for (let i = 0; i < 16; i++) {
    const a = at(i, radius, 0), c = at(i + 1, radius, 0), q = (i + .5) * Math.PI / 16;
    b.tint('#514b45');
    face(b, 'stone', [a, c, at(i + 1, radius, -6.4), at(i, radius, -6.4)], [0, -Math.sin(q), -Math.cos(q)]);
    b.tint('#716a5e');
    face(b, 'stone', [a, c, [x, spring + 3.6, c[2] * 2.07], [x, spring + 3.6, a[2] * 2.07]], [direction, 0, 0]);
    b.tint(i % 2 ? '#b1a697' : '#94897a');
    face(b, 'stone', [at(i, radius, .11), at(i + 1, radius, .11), at(i + 1, radius + .48, .11),
      at(i, radius + .48, .11)], [direction, 0, 0]);
  }
  b.tint('#b0a391').box('stone', lo - .25, hi + .25, spring + 3.59, spring + 4, -5.22, 5.22, '');
  b.tint('#090914').side('metal', back, -4.98, 4.98, seat, spring + 3.67, direction);
}

function permanentWay(b: CityMeshBuilder) {
  b.tint('#594e45').box('ground', 8.09, 16, -.32, RAIL - .4, -2.43, 2.43);
  b.tint('#58554f').box('stone', END - 12.9, END - .8, -.46, RAIL - .4, -2.61, 2.61);
  for (let x = -84; x <= 15; x += .79)
    b.tint('#675446').box('metal', x - .102, x + .102, RAIL - .41, RAIL - .15, -1.29, 1.29, '');
  for (const z of [-.7175, .7175])
    b.tint('#998981').box('metal', -84, 16, RAIL - .15, RAIL, z - .05, z + .05, '');
  b.tint('#7d6256').box('metal', -84, 16, WIRE, WIRE + .037, -.024, .024, '');
  for (const x of [-78, -7, 9]) {
    b.tint('#798077').cylinder('metal', x, RAIL - .4, 2.02, .11, 6.43, 8);
    b.box('metal', x - .065, x + .065, WIRE + .65, WIRE + .79, -.43, 2.03, '');
    b.box('metal', x - .038, x + .038, WIRE, WIRE + .66, -.041, .041, '');
  }
  deyamaPortal(b, 13.6, -1);
  deyamaPortal(b, -80.1, 1);
}

/** The privately accessed suspension bridge, downstream of the rail crossing.
 * Both bridges appear together in June 1981 photos from Deyama. */
function suspension(b: CityMeshBuilder, layout: PeriodCityLayout, at: PeriodCityPose) {
  const mouth = poseAt(layout.course, DEYAMA_DRIVE);
  const c = Math.cos(at.heading), s = Math.sin(at.heading);
  const y = mouth.y - at.y + .185;
  const span = (x: number, dy: number, z: number): Vec3 => [x, y + dy, zAt(x) + z];
  const along = (x: number, q: number, d: number, h: number): Vec3[] =>
    [span(x, h, -d), span(q, h, -d), span(q, h, d), span(x, h, d)];
  const ramp = (offset: number): Vec3 => {
    const a = poseAt(layout.course, mouth.p + offset), d = a.width + .38;
    const dx = a.x - at.x - Math.cos(a.heading) * d, dz = a.z - at.z + Math.sin(a.heading) * d;
    return [dx * c - dz * s, a.y - at.y + .094, dx * s + dz * c];
  };
  // The road gains over 60 cm across this driveway. Ease out the crossfall
  // between the sloping kerb and the nearly level suspension deck.
  const middle = (d: number): Vec3 => [-6.4, ramp(d)[1] + .067, zAt(-6.4) + d];
  face(b.tint('#968d7c'), 'floodlit', [ramp(-4.85), ramp(4.85), middle(4.15), middle(-4.15)]);
  face(b, 'floodlit', [middle(-4.15), middle(4.15), span(-9, 0, 2.44), span(-9, 0, -2.44)]);
  face(b, 'floodlit', along(-9, -96, 2.44, 0));
  face(b.tint(IRON), 'metal', along(-9, -96, 2.44, -.28), [0, -1, 0]);
  // A short landing cut into the far bank. The drive turns behind the
  // trees here. Return the masonry around the outside of the bend.
  const landing = zAt(-96);
  b.tint('#6a695e').box('stone', -99.6, -93.7, y - 18, y - .06, landing - 3.8, landing + 5.8);
  b.tint('#968d7c').box('ground', -99.6, -93.7, y - .13, y - .015, landing - 3.8, landing + 5.8);
  b.tint('#756a5c').box('stone', -99.6, -99.2, y - .1, y + 1.09, landing - 3.8, landing + 5.8);
  b.box('stone', -99.6, -93.7, y - .1, y + 1.09, landing - 3.8, landing - 3.4);
  b.tint('#b0a390').box('stone', -99.73, -99.06, y + 1.02, y + 1.19, landing - 3.95, landing + 5.9);
  for (const side of SIDES) {
    const a = ramp(side * 4.85), c = middle(side * 4.15), q = span(-9, 0, side * 2.44);
    const drop = ([x, h, z]: Vec3): Vec3 => [x, h - .64, z];
    face(b.tint('#6f6258'), 'stone', [a, c, drop(c), drop(a)], [0, 0, side]);
    face(b, 'stone', [c, q, drop(q), drop(c)], [0, 0, side]);
    face(b, 'metal', [q, span(-96, 0, side * 2.44), span(-96, -.28, side * 2.44),
      span(-9, -.28, side * 2.44)], [0, 0, side]);
  }
  for (const tower of [-11, -87]) {
    const z = zAt(tower);
    b.tint('#7f7972').box('stone', tower - 1.84, tower + 1.84, y - 16, y - .015, z - 3.26, z + 3.26);
    for (const side of SIDES) {
      const a = z + 2.59 * side;
      b.tint(STEEL).box('floodlit', tower - .22, tower + .22, y - .22, y + 8.8, a - .21, a + .21);
      b.tint('#99968c').box('floodlit', tower - .51, tower + .51, y - .3, y + 1.19, a - .52, a + .52);
      b.tint(RIM).box('floodlit', tower - .27, tower + .27, y + 8.68, y + 8.94, a - .27, a + .27);
    }
    b.tint(STEEL).box('floodlit', tower - .15, tower + .15, y + 7.1, y + 7.58, z - 2.6, z + 2.6, '');
    for (const s of SIDES) beam(b, span(tower, 7.3, s * 2.6), span(tower, 8.55, -s * 2.6), .076);
  }
  for (const side of SIDES) {
    const z = side * 2.37;
    for (const dy of [-1.53, -.23, .53, 1.02]) {
      b.tint(dy > 0 ? RIM : STEEL);
      beam(b, span(-9, dy, z), span(-96, dy, z), dy > 0 ? .043 : .12);
    }
    const x = (i: number) => -11 - 76 * i / 28;
    const cable = (i: number): Vec3 => span(x(i), 2.55 + 6.11 * ((i - 14) / 14) ** 2, 2.58 * side);
    b.tint(STEEL);
    for (let i = 0; i < 28; i++) {
      beam(b, cable(i), cable(i + 1), .064);
      if (i) {
        beam(b, cable(i), span(x(i), -.16, 2.58 * side), .032);
        if (side < 0) beam(b, span(x(i), -.24, -2.64), span(x(i), -.24, 2.64), .08);
      }
      beam(b, span(x(i), -1.5, z), span(x(i + .5), -.22, z), .059);
      beam(b, span(x(i + .5), -.22, z), span(x(i + 1), -1.5, z), .059);
      for (const j of [i, i + .5]) beam(b, span(x(j), -.23, z), span(x(j), 1.06, z), .042);
    }
    beam(b, cable(0), span(-6.26, .18, side * 3.57), .066);
    beam(b, cable(28), span(-98, .16, side * 3.64), .066);
    const a = zAt(-8.8) + 2.61 * side;
    b.tint('#b3a58d').box('floodlit', -9.22, -8.38, y - 2.6, y + 1.39, a - .54, a + .54);
    b.tint(IRON).box('metal', -9.22, -8.38, y + 1.38, y + 1.51, a - .54, a + .54);
    const saved = b.print;
    b.print = siteBoard('tonosawaBashi');
    b.tint('#f1d7ae').side('sign', -8.363, a - .47, a + .47, y + .91, y + 1.23, 1);
    b.print = saved;
    b.colour.setRGB(1.52, .97, .45);
    b.cylinder('lamp', -8.8, y + 1.51, a, .19, .35, 8);
    b.beacon(-8.8, y + 1.7, a, 1.53, .81, .24, .52);
    b.tint(IRON).cylinder('metal', -8.8, y + 1.86, a, .24, .11, 8);
  }
}

export function deyamaSpans(b: CityMeshBuilder, layout: PeriodCityLayout) {
  const at = poseAt(layout.course, DEYAMA);
  b.frame(at.x, at.y, at.z, at.heading);
  deyamaBanks(b, layout, at);
  overpass(b, at.width);
  ironBridge(b);
  permanentWay(b);
  suspension(b, layout, at);
  b.frame(0, 0, 0, 0);
}
