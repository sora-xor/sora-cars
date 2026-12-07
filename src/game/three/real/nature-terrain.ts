import * as THREE from 'three';
import { realOptions } from './options';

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
  /** Rock on steep banks (0 none, 1 as built). */
  rock: 1,
});

export const realTerrainUniforms = {
  natureRock: { value: 1 },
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

/** The photographed canopy, in summer or late autumn. */
export function realCanopyTile(autumn: boolean): THREE.Texture {
  return photo(autumn ? 'canopy-far-autumn-color.webp' : 'canopy-far-color.webp', true);
}

/** Binds the rock maps and switches (call from the ground material's onBeforeCompile). */
export function shareRealTerrainUniforms(shader: { uniforms: Record<string, THREE.IUniform> }): void {
  realTerrainUniforms.natureRockMap.value ??= photo('rock-bank-color.webp', true);
  realTerrainUniforms.natureRockNormal.value ??= photo('rock-bank-normal.webp', false);
  realTerrainUniforms.natureRock.value = terrainOptions.rock!;
  Object.assign(shader.uniforms, realTerrainUniforms);
}

/** Live options into the uniforms (each frame). */
export function updateRealTerrain(): void { realTerrainUniforms.natureRock.value = terrainOptions.rock!; }

export const REAL_ROCK_VERTEX_HEADER = 'varying vec3 vNatureRockWorld;\nvarying vec3 vNatureRockNormal;';
export const REAL_ROCK_VERTEX = `vNatureRockWorld = (modelMatrix * vec4(transformed, 1.)).xyz;
vNatureRockNormal = normalize(mat3(modelMatrix) * objectNormal);`;

export const REAL_ROCK_HEADER = /* glsl */ `
uniform float natureRock;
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
  if (soraCanopy > 0.) natureRockAmount *= 1. - soraCanopy * vSoraCanopy.w;`;

/** After the ground's normal (view space, after normal_fragment_maps): the rock's relief where the bank is rock. */
export const REAL_ROCK_NORMAL = /* glsl */ `
  if (natureRock > 0.) normal = normalize(mix(normal, (viewMatrix * vec4(natureRockWorldNormal(), 0.)).xyz, natureRockAmount));`;
