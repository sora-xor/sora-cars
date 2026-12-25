import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { placed } from './placed';

/**
 * The bronze of the priest Tenkai (天海, 1976, by Kurasawa Minoru) at the corner before Nikkō-bashi. Itagaki Taisuke stands
 * across the road, at the foot of the Kanaya drive (kanaya.ts `memorial`). Tenkai's pose, cloak and boulder follow photographs;
 * their sizes are read off the same pictures
 * (world/research/arcade/nikko-route-119-120.md).
 */
const BRONZE = '#414a40', DARK = '#2c332c';

/** A surface turned about the y axis, its radius squashed front to back. */
function turnedForm(b: CityMeshBuilder, profile: readonly (readonly [number, number])[], x: number, z: number, flat: number, sides = 10, lean = 0): void {
  for (let k = 0; k + 1 < profile.length; k++) for (let i = 0; i < sides; i++) {
    const a = i / sides * Math.PI * 2, c = (i + 1) / sides * Math.PI * 2, [r0, y0] = profile[k]!, [r1, y1] = profile[k + 1]!;
    const at = (r: number, y: number, t: number): Vec3 => [x + Math.cos(t) * r, y, z + lean * y + Math.sin(t) * r * flat], m = (a + c) / 2, n = Math.hypot(r1 - r0, y1 - y0) || 1;
    const normal: Vec3 = [Math.cos(m) * (y1 - y0) / n, (r0 - r1) / n, Math.sin(m) * (y1 - y0) / n];
    b.face('metal', r1 < .001 ? [at(r0, y0, a), at(r0, y0, c), at(r1, y1, a)] : [at(r0, y0, a), at(r0, y0, c), at(r1, y1, c), at(r1, y1, a)], normal);
  }
}
/** A tapered limb between two points. */
function limb(b: CityMeshBuilder, from: Vec3, to: Vec3, r0: number, r1: number): void {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]] as const, l = Math.hypot(...d), u: Vec3 = Math.abs(d[0]) < l * .8 ? [1, 0, 0] : [0, 0, 1];
  const cross = (p: readonly number[], q: readonly number[]): Vec3 => [p[1]! * q[2]! - p[2]! * q[1]!, p[2]! * q[0]! - p[0]! * q[2]!, p[0]! * q[1]! - p[1]! * q[0]!];
  let v = cross(d, u); const lv = Math.hypot(...v); v = [v[0] / lv, v[1] / lv, v[2] / lv]; const s = cross(d, v), w: Vec3 = [s[0] / l, s[1] / l, s[2] / l];
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2, c = (i + 1) / 7 * Math.PI * 2, m = (a + c) / 2, dir = (t: number): Vec3 => [v[0] * Math.cos(t) + w[0] * Math.sin(t), v[1] * Math.cos(t) + w[1] * Math.sin(t), v[2] * Math.cos(t) + w[2] * Math.sin(t)];
    const at = (p: Vec3, r: number, t: number): Vec3 => { const q = dir(t); return [p[0] + q[0] * r, p[1] + q[1] * r, p[2] + q[2] * r]; };
    b.face('metal', [at(from, r0, a), at(from, r0, c), at(to, r1, c), at(to, r1, a)], dir(m));
  }
}
/** The natural boulder under him, its faces grooved upright, with a bronze plaque let into the front. */
function boulder(b: CityMeshBuilder, height: number): void {
  const sides = 14, rings = [[1.28, -1], [1.24, .35], [1.12, 1.05], [.98, 1.7], [.82, height - .12], [.7, height]] as const;
  const at = (i: number, k: number): Vec3 => {
    const a = i % sides / sides * Math.PI * 2, [r, y] = rings[k]!, groove = 1 + .075 * Math.sin(i % sides * 2.4) + .035 * Math.sin(i % sides * 5.1 + k * 1.3);
    return [Math.cos(a) * r * groove + (k > 3 ? .05 : 0), y, Math.sin(a) * r * groove * .86];
  };
  // One rock: no joints, and each upright groove keeps its tone from foot to top.
  b.uncut = true;
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < sides; i++) {
    const m = (i + .5) / sides * Math.PI * 2;
    b.tint(['#8b887e', '#7d7a71', '#94918a', '#838077'][i * 5 % 4]!).face('granite', [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)], [Math.cos(m) * .96, .28, Math.sin(m) * .96]);
  }
  b.tint('#8f8c83'); for (let i = 0; i < sides; i++) b.face('granite', [[0, height + .02, 0], at(i, rings.length - 1), at(i + 1, rings.length - 1)], [0, 1, 0]);
  b.uncut = false;
  b.tint(DARK).box('metal', -.27, .27, .55, 1.85, -1.16, -.8, 'bk');
}

/** Tenkai, hooded, his hands together inside a heavy cloak. He faces -z, a fir at his back. */
export function tenkai(b: CityMeshBuilder): void {
  placed(b, 0, 0, 2.2, 0, () => figure(b));
  b.plant(FLORA_KIND.cedar, 1.2, -.1, 4.7, .7, .55, .09, .17, .06, 417);
}
function figure(b: CityMeshBuilder): void {
  const y = 2.3;
  boulder(b, y);
  // The robes, and the cloak hanging open over them from the shoulders.
  b.tint(DARK); turnedForm(b, [[.5, y], [.46, y + .5], [.4, y + 1.2], [.34, y + 1.6]], 0, -.06, .8, 10);
  b.tint(BRONZE); turnedForm(b, [[.66, y + .06], [.62, y + .5], [.55, y + 1.05], [.5, y + 1.42], [.4, y + 1.66], [.18, y + 1.82]], 0, .08, .78, 12);
  for (const s of [-1, 1]) {
    limb(b, [s * .4, y + 1.56, .02], [s * .47, y + 1.16, -.2], .15, .17); limb(b, [s * .47, y + 1.16, -.2], [s * .05, y + 1.24, -.46], .16, .09);
    b.face('metal', [[s * .5, y + 1.08, -.14], [s * .14, y + 1.12, -.44], [s * .18, y + .5, -.4], [s * .5, y + .42, -.2]], [s * .6, 0, -.8]);
  }
  // Face, then the hood drawn round it and down on to the shoulders.
  turnedForm(b, [[.11, y + 1.76], [.15, y + 1.88], [.15, y + 2.04], [.1, y + 2.14], [0, y + 2.17]], 0, -.05, 1);
  b.tint(DARK); turnedForm(b, [[.32, y + 1.62], [.24, y + 1.84], [.22, y + 2.08], [.12, y + 2.25], [0, y + 2.3]], 0, .06, .95);
}
