import type { CityMeshBuilder, Vec3 } from './geometry';
import { type PeriodCityPose, seeded } from './layout';

/** Relieving arches on the straight stretch of the lookout wall seen from よ.
 * The walkway below leaves less than half a metre for the deepest stone. */
export function lookoutWall(b: CityMeshBuilder, at: PeriodCityPose, summer: boolean): void {
  const yaw = Math.atan(.194), rand = seeded(4995);
  b.frame(at.x + 7.25 * Math.cos(at.heading), at.y, at.z - 7.25 * Math.sin(at.heading), at.heading + yaw);
  const start = -8.78, span = 8.22;
  for (let i = 0; i <= 4; i++) {
    const z = start + span * i, foot = -14.55 - z * .067, crown = -1.32 + i * .45;
    b.tint('#aba396').box('stone', -.06, .31, -23, crown, z - .44, z + .44);
    b.tint('#706e63').box('stone', -.06, .38, -23, foot + 2.24, z - .62, z + .62);
    for (const y of [foot + 2.2, -10.42, crown - .28])
      b.tint('#c4b9a4').box('wall', -.05, .41, y, y + .22, z - .6, z + .6);
    b.tint('#49413b').box('metal', .38, .413, foot + 1.06, foot + 1.91, z - .105, z + .105);
    for (const y of [foot + 1.26, foot + 1.59])
      b.tint('#ff9e38').box('floodlit', .41, .433, y, y + .14, z - .12, z + .12);
    if (i !== 1) creeper(b, i + 4775, z + (i === 4 ? -1.91 : 1.88), foot, i === 4 ? 6.7 : 3.8, .105, summer);
    if (i === 4) break;
    const mid = z + span / 2, radius = span / 2 - .44, spring = -10.42;
    const point = (a: number, r: number, x: number): Vec3 => [x, spring + Math.sin(a) * r, mid + Math.cos(a) * r];
    // Each voussoir has its own recessed soffit, joint and depth.
    for (let k = 0; k < 17; k++) {
      const a = k * Math.PI / 17, d = a + .183, key = k === 8;
      const h = key ? .39 : .27 + .04 * rand(), outer = radius + (key ? .67 : .49);
      b.tint(key ? '#e3ceac' : ['#b4a48c', '#b8b199', '#c3b7a3'][Math.floor(rand() * 3)]!);
      b.face('wall', [point(a, radius, h), point(a, outer, h), point(d, outer, h), point(d, radius, h)], [1, 0, 0]);
      b.tint('#635846').face('wall', [point(a, radius, h), point(d, radius, h),
        point(d, radius, 0), point(a, radius, 0)], [0, -Math.sin(a), -Math.cos(a)]);
      b.tint('#958772').face('wall', [point(a, outer, h), point(d, outer, h),
        point(d, outer, 0), point(a, outer, 0)], [0, Math.sin(a), Math.cos(a)]);
    }
    b.tint('#ada493').box('wall', -.05, .24, crown - .26, crown, z, z + span);
    b.tint('#4b443e').box('wall', 0, .12, crown - .43, crown - .26, z, z + span);
    // A shallow drain across the stonework, iron outlets and tapered run-off marks.
    b.tint('#4b4c43').box('stone', 0, .092, -23, foot + .94, z + .6, z + span - .6);
    for (let row = 0; row < 2; row++) for (const offset of [-2.1, 0, 2.1]) {
      const w = mid + offset, y = foot + 1.96 + row * 2.53;
      b.tint('#44463d').face('stone', [[.027, y, w - .16], [.027, y, w + .17],
        [.027, y - 1.15 - rand(), w + .02]], [1, 0, 0]);
      b.tint('#302f2b').box('metal', .026, .128, y - .07, y + .09, w - .105, w + .105);
    }
    const pipe = mid + 3.4;
    b.tint('#493e34').cylinder('metal', .125, foot, pipe, .086, crown - foot, 7);
    for (let y = foot + 1; y < crown; y += 2.2)
      b.tint('#989081').box('metal', .012, .243, y, y + .068, pipe - .12, pipe + .12);
  }
  // Past the bend the last eight metres of wall are parallel to the overlook.
  b.frame(at.x + 12 * Math.cos(at.heading), at.y, at.z - 12 * Math.sin(at.heading), at.heading);
  for (const z of [25, 26.4, 27.8, 30.4]) creeper(b, 100 * z, z, -17.2, 4 + rand() * 8, .062, summer);
}

/** Climbing vine fans, in the wall's tangent plane. A second fold on each
 * leaf catches the light at the grazing angle of the lower approach. */
function creeper(b: CityMeshBuilder, seed: number, z: number, y: number, length: number, x: number, summer: boolean): void {
  const rand = seeded(seed);
  const foliage = summer ? ['#6e8a32', '#476930', '#7c962e'] : ['#b3391c', '#eb651c', '#a94816', '#da821e', '#798036'];
  for (let n = -2; n <= 2; n++) {
    const height = length * (.6 + rand() * .4) * (1 - .16 * Math.abs(n));
    const colour = foliage[Math.floor(rand() * foliage.length)]!;
    for (let t = 0; t < 1; t += .24 / height) {
      const u = z + .28 * n + .17 * Math.sin(7 * t + n) + t * n * .29;
      const v = y + height * t;
      for (let k = 0; k < 3; k++) {
        const f = .1 + .19 * rand(), a = u + (rand() - .5) * .42, w = v + (rand() - .5) * .28;
        const d = x + rand() * .047;
        const stem: Vec3 = [d, w + f, a], tip: Vec3 = [d + .085, w - f, a + (rand() - .5) * .51];
        for (const s of [-1, 1]) {
          b.colour.set(colour).multiplyScalar((.42 + .72 * rand()) * (1 - t * .27));
          b.face('wall', [stem, [d + .035, w, a + s * f], tip], [.886, .3, s * .35]);
        }
      }
    }
  }
}
