import type { CityMeshBuilder, CityMaterialKey, Vec3 } from './geometry';
import { seeded, type PeriodCityPose } from './layout';

/** The cliff-side face is a chord between two road stations. Interpolate
 * along that same plane even for the shallowest stains. The two ends of the
 * gutter and cable runs follow the station normals through the turn. */
export function kanreiWall(b: CityMeshBuilder, a: PeriodCityPose, c: PeriodCityPose, width: number, ceiling: number) {
  b.frame(0, 0, 0, 0);
  const index = a.p / 5, rand = seeded(index * 971);
  const ax = Math.cos(a.heading), az = -Math.sin(a.heading);
  const cx = Math.cos(c.heading), cz = -Math.sin(c.heading);
  const point = (t: number, depth: number, h: number): Vec3 => {
    const x = width - depth;
    return [(a.x + ax * x) * (1 - t) + (c.x + cx * x) * t, a.y * (1 - t) + c.y * t + h,
      (a.z + az * x) * (1 - t) + (c.z + cz * x) * t];
  };
  const start = point(0, 0, 0), end = point(1, 0, 0);
  const yaw = Math.atan2(end[0] - start[0], end[2] - start[2]);
  const inward: Vec3 = [-Math.cos(yaw), 0, Math.sin(yaw)];
  const skin = (key: CityMaterialKey, t0: number, t1: number, y0: number, y1: number, d: number) =>
    b.face(key, [point(t0, d, y0), point(t1, d, y0), point(t1, d, y1), point(t0, d, y1)], inward);
  const fold = (key: CityMaterialKey, y0: number, y1: number, d0: number, d1: number, top: number) =>
    b.face(key, [point(0, d0, y0), point(1, d0, y0), point(1, d1, y1), point(0, d1, y1)], [0, top, 0]);

  // Construction lifts, the vertical joint and a broken mineral stain
  // below a leaking joint. The lower wall is dark where spray hits it.
  b.tint('#55514c'); skin('wall', 0, 1, -.06, .77, .009);
  b.tint('#423b38'); skin('wall', 0, .011, .15, ceiling, .019);
  b.tint('#aaa196'); skin('wall', .011, .015, .15, ceiling, .019);
  for (const h of [.77, 2.53, 4.29, 6.05]) {
    b.tint('#494444'); skin('wall', .015, 1, h, h + .022, .013);
    b.tint('#938773'); skin('wall', .015, 1, h + .022, h + .039, .013);
  }
  const head = rand() < .44 ? 4.29 : ceiling;
  const extent = .26 + rand() * 1.68;
  for (let j = 0; j < 6; j++) {
    const t = .015 + .031 * j, length = (.7 + rand() * .6) * extent * (1 - 4 * t);
    const w = .032 + rand() * .019, d = .005 + j * .001;
    b.tint(j % 3 ? '#706d65' : '#66635d');
    b.face('wall', [point(t, d, head), point(t + w, d, head), point(t + w * .87, d, head - length),
      point(t + .006, d, head - length * .81)], inward);
  }
  // A narrow concrete collection channel. The lip catches the light,
  // interrupted by the cast iron bars of occasional inspection grates.
  b.tint('#2f2931'); fold('metal', .097, .097, 0, .34, 1);
  b.tint('#9a8f7b'); fold('wall', .097, .19, .31, .35, 1);
  b.tint('#807d76'); skin('wall', 0, 1, -.08, .19, .421);
  b.tint('#c3b5a1'); fold('wall', .19, .19, .35, .421, 1);
  if (index % 2) for (let j = 0; j < 12; j++) {
    const t = .35 + .019 * j;
    b.tint('#918270').face('metal', [point(t, .02, .18), point(t, .36, .18),
      point(t + .009, .36, .18), point(t + .009, .02, .18)], [0, 1, 0]);
  }
  // Two galvanised service conduits and the shadow behind them. The
  // narrow top edges pick up the sodium light even between the lamps.
  for (const h of [3.07, 3.27]) {
    b.tint('#38332e'); skin('wall', 0, 1, h - .13, h + .01, .041);
    b.tint('#665c53'); fold('metal', h - .058, h - .033, .066, .158, -1);
    b.tint('#aaa295'); skin('metal', 0, 1, h - .033, h + .035, .158);
    b.tint('#c6b09a'); fold('metal', h + .035, h + .065, .158, .071, 1);
    b.colour.setRGB(.15, .084, .043);
    skin('lamp', 0, 1, h + .017, h + .035, .161);
  }
  const frame = (t: number) => b.frame(...point(t, 0, 0), yaw);
  for (const t of [.16, .66]) {
    frame(t);
    b.tint('#4a4644').box('metal', -.068, 0, 2.85, 3.49, -.073, .073, '');
    b.tint('#99897d').box('metal', -.19, -.055, 2.95, 3.39, -.038, .038, '');
    for (const h of [2.9, 3.44]) {
      b.colour.setRGB(.18, .118, .069);
      b.side('lamp', -.073, -.025, .025, h - .02, h + .02, -1);
    }
  }
  if (index % 3 === 0) {
    frame(.45);
    b.tint('#695d51').box('metal', -.24, 0, 2.84, 3.5, -.32, .32, '');
    b.tint('#a49883').box('metal', -.277, -.24, 2.88, 3.46, -.285, .285, '');
    b.tint('#625951').cylinder('metal', -.118, .06, 0, .065, 2.78, 8);
    for (const h of [.57, 1.72, 2.71]) b.tint('#867e6e').box('metal', -.21, 0, h - .046, h + .046, -.12, .12);
    for (const z of [-.238, .238]) for (const y of [2.93, 3.4])
      b.tint('#3a3533').side('metal', -.283, z - .025, z + .025, y - .025, y + .025, -1);
  }
  // Paired reflector strips on a folded steel plate, turned toward
  // approaching traffic. The bracket stays behind the guard rail.
  if (index % 2 === 0) {
    frame(.82);
    b.tint('#61584e').box('metal', -.29, 0, 1.19, 1.8, -.05, .05, '');
    b.frame(...point(.82, .25, 1.5), yaw + .58);
    b.tint('#302e29').box('metal', -.155, .155, -.35, .35, -.035, .036, '');
    b.tint('#b6a68e').front('metal', -.14, .14, -.33, .33, -.041);
    b.colour.setRGB(.99, .32, .038);
    for (const h of [-.296, .032]) b.front('lamp', -.11, .11, h, h + .263, -.049);
    b.colour.setRGB(1.74, 1.27, .72);
    b.front('lamp', -.11, .11, -.026, .026, -.049);
  }
  b.frame(0, 0, 0, 0);
}
