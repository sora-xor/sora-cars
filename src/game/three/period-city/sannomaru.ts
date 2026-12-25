import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { hashInts, periodCityPlantingClear, poseAt, SANNOMARU_COURTS, seeded, type PeriodCityLayout } from './layout';
import type { Section } from './open-ground';

/** Paired banks of hooded metal-halide lamps. Tilt the reflectors down
 * and across the clay so only the far side shows its lenses to drivers. */
function floodlights(b: CityMeshBuilder, side: number, z: number): void {
  const x = side * 24.62;
  b.tint('#a19a8d').box('stone', x - .47, x + .47, -1, 1.08, z - .47, z + .47);
  b.tint('#83868c').cylinder('metal', x, 1, z, .2, 12.55, 7);
  b.tint('#3e484e').box('metal', x - .25, x + .25, 11.69, 11.86, z - 1.37, z + 1.37, '');
  for (const y of [12.25, 13.16]) {
    b.tint('#484a50').box('metal', x - .17, x + .17, y, y + .115, z - 1.47, z + 1.47);
    for (const u of [z - .96, z, z + .96]) {
      const front = x - side * .66, rear = x - side * .12;
      const point = (top: boolean, dz: number, back = false): Vec3 =>
        [(back ? rear : front) + (top ? -.18 : .18) * side, y + (top ? .32 : -.32) + (back ? .25 : 0), u + dz];
      b.tint('#737984').face('metal', [point(true, -.4), point(true, .4), point(true, .4, true), point(true, -.4, true)], [-.42 * side, .91, 0]);
      for (const d of [-1, 1]) {
        const t = .4 * d;
        b.tint('#394047').face('metal', [point(false, t), point(true, t), point(true, t, true), point(false, t, true)], [0, 0, d]);
      }
      b.face('metal', [point(false, -.4), point(false, .4), point(false, .4, true), point(false, -.4, true)], [.42 * side, -.91, 0]);
      b.face('metal', [point(true, -.4, true), point(true, .4, true), point(false, .4, true), point(false, -.4, true)], [side * .87, .49, 0]);
      b.colour.setRGB(2.18, 2.48, 2.71);
      b.face('lamp', [point(true, -.34), point(true, .34), point(false, .34), point(false, -.34)], [-side * .87, -.49, 0]);
    }
  }
}

/** Posts, dark green kickboards and open diamond mesh behind the baselines.
 * Only weave the two outer runs that face the road and approaching traffic. */
function fence(b: CityMeshBuilder, across: boolean, near: boolean): void {
  const length = across ? 48 : 36;
  const edge = near ? 0 : across ? 36 : 48;
  const point = (u: number, y: number): Vec3 => across ? [u - 24, y, edge] : [edge - 24, y, u];
  const block = (a: number, c: number, y: number, top: number, half: number) => {
    const [x, , z] = point(a, y), [x1, , z1] = point(c, top);
    b.box('metal', x - half, x1 + half, y, top, z - half, z1 + half, 'b');
  };
  b.tint('#315753');
  for (let i = across ? 0 : 3; i <= (across ? length : length - 3); i += 3) block(i, i, 0, 3.59, .066);
  block(0, length, 3.42, 3.52, .042);
  // Leave the bay between the first two courts open to the path.
  if (across && near) {
    block(0, 15, 0, .53, .048);
    block(18, length, 0, .53, .048);
    b.tint('#aba296');
    for (let i = 0; i < 4; i++)
      b.box('stone', -9.1, -5.9, -.85, -.51 + i * .15, -4.3 + i, -3.3 + i, 'b');
    b.box('stone', -9.1, -5.9, -.85, -.06, -.3, -.11, 'b');
  } else block(0, length, 0, .53, .048);
  if (!near) return;
  b.tint('#4b6963');
  const n: Vec3 = across ? [0, 0, -1] : [-1, 0, 0];
  for (const up of [false, true]) for (let u = -2.5; u < length; u += .5) {
    const a = Math.max(across && u >= 15 ? 18 : 0, u), c = Math.min(across && u < 15 ? 15 : length, u + 3);
    if (c <= a) continue;
    const h = (t: number) => up ? .52 + t - u : 3.52 - (t - u);
    b.face('metal', [point(a, h(a)), point(c, h(c)), point(c, h(c) + .031), point(a, h(a) + .031)], n);
  }
}

function courts(b: CityMeshBuilder): void {
  b.tint('#898579').box('stone', -24.11, 24.11, -.95, -.04, -.11, 36.11, 'bt');
  b.tint('#986d54').flat('wall', -24.1, 24.1, -.1, 36.1, -.04);
  for (const x of [-16, 0, 16]) {
    // Each court gets service boxes, the singles lines, the doubles alleys
    // and a slightly sagging band of white tape over the net.
    b.tint('#af7657').flat('wall', x - 5.5, x + 5.5, 6.1, 29.9, -.02);
    b.tint('#f1e9db');
    for (const u of [-5.5, -4.12, 4.12, 5.5]) b.flat('wall', x + u - .047, x + u + .047, 6.1, 29.9, 0);
    for (const z of [6.1, 11.6, 24.4, 29.9]) {
      const half = Math.abs(z - 18) < 8 ? 4.12 : 5.5;
      b.flat('wall', x - half, x + half, z - .055, z + .055, 0);
    }
    b.flat('wall', x - .045, x + .045, 11.6, 24.4, 0);
    for (const d of [-1, 1]) {
      const end = x + d * 6.4;
      b.tint('#30484a').box('metal', end - .05, end + .05, 0, 1.11, 17.95, 18.05);
      b.front('metal', Math.min(end, x), Math.max(end, x), .08, .86, 18);
      b.tint('#eee4cd').face('wall', [[end, .99, 18], [x, .84, 18], [x, .93, 18], [end, 1.08, 18]], [0, 0, -1]);
    }
  }
  for (const near of [false, true]) {
    fence(b, true, near);
    fence(b, false, near);
    for (const z of [8, 28]) floodlights(b, near ? -1 : 1, z);
  }
}

/** Aizu's municipal sports grounds. Keep the promenade and its path
 * lights between the roadside trees and the enclosures. */
export function sannomaru(b: CityMeshBuilder, layout: PeriodCityLayout, list: readonly Section[]): void {
  const point = (s: Section, edge: number): Vec3 =>
    [s.x + s.cx * (s.width + edge), s.y - .05, s.z + s.cz * (s.width + edge)];
  const summer = layout.course.storySummer;
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1]!, c = list[i]!;
    for (const [near, far] of [[1.67, 6.1], [6.1, 9.7], [9.7, 63]]) {
      const paving = near === 6.1;
      if (paving) b.tint('#ab9f95');
      else b.colour.setRGB(summer ? .58 : 1.12, 1.51, .5);
      b.face(paving ? 'stone' : 'ground', [point(a, near), point(c, near), point(c, far), point(a, far)], [0, 1, 0]);
    }
  }
  const from = list[0]!.p, to = list.at(-1)!.p;
  for (let p = Math.ceil(from / 4) * 4; p < to && p < 5144; p += 4) {
    const at = poseAt(layout.course, p), rng = seeded(hashInts(p, 1986, 631));
    const place = (edge: number, y = -.05) => {
      const off = at.width + edge;
      const x = at.x - Math.cos(at.heading) * off, z = at.z + Math.sin(at.heading) * off;
      b.frame(x, at.y + y, z, at.heading - Math.PI / 2);
      return periodCityPlantingClear(layout, x, z, 1.9);
    };
    // The road climbs here. Each bank of courts has its own level slab.
    if (SANNOMARU_COURTS.includes(p)) {
      place(14, .47);
      courts(b);
    }
    if (p % 20 === 0) {
      place(5.68);
      b.tint('#6c655a').cylinder('stone', 0, 0, 0, .21, .46, 7);
      b.tint('#314346').cylinder('metal', 0, .45, 0, .069, 2.91, 6);
      b.cylinder('metal', 0, 3.26, 0, .19, .14, 7);
      b.tint('#ffbb73').cylinder('lamp', 0, 3.39, 0, .26, .55, 8);
      b.tint('#324141').cylinder('metal', 0, 3.94, 0, .36, .11, 8);
    }
    if (p % 40 === 8) {
      place(10.56);
      b.tint('#796d60');
      for (const x of [-.87, .87]) b.box('stone', x - .09, x + .09, -.08, .51, -.3, .3);
      b.tint('#a56b41');
      for (const z of [-.35, -.11, .13]) b.box('metal', -1.22, 1.22, .51, .59, z, z + .2);
      for (const x of [-.87, .87]) b.box('metal', x - .05, x + .05, .55, 1.08, .23, .32);
      b.box('metal', -1.22, 1.22, .78, 1.09, .13, .23);
    }
    if (p % 12) {
      place(4.48);
      for (let k = 0; k < 3; k++)
        b.plant(FLORA_KIND.bush, k * 1.3 - 1.3, -.04, rng() * .6, rng() * 6.28, 1.2 + .87 * rng(),
          summer ? .1 : .35 + .53 * rng(), .21 + .16 * rng(), .037, Math.floor(rng() * 1000));
    }
    const open = SANNOMARU_COURTS.every(site => Math.abs(site - p) > 31);
    const edge = open && p % 12 === 0 ? 16 + 5 * rng() : p % 8 === 0 ? 55 + rng() * 4 : 0;
    if (edge && place(edge)) {
      const pine = p % 24 === 0;
      b.plant(pine ? FLORA_KIND.pine : FLORA_KIND.maple, 0, -.08, 0, rng() * 6.28, 1.2 + rng() * .73,
        pine || summer ? .14 : 1.34, pine || summer ? .33 : rng() > .45 ? .43 : .082, .025, Math.floor(rng() * 1000));
    }
  }
  b.frame(0, 0, 0, 0);
}
