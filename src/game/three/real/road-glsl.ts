import * as THREE from 'three';
import { TICK_SECONDS } from '../../race-clock';
import { pavingUniforms } from '../paving-joints';
import { bandGlsl as b, WATER_BANDS as W } from './ground-detail';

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
 *   over .97, perceptual roughness .012-.024) takes the rain rings; a film (roughness .03-.45) follows the aggregate's grain and
 *   the long undulations (nothing between: see soraRealUndulationSlope) and takes the rings at .35; a soaked film
 *   (gloss .9-.97, round 27) also takes the pockets between the stones (soraRealPockets) and the rings at .5 more;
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
 * The soaked film's pockets (soraRealPockets): the finest cell (m, the aggregate's gaps close up), each pocket's tilt
 * (the most a pocket leans, a slope) and its dish (the slope's change from its centre to its rim, per cell).
 */
export const POCKET_CELL = '.025', POCKET_TILT = .048, POCKET_DISH = .056;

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
  /** Shared by the street lights and the full-resolution wet surface. */
  soraOnsen: { value: 0 },
  soraRealRippleGain: { value: 1 },
  soraRealPuddleGain: { value: 1 },
  soraRealFineGain: { value: 1 },
  soraRealDenseGain: { value: 1 },
  /** The soaked film's pockets (option pockets: 0 flat, 1 authored). */
  soraRealPocketGain: { value: 1 },
  /** The pockets' steep tail (option pocketTail): the share of cells tilted far, the stone tops' wet faces. */
  soraRealPocketTail: { value: 4 },
  /** The quality ladder's say (ground-detail.ts setRealGroundRung): 0 on the rungs that drop the pockets. */
  soraRealPocketRung: { value: 1 },
  /** A soaked film's missed reflection rays read the environment at least this rough (option missRough). */
  soraRealMissRough: { value: .15 },
  /** The camera's travel over the ground per 30 Hz simulation tick (m, world XZ): the very uniform world.ts sets. */
  soraRealTravel: pavingUniforms.soraPavingTravel,
  soraRealMotion: { value: 1 },
};

/** Rain and spray measure the final camera velocity in m/s. The ground
 * shaders use the horizontal displacement over one simulation tick. */
export function setRealGroundTravel(velocity: THREE.Vector3): void {
  realGroundUniforms.soraRealTravel.value.set(velocity.x * TICK_SECONDS, velocity.z * TICK_SECONDS);
}

/** The baked ground noise, made on its first use (a real program's compile or the road's registration). */
export function realGroundNoise(): THREE.DataTexture {
  return realGroundUniforms.soraRealNoise.value ??= createRealNoiseTexture();
}

/** Shares the ground uniforms with a program (call from its onBeforeCompile); bakes the noise on first use. */
export function shareRealGroundUniforms(shader: { uniforms: Record<string, THREE.IUniform> }): void {
  realGroundNoise();
  Object.assign(shader.uniforms, realGroundUniforms);
}

/** The same mip chain as the ground material. The reflection composite
 * reuses the red channel to resolve the aggregate at display resolution. */
export const roadAggregate = { value: null as THREE.DataTexture | null };
export const wetDetail = { value: 0 };

export const RAIN_SURFACE_GLSL = /* glsl */ `
uniform sampler2D soraRealNoise;
uniform float soraRealTime;
uniform float soraRealRain;
uniform float soraRealWet;
uniform float soraOnsen;
uniform float soraRealRippleGain;
uniform float soraRealPuddleGain;
uniform float soraRealFineGain;
uniform float soraRealDenseGain;
uniform float soraRealPocketGain;
uniform float soraRealPocketTail;
uniform float soraRealPocketRung;
uniform float soraRealMissRough;
uniform vec2 soraRealTravel;
uniform float soraRealMotion;

float soraRGHash(vec2 p) {
  vec3 h = fract(vec3(p.xyx) * .1031);
  h += dot(h, h.yzx + 33.33);
  return fract((h.x + h.y) * h.z);
}

/** Two independent hashes of a point in one (the pockets' cells: their jitter, their tilt). */
vec2 soraRGHash2(vec2 p) {
  vec3 h = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
  h += dot(h, h.yzx + 33.33);
  return fract((h.xx + h.yz) * h.zy);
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

// Exposure for glints on the water. Use one footprint for the underlying
// stone, the reflected street and the moving lamps. A shorter one (.29)
// left single glints blinking behind a braking car; a longer one (.62)
// smoothed the wet stones away at racing speed.
vec2 soraWetSweep() { return .45 * soraRGTravel(); }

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

/** Shallow ridges resolved by the reflected lights and by low spray.
 * Average the two halves of the exposure along the ground. Each tap
 * covers part of the sweep, leaving more contrast across it than along it.
 * On a stationary shot this reduces to the original single read. */
vec2 soraWetRidge(vec2 xz, float foot) {
  mat2 turn = mat2(.8,.6,-.6,.8);
  vec2 centre = turn * xz / .133 + 7.1;
  vec2 travel = turn * soraWetSweep();
  float span = length(travel);
  float split = smoothstep(.5, 1.5, span / max(foot, .012));
  vec2 offset = travel * (split * .25 / .133);
  float width = max(foot / .16, span * .5 / .133);
  vec2 ridge = soraRGNoiseTex(centre - offset, width).xw;
  if (split > 0.) ridge = .5 * (ridge + soraRGNoiseTex(centre + offset, width).xw);
  return ridge;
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
#ifdef SORA_RIPPLE_RIMS
  // The front and returning wave catch opposing sides of the street.
  // Integrate both over the projected pixel. Use the *same* drop, radius
  // and lifetime as the normal used in the material and the ray marcher.
  float rim = .003 + reach * .026;
  float blur = sqrt(rim * rim + along / 6.);
  float u = (r - radius) / blur, v = (r - radius * .58) / blur;
  float light = exp(-u*u) + .57 * exp(-v*v) * smoothstep(.19,.48,life);
  float fade = smoothstep(.04,.25,life) * (1. - smoothstep(.49,.99,life));
  return vec3(n, 1.) * light * fade * fires * rim / blur;
#else
  float wide = sqrt(width * width + along / 6.);
  float x = (r - radius) / wide;
  // The splash takes a moment to open (no ring at full height on its first frame), then decays.
  float fade = smoothstep(0., .08, life) * (1. - life) * (1. - life) * fires;
  // Height bump exp(-x^2) moving outward, and a trailing trough: d/dr of A * x * exp(-x^2) form.
  float crest = fade * exp(-x * x), dh = amplitude * crest * (1. - 2. * x * x) * width * width / (wide * wide * wide);
  // The ridge's share of the pixel: all of it on a ridge wider than the pixel, the ridge's width in the pixel's otherwise.
  return r > 1e-5 ? vec3(n * dh, crest * width / wide) : vec3(0.);
#endif
}

/**
 * Rain rings on standing water (three scales): each filtered by the pixel's own footprint (fx, fz: one screen pixel
 * across and one down, in world XZ; soraRGRingLayer), skipped where even its sharpest arcs are finer than the pixel.
 * A ring is world-anchored: in motion it slides with the road like its cracks and paint, so it is kept whole until the
 * frame's travel is some four and a half times its size and gone at eleven (round 26 faded it from one and a half
 * times: no ring was left on the road above about 50 km/h). At the target's 63 km/h the near rings stay whole. .z: the unresolved share (the isotropic footprint's), which roughens the water. crest: the
 * rings' ridges' share of the pixel (0-1), the glints' (the asphalt's soraRealGlint: a ridge's slopes sweep through
 * every tilt, so some point of it mirrors each lamp).
 */
vec3 soraRealRipples(vec2 xz, float footprint, vec2 fx, vec2 fz, out float crest) {
  float rain = soraRealRain, gain = soraRealRippleGain;
  crest = 0.;
  if (rain <= 0. || gain <= 0.) return vec3(0.);
  float slide = .04 * length(soraRGTravel()), moving = max(footprint, slide), sharpest = min(length(fx), length(fz));
  float nearKeep = soraRGKeep(moving, .065), farKeep = soraRGKeep(moving, .11);
  float denseKeep = soraRGKeep(moving, .025) * soraRealDenseGain;
  float nearOn = soraRGKeep(max(sharpest, slide), .065), farOn = soraRGKeep(max(sharpest, slide), .11);
  float denseOn = soraRGKeep(max(sharpest, slide), .025) * soraRealDenseGain;
  vec3 layers = vec3(0.);
  // Rings to 7.5 and 12 cm (each drop its own size, anywhere in its cell), gone in about a third of a second, in at
  // most a third of the cells a period (none in a drizzle's first drops); the option scales their height.
  if (nearOn > 0.) layers += nearOn * soraRGRingLayer(xz, .7, 3.7, 2.7, .0033 * gain, rain * (.15 + .18 * rain), .075, .15, fx, fz);
  if (farOn > 0.) layers += farOn * soraRGRingLayer(xz + vec2(.21, .13), 1.1, 17.3, 2.2, .0055 * gain, rain * (.12 + .15 * rain), .12, .15, fx, fz);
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
`;

export const REAL_GROUND_GLSL = RAIN_SURFACE_GLSL + /* glsl */ `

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
    // The near field below the first crossover uses only the first band.
    if (fineT > 0.) g += fine * fineT * soraRGNoiseMoving(xz / l1 + vec2(17.3, -9.1) * (fineK + 1.), footprint / l1, travel / l1).yz;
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
  // Rotate the shorter bands off the metre grid. Small hollows fill
  // along the shingle between the larger ruts, with antialiased edges.
  vec2 p = mat2(.8, -.6, .6, .8) * xz;
  return .46 * soraRGNoiseTex(xz / 5.5, footprint / 5.5).x
    + .29 * soraRGNoiseTex(p / 1.9 + 7.3, footprint / 1.9).w
    + .15 * soraRGNoiseTex(xz / .57 - 4.1, footprint / .57).x
    + .07 * soraRGNoiseTex(p / .16 + 1.9, footprint / .16).x
    + .03 * soraRGNoiseTex(xz / .046, footprint / .046).w;
}

// On the high parts of a soaked road the aggregate breaks through first.
// Both street lamps and moving tail lights lose their sharp cores in those
// same places. The lower hollows retain a long, bright reflection.
float soraFilmContinuity(float basin) {
  return smoothstep(.34, .65, basin);
}

// Water on the stone tops breaks up the narrow image of a bright source.
// Use identical patches for the pools under the poles and a passing car's
// lamps. X tilts the reflection sideways. Y is the relative area of small
// reflecting faces. Unresolved patches converge to a continuous response.
vec2 soraLightFacets(vec2 xz, float foot, float sheet) {
  float travel = length(soraWetSweep());
  float resolved = 1. - smoothstep(.047, .30, foot);
  if (resolved <= 0.) return vec2(0., 1.);
  vec2 stone = soraRGNoiseTex(xz / .046, foot / .067).xw - .5;
  vec2 ridge = soraWetRidge(xz, foot) - .5;
  // Variance of the mean falls with the number of stones crossed during
  // the exposure. Keep the larger ripples visible well past the fine grain.
  vec2 spread = inversesqrt(1. + travel * travel * vec2(490., 24.));
  vec2 noise = (.73 * stone * spread.x + .55 * ridge * spread.y) * resolved;
  float strength = mix(1., .38, sheet);
  float returnLight = clamp(1. + 3.6 * noise.y, .12, 2.25);
  return vec2(noise.x, returnLight - 1.) * strength + vec2(0., 1.);
}

/** The water level the basin field is filled to (lower: more standing water), from wetness, rain and the option. */
float soraRealWaterLevel() {
  // A soaked road in rain stands in water over about a quarter of its low ground (wheel tracks, basins, the gutter);
  // a damp one (wetness under about .6) nowhere.
  return mix(1.2, .46, smoothstep(.45, 1., soraRealWet)) - .06 * soraRealRain + .45 * (1. - soraRealPuddleGain);
}

/**
 * One octave of the soaked film's pockets: jittered cells c metres across (the nearest of nine centres), each a
 * shallow dish of water between the aggregate's tops with a tilt of its own. Returns the slope (world XZ: the tilt plus
 * the dish's, which runs linearly across the cell, so a lamp lands on a point of the cell or misses it) and, in .z,
 * the distance to the cell's rim in cell units (where the stone tops between the pockets stand).
 */
/**
 * A pocket's tilt: most lie within a few degrees of level, a tail tilts far (up to 1 + soraRealPocketTail times as much:
 * the stone tops' wet faces), so a light far up the street lands on scattered pockets all the way down the road toward
 * the eye, a long broken streak under every lamp, window and sign, not a short column under each.
 */
vec2 soraRGPocketTilt(vec2 cell) {
  vec2 v = soraRGHash2(cell) * 2. - 1.;
  float m2 = dot(v, v) * .5;
  return ${POCKET_TILT.toFixed(4)} * v * (1. + soraRealPocketTail * m2 * m2 * m2 * m2);
}
vec3 soraRGPocketOctave(vec2 xz, float c, float seed, vec2 axis, float stretch) {
  // Cells drawn long along the camera's travel (axis) by stretch: in motion a pixel stays on one pocket over the frame.
  vec2 q = vec2(dot(xz, axis) / stretch, dot(xz, vec2(-axis.y, axis.x))) / c, id = floor(q), f = q - id;
  float d1 = 8., d2 = 8.;
  vec2 cell = id, toCentre = vec2(0.), cell2 = id, toCentre2 = vec2(0.);
  // The four cells about the nearer corner (not all nine): now and then a centre jittered far is missed and its pocket
  // ends a little early, which no one can see in water; it halves the work.
  vec2 corner = step(.5, f) - 1.;
  for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
    vec2 o = corner + vec2(float(i), float(j));
    vec2 p = o + .1 + .8 * soraRGHash2(id + o + seed) - f;
    float dd = dot(p, p);
    if (dd < d1) { d2 = d1; cell2 = cell; toCentre2 = toCentre; d1 = dd; cell = id + o; toCentre = p; }
    else if (dd < d2) { d2 = dd; cell2 = id + o; toCentre2 = p; }
  }
  vec2 dish = vec2(${POCKET_DISH.toFixed(4)} / stretch, ${POCKET_DISH.toFixed(4)});
  vec2 local = soraRGPocketTilt(cell + seed + 3.1) - dish * toCentre;
  // The water's surface is continuous: across the rim between two pockets its slope runs from one's to the other's.
  float rim = sqrt(d2) - sqrt(d1);
  if (rim < .18) {
    vec2 local2 = soraRGPocketTilt(cell2 + seed + 3.1) - dish * toCentre2;
    local = mix(.5 * (local + local2), local, smoothstep(0., .18, rim));
  }
  return vec3(axis * local.x + vec2(-axis.y, axis.x) * local.y, rim);
}

/**
 * The soaked film's pockets (soraRGPocketOctave) at the pixel's own scale: two octaves either side of three footprints,
 * cells from 2.5 cm (the aggregate's own gaps, close up) doubling with the footprint and cross-faded like mip levels,
 * each world-anchored (stationary) and its own seed. A lamp's mirror image lands only on the few dishes whose slope
 * sends it to the eye: its column breaks into bright fragments over dark ground, a few pixels tall at any distance and
 * wider than the film's own lobe. In motion each octave fades as the frame's travel nears its cell (its slope becomes
 * the film's roughness, as the other bands'). .xy the slope (world XZ), .z the share of the pixel on the stone tops
 * between the pockets (close up only: their rims, box-filtered across the pixel; 0 once a cell spans few pixels).
 */
vec3 soraRealPockets(vec2 xz, float footprint, vec2 travel, out float lost) {
  float lod = log2(max(footprint * 3., ${POCKET_CELL}) / ${POCKET_CELL}), k = floor(lod), t = lod - k;
  // Up to 1.6 m cells (about 200 m off at 1080p); past that the far road is roughness.
  float gain = (1. - smoothstep(5., 6., lod)) * soraRealPocketGain * soraRealPocketRung;
  lost = 0.;
  if (gain <= 0.) return vec3(0.);
  float c0 = ${POCKET_CELL} * exp2(k), moving = length(travel);
  // In motion the cells grow long along the travel (a pixel slides along one pocket through the frame, as a photograph
  // smears a wet road's glints into streaks along it), so the fragments keep their spread across the road instead of
  // averaging away; past 16 times their width what the travel crosses fades into roughness.
  vec2 axis = moving > 0. ? travel / moving : vec2(1., 0.);
  float stretchA = min(1. + 2. * moving / c0, 32.), stretchB = min(1. + moving / c0, 32.);
  // The two octaves cross-fade over the middle third of each doubling only (w): elsewhere one is computed, not both.
  float w = smoothstep(.4, .6, t);
  float keepA = 1. - smoothstep(.5, 1., moving / (c0 * stretchA)), keepB = 1. - smoothstep(.5, 1., moving / (2. * c0 * stretchB));
  // Once a band has zero slope weight the shutter has crossed at least
  // one whole cell. Its rim filter is already zero too. Retain the lost
  // variance below even where both pocket searches can be skipped.
  vec3 a = w < 1. && keepA > 0. ? soraRGPocketOctave(xz, c0, k * 7.13, axis, stretchA) : vec3(0., 0., 1.);
  vec3 b = w > 0. && keepB > 0. ? soraRGPocketOctave(xz, 2. * c0, (k + 1.) * 7.13, axis, stretchB) : vec3(0.);
  float keep = mix(keepA, keepB, w);
  vec2 slope = (1. - w) * a.xy * keepA + w * b.xy * keepB;
  // The rims: about a seventh of a cell either side of the border; seen only while a cell spans many pixels, standing.
  float f0 = footprint / c0, rim = clamp((.14 - max(a.z - .5 * f0, 0.)) / max(f0, 1e-4), 0., 1.);
  rim *= (1. - w) * (1. - smoothstep(.15, .35, f0)) * soraRGKeep(moving, c0);
  // The slope the pixel does not resolve (rms): the dish across the pixel, and what the frame's travel took.
  lost = gain * sqrt(pow(${POCKET_DISH.toFixed(4)} * mix(f0, .5 * f0, t), 2.) + ${(POCKET_TILT * POCKET_TILT / 3 + POCKET_DISH * POCKET_DISH / 8).toFixed(6)} * (1. - keep * keep));
  return vec3(slope * gain, rim);
}

vec3 soraRealPockets(vec2 xz, float footprint, vec2 travel) { float lost; return soraRealPockets(xz, footprint, travel, lost); }

/**
 * The reflection rays' pockets: the octave nearest the pixel's own (no cross-fade: one cell search, not up to two), the
 * same cells, tilts and travel stretch as the material's (soraRealPockets), so a ray bends as the shading tilts.
 */
vec2 soraRealPocketsRay(vec2 xz, float footprint, vec2 travel) {
  float lod = log2(max(footprint * 3., ${POCKET_CELL}) / ${POCKET_CELL}), k = floor(lod + .5);
  float gain = (1. - smoothstep(5., 6., lod)) * soraRealPocketGain * soraRealPocketRung;
  if (gain <= 0.) return vec2(0.);
  float c = ${POCKET_CELL} * exp2(k), moving = length(travel);
  vec2 axis = moving > 0. ? travel / moving : vec2(1., 0.);
  float stretch = min(1. + 2. * moving / c, 32.);
  float keep = 1. - smoothstep(.5, 1., moving / (c * stretch));
  if (keep <= 0.) return vec2(0.);
  return soraRGPocketOctave(xz, c, k * 7.13, axis, stretch).xy * keep * gain;
}

/**
 * The slope a wet surface gives its reflections (world XZ), from its rings (soraRealRipples at the same place and
 * footprint), its pockets (soraRealPockets at the same place and footprint) and its gloss (1 - perceptual roughness,
 * times the metal's share); see the header. Standing water: gloss over .97; a film under it; the soaked film's
 * pockets (gloss .9-.97, roughness .03-.1: only the soaked asphalt's film lies there; NATURE's calm water is .88) also
 * take the pockets' tilts.
 */
vec2 soraRealWaterSlope(vec3 rings, vec3 pockets, vec2 xz, float footprint, float gloss) {
  if (gloss < ${b(W.filmFrom)}) return vec2(0.);
  float pooled = smoothstep(${b(W.pooledFrom)}, ${b(W.pooledFull)}, gloss), film = smoothstep(${b(W.filmFrom)}, ${b(W.filmFull)}, gloss) * (1. - pooled);
  float soaked = smoothstep(${b(W.soakedFrom)}, ${b(W.soakedFull)}, gloss) * (1. - pooled);
  return rings.xy * (pooled + .35 * film + .5 * soaked) + (film > 0. ? soraRealUndulationSlope(xz, footprint) * film : vec2(0.))
    + pockets.xy * soaked;
}

vec2 soraRealWaterSlope(vec3 rings, vec2 xz, float footprint, float gloss) {
  return soraRealWaterSlope(rings, gloss > ${b(W.soakedFrom)} && gloss < ${b(W.pooledFull)} ? vec3(soraRealPocketsRay(xz, footprint, soraRGTravel()), 0.) : vec3(0.), xz, footprint, gloss);
}

/**
 * PIPELINE's miss rule (ground-detail.ts): a soaked film's ray that finds nothing on screen takes the lit street's
 * environment blurred to this roughness (its lamps, lit floors and the sky's glow over the frame), not the one dark
 * texel its mirror direction lands on; standing water and thinner films keep their own roughness.
 */
float soraRealGroundMissRoughness(float gloss) {
  return soraRealMissRough * smoothstep(${b(W.soakedFrom)}, ${b(W.soakedFull)}, gloss) * (1. - smoothstep(${b(W.pooledFrom)}, ${b(W.pooledFull)}, gloss));
}

/** PIPELINE's form: the slope at a world position, its footprint (metres per pixel) and the gloss read back. */
vec2 soraRealGroundSlope(vec3 world, float footprint, float gloss) {
  if (gloss < .45) return vec2(0.);
  return soraRealWaterSlope(gloss > .55 ? soraRealRipples(world.xz, footprint) : vec3(0.), world.xz, footprint, gloss);
}

`;
