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

/** ROAD's setting for the soaked columns (gain, ceiling); `realSoakedTail` is what the composite draws. */
export const realSoakedTailSetting = new THREE.Vector2(2, .5);

/**
 * Called by the pass each frame (review, round 27): the columns only while the stretch pyramid is redrawn. With the
 * pipeline's `stretch` 0 the pyramid is not drawn and its longest level holds an old frame's light (a frozen column).
 */
export function updateRealSoakedTail(stretchDrawn: boolean): void {
  realSoakedTail.value.set(stretchDrawn ? realSoakedTailSetting.x : 0, realSoakedTailSetting.y);
}

/**
 * The water bands by gloss (1 - perceptual roughness, times the metal's share), shared by the GLSL (road-glsl.ts's
 * water slope and miss rule, pipeline-glsl.ts's soaked columns) and these CPU mirrors, so the bands are one set of
 * numbers: a film from .45 (full at .7), the soaked film's pockets from .895 (full at .905), standing water from .97
 * (full at .975, where the soaked band ends).
 */
export const WATER_BANDS = { filmFrom: .45, filmFull: .7, soakedFrom: .895, soakedFull: .905, pooledFrom: .97, pooledFull: .975 } as const;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Standing water's share at a gloss. */
export function pooledShare(gloss: number): number { return smooth(WATER_BANDS.pooledFrom, WATER_BANDS.pooledFull, gloss); }
/** The soaked film's (pockets') share at a gloss: none on standing water. */
export function soakedShare(gloss: number): number { return smooth(WATER_BANDS.soakedFrom, WATER_BANDS.soakedFull, gloss) * (1 - pooledShare(gloss)); }
/** The least roughness a soaked receiver's missed ray reads the environment at (`missRough` on the soaked band only). */
export function missRoughness(gloss: number, missRough: number): number { return missRough * soakedShare(gloss); }
/** The soaked column a reflected luminance adds (before the composite's reflections x gloss): softly capped at gain x ceiling. */
export function soakedColumn(gloss: number, luminance: number, gain: number, ceiling: number): number {
  return gain * soakedShare(gloss) * luminance / (1 + luminance / ceiling);
}
/** A GLSL float literal of a band edge. */
export function bandGlsl(value: number): string { return Number.isInteger(value) ? `${value}.0` : String(value); }

/** The registered ground slope (flat until ROAD registers). */
export function realGroundSlope(): Readonly<GroundSlope> { return slope; }
