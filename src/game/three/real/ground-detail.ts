import * as THREE from 'three';

/**
 * Detail normals for the real picture's reflection rays, supplied by the ground's owner (ROAD), with no extra G-buffer.
 *
 * `glsl` must define `vec2 soraRealGroundSlope(vec3 world, float footprint, float gloss)`: the world-XZ height gradient
 * of the wet film at a world position (aggregate grain, ruts, ripples, rain rings), filtered to `footprint` metres per
 * pixel, for a receiver of this gloss (1 - its HDR alpha: standing water pools, a film follows the asphalt). Its
 * uniforms (time, rain, wetness ...) are passed by reference and bound into the reflection shader. For receivers whose
 * depth normal points up (y > .7) the pipeline bends the ray normal to `normalize(vec3(-s.x, 1, -s.y))`.
 *
 * Register before the race's first frame (the reflection program compiles in `prepare`); a later registration
 * recompiles once.
 */
export interface GroundSlope { glsl: string; uniforms: Record<string, THREE.IUniform> ; version: number }

const FLAT = 'vec2 soraRealGroundSlope(vec3 world, float footprint, float gloss) { return vec2(0.0); }\nfloat soraRealGroundMissRoughness(float gloss) { return 0.0; }';
const slope: GroundSlope = { glsl: FLAT, uniforms: {}, version: 0 };

export function setRealGroundSlope(glsl: string, uniforms: Record<string, THREE.IUniform> = {}): void {
  if (!/vec2\s+soraRealGroundSlope\s*\(\s*vec3\s+\w+\s*,\s*float\s+\w+\s*,\s*float\s+\w+\s*\)/.test(glsl)) {
    throw new Error('setRealGroundSlope: glsl must define vec2 soraRealGroundSlope(vec3 world, float footprint, float gloss)');
  }
  slope.glsl = glsl; slope.uniforms = uniforms; slope.version++;
}

/**
 * The quality ladder's rung for the ground (scale.ts): a rung with `pockets: false` drops the soaked film's pockets
 * (road-glsl.ts soraRealPocketRung) from the materials and the reflection rays alike. Per frame, allocating nothing.
 */
export function setRealGroundRung(rung: { readonly pockets?: false }): void {
  const uniform = slope.uniforms.soraRealPocketRung;
  if (uniform) uniform.value = rung.pockets === false ? 0 : 1;
}

/**
 * The soaked film's long columns in the reflection composite (x gain, y soft ceiling in scene-linear luminance), set by
 * ROAD's options; 0 gain draws none. Its GLSL must also define `float soraRealGroundMissRoughness(float gloss)`: the
 * least roughness a missed ray's environment lookup takes for a receiver of this gloss (the lit street, blurred).
 */
export const realSoakedTail: THREE.IUniform<THREE.Vector2> = { value: new THREE.Vector2(2, .5) };

/** The registered ground slope (flat until ROAD registers). */
export function realGroundSlope(): Readonly<GroundSlope> { return slope; }
