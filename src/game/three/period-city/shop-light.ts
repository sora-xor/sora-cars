import * as THREE from 'three';
import type { CityMeshBuilder } from './geometry';

/**
 * Light pools on the pavement before the lit fronts (graphics round 25, docs/graphics-r25/city.md).
 *
 * In the night targets (kanda-night-l095, the office street, Aizu Nanokamachi), what separates the painted streets from
 * ours at a glance is light, not geometry: each lit front lays warm light on the pavement before it, out to the kerb,
 * and the pavement falls back to cool shade a few steps along. Round 23's bounce light (world-gi.ts) does this for the
 * eight fronts nearest the camera, so the frame's eye-level band went dark a few shops ahead. Here every lit front
 * carries its own pool, baked into the city's geometry: faces on the frontage, the raised walk's top and the curb's face,
 * a little wider than the opening, whose warm light falls off toward the kerb and fades at its ends. It is added to the frame
 * (no three.js light, no shadow, no depth write) after dark only, so a day frame is unchanged.
 *
 * `shopPools` (PeriodCity.shopPools): 1 builds the pools; 0 builds the street exactly as before (build time; setting it
 * rebuilds). `shopPoolLight` (PeriodCity.shopPoolLight), live: x the light at the facade (scene-linear, times the city's
 * night), y the metres over which it falls by e toward the kerb, z the share of the quad's length its ends fade over, w the
 * light the curb's face keeps of the walk's at its edge.
 */
export const shopPools = { value: 2 };
export const shopPoolLight = { value: new THREE.Vector4(2, 2.4, .22, .6) };
/**
 * GFX-CITY-2 (docs/graphics-r25/city.md), `shopPools` 2: on a bend the pool follows the drawn kerb. Level 1 laid it from
 * the lot's clearance alone, as if the kerb ran straight and parallel to the facade: on 6 of 146 Tokyo lots its curb
 * strip stood more than 5 cm into the lane (about 1 m at worst), a glowing band over the road where cars drive. Now the
 * clearance is measured along the lot's -Z to the drawn road edge (`roadEdgeAt`) across the pool's length. Where it
 * stays within POOL_KERB_EXACT of the lot's clearance the pool is level 1's exactly; elsewhere the three strips are
 * laid in short pieces (at most POOL_PIECE m, halved down to POOL_PIECE_LEAST where the kerb bends between their ends)
 * whose corners stand on the kerb; where even the least piece misses the kerb by more than POOL_KERB_SAG, or no kerb of
 * the lot's own stretch lies before it, there is no pool. The pieces also break wherever one of the strips' lines turns
 * (`roadEdgeKinks`: the drawn kerb is straight between poses), so each strip is exact between its corners, and each strip's
 * edge is measured on its own line (the profile's width out along each pose's normal, as infrastructure.ts draws it).
 * Both tolerances stay under the 6 mm the curb's light stands before the curb (Codex review: at 15 mm it went into the
 * concrete over part of a piece).
 */
export const POOL_KERB_EXACT = .004, POOL_KERB_SAG = .004, POOL_PIECE = 2, POOL_PIECE_LEAST = .25;
/**
 * GFX-CITY-2 (merged-round review, C4): 1 (the default) lays a painted front's pools bay by bay (`poolRuns`): before each
 * run of lit bays, none before a shutter, so a lone shutter tile no longer lights the pavement and the open bays beside a
 * shuttered one keep their light. 0 decides once for the whole front by its first tile, as before. Build time:
 * PeriodCity.poolBays rebuilds.
 */
export const poolBays = { value: 1 };
/** One bay of a front, its local X span and the light its pool takes (0 none). */
export interface PoolSpan { readonly x0: number; readonly x1: number; readonly level: number }
/**
 * Runs of neighbouring lit bays (level above 0), each at its brightest bay's level: one pool per run, so lit neighbours
 * share one light (two pools side by side would add up over their overhangs and fade apart between them).
 */
export function poolRuns(spans: readonly PoolSpan[]): PoolSpan[] {
  const runs: PoolSpan[] = [];
  for (const span of [...spans].sort((p, q) => p.x0 - q.x0)) {
    const last = runs.at(-1);
    if (!(span.level > 0) || !(span.x1 > span.x0)) continue;
    if (last && Math.abs(span.x0 - last.x1) < 1e-6) runs[runs.length - 1] = { x0: last.x0, x1: span.x1, level: Math.max(last.level, span.level) };
    else runs.push({ ...span });
  }
  return runs;
}
/** A pool whose kerb lies more than this far (m) off the lot's own clearance anywhere along it is left off (a mouth, a road's end). */
export const POOL_KERB_WANDER = 1.5;
/** The drawn road (infrastructure.ts 'Beveled curb and sidewalk'): each pose's edge along its own normal, straight between poses. */
export interface PoolRoad {
  readonly length: number; readonly circuit: boolean;
  readonly poses: readonly { readonly p: number; readonly x: number; readonly z: number; readonly heading: number; readonly width: number }[];
}
/** The lot's frame for `roadEdgeAt`: its progress and side, the facade's front-centre, its yaw and width. */
export interface PoolLot { readonly p: number; readonly side: -1 | 1; readonly x: number; readonly z: number; readonly yaw: number; readonly width: number }

/** The runs of poses near the lot (within `span` metres of its progress, its own width either side), wrapping on a circuit. */
function poseRanges(road: PoolRoad, lot: PoolLot, span: number): [number, number][] {
  const { poses } = road, from = lot.p - span - lot.width / 2, to = lot.p + span + lot.width / 2;
  const first = (value: number) => { let lo = 0, hi = poses.length; while (lo < hi) { const mid = (lo + hi) >>> 1; if (poses[mid]!.p < value) lo = mid + 1; else hi = mid; } return lo; };
  const ranges: [number, number][] = [];
  const add = (a: number, b: number) => { const i = Math.max(0, first(a) - 1), j = Math.min(poses.length - 1, first(b)); if (j > i) ranges.push([i, j]); };
  add(from, to);
  if (road.circuit) { if (from < poses[0]!.p) add(from + road.length, to + road.length); if (to > poses.at(-1)!.p) add(from - road.length, to - road.length); }
  return ranges;
}

/**
 * Metres from the lot's facade at local `x` along its -Z (toward the road) to the drawn road edge of the lot's own
 * stretch (poses within `span` metres of the lot's progress, on its side), or null where none lies that way. `offset`
 * measures to the line that far out from the edge along each pose's normal (a strip of the kerb's profile).
 */
export function roadEdgeAt(road: PoolRoad, lot: PoolLot, x: number, span = 40, offset = 0): number | null {
  const { poses } = road, c = Math.cos(lot.yaw), s = Math.sin(lot.yaw);
  if (poses.length < 2 || !Number.isFinite(x)) return null;
  const ox = lot.x + x * c, oz = lot.z - x * s, dx = -s, dz = -c;
  let best = Infinity;
  for (const [i0, i1] of poseRanges(road, lot, span)) {
    let ax = 0, az = 0;
    for (let i = i0; i <= i1; i++) {
      const pose = poses[i]!, lateral = lot.side * (pose.width + offset);
      const bx = pose.x + Math.cos(pose.heading) * lateral, bz = pose.z - Math.sin(pose.heading) * lateral;
      if (i > i0) {
        // O + tD = A + u(B - A): Cramer's rule on the 2x2 system.
        const ex = bx - ax, ez = bz - az, det = ex * dz - ez * dx;
        if (Math.abs(det) > 1e-9) {
          const wx = ax - ox, wz = az - oz, t = (ex * wz - ez * wx) / det, u = (dx * wz - dz * wx) / det;
          if (t > 0 && u >= -1e-9 && u <= 1 + 1e-9) best = Math.min(best, t);
        }
      }
      ax = bx; az = bz;
    }
  }
  return Number.isFinite(best) ? best : null;
}

/** The local x (strictly between a and c, on the street side) of every corner of the lines `offsets` out from the road edge: where a strip turns. */
export function roadEdgeKinks(road: PoolRoad, lot: PoolLot, a: number, c: number, offsets: readonly number[], span = 40): number[] {
  const { poses } = road, cos = Math.cos(lot.yaw), sin = Math.sin(lot.yaw), out: number[] = [];
  if (poses.length < 2) return out;
  for (const [i0, i1] of poseRanges(road, lot, span)) for (let i = i0; i <= i1; i++) {
    const pose = poses[i]!;
    for (const offset of offsets) {
      const lateral = lot.side * (pose.width + offset);
      const wx = pose.x + Math.cos(pose.heading) * lateral - lot.x, wz = pose.z - Math.sin(pose.heading) * lateral - lot.z;
      const x = wx * cos - wz * sin, z = wx * sin + wz * cos;
      if (z < 0 && x > a && x < c) out.push(x);
    }
  }
  return out.sort((p, q) => p - q);
}

/**
 * The pool's clearance across its length, from a ← to c along the facade: pieces (local x, clearance) whose straight
 * runs follow the kerb within POOL_KERB_SAG, or null where it cannot be followed. `kerb` gives the clearance at a
 * local x (roadEdgeAt).
 */
export function poolKerbPieces(kerb: (x: number) => number | null, a: number, c: number, clearance: number, kinks: readonly number[] = []):
  { readonly x: number[]; readonly clearance: number[] } | null {
  const xs: number[] = [], cs: number[] = [];
  if (!Number.isFinite(a) || !Number.isFinite(c) || !(c > a) || !Number.isFinite(clearance)) return null;
  const at = (x: number) => { const value = kerb(x); return value !== null && Math.abs(value - clearance) <= POOL_KERB_WANDER ? value : null; };
  const start = at(a);
  if (start === null) return null;
  xs.push(a); cs.push(start);
  // Halve a piece while the kerb at its middle stands off the straight run between its ends.
  const run = (x0: number, c0: number, x1: number, c1: number): boolean => {
    const mid = (x0 + x1) / 2, cm = at(mid);
    if (cm === null) return false;
    // A quarter of the way in too: a kink of the drawn kerb near one end shows little at the middle.
    const q0 = at((x0 + mid) / 2), q1 = at((mid + x1) / 2);
    if (q0 === null || q1 === null) return false;
    const off = Math.max(Math.abs(cm - (c0 + c1) / 2), Math.abs(q0 - (c0 * 3 + c1) / 4), Math.abs(q1 - (c0 + c1 * 3) / 4));
    if (off <= POOL_KERB_SAG) { xs.push(x1); cs.push(c1); return true; }
    if (x1 - x0 <= POOL_PIECE_LEAST * 1.0001) return false;
    return run(x0, c0, mid, cm) && run(mid, cm, x1, c1);
  };
  // Even pieces, broken again at the kerb's corners (each piece then lies on one straight stretch of every strip's line).
  const pieces = Math.max(1, Math.ceil((c - a) / POOL_PIECE - 1e-9)), even = Array.from({ length: pieces }, (_, k) => a + (c - a) * (k + 1) / pieces);
  const ends = [...even, ...kinks.filter(x => Number.isFinite(x) && x > a && x < c && even.every(e => Math.abs(e - x) > .02))].sort((p, q) => p - q);
  for (const x1 of ends) {
    const x0 = xs.at(-1)!, c0 = cs.at(-1)!;
    if (x1 - x0 < 1e-6) continue;
    const c1 = at(x1);
    if (c1 === null || !run(x0, c0, x1, c1)) return null;
  }
  return { x: xs, clearance: cs };
}
/** The pool's warm light (scene-linear), a shop front's lamps and tubes through its glass. */
const POOL_COLOUR = new THREE.Color(1, .6, .3);
/** A front's pool reaches this far past each end of its opening (m); a front set back further than POOL_DEEPEST (m) has none. */
export const POOL_OVERHANG = .9, POOL_DEEPEST = 8;
/**
 * The street's kerb and raised sidewalk (infrastructure.ts, 'Beveled curb and sidewalk'), in metres out from the road
 * edge and up from the road: the curb's face at 0.25, the walk's top (0.18 up) from 0.31 to 1.6, its back at 1.67. Past
 * it the frontage is the urban ground (urban-ground.ts: the road's height less 0.08, blended between 8 m grid vertices),
 * up to the facade: the frontage's light lies at the road's level (`frontage`), clear of that blend (r9 laid it 0.05
 * below the road and lost it under the ground in places). r6's first pools lay under the raised walk, where the eye looks.
 */
export const KERB_PROFILE = { face: .25, walkFrom: .31, walkTo: 1.6, back: 1.67, top: .18, foot: -.04, lip: .12, frontage: 0 } as const;
/** How far the curb's light stands before the curb's face (m). */
export const POOL_CURB_GAP = .006;
/** The lines out from the road edge that the pool's strips stand on (GFX-CITY-2): the edge, the curb's light, the walk's front and back, the frontage's end. */
export const POOL_LINES = [0, KERB_PROFILE.face - POOL_CURB_GAP, KERB_PROFILE.walkFrom, KERB_PROFILE.walkTo, KERB_PROFILE.back] as const;
/** The drawn kerb before a lot (level 2): the facade's distance to a line `offset` out from the road edge at local x, and where the lines turn. */
export interface PoolKerb { at(x: number, offset?: number): number | null; kinks(a: number, c: number): number[] }
/** `PoolKerb` of a lot on a road (buildings.ts). */
export function poolKerb(road: PoolRoad, lot: PoolLot): PoolKerb {
  return { at: (x, offset = 0) => roadEdgeAt(road, lot, x, 40, offset), kinks: (a, c) => roadEdgeKinks(road, lot, a, c, POOL_LINES) };
}

/**
 * The pool before a lit opening from x0 to x1 (the lot's local X, facade at z 0, the street toward -Z), across the
 * `clearance` metres from the facade to the road edge, the road's level `road` metres from the lot's frame, at `level` of
 * a lit shop's light (a hall's is less). It follows the ground: the frontage, the raised walk's top and the curb's face.
 * The vertex colour carries the level (red) and, in metres from the facade, where the face starts (green) and how far it
 * runs (blue): the light falls off with that distance. A blue of 0 marks the curb's face (the walk's edge light).
 * GFX-CITY-2: a piece laid on a bend carries its corners' own metres in its print's v (geometry.ts `poolMetres`), so
 * neighbouring pieces meet at one light; its blue is then -1 (pavement) or -2 (the curb's face), its green its start.
 */
export function shopPool(b: CityMeshBuilder, x0: number, x1: number, clearance: number, road: number, level: number, kerb?: PoolKerb): void {
  if (level <= 0 || clearance > POOL_DEEPEST) return;
  const a = x0 - POOL_OVERHANG, c = x1 + POOL_OVERHANG, k = KERB_PROFILE;
  // GFX-CITY-2: the drawn kerb, where the builder knows the road (level 2).
  const pieces = kerb ? poolKerbPieces(x => kerb.at(x), a, c, clearance, kerb.kinks(a, c)) : null;
  if (kerb && !pieces) return;
  const kept = b.colour.clone(), print = b.print;
  // The pool's faces take their place along its length (0 to 1, the ends' fade) as their print (geometry.ts): the whole
  // length for level 1's three faces, exactly the corners' 0 and 1 it had.
  b.print = [0, 0, 1, 1];
  if (!pieces || pieces.clearance.every(value => Math.abs(value - clearance) <= POOL_KERB_EXACT)) {
    const back = clearance - k.back, walkTo = Math.max(0, clearance - k.walkTo), walkFrom = clearance - k.walkFrom;
    // The frontage between the facade and the walk's back.
    if (back > .05) { b.colour.setRGB(level, 0, back); b.flat('pool', a, c, 0, -back, road + k.frontage, 1); }
    // The walk's top, then the curb's face toward the road.
    b.colour.setRGB(level, walkTo, walkFrom - walkTo);
    b.flat('pool', a, c, -walkTo, -walkFrom, road + k.top + .012, 1);
    b.colour.setRGB(level, walkFrom, 0);
    b.front('pool', a, c, road + k.foot, road + k.lip, -(clearance - k.face) - POOL_CURB_GAP, -1);
  } else if (kerb && Math.max(...pieces.clearance) <= POOL_DEEPEST) {
    // On a bend: piece by piece, each corner of each strip on that strip's own line at its x (the profile's widths are
    // square to the kerb, out along each pose's normal; Codex review: scaled from the edge's slope they missed on a
    // widening road). Each corner carries its own metres from the facade, so the light runs on unbroken across pieces.
    const length = c - a, xs = pieces.x, cs = pieces.clearance;
    const line = (offset: number) => xs.map((x, i) => offset === 0 ? cs[i]! : kerb.at(x, offset) ?? cs[i]! - offset);
    const back = line(k.back), to = line(k.walkTo).map(value => Math.max(0, value)), from = line(k.walkFrom), face = line(k.face - POOL_CURB_GAP);
    const y = road + k.top + .012;
    for (let i = 1; i < xs.length; i++) {
      const xa = xs[i - 1]!, xb = xs[i]!, ua = (xa - a) / length, ub = (xb - a) / length;
      b.print = [ua, 0, ub, 1];
      // The frontage, where either end has one (Codex review: a wedge whose narrow end ran out was left off whole).
      if (Math.max(back[i - 1]!, back[i]!) > .05) {
        const ba = Math.max(0, back[i - 1]!), bb = Math.max(0, back[i]!);
        b.colour.setRGB(level, 0, -1); b.poolMetres = [0, 0, bb, ba];
        b.face('pool', [[xa, road + k.frontage, 0], [xb, road + k.frontage, 0], [xb, road + k.frontage, -bb], [xa, road + k.frontage, -ba]], [0, 1, 0]);
      }
      b.colour.setRGB(level, (to[i - 1]! + to[i]!) / 2, -1); b.poolMetres = [to[i - 1]!, to[i]!, from[i]!, from[i - 1]!];
      b.face('pool', [[xa, y, -to[i - 1]!], [xb, y, -to[i]!], [xb, y, -from[i]!], [xa, y, -from[i - 1]!]], [0, 1, 0]);
      // The curb's face, its corners from the far end as front() winds them: the print runs from ub to ua.
      b.print = [ub, 0, ua, 1];
      b.colour.setRGB(level, (from[i - 1]! + from[i]!) / 2, -2); b.poolMetres = [from[i]!, from[i - 1]!, from[i - 1]!, from[i]!];
      b.face('pool', [[xb, road + k.foot, -face[i]!], [xa, road + k.foot, -face[i - 1]!], [xa, road + k.lip, -face[i - 1]!], [xb, road + k.lip, -face[i]!]], [0, 0, -1]);
    }
    b.poolMetres = null;
  }
  b.colour.copy(kept); b.print = print;
}

/** The pools' material: added light, after dark only, no depth write, no fog (the pixel-art grade takes the distance), the alpha tag kept. */
export function shopPoolMaterial(night: { value: number }): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    name: 'period-city-shop-pools',
    uniforms: { cityNight: night, cityShopPool: shopPoolLight, cityPoolColour: { value: POOL_COLOUR } },
    vertexColors: true,
    vertexShader: /* glsl */ `
      varying vec2 vPoolUv; varying vec3 vPool;
      void main() {
        vPoolUv = uv; vPool = color;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float cityNight; uniform vec4 cityShopPool; uniform vec3 cityPoolColour;
      varying vec2 vPoolUv; varying vec3 vPool;
      void main() {
        float fade = max(cityShopPool.z, 1e-3);
        float ends = smoothstep(0., fade, vPoolUv.x) * (1. - smoothstep(1. - fade, 1., vPoolUv.x));
        // The pavement: brightest at the facade, falling toward the kerb (green the face's start, blue its run, in metres from
        // the facade). The curb's face (blue 0): the walk's edge light.
        // GFX-CITY-2: a piece on a bend (blue -1 pavement, -2 the curb's face) carries its metres in v.
        float metres = vPool.b < 0. ? vPoolUv.y : vPool.g + vPoolUv.y * vPool.b;
        float fall = exp(-metres / max(cityShopPool.y, .01)) * (vPool.b > 0. || (vPool.b < 0. && vPool.b > -1.5) ? 1. : cityShopPool.w);
        gl_FragColor = vec4(cityPoolColour * (cityShopPool.x * vPool.r * clamp(cityNight, 0., 1.) * ends * fall), 1.);
      }`,
    // Light added to the colour only: the scene target's alpha tags materials for the pixel pass (water .5, the ground's
    // classes; stages.ts resolve), and r7's additive blend raised it under the pools, so the walk lost its wet mottle.
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    transparent: true, depthWrite: false, fog: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  return material;
}
