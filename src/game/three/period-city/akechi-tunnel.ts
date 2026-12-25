import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { seeded } from './layout';
import { face, rock } from './valley-bank';

/** The 1932 road still carried two-way traffic to the lake. The branch turns
 * behind the trees, separate from the timed road. Coordinates face up the bore. */
function approach(b: CityMeshBuilder): void {
  const path = [[0, 15], [0, 0], [0, -5], [-1.5, -9.3], [-5.4, -12.1], [-10.3, -12.3],
    [-15, -10.5], [-21, -6.3], [-28, -2.8], [-36, 1.4], [-41, 6.4]] as const;
  const cross = (i: number, d: number, y: number): Vec3 => {
    const [x, z] = path[i]!, p = path[Math.max(0, i - 1)]!, q = path[Math.min(path.length - 1, i + 1)]!;
    const yaw = Math.atan2(p[0] - q[0], p[1] - q[1]);
    return [x + d * Math.cos(yaw), y + Math.max(0, i - 4) * .28, z - d * Math.sin(yaw)];
  };
  for (let i = 1; i < path.length; i++) {
    const point = (d: number, y: number) => cross(i, d, y), last = (d: number, y: number) => cross(i - 1, d, y);
    b.tint(i === 1 ? '#312f33' : '#797678');
    face(b, 'ground', [last(-3.86, 0), last(3.86, 0), point(3.86, 0), point(-3.86, 0)]);
    for (const s of [-1, 1]) {
      const edge = s * 3.85, line = s * 3.16;
      b.tint('#767268');
      face(b, 'stone', [last(edge, 0), last(edge, -5), point(edge, -5), point(edge, 0)], [s, 0, -1]);
      b.tint(i === 1 ? '#756f64' : '#decdb4');
      face(b, 'wall', [last(line, .018), last(line + .11, .018), point(line + .11, .018), point(line, .018)]);
      if (i < 2) continue;
      const [x, y, z] = point(edge, 0);
      b.tint('#aaa496').cylinder('metal', x, y - .1, z, .074, .96, 6);
      b.tint('#ef8632').cylinder('floodlit', x, y + .75, z, .081, .09, 6);
      for (const h of [.28, .66]) face(b.tint('#948e80'), 'metal',
        [last(edge, h), last(edge, h + .065), point(edge, h + .065), point(edge, h)], [0, 0, -1]);
    }
  }
}

export function akechiTunnel(b: CityMeshBuilder, summer: boolean): void {
  const rand = seeded(6852), radius = 3.95, spring = 2.6, top = 8.3;
  approach(b);
  b.tint('#100f16').front('wall', -4, 4, -.1, 6.6, 14.8);
  for (const side of [-1, 1] as const) {
    const x = side * radius;
    b.tint('#857e73').box('stone', side < 0 ? -9 : x, side < 0 ? x : 9, -4, top, 0, 9);
    b.tint('#484546').side('stone', x - side * .016, -.2, 14.9, 0, spring, side === 1 ? -1 : 1);
    b.tint('#baad96').box('wall', x - .01 + Math.min(0, side * .75), x + .01 + Math.max(0, side * .75), -1, spring, -.27, .016);
    const pier = side * 7.16;
    b.tint('#9d8e7c').box('stone', pier - .68, pier + .68, -4, top + .52, -.62, 1);
    for (const y of [1.1, top - .03, top + .52]) b.tint('#cabc9f').box('wall', pier - .83, pier + .83, y, y + .27, -.79, 1.24);
    const wing: Vec3 = [side * 15, 3.8, -2.1];
    face(b.tint('#80796b'), 'stone', [[pier, -4, 0], [pier, top, 0], wing, [wing[0], -4, wing[2]]], [0, 0, -1]);
    for (let j = 0; j < 4; j++) {
      const z = j * 4.7, u = side * 3.71;
      b.tint('#403b35').box('metal', u - .24, u + .24, 2.77, 3.6, z - .41, z);
      b.colour.setRGB(1.38, .62, .13);
      b.box('lamp', u - .133, u + .133, 2.93, 3.35, z - .47, z - .42);
      b.beacon(u, 3.14, z - .49, 1.5, .65, .1, .46);
    }
  }
  const arch = (k: number, r: number, z: number): Vec3 => {
    const angle = Math.PI * k / 21;
    return [Math.cos(angle) * r, spring + Math.sin(angle) * r, z];
  };
  for (let i = 0; i < 21; i++) {
    const a = arch(i, radius, 0), c = arch(i + 1, radius, 0);
    b.tint('#908878').face('stone', [a, c, [c[0], top, 0], [a[0], top, 0]], [0, 0, -1]);
    const keystone = i === 10, z = keystone ? -.44 : -.27, r = keystone ? 4.98 : 4.68;
    const left = arch(i, radius, z), right = arch(i + 1, radius, z);
    b.tint(keystone ? '#e7d9b9' : i % 2 ? '#b4a896' : '#cec1a7');
    b.face('wall', [left, right, arch(i + 1, r, z), arch(i, r, z)], [0, 0, -1]);
    face(b.tint('#4e4945'), 'stone', [left, right, arch(i + 1, radius, 15), arch(i, radius, 15)], [-a[0], -.68 - a[1] + spring, 0]);
    face(b.tint('#887d71'), 'wall', [arch(i, r, z), arch(i + 1, r, z), arch(i + 1, r, 0), arch(i, r, 0)]);
  }
  b.tint('#b6ab94').box('wall', -9.2, 9.2, top - .21, top + .19, -.48, 1.71);
  b.tint('#624d3c').box('metal', -1.5, 1.5, 7.1, 7.96, -.38, 0);
  b.tint('#26272a').front('metal', -1.37, 1.37, 7.17, 7.89, -.395);
  // Cast bronze mountain relief in the inset tablet.
  for (const x of [-.62, 0, .62]) {
    const h = x === 0 ? 7.84 : 7.68;
    b.tint('#c19f58').face('metal', [[x - .54, 7.25, -.407], [x + .49, 7.25, -.407], [x, h, -.416]], [0, 0, -1]);
  }
  // Ferns and outcrops on the inside of the old road. Keep the view into
  // the bore open and the base of the wing walls tucked into the bank.
  for (let k = 0; k < 36; k++) {
    const x = 5.1 + 10.5 * rand(), z = -3.8 - 9.8 * rand(), r = .63 + rand() * 1.28;
    rock(b, [x, -1.82, z], r, 1.4 + 1.46 * rand(), false, rand, .56);
    b.plant(FLORA_KIND.bush, x, -.51, z, rand() * 6, 1.45 + rand(), .25, .36, .095, k * 32);
  }
  for (const [x, z, scale] of [[10, -6, .88], [15, -8, 1.17], [18, -11, 1.05], [6.94, -9, .53]] as const)
    b.plant(FLORA_KIND.maple, x, -1.26, z, rand() * 6, scale, summer ? .19 : .83, summer ? .44 : .12, .068, x * 100);
  for (let k = 0; k < 12; k++) {
    const x = -6.2 - .9 * k, z = -2.5 - rand() * 2.2;
    b.plant(FLORA_KIND.bush, x, -.83, z, rand() * 6, 1.6 + rand(), .28, .39, .063, k * 169);
    rock(b, [x, -1.21, z], 1.08, 1.15, true, rand, .57);
  }
  // Leave the vaulted tube hollow. The shoulder stones start outside the opening.
  for (let k = 0; k < 35; k++) {
    const x = rand() * 42 - 21, wide = Math.abs(x) > 12;
    const z = wide ? 3.4 + rand() * 13 : 21 + rand() * 8;
    const r = 4.1 + 2.6 * rand(), h = 10 + 9 * rand() - Math.abs(x) * .29;
    rock(b, [x, 1, z], r, h, true, rand, .54);
    if (!wide || z > 8) b.plant(FLORA_KIND.cedar, x, h * .43, z, rand() * 6, .61 + .58 * rand(), .11, .19, .1, k * 89);
  }
  for (let k = 0; k < 29; k++) {
    const x = rand() * 17 - 8.5, z = 1.7 + rand() * 5;
    rock(b, [x, 8.1, z], 1.35, 1.75 + rand(), false, rand, .61);
    const tree = k % 4 === 0;
    b.plant(tree ? FLORA_KIND.maple : FLORA_KIND.bush, x, 9, z, rand() * 6, .74 + .36 * rand(),
      tree && !summer ? .93 : .21, tree && !summer ? .12 : .42, .07, k * 65);
  }
}
