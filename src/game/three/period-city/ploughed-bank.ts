import type { CityMeshBuilder, Vec3 } from './geometry';
import { poseAt, type PeriodCityCourse } from './layout';

/**
 * What a plough leaves beside a mountain road after a few wet days: separate slumped heaps, uneven in height and width,
 * with bare verge between them. The drawn pictures keep the plain two-plane bank of open-ground.ts. In the Real picture
 * that shape read as a cast kerb, whatever it was painted.
 */
export const BANK_STEP = .7;
/** The bank's place beyond the road edge (m): it never leans over the footpath. */
export const BANK = { inner: 1.72, outer: 3.05, foot: -.09 } as const;
const ROWS = [0, .2, .45, .72, 1] as const;

const hash = (n: number, seed: number) => { const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x); };
/** Smooth value noise along the road, 0 to 1, a new value each `size` metres. */
function noise(p: number, size: number, seed: number): number {
  const at = p / size, i = Math.floor(at), f = at - i, u = f * f * (3 - 2 * f);
  return hash(i, seed) * (1 - u) + hash(i + 1, seed) * u;
}
const ramp = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The heap's crest over its foot at `p` (m); 0 where the verge has thawed bare. */
export function bankCrest(p: number, side: -1 | 1): number {
  const s = side > 0 ? 3 : 11, left = ramp(.36, .62, noise(p, 9, s) * .7 + noise(p, 3.1, s + 1) * .3);
  return left * (.16 + .2 * noise(p, 2.3, s + 2) + .1 * noise(p, 1.1, s + 3));
}
/** The surface over the heap's foot, `e` metres beyond the road edge. */
export function bankHeight(p: number, side: -1 | 1, e: number): number {
  const s = side > 0 ? 5 : 17, inner = BANK.inner + .28 * noise(p, 1.9, s), outer = BANK.outer - .5 * noise(p, 2.7, s + 1);
  const u = (e - inner) / (outer - inner);
  if (u <= 0 || u >= 1) return 0;
  // Steeper toward the road, where the blade cut it, and slumped behind.
  return bankCrest(p, side) * Math.sin(Math.PI * u ** .72) * (.8 + .4 * noise(p + e * 3.7, .9, s + 2));
}

/** Heaps between two places on the course, on one side; `open(middle, half)` says where the plough left the verge clear.
 * They run out over the last metres before such a place, so none ends in a cut and no sliver is left between two. */
export function ploughedBank(b: CityMeshBuilder, course: PeriodCityCourse, side: -1 | 1, from: number, to: number, open: (middle: number, half: number) => boolean): void {
  const cleared = new Map<number, boolean>();
  const clearAt = (i: number) => { let at = cleared.get(i); if (at === undefined) cleared.set(i, at = open(i * BANK_STEP, BANK_STEP / 2)); return at; };
  const left = (p: number) => {
    const i = Math.round(p / BANK_STEP);
    for (let k = 0; k <= 5; k++) if (clearAt(i - k) || clearAt(i + k)) return ramp(1, 6, k);
    return 1;
  };
  // The heaps depend on the place alone, so two chunks meet without a step.
  const stops = [from];
  for (let i = Math.floor(from / BANK_STEP) + 1; i * BANK_STEP < to - .01; i++) if (i * BANK_STEP > from + .01) stops.push(i * BANK_STEP);
  stops.push(to);
  const row = (p: number) => {
    const share = left(p), at = poseAt(course, p), sx = Math.sin(at.heading), cz = Math.cos(at.heading), ox = cz * side, oz = -sx * side;
    return ROWS.map(across => {
      const e = BANK.inner + (BANK.outer - BANK.inner) * across, d = .12, reach = at.width + e;
      const point: Vec3 = [at.x + ox * reach, at.y + BANK.foot + share * bankHeight(p, side, e), at.z + oz * reach];
      const out = share * (bankHeight(p, side, e + d) - bankHeight(p, side, e - d)) / (2 * d), along = share * (bankHeight(p + d, side, e) - bankHeight(p - d, side, e)) / (2 * d);
      const x = -ox * out - sx * along, z = -oz * out - cz * along, length = Math.hypot(x, 1, z);
      return { point, normal: [x / length, 1 / length, z / length] as Vec3 };
    });
  };
  const snow = b.snow;
  // Its own paint is the finish's mask (real/ploughed-snow.ts), so the general snow tint stays off it.
  b.snow = 0; b.colour.set('#e8ecf6');
  let last: ReturnType<typeof row> | null = null;
  for (let i = 1; i < stops.length; i++) {
    const p0 = stops[i - 1]!, p1 = stops[i]!, middle = (p0 + p1) / 2;
    if (Math.max(bankCrest(p0, side) * left(p0), bankCrest(middle, side) * left(middle), bankCrest(p1, side) * left(p1)) < .05) { last = null; continue; }
    const a = last ?? row(p0), c = row(p1);
    for (let k = 1; k < ROWS.length; k++) {
      const n0 = a[k - 1]!, n1 = c[k - 1]!, n2 = c[k]!, n3 = a[k]!;
      b.face('ground', [n0.point, n1.point, n2.point, n3.point], [0, 1, 0]);
      b.smoothPaper('ground', n0.normal, n1.normal, n2.normal, n3.normal);
    }
    last = c;
  }
  b.snow = snow;
}
