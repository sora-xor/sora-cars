import * as THREE from 'three';

/**
 * World-anchored bounce light (graphics round 23). The cutscene-style repaints of the night race light the street by
 * what is lit in it: the pavement, kerb and rail before a lit shop glow warm, a street lamp lights the wall and the
 * crowns beside it, and every unlit facade stands in a dim blue-violet fill (the night sky's bounce) in which its tile,
 * brick or timber still reads. Ours had the lit things but not their light on the world: walls fell to black a metre
 * from a window, and a shop front lit only itself.
 *
 * Nothing here is a three.js light. Each world material adds two terms of its own albedo to its outgoing light:
 *
 * - a fill, one colour over every surface after dark (the wall shader raises dark pigments to a floor, so a brown tile
 *   facade reads as well as a mortar one);
 * - a spill, gathered from a short list of emitters near the camera (lit shop fronts and street-lamp heads): world-space
 *   points with a reach, a tint and a direction they throw their light in. The list is placed by the race each frame
 *   from what the period city built (its shop fixtures) and the lamps; an emitter fades in from nothing as it enters
 *   the list (GiEmitterSelection), so nothing pops, and the light is fixed to the world: it cannot shimmer as a
 *   screen-space gather does. Only the ground, stone, rails and crowns gather; the facades carry their windows' spill
 *   in their own geometry (period-city/buildings.ts wallSpillReach), at no cost per pixel.
 *
 * With every level at 0 each term multiplies to nothing and the frame is the one before the round.
 */
/** The emitter slots: the first GI_SHOPS are lit shop fronts, the GI_LAMPS after them street-lamp heads. */
export const GI_SHOPS = 8, GI_LAMPS = 4, GI_EMITTERS = GI_SHOPS + GI_LAMPS;

// Rows are world position/reach, scene-linear tint, and direction/spread. One RGBA32F texture is shared
// across programs and draws, including cube faces. Three uploads each texture version once per renderer.
const emitterData = new Float32Array(GI_EMITTERS * 3 * 4);
const emitterTexture = new THREE.DataTexture(emitterData, GI_EMITTERS, 3, THREE.RGBAFormat, THREE.FloatType);
emitterTexture.name = 'World GI emitters';
let emittersDirty = true;
const shopExtent = new THREE.Vector4(), lampExtent = new THREE.Vector4();
let extentDirty = true;

// Bound the actual spheres in the shared float texture, not the camera's
// search radius. The upper storeys, distant streets and most leaves are
// outside both sets. A zero uniform (independent shader previews) means
// unknown, reversed limits mean an empty set. Round outwards at the edge.
function fitExtent(out: THREE.Vector4, first: number, end: number) {
  let left = Infinity, near = Infinity, right = -Infinity, far = -Infinity;
  for (let i = first * 4; i < end * 4; i += 4) {
    const r = emitterData[i + 3]!;
    if (!(r > 0)) continue;
    const x = emitterData[i]!, z = emitterData[i + 2]!;
    left = Math.min(left, x - r); right = Math.max(right, x + r);
    near = Math.min(near, z - r); far = Math.max(far, z + r);
  }
  if (left > right) out.set(1, 1, -1, -1);
  else out.set(left - .01, near - .01, right + .01, far + .01);
}
function extent(out: THREE.Vector4) {
  if (extentDirty) {
    fitExtent(shopExtent, 0, GI_SHOPS);
    fitExtent(lampExtent, GI_SHOPS, GI_EMITTERS);
    extentDirty = false;
  }
  return out;
}

function writeEmitter(row: number, slot: number, x: number, y: number, z: number, w: number): void {
  const offset = (row * GI_EMITTERS + slot) * 4;
  x = Math.fround(x); y = Math.fround(y); z = Math.fround(z); w = Math.fround(w);
  if (emitterData[offset] === x && emitterData[offset + 1] === y && emitterData[offset + 2] === z && emitterData[offset + 3] === w) return;
  emitterData[offset] = x; emitterData[offset + 1] = y; emitterData[offset + 2] = z; emitterData[offset + 3] = w;
  if (row === 0) extentDirty = true;
  emittersDirty = true;
}

/** Live levels and this frame's emitters, shared by reference with every decorated material's program. */
export const worldGi = {
  /** x: the shops' spill; y: the fill (already times the night); z: a lit window's spill on its own wall; w: the lamps' spill. */
  level: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** The fill's colour (scene-linear light on a white wall). */
  fill: { value: new THREE.Vector3(.1, .108, .22) },
  shops: { get value() { return extent(shopExtent); } },
  lamps: { get value() { return extent(lampExtent); } },
  emitters: { get value(): THREE.DataTexture | null {
    if (!(worldGi.level.value.x > 0 || worldGi.level.value.w > 0)) return null;
    if (emittersDirty) { emitterTexture.needsUpdate = true; emittersDirty = false; }
    return emitterTexture;
  } },
};

/**
 * The uniforms' declarations and the gathers (fragment shader, before main). Each kind has its own loop over its own
 * slots, so a surface that takes only the shops' light never visits the lamps (and a wall, which takes neither, runs
 * no loop at all): the gather is a few instructions per slot out of reach, and only the decorated ground, stone and
 * rails pay them.
 */
export const WORLD_GI_GLSL = /* glsl */ `
uniform vec4 soraGiLevel; uniform vec3 soraGiFill;
uniform highp sampler2D soraGiEmitters;
uniform vec4 soraShopExtent, soraLampExtent;
bool soraGiOutside(vec3 world, vec4 box) {
  return box.x != box.z && (any(lessThan(world.xz,box.xy)) || any(greaterThan(world.xz,box.zw)));
}
#ifdef SORA_GI_DIRECTION
// First angular moment of the incoming light, before the cosine term.
// Only materials that need a moving highlight pay for this accumulator.
vec3 soraGiDirection = vec3(0.);
#endif
/** One emitter's light on a point (world position and unit normal). wrap: the share a face turned away still takes. */
vec3 soraGiEmitter(int i, vec3 world, vec3 normal, float wrap) {
  vec4 at = texelFetch(soraGiEmitters, ivec2(i, 0), 0);
  vec3 to = at.xyz - world;
  float d2 = dot(to, to), r2 = at.w * at.w;
  if (d2 >= r2) return vec3(0.);
  vec4 aim = texelFetch(soraGiEmitters, ivec2(i, 2), 0);
  vec3 l = to * inversesqrt(max(d2, 1e-4));
  // A bright foot falling off with the square of the distance, brought to nothing at the reach.
  float fall = 1. - d2 / r2;
  fall = fall * fall / (1. + d2 * .22);
  float facing = mix(max(dot(normal, l), 0.), 1., wrap);
  // Only the side the emitter throws its light to (a shop lights the street, not the rooms behind its wall).
  float side = mix(1., smoothstep(-.3, .45, -dot(l, aim.xyz)), aim.w);
  #ifdef SORA_GI_DIRECTION
  vec3 incoming = texelFetch(soraGiEmitters, ivec2(i, 1), 0).rgb * (fall * side);
  float gain = i < ${GI_SHOPS} ? soraGiLevel.x : soraGiLevel.w;
  soraGiDirection += l * (gain * dot(incoming,vec3(.2126,.7152,.0722)));
  return incoming * facing;
  #else
  return texelFetch(soraGiEmitters, ivec2(i, 1), 0).rgb * (fall * facing * side);
  #endif
}
/** The lit shop fronts' light on a point, times their level. */
vec3 soraGiShops(vec3 world, vec3 normal, float wrap) {
  vec3 sum = vec3(0.);
  if (soraGiOutside(world,soraShopExtent)) return sum;
  if (soraGiLevel.x <= 0.) return sum;
  for (int i = 0; i < ${GI_SHOPS}; i++) sum += soraGiEmitter(i, world, normal, wrap);
  return sum * soraGiLevel.x;
}
/** The lamp heads' light on a point, times their level. */
vec3 soraGiLamps(vec3 world, vec3 normal, float wrap) {
  vec3 sum = vec3(0.);
  if (soraGiOutside(world,soraLampExtent)) return sum;
  if (soraGiLevel.w <= 0.) return sum;
  for (int i = ${GI_SHOPS}; i < ${GI_EMITTERS}; i++) sum += soraGiEmitter(i, world, normal, wrap);
  return sum * soraGiLevel.w;
}`;

/** Shares the live uniforms with a material's program (call from its onBeforeCompile). */
export function shareWorldGiUniforms(shader: { uniforms: Record<string, THREE.IUniform> }): void {
  shader.uniforms.soraGiLevel = worldGi.level; shader.uniforms.soraGiFill = worldGi.fill;
  shader.uniforms.soraShopExtent = worldGi.shops; shader.uniforms.soraLampExtent = worldGi.lamps;
}

/** A material's share of the bounce light. */
export interface WorldGiShare {
  /** The fill it takes (times its albedo; 0: none). Scanned stone and soil are dark and take several times a wall's. */
  readonly fill?: number;
  /** The shops' and the lamps' spill it takes (0 or left out: that loop is not compiled in). */
  readonly shops?: number; readonly lamps?: number;
  /** The share of the spill a face turned away keeps (default .25; leaves 1). */
  readonly wrap?: number;
  /** A floor under the albedo the spill lights (a dark scan still shows a warm pool), as a grey level. */
  readonly floor?: number;
  /** Its program cache key's suffix. */
  readonly key: string;
}

const number = (value: number) => (Number.isFinite(value) ? value : 0).toFixed(4);

/** The fragment code a decorated material runs after its lights (uses three's `normal`, `vViewPosition`, `diffuseColor`). */
export function worldGiFragment(share: WorldGiShare): string {
  const fill = share.fill ?? 0, shops = share.shops ?? 0, lamps = share.lamps ?? 0, wrap = share.wrap ?? .25, floor = share.floor ?? 0;
  const gathers = [shops > 0 ? `soraGiShops(soraGiWorld, soraGiNormal, ${number(wrap)}) * ${number(shops)}` : '',
    lamps > 0 ? `soraGiLamps(soraGiWorld, soraGiNormal, ${number(wrap)}) * ${number(lamps)}` : ''].filter(Boolean);
  return /* glsl */ `
  {
    vec3 soraGiAlbedo = diffuseColor.rgb;
    ${fill > 0 ? `totalEmissiveRadiance += soraGiAlbedo * soraGiFill * (soraGiLevel.y * ${number(fill)});` : ''}
    ${gathers.length ? /* glsl */ `
    // The camera's view matrix is rigid: its transpose turns view space back into the world.
    vec3 soraGiWorld = (vec4(-vViewPosition, 0.) * viewMatrix).xyz + cameraPosition;
    vec3 soraGiNormal = normalize((vec4(normal, 0.) * viewMatrix).xyz);
    totalEmissiveRadiance += max(soraGiAlbedo, vec3(${number(floor)})) * (${gathers.join(' + ')});` : ''}
  }`;
}

/**
 * Gives a lit material the bounce light after its own shader hooks, keeping its program cache key as a prefix. With
 * the levels at 0 the material shades as before.
 */
export function decorateWorldGi(material: THREE.MeshStandardMaterial, share: WorldGiShare): void {
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const baseKey = previousKey === THREE.Material.prototype.customProgramCacheKey ? () => previous.toString() : () => previousKey.call(material);
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    if (!shader.fragmentShader.includes('#include <lights_fragment_end>') || !shader.fragmentShader.includes('void main() {'))
      throw new Error('Unsupported material shader layout for the world bounce light');
    shareWorldGiUniforms(shader);
    if (share.shops || share.lamps) shader.uniforms.soraGiEmitters = worldGi.emitters;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${WORLD_GI_GLSL}\nvoid main() {`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${worldGiFragment(share)}`);
  };
  material.customProgramCacheKey = () => `${baseKey()}:sora-world-gi-${share.key}`;
  material.userData.worldGi = share;
}

/** A light source the gather can take: a lit shop front or a lamp head. */
export interface GiCandidate { readonly x: number; readonly y: number; readonly z: number }
export interface GiPick { index: number; weight: number; distance: number }

/** Fixed storage for the nearest emitters and one extra candidate whose distance is the fade boundary. */
export class GiEmitterSelection {
  readonly picks: GiPick[];
  constructor(readonly limit: number) {
    this.picks = Array.from({ length: limit + 1 }, () => ({ index: 0, weight: 0, distance: 0 }));
  }

  /** Returns the number of active records in picks. Equal distances keep candidate order. */
  select(candidates: readonly GiCandidate[], reference: GiCandidate, range: number, sortedByX = false): number {
    if (!this.limit || !(range > 0)) return 0;
    const first = sortedByX ? lowerBoundX(candidates, reference.x - range) : 0;
    const end = sortedByX ? lowerBoundX(candidates, reference.x + range) : candidates.length;
    const picks = this.picks;
    let kept = 0;
    for (let index = first; index < end; index++) {
      const c = candidates[index]!, distance = Math.hypot(c.x - reference.x, c.y - reference.y, c.z - reference.z);
      if (!(distance < range)) continue;
      let i = kept;
      if (kept === picks.length) {
        if (distance >= picks[this.limit]!.distance) continue;
        i = this.limit;
      } else kept++;
      while (i > 0 && picks[i - 1]!.distance > distance) {
        picks[i]!.distance = picks[i - 1]!.distance;
        picks[i]!.index = picks[i - 1]!.index;
        i--;
      }
      picks[i]!.distance = distance; picks[i]!.index = index;
    }
    const edge = kept > this.limit ? picks[this.limit]!.distance : range, picked = Math.min(kept, this.limit);
    for (let i = 0; i < picked; i++) picks[i]!.weight = giFade(picks[i]!.distance, edge);
    return picked;
  }
}

function lowerBoundX(points: readonly GiCandidate[], x: number): number {
  let lo = 0, hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (points[mid]!.x < x) lo = mid + 1; else hi = mid;
  }
  return lo;
}

export const STREET_LAMP = { spacing: 22, clearance: 1.8, headHeight: 6.58, arm: 1.28 } as const;

/** The same two lamp stations the scenery pool visits every step, indexed along X once per course. All legs of
 * a switchback participate even when the visible instance window recycles stations on just one leg. */
export function courseGiLampHeads(course: { length: number; circuit: boolean; poses: readonly { p: number }[] },
  pose: (p: number) => GiCandidate & { heading: number; width: number },
  lampStation: (p: number, side: number) => number | null = p => p, posts?: { x: number; z: number }[]): THREE.Vector3[] {
  const count = Math.max(1, Math.ceil(course.length / STREET_LAMP.spacing));
  const step = course.circuit ? course.length / count : STREET_LAMP.spacing;
  const first = course.circuit ? 0 : Math.ceil(course.poses[0]!.p / step);
  const last = course.circuit ? count - 1 : Math.floor(course.poses.at(-1)!.p / step);
  const heads: THREE.Vector3[] = [];
  for (let station = first; station <= last; station++) {
    for (const side of [-1, 1]) {
      const p = lampStation(station * step, side);
      if (p === null) continue;
      const at = pose(p);
      const base = side * (at.width + STREET_LAMP.clearance), lateral = base - side * STREET_LAMP.arm;
      posts?.push({ x: at.x + Math.cos(at.heading) * base, z: at.z - Math.sin(at.heading) * base });
      heads.push(new THREE.Vector3(at.x + Math.cos(at.heading) * lateral, at.y + STREET_LAMP.headHeight,
        at.z - Math.sin(at.heading) * lateral));
    }
  }
  return heads.sort((a, b) => a.x - b.x);
}

/** An emitter's weight at `distance` in a set that ends at `edge`: 1 within three quarters of it, easing to 0 at the edge. */
export function giFade(distance: number, edge: number): number {
  if (!(edge > 0) || !(distance < edge)) return 0;
  const t = THREE.MathUtils.clamp((edge - distance) / (edge * .25), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Writes emitter `slot` (out of range: ignored). `spread`: 0 all round to 1 a half space toward `aim` (unit). */
export function setGiEmitter(slot: number, position: GiCandidate, reach: number, colour: THREE.Color, gain: number, aim: GiCandidate, spread: number): void {
  if (!(slot >= 0 && slot < GI_EMITTERS)) return;
  const on = gain > 0 && reach > 0;
  writeEmitter(0, slot, position.x, position.y, position.z, on ? reach : 0);
  writeEmitter(1, slot, on ? colour.r * gain : 0, on ? colour.g * gain : 0, on ? colour.b * gain : 0, 0);
  writeEmitter(2, slot, aim.x, aim.y, aim.z, THREE.MathUtils.clamp(spread, 0, 1));
}

/** Empties the emitter slots from `from` up to `to` (default: all of them). */
export function clearGiEmitters(from = 0, to = GI_EMITTERS): void {
  for (let slot = Math.max(0, from); slot < Math.min(to, GI_EMITTERS); slot++) {
    writeEmitter(0, slot, 0, 0, 0, 0);
    writeEmitter(1, slot, 0, 0, 0, 0);
  }
}

/** The period-city pixel finish can substitute the fixture pools while its bounce lighting is enabled. */
export function giSpotLevel(requested: number, enabled: boolean): 0 | 1 | 2 {
  if (!enabled || !Number.isFinite(requested) || requested < 1) return 0;
  return requested >= 2 ? 2 : 1;
}

/** Three collects lights on camera layers. Wet-ground paint reads the same objects and their live
 * matrices independently of those layers, including when a pool is absent from the scene shader. */
export function setGiSpotLayers(level: 0 | 1 | 2, shops: readonly THREE.SpotLight[], lamps: readonly THREE.SpotLight[]): void {
  for (const light of shops) light.layers.mask = level >= 1 ? 0 : 1;
  for (const light of lamps) light.layers.mask = level >= 2 ? 0 : 1;
}
