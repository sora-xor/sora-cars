import type { BodyFrame } from './shell';
import { Buckets, cap, circle, grid, lerp, roundedRect, type V2, type V3 } from './shapes';

/** A continuous arch from rocker to rocker. Liner, folded edge and lip
 * share the same angular samples, including the tangent to each leg. */
export function archLip(buckets: Buckets, frame: BodyFrame, axle: number, side: number,
  blister: (z: number) => number, paint: string, under: string): void {
  const w = frame.wheels, cy = w.radius + .02, radius = w.arch;
  const inner = w.track - w.width / 2 - .1, rows: V3[][] = [];
  function row(a: number, drop = 0) {
    const dy = Math.sin(a), dz = Math.cos(a);
    const y = cy + radius * dy - drop, z = axle + radius * dz;
    // Lower coupes have very little space between the wheel well and
    // bonnet. Blend into the shoulder instead of piercing the wing.
    const t = drop / (cy - frame.sill);
    // The end beside the bumper widens under the wrap. Continue the
    // arch colour into the joint instead of exposing the rocker stripe.
    const end = dz * axle > 0 ? Math.max(0, 1 - (dy / .43) ** 2) : 0;
    const width = lerp(Math.min(.034, Math.max(.011, frame.belt(z) - y + .003), .024 + dy * .03 - t * .008), .06, end);
    const fold = (dr: number, dx: number): V3 => {
      const at = z + dz * dr;
      const inset = .049 * t ** 3;
      return [side * (frame.half(at) + blister(at) - inset + dx), y + dy * dr, at];
    };
    // The hem is rolled underneath. Its crown takes the direct strip
    // reflection, with a broad reverse curve where it rejoins the body.
    // The liner slopes down behind the return to cover the joints with
    // the rear bench, leaving clearance above the tyre's full width.
    const lining = fold(-.021, 0);
    rows.push([[side * inner, lining[1], lining[2]], fold(-.009, -.022), fold(-.009, .001), fold(-.007, .006),
      fold(-.002, .008), fold(width * (.39 + .2 * end), .006), fold(width, -.025)]);
  }
  const leg = cy - frame.sill;
  row(0, leg); row(0, leg * .75); row(0, leg * .42);
  for (let i = 0; i <= 40; ++i) row(Math.PI * i / 40);
  row(Math.PI, leg * .42); row(Math.PI, leg * .75); row(Math.PI, leg);
  grid(buckets, rows, (_, k) => k === 0 ? under : paint, side > 0);
  cap(buckets, under, rows.map(r => r[0]!), [side, 0, 0]);
}

/** The visible black gasket sits below two rolled edges of paint. */
export function sillGap(buckets: Buckets, seam: V3[], side: number, trim: string, paint: string) {
  const rows = seam.map(([x, y, z]) => {
    const at = (u: number, depth: number): V3 => [x + side * depth, y, z + u];
    return [at(-.006, -.003), at(-.0027, 0), at(-.0018, -.0015), at(.0018, -.0015), at(.0027, 0), at(.006, -.003)];
  });
  grid(buckets, rows, (_, k) => k === 2 ? trim : paint, side > 0);
}

/** Period lift paddle in a recessed cup. Each ring follows the side
 * stamping so the rubber foot is seated even on the four-door rear. */
export function fittedPull(buckets: Buckets, side: number, z: number, y: number,
  skin: (z: number, y: number) => number, trim: string, chrome: string, front: boolean) {
  const point = (u: number, v: number, depth: number): V3 =>
    [side * (skin(z - side * u, y + v) + depth), y + v, z - side * u];
  const cast = (key: string, profile: readonly [V2[], number][], du = 0, dv = 0) => {
    const rings = profile.map(([loop, d]) => [...loop, loop[0]!].map(([u, v]) => point(du + u, dv + v, d)));
    grid(buckets, rings, () => key);
    cap(buckets, key, rings.at(-1)!.slice(0, -1), [side, 0, 0]);
  };
  cast(trim, [[roundedRect(.162, .054, .011, 2), -.002], [roundedRect(.158, .051, .01, 2), .006],
    [roundedRect(.148, .044, .009, 2), .006], [roundedRect(.138, .034, .006, 2), .001]]);
  cast(chrome, [[roundedRect(.144, .017, .006, 2), .002], [roundedRect(.144, .023, .005, 2), .013],
    [roundedRect(.14, .022, .004, 2), .016], [roundedRect(.13, .012, .002, 2), .018]], 0, .008);
  if (front) {
    // The cylinder is aft of the paddle on both doors.
    const u = side * .097;
    cast(trim, [[circle(.012, 12), -.002], [circle(.011, 12), .003]], u);
    cast(chrome, [[circle(.01, 12), .002], [circle(.0085, 12), .005]], u);
    const slot = roundedRect(.002, .011, .0007, 1).map(([x, y]) => point(u + x, y, .0055));
    cap(buckets, trim, slot, [side, 0, 0]);
  }
}

/** The midship intake is fixed to the quarter panel. The four vanes
 * curl into a moulded surround. The dark backing follows the wing. */
export function sideIntake(buckets: Buckets, side: number, vent: { z: V2; y: V2 },
  skin: (z: number, y: number) => number, trim: string, paint: string) {
  const [z0, z1] = vent.z, [y0, y1] = vent.y;
  const width = z1 - z0, height = y1 - y0;
  const point = (u: number, v: number, depth: number): V3 => {
    const z = (z0 + z1) / 2 - side * u, y = (y0 + y1) / 2 + v;
    return [side * (skin(z, y) + depth), y, z];
  };
  const rows = [[0, -.004], [.002, .008], [.007, .011], [.013, .009], [.018, .002]].map(([inset, depth]) => {
    const loop = roundedRect(width - inset * 2, height - inset * 2, .028 - inset, 2);
    return [...loop, loop[0]!].map(([u, v]) => point(u, v, depth));
  });
  grid(buckets, rows, () => trim);
  cap(buckets, trim, rows.at(-1)!.slice(0, -1), [side, 0, 0]);
  const tip = width / 2 - .012;
  for (let i = 1; i < 5; i++) {
    const v = height * (i / 5 - .5);
    const blade = [[tip, .004], [tip - .009, .013], [tip - .026, .018], [0, .02],
      [.026 - tip, .018], [.009 - tip, .013], [-tip, .004]].map(([u, depth]) =>
      [point(u, v - .01, .001), point(u, v - .006, depth - .002),
        point(u, v, depth), point(u, v + .014, .001)]);
    grid(buckets, blade, () => paint);
  }
}
