import * as THREE from 'three';
import type { PixelArtGrid } from './grid';
import { artTarget, stageMaterial, type PixelArtFrame, type PixelArtSharedUniforms } from './stages';

const LEVELS = [1, 2, 3, 4, 5] as const;

/** The last cell of an odd row/column still contributes to the coarser grid. */
export function giRadianceSize(artWidth: number, artHeight: number, level: typeof LEVELS[number]) {
  const scale = 2 ** level;
  return { width: Math.max(1, Math.ceil(artWidth / scale)), height: Math.max(1, Math.ceil(artHeight / scale)) };
}

/** Shared with the receiver so the start of the source knee also protects emitters from spill. */
export const GI_SOURCE_GLSL = /* glsl */ `
const float GI_SOURCE_START = .54;
const float GI_SOURCE_FULL = 1.05;
float giSourceBrightness(vec3 exposedColor) {
  // Rec.709 alone would miss saturated red signs and lanterns.
  return max(artLuminance(exposedColor), .5 * max(exposedColor.r, max(exposedColor.g, exposedColor.b)));
}
bool giProtectedCell(ivec2 cell, vec4 data) {
  // The resolve's winning layer can be a lamp even when half the samples are sky.
  // Allow for rounding when the resolve averages up to nine far-plane depths.
  bool skyOwner = data.w > 0. && data.x >= artLinearDepth(1.) * .999999;
  if (skyOwner || artMaterialCounts(cell) != 0) return true;
  if (artCarsReady > .5) return artCarId(cell) != 0;
  return artSurfaceReady > .5 && texelFetch(anchors, cell, 0).w > .5;
}
`;

const EXTRACT = /* glsl */ `
${GI_SOURCE_GLSL}
uniform float giExposure;
ivec2 giLastSourceCell() { return ivec2(artSize) - 1; }
vec4 giSample(ivec2 cell) {
  vec4 resolved = texelFetch(resolvedColor, cell, 0);
  float mean = giSourceBrightness(resolved.rgb);
  // Alpha is the peak luminance *within the owning depth layer*. A bulb
  // smaller than a cell can clear the emitter knee even if its mean cannot.
  float peak = max(mean, resolved.a);
  float brightness = peak * giExposure;
  float weight = smoothstep(GI_SOURCE_START, GI_SOURCE_FULL, brightness);
  if (weight <= 0.) return vec4(0.);
  vec4 data = texelFetch(resolvedData, cell, 0);
  if (giProtectedCell(cell, data)) return vec4(0.);
  // Keep the hue of small overbright lamps without letting one specular pixel dominate a block.
  float energy = min(mix(mean, peak, .65), 3. / max(giExposure, .001));
  vec3 hue = resolved.rgb / max(mean, .0001);
  hue = max(mix(vec3(artLuminance(hue)), hue, 1.16), vec3(0.));
  return vec4(hue * energy * weight * data.y, data.x);
}`;

const DOWNSAMPLE = /* glsl */ `
${GI_SOURCE_GLSL}
uniform sampler2D giPreviousRadiance;
ivec2 giLastSourceCell() { return textureSize(giPreviousRadiance, 0) - 1; }
vec4 giSample(ivec2 cell) { return texelFetch(giPreviousRadiance, cell, 0); }
`;

const REDUCE_HELPERS = /* glsl */ `
layout(location = 0) out vec4 outRadiance;
vec4 giStrongerSource(vec4 a, vec4 b) {
  float la = giSourceBrightness(a.rgb), lb = giSourceBrightness(b.rgb);
  return la > lb || (la == lb && a.a < b.a) ? a : b;
}
vec3 giSameLayer(vec4 sampleLight, float depth, float depthRange) {
  float gap = abs(sampleLight.a - depth);
  return sampleLight.rgb * (1. - smoothstep(depthRange * .5, depthRange, gap));
}`;

const REDUCE = REDUCE_HELPERS + /* glsl */ `
void main() {
  ivec2 origin = 2 * ivec2(gl_FragCoord.xy), last = giLastSourceCell();
  vec4 a = giSample(origin);
  vec4 b = giSample(min(origin + ivec2(1, 0), last));
  vec4 c = giSample(min(origin + ivec2(0, 1), last));
  vec4 d = giSample(min(origin + ivec2(1, 1), last));
  // Keep a real source depth through every level. Averaging near and far depths
  // would manufacture a third layer and deliver both colours to its receivers.
  vec4 strongest = giStrongerSource(giStrongerSource(a, b), giStrongerSource(c, d));
  float depth = strongest.a;
  float depthRange = clamp(.07 * depth, .6, 2.);
  vec3 sum = giSameLayer(a, depth, depthRange) + giSameLayer(b, depth, depthRange)
           + giSameLayer(c, depth, depthRange) + giSameLayer(d, depth, depthRange);
  // A one-cell lamp retains 70% of its energy per reduction. The mean
  // distinguishes a full window from a point of equal peak brightness.
  outRadiance = vec4(mix(.25 * sum, strongest.rgb, .60), depth);
}`;

// Overlap footprints at 1/32 so small lights can still reach across the
// next tile at an unfavourable grid alignment. The two outer taps taper
// both the peak and the mean, including when a single lamp moves.
const REDUCE_COARSE = REDUCE_HELPERS + /* glsl */ `
layout(location = 1) out vec2 outCentre;
void main() {
  const float kernel[6] = float[6](1./6., .5, 1., 1., .5, 1./6.);
  ivec2 origin = 2 * ivec2(gl_FragCoord.xy) - 2, last = giLastSourceCell();
  vec4 taps[36], strongest = vec4(0.);
  for (int y = 0; y < 6; y++) for (int x = 0; x < 6; x++) {
    vec4 tap = giSample(clamp(origin + ivec2(x, y), ivec2(0), last));
    // Weight relative to a central texel, so the peak as well as the mean tapers.
    tap.rgb *= kernel[x] * kernel[y];
    taps[6 * y + x] = tap;
    strongest = giStrongerSource(strongest, tap);
  }
  float depth = strongest.a, depthRange = clamp(.07 * depth, .6, 2.);
  vec3 sum = vec3(0.);
  vec2 moment = vec2(0.); float mass = 0.;
  for (int i = 0; i < 36; i++) {
    vec3 light = giSameLayer(taps[i], depth, depthRange);
    sum += light;
    float energy = artLuminance(light);
    ivec2 tile = clamp(origin + ivec2(i % 6, i / 6), ivec2(0), last);
    vec2 corner = vec2(tile) * 16.;
    moment += energy * .5 * (corner + min(corner + 16., artSize));
    mass += energy;
  }
  outCentre = moment / max(mass, .00001);
  outRadiance = vec4(mix(.09 * sum, strongest.rgb, .52), depth);
}`;

/**
 * RGBA16F pyramid sourced exclusively from the pre-reflection HDR resolve.
 * RGB carries scene-linear radiance, alpha carries positive view depth (0 for
 * an empty footprint). Keep nearest filtering: the gather checks each of its
 * neighbours' depths before interpolating their radiance.
 */
export function createGiRadiance(shared: PixelArtSharedUniforms, exposure: THREE.IUniform<number>) {
  const targets = LEVELS.map(level => artTarget(THREE.HalfFloatType, `SORA pixel-art GI radiance 1/${2 ** level}`, level === 5 ? 2 : 1));
  const broad = targets[4]!;
  broad.textures[1]!.format = THREE.RGFormat;
  const previous = { value: targets[0]!.texture };
  const source = stageMaterial('SORA pixel-art GI source', shared, EXTRACT + REDUCE, { giExposure: exposure });
  const reduce = stageMaterial('SORA pixel-art GI reduce', shared, DOWNSAMPLE + REDUCE, { giPreviousRadiance: previous });
  const coarse = stageMaterial('SORA pixel-art GI coarse filter', shared, DOWNSAMPLE + REDUCE_COARSE, { giPreviousRadiance: previous });

  return {
    uniforms: { giFineRadiance: { value: targets[1]!.texture }, giCoarseRadiance: { value: broad.texture },
      giCoarseCentre: { value: broad.textures[1]! } },
    setSize(grid: PixelArtGrid) {
      for (const level of LEVELS) {
        const { width, height } = giRadianceSize(grid.artWidth, grid.artHeight, level);
        targets[level - 1]!.setSize(width, height);
      }
    },
    render(frame: PixelArtFrame) {
      frame.draw(source, targets[0]!);
      for (let i = 1; i < targets.length; i++) {
        previous.value = targets[i - 1]!.texture;
        frame.draw(i === targets.length - 1 ? coarse : reduce, targets[i]!);
      }
    },
    dispose() {
      source.dispose();
      reduce.dispose();
      coarse.dispose();
      for (const target of targets) target.dispose();
    },
  };
}
