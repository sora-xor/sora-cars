import { type CityMeshBuilder, type Vec3 } from './geometry';
import { type PeriodCityCourse, type PeriodCityPose, yumotoPlatforms } from './layout';
import { siteBoard } from './signs';
import { tozanCoach } from './deyama';

const steel = '#3b4249', cream = '#eee6cd';

/** The Gōra line leaves the platforms on a sharp curve behind the hall.
 * Tie the first sleeper to the straight approach in the forecourt frame. */
export function yumotoCurve(b: CityMeshBuilder, course: PeriodCityCourse, at: PeriodCityPose): void {
  const site = yumotoPlatforms(course);
  const a = at.heading - Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
  const delta = a - site.yaw, radius = 37;
  const x0 = (site.x - at.x) * c - (site.z - at.z) * s + 59 * Math.cos(delta) + 4 * Math.sin(delta);
  const z0 = (site.x - at.x) * s + (site.z - at.z) * c - at.width + 59 * Math.sin(delta) - 4 * Math.cos(delta);
  const centreX = x0 + radius * Math.sin(delta), centreZ = z0 - radius * Math.cos(delta);
  const bend = delta * radius, length = bend + 31.8 - centreX;
  const point = (p: number, d: number, h: number): Vec3 => {
    const turn = Math.max(0, delta - p / radius);
    return [centreX - (radius + d) * Math.sin(turn) + Math.max(0, p - bend), h, centreZ + (radius + d) * Math.cos(turn)];
  };
  const strip = (p: number, q: number, z: number, w: number, h: number) => {
    b.face('metal', [point(p, z - w, h), point(q, z - w, h), point(q, z + w, h), point(p, z + w, h)], [0, 1, 0]);
  };
  b.tint('#655d58').flat('ground', -31.8, 31.8, 27.79, 40.8, -.035);
  for (let p = 0; p < length; p += .86) {
    const q = Math.min(length, p + .86);
    b.tint('#4d4037');
    strip(p, p + .14, 0, 1.18, .019);
    b.tint('#867f76');
    for (const z of [-.7175, .7175]) strip(p, q, z, .048, .105);
    b.tint(steel);
    b.face('metal', [point(p, 0, 5.065), point(q, 0, 5.065), point(q, 0, 5.101), point(p, 0, 5.101)], [0, 0, -1]);
  }
  for (let p = 12; p < length; p += 21) {
    const [x, , z] = point(p, 0, 0);
    b.tint(steel).cylinder('metal', x, -.06, z + 2.9, .14, 7.21, 8);
    b.box('metal', x - .075, x + .075, 5.45, 5.58, z - .4, z + 2.95, '');
    b.box('metal', x - .045, x + .045, 5.066, 5.45, z - .045, z + .045);
  }
}

/** The 1981 Bernina set had a three-pane cab with its destination above
 * the centre light. Two cars in 1986, before the later centre trailer. */
function bernina(b: CityMeshBuilder, end: -1 | 1): void {
  tozanCoach(b, end);
  b.colour.setRGB(.044, .06, .077);
  b.side('lamp', 7.016 * end, -.41, .41, 1.86, 3.36, end);
  b.colour.setRGB(.024, .037, .057);
  b.side('lamp', 7.024 * end, -.358, .358, 1.94, 2.98, end);
  b.print = siteBoard('yumotoTrain');
  b.tint(cream).side('sign', 7.033 * end, -.37, .37, 3.02, 3.31, end);
  // The centre door continues below the windscreen. A step and coupler
  // interrupt the vermilion skirt at the foot of each cab.
  b.colour.setRGB(.16, .023, .012);
  b.side('lamp', 7.016 * end, -.41, .41, .89, 1.77, end);
  for (const side of [-1, 1]) {
    b.colour.setRGB(.12, .11, .095);
    const u = side * .41;
    b.side('lamp', 7.04 * end, u - .018, u + .018, .96, 3.19, end);
    b.side('lamp', 7.04 * end, side * .56, side * 1.08, 1.83, 1.87, end);
  }
  b.tint('#8f8880').box('metal', 7 * end - .15, 7 * end + .15, .82, .91, -.53, .53);
  b.tint('#312f2e').box('metal', 7 * end - .32, 7 * end + .32, .5, .77, -.16, .16);
  b.box('metal', -7.15 * end - .19, -7.15 * end + .19, .91, 3.22, -.56, .56);
}

/** The tracks diverge from Route 1 at the bend east of the station.
 * Local +X runs uphill along the railway. The third rail on the common
 * approach accommodates the narrower Odakyū gauge. */
export function yumotoRailway(b: CityMeshBuilder, course: PeriodCityCourse, y: number): void {
  const site = yumotoPlatforms(course);
  const c = Math.cos(site.yaw), s = Math.sin(site.yaw);
  b.frame(site.x - 23 * c - 14 * s, y, site.z + 23 * s - 14 * c, site.yaw);
  b.tint('#655d58').box('stone', -37, 82, -1.6, -.035, 5.5, 25);
  b.tint('#aca491').box('stone', -34, 80, -.05, 1.19, 11.55, 18.25);
  b.tint(cream).flat('wall', -34, 80, 11.6, 11.88, 1.207);
  for (const z of [10, 19.84]) {
    for (const dx of [-.7175, .7175, 1.067 - .7175])
      b.tint(steel).box('metal', -37, 82, -.04, .105, z + dx - .04, z + dx + .04);
    for (let x = -36; x < 82; x += .86)
      b.tint('#493a34').flat('ground', x, x + .16, z - 1.18, z + 1.18, -.018);
    b.tint(steel).box('metal', -37, 82, 5.065, 5.10, z - .02, z + .02);
  }
  // Long sheet-metal roof with repeated trusses and fluorescent tubes.
  b.tint('#576665').gableRoof('roof', -30, 80, 11.67, 18.13, 4.88, .72);
  b.tint('#b8beac').gableEnds('wall', -30, 80, 11.67, 18.13, 4.88, .72);
  for (let x = -28; x < 80; x += 6) {
    b.tint('#a4b0ac').box('metal', x - .11, x + .11, 1.19, 5.14, 14.63, 14.98);
    b.box('metal', x - .08, x + .08, 4.65, 4.91, 11.64, 18.15);
    b.colour.setRGB(.84, .87, .72);
    b.box('lamp', x - 1.34, x + 1.34, 4.57, 4.66, 12.06, 12.22);
  }
  for (let x = -34; x <= 80; x += 22) {
    b.tint(steel);
    for (const z of [6.5, 23.5]) b.box('metal', x - .13, x + .13, -.035, 7.57, z - .13, z + .13);
    for (const h of [6.87, 7.41]) b.box('metal', x - .075, x + .075, h, h + .115, 6.4, 23.6);
    for (const z of [10, 19.84]) b.box('metal', x - .055, x + .055, 5.065, 6.87, z - .055, z + .055);
    for (let k = 0; k < 22; k++) {
      const p = (j: number, offset: number): Vec3 => [x - .082, 6.97 + (j % 2) * .44 + offset, 6.5 + j * 17 / 22];
      b.face('metal', [p(k, 0), p(k + 1, 0), p(k + 1, .07), p(k, .07)], [-1, 0, 0]);
    }
  }
  for (let x = -37; x < 81; x += 3)
    b.tint('#514336').box('metal', x - .06, x + .06, -.04, 1.13, 5.57, 5.69);
  for (const h of [.44, 1]) b.box('metal', -37, 82, h, h + .095, 5.61, 5.68);
  // The Gōra-bound pair stands on the common approach east of the hall.
  for (const end of [-1, 1] as const) {
    const x = 44 + end * 7.33 - 23, z = 10 - 14;
    b.frame(site.x + x * c + z * s, y + .105, site.z - x * s + z * c, site.yaw);
    bernina(b, end);
  }
}
