import * as THREE from 'three';
import { cityGroundLights } from './period-city/materials';
import { isRealPicture } from './graphics';
import { cedarHabit, realForestTemplates } from './real/nature-trees';
import { ForestView } from './real/forest-view';
import { autumnCrown, type WoodlandStand } from './period-planting';

/**
 * Graphics round 25 (forest): the wooded roads' forest, massed. The cutscene paintings of Hakone, Nikko and Irohazaka
 * stand the forest close on both sides of the road: crowns massed into a wall with a broken silhouette against the sky,
 * dark gaps between the trunks under them, the crowns and trunks beside each street lamp lit warm and the rest falling
 * to cool shade. Ours planted a sparse row of authored trees 19-35 m out and another 54-92 m out over bare banks
 * (round 25's canopy tile paints crowns on the bank, but flat, with no silhouette), so Hakone at night was a dark,
 * nearly empty frame.
 *
 * World.ts plants it on the Arcade passes only, which today means Hakone: Nikkō's cherry avenue keeps its open dawn
 * views (a forest behind the cherries darkened it, away from its painting) and the street routes, Irohazaka among
 * them, keep their own verges. The spring and autumn tints stand ready for either should the owner want them.
 *
 * Here every wooded stretch (the course's 'forest' district, either side) is planted in three bands past the road's
 * edge, each a few staggered lanes of trees:
 * - the verge band, 6.5-12 m out (broadleaf only: a sugi's skirts read as flat cones that near), between the guard
 *   rail (0.6 m) and the boundary wall (13.6 m), so the lamps light it;
 * - the bank band, 16-48 m out, beyond the wall, five lanes deep: the wall of crowns;
 * - the ridge band, 52-112 m out on the rising bank, taller trees and more sugi: the skyline.
 * Nothing stands nearer the road than 6.5 m (the cars' rail is 0.52 m past the edge), on a stretch of another leg of
 * the road, where the ground ends (a gorge, a quay) or on ground the period city keeps for its own buildings.
 *
 * The trees are two species of low-poly crowns, instanced: sugi (Cryptomeria, tiers of drooping skirts to a point) and
 * a broadleaf (a dome of leaf clumps over a bare trunk), each in close, near and far levels of detail, six draws in all.
 * Each vertex carries its place in the crown as a grey (lit top, dark underside, darker inside) and each tree its tint
 * (species and season) and its nearest street-lamp head: after dark the fragment adds that lamp's sodium light, falling
 * off with distance and turned to the faces looking at it, scaled by the street lamps' level (0 by day), so the
 * crowns and trunks nearest a lamp take a warm pool and the rest stay in the night's shade. No light is added to the
 * scene and nothing moves: the trees are fixed to the world and cannot shimmer.
 */

export type ForestSeason = 'summer' | 'spring' | 'autumn';

/** What the world tells the forest about a course (all in the course's own frame; `side` +1 is the driver's left). */
export interface ForestSite {
  readonly length: number; readonly circuit: boolean;
  /** The first and last progress the road is drawn for. */
  readonly from: number; readonly to: number;
  readonly pose: (p: number) => { readonly x: number; readonly y: number; readonly z: number; readonly heading: number; readonly width: number };
  /** Ground height at a world point (NaN or null where there is none: water, a gorge, beyond the ground's reach). */
  readonly groundAt: (x: number, z: number) => number | null;
  /**
   * Whether a trunk may stand here: at least `road` m past the edge of every other leg of the road (stations more than
   * 30 m along it from `p`), and `radius` m clear of the period city's lots.
   */
  readonly clear: (x: number, z: number, radius: number, p: number, road: number) => boolean;
  /** Whether the land beside the road at `p` on `side` is wooded. */
  readonly wooded: (p: number, side: -1 | 1) => boolean;
  /** The street-lamp heads (world), sorted by x (world-gi.ts courseGiLampHeads). */
  readonly lamps: readonly { readonly x: number; readonly y: number; readonly z: number }[];
  readonly season: ForestSeason;
  /**
   * Whether the verge band is planted (default true). The real picture's momiji routes plant the forest past their own
   * roadside maples (world.ts's flowering rows hold the verge), so the hill behind them reads as wooded (round 26).
   */
  readonly verge?: boolean;
  /** The share of each band's trees planted (default 1; a hash keeps the same ones every time). */
  readonly density?: number;
  /** Multiplier for each band's base conifer share, before local stand variation. */
  readonly sugi?: number;
  /** Local forest composition in the photographed mountain woods. */
  readonly stand?: (p: number, side: number) => WoodlandStand;
}

/** Round 25 forest: the build's default (false draws the scene before the round; the world can also switch it live). */
export const FOREST_MASS_R25 = true;

/**
 * The bands past the road's edge: lanes from..to (m), along-road spacing (m), scale range, the share of sugi. The
 * scales are 70% of the first planting's: at full size the nearest crowns filled the frame's upper corners and the
 * ridge's spires closed the view ahead, where the Hakone painting leaves open sky over a lower, broken treeline.
 */
export const FOREST_BANDS = [
  { name: 'verge', from: 6.5, to: 12, lanes: 1, spacing: 9, scale: [.6, .8], sugi: 0 },
  { name: 'bank', from: 16, to: 48, lanes: 5, spacing: 6.5, scale: [.66, 1.02], sugi: .45 },
  { name: 'ridge', from: 52, to: 112, lanes: 4, spacing: 9, scale: [.88, 1.3], sugi: .6 },
] as const;
/** The least distance from the road's edge to any trunk (m): well beyond the cars' rail (0.52 m) and the guard rail (0.6 m). */
export const FOREST_MIN_BEYOND = FOREST_BANDS[0].from;
/**
 * A trunk's clearance radius (m) from the period city's lots, how far the nearest lamp may stand (m), and how far
 * along its own leg (m, either way) a tree is kept off the road's edge (the inside of a bend), past which the world's
 * test of the other legs takes over.
 */
const TRUNK_CLEAR = 4, LAMP_REACH = 30, OWN_LEG = 30;
/** Instances drawn: the window along the road behind and ahead of the player (m), the close and near levels' reach (m). */
const BEHIND = 50, AHEAD = 560, CLOSE = 35, NEAR = 75;
/** Floats per planned tree: x, y, z, yaw, width scale, height scale, species, tint r, g, b, lamp x, y, z, lamp gain, p. */
export const FOREST_STRIDE = 15;
/** Instances per template: the window holds at most about 870 broadleaf and 750 sugi of all levels of detail. */
const CAPACITY = 1024;

/** Tints (sRGB) per season and species: the broadleaf crowns pick one per tree, the sugi theirs. */
const TINTS: Record<ForestSeason, { broad: readonly string[]; sugi: readonly string[] }> = {
  // Hakone's woods: dark blue-green and olive, never teal; the sugi near black-green.
  summer: { broad: ['#365a3c', '#3e6044', '#48663e', '#30503a', '#506a44'], sugi: ['#22392c', '#283f31', '#1e3328'] },
  // Nikkō in spring: fresh greens among the dark sugi of its cedar avenues, a few wild cherries (yamazakura) in flower.
  spring: { broad: ['#4b6a36', '#58743c', '#3e5c34', '#62783e', '#4a6232', '#557036', '#46663a', '#5e7a40', '#d6b0bc'], sugi: ['#1e3428', '#22382b', '#1a2e24'] },
  // Irohazaka in autumn: crimson, vermilion, orange and gold maples among late greens and dark sugi.
  autumn: { broad: ['#8c2a1c', '#a8401e', '#b85e20', '#c08a2c', '#7a3420', '#56582e'], sugi: ['#1e3026', '#22342a', '#1a2a22'] },
};

function hash(a: number, b: number, c: number): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177);
  h = Math.imul(h ^ h >>> 13, 1103515245);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}

/** The nearest head in `lamps` (sorted by x) within `reach` of a point, or null. */
export function nearestLamp(lamps: ForestSite['lamps'], x: number, y: number, z: number, reach = LAMP_REACH): ForestSite['lamps'][number] | null {
  let lo = 0, hi = lamps.length;
  while (lo < hi) { const mid = (lo + hi) >>> 1; if (lamps[mid]!.x < x - reach) lo = mid + 1; else hi = mid; }
  let best: ForestSite['lamps'][number] | null = null, bestD = reach * reach;
  for (let i = lo; i < lamps.length && lamps[i]!.x <= x + reach; i++) {
    const l = lamps[i]!, d = (l.x - x) ** 2 + (l.y - y) ** 2 + (l.z - z) ** 2;
    if (d < bestD) { bestD = d; best = l; }
  }
  return best;
}

/** Whether a point stands at least FOREST_MIN_BEYOND past the road's edge all along its own leg within OWN_LEG of `p`. */
function clearOfOwnLeg(site: ForestSite, x: number, z: number, p: number): boolean {
  for (let d = -OWN_LEG; d <= OWN_LEG; d += 5) {
    let q = p + d;
    if (site.circuit) q = ((q % site.length) + site.length) % site.length;
    else if (q < site.from || q > site.to) continue;
    const at = site.pose(q);
    if (Math.hypot(x - at.x, z - at.z) < at.width + FOREST_MIN_BEYOND - 1e-3) return false;
  }
  return true;
}

/**
 * Every tree of a course, planned once: deterministic stations along each side in each band's lanes, each nudged by a
 * hash, kept only where the land is wooded, has ground and is clear. Sorted by progress.
 */
export function planForest(site: ForestSite): Float32Array {
  const out: number[] = [], tint = new THREE.Color(), tints = TINTS[site.season];
  const span = site.circuit ? site.length : site.to - site.from, start = site.circuit ? 0 : site.from;
  FOREST_BANDS.forEach((band, b) => {
    if (band.name === 'verge' && site.verge === false) return;
    const laneWidth = (band.to - band.from) / band.lanes;
    for (let lane = 0; lane < band.lanes; lane++) {
      const count = Math.floor(span / band.spacing);
      for (const side of [-1, 1] as const) for (let i = 0; i < count; i++) {
        const r1 = hash(b * 16 + lane, i, side + 7), r2 = hash(i, b * 16 + lane, side + 11), r3 = hash(side + 13, i, b * 16 + lane);
        if (site.density !== undefined && hash(side + 29, b * 16 + lane, i) >= site.density) continue;
        let p = start + (i + (lane % 2) * .5 + (r1 - .5) * .7) * band.spacing;
        if (site.circuit) p = ((p % site.length) + site.length) % site.length;
        else if (p < site.from || p > site.to) continue;
        if (!site.wooded(p, side)) continue;
        const beyond = band.from + (lane + .5 + (r2 - .5) * .8) * laneWidth;
        const at = site.pose(p), lateral = side * (at.width + beyond);
        const x = at.x + Math.cos(at.heading) * lateral, z = at.z - Math.sin(at.heading) * lateral;
        const ground = site.groundAt(x, z);
        if (ground === null || !Number.isFinite(ground) || !clearOfOwnLeg(site, x, z, p)
          || !site.clear(x, z, TRUNK_CLEAR, p, FOREST_MIN_BEYOND)) continue;
        // Keep the ridge a little darker than the lower bank. The two bands'
        // base conifer shares bracket .25, before the local altitude adjustment.
        const stand = site.stand?.(p, side);
        const conifer = band.sugi * (site.sugi ?? 1) * (stand ? stand.conifer / .25 : 1);
        const sugi = r3 < conifer, list = sugi ? tints.sugi : tints.broad;
        const crown = stand && !sugi && site.season === 'autumn'
          ? autumnCrown(stand, (r3 - conifer) / (1 - conifer)) : 'oak';
        const species = sugi ? 1 : crown === 'maple' ? 2 : crown === 'beech' ? 3 : 0;
        tint.set(list[Math.floor(hash(i, side + 17, b * 16 + lane) * list.length)]!);
        const scale = band.scale[0] + (band.scale[1] - band.scale[0]) * hash(side + 19, b * 16 + lane, i);
        const tall = .88 + .24 * hash(i, side + 23, lane);
        const lamp = nearestLamp(site.lamps, x, ground + 7, z);
        out.push(x, ground - .15, z, r1 * Math.PI * 2 + r2 * 3, scale, scale * tall, species, tint.r, tint.g, tint.b,
          lamp?.x ?? 0, lamp?.y ?? 0, lamp?.z ?? 0, lamp ? 1 : 0, p);
      }
    }
  });
  // Sorted by progress, so a window along the road is one or two runs of the plan.
  const order = Array.from({ length: out.length / FOREST_STRIDE }, (_, i) => i).sort((a, b) => out[a * FOREST_STRIDE + 14]! - out[b * FOREST_STRIDE + 14]!);
  const plan = new Float32Array(out.length);
  order.forEach((from, to) => { for (let k = 0; k < FOREST_STRIDE; k++) plan[to * FOREST_STRIDE + k] = out[from * FOREST_STRIDE + k]!; });
  return plan;
}

// ---------------------------------------------------------------- crowns

/** One template's vertex streams: position, normal, a grey for the crown's light (vertex colour) and the crown share. */
class Shape {
  readonly positions: number[] = []; readonly normals: number[] = []; readonly colors: number[] = []; readonly crown: number[] = [];
  readonly indices: number[] = [];
  vertex(x: number, y: number, z: number, n: THREE.Vector3, grey: number | THREE.Color, crown: number): number {
    this.positions.push(x, y, z); this.normals.push(n.x, n.y, n.z);
    if (typeof grey === 'number') this.colors.push(grey, grey, grey); else this.colors.push(grey.r, grey.g, grey.b);
    this.crown.push(crown);
    return this.positions.length / 3 - 1;
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    g.setAttribute('forestCrown', new THREE.Float32BufferAttribute(this.crown, 1));
    g.setIndex(this.indices); g.computeBoundingSphere();
    return g;
  }
}

const BARK = new THREE.Color('#161210'), SUGI_BARK = new THREE.Color('#1d1411');

/** A tapered trunk or limb (open, `sides` faces) from a to b. */
function limb(shape: Shape, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, sides: number, colour: THREE.Color): void {
  const dir = b.clone().sub(a).normalize(), helper = Math.abs(dir.y) < .9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(dir, helper).normalize(), v = new THREE.Vector3().crossVectors(dir, u);
  const n = new THREE.Vector3(), base = shape.positions.length / 3, dark = colour.clone().multiplyScalar(.6);
  for (let i = 0; i < sides; i++) {
    const angle = i / sides * Math.PI * 2;
    n.copy(u).multiplyScalar(Math.cos(angle)).addScaledVector(v, Math.sin(angle));
    // Darker at the foot, in the crown's shade and the undergrowth.
    shape.vertex(a.x + n.x * r0, a.y + n.y * r0, a.z + n.z * r0, n, dark, 0);
    shape.vertex(b.x + n.x * r1, b.y + n.y * r1, b.z + n.z * r1, n, colour, 0);
  }
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides, a0 = base + i * 2, b0 = a0 + 1, a1 = base + j * 2, b1 = a1 + 1;
    // Wound outward (counter-clockwise seen from outside), so the near side of the bark is the side drawn.
    shape.indices.push(a0, a1, b0, b0, a1, b1);
  }
}

/**
 * A sugi about 20 m tall: a straight russet trunk and, from a fifth of its height, tiers of drooping skirts narrowing
 * to a point, each lit on its upper face and dark under its hem, the hem's points uneven so the outline is broken.
 */
function sugi(sides: number, tiers: number): THREE.BufferGeometry {
  const shape = new Shape(), height = 20, base = height * .2, n = new THREE.Vector3();
  limb(shape, new THREE.Vector3(0, -.6, 0), new THREE.Vector3(0, height * .9, 0), .42, .1, 6, SUGI_BARK);
  const step = (height - base) / tiers;
  for (let t = 0; t < tiers; t++) {
    const top = base + (t + 1) * step + step * .35, hem = base + t * step - step * .2;
    const up = (t + .5) / tiers, radius = 3.1 * Math.pow(1 - up, .85) + .55;
    const last = t === tiers - 1, apex = last ? height : top;
    const apexI = shape.vertex(0, apex, 0, n.set(0, 1, 0), .85 + .15 * up, 1);
    const ring: number[] = [], under: number[] = [];
    for (let k = 0; k < sides; k++) {
      const a = (k + hash(t, k, 3) * .5) / sides * Math.PI * 2, point = k % 2 ? .78 : 1.06;
      const r = radius * point * (.9 + .2 * hash(k, t, 5)), y = hem + (k % 2 ? .45 : -.25) * step * .45;
      n.set(Math.cos(a), .6, Math.sin(a)).normalize();
      ring.push(shape.vertex(Math.cos(a) * r, y, Math.sin(a) * r, n, (.5 + .3 * up) * (k % 2 ? .85 : 1), 1));
      n.set(Math.cos(a) * .35, -1, Math.sin(a) * .35).normalize();
      under.push(shape.vertex(Math.cos(a) * r, y, Math.sin(a) * r, n, .22 + .1 * up, 1));
    }
    const hub = shape.vertex(0, hem + step * .55, 0, n.set(0, -1, 0), .12, 1);
    for (let k = 0; k < sides; k++) {
      const j = (k + 1) % sides;
      shape.indices.push(apexI, ring[j]!, ring[k]!);
      shape.indices.push(hub, under[k]!, under[j]!);
    }
  }
  return shape.geometry();
}

/** Clumps of a broadleaf crown: centre offset from the crown's centre and radius (m). */
const CLUMPS: readonly (readonly [number, number, number, number])[] = [
  [0, 2.7, 0, 2.2], [2.6, .9, .4, 2.0], [-1.4, .8, 2.3, 1.9], [-1.7, 1.1, -2.0, 2.0], [1.0, .6, -2.5, 1.8],
  [1.6, 2.0, 1.6, 1.6], [-1.2, 2.2, -.4, 1.7], [.6, -1.1, 1.5, 1.7], [-.8, -1.0, -1.0, 1.6],
];

/**
 * A broadleaf about 13 m tall: a bare trunk forking into two limbs under a dome of leaf clumps. Each clump is a lumpy
 * ball lit on top and dark beneath; its normals lean to the crown's own outward direction, so the crown shades as one
 * mass with the clumps standing out on it, and its outline breaks into rounded lobes against the sky.
 */
function broadleaf(detail: number): THREE.BufferGeometry {
  const shape = new Shape(), centre = new THREE.Vector3(0, 7.4, 0);
  limb(shape, new THREE.Vector3(0, -.6, 0), new THREE.Vector3(.1, 5.2, 0), .3, .17, 6, BARK);
  limb(shape, new THREE.Vector3(.1, 3.9, 0), new THREE.Vector3(1.9, 7.2, .3), .15, .06, 4, BARK);
  limb(shape, new THREE.Vector3(0, 4.3, 0), new THREE.Vector3(-1.2, 7.6, -1.4), .14, .06, 4, BARK);
  const ball = new THREE.IcosahedronGeometry(1, detail), raw = ball.getAttribute('position');
  const n = new THREE.Vector3(), d = new THREE.Vector3(), out = new THREE.Vector3(), p = new THREE.Vector3();
  const top = centre.y + 2.7 + 2.2, bottom = centre.y - 1.1 - 1.7;
  CLUMPS.forEach(([cx, cy, cz, r], c) => {
    const index = new Map<string, number>();
    for (let v = 0; v < raw.count; v++) {
      d.fromBufferAttribute(raw, v).normalize();
      const key = `${d.x.toFixed(3)},${d.y.toFixed(3)},${d.z.toFixed(3)}`;
      let i = index.get(key);
      if (i === undefined) {
        // A lumpy ball: each direction pushed in or out a little, the same at both levels of detail.
        const lump = .78 + .44 * hash(Math.round(d.x * 97), Math.round(d.y * 89), Math.round(d.z * 83) + c * 7);
        p.set(cx, cy, cz).add(centre).addScaledVector(d, r * lump);
        out.copy(p).sub(centre); out.y = out.y * 1.4 + .8; out.normalize();
        n.copy(d).multiplyScalar(.45).addScaledVector(out, .55).normalize();
        const h = THREE.MathUtils.clamp((p.y - bottom) / (top - bottom), 0, 1);
        // Lit on top, dark beneath and toward the crown's heart.
        const grey = (.34 + .5 * h) * (.68 + .32 * Math.max(d.y, 0)) * (.8 + .2 * Math.max(out.dot(d), 0));
        i = shape.vertex(p.x, p.y, p.z, n, grey, 1);
        index.set(key, i);
      }
      shape.indices.push(i);
    }
  });
  ball.dispose();
  return shape.geometry();
}

// ---------------------------------------------------------------- material and the instanced forest

/**
 * Live look of the forest: the lamp light's colour and its reach (m), its gain; the night sky's light on the crowns'
 * upper faces; the leaf clumps' depth (0: plain crowns) and the distances (m) over which they fade out.
 */
export const forestMassLook = {
  lamp: { value: new THREE.Vector4(1, .5, .16, 30) },
  gain: { value: 5.5 },
  sky: { value: new THREE.Color(.1, .085, .25) },
  leaves: { value: new THREE.Vector3(.9, 30, 120) },
};

/** World-anchored value noise for the leaf clumps (fragment). */
const LEAF_NOISE = /* glsl */ `
float forestHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float forestNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(forestHash(i), forestHash(i + vec3(1, 0, 0)), f.x), mix(forestHash(i + vec3(0, 1, 0)), forestHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(forestHash(i + vec3(0, 0, 1)), forestHash(i + vec3(1, 0, 1)), f.x), mix(forestHash(i + vec3(0, 1, 1)), forestHash(i + 1.), f.x), f.y), f.z);
}`;

function forestMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  material.name = 'forest-mass-crowns';
  material.onBeforeCompile = shader => {
    shader.uniforms.soraForestLamp = forestMassLook.lamp;
    shader.uniforms.soraForestGain = forestMassLook.gain;
    shader.uniforms.soraForestSky = forestMassLook.sky;
    shader.uniforms.soraForestLeaves = forestMassLook.leaves;
    // The street lamps' level at street level: 0 by day, 1 at night (period-city/materials.ts).
    shader.uniforms.soraForestNight = cityGroundLights;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float forestCrown;
attribute vec3 forestTint;
attribute vec4 forestLamp;
varying vec4 vForestLamp;
varying vec3 vForestWorld;
varying vec3 vForestUp;
varying float vForestCrown;`)
      .replace('#include <color_vertex>', `#include <color_vertex>
vColor.xyz *= mix(vec3(1.), forestTint, forestCrown);
vForestCrown = forestCrown;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vForestLamp = vec4((viewMatrix * vec4(forestLamp.xyz, 1.)).xyz, forestLamp.w);
vForestUp = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
#ifdef USE_INSTANCING
vForestWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;
#else
vForestWorld = (modelMatrix * vec4(transformed, 1.)).xyz;
#endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec4 soraForestLamp;
uniform float soraForestGain;
uniform vec3 soraForestSky;
uniform vec3 soraForestLeaves;
uniform float soraForestNight;
varying vec4 vForestLamp;
varying vec3 vForestWorld;
varying vec3 vForestUp;
varying float vForestCrown;
${LEAF_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
// Leaf clumps on the crowns: dark gaps and fuller masses, fixed to the world, fading out with distance before they
// could alias (nothing on the trunks).
float forestClump = 1.;
if (vForestCrown > .5) {
  float fade = soraForestLeaves.x * (1. - smoothstep(soraForestLeaves.y, soraForestLeaves.z, length(vViewPosition)));
  if (fade > 0.) {
    float n = forestNoise(vForestWorld * 1.05) * .62 + forestNoise(vForestWorld * 2.9 + 17.) * .38;
    forestClump = mix(1., .42 + 1.25 * n * n, fade);
    diffuseColor.rgb *= forestClump;
  }
}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
if (soraForestNight > 0.) {
  // The night sky on the crowns' upper faces (and their leaf masses more than their gaps): cool shade, not black.
  float sky = max(dot(normal, normalize(vForestUp)), 0.) * .8 + .2;
  reflectedLight.indirectDiffuse += diffuseColor.rgb * soraForestSky * (soraForestNight * sky * mix(.3, 1.2, vForestCrown));
  if (vForestLamp.w > 0.) {
    // The nearest lamp head's light (view space: the fragment is at -vViewPosition), to nothing at the reach.
    vec3 toLamp = vForestLamp.xyz + vViewPosition;
    float d2 = dot(toLamp, toLamp), r2 = soraForestLamp.w * soraForestLamp.w;
    float fall = max(1. - d2 / r2, 0.);
    fall = fall * fall / (1. + d2 * .01);
    float facing = mix(max(dot(normal, toLamp * inversesqrt(max(d2, 1e-4))), 0.), 1., .25);
    reflectedLight.indirectDiffuse += diffuseColor.rgb * soraForestLamp.rgb * (soraForestGain * soraForestNight * vForestLamp.w * fall * facing);
  }
}`);
  };
  material.customProgramCacheKey = () => 'sora-forest-mass-v2';
  return material;
}

/** The forest of the current course, drawn from its plan in a window along the road round the player. */
export class ForestMass {
  readonly group = new THREE.Group();
  private on = FOREST_MASS_R25;
  /** The progress last asked for, to place again when the switch turns back on. */
  private wanted = NaN;
  /** The live look (forestMassLook), for A/B captures. */
  readonly look = forestMassLook;
  private plan: Float32Array = new Float32Array(0);
  private site: ForestSite | null = null;
  private readonly meshes: THREE.InstancedMesh[];
  private readonly views: ForestView[] = [];
  /** Round 26, the real picture: each template's bark, drawn with its crown's instances (same matrices). */
  private readonly barks: (THREE.InstancedMesh | null)[] = [];
  /** Autumn routes without a mixed stand turn all broadleaf crowns to maple. */
  private autumn = false;
  private readonly tints: THREE.InstancedBufferAttribute[] = [];
  private readonly lamps: THREE.InstancedBufferAttribute[] = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly quaternion = new THREE.Quaternion();
  private readonly position = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private lastProgress = NaN;

  constructor() {
    this.group.name = 'Round 25 forest mass';
    // Three levels per species. Bark and foliage share the same instance matrices.
    const real = isRealPicture() ? realForestTemplates() : null;
    const material = real ? null : forestMaterial();
    // Three levels of detail each: the close crowns' outlines stay round where a lump is a dozen art cells across.
    const geometries = real ? real.map(t => t.leaves) : [broadleaf(2), broadleaf(1), broadleaf(0), sugi(16, 9), sugi(11, 8), sugi(6, 5)];
    this.meshes = geometries.map((geometry, i) => {
      const tint = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage);
      const lamp = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('forestTint', tint); geometry.setAttribute('forestLamp', lamp);
      this.tints.push(tint); this.lamps.push(lamp);
      const mesh = new THREE.InstancedMesh(geometry, real ? real[i]!.materials.foliage : material!, CAPACITY);
      mesh.name = `Forest mass ${['broadleaf', 'sugi', 'maple', 'beech'][Math.floor(i / 3)]} ${['close', 'near', 'far'][i % 3]}`;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Culled tree by tree along the road; no shadow of their own (the crowns' grey carries their shade).
      mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
      mesh.count = 0;
      this.group.add(mesh);
      if (real) {
        const { bark: barkMaterial, depth } = real[i]!.materials;
        mesh.customDepthMaterial = depth;
        const bark = new THREE.InstancedMesh(real[i]!.bark, barkMaterial, CAPACITY);
        bark.instanceMatrix = mesh.instanceMatrix;
        bark.name = `${mesh.name} bark`; bark.frustumCulled = false; bark.castShadow = false; bark.receiveShadow = true; bark.count = 0;
        this.barks.push(bark); this.group.add(bark);
        this.views.push(new ForestView(mesh, bark, tint, lamp));
      }
      return mesh;
    });
    this.group.visible = false;
  }

  /** Triangles per template (for the cost report and tests). */
  get triangles(): number[] { return this.meshes.map(mesh => mesh.geometry.index!.count / 3); }
  /** Instances drawn now, per template. */
  get counts(): number[] { return this.meshes.map(mesh => mesh.count); }
  get planned(): number { return this.plan.length / FOREST_STRIDE; }

  /** Use the actual projection, including any jitter, immediately before
   * submitting the scene. Shadow maps and preparation use the entire stand. */
  beginView(scene: THREE.Scene, camera: THREE.Camera) {
    if (!this.group.visible || this.group.parent !== scene || (camera as THREE.ArrayCamera).isArrayCamera) return;
    for (const view of this.views) view.begin(camera);
  }

  endView() {
    for (const view of this.views) view.end();
  }

  /** Live switch (false: the frame before the round), applied at once. */
  get enabled(): boolean { return this.on; }
  set enabled(on: boolean) {
    if (on === this.on) return;
    this.on = on;
    this.group.visible = on && this.planned > 0;
    if (on && Number.isFinite(this.wanted)) { this.lastProgress = NaN; this.place(this.wanted); }
  }

  /** Plans the course's forest (null: none on this course). */
  setCourse(site: ForestSite | null): void {
    this.site = site;
    this.plan = site && FOREST_MASS_R25 ? planForest(site) : new Float32Array(0);
    this.autumn = site?.season === 'autumn' && !site.stand && this.meshes.length > 6;
    this.lastProgress = NaN;
    for (const mesh of this.meshes) mesh.count = 0;
    for (const bark of this.barks) if (bark) bark.count = 0;
    this.group.visible = false;
  }

  /** Draws the planned trees within the window round `progress`, nearest first (so the nearer crowns hide the rest). */
  place(progress: number): void {
    const site = this.site, plan = this.plan, total = plan.length / FOREST_STRIDE;
    this.wanted = progress;
    this.group.visible = this.on && total > 0;
    if (!this.on || !site || !total || progress === this.lastProgress) return;
    this.lastProgress = progress;
    // Distances are the world's, from the road at the player: a ridge tree level with the car is still 50-110 m off.
    const here = site.pose(site.circuit ? ((progress % site.length) + site.length) % site.length : Math.min(Math.max(progress, site.from), site.to));
    const picked: { i: number; d: number }[] = [];
    const visit = (from: number, to: number) => {
      // The plan is sorted by progress: find the run's start by halving.
      let lo = 0, hi = total;
      while (lo < hi) { const mid = (lo + hi) >>> 1; if (plan[mid * FOREST_STRIDE + 14]! < from) lo = mid + 1; else hi = mid; }
      for (let i = lo; i < total; i++) {
        const p = plan[i * FOREST_STRIDE + 14]!;
        if (p >= to) break;
        const o = i * FOREST_STRIDE;
        picked.push({ i, d: Math.hypot(plan[o]! - here.x, plan[o + 2]! - here.z) });
      }
    };
    if (site.circuit) {
      const at = ((progress % site.length) + site.length) % site.length, from = at - BEHIND, to = at + AHEAD;
      visit(Math.max(0, from), Math.min(site.length, to));
      if (from < 0) visit(from + site.length, site.length);
      if (to > site.length) visit(0, to - site.length);
    } else visit(progress - BEHIND, progress + AHEAD);
    picked.sort((a, b) => a.d - b.d);
    for (const mesh of this.meshes) mesh.count = 0;
    for (const { i, d } of picked) {
      const o = i * FOREST_STRIDE, species = plan[o + 6]!, level = d < CLOSE ? 0 : d < NEAR ? 1 : 2;
      // The painted forest has a single template for all broadleaves.
      const kind = species === 0 && this.autumn ? 2 : species;
      const slot = (kind * 3 < this.meshes.length ? kind : 0) * 3 + level;
      const mesh = this.meshes[slot]!;
      if (mesh.count >= CAPACITY) continue;
      const k = mesh.count++;
      this.position.set(plan[o]!, plan[o + 1]!, plan[o + 2]!);
      this.quaternion.setFromAxisAngle(this.up, plan[o + 3]!);
      this.scale.set(plan[o + 4]!, plan[o + 5]!, plan[o + 4]!);
      this.matrix.compose(this.position, this.quaternion, this.scale);
      if (this.barks.length && kind === 1) cedarHabit(this.matrix, i);
      mesh.setMatrixAt(k, this.matrix);
      this.tints[slot]!.setXYZ(k, plan[o + 7]!, plan[o + 8]!, plan[o + 9]!);
      this.lamps[slot]!.setXYZW(k, plan[o + 10]!, plan[o + 11]!, plan[o + 12]!, plan[o + 13]!);
    }
    for (let s = 0; s < this.meshes.length; s++) {
      const mesh = this.meshes[s]!;
      // Upload only the instances drawn.
      for (const attribute of [mesh.instanceMatrix, this.tints[s]!, this.lamps[s]!]) {
        attribute.clearUpdateRanges(); attribute.addUpdateRange(0, mesh.count * attribute.itemSize); attribute.needsUpdate = true;
      }
      mesh.visible = mesh.count > 0;
      const bark = this.barks[s];
      if (bark) { bark.count = mesh.count; bark.visible = mesh.visible; }
    }
  }
}
