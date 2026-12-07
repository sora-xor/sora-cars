import * as THREE from 'three';

/**
 * The real picture's wet ground (round 26, ROAD): the GLSL shared by the ground materials and by PIPELINE's
 * reflection pass, so the reflections break up exactly where the lit surface does.
 *
 * Every field is anchored to world (or road) metres, analytic where it can be and filtered by the pixel's footprint
 * (metres per pixel), so nothing crawls or boils at 250 km/h: a band that a pixel cannot resolve fades out and its
 * slope variance goes into roughness instead.
 *
 * - `soraRealRippleSlope(xz, footprint)`: rain rings on standing water (two layers, world-anchored, density by rain).
 * - `soraRealUndulationSlope(xz, footprint)`: the asphalt's shallow undulations that a water film follows.
 * - `soraRealWaterSlope(rings, xz, footprint, gloss)` / `soraRealGroundSlope(world, footprint, gloss)`: the slope a
 *   wet surface gives its reflections, from the world position, the footprint and the gloss alone (the HDR alpha's
 *   1 - a). The asphalt and the covers shade with this very function and their own gloss, so PIPELINE's reflection
 *   pass, calling it with the gloss it reads back, bends its rays exactly as the shading does: standing water (gloss
 *   over .91, perceptual roughness .05-.09) takes the rings; a film (roughness .10-.45) follows the undulations and
 *   takes a fifth of the rings; dry ground (gloss under .45) and the rails (gloss .41 at most) take nothing. Only
 *   road-coordinate relief (wheel-track ruts, the gutter's flow, flag tilts) stays the material's own.
 *
 * Uniforms (share `realGroundUniforms` into any program that includes the GLSL): soraRealTime (s), soraRealRain
 * (0-1 rain falling), soraRealWet (0-1 road wetness), soraRealRippleGain (0-1+, the option).
 */
export const realGroundUniforms = {
  soraRealTime: { value: 0 },
  soraRealRain: { value: 0 },
  soraRealWet: { value: 0 },
  soraRealRippleGain: { value: 1 },
  soraRealPuddleGain: { value: 1 },
};

/** Shares the ground uniforms with a program (call from its onBeforeCompile). */
export function shareRealGroundUniforms(shader: { uniforms: Record<string, THREE.IUniform> }): void {
  Object.assign(shader.uniforms, realGroundUniforms);
}

export const REAL_GROUND_GLSL = /* glsl */ `
uniform float soraRealTime;
uniform float soraRealRain;
uniform float soraRealWet;
uniform float soraRealRippleGain;
uniform float soraRealPuddleGain;

float soraRGHash(vec2 p) {
  vec3 h = fract(vec3(p.xyx) * .1031);
  h += dot(h, h.yzx + 33.33);
  return fract((h.x + h.y) * h.z);
}

float soraRGNoise(vec2 p) {
  vec2 i = floor(p), f = p - i;
  vec2 u = f * f * (3. - 2. * f);
  return mix(mix(soraRGHash(i), soraRGHash(i + vec2(1., 0.)), u.x),
    mix(soraRGHash(i + vec2(0., 1.)), soraRGHash(i + vec2(1.)), u.x), u.y);
}

/** Gradient of cubic value noise in lattice units (continuous across cells). */
vec2 soraRGNoiseGradient(vec2 p) {
  vec2 i = floor(p), f = p - i;
  vec2 u = f * f * (3. - 2. * f), du = 6. * f * (1. - f);
  float a = soraRGHash(i), b = soraRGHash(i + vec2(1., 0.)), c = soraRGHash(i + vec2(0., 1.)), d = soraRGHash(i + vec2(1.));
  return vec2(mix(b - a, d - c, u.y), mix(c - a, d - b, u.x)) * du;
}

/** 1 where a band of this wavelength (m) is resolved by the footprint (m per pixel), 0 where it would alias. */
float soraRGKeep(float footprint, float wavelength) { return 1. - smoothstep(.18, .45, footprint / wavelength); }

/**
 * One layer of rain rings: a drop per cell per period, at a random place and time; the ring stays inside its cell,
 * so no neighbour search. Returns the height gradient (dh/dx, dh/dz) in metres per metre.
 */
vec2 soraRGRingLayer(vec2 p, float cell, float seed, float speed, float amplitude, float density) {
  vec2 q = p / cell, id = floor(q), f = q - id;
  float h0 = soraRGHash(id + seed);
  float life = fract(soraRealTime * speed + h0);
  // Each period a cell fires or rests; the share that fires follows the rain.
  float fires = step(soraRGHash(id + seed + floor(soraRealTime * speed + h0) * 7.31), density);
  vec2 centre = .32 + .36 * vec2(soraRGHash(id + seed + 5.17), soraRGHash(id + seed + 11.3));
  vec2 d = (f - centre) * cell;
  float r = length(d);
  float radius = life * .3 * cell, width = cell * (.035 + .05 * life);
  float x = (r - radius) / width;
  // The splash takes a moment to open (no ring at full height on its first frame), then decays.
  float fade = smoothstep(0., .08, life) * (1. - life) * (1. - life) * fires;
  // Height bump exp(-x^2) moving outward, and a trailing trough: d/dr of A * x * exp(-x^2) form.
  float dh = amplitude * fade * (1. - 2. * x * x) * exp(-x * x) / width;
  return r > 1e-5 ? d / r * dh : vec2(0.);
}

/** Rain rings on standing water (two scales), faded where the pixel cannot resolve them. .z: unresolved share. */
vec3 soraRealRipples(vec2 xz, float footprint) {
  float rain = soraRealRain, gain = soraRealRippleGain;
  if (rain <= 0. || gain <= 0.) return vec3(0.);
  float nearKeep = soraRGKeep(footprint, .045), farKeep = soraRGKeep(footprint, .11);
  vec2 slope = vec2(0.);
  // Drops per cell from none (a drizzle's first drops) to most cells in a downpour; the option scales their height.
  if (nearKeep > 0.) slope += nearKeep * soraRGRingLayer(xz, .42, 3.7, 1.15, .0025 * gain, rain * (.55 + .35 * rain));
  if (farKeep > 0.) slope += farKeep * soraRGRingLayer(xz + vec2(.21, .13), .9, 17.3, .8, .0055 * gain, rain * (.45 + .3 * rain));
  return vec3(slope, gain * rain * (1. - .5 * (nearKeep + farKeep)));
}

/** The asphalt's shallow, stationary undulations (2-15 mm over 0.2-1.6 m) that a water film follows. */
vec2 soraRealUndulationSlope(vec2 xz, float footprint) {
  vec2 g = vec2(0.);
  float fine = soraRGKeep(footprint, .22), mid = soraRGKeep(footprint, .7), broad = soraRGKeep(footprint, 1.7);
  if (fine > 0.) g += soraRGNoiseGradient(xz / .22 + vec2(13.1, 7.7)) * (.0022 / .22) * fine;
  if (mid > 0.) g += soraRGNoiseGradient(xz / .7 + vec2(37.3, -19.7)) * (.007 / .7) * mid;
  if (broad > 0.) g += soraRGNoiseGradient(xz / 1.7 + vec2(-51.6, 23.1)) * (.014 / 1.7) * broad;
  return g;
}

/** The world-anchored basin field (0-1, low ground high) that standing water fills; metres-scale, stationary. */
float soraRealBasin(vec2 xz) {
  return .55 * soraRGNoise(xz / 5.5) + .3 * soraRGNoise(xz / 1.9 + 7.3) + .15 * soraRGNoise(xz / .6 - 4.1);
}

/** The water level the basin field is filled to (lower: more standing water), from wetness, rain and the option. */
float soraRealWaterLevel() {
  // A soaked road in rain stands in water over about a quarter of its low ground (wheel tracks, basins, the gutter);
  // a damp one (wetness under about .6) nowhere.
  return mix(1.2, .46, smoothstep(.45, 1., soraRealWet)) - .06 * soraRealRain + .45 * (1. - soraRealPuddleGain);
}

/**
 * The slope a wet surface gives its reflections (world XZ), from its rings (soraRealRipples at the same place and
 * footprint) and its gloss (1 - perceptual roughness, times the metal's share); see the header.
 */
vec2 soraRealWaterSlope(vec3 rings, vec2 xz, float footprint, float gloss) {
  if (gloss < .45) return vec2(0.);
  float pooled = smoothstep(.9, .91, gloss), film = smoothstep(.45, .7, gloss) * (1. - pooled);
  return rings.xy * (pooled + .2 * film) + (film > 0. ? soraRealUndulationSlope(xz, footprint) * film : vec2(0.));
}

/** PIPELINE's form: the slope at a world position, its footprint (metres per pixel) and the gloss read back. */
vec2 soraRealGroundSlope(vec3 world, float footprint, float gloss) {
  if (gloss < .45) return vec2(0.);
  return soraRealWaterSlope(soraRealRipples(world.xz, footprint), world.xz, footprint, gloss);
}

/**
 * The older two-argument form (real/ground-detail.ts's contract), kept until PIPELINE's pass calls the three-argument
 * form with the gloss it reads: without the gloss it can only estimate the standing water from the basin field, which
 * is not the material's mask (the material adds wheel tracks, the gutter and the crown).
 */
vec2 soraRealGroundSlope(vec3 world, float footprint) {
  float level = soraRealWaterLevel();
  // The material's low-ground score without its wheel tracks and gutter (their average share).
  float pooled = smoothstep(level, level + .035, .62 * soraRealBasin(world.xz) + .08);
  float film = smoothstep(.28, .7, soraRealWet);
  return soraRealGroundSlope(world, footprint, mix(mix(.2, .8, film), .95, pooled));
}
`;
