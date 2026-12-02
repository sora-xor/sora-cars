import * as THREE from 'three';
import type { PixelArtGrid } from './grid';
import { artTarget, stageMaterial, type PixelArtFrame, type PixelArtSharedUniforms } from './stages';

const LEVELS = [1, 2, 3, 4] as const;

/** The last cell of an odd row/column still contributes to the coarser grid. */
export function giRadianceSize(artWidth: number, artHeight: number, level: typeof LEVELS[number]) {
  const scale = 2 ** level;
  return { width: Math.max(1, Math.ceil(artWidth / scale)), height: Math.max(1, Math.ceil(artHeight / scale)) };
}

/** Shared with the receiver so the start of the source knee also protects emitters from spill. */
export const GI_SOURCE_GLSL = /* glsl */ `
const float GI_SOURCE_START = .32;
const float GI_SOURCE_FULL = .8;
float giSourceBrightness(vec3 exposedColor) {
  // Rec.709 alone would miss saturated red signs and lanterns.
  return max(artLuminance(exposedColor), .5 * max(exposedColor.r, max(exposedColor.g, exposedColor.b)));
}
bool giProtectedCell(ivec2 cell, vec4 data) {
  if (data.w >= .5 || artMaterialCounts(cell) != 0) return true;
  if (artCarsReady > .5) return artCarId(cell) != 0;
  return artSurfaceReady > .5 && texelFetch(anchors, cell, 0).w > .5;
}
`;

const EXTRACT = /* glsl */ `
${GI_SOURCE_GLSL}
uniform float giExposure;
ivec2 giLastSourceCell() { return ivec2(artSize) - 1; }
vec4 giSample(ivec2 cell) {
  vec3 color = texelFetch(resolvedColor, cell, 0).rgb;
  float brightness = giSourceBrightness(color * giExposure);
  float weight = smoothstep(GI_SOURCE_START, GI_SOURCE_FULL, brightness);
  if (weight <= 0.) return vec4(0.);
  vec4 data = texelFetch(resolvedData, cell, 0);
  if (giProtectedCell(cell, data)) return vec4(0.);
  // Keep the hue of small overbright lamps without letting one specular pixel dominate a block.
  float cap = min(1., 4. / brightness);
  return vec4(color * weight * cap, data.x);
}`;

const DOWNSAMPLE = /* glsl */ `
uniform sampler2D giPreviousRadiance;
ivec2 giLastSourceCell() { return textureSize(giPreviousRadiance, 0) - 1; }
vec4 giSample(ivec2 cell) { return texelFetch(giPreviousRadiance, cell, 0); }
`;

const REDUCE_HELPERS = /* glsl */ `
layout(location = 0) out vec4 outRadiance;
vec4 giStrongerSource(vec4 a, vec4 b) {
  float la = artLuminance(a.rgb), lb = artLuminance(b.rgb);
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
  // Keep 16% of the peak for narrow lamps; box averages alone quickly erase a one-cell head.
  outRadiance = vec4(mix(.25 * sum, strongest.rgb, .16), depth);
}`;

// Overlap footprints only at the cheapest level. A separable [1,3,3,1]/8
// filter spreads spill past the edge of a lamp's tile as it moves across the screen.
const REDUCE_COARSE = REDUCE_HELPERS + /* glsl */ `
void main() {
  ivec2 origin = 2 * ivec2(gl_FragCoord.xy) - 1, last = giLastSourceCell();
  vec4 taps[16], strongest = vec4(0.);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec4 tap = giSample(clamp(origin + ivec2(x, y), ivec2(0), last));
    // Weight relative to a central texel, so the peak as well as the mean tapers.
    tap.rgb *= (x == 0 || x == 3 ? 1./3. : 1.) * (y == 0 || y == 3 ? 1./3. : 1.);
    taps[4 * y + x] = tap;
    strongest = giStrongerSource(strongest, tap);
  }
  float depth = strongest.a, depthRange = clamp(.07 * depth, .6, 2.);
  vec3 sum = vec3(0.);
  for (int i = 0; i < 16; i++) sum += giSameLayer(taps[i], depth, depthRange);
  outRadiance = vec4(mix((9./64.) * sum, strongest.rgb, .16), depth);
}`;

/**
 * RGBA16F pyramid sourced exclusively from the pre-reflection HDR resolve.
 * RGB carries scene-linear radiance, alpha carries positive view depth (0 for
 * an empty footprint). Keep nearest filtering: the gather checks each of its
 * neighbours' depths before interpolating their radiance.
 */
export function createGiRadiance(shared: PixelArtSharedUniforms, exposure: THREE.IUniform<number>) {
  const targets = LEVELS.map(level => artTarget(THREE.HalfFloatType, `SORA pixel-art GI radiance 1/${2 ** level}`));
  const previous = { value: targets[0]!.texture };
  const source = stageMaterial('SORA pixel-art GI source', shared, EXTRACT + REDUCE, { giExposure: exposure });
  const reduce = stageMaterial('SORA pixel-art GI reduce', shared, DOWNSAMPLE + REDUCE, { giPreviousRadiance: previous });
  const coarse = stageMaterial('SORA pixel-art GI coarse filter', shared, DOWNSAMPLE + REDUCE_COARSE, { giPreviousRadiance: previous });

  return {
    uniforms: { giFineRadiance: { value: targets[1]!.texture }, giCoarseRadiance: { value: targets[3]!.texture } },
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
