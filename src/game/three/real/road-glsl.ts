import * as THREE from 'three';
import { pavingUniforms } from '../paving-joints';

/**
 * The real picture's wet ground (round 26, ROAD): the GLSL shared by the ground materials and by PIPELINE's
 * reflection pass, so the reflections break up exactly where the lit surface does.
 *
 * Every field is anchored to world (or road) metres, analytic where it can be and filtered by the pixel's footprint
 * (metres per pixel): a band that a pixel cannot resolve fades out and its slope variance goes into roughness instead.
 * In motion each band's filter is also anisotropic: the pixel's footprint plus the camera's travel over one 60 Hz
 * frame (1.16 m at 250 km/h) along the direction of motion, applied analytically to the band's one read (no extra
 * samples): a band whose wavelength is under the travel fades along that axis (rather than being sampled afresh each
 * frame, which boils) and keeps across it the share a shutter would leave. Standing, nothing changes.
 *
 * - `soraRealRipples(xz, footprint)`: rain rings on standing water (three layers, world-anchored, density by rain);
 *   `soraRealRipples(xz, footprint, fx, fz, crest)`: filtered by the pixel's two footprint vectors, with the ridges' share.
 * - `soraRealUndulationSlope(xz, footprint)`: the asphalt's shallow undulations that a water film follows, averaged along
 *   the frame's travel; `soraRealUndulationSlope(xz, footprint, travel)` with vec2(0.): the film as it stands.
 * - `soraRealWaterSlope(rings, xz, footprint, gloss)` / `soraRealGroundSlope(world, footprint, gloss)`: the slope a
 *   wet surface gives its reflections, from the world position, the footprint and the gloss alone (the HDR alpha's
 *   1 - a). The asphalt and the covers shade with this very function and their own gloss, so PIPELINE's reflection
 *   pass, calling it with the gloss it reads back, bends its rays exactly as the shading does: standing water (gloss
 *   over .93, perceptual roughness .045-.07) takes the rain rings; a film (roughness .08-.45) follows the aggregate's grain and
 *   the long undulations (nothing between: see soraRealUndulationSlope) and takes the rings at .35;
 *   dry ground (gloss under .45) and the rails (gloss .41 at most) take nothing. Only road-coordinate relief
 *   (wheel-track ruts, the gutter's flow, flag tilts) stays the material's own.
 * - `soraRGNoiseTex(p, footprint)`: the baked, mip-filtered value noise and its gradient (`soraRealNoise`).
 *
 * Uniforms (share `realGroundUniforms` into any program that includes the GLSL): soraRealTime (s), soraRealRain
 * (0-1 rain falling), soraRealWet (0-1 road wetness), soraRealRippleGain (0-1+, the option), soraRealTravel (the
 * camera's travel per simulation tick: the paving joints' own uniform, which world.ts sets each frame), soraRealMotion
 * (the option: 0 ignores the travel, for A/B).
 */
/** Lattice cells per side of the noise texture, and its texels per cell. */
const NOISE_CELLS = 32, NOISE_TEXELS = 8;

/**
 * The ground's value noise baked once (perf: a texture fetch in place of four hashes per octave, filtered by its mips):
 * 32 x 32 lattice cells, tiling, 8 texels a cell. R: cubic value noise; GB: its gradient in lattice units (g / 3 + .5);
 * A: a second, independent value noise. Texel centres sit at (k + .5) / 8 lattice units, as `soraRGNoiseTex` reads them.
 */
export function createRealNoiseTexture(): THREE.DataTexture {
  const size = NOISE_CELLS * NOISE_TEXELS, data = new Uint8Array(size * size * 4);
  let seed = 0x5eed1986;
  const random = () => { seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0; return ((seed >>> 0) % 65536) / 65535; };
  const a = Float32Array.from({ length: NOISE_CELLS * NOISE_CELLS }, random);
  const b = Float32Array.from({ length: NOISE_CELLS * NOISE_CELLS }, random);
  const at = (lattice: Float32Array, x: number, y: number) => lattice[((y & (NOISE_CELLS - 1)) * NOISE_CELLS) + (x & (NOISE_CELLS - 1))]!;
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let ty = 0; ty < size; ty++) for (let tx = 0; tx < size; tx++) {
    const px = (tx + .5) / NOISE_TEXELS, py = (ty + .5) / NOISE_TEXELS, ix = Math.floor(px), iy = Math.floor(py);
    const fx = px - ix, fy = py - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const dux = 6 * fx * (1 - fx), duy = 6 * fy * (1 - fy);
    const sample = (lattice: Float32Array) => {
      const p00 = at(lattice, ix, iy), p10 = at(lattice, ix + 1, iy), p01 = at(lattice, ix, iy + 1), p11 = at(lattice, ix + 1, iy + 1);
      return [p00 + (p10 - p00) * ux + (p01 - p00 + (p11 - p01 - p10 + p00) * ux) * uy,
        ((p10 - p00) + (p11 - p01 - p10 + p00) * uy) * dux, ((p01 - p00) + (p11 - p01 - p10 + p00) * ux) * duy] as const;
    };
    const [value, gx, gy] = sample(a), [second] = sample(b), i = (ty * size + tx) * 4;
    data[i] = byte(value); data[i + 1] = byte(gx / 3 + .5); data[i + 2] = byte(gy / 3 + .5); data[i + 3] = byte(second);
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.name = 'Real ground noise';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true; texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export const realGroundUniforms = {
  /** Baked on first real use (realGroundNoise): the pixel and clean pictures never pay for it. */
  soraRealNoise: { value: null as THREE.DataTexture | null },
  soraRealTime: { value: 0 },
  soraRealRain: { value: 0 },
  soraRealWet: { value: 0 },
  soraRealRippleGain: { value: 1 },
  soraRealPuddleGain: { value: 1 },
  soraRealFineGain: { value: 1 },
  soraRealDenseGain: { value: 1 },
  /** The camera's travel over the ground per 30 Hz simulation tick (m, world XZ): the very uniform world.ts sets. */
  soraRealTravel: pavingUniforms.soraPavingTravel,
  soraRealMotion: { value: 1 },
};

/** The baked ground noise, made on its first use (a real program's compile or the road's registration). */
export function realGroundNoise(): THREE.DataTexture {
  return realGroundUniforms.soraRealNoise.value ??= createRealNoiseTexture();
}

/** Shares the ground uniforms with a program (call from its onBeforeCompile); bakes the noise on first use. */
export function shareRealGroundUniforms(shader: { uniforms: Record<string, THREE.IUniform> }): void {
  realGroundNoise();
  Object.assign(shader.uniforms, realGroundUniforms);
}

export const REAL_GROUND_GLSL = /* glsl */ `
uniform sampler2D soraRealNoise;
uniform float soraRealTime;
uniform float soraRealRain;
uniform float soraRealWet;
uniform float soraRealRippleGain;
uniform float soraRealPuddleGain;
uniform float soraRealFineGain;
uniform float soraRealDenseGain;
uniform vec2 soraRealTravel;
uniform float soraRealMotion;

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

/**
 * The baked noise at p (lattice units) for a pixel footprint (lattice units), mip-filtered: x the value noise, yz its
 * gradient (lattice units), w a second value noise. Explicit level: safe in any control flow, and the same in the
 * material and in PIPELINE's reflection pass for the same footprint.
 */
vec4 soraRGNoiseTex(vec2 p, float footprint) {
  vec4 t = textureLod(soraRealNoise, p * ${(1 / NOISE_CELLS).toFixed(5)}, log2(max(footprint * ${NOISE_TEXELS}., 1.)));
  return vec4(t.x, t.yz * 3. - 1.5, t.w);
}

/** 1 where a band of this wavelength (m) is resolved by the footprint (m per pixel), 0 where it would alias. */
float soraRGKeep(float footprint, float wavelength) { return 1. - smoothstep(.18, .45, footprint / wavelength); }

/** The camera's travel over the ground in one 60 Hz frame (m, world XZ); zero standing (and with the option at 0). */
vec2 soraRGTravel() { return soraRealTravel * (.5 * soraRealMotion); }

/**
 * soraRGNoiseTex for a pixel the camera carries along (p, footprint and travel in lattice units, a lattice cell the
 * band's wavelength): the same one read, its filter widened analytically by the frame's travel along the direction of
 * motion. The gradient's component along the travel fades as the travel nears a wavelength (soraRGKeep: the band
 * moves too far within a frame to show); across it, the band keeps what averaging it over the travel leaves of its
 * spread (about the square root of a wavelength over the travel), as do the values. Where the travel is under the
 * footprint (always, standing) soraRGNoiseTex exactly. (Round 26 first sampled along the travel with textureGrad and
 * 16 anisotropic taps: 1.6-1.8 ms a frame at speed, paired, p10.)
 */
vec4 soraRGNoiseMoving(vec2 p, float footprint, vec2 travel) {
  vec4 n = soraRGNoiseTex(p, footprint);
  float t = length(travel);
  if (t <= footprint) return n;
  vec2 a = travel / t, along = a * dot(a, n.yz);
  float across = min(1., sqrt(.45 / t));
  return vec4(mix(.5, n.x, across), along * soraRGKeep(t, 1.) + (n.yz - along) * across, mix(.5, n.w, across));
}

/**
 * One layer of rain rings: a drop per cell per period, at a random place (margin to 1 - margin of the cell) and time;
 * the ring (out to reach metres, its trough to 1.3 reach while it still shows) stays inside its cell, so no neighbour
 * search. fx, fz: the pixel's footprint in world XZ (one screen pixel across, one down). Returns the height gradient
 * (dh/dx, dh/dz) and, in .z, the crest's share of the pixel (0-1, by the ring's fade): where its ridge catches a lamp.
 */
vec3 soraRGRingLayer(vec2 p, float cell, float seed, float speed, float amplitude, float density, float reach, float margin, vec2 fx, vec2 fz) {
  vec2 q = p / cell, id = floor(q), f = q - id;
  float h0 = soraRGHash(id + seed);
  float life = fract(soraRealTime * speed + h0);
  // Each period a cell fires or rests; the share that fires follows the rain.
  float fires = step(soraRGHash(id + seed + floor(soraRealTime * speed + h0) * 7.31), density);
  vec2 centre = margin + (1. - 2. * margin) * vec2(soraRGHash(id + seed + 5.17), soraRGHash(id + seed + 11.3));
  vec2 d = (f - centre) * cell;
  float r = length(d);
  // Drops differ: each ring's reach between .55 and 1 of the layer's; a drop near its cell's edge splashes smaller.
  vec2 toEdge = min(centre, 1. - centre) * cell;
  reach = min(reach * (.55 + .45 * soraRGHash(id + seed + 23.9)), min(toEdge.x, toEdge.y) / 1.3);
  float radius = life * reach, width = reach * (.12 + .18 * life);
  // Filtered across the crest by the pixel's footprint along the radius (a box f wide adds f^2 / 6 to the profile's
  // w^2 and takes its slope down by (w / w')^3): on the grazing road a ring's arcs that run toward the eye stay sharp
  // and those that face it blur, as a ring seen low does; nothing finer than a pixel is left to alias.
  vec2 n = r > 1e-5 ? d / r : vec2(1., 0.);
  float along = dot(fx, n) * dot(fx, n) + dot(fz, n) * dot(fz, n);
  float wide = sqrt(width * width + along / 6.);
  float x = (r - radius) / wide;
  // The splash takes a moment to open (no ring at full height on its first frame), then decays.
  float fade = smoothstep(0., .08, life) * (1. - life) * (1. - life) * fires;
  // Height bump exp(-x^2) moving outward, and a trailing trough: d/dr of A * x * exp(-x^2) form.
  float crest = fade * exp(-x * x), dh = amplitude * crest * (1. - 2. * x * x) * width * width / (wide * wide * wide);
  // The ridge's share of the pixel: all of it on a ridge wider than the pixel, the ridge's width in the pixel's otherwise.
  return r > 1e-5 ? vec3(n * dh, crest * width / wide) : vec3(0.);
}

/**
 * Rain rings on standing water (three scales): each filtered by the pixel's own footprint (fx, fz: one screen pixel
 * across and one down, in world XZ; soraRGRingLayer), skipped where even its sharpest arcs are finer than the pixel,
 * and faded where the camera crosses them within a frame (a ring is world-anchored: in motion it would flicker from
 * place to place). .z: the unresolved share (the isotropic footprint's), which roughens the water. crest: the rings'
 * ridges' share of the pixel (0-1), the glints' (the asphalt's soraRealGlint: a ridge's slopes sweep through every
 * tilt, so some point of it mirrors each lamp).
 */
vec3 soraRealRipples(vec2 xz, float footprint, vec2 fx, vec2 fz, out float crest) {
  float rain = soraRealRain, gain = soraRealRippleGain;
  crest = 0.;
  if (rain <= 0. || gain <= 0.) return vec3(0.);
  float travel = length(soraRGTravel()), moving = max(footprint, travel), sharpest = min(length(fx), length(fz));
  float nearKeep = soraRGKeep(moving, .04), farKeep = soraRGKeep(moving, .07);
  float denseKeep = soraRGKeep(moving, .025) * soraRealDenseGain;
  float nearOn = soraRGKeep(max(sharpest, travel), .04), farOn = soraRGKeep(max(sharpest, travel), .07);
  float denseOn = soraRGKeep(max(sharpest, travel), .025) * soraRealDenseGain;
  vec3 layers = vec3(0.);
  // Rings to 4.5 and 7 cm (each drop its own size, anywhere in its cell), gone in about a third of a second, in at
  // most a third of the cells a period (none in a drizzle's first drops); the option scales their height.
  if (nearOn > 0.) layers += nearOn * soraRGRingLayer(xz, .5, 3.7, 2.7, .002 * gain, rain * (.15 + .18 * rain), .045, .15, fx, fz);
  if (farOn > 0.) layers += farOn * soraRGRingLayer(xz + vec2(.21, .13), .9, 17.3, 2.2, .0032 * gain, rain * (.12 + .15 * rain), .07, .15, fx, fz);
  // Heavy rain's many small drops (option dense): rings of 1.4-2.5 cm in 8 cm cells (each drop in its cell's middle
  // half), six in ten firing a period, each gone in .15 s (nine frames): the close road's points of light.
  if (denseOn > 0.) layers += denseOn * soraRGRingLayer(xz + vec2(.37, .71), .08, 29.3, 6.7, .0025 * gain, .6 * rain, .025, .25, fx, fz);
  crest = min(layers.z, 1.);
  return vec3(layers.xy, gain * rain * (1. - (nearKeep + farKeep + denseKeep) / (2. + soraRealDenseGain)));
}

/** Without the ridges' share. */
vec3 soraRealRipples(vec2 xz, float footprint, vec2 fx, vec2 fz) { float crest; return soraRealRipples(xz, footprint, fx, fz, crest); }

/** The isotropic form (PIPELINE's reflection rays, NATURE's water): the footprint the same across and down. */
vec3 soraRealRipples(vec2 xz, float footprint) { return soraRealRipples(xz, footprint, vec2(footprint, 0.), vec2(0., footprint)); }

/** A speck-scale band kept to two pixels a wavelength (its mips filter it; past that it is roughness). */
float soraRGSpeck(float footprint, float wavelength) { return 1. - smoothstep(.3, .55, footprint / wavelength); }

/**
 * What a water film follows (stationary): the aggregate's grain (1-2 mm over 1.6 and 2.5 cm, the two lattices turned
 * 37 degrees apart so neither shows), the film's fine break-up at the pixel's own scale, and a slow wander (4 and
 * 10 mm over 0.7 and 1.7 m, slopes about half a percent: it bends whole streaks, never folds them).
 *
 * The fine band (option fine): two octaves of the noise either side of three footprints, their wavelengths powers of
 * two from 4 cm cross-faded like mip levels (each world-anchored, so stationary), at a fixed slope of 1.6%: every lamp
 * column and tail-lamp track breaks into a stack of short dashes with dark gaps, a few pixels tall at any distance
 * (finer toward the horizon, a tyre's width at 10 m). No band is fixed at the 10-20 cm cell scale, so close up there
 * is nothing to fold a reflection into a net of loops. Each band fades by the footprint, and in motion along the
 * travel too (m, world XZ; soraRGNoiseMoving): the two-argument form below passes the frame's (the ground's own, and
 * PIPELINE's rays), so in motion the dashes smooth into the column instead of boiling; vec2(0.) gives the
 * world-anchored film as it stands, for a caller that filters the motion its own way.
 */
vec2 soraRealUndulationSlope(vec2 xz, float footprint, vec2 travel) {
  vec2 g = vec2(0.);
  float grain = soraRGSpeck(footprint, .025), grit = soraRGSpeck(footprint, .016);
  float mid = soraRGKeep(footprint, .7), broad = soraRGKeep(footprint, 1.7);
  float fineLod = log2(max(footprint * 3., .04) / .04), fineK = floor(fineLod), fineT = fineLod - fineK;
  // Up to 2.56 m wavelengths (half a kilometre off); past that the far road is roughness.
  float fine = .016 * soraRealFineGain * (1. - smoothstep(5., 6., fineLod));
  if (fine > 0.) {
    float l0 = .04 * exp2(fineK), l1 = 2. * l0;
    g += fine * (1. - fineT) * soraRGNoiseMoving(xz / l0 + vec2(17.3, -9.1) * fineK, footprint / l0, travel / l0).yz;
    g += fine * fineT * soraRGNoiseMoving(xz / l1 + vec2(17.3, -9.1) * (fineK + 1.), footprint / l1, travel / l1).yz;
  }
  if (grain > 0.) g += soraRGNoiseMoving(xz / .025 + vec2(-7.9, 3.3), footprint / .025, travel / .025).yz * (.0016 / .025) * grain;
  if (grit > 0.) {
    // Sampled in a frame turned 37 degrees; its gradient turned back.
    mat2 turn = mat2(.799, .602, -.602, .799);
    g += transpose(turn) * soraRGNoiseMoving(turn * xz / .016 + vec2(21.4, -11.6), footprint / .016, turn * travel / .016).yz * (.0009 / .016) * grit;
  }
  if (mid > 0.) g += soraRGNoiseMoving(xz / .7 + vec2(37.3, -19.7), footprint / .7, travel / .7).yz * (.004 / .7) * mid;
  if (broad > 0.) g += soraRGNoiseMoving(xz / 1.7 + vec2(-51.6, 23.1), footprint / 1.7, travel / 1.7).yz * (.01 / 1.7) * broad;
  return g;
}

/** The film's slope as the ground shows it this frame: averaged along the camera's travel over the frame. */
vec2 soraRealUndulationSlope(vec2 xz, float footprint) { return soraRealUndulationSlope(xz, footprint, soraRGTravel()); }

/** The world-anchored basin field (0-1, low ground high) that standing water fills; metres-scale, stationary. */
float soraRealBasin(vec2 xz, float footprint) {
  return .55 * soraRGNoiseTex(xz / 5.5, footprint / 5.5).x + .3 * soraRGNoiseTex(xz / 1.9 + 7.3, footprint / 1.9).w
    + .15 * soraRGNoiseTex(xz / .6 - 4.1, footprint / .6).x;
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
  float pooled = smoothstep(.92, .93, gloss), film = smoothstep(.45, .7, gloss) * (1. - pooled);
  return rings.xy * (pooled + .35 * film) + (film > 0. ? soraRealUndulationSlope(xz, footprint) * film : vec2(0.));
}

/** PIPELINE's form: the slope at a world position, its footprint (metres per pixel) and the gloss read back. */
vec2 soraRealGroundSlope(vec3 world, float footprint, float gloss) {
  if (gloss < .45) return vec2(0.);
  return soraRealWaterSlope(gloss > .55 ? soraRealRipples(world.xz, footprint) : vec3(0.), world.xz, footprint, gloss);
}

/**
 * The older two-argument form (real/ground-detail.ts's contract), kept until PIPELINE's pass calls the three-argument
 * form with the gloss it reads: without the gloss it can only estimate the standing water from the basin field, which
 * is not the material's mask (the material adds wheel tracks, the gutter and the crown).
 */
vec2 soraRealGroundSlope(vec3 world, float footprint) {
  float level = soraRealWaterLevel();
  // The material's low-ground score without its wheel tracks and gutter (their average share).
  float pooled = smoothstep(level, level + .035, .62 * soraRealBasin(world.xz, footprint) + .08);
  float film = smoothstep(.28, .7, soraRealWet);
  return soraRealGroundSlope(world, footprint, mix(mix(.2, .8, film), .95, pooled));
}
`;
