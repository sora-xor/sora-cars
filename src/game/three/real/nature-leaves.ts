import * as THREE from 'three';
import { MAPLE_LEAF_GLSL } from '../maple-leaf-glsl';
import { decorateRealGloss } from './gloss';
import { litterOptions, roadLeafUniforms, roadLeavesLaid } from './nature-litter';
import { natureUniforms } from './nature-trees';

/**
 * The real picture's fallen leaves on the autumn roads (round 27, fourth pass, NATURE): whole leaves lying flat on the
 * asphalt, as every autumn mock-up strews them. Scattered across the lanes, few in the wheel tracks, more on the crown
 * between the lanes and toward the edges; drifted in a band along each kerb, deepest on the inside of a hairpin; on the
 * kerb's walkway; over the open verges and the wood's edge. Maple leaves for the most part (crimson, scarlet, orange,
 * amber and gold, in patches as the trees above turn), more oval zelkova and beech leaves under the woods, a few ginkgo
 * fans; each leaf drawn by its shader on one card (the maple outline the city's leaves use, `maple-leaf-glsl.ts`).
 *
 * They replace the period city's leaf squares in the real picture (`litterOptions.roadLeaves`; the squares come back at
 * 0). Lit as the road is: the world adds its street lamps' pools and the cars' contact shade (`decorate`), the sun's
 * shadows fall on them. In the rain they lie stuck flat, darker and glossy, their gloss at the foot of the soaked film's
 * band (.9 when soaked, as ROAD's wet paint), so the wet road's long lamp columns run on over a leaf at half strength
 * instead of breaking at each one, and the reflections of the street lie over the leaves as over the road.
 *
 * Laid by stretches of road (LEAF_CHUNK metres) as they come within the window round the camera, into slots of one
 * instanced mesh: a stretch's leaves are worked out once, as it comes in, and nothing is allocated per frame. Far off,
 * where a leaf lying flat would cover less than a pixel's height and only sparkle, fewer leaves lie, each larger
 * (LEAF_GROW_FROM, with extra spread for the low viewing angle), and each leaf shrinks away; past LEAF_FADE_FROM
 * they all shrink to nothing by LEAF_FADE_TO.
 */
export interface LeafSite {
  readonly length: number; readonly circuit: boolean; readonly from: number; readonly to: number;
  readonly pose: (p: number) => { readonly x: number; readonly y: number; readonly z: number; readonly heading: number; readonly width: number };
  /** The stretches (progress, m) where leaves lie: the period city's autumn stretches. */
  readonly ranges: readonly (readonly [number, number])[];
  /** A mountain parapet takes the place of both the walkway and its verge. */
  readonly walkwayAt?: (p: number) => boolean;
  /** What grows beside the road (a wood's floor, open grass, or nothing: pavement, buildings). */
  readonly cover?: (p: number, side: -1 | 1) => 'wood' | 'open' | null;
  /** Ground height at a world point (null where there is none), for the verges' leaves. */
  readonly groundAt?: (x: number, z: number) => number | null;
  /** Whether a verge leaf may lie here (off the lots and the other legs of the road). */
  readonly clear?: (x: number, z: number, radius: number, p: number) => boolean;
  /** One lane each way (ROAD's one-way mountain road paints one wide lane), else two a side. */
  readonly oneWay?: boolean;
}

/** Metres of road per stretch, stretches held, and the most leaves a stretch can hold. */
export const LEAF_CHUNK = 6, LEAF_SLOTS = 32, LEAF_PER_CHUNK = 2400;
/** The window kept round the camera (m of progress behind, ahead). */
export const LEAF_BEHIND = 30, LEAF_AHEAD = 140;
/** Stations along a stretch, every STEP m. */
const STEP = .25;
/** From this distance (m) fewer, larger leaves lie (up to LEAF_GROW_MAX times larger); all shrink away from FADE_FROM to FADE_TO. */
export const LEAF_GROW_FROM = 14, LEAF_GROW_MAX = 2.6, LEAF_FADE_FROM = 52, LEAF_FADE_TO = 82;
/** The kerb (infrastructure.ts): its face beyond the road's edge, and its walkway's top above the road and band (m). */
const KERB = .25, WALKWAY_TOP = .18, WALKWAY_FROM = .36, WALKWAY_TO = 1.55;
/** The verge band strewn beyond the edge (m), where something grows. */
const VERGE_FROM = 1.9, VERGE_TO = 6;
/** A dry leaf's curl: the most it tilts off flat (its slope, tan of about 20 degrees). */
export const LEAF_TILT = .36;
/** A leaf's lift off the road (m), and the layers of a drift (each LAYER higher, so overlapping leaves never fight). */
const LIFT = .013, LAYER = .0028, LAYERS = 4;
/** Floats a leaf takes in a stretch's plan: x, y, z, normal x, y, z, yaw, size, kind, hash, r, g, b. */
export const LEAF_STRIDE = 13;

export function hash(a: number, b: number, c: number): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177);
  h = Math.imul(h ^ h >>> 13, 1103515245);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
/** Smooth value noise along the road (m), on a `size` metre lattice. */
function along(p: number, size: number, seed: number): number {
  const g = p / size, i = Math.floor(g), f = g - i, s = f * f * (3 - 2 * f);
  return hash(i, seed, 7) * (1 - s) + hash(i + 1, seed, 7) * s;
}
/**
 * Round 27, fifth pass: where the scatter lies in little heaps (0 bare to 1 a heap): smooth value noise over the road
 * on a lattice of HEAP_ALONG by HEAP_ACROSS metres, its upper part only, so leaves gather in clusters a metre or so
 * across with bare asphalt between, as they come down and the traffic's draught pushes them together.
 */
export const HEAP_ALONG = 1.1, HEAP_ACROSS = .9;
export function leafHeap(p: number, x: number): number {
  const gp = p / HEAP_ALONG, gx = x / HEAP_ACROSS, ip = Math.floor(gp), ix = Math.floor(gx);
  const fp = gp - ip, fx = gx - ix, sp = fp * fp * (3 - 2 * fp), sx = fx * fx * (3 - 2 * fx);
  const near = hash(ip, ix, 71) * (1 - sp) + hash(ip + 1, ix, 71) * sp, far = hash(ip, ix + 1, 71) * (1 - sp) + hash(ip + 1, ix + 1, 71) * sp;
  return THREE.MathUtils.smoothstep(near * (1 - sx) + far * sx, .4, .75);
}
/** The scatter's tries a station, the tail's lag behind a drift (m, the wind running with the road), the larger leaves' share and most. */
export const SCATTER_TRIES = 30, TAIL_LAG = 3, LARGE_SHARE = .3, LARGE_MOST = 1.5;

/** Leaf colours (linear): the maples' crimson to gold, then a browned one; zelkova and beech; ginkgo. */
export const MAPLE: readonly (readonly number[])[] = [[.59, .005, .012], [.8, .012, .008], [.94, .024, .006], [.95, .078, .009], [.94, .2, .012], [.88, .43, .028]];
const MAPLE_BROWN = [.34, .12, .035];
export const OVATE: readonly (readonly number[])[] = [[.6, .2, .04], [.7, .32, .05], [.52, .25, .07], [.36, .14, .05]];
export const GINKGO: readonly (readonly number[])[] = [[.82, .62, .07], [.86, .72, .18]];
/** How much has fallen at `p` (patches tens of metres long as the trees above turn): .5 to 1. */
export function leafFall(p: number): number { return .5 + .5 * along(p, 23, 3); }
/** Whether the leaves at `p` run red (0) or gold (1). */
export function leafGold(p: number): number { return along(p, 31, 5); }
/** How deep a kerb's drift lies at `p` on `side` (-1, 1), before a hairpin deepens it: .3 to 1. */
export function leafDrift(p: number, side: number): number { return .3 + .7 * along(p, 9, side + 11); }
/** Leaf kinds (the shader's shapes). */
export const LEAF_MAPLE = 0, LEAF_GINKGO = 1, LEAF_OVATE = 2;

/**
 * How thickly the scatter lies at `x` (m from the centre line, signed) across a road of half width `half`, as a share
 * of the most (1): few in the wheel tracks (.82 m either side of a lane's middle, ROAD's ruts, where the tyres sweep
 * them away), more on the crown between the lanes, most toward the edges.
 */
export function leafAcross(x: number, half: number, oneWay = false): number {
  const a = Math.abs(x);
  const inner = oneWay ? .4725 * half : .5 * (.08 + .48 * half), outer = oneWay ? inner : .5 * (.48 + .945) * half;
  const fromLane = Math.min(Math.abs(a - inner), Math.abs(a - outer));
  const track = 1 - .93 * Math.exp(-(((fromLane - .82) / .32) ** 2));
  const crown = 1 + .35 * Math.exp(-((a / .5) ** 2));
  const edge = 1 + .9 * THREE.MathUtils.smoothstep(a, .62 * half, half);
  return THREE.MathUtils.clamp(.5 * track * crown * edge, 0, 1);
}

/**
 * How tight the road bends at `p` and which side is inside: the radius (m) from the two kerb lines' lengths over 6 m
 * (they differ by 12 half / radius), and the inner side (+1 the side at +x across the road).
 */
export function leafBend(site: LeafSite, p: number): { radius: number; inner: -1 | 1 } {
  const a = site.pose(p - 3), b = site.pose(p + 3), half = site.pose(p).width;
  const kerb = (side: number) => Math.hypot(b.x + Math.cos(b.heading) * side * half - a.x - Math.cos(a.heading) * side * half,
    b.z - Math.sin(b.heading) * side * half - a.z + Math.sin(a.heading) * side * half);
  const plus = kerb(1), minus = kerb(-1);
  return { radius: 12 * half / Math.max(1e-4, Math.abs(plus - minus)), inner: plus < minus ? 1 : -1 };
}

/**
 * One stretch's leaves (`chunk`, LEAF_CHUNK metres from the course's start), into `out` (LEAF_STRIDE floats a leaf, at
 * most LEAF_PER_CHUNK leaves); returns how many. Deterministic: the same stretch always lays the same leaves.
 */
export function planLeafChunk(site: LeafSite, chunk: number, out: Float32Array): number {
  const start = site.circuit ? 0 : site.from, end = site.circuit ? site.length : site.to;
  const stations = Math.round(LEAF_CHUNK / STEP), oneWay = !!site.oneWay;
  let n = 0;
  for (let s = 0; s < stations; s++) {
    const station = chunk * stations + s, p = start + (station + .5) * STEP;
    if (p >= end) break;
    let inside = false;
    for (const [a, b] of site.ranges) if (p >= a && p < b) { inside = true; break; }
    if (!inside) continue;
    const at = site.pose(p), half = at.width, cos = Math.cos(at.heading), sin = Math.sin(at.heading);
    // The road's normal (flat across, sloping along): across (cos, 0, -sin) crossed with the centre line's tangent.
    const back = site.pose(p - .5), ahead = site.pose(p + .5);
    const tx = ahead.x - back.x, ty = ahead.y - back.y, tz = ahead.z - back.z;
    let nx = sin * ty, ny = -sin * tx - cos * tz, nz = cos * ty;
    const nl = Math.hypot(nx, ny, nz) || 1, flip = ny < 0 ? -1 : 1;
    nx *= flip / nl; ny *= flip / nl; nz *= flip / nl;
    const grade = ty / (Math.hypot(tx, tz) || 1);
    const bend = leafBend(site, p), hairpin = 1 - THREE.MathUtils.smoothstep(bend.radius, 14, 60);
    // Patches as the trees above turn: how much has fallen here, and whether the leaves run red or gold.
    const fall = leafFall(p), gold = leafGold(p);
    // What grows each side, looked up once a station (sixth pass: it was asked again for every leaf).
    const coverLeft = site.cover?.(p, -1), coverRight = site.cover?.(p, 1);
    const walk = site.walkwayAt?.(p) ?? true;
    const leaf = (k: number, x: number, y: number, side: number, size: number, level: boolean) => {
      if (n >= LEAF_PER_CHUNK) return;
      const r = hash(station, k, 41), wood = (side < 0 ? coverLeft : coverRight) === 'wood';
      const kind = r < (wood ? .15 : .08) ? LEAF_OVATE : r > .975 ? LEAF_GINKGO : LEAF_MAPLE;
      const pick = hash(station, k, 43);
      const colour = kind === LEAF_OVATE ? OVATE[Math.min(3, Math.floor(pick * 4))]! : kind === LEAF_GINKGO ? GINKGO[pick < .5 ? 0 : 1]!
        : pick < .05 ? MAPLE_BROWN : MAPLE[THREE.MathUtils.clamp(Math.floor(pick * 6 + (gold - .5) * 2.4), 0, 5)]!;
      // Along the road within the station (no rows), and a layer of the drift.
      const j = (hash(station, k, 47) - .5) * STEP, layer = Math.floor(hash(station, k, 53) * LAYERS);
      const o = n++ * LEAF_STRIDE;
      out[o] = at.x + cos * x + sin * j; out[o + 1] = y + grade * j + layer * LAYER; out[o + 2] = at.z - sin * x + cos * j;
      out[o + 3] = level ? 0 : nx; out[o + 4] = level ? 1 : ny; out[o + 5] = level ? 0 : nz;
      out[o + 6] = hash(station, k, 59) * Math.PI * 2;
      out[o + 7] = size * (kind === LEAF_GINKGO ? .72 : kind === LEAF_OVATE ? .86 : 1);
      out[o + 8] = kind; out[o + 9] = hash(station, k, 61);
      out[o + 10] = colour[0]!; out[o + 11] = colour[1]!; out[o + 12] = colour[2]!;
    };
    const size = (k: number) => .055 + .04 * hash(station, k, 67);
    // Round 27, fifth pass: a share of the scatter larger (to LARGE_MOST times), as the paintings draw them.
    const larger = (k: number) => hash(station, k, 71) < LARGE_SHARE ? 1 + (LARGE_MOST - 1) * (.3 + .7 * hash(station, k, 73)) : 1;
    // The scatter across the carriageway: in heaps (leafHeap), thicker under the densest crowns (a wood each side).
    const crowns = (coverLeft === 'wood' ? .5 : 0) + (coverRight === 'wood' ? .5 : 0);
    for (let k = 0; k < SCATTER_TRIES; k++) {
      const x = (hash(station, k, 13) * 2 - 1) * (half - .1);
      if (hash(station, k, 11) < fall * leafAcross(x, half, oneWay) * (.15 + 2.1 * leafHeap(p, x)) * (1 + .5 * crowns) * .75)
        leaf(k, x, at.y + LIFT, x, size(k) * larger(k), false);
    }
    for (const side of [-1, 1] as const) {
      const base = side < 0 ? 100 : 200;
      // The wind pushes a ragged fringe past the edge stripe. Keep a thread of leaves tight to the
      // kerb, then let the rest spread into the outer shoulder, especially on the inside of the bend.
      const inner = side === bend.inner ? hairpin : 0, reach = .78 + .24 * along(p, 2.7, side + 28) + 1.3 * inner;
      const drift = leafDrift(p, side) * (1 + .92 * inner);
      for (let k = base; k < base + 40; k++) {
        if (hash(station, k, 23) > fall * drift * .8) continue;
        const u = hash(station, k, 29), x = side * (half + KERB - .05 - reach * u * (.55 + .45 * u));
        leaf(k, x, at.y + LIFT, side, size(k) * THREE.MathUtils.lerp(larger(k), 1, inner), false);
      }
      // Blown on from the drift (fifth pass): a few metres past where it lay thick, a tail of leaves into the lane, in
      // heaps, the wheel tracks still swept.
      const upwind = leafDrift(p - TAIL_LAG, side) * (1 + 1.2 * inner);
      const tail = THREE.MathUtils.smoothstep(upwind, .6, 1.1);
      if (tail > 0) for (let k = base + 70; k < base + 80; k++) {
        if (hash(station, k, 23) > fall * tail * .6) continue;
        const x = side * (half - .45 - 2.4 * hash(station, k, 29) ** 1.4);
        if (hash(station, k, 31) > leafAcross(x, half, oneWay) * (.5 + leafHeap(p, x))) continue;
        leaf(k, x, at.y + LIFT, side, size(k) * larger(k), false);
      }
      if (!walk) continue;
      // The kerb's walkway, drifted toward its far edge (the foot of the rail or the wall beyond).
      for (let k = base + 50; k < base + 55; k++) {
        if (hash(station, k, 23) > fall * .45) continue;
        const u = hash(station, k, 29), x = side * (half + WALKWAY_TO - (WALKWAY_TO - WALKWAY_FROM) * u * u);
        leaf(k, x, at.y + WALKWAY_TOP + LIFT, side, size(k), false);
      }
      // The open verges and the wood's edge, on their own ground (lying level: the bank's tilt is under a leaf's span).
      const grows = side < 0 ? coverLeft : coverRight;
      if (grows && site.groundAt) for (let k = base + 60; k < base + 64; k++) {
        if (hash(station, k, 23) > fall * (grows === 'wood' ? .75 : .5)) continue;
        const x = side * (half + VERGE_FROM + (VERGE_TO - VERGE_FROM) * hash(station, k, 29) ** 1.5);
        const wx = at.x + cos * x, wz = at.z - sin * x, ground = site.groundAt(wx, wz);
        if (ground === null || !Number.isFinite(ground) || (site.clear && !site.clear(wx, wz, .1, p))) continue;
        leaf(k, x, ground + LIFT + .004, side, size(k), true);
      }
    }
  }
  return n;
}

/** The leaves' outlines (in a leaf's own frame, -1..1, the stalk toward -y): how far inside (x) and from the midrib (y). */
export const LEAF_SHAPES_GLSL = /* glsl */ `
${MAPLE_LEAF_GLSL}
// A ginkgo fan: a wedge of about ninety degrees from the stalk's end, its far edge waved and notched in the middle.
vec2 leafGinkgo(vec2 p) {
  vec2 v = p - vec2(0., -.95);
  float r = length(v), a = atan(v.x, v.y);
  float fan = min(1.75 + .05 * cos(a * 16.) - r, (.8 - abs(a)) * r);
  // Cut the notch only where both edges overlap. Cutting the union of
  // the two masks clipped the entire fan at the start of the notch.
  float notch = min(.015 + .18 * (r - 1.37) - abs(v.x), r - 1.37);
  float stalk = min(.035 - abs(v.x), min(v.y, .6 - v.y));
  return vec2(max(min(fan, -notch), stalk), abs(v.x));
}
// A zelkova's or beech's leaf: an oval with a drawn-out tip and a fine saw-toothed edge.
vec2 leafOvate(vec2 p) {
  float t = (p.y + .8) / 1.75;
  float halfWidth = .46 * pow(max(sin(3.14159 * pow(clamp(t, 0., 1.), .8)), 0.), .85) * (1. - .08 * abs(sin(t * 44.)));
  return vec2(t < 0. || t > 1. ? -1. : halfWidth - abs(p.x), abs(p.x));
}`;

/** The leaves' material (the world's lamp pools and contact shade and the gloss are added by `RoadLeaves.decorate`). */
function leafMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .8, metalness: 0 });
  material.name = 'r27-fallen-leaves';
  material.polygonOffset = true; material.polygonOffsetFactor = -1; material.polygonOffsetUnits = -2;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, roadLeafUniforms, { natureWet: natureUniforms.natureWet });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 leafShape;\nuniform float natureRoadLeaves, natureWet;\nvarying vec2 vLeafUv;\nvarying vec2 vLeafShape;')
      .replace('#include <beginnormal_vertex>', /* glsl */ `#include <beginnormal_vertex>
  // A dry leaf curls: tilted off flat each its own way, its low edge on the road; a wet one lies stuck flat.
  float leafTurn = fract(leafShape.y * 91.7) * 6.2832, leafSlope = ${LEAF_TILT.toFixed(2)} * pow(fract(leafShape.y * 53.3), .7) * (1. - natureWet);
  vec2 leafTilt = leafSlope * vec2(cos(leafTurn), sin(leafTurn));
  float leafSize = length(instanceMatrix[0].xyz);
  objectNormal = vec3(-leafTilt.x * leafSize, 1., -leafTilt.y * leafSize);`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
  vLeafUv = uv * 2. - 1.; vLeafShape = leafShape;
  transformed.y += leafSize * (dot(leafTilt, transformed.xz) + .55 * (abs(leafTilt.x) + abs(leafTilt.y)));
  {
    // Far off fewer leaves lie, each larger, so the cover holds while none is thinner than a pixel; a leaf leaving
    // shrinks away (its own draw, leafShape.y, against the share kept), and past the fade all of them do.
    vec3 leafAt = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
    float leafDistance = distance(leafAt, cameraPosition);
    float leafGrow = clamp(leafDistance / ${LEAF_GROW_FROM.toFixed(1)}, 1., ${LEAF_GROW_MAX.toFixed(2)});
    float leafKeep = natureRoadLeaves / (leafGrow * leafGrow);
    // Let small groups read as a single cluster beyond the cars. The growth in projected area offsets
    // the lost silhouette when a horizontal leaf is only a fraction of a pixel high.
    float cluster = 1. + .2 * smoothstep(9., 28., leafDistance);
    float visibility = 1. - smoothstep(.8, 1., leafShape.y / max(leafKeep, 1e-6));
    transformed *= leafGrow * cluster * visibility
      * (1. - smoothstep(${LEAF_FADE_FROM.toFixed(1)}, ${LEAF_FADE_TO.toFixed(1)}, leafDistance));
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float natureWet, natureRoadLeafTone;\nvarying vec2 vLeafUv;\nvarying vec2 vLeafShape;\n${LEAF_SHAPES_GLSL}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
  {
    // Every derivative before the discard. Leaf units a pixel: lobes and stalk while a leaf spans a dozen pixels, an
    // oval from a few down (its lobes would only shimmer).
    vec2 leafPixel = fwidth(vLeafUv);
    float leafSpan = max(leafPixel.x, leafPixel.y);
    float age = fract(vLeafShape.y * 27.13);
    float grain = fract(vLeafShape.y * 11.41);
    // Curling shortens one edge more than the other. Work in leaf
    // space so an old leaf retains the same shape as the car passes.
    vec2 blade = vLeafUv * (1. + vec2(.18 * grain, .08 * age));
    blade.x += (.14 * age - .07) * (blade.y + .22);
    blade.y += (.11 * grain - .055) * blade.x * blade.x;
    vec2 leafOutline = vLeafShape.x < .5 ? mapleLeaf(blade) : vLeafShape.x < 1.5 ? leafGinkgo(blade) : leafOvate(blade);
    float leafStalk = vLeafShape.x < .5 ? step(abs(blade.x), max(.035, leafSpan * .5)) * step(-.98, blade.y) * step(blade.y, -.4) * (1. - smoothstep(.06, .1, leafSpan)) : 0.;
    float leafInside = mix(max(leafOutline.x, leafStalk - .5), (1. - length(blade / vec2(.6, .8))) * .6, smoothstep(.31, .65, leafSpan));
    if (leafInside < 0.) discard;
    // A paler midrib and a darker half while the leaf spans enough pixels to show them; each leaf its own shade.
    float leafFine = 1. - smoothstep(.12, .3, leafSpan);
    float leafRib = (1. - smoothstep(0., max(.035, leafSpan * .7), leafOutline.y)) * leafFine;
    // The edges dry and brown first. Keep pigment variation in the
    // distance while letting the finer fold and vein disappear.
    float margin = (1. - smoothstep(.0, .085, leafOutline.x)) * leafFine;
    float umber = smoothstep(.48, .98, age) * .77 + margin * .22;
    float red = diffuseColor.r;
    vec3 rust = vec3(.31, .098, .026) * (.56 + .62 * red);
    diffuseColor.rgb = mix(diffuseColor.rgb, rust, umber);
    float fold = smoothstep(-.17, .17, blade.x);
    diffuseColor.rgb *= natureRoadLeafTone * (.68 + .34 * fract(vLeafShape.y * 37.1))
      * (1. + .41 * leafRib - .21 * margin)
      * mix(1., mix(1.05, .71, fold), leafFine * (1. - leafRib));
    // Wet: water fills the leaf, darker and deeper in colour.
    diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.)), vec3(1. + .3 * natureWet)) * (1. - .45 * natureWet);
  }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, .22, natureWet);');
  };
  material.customProgramCacheKey = () => 'r27-fallen-leaves-v5';
  return material;
}

/** The world position the cars' contact shade reads (vehicle-ambient.ts), taken through each leaf's own matrix. */
const VEHICLE_POSITION = 'soraRoadWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;';
const VEHICLE_POSITION_INSTANCED = 'soraRoadWorldPosition = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;';

/**
 * The fallen leaves of a course's autumn stretches, laid round the camera. The instanced mesh and its material are made
 * with the first course that has leaves (only the real picture's), so a pixel or clean world holds neither: none of its
 * programs binds the nature uniforms a previous real world left (the switch proof).
 */
export class RoadLeaves {
  readonly group = new THREE.Group();
  private built: THREE.InstancedMesh | null = null;
  private shapes: THREE.InstancedBufferAttribute | null = null;
  private lighting: ((material: THREE.MeshStandardMaterial) => void) | null = null;
  private site: LeafSite | null = null;
  private readonly plan = new Float32Array(LEAF_PER_CHUNK * LEAF_STRIDE);
  private readonly slotChunk = new Int32Array(LEAF_SLOTS).fill(-1);
  private chunks = 0;
  private lastFirst = NaN;
  private readonly matrix = new THREE.Matrix4();
  private readonly quaternion = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly position = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly zero = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor() { this.group.name = 'Round 27 fallen leaves'; }

  /** The leaves' instanced mesh, once a course with leaves has made it. */
  get mesh(): THREE.InstancedMesh | null { return this.built; }

  private build(): THREE.InstancedMesh {
    const capacity = LEAF_SLOTS * LEAF_PER_CHUNK;
    const card = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const shapes = this.shapes = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(THREE.DynamicDrawUsage);
    card.setAttribute('leafShape', shapes);
    const mesh = this.built = new THREE.InstancedMesh(card, leafMaterial(), capacity);
    mesh.name = 'Round 27 fallen leaves';
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
    // Always round the camera (their bounds would mean every slot's matrices walked).
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
    mesh.visible = false;
    if (this.lighting) this.light(mesh.material as THREE.MeshStandardMaterial, this.lighting);
    this.group.add(mesh);
    return mesh;
  }

  /**
   * Lights the leaves as the world lights its road (`road`: its street lamps' pools and the cars' contact shade), then
   * adds the gloss (PIPELINE's helper, last). Once; kept for the material if it is not made yet.
   */
  decorate(road: (material: THREE.MeshStandardMaterial) => void): void {
    if (this.lighting) return;
    this.lighting = road;
    if (this.built) this.light(this.built.material as THREE.MeshStandardMaterial, road);
  }

  private light(material: THREE.MeshStandardMaterial, road: (material: THREE.MeshStandardMaterial) => void): void {
    road(material);
    // The contact shade under a car reads the vertex's world position; each leaf's own matrix places it.
    const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey.bind(material);
    material.onBeforeCompile = function (shader, renderer) {
      previous.call(this, shader, renderer);
      shader.vertexShader = shader.vertexShader.replace(VEHICLE_POSITION, VEHICLE_POSITION_INSTANCED);
    };
    material.customProgramCacheKey = () => `${previousKey()}:instanced`;
    // At the foot of the soaked film's band when soaked (as ROAD's wet paint): the long columns run on over a leaf.
    decorateRealGloss(material, '.9 * smoothstep(.2, .85, natureWet)');
    material.needsUpdate = true;
  }

  /** A course's leaves (null: none). */
  setCourse(site: LeafSite | null): void {
    this.site = site && site.ranges.length ? site : null;
    roadLeavesLaid.value = !!this.site;
    this.slotChunk.fill(-1); this.lastFirst = NaN;
    if (!this.site && !this.built) return;
    const mesh = this.built ?? this.build(), capacity = LEAF_SLOTS * LEAF_PER_CHUNK;
    for (let i = 0; i < capacity; i++) mesh.setMatrixAt(i, this.zero);
    this.upload(mesh, 0, capacity);
    mesh.visible = false;
    if (!this.site) return;
    const span = this.site.circuit ? this.site.length : this.site.to - this.site.from;
    this.chunks = Math.max(1, Math.ceil(span / LEAF_CHUNK));
  }

  /** Keeps the stretches within the window round `progress` laid (a circuit's progress counts on across laps). */
  place(progress: number): void {
    const site = this.site, mesh = this.built;
    if (!mesh) return;
    mesh.visible = !!site && litterOptions.roadLeaves! > 0;
    if (!site) return;
    const start = site.circuit ? 0 : site.from;
    const at = site.circuit ? ((progress % site.length) + site.length) % site.length : progress;
    const first = Math.floor((at - LEAF_BEHIND - start) / LEAF_CHUNK), last = Math.floor((at + LEAF_AHEAD - start) / LEAF_CHUNK);
    if (first === this.lastFirst) return;
    this.lastFirst = first;
    // Let go of the stretches left behind, then lay those come into the window.
    for (let s = 0; s < LEAF_SLOTS; s++) {
      const chunk = this.slotChunk[s]!;
      if (chunk < 0) continue;
      let wanted = false;
      for (let k = first; k <= last && !wanted; k++) wanted = this.chunkAt(k) === chunk;
      if (!wanted) this.slotChunk[s] = -1;
    }
    for (let k = first; k <= last; k++) {
      const chunk = this.chunkAt(k);
      if (chunk < 0 || this.slotChunk.includes(chunk)) continue;
      const slot = this.slotChunk.indexOf(-1);
      if (slot < 0) break;
      this.slotChunk[slot] = chunk;
      this.lay(mesh, slot, planLeafChunk(site, chunk, this.plan));
    }
  }

  /** The stretch at window index k (a circuit's wraps round; -1 past a road's ends). */
  private chunkAt(k: number): number {
    if (this.site?.circuit) return ((k % this.chunks) + this.chunks) % this.chunks;
    return k >= 0 && k < this.chunks ? k : -1;
  }

  /** Writes a stretch's leaves into its slot (the rest of the slot empty). */
  private lay(mesh: THREE.InstancedMesh, slot: number, count: number): void {
    const base = slot * LEAF_PER_CHUNK, plan = this.plan, colours = mesh.instanceColor!, shapes = this.shapes!.array as Float32Array;
    for (let i = 0; i < LEAF_PER_CHUNK; i++) {
      if (i >= count) { mesh.setMatrixAt(base + i, this.zero); continue; }
      const o = i * LEAF_STRIDE;
      this.position.set(plan[o]!, plan[o + 1]!, plan[o + 2]!);
      this.normal.set(plan[o + 3]!, plan[o + 4]!, plan[o + 5]!);
      this.quaternion.setFromUnitVectors(this.up, this.normal).multiply(this.turn.setFromAxisAngle(this.up, plan[o + 6]!));
      const size = plan[o + 7]!;
      mesh.setMatrixAt(base + i, this.matrix.compose(this.position, this.quaternion, this.scale.set(size, 1, size)));
      colours.setXYZ(base + i, plan[o + 10]!, plan[o + 11]!, plan[o + 12]!);
      shapes[(base + i) * 2] = plan[o + 8]!; shapes[(base + i) * 2 + 1] = plan[o + 9]!;
    }
    this.upload(mesh, base, LEAF_PER_CHUNK);
  }

  private upload(mesh: THREE.InstancedMesh, first: number, count: number): void {
    const matrices = mesh.instanceMatrix, colours = mesh.instanceColor!, shapes = this.shapes!;
    matrices.addUpdateRange(first * 16, count * 16); matrices.needsUpdate = true;
    colours.addUpdateRange(first * 3, count * 3); colours.needsUpdate = true;
    shapes.addUpdateRange(first * 2, count * 2); shapes.needsUpdate = true;
  }
}
