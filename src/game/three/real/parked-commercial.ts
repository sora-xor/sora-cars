import { Buckets, box, cap, circle, grid, lerp, roundedRect, sweep, type V3 } from '../period-cars/shapes';
import { tube } from '../period-cars/shell';

/** Cab-over work vehicles. +Z points forward. The van has a sliding side door and a single
 * liftgate. The shorter two-seat cab leaves the kei truck's chassis open behind it. */
const VAN = { half: .79, nose: 2.01, back: -2.015, belt: 1.05, eave: 1.81, rake: .345, corner: .123,
  radius: .31, track: .694, tyre: .176, front: 1.32, rear: -1.22 };
const TRUCK = { half: .647, nose: 1.49, back: .39, belt: .98, eave: 1.62, rake: .19, corner: .087,
  radius: .273, track: .567, tyre: .147, front: .974, rear: -.961 };
type Body = typeof VAN;

/** One horizontal contour. The sides tuck in toward the rain gutter. */
function contour(half: number, back: number, nose: number, corner: number, y: number): V3[] {
  const rim = roundedRect(2 * half, nose - back, corner, 3).map(([x, z]): V3 => [x, y, z + (back + nose) / 2]);
  return [...rim, rim[0]!];
}

function shell(b: Buckets, body: Body): void {
  const { half, nose, back, corner, radius, front, rear, belt, eave, rake } = body;
  const arch = radius + .054, sill = radius - .005;
  const skirt: V3[][] = [];
  // Follow the rockers up and over the tyres. Roll the lip back into the shadowed
  // wheel well, then turn the sheet metal in again at the window ledge.
  const section = (x: number, z: number, y: number, swell: number) => {
    const side = Math.sign(x);
    skirt.push([[x - side * .24, y, z], [x + side * (swell - .035), y, z],
      [x + side * swell, y + .03, z], [x + side * swell, y + .065, z],
      [x, belt - .21, z], [x, belt - .042, z], [x - side * .013, belt, z]]);
  };
  for (const [x, , z] of contour(half, back, nose, corner, sill)) {
    section(x, z, sill, 0);
    if (Math.abs(x) < half - .001 || Math.abs(z - (x > 0 ? back + corner : nose - corner)) > .001) continue;
    for (const axle of (x > 0 ? [rear, front] : [front, rear])) {
      if (axle < back) continue;
      section(x, axle - Math.sign(x) * (arch + .053), sill, 0);
      for (let i = 0; i <= 10; i++) {
        const theta = i * Math.PI / 10;
        section(x, axle - Math.sign(x) * arch * Math.cos(theta), sill + arch * Math.sin(theta), .017);
      }
      section(x, axle + Math.sign(x) * (arch + .053), sill, 0);
    }
  }
  grid(b, skirt, (_, k) => k === 0 ? 'under' : 'paint');
  box(b, 'under', [-half + .236, .184, back + .04], [half - .236, belt - .04, nose - .04]);
  // Rounded pillars, an overhanging gutter and a crowned pressing above it.
  const rim = (t: number, dy = 0, inset = 0) => contour(half - .013 - .058 * t - inset,
    back + .044 * t + inset, nose - rake * t - inset, corner, lerp(belt, eave, t) + dy);
  grid(b, [rim(0), rim(1)], (_, k) => k % 4 === 3 ? null : 'paint', true);
  const roof = [rim(1), rim(1, .012, -.022), rim(1, .033, -.022), rim(1, .043, .008),
    rim(1, .087, .048), rim(1, .113, .115), rim(1, .134, .285)];
  grid(b, roof, i => i === 0 ? 'trim' : 'paint', true);
  cap(b, 'paint', roof[roof.length - 1]!.slice(0, -1), [0, 1, 0]);
}

/** A window and its piece of the shell. The chamfered corners, painted pillars,
 * rubber gasket and pane share their edges. No opaque sheet behind the glass.
 * Horizontal u runs rightwards across an end or forwards along a side. */
type Panel = (u: number, v: number) => V3;
function windowPanel(b: Buckets, at: Panel, flip: boolean, end: boolean, highSill = false): void {
  const bottom = highSill ? .23 : .063, top = .909;
  const margin = end ? .015 : .045, rubber = end ? .027 : .041;
  const rows = [0, bottom, bottom + .054, bottom + .108, top - .108, top - .054, top, 1].map((v, i) => {
    const cut = i === 1 || i === 6 ? rubber * 1.7 : i === 2 || i === 5 ? rubber * .64 : 0;
    const edge = margin + cut, pane = edge + rubber;
    return [0, edge, pane, .32, .5, .68, 1 - pane, 1 - edge, 1].map(u => at(u, v));
  });
  // The far pane is also seen from inside the cabin. Keep its tint under
  // the near pane when a bright shop window is directly behind the van.
  grid(b, rows.slice(2, 6).map(row => row.slice(2, -2)), () => 'glass', !flip);
  grid(b, rows, (i, k) => {
    if (i === 0 || i === 6 || k === 0 || k === 7) return 'paint';
    return i === 1 || i === 5 || k === 1 || k === 6 ? 'trim' : 'glass';
  }, flip);
}

function cab(b: Buckets, body: Body): void {
  const { half, nose, back, belt, eave, corner, rake } = body, van = body === VAN;
  for (const s of [-1, 1]) {
    const end: Panel = (u, v) => [(2 * u - 1) * (half - .013 - .058 * v - corner), lerp(belt, eave, v),
      (s > 0 ? nose - rake * v : back + .044 * v) + s * .032 * Math.sin(Math.PI * v) * Math.sin(Math.PI * u)];
    windowPanel(b, end, s < 0, true, s < 0);
    // Windscreen wipers and the van's single rear wiper.
    for (const u of (s > 0 ? [.27, .74] : van ? [.52] : [])) {
      const blade = (du: number, dv: number): V3 => {
        const [x, y, z] = end(u + du, (s > 0 ? .12 : .28) + dv);
        return [x, y, z + s * .017];
      };
      sweep(b, 'trim', circle(.012, 5), tube([blade(-.08, -.07), blade(.105, .04), blade(.2, .05)]));
    }
    const ends = van ? [back + corner, -.69, .643, nose - corner] : [back + corner, nose - corner];
    for (let i = 0; i < ends.length - 1; i++) {
      const side: Panel = (u, v) => [s * (half - .013 - .058 * v), lerp(belt, eave, v),
        lerp(ends[i]! + (i === 0 ? .044 * v : 0), ends[i + 1]! - (i === ends.length - 2 ? rake * v : 0), u)];
      windowPanel(b, side, s > 0, false);
      // Sliding panes in back and a slim quarter-light at each cab door.
      if (i > 0 || !van) {
        const u = i === ends.length - 2 ? .808 : .515;
        const bar = (v: number): V3 => {
          const [x, y, z] = side(u, v);
          return [x + s * .004, y, z];
        };
        sweep(b, 'trim', circle(.016, 5), tube([bar(.089), bar(.882)]));
      }
    }
    const mirror = s * (half + .027);
    box(b, 'trim', [mirror - .029, belt + .096, nose - .32], [mirror + .029, belt + .293, nose - .206]);
    box(b, 'chrome', [mirror - .024, belt + .116, nose - .324], [mirror + .024, belt + .276, nose - .32]);
    box(b, 'trim', [s * (half - .012) - .05, belt + .087, nose - .285], [s * (half - .012) + .05, belt + .129, nose - .243]);
    // Front seats, head rests and sun visors.
    const seat = s * half * .49, z = van ? .769 : .494;
    box(b, 'seat', [seat - .226, belt - .04, z], [seat + .226, belt + .251, z + .125]);
    box(b, 'trim', [seat - .13, belt + .235, z + .01], [seat + .13, belt + .403, z + .119]);
    box(b, 'interior', [seat - .218, eave - .128, nose - rake - .099], [seat + .218, eave, nose - rake - .048]);
    if (van) for (const post of [-.69, .643]) {
      const x = s * (half - .112);
      box(b, 'trim', [x - .031, belt, post - .054], [x + .031, eave, post + .054]);
    }
  }
  box(b, 'interior', [-half + .025, belt - .044, back + .014], [half - .025, belt, nose - .016]);
  box(b, 'interior', [-half + .083, eave, back + .117], [half - .083, eave + .023, nose - rake - .104]);
  box(b, 'trim', [-half + .057, belt, nose - .367], [half - .057, belt + .093, nose - .08]);
  const wheel = circle(1, 12);
  grid(b, [.123, .157].map(r => [...wheel, wheel[0]!].map(([x, y]): V3 =>
    [-half * .49 + x * r, belt + .147 + y * r * .6, nose - .449 + y * r * .8])), () => 'interior');
  box(b, 'trim', [-half * .49 - .035, belt, nose - .473], [-half * .49 + .035, belt + .169, nose - .412]);
  if (van) box(b, 'seat', [-.61, belt - .04, -.731], [.61, belt + .213, -.609]);
}

/** Pressed steel rims. These wheels never turn, so a short profile can include
 * a flat, loaded contact patch and omit the race wheels' inner barrels and brakes. */
function wheels(b: Buckets, body: Body): V3[] {
  const { radius, track, tyre, front, rear } = body, hub = radius - .006;
  const contacts: V3[] = [];
  for (const z of [front, rear]) for (const s of [1, -1]) {
    const x = s * track;
    contacts.push([x, 0, z]);
    const ring = (r: number, w: number) => Array.from({ length: 21 }, (_, i): V3 => {
      const theta = i * Math.PI / 10;
      return [x + s * tyre * w / 2, Math.max(0, hub + r * radius * Math.cos(theta)), z + r * radius * Math.sin(theta)];
    });
    const rubber = [ring(.6, -.85), ring(.871, -.96), ring(1, -.566), ring(1, .566), ring(.91, .96), ring(.786, 1), ring(.62, .882)];
    grid(b, rubber, () => 'tyre', s < 0);
    cap(b, 'trim', rubber[0]!.slice(0, -1), [-s, 0, 0]);
    const rim = [ring(.635, .863), ring(.589, .985), ring(.54, .648), ring(.27, .723), ring(.218, .98)];
    grid(b, rim, i => i === 3 ? 'chrome' : 'rim', s < 0);
    cap(b, 'chrome', rim[4]!.slice(0, -1), [s, 0, 0]);
    for (let i = 0; i < 6; i++) {
      const theta = i * Math.PI / 3, r = .4 * radius;
      const vent = circle(.086 * radius, 6).map(([u, v]): V3 =>
        [x + s * tyre * .37, hub + r * Math.cos(theta) + u, z + r * Math.sin(theta) + v]);
      cap(b, 'trim', vent, [s, 0, 0]);
    }
    box(b, 'trim', [x - tyre / 2, .123, z - radius - .068], [x + tyre / 2, .386, z - radius - .046]);
  }
  return contacts;
}

/** Wrap the bumper round the end and back along the wings. */
function bumper(b: Buckets, body: Body, s: number): void {
  const x = body.half - .025, z = s > 0 ? body.nose + .029 : body.back - .029;
  const r = .13, y = .41;
  const path: { at: V3; side: V3; up: V3 }[] = [];
  for (const a of [s, -s]) {
    const push = (angle: number, extra: number) => {
      const dx = a * Math.cos(angle), dz = s * Math.sin(angle);
      path.push({ at: [a * (x - r) + dx * r, y, z - s * (r + extra) + dz * r], side: [dx, 0, dz], up: [0, 1, 0] });
    };
    if (a === s) push(0, .083);
    for (let k = 0; k <= 3; k++) push((a === s ? k : 3 - k) * Math.PI / 6, 0);
    if (a !== s) push(0, .083);
  }
  sweep(b, 'trim', roundedRect(.107, .162, .028, 1), path);
  grid(b, path.map(({ at, side }) => [.018, .035].map((dy): V3 =>
    [at[0] + .058 * side[0], at[1] + dy, at[2] + .058 * side[2]])), () => 'chrome');
}

/** A registration plate facing out, with the donor car's artwork. */
function plate(b: Buckets, s: number, y: number, z: number): void {
  box(b, 'trim', [-.197, y - .099, z - (s > 0 ? .06 : .016)], [.197, y + .099, z + (s > 0 ? .016 : .032)]);
  grid(b, [-.08, .08].map(v => [-.166, .166].map((u): V3 => [s * u, y + v, z + s * .02])), () => 'plate');
}

function details(b: Buckets, body: Body): void {
  const { half, nose, back, belt } = body, van = body === VAN;
  bumper(b, body, 1);
  if (van) bumper(b, body, -1);
  const light = half - .259, h = belt - .27;
  // Recessed grille, paired rectangular lamps and a narrow polished edge.
  box(b, 'trim', [-half + .054, h - .12, nose - .046], [half - .054, h + .119, nose + .015]);
  for (const dy of [-.094, -.023, .053, .102])
    box(b, 'chrome', [-light + .114, h + dy, nose + .015], [light - .114, h + dy + .013, nose + .031]);
  box(b, 'rim', [-.066, h - .036, nose + .029], [.066, h + .042, nose + .044]);
  plate(b, 1, .553, nose + .059);
  const tail = van ? back : -1.546;
  plate(b, -1, van ? .743 : .482, tail - .028);
  if (van) {
    box(b, 'trim', [-.553, .87, tail - .027], [.553, .933, tail]);
    box(b, 'chrome', [-.131, .892, tail - .036], [.131, .925, tail - .024]);
  }
  for (const s of [-1, 1]) {
    const x = s * light, amber = x + s * .159;
    box(b, 'headLens', [x - .113, h - .081, nose + .016], [x + .113, h + .079, nose + .038]);
    box(b, 'amber', [amber - .033, h - .081, nose + .016], [amber + .033, h + .079, nose + .037]);
    const rear = s * (half - .137);
    if (van) {
      // A segmented lamp tower at each corner of the liftgate.
      box(b, 'trim', [rear - .098, .513, tail - .022], [rear + .098, 1.01, tail + .055]);
      box(b, 'amber', [rear - .082, .868, tail - .04], [rear + .082, .989, tail - .022]);
      box(b, 'tailLens', [rear - .082, .625, tail - .04], [rear + .082, .859, tail - .022]);
      box(b, 'reverse', [rear - .082, .538, tail - .04], [rear + .082, .619, tail - .022]);
    } else {
      const tx = s * .437;
      box(b, 'trim', [tx - .171, .412, tail - .015], [tx + .171, .601, tail + .093]);
      box(b, 'tailLens', [tx - s * .052 - .098, .439, tail - .034], [tx - s * .052 + .098, .571, tail - .015]);
      box(b, 'amber', [tx + s * .104 - .046, .439, tail - .034], [tx + s * .104 + .046, .571, tail - .015]);
    }
    // Door pulls, shut lines and the van's side moulding above the arches.
    const panel = (key: string, y: number, z: number, height: number, length: number, depth: number) => {
      const side = s * (half + depth / 2 - .002);
      box(b, key, [side - depth / 2, y, z], [side + depth / 2, y + height, z + length]);
    };
    if (van) {
      panel('trim', .763, back + .045, .069, nose - back - .085, .021);
      panel('chrome', .819, back + .077, .011, nose - back - .149, .025);
      for (const z of [-.69, .643]) panel('trim', .347, z, belt - .362, .015, .008);
      panel('trim', belt - .137, .387, .055, .171, .03);
      panel('trim', belt - .084, back + .13, .03, 1.18, .017);
    }
    panel('trim', belt - .137, van ? .731 : .542, .054, .168, .034);
    panel('amber', belt - .144, nose - .265, .051, .114, .012);
  }
}

/** Hinged drop sides with pressed horizontal ribs, and an open ladder rack
 * protecting the cab's rear window. The rear tyres are under separate wings. */
function loadBed(b: Buckets): void {
  const { half, rear, radius, track, tyre } = TRUCK;
  const end = -1.536, head = .338;
  box(b, 'under', [-.337, .235, end + .091], [.337, .626, .44]);
  box(b, 'trim', [-half + .047, .363, end], [half - .047, .631, end + .093]);
  box(b, 'paint', [-half, .619, end], [half, .69, head]);
  box(b, 'paint', [-half, .687, end], [half, .973, end + .045]);
  box(b, 'paint', [-half, .682, head - .048], [half, 1.005, head]);
  for (const y of [.767, .943]) box(b, 'paint', [-half + .026, y, end - .022], [half - .026, y + .042, end]);
  for (const y of [1.184, 1.501]) box(b, 'trim', [-half + .054, y, .293], [half - .054, y + .042, head]);
  for (const s of [-1, 1]) {
    const x = s * (half - .018), post = s * (half - .085);
    box(b, 'paint', [x - .018, .684, end + .047], [x + .018, .973, head - .052]);
    for (const y of [.767, .943]) box(b, 'paint', [x - .041, y, end + .046], [x + .041, y + .042, head - .044]);
    for (const z of [end + .149, -.61, .115]) box(b, 'rim', [x - .044, .621, z], [x + .044, .722, z + .094]);
    box(b, 'trim', [post - .026, .917, .291], [post + .026, 1.554, head]);
    sweep(b, 'trim', circle(.016, 5), tube([[post, 1.215, .314], [post * .525, 1.507, .314]]));
    box(b, 'rim', [post - .036, .854, end - .037], [post + .036, .988, end + .029]);
    box(b, 'rim', [post * .659 - .052, .621, end - .029], [post * .659 + .052, .721, end + .034]);
    const wing = Array.from({ length: 11 }, (_, i) => {
      const theta = i * Math.PI / 10, y = .291 + (radius + .061) * Math.sin(theta), z = rear - (radius + .061) * Math.cos(theta);
      return [-.124, tyre / 2 + .02].map((d): V3 => [s * (track + d), y, z]);
    });
    grid(b, wing, () => 'under');
    box(b, 'trim', [s * .434 - .114, .296, -.509], [s * .434 + .114, .585, .286]);
  }
}

export function workVehicle(kind: 'van' | 'keitruck') {
  const b = new Buckets(), body = kind === 'van' ? VAN : TRUCK;
  shell(b, body);
  cab(b, body);
  details(b, body);
  if (body === TRUCK) loadBed(b);
  const contacts = wheels(b, body);
  return { parts: b.build(), contacts };
}
