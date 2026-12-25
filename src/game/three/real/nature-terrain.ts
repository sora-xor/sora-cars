import * as THREE from 'three';
import { realOptions } from './options';
import { woodlandTile } from './nature-stands';

/**
 * The real picture's banks and hillsides (round 26, NATURE), used by `terrain.ts` in the real picture only:
 *
 * - The canopy beyond the verge is a photographed forest seen from above (Codex `image_gen`, summer and late-autumn
 *   tiles under `public/assets/r26/nature/`) at its true scale, about 25 crowns to 150 m, instead of the painted
 *   crowns of the pixel picture.
 * - Steep cut banks show the generated wet rock face (fern-tufted andesite, `rock-bank-*.webp`) projected on the two
 *   upright planes, where the smooth ground normal leans past about 35 degrees, with a ragged noise edge.
 */
export const terrainOptions = realOptions('nature', {
  /** Relief from the canopy tile on the wooded banks and mountain ranges. */
  canopyRelief: 1,
  /** Soil and moss beneath the trees on nearby banks. Zero restores the aerial tile up to the verge. */
  bankFloor: 1,
  /** Rock on steep banks (0 none, 1 as built). */
  rock: 1,
  /** The autumn hillsides' forest floor (0: the painted picture's carpet of litter; 1: litter in drifts, with soil, moss and
   * grass and stones between, browned and less saturated). */
  floor: 1,
  /** Round 27: the forest floor's fresh fallen leaves in stands by species (0 the round-26 floor, browned, with broad
   * bare patches). */
  floorFresh: 1,
});

export const realTerrainUniforms = {
  natureCanopyRelief: { value: 1 },
  natureBankFloor: { value: 1 },
  natureRock: { value: 1 },
  natureFloor: { value: 1 },
  natureFloorFresh: { value: 1 },
  natureRockMap: { value: null as THREE.Texture | null },
  natureRockNormal: { value: null as THREE.Texture | null },
};

/** The canopy tile's size on the ground in the real picture (m). */
export const REAL_CANOPY_TILE = 150;
/** The rock face tile's size (m). */
const ROCK_TILE = 7;

const BASE = (() => { try { return import.meta.env?.BASE_URL ?? '/'; } catch { return '/'; } })();
const cache = new Map<string, THREE.Texture>();
function photo(file: string, colour: boolean): THREE.Texture {
  const cached = cache.get(file);
  if (cached) return cached;
  const texture = typeof document === 'undefined' ? new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1)
    : new THREE.TextureLoader().load(`${BASE}assets/r26/nature/${file}`);
  texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  texture.name = `r26 nature ${file}`;
  cache.set(file, texture);
  return texture;
}

/** The wet andesite face the steep banks show, for cut stone beside the road too (dressed-granite.ts). */
export function rockPhoto(): { colour: THREE.Texture; normal: THREE.Texture } {
  return { colour: photo('rock-bank-color.webp', true), normal: photo('rock-bank-normal.webp', false) };
}

/** The photographed canopy, in summer or late autumn. */
export function realCanopyTile(autumn: boolean): THREE.Texture {
  return photo(autumn ? 'canopy-far-autumn-color.webp' : 'canopy-far-color.webp', true);
}

/** Binds the rock maps and switches (call from the ground material's onBeforeCompile). */
export function shareRealTerrainUniforms(shader: { uniforms: Record<string, THREE.IUniform> }): void {
  shader.uniforms.natureHillForest = { value: woodlandTile() };
  realTerrainUniforms.natureRockMap.value ??= photo('rock-bank-color.webp', true);
  realTerrainUniforms.natureRockNormal.value ??= photo('rock-bank-normal.webp', false);
  realTerrainUniforms.natureRock.value = terrainOptions.rock!;
  Object.assign(shader.uniforms, realTerrainUniforms);
}

/** Live options into the uniforms (each frame). */
export function updateRealTerrain(): void {
  realTerrainUniforms.natureCanopyRelief.value = THREE.MathUtils.clamp(terrainOptions.canopyRelief!, 0, 1);
  realTerrainUniforms.natureBankFloor.value = THREE.MathUtils.clamp(terrainOptions.bankFloor!, 0, 1);
  realTerrainUniforms.natureRock.value = terrainOptions.rock!;
  realTerrainUniforms.natureFloor.value = THREE.MathUtils.clamp(terrainOptions.floor!, 0, 1);
  realTerrainUniforms.natureFloorFresh.value = THREE.MathUtils.clamp(terrainOptions.floorFresh!, 0, 1);
}

// A photo taken from overhead describes the distant hillside. Seen through
// individual sugi trunks on the near bank, the same photo is a metre-scale
// light pattern on the soil. Distance from the road alone cannot distinguish
// the two, especially looking across the Daiya towards the opposite bank.
export const REAL_BANK_HEADER = /* glsl */ `
  uniform float natureBankFloor;
  uniform sampler2D natureBankSoil;
`;

// The canopy scan has small lit clusters surrounded by dark gaps. Recover
// their relief using the luminance already sampled in the colour pass.
// Compress the highlight end so bright autumn foliage has the same depth
// as summer. Keep derivatives outside the varying bank coverage.
export const REAL_CANOPY_FRAGMENT = /* glsl */ `
  float natureCrownHeight = 0., natureStoneHeight = 0.;
  float woodland = soraCanopy * vSoraCanopy.w;
  float underTrees = natureBankFloor * (1. - smoothstep(30., 98., length(vViewPosition)));
  float natureCrownWeight = woodland * (1. - underTrees);
  float natureSoilWeight = woodland * underTrees * (1. - natureRockAmount);
  if (soraCanopy > 0.) {
    vec3 scan = soraCanopyColour(vSoraCanopy.xyz);
    float radiance = dot(scan, vec3(.2126, .7152, .0722));
    natureCrownHeight = radiance / (.061 + radiance);
    vec3 scatter = mix(vec3(.60, .75, .88), vec3(1.15, 1.10, .99), natureCrownHeight);
    scan *= mix(vec3(1.), scatter, natureCanopyRelief);
    vec3 bank = diffuseColor.rgb;
    // Reuse the verge's pebbles and broken twigs, crossing the two grass
    // projections. Compute mip gradients before branching on the bank mask.
    vec2 q = vSoraCanopy.xz;
    vec2 soilUv = mat2(.8, .6, -.6, .8) * q / 3.6 + .13 * sin(q.yx * vec2(.64, .81));
    vec2 soilDx = dFdx(soilUv), soilDy = dFdy(soilUv);
    if (natureSoilWeight > 0.) {
      vec3 earth = textureGrad(natureBankSoil, soilUv, soilDx, soilDy).rgb;
      float gravel = dot(earth, vec3(.2126, .7152, .0722));
      // Break the soil into drifts. Leave the brighter stones showing
      // through even where the shaded moss takes over.
      float cover = .64 * natureRockNoise(q * .39) + .36 * natureRockNoise(q * 1.87);
      float moss = smoothstep(.18, .68, cover + .7 * (.1 - gravel));
      vec3 bed = mix(earth * vec3(.54, .72, .72), bank * vec3(.45, 1.07, .88), moss);
      bed *= .39 + 1.19 * natureCrownHeight;
      diffuseColor.rgb += (bed - bank) * natureSoilWeight;
      natureStoneHeight = .019 * (1. - moss) * (gravel / (.09 + gravel) - .5);
    }
    diffuseColor.rgb += (scan - bank) * natureCrownWeight;
  }`;

export const REAL_CANOPY_NORMAL = /* glsl */ `
  // Convert a change of crown height across one pixel to a slope in
  // metres. Stop well before the shape of a crown falls below two pixels.
  vec3 through = -dFdx(vViewPosition), across = -dFdy(vViewPosition);
  vec3 tangentU = cross(across, normal), tangentV = cross(normal, through);
  float area = dot(through, tangentU);
  float crownSpan = max(length(through), length(across));
  float strength = natureCanopyRelief * natureCrownWeight * (1. - smoothstep(.64, 2.3, crownSpan));
  vec3 gradient = (dFdx(natureCrownHeight) * tangentU + dFdy(natureCrownHeight) * tangentV)
    * sign(area) / max(abs(area), .0001);
  // The soil scan supplies centimetre relief. Let the underlying moss
  // normal take over as these stones collapse to a couple of pixels.
  vec3 stones = (dFdx(natureStoneHeight) * tangentU + dFdy(natureStoneHeight) * tangentV)
    * sign(area) / max(abs(area), .000001);
  float soilRelief = natureSoilWeight * (1. - smoothstep(.016, .11, crownSpan));
  normal = normalize(normal - gradient * (.68 * strength / sqrt(1. + dot(gradient, gradient)))
    - stones * (soilRelief / sqrt(1. + 6. * dot(stones, stones))));`;

// The hillside already supplies its own light, colour and atmospheric
// extinction. Read only the crown-scale contrast of the seasonal tile,
// divided by its local average, so the scan cannot repaint the mountain.
// Warping uses metres on the slope. Texture gradients are computed by
// the caller before any nonuniform snow or ridgeline decisions.
export const RANGE_CANOPY_GLSL = /* glsl */ `
  uniform sampler2D natureRangeMap;
  uniform float natureCanopyRelief;
  float natureRangeContrast(vec2 face, vec2 dx, vec2 dy) {
    const vec3 weights = vec3(.2126,.7152,.0722);
    // Bend the stands on two scales to avoid straight repetitions across
    // the slope. Carry the local change of scale into both mip footprints.
    vec2 small = face.yx * vec2(.069, .053), large = face.yx * vec2(.012, .017);
    vec2 uv = (face + 3.1 * sin(small) + 16. * sin(large)) / ${REAL_CANOPY_TILE}.;
    vec2 shear = vec2(.2139, .1643) * cos(small) + vec2(.192, .272) * cos(large);
    vec2 u = (dx + shear * dx.yx) / ${REAL_CANOPY_TILE}.;
    vec2 v = (dy + shear * dy.yx) / ${REAL_CANOPY_TILE}.;
    float crowns = dot(textureGrad(natureRangeMap, uv, u, v).rgb, weights);
    // At close range compare a crown to its stand over several metres.
    // A fixed mip bias alone collapses that area to a handful of leaves.
    float spread = clamp(.026 / max(max(length(u), length(v)), 1.e-5), 4.7, 28.);
    float grove = dot(textureGrad(natureRangeMap, uv, spread * u, spread * v).rgb, weights);
    float contrast = (crowns - grove) / (.028 + grove);
    float span = max(length(dx), length(dy));
    return natureCanopyRelief * clamp(contrast, -.74, .81) * (1. - smoothstep(3.5, 11., span));
  }`;

/**
 * The autumn hillsides (terrain.ts's leaf litter, real picture): before the litter, the ground's own scan (moss, grass,
 * soil) is kept. Declares natureUnderLitter.
 */
export const REAL_FLOOR_BEFORE = /* glsl */ `
  vec3 natureUnderLitter = diffuseColor.rgb;`;
/**
 * After the litter: a forest floor, not an orange sheet. The litter lies in drifts a few metres across, thinning to bare
 * dark soil and to the moss and grass scan between them, with stones. Round 27: the drifts are the trees' own fallen
 * leaves, in stands a dozen metres across by the species above them (the maples' crimson and scarlet, orange, the
 * beeches' and oaks' gold, the cedars' russet needles), speckled leaf by leaf; bare soil and moss only in small openings
 * (`natureFloorFresh`: 0 the round-26 floor, browned and with broad bare patches, which read as dirt from the road).
 * The carpet's leaves drawn whole by the car keep most of their own colour. All world-anchored noise, fading out where a
 * pixel spans it; a lawn keeps its straw.
 */
export const REAL_FLOOR_AFTER = /* glsl */ `
  if (natureFloor > 0.) {
    vec2 q = vSoraWorld.xz;
    float span = max(fwidth(q.x), fwidth(q.y));
    float fine = 1. - smoothstep(.08, .3, span);
    float drifts = soraNoise(q / 4.3 + 61.) * .55 + soraNoise(q / 1.7 - 13.) * .3 + soraNoise(q / .55 + 5.) * .15 * fine;
    // Where the litter thins: the forest floor between the drifts, dark soil or the scan's moss and grass.
    float bare = (1. - smoothstep(mix(.36, .2, natureFloorFresh), mix(.52, .3, natureFloorFresh), drifts)) * natureFloor;
    float mossy = smoothstep(.45, .68, soraNoise(q / 2.6 + 87.));
    vec3 soil = vec3(.052, .04, .028) * (.75 + .5 * soraNoise(q / .23 + 3.) * fine + .25 * (1. - fine));
    vec3 ground = mix(soil, natureUnderLitter * .85, mossy);
    // The litter itself: browned, less saturated, deeper (darker) toward a drift's heart.
    float luma = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
    vec3 litter = mix(vec3(luma), diffuseColor.rgb, mix(1., .72, natureFloor)) * mix(1., .82 + .18 * (1. - smoothstep(.5, .8, drifts)), natureFloor);
    // Round 27: the stands' fresh leaves over it.
    float stand = soraNoise(q / 13. + 23.) * .65 + soraNoise(q / 4.1 - 9.) * .35;
    vec3 fresh = mix(vec3(.30, .028, .016), vec3(.42, .085, .016), smoothstep(.3, .44, stand));
    fresh = mix(fresh, vec3(.46, .19, .025), smoothstep(.47, .58, stand));
    fresh = mix(fresh, vec3(.40, .28, .05), smoothstep(.6, .7, stand));
    fresh = mix(fresh, vec3(.12, .06, .03), smoothstep(.76, .84, stand));
    // A grazing view can sample a metre along the bank while still seeing fine texture across it.
    // Keep broken patches of light and dark there instead of blending the entire bank to one colour.
    float patches = soraNoise(q / 1.3 + 41.);
    float speckle = soraNoise(q / .19 + 7.) * .6 + soraNoise(q / .07 - 3.) * .4;
    fresh *= mix(.74, .26 + 1.05 * speckle, fine) * (.34 + 1.12 * patches);
    fresh *= mix(vec3(.31, .4, .65), vec3(1.12, .95, .95), smoothstep(.26, .7, drifts));
    float whole = 1. - smoothstep(.008, .02, span);
    float lawned = smoothstep(.25, .75, vTerrainLawn);
    // Keep the shaded hollows from the underlying moss scan. Stones and
    // needles show between the drifts, even far enough away that the
    // scattered outlines have merged. Trees leave the open lawn clear.
    float bed = dot(natureUnderLitter, vec3(.2126, .7152, .0722));
    float relief = clamp((bed - .073) / (.062 + bed), -.62, .76);
    float settled = smoothstep(.19, .71, drifts + .14 * relief);
    fresh *= (.89 + .55 * relief) * mix(vec3(.74,.86,.94), vec3(1.), settled);
    litter = mix(litter, fresh, natureFloorFresh * natureFloor * mix(.85, .4, whole)
      * (.54 + .46 * settled) * (1. - lawned));
    diffuseColor.rgb = mix(litter, ground, bare * (1. - lawned * natureFloorFresh));
    // Stones: the bank's andesite in pieces a hand to a pace across.
    float stone = smoothstep(.8, .9, soraNoise(q / .8 + 141.)) * (.4 + .6 * fine) * natureFloor * mix(1., .5, natureFloorFresh);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .125, .118) * (.75 + .5 * soraNoise(q / .15) * fine + .25 * (1. - fine)), stone);
  }`;

/**
 * The banks' leaf carpet at true size in the real picture (critique 2 E1; terrain.ts AUTUMN_LITTER): the painted
 * carpet's cells are .42 m (leaves about 34 cm across) and two and four times that further off, as a repaint draws a
 * bank's leaves equally large on the canvas everywhere. Here the cells are 8.5 cm (leaves 7-8.5 cm, an iroha-momiji's),
 * at one size only, drawn while a leaf spans about seven pixels or more and melting into the litter's colour beyond.
 * terrain.ts applies it to the whole ground shader of the real picture (its painted literal unchanged); each swapped line
 * must occur exactly once there, or this throws.
 */
export function realLeafCarpet(glsl: string): string {
  const swaps: [string, string][] = [
    ['log2(max(footprint, 1e-4) / .01134)), level = min(floor(octave), 2.)', 'log2(max(footprint, 1e-4) / .0023)), level = 0.'],
    ['float size = .42 * exp2(level);', 'float size = .085;'],
    ['(1. - smoothstep(1., 1.5, t));', '(1. - smoothstep(2., 2.6, t));'],
  ];
  for (const [from, to] of swaps) {
    if (glsl.split(from).length !== 2) throw new Error(`realLeafCarpet: the carpet changed (${from})`);
    glsl = glsl.replace(from, to);
  }
  return glsl.replace('#include <fog_fragment>', HILLSIDE_FOG);
}

// The mountain road can see a higher hairpin through a gap in the trees.
// Above the low mist, retain some of the face's light when the valley's
// fog would already be opaque. Keep the verge and the valley floor intact.
const HILLSIDE_FOG = /* glsl */ `
#include <fog_fragment>
#ifdef USE_FOG
  {
    vec3 p = vNatureRockWorld;
    float range = length(p - cameraPosition);
    float clear = smoothstep(145., 370., range) * smoothstep(690., 840., p.y);
    clear *= smoothstep(6., 41., p.y - cameraPosition.y) * (1. - vTerrainLawn);
    vec3 dx = dFdx(p) / 320., dy = dFdy(p) / 320.;
    if (clear > .001) {
      // Upright projections of the same branches that make up the
      // distant ranges. Blend by aspect so the trees stay in place
      // around each bend. The track itself is a separate surface.
      vec3 n = abs(normalize(vNatureRockNormal));
      vec3 east = textureGrad(natureHillForest, p.zy / 320., dx.zy, dy.zy).rgb;
      vec3 south = textureGrad(natureHillForest, p.xy / 320., dx.xy, dy.xy).rgb;
      vec3 tree = mix(east, south, (n.z + .03) / (n.z + n.x + .06));
      float breakUp = natureRockNoise(p.xz / 57. + p.y / 32.);
      vec3 tint = mix(vec3(.14,.19,.22),vec3(.38,.27,.18), tree.b);
      vec3 forest = fogColor * tint * (.34 + 1.17 * tree.r + .23 * (tree.g - .5))
        * (.61 + .68 * breakUp);
      float veil = .24 * smoothstep(420., 1300., range);
      forest = mix(forest, fogColor * vec3(.68,.74,.9), veil);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, forest, clear * (.53 + .38 * fogFactor));
    }
  }
#endif`;

export const REAL_ROCK_VERTEX_HEADER = 'varying vec3 vNatureRockWorld;\nvarying vec3 vNatureRockNormal;';
export const REAL_ROCK_VERTEX = `vNatureRockWorld = (modelMatrix * vec4(transformed, 1.)).xyz;
vNatureRockNormal = normalize(mat3(modelMatrix) * objectNormal);`;

export const REAL_ROCK_HEADER = /* glsl */ `
uniform float natureRock, natureFloor, natureFloorFresh, natureCanopyRelief;
uniform sampler2D natureHillForest;
uniform sampler2D natureRockMap;
uniform sampler2D natureRockNormal;
varying vec3 vNatureRockWorld;
varying vec3 vNatureRockNormal;
float natureRockHash(vec2 p) { vec3 h = fract(vec3(p.xyx) * .1031); h += dot(h, h.yzx + 33.33); return fract((h.x + h.y) * h.z); }
float natureRockNoise(vec2 p) {
  vec2 i = floor(p), f = p - i, u = f * f * (3. - 2. * f);
  return mix(mix(natureRockHash(i), natureRockHash(i + vec2(1., 0.)), u.x), mix(natureRockHash(i + vec2(0., 1.)), natureRockHash(i + vec2(1.)), u.x), u.y);
}
// How much of this point is bare rock (0-1): where the bank leans past ~35 degrees, ragged.
float natureRockShare() {
  vec3 n = normalize(vNatureRockNormal);
  float ragged = natureRockNoise(vNatureRockWorld.xz / 3.7 + vNatureRockWorld.y / 5.1) * .6 + natureRockNoise(vNatureRockWorld.xz / 1.3) * .4;
  return natureRock * (1. - smoothstep(.7, .86, n.y + (ragged - .5) * .22));
}
// The rock photograph on the two upright planes, upright (v up the world's y) and unmirrored on either face of each:
// the x plane's u runs along -sign(n.x) z, the z plane's along sign(n.z) x, so tangent x bitangent is the face normal.
vec2 natureRockWeights(out vec2 sign) {
  vec3 n = normalize(vNatureRockNormal), a = abs(n);
  sign = vec2(n.x < 0. ? -1. : 1., n.z < 0. ? -1. : 1.);
  vec2 w = vec2(a.x * a.x * a.x * a.x, a.z * a.z * a.z * a.z);
  return w / max(w.x + w.y, 1e-4);
}
vec3 natureRockColour() {
  vec2 sign, w = natureRockWeights(sign);
  vec3 p = vNatureRockWorld / ${ROCK_TILE}.;
  return texture2D(natureRockMap, vec2(-sign.x * p.z, p.y)).rgb * w.x + texture2D(natureRockMap, vec2(sign.y * p.x, p.y)).rgb * w.y;
}
// Its relief as a world normal: each projection's tangent-plane slope on its own axes, over the bank's normal.
vec3 natureRockWorldNormal() {
  vec2 sign, w = natureRockWeights(sign);
  vec3 p = vNatureRockWorld / ${ROCK_TILE}.;
  vec3 tx = texture2D(natureRockNormal, vec2(-sign.x * p.z, p.y)).xyz * 2. - 1.;
  vec3 tz = texture2D(natureRockNormal, vec2(sign.y * p.x, p.y)).xyz * 2. - 1.;
  vec3 slope = (vec3(0., 0., -sign.x) * tx.x + vec3(0., tx.y, 0.)) * w.x + (vec3(sign.y, 0., 0.) * tz.x + vec3(0., tz.y, 0.)) * w.y;
  return normalize(normalize(vNatureRockNormal) + slope);
}
`;

/** After the ground's own colour (and before the canopy): bare rock on steep banks. Declares natureRockAmount. */
export const REAL_ROCK_FRAGMENT = /* glsl */ `
  float natureRockAmount = 0.;
  // A uniform branch only: the rock tile's mip levels need the whole 2x2 quad.
  if (natureRock > 0.) {
    natureRockAmount = natureRockShare();
    diffuseColor.rgb = mix(diffuseColor.rgb, natureRockColour(), natureRockAmount);
  }`;

/** After the canopy's colour: rock the canopy covers is no longer rock (the relief follows the colour). */
export const REAL_ROCK_UNDER_CANOPY = /* glsl */ `
  natureRockAmount *= 1. - natureCrownWeight;`;

/** After the ground's normal (view space, after normal_fragment_maps): the rock's relief where the bank is rock. */
export const REAL_ROCK_NORMAL = /* glsl */ `
  if (natureRock > 0.) normal = normalize(mix(normal, (viewMatrix * vec4(natureRockWorldNormal(), 0.)).xyz, natureRockAmount));`;
