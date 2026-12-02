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
 *   the list (selectGiEmitters), so nothing pops, and the light is fixed to the world: it cannot shimmer as a
 *   screen-space gather does. Only the ground, stone, rails and crowns gather; the facades carry their windows' spill
 *   in their own geometry (period-city/buildings.ts wallSpillReach), at no cost per pixel.
 *
 * With every level at 0 each term multiplies to nothing and the frame is the one before the round.
 */
/** The emitter slots: the first GI_SHOPS are lit shop fronts, the GI_LAMPS after them street-lamp heads. */
export const GI_SHOPS = 8, GI_LAMPS = 4, GI_EMITTERS = GI_SHOPS + GI_LAMPS;

/** Live levels and this frame's emitters, shared by reference with every decorated material's program. */
export const worldGi = {
  /** x: the shops' spill; y: the fill (already times the night); z: a lit window's spill on its own wall; w: the lamps' spill. */
  level: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** The fill's colour (scene-linear light on a white wall). */
  fill: { value: new THREE.Vector3(.1, .108, .22) },
  /** Each emitter's world position (xyz) and reach in metres (w; 0: an empty slot). */
  at: { value: Array.from({ length: GI_EMITTERS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  /** Its light (rgb, scene-linear at its foot, already times its fade). */
  tint: { value: Array.from({ length: GI_EMITTERS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  /** The unit direction it throws its light in (xyz) and how far it keeps to that side (w: 0 all round, 1 a half space). */
  aim: { value: Array.from({ length: GI_EMITTERS }, () => new THREE.Vector4(0, 0, 0, 0)) },
};

/**
 * The uniforms' declarations and the gathers (fragment shader, before main). Each kind has its own loop over its own
 * slots, so a surface that takes only the shops' light never visits the lamps (and a wall, which takes neither, runs
 * no loop at all): the gather is a few instructions per slot out of reach, and only the decorated ground, stone and
 * rails pay them.
 */
export const WORLD_GI_GLSL = /* glsl */ `
uniform vec4 soraGiLevel; uniform vec3 soraGiFill;
uniform vec4 soraGiAt[${GI_EMITTERS}]; uniform vec4 soraGiTint[${GI_EMITTERS}]; uniform vec4 soraGiAim[${GI_EMITTERS}];
/** One emitter's light on a point (world position and unit normal). wrap: the share a face turned away still takes. */
vec3 soraGiEmitter(int i, vec3 world, vec3 normal, float wrap) {
  vec4 at = soraGiAt[i];
  vec3 to = at.xyz - world;
  float d2 = dot(to, to), r2 = at.w * at.w;
  if (d2 >= r2) return vec3(0.);
  vec4 aim = soraGiAim[i];
  vec3 l = to * inversesqrt(max(d2, 1e-4));
  // A bright foot falling off with the square of the distance, brought to nothing at the reach.
  float fall = 1. - d2 / r2;
  fall = fall * fall / (1. + d2 * .22);
  float facing = mix(max(dot(normal, l), 0.), 1., wrap);
  // Only the side the emitter throws its light to (a shop lights the street, not the rooms behind its wall).
  float side = mix(1., smoothstep(-.3, .45, -dot(l, aim.xyz)), aim.w);
  return soraGiTint[i].rgb * (fall * facing * side);
}
/** The lit shop fronts' light on a point, times their level. */
vec3 soraGiShops(vec3 world, vec3 normal, float wrap) {
  vec3 sum = vec3(0.);
  if (soraGiLevel.x <= 0.) return sum;
  for (int i = 0; i < ${GI_SHOPS}; i++) sum += soraGiEmitter(i, world, normal, wrap);
  return sum * soraGiLevel.x;
}
/** The lamp heads' light on a point, times their level. */
vec3 soraGiLamps(vec3 world, vec3 normal, float wrap) {
  vec3 sum = vec3(0.);
  if (soraGiLevel.w <= 0.) return sum;
  for (int i = ${GI_SHOPS}; i < ${GI_EMITTERS}; i++) sum += soraGiEmitter(i, world, normal, wrap);
  return sum * soraGiLevel.w;
}`;

/** Shares the live uniforms with a material's program (call from its onBeforeCompile). */
export function shareWorldGiUniforms(shader: { uniforms: Record<string, THREE.IUniform> }): void {
  shader.uniforms.soraGiLevel = worldGi.level; shader.uniforms.soraGiFill = worldGi.fill;
  shader.uniforms.soraGiAt = worldGi.at; shader.uniforms.soraGiTint = worldGi.tint; shader.uniforms.soraGiAim = worldGi.aim;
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

/**
 * The `count` candidates nearest `reference` within `range`, nearest first, each with a weight that falls to nothing at
 * the edge of the set: the distance of the nearest candidate left out, or the range. A source therefore enters the list
 * at no light and leaves it at none, however the camera moves. Ties keep the candidates' order. `out` and its entries
 * are reused from call to call (the race calls this every frame).
 */
export function selectGiEmitters(candidates: readonly GiCandidate[], reference: GiCandidate, count: number, range: number,
  out: GiPick[] = []): GiPick[] {
  const limit = Math.max(0, Math.floor(count));
  // The nearest limit + 1, by insertion: the last of them only sets the edge.
  let kept = 0;
  if (limit && range > 0) for (let index = 0; index < candidates.length; index++) {
    const c = candidates[index]!, distance = Math.hypot(c.x - reference.x, c.y - reference.y, c.z - reference.z);
    if (!(distance < range)) continue;
    let i = kept;
    if (kept > limit) { if (distance >= nearestDistance[limit]!) continue; i = limit; } else kept++;
    while (i > 0 && nearestDistance[i - 1]! > distance) { nearestDistance[i] = nearestDistance[i - 1]!; nearestIndex[i] = nearestIndex[i - 1]!; i--; }
    nearestDistance[i] = distance; nearestIndex[i] = index;
  }
  const edge = kept > limit ? nearestDistance[limit]! : range, picked = Math.min(kept, limit);
  for (let i = 0; i < picked; i++) {
    const pick = out[i] ?? (out[i] = { index: 0, weight: 0, distance: 0 });
    pick.index = nearestIndex[i]!; pick.distance = nearestDistance[i]!; pick.weight = giFade(pick.distance, edge);
  }
  out.length = picked;
  return out;
}
const nearestIndex: number[] = [], nearestDistance: number[] = [];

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
  worldGi.at.value[slot]!.set(position.x, position.y, position.z, on ? reach : 0);
  worldGi.tint.value[slot]!.set(on ? colour.r * gain : 0, on ? colour.g * gain : 0, on ? colour.b * gain : 0, 0);
  worldGi.aim.value[slot]!.set(aim.x, aim.y, aim.z, THREE.MathUtils.clamp(spread, 0, 1));
}

/** Empties the emitter slots from `from` up to `to` (default: all of them). */
export function clearGiEmitters(from = 0, to = GI_EMITTERS): void {
  for (let slot = Math.max(0, from); slot < Math.min(to, GI_EMITTERS); slot++) { worldGi.at.value[slot]!.w = 0; worldGi.tint.value[slot]!.set(0, 0, 0, 0); }
}
