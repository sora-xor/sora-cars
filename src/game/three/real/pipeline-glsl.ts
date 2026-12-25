import * as THREE from 'three';
import { SHUTTER_GLSL } from './shutter';
import { CLOSE_FOCUS_GLSL } from './focus';
import { NIGHT_LENS_GLSL } from './night-lens';
import { WINDSCREEN_GLSL } from './windscreen';
import { CABIN_DEPTH_GLSL } from './cabin-depth';
import { CHASE_FADE_GLSL } from './chase-fade';
import { WET_RESOLVE_GLSL } from './wet-resolve';
import { COURSE_GRADE_GLSL } from './story-ink';
import { REAL_AO_ESTIMATE_GLSL, REAL_AO_LOOKUP_GLSL } from './ao';
import { VOLUME_COMPOSE_GLSL, VOLUME_TRACE_GLSL } from './volumetric';
import { bandGlsl as b, WATER_BANDS as W } from './ground-detail';
import { LAMP_WATER } from './lamp-image';

/**
 * Fragment shaders of the real picture's pipeline (GLSL 3, see `fullscreen.ts` for the header). Conventions:
 * - `worldRect` = (uv scale x, uv scale y, texel x, texel y) of the dynamically scaled world viewport inside its
 *   max-size target: a 0..1 output uv maps to `uv * worldRect.xy` in the world target.
 * - `projection` = (P[10], P[14]) of the camera projection: view distance = P14 / (ndc + P10).
 */

const COMMON = /* glsl */ `
float viewDistance(float depth, vec2 projection) { return projection.y / ((depth * 2.0 - 1.0) + projection.x); }
vec2 worldUv(vec2 uv, vec4 rect) { return clamp(uv * rect.xy, rect.zw * 0.5, rect.xy - rect.zw * 0.5); }
// World depth where the world colour shows this output uv (with temporal upscaling the world is drawn jittered: offset).
vec2 depthUv(vec2 uv, vec4 rect, vec2 offset) { return clamp(uv * rect.xy + offset, rect.zw * 0.5, rect.xy - rect.zw * 0.5); }
float maxOf(vec3 c) { return max(c.r, max(c.g, c.b)); }
// Karis' tone-mapped weighting: filters bright HDR edges as their displayed values (no fat lamp edges, no fireflies).
vec3 compressHdr(vec3 c) { return c / (1.0 + maxOf(c)); }
vec3 expandHdr(vec3 c) { return c / max(1.0 - maxOf(c), 1.0 / 65504.0); }
float lumaOf(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

/**
 * World colour (scaled viewport) at an output uv, with an optional FXAA-class edge filter on display-referred luma
 * (`edgeFilter` > .5). Part of the car composite (no pass of its own).
 */
const RESOLVE_WORLD = /* glsl */ `
uniform sampler2D worldColor;
uniform float edgeFilter;
vec3 fetchWorld(vec2 uv) {
  return compressHdr(textureLod(worldColor, clamp(uv, worldRect.zw * 0.5, worldRect.xy - worldRect.zw * 0.5), 0.0).rgb);
}
vec4 resolveWorld(vec2 outputUv) {
  vec2 uv = worldUv(outputUv, worldRect);
  vec4 centre = textureLod(worldColor, uv, 0.0);
  if (edgeFilter < 0.5) return centre;
  vec2 texel = worldRect.zw;
  vec3 rgbM = compressHdr(centre.rgb);
  vec3 rgbNW = fetchWorld(uv + vec2(-1.0, -1.0) * texel), rgbNE = fetchWorld(uv + vec2(1.0, -1.0) * texel);
  vec3 rgbSW = fetchWorld(uv + vec2(-1.0, 1.0) * texel), rgbSE = fetchWorld(uv + vec2(1.0, 1.0) * texel);
  float lumaNW = lumaOf(rgbNW), lumaNE = lumaOf(rgbNE), lumaSW = lumaOf(rgbSW), lumaSE = lumaOf(rgbSE), lumaM = lumaOf(rgbM);
  float lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));
  float lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));
  if (lumaMax - lumaMin < max(0.02, lumaMax * 0.125)) return centre;
  vec2 dir = vec2(-((lumaNW + lumaNE) - (lumaSW + lumaSE)), (lumaNW + lumaSW) - (lumaNE + lumaSE));
  float reduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * (0.25 / 8.0), 1.0 / 128.0);
  float rcpMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + reduce);
  dir = clamp(dir * rcpMin, vec2(-8.0), vec2(8.0)) * texel;
  vec3 rgbA = 0.5 * (fetchWorld(uv + dir * (1.0 / 3.0 - 0.5)) + fetchWorld(uv + dir * (2.0 / 3.0 - 0.5)));
  vec3 rgbB = rgbA * 0.5 + 0.25 * (fetchWorld(uv - dir * 0.5) + fetchWorld(uv + dir * 0.5));
  float lumaB = lumaOf(rgbB);
  vec3 filtered = (lumaB < lumaMin || lumaB > lumaMax) ? rgbA : rgbB;
  return vec4(expandHdr(filtered), centre.a);
}
`;

/**
 * The pixel-art cars over the world at output size (the car layer's own GLSL decides each output pixel). The world is
 * the temporal resolve's output (`fromWorld` 0) or resolved here from the world target (`fromWorld` 1: scale + edge
 * filter, no pass of its own).
 */
export function composeFragment(carLayerGlsl: string): string {
  return COMMON + carLayerGlsl + /* glsl */ `
uniform sampler2D resolved;
uniform sampler2D worldDepth;
uniform vec4 worldRect;
uniform vec2 depthJitter;
uniform vec2 projection;
uniform float fromWorld;
out vec4 fragColor;
` + RESOLVE_WORLD + SHUTTER_GLSL + /* glsl */ `
void main() {
  vec4 world = fromWorld > 0.5 ? resolveWorld(vUv) : textureLod(resolved, vUv, 0.0);
  float z = textureLod(worldDepth, depthUv(vUv, worldRect, depthJitter), 0.0).r;
  float worldZ = viewDistance(z, projection);
  bool nearby = true;
#ifdef CAR_LAYER_EMPTY_BINS
  nearby = carLayerNearby(gl_FragCoord.xy);
#endif
  vec4 car = nearby ? carLayerAt(gl_FragCoord.xy, worldZ) : vec4(0.);
  if (shutter > 0.) {
#ifdef CAR_LAYER_SCENERY
    // Visible parked cars move with the street at the depth of the body,
    // even in front of a distant building or sky.
    if (car.a > 0. && carLayerSceneryAt(gl_FragCoord.xy)) {
      worldZ = carLayerDistanceAt(gl_FragCoord.xy);
      z = .5 * (projection.y / worldZ - projection.x + 1.);
      world = overStreet(car, world);
      car = vec4(0.);
    }
#endif
    if (car.a < 1. && worldZ < 114.) world.rgb = exposeStreet(world.rgb, z, nearby);
  }
  fragColor = overStreet(car, world);
}
`;
}

/** Exposure, white balance, the one tone map, sRGB output, grain and vignette, to the canvas. */
/**
 * The pipeline's grade, applied after exposure and before its one tone map (pipeline options `contrast`, `saturation`):
 * contrast about mid grey on Rec. 709 luminance alone (colour ratios kept: a per-channel power raised every ratio to
 * the contrast, a hidden saturation that grew in the darks and turned them orange-brown, critique 2 B2), then
 * saturation about luminance. `realGradeInverse` undoes it exactly, for layers that must land on finished colours (the
 * pixel-art cars invert tone map, grade and exposure on export).
 */
export const REAL_GRADE_GLSL = /* glsl */ `
float realGradeLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 realGrade(vec3 c, float contrast, float saturation) {
  c = max(c, 0.0);
  float l = realGradeLuma(c);
  float graded = 0.18 * pow(max(l, 1e-10) / 0.18, contrast);
  c *= graded / max(l, 1e-10);
  return max(mix(vec3(graded), c, saturation), 0.0);
}
vec3 realGradeInverse(vec3 c, float contrast, float saturation) {
  float l = realGradeLuma(c);
  c = max(vec3(l) + (c - vec3(l)) / max(saturation, 1e-3), 0.0);
  float ungraded = 0.18 * pow(max(l, 1e-10) / 0.18, 1.0 / max(contrast, 1e-3));
  return c * (ungraded / max(l, 1e-10));
}
`;

// This nine-point meter is constant across the frame. Evaluate it at the
// three fullscreen vertices, keeping the pixel-dependent car mask below.
export const OUTPUT_VERTEX = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
in vec3 position;
out vec2 vUv;
flat out float veilLight;
uniform sampler2D bloom5;
uniform float veil;
uniform float bloomCore;
uniform float bloomWide;
` + REAL_GRADE_GLSL + /* glsl */ `
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
  veilLight = 0.0;
  if (veil > 0.0 && (bloomCore > 0.0 || bloomWide > 0.0)) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < 9; i++) sum += textureLod(bloom5, vec2(float(i % 3) + 0.5, float(i / 3) + 0.5) / 3.0, 0.0).rgb;
    veilLight = veil * realGradeLuma(sum / 9.0);
  }
}
`;

/**
 * The output: glare, exposure, grade, the one tone map, grain. The cars get
 * the same optical response as the street, with a smaller share of broad
 * glare and no grain, palette changes or dither on the racing liveries.
 */
export function outputFragment(carLayerGlsl: string): string {
  return COMMON + carLayerGlsl + REAL_GRADE_GLSL + THREE.ShaderChunk.tonemapping_pars_fragment + /* glsl */ `
uniform sampler2D hdr;
uniform sampler2D worldDepth;
uniform vec4 worldRect;
uniform vec2 depthJitter;
uniform vec2 projection;
uniform float carGlare;
uniform sampler2D bloom0;
uniform sampler2D bloom1;
uniform sampler2D bloom2;
uniform sampler2D bloom3;
uniform sampler2D bloom4;
uniform sampler2D bloom5;
// Strength of the core (1/2 .. 1/8) and wide (1/16 .. 1/64) levels, normalized, times the bloom strength.
uniform float bloomCore;
uniform float bloomWide;
// Film halation (round 27): the near glare's light (1/4 and 1/8 levels) again in the emulsion's red, this strong.
uniform float halation;
const vec3 halationTint = vec3(1.0, 0.3, 0.12);
// One 8-bit step of triangular dither after the curve (round 27: the night sky's dark gradients band without it).
uniform float dither;
uniform vec3 exposure;
uniform float contrast;
uniform float saturation;
uniform float splitTone;
uniform int tone;
uniform float displayPeak;
uniform float grain;
uniform float grainClump;
uniform sampler2D grainTexture;
uniform vec2 grainOffset;
uniform float grainUnit;
uniform float vignette;
flat in float veilLight;
uniform float chromaToe;
uniform float frame;
uniform vec2 resolution;
out vec4 fragColor;
vec3 srgbOetf(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
// Cubic B-spline filtered lookup in four bilinear taps (smooth glare from the small levels, no square blobs).
vec3 bicubic(sampler2D t, vec2 uv) {
  vec2 size = vec2(textureSize(t, 0)), p = uv * size - 0.5, i = floor(p), f = p - i;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (3.0 * f * f * f - 6.0 * f * f + 4.0) / 6.0;
  vec2 w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 h0 = (i - 0.5 + w1 / g0) / size, h1 = (i + 1.5 + w3 / g1) / size;
  return g0.y * (g0.x * textureLod(t, h0, 0.0).rgb + g1.x * textureLod(t, vec2(h1.x, h0.y), 0.0).rgb)
       + g1.y * (g0.x * textureLod(t, vec2(h0.x, h1.y), 0.0).rgb + g1.x * textureLod(t, h1, 0.0).rgb);
}
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
${COURSE_GRADE_GLSL}
${NIGHT_LENS_GLSL}
${WINDSCREEN_GLSL}
${CABIN_DEPTH_GLSL}
${CHASE_FADE_GLSL}
${CLOSE_FOCUS_GLSL}
// Recover modest local contrast after temporal reconstruction. Compare
// log-like luminance in a cross, limiting each neighbour's contribution so
// neon, white lane paint and silhouetted wires cannot make dark halos.
struct Neighbours { vec3 w; vec3 e; vec3 s; vec3 n; };
Neighbours sampleCross(vec2 x, vec2 y) {
  return Neighbours(textureLod(hdr,vUv-x,0.).rgb,textureLod(hdr,vUv+x,0.).rgb,
                    textureLod(hdr,vUv-y,0.).rgb,textureLod(hdr,vUv+y,0.).rgb);
}
vec3 localExposure(vec3 centre, float z, float grade, out bool besideVehicle, out Neighbours samples) {
  besideVehicle = false;
  float y = realGradeLuma(centre);
  vec2 pixel = 1. / resolution;
  vec2 footprint = vec2(0.);
  vec2 x = vec2(1.,0.), yAxis = vec2(0.,1.);
  if (nightLens.x > 0.) {
    footprint = opticalFootprint(vUv, z);
    x = mix(x,vec2(.924,.383) * footprint.x,nightLens.x);
    yAxis = mix(yAxis,vec2(-.383,.924) * footprint.x,nightLens.x);
  }
  samples = sampleCross(x*pixel, yAxis*pixel);
  vec4 levels = vec4(realGradeLuma(samples.w),realGradeLuma(samples.e),
                     realGradeLuma(samples.s),realGradeLuma(samples.n));
  vec4 stepY = (y - levels) / (.014 + y + levels);
  vec4 detail = stepY * (1. - smoothstep(.24,.74,abs(stepY)));
  float residual = detail.x + detail.y + detail.z + detail.w;
  const vec2 taps[4] = vec2[4](vec2(-1,0),vec2(1,0),vec2(0,-1),vec2(0,1));
  for (int i=0; i<4; i++) {
    // Reconstruct the street side of a silhouette as well. Reuse this
    // neighbourhood and consult depth only on a strong step.
    if (nightLens.x < 1. && abs(stepY[i]) > .37 && !besideVehicle)
      besideVehicle = carLayerDistanceAt(gl_FragCoord.xy + taps[i]) > 0.;
  }
  // The dry evening lens can resolve the fine timber between lit
  // windows. Keep the larger footprint when the windscreen is wet.
  float focus = innStreet() * grade * (1. - nightLens.y);
  // Near field detail survives the lens when the camera is focused
  // on the street. Avoid spreading a bright reflection over a dark
  // stone twice, first in the reflection gather and again in the lens.
  float street = focus * smoothstep(2.,6.,z) * (1. - smoothstep(29.,58.,z));
  float sharpen = grade * (1. - .88 * nightLens.x + .58 * focus + .53 * street + .41 * stationStreet())
    * (1. - smoothstep(66.,150.,z));
  vec3 sum = samples.w + samples.e + samples.s + samples.n;
  vec3 source = footprint.y > 0. ? integrateLight(centre, sum * .25, footprint.y * (1. - .38 * focus - .41 * street)) : centre;
  return source * (1. + clamp(.123 * residual,-.11,.115) * sharpen);
}
// A sloping roofline makes a succession of short horizontal/vertical
// runs. Walk the midpoint of one run until each end turns up or down.
// A positive distance means it turned into the opposite colour.
float edgeEnd(vec2 mid, vec2 stepUV, float mean, float delta) {
  for (int i = 1; i <= 5; i++) {
    float v = realGradeLuma(textureLod(hdr,mid + float(i) * stepUV,0.).rgb) - mean;
    if (abs(v) > .29 * abs(delta)) return sign(v * delta) * float(i);
  }
  return 6.;
}
// Cars arrive after temporal reconstruction, so edge coverage must
// come from the current frame. Avoid smearing the plate or a brake lens.
vec3 resolveVehicle(vec3 centre, float z, Neighbours samples) {
  vec2 pixel = 1. / resolution;
  float y = realGradeLuma(centre);
  vec3 w = samples.w, e = samples.e, s = samples.s, n = samples.n;
  vec4 crossY = vec4(realGradeLuma(w), realGradeLuma(e), realGradeLuma(s), realGradeLuma(n));
  // The driver is looking through the wheel. Use the existing optical
  // footprint for very near surfaces, keeping the scales in focus.
  float nearFocus = cockpitLens.x > .0 ? 1.-smoothstep(.26,.65,z) : 0.;
  // A thin aerial, mirror or chrome strip can be less than one pixel
  // across even at midday. Give the lens a small daylight footprint too.
  float optical = mix(.22 * splitTone, .27 + .31 * nearFocus, nightLens.x);
  centre = integrateLight(centre, .25 * (w + e + s + n), optical);
  vec4 l = crossY / (.13 + crossY);
  vec2 gradient = l.yw - l.xz;
  float strength = length(gradient);
  if (strength < .105) return centre;
  // Only interpolate a long coherent edge. An isolated stroke has
  // nearly equal neighbours, a corner has two different directions.
  bool vertical = abs(gradient.x) > abs(gradient.y);
  vec2 pair = vertical ? crossY.xy : crossY.zw;
  vec2 change = abs(pair - y);
  float stepSize = max(change.x,change.y);
  if (strength > .19 && min(change.x,change.y) < .29 * stepSize) {
    float side = change.y > change.x ? 1. : -1.;
    vec2 normal = vertical ? vec2(side,0.) : vec2(0.,side);
    vec2 mid = vUv + .5 * normal * pixel;
    vec2 axis = normal.yx * pixel;
    float delta = (side > 0. ? pair.y : pair.x) - y;
    float mean = y + .5 * delta;
    float left = edgeEnd(mid, -axis, mean, delta);
    float right = edgeEnd(mid, axis, mean, delta);
    float nearEnd = abs(left) < abs(right) ? left : right;
    if (nearEnd > 0. && left != right) {
      float area = .5 - nearEnd / (abs(left) + abs(right));
      vec3 next = vertical ? (side > 0. ? e : w) : (side > 0. ? n : s);
      // Integrate in a compressed range so a tiny specular return
      // can't bleed across the full width of a dark trim strip.
      return expandHdr(mix(compressHdr(centre),compressHdr(next),area * .89));
    }
  }
  vec2 tangent = vec2(-gradient.y,gradient.x) / strength;
  vec2 stepUV = tangent * pixel * .88;
  vec3 a = textureLod(hdr, vUv + stepUV, 0.).rgb;
  vec3 b = textureLod(hdr, vUv - stepUV, 0.).rgb;
  float left = .13 + realGradeLuma(a), right = .13 + realGradeLuma(b);
  vec3 along = (a * right + b * left) / (left + right);
  float corner = abs(tangent.x * tangent.y);
  float weight = (.16 + .6 * corner) * smoothstep(.105,.45,strength);
  return mix(centre, min(along, centre + vec3(.071 + y * .84)),weight);
}
vec3 resolveVehicle(vec3 centre, float z) {
  vec2 pixel = 1. / resolution;
  return resolveVehicle(centre,z,sampleCross(vec2(pixel.x,0.),vec2(0.,pixel.y)));
}
void main() {
  vec3 glare = vec3(0.0);
  vec3 meter = vec3(0.);
  vec3 airLight = vec3(0.);
  float flare = 0.0;
  bool glows = bloomCore > 0.0 || bloomWide > 0.0;
  // Where a pixel car shows: the glare narrows there, and the veil and the chroma toe leave its finished colours alone.
  float carZ = carLayerDistanceAt(gl_FragCoord.xy);
  float sceneDepth = textureLod(worldDepth, depthUv(vUv, worldRect, depthJitter), 0.0).r;
  float sceneZ = viewDistance(sceneDepth, projection);
  float onCar = carLayerInFront(carZ, sceneZ) ? 1.0 : 0.0;
  bool streetCell = false;
#ifdef CAR_LAYER_SCENERY
  float partialCover = chaseCover(gl_FragCoord.xy, sceneZ);
  if (partialCover > 0.) onCar = partialCover;
  // Parked vehicles and pedestrians share the street's night exposure.
  // Their export already applied extinction at their own surface depth.
  streetCell = nightLens.x > 0. && onCar == 1. && carLayerSceneryAt(gl_FragCoord.xy);
  if (streetCell) {
    sceneZ = carZ;
    onCar -= nightLens.x;
  }
#endif
  float gradeShare = splitTone * (1.0 - onCar);
  if (glows) {
    glare = bloomCore * textureLod(bloom0, vUv, 0.0).rgb;
    float spread = mix(1.0, carGlare, onCar);
    if (spread > 0.0) {
      vec3 near = bicubic(bloom1, vUv) + bicubic(bloom2, vUv);
      // Keep the lens and its local amber halo. On lit avenues the wide
      // halos overlap, so taper the outer lobes to keep the shadows clear.
      float night = storyNight * gradeShare;
      meter = bicubic(bloom5, vUv);
      vec3 block = bicubic(bloom4, vUv);
      vec3 wide = bicubic(bloom3, vUv) * (1. - .39 * night)
        + (block + meter) * (1. - .72 * night);
      // Nearby lanterns can fill an entire side of the screen. Limit
      // overlapping outer halos without dimming the small luminous cores.
      wide /= 1. + 1.45 * innStreet() * gradeShare * realGradeLuma(wide);
      if (gradeShare > 0. && !streetCell) {
        airLight = innMist((block + .5*meter) * exposure,sceneZ);
        glare += gradeShare * spread * (1.66 * bloomCore + .48 * bloomWide)
          * lanternScatter(near,wide,sceneZ,exposure.r);
      }
      // Scattering close to bright sources picks up the lamp colour.
      // The shortest scales carry small wet highlights even in dark streets.
      float diffusion = nightLens.x * (.26 + .54 * nightLens.y);
      glare += diffusion * spread * (bloomCore * near + .45 * bloomWide * wide);
      glare += spread * (bloomCore * near + bloomWide * wide);
      // Halation: light through the emulsion, back off the film base, into the red layer: a warm rim a few pixels wide
      // about each bright lamp and sky edge, reduced over the car layer.
      glare += spread * halation * realGradeLuma(near) * halationTint;
    }
    flare = veilLight * (1.0 - onCar);
  }
  vec3 source = textureLod(hdr, vUv, 0.0).rgb;
#ifdef CAR_LAYER_SCENERY
  if (partialCover > 0.) source = chaseLight(vUv);
  else
#endif
  if (onCar > .5) {
    source = resolveVehicle(source,carZ);
    if (cockpitLens.y > .0 && carZ < 1.) source *= cabinAccess(carZ,realGradeLuma(source));
  }
  else if ((sceneZ < 150. && gradeShare > 0.) || nightLens.x > 0.) {
    bool besideVehicle;
    Neighbours samples;
    vec3 integrated = localExposure(source,sceneZ,gradeShare,besideVehicle,samples);
    // Only the night lens rotates the four taps away from the pixel axes.
    if (besideVehicle) {
      if (nightLens.x > 0.) {
        vec2 pixel = 1. / resolution;
        samples = sampleCross(vec2(pixel.x,0.),vec2(0.,pixel.y));
      }
      source = mix(resolveVehicle(source,sceneZ,samples), integrated, nightLens.x);
    } else source = integrated;
  }
  if (gradeShare > 0.) source = focusField(source,sceneZ);
  if (windscreenActive) source = throughWindscreen(source,glare,carZ > 0. ? min(carZ,sceneZ) : sceneZ);
  vec3 colour = (source + glare + flare) * exposure + gradeShare * airLight;
  if (gradeShare > .0) colour = mix(colour, valleyBounce(colour,glare*exposure,sceneZ),gradeShare);
  if (nightLens.x > 0.) colour = nightExposure(colour, meter * exposure, nightLens.x * (1. - .55 * onCar));
  if (!streetCell && innStreet() * gradeShare > 0. && sceneZ < 460.) {
    // A blue-violet sky return in sheltered cedar, between the pools
    // cast by the lanterns. Protect lit paper and saturated neon.
    float peakShade = maxOf(colour);
    float shade = (1. - smoothstep(.024,.18,peakShade)) * innStreet() * gradeShare;
    // A closed recess sees no sky. Keep the existing light variation
    // down to black instead of adding the same violet floor to every slat.
    colour += shade * smoothstep(0.,.023,peakShade) * (vec3(.0024,.0037,.010) - colour * vec3(.19,.13,.04));
  }
  vec2 centred = (vUv - 0.5) * vec2(resolution.x / resolution.y, 1.0);
  colour *= 1.0 - vignette * smoothstep(0.35, 1.25, length(centred));
  if (sceneZ < 460. && gradeShare > 0.) {
    if (!streetCell) colour = mix(colour, streetAir(colour, sceneZ), gradeShare);
  }
  // The grade before the curve: contrast about mid grey on luminance (deeper blacks, brighter practicals) and
  // saturation about luminance.
  colour = realGrade(colour, contrast, saturation);
  // The chroma toe: the deepest darks lose their colour toward black, as film's and the eye's do (not the cars).
  if (chromaToe > 0.0 && sceneZ < 480.) {
    float l = realGradeLuma(colour);
    colour = mix(colour, vec3(l), (1.0 - smoothstep(0.0, chromaToe, l)) * (1.0 - onCar));
  }
  // Roll off all channels together above diffuse white so detail and colour
  // survive in neon, wet reflections and the sun. Cars invert the original curve.
  float peak = maxOf(colour);
  float hot = displayPeak > 0. && onCar == 0. ? max(peak - .8, 0.) : 0.;
  vec3 tint = colour / max(peak, .001);
  if (hot > 0.) colour = tint * (.8 + 2. * log(1. + .5 * hot));
  colour = tone == 0 ? NeutralToneMapping(colour) : tone == 1 ? ACESFilmicToneMapping(colour) : AgXToneMapping(colour);
  if (hot > 0.) {
    // Let the colour channels converge gradually near paper white.
    float shoulder = smoothstep(.0, 4., hot);
    colour = mix(colour, tint * maxOf(colour), .13 * shoulder);
    colour = mix(colour, vec3(realGradeLuma(colour)), .09 * shoulder);
    // Only a float display path can carry energy above reference white. Ease
    // into the extra range from the original, uncompressed scene radiance.
    float extra = (displayPeak - 1.) * hot / (5. + hot) * smoothstep(0., 1., hot);
    colour += extra * tint;
  }
#ifdef CAR_LAYER_EMISSION
  // Lift only the lit filaments and red glass. Their fixed, illustrated
  // colours are already tone mapped, so scale in linear light to keep hue.
  if (displayPeak > 1. && onCar > .5) {
    float lamp = carLayerEmissionAt(gl_FragCoord.xy);
    colour *= 1. + (displayPeak - 1.) * lamp / (18. + lamp);
  }
#endif
  colour = srgbOetf(max(colour, 0.));
  if (gradeShare > 0.) {
    if (!streetCell) colour = mix(colour, valleyPrint(colour,sceneZ),gradeShare);
    colour = mix(colour, filmColour(colour), gradeShare);
    // Restrain deeply saturated blues and sodium orange on the print,
    // leaving the midtone warmth and the luminance of the lamp cores.
    float density = maxOf(colour) - min(colour.r, min(colour.g, colour.b));
    colour = mix(colour, vec3(realGradeLuma(colour)), .17 * gradeShare * smoothstep(.08,.58,density));
    if (glows && morningSun.z > 0.) colour = sunriseAir(colour, sceneZ);
  }
  // Scatter the low sun over the nearer vehicles too, limited by their own
  // depth rather than that of the scenery behind the windscreen.
  if (onCar > .5 && glows && morningSun.z > 0. && splitTone > 0.)
    colour = sunriseAir(colour,carZ);
  if (onCar != 1. && grain != 0. && grainClump > 0.0) {
    // Film grain (critique 2 B9): clumps about 2-3 px across from the grain tile at a new offset each frame, very
    // slightly coloured, strongest in the low mid-tones and nearly absent in black and in the highlights. Unit
    // variance x .41 matches the white noise's spread at its peak.
    ivec2 at = ivec2(mod(gl_FragCoord.xy + grainOffset, vec2(textureSize(grainTexture, 0))));
    vec3 clump = texelFetch(grainTexture, at, 0).rgb * grainUnit - 128.0 / 255.0 * grainUnit;
    float l = lumaOf(colour);
    colour += clump * (0.41 * grain * smoothstep(0.0, 0.2, l) * (1.0 - smoothstep(0.4, 0.95, l))) * (1.0 - onCar);
  } else if (onCar != 1. && grain != 0.) {
    // Fine luminance grain, strongest in the mid tones, new each frame (per-pixel white noise).
    float noise = hash(gl_FragCoord.xy + vec2(frame * 37.0, frame * 17.0)) + hash(gl_FragCoord.xy * 1.37 + frame) - 1.0;
    float mid = 4.0 * lumaOf(colour) * max(1.0 - lumaOf(colour), 0.);
    colour += noise * grain * (0.25 + 0.75 * mid) * (1.0 - onCar);
  }
  // The grain fades to nothing in black, so the dark sky's slow gradients still quantized into rings: a triangular
  // dither of one 8-bit step, new each frame, breaks them up (invisible as noise; not on the pixel cars).
  if (onCar != 1. && dither > 0.0) {
    vec2 seed = gl_FragCoord.xy + vec2(frame * 5.3, frame * 11.7);
    colour += dither * (1.0 - onCar) * (hash(seed * 0.71) + hash(seed * 1.13 + 19.0) - 1.0) / 255.0;
  }
  // The extended framebuffer also stores negative dither near black.
  fragColor = vec4(max(colour, 0.), 1.0);
}
`;
}

/**
 * The reflection trace buffer at ½ x ½ output: rgb = pre-reflection HDR radiance (world after AA with the cars),
 * a = the view distance in metres of what shows there: the world's (positive), or a car's (NEGATIVE): the nearest car
 * cell among the texel's output pixels that `carLayerInFront` shows against that pixel's own world depth, as the
 * composite does. The reflection march reads the sign (a car receives no ray, a hit on it is a car hit) and abs() as
 * the distance, so it never re-decides car against world (Codex review 1 #8).
 */
export function traceBufferFragment(carLayerGlsl: string): string {
  return COMMON + carLayerGlsl + /* glsl */ `
uniform sampler2D composed;
uniform sampler2D worldDepth;
uniform vec4 worldRect;
uniform vec2 depthJitter;
uniform vec2 projection;
uniform vec2 outputSize;
uniform vec2 traceSize;
uniform float carRadianceOn;
// Round 27 ambient occlusion (real/ao.ts): the estimate rides on this pass (it reads the world's depth already).
uniform sampler2D aoHistory;
uniform mat4 aoToHistory;    // this view -> the history's clip
uniform vec4 aoState;        // x estimate on, y history valid, z the new estimate's share, w sky distance (m)
layout(location = 0) out vec4 fragColor;
layout(location = 1) out vec4 aoColour;
layout(location = 2) out vec4 airColour;
` + REAL_AO_LOOKUP_GLSL + REAL_AO_ESTIMATE_GLSL + VOLUME_TRACE_GLSL + /* glsl */ `
void main() {
  // Trace texel centres are the march's convention (uv = fragment / trace size; odd output sizes included).
  vec2 uv = gl_FragCoord.xy / traceSize;
  vec3 radiance = textureLod(composed, uv, 0.0).rgb;
  float worldZ = viewDistance(textureLod(worldDepth, depthUv(uv, worldRect, depthJitter), 0.0).r, projection);
  // The world's occlusion (r, 1 open) and its view distance (g) here, blended with the last frame's where it agrees.
  vec3 ao = vec3(1.,0.,0.);
  float aoZ = aoDistance(uv);
  if (aoState.x > 0.5 && aoZ < aoState.w) {
    ao = soraAoEstimate(uv, aoZ, gl_FragCoord.xy);
    if (aoState.y > 0.5) {
      vec3 past = soraAoLookup(aoHistory, aoToHistory * vec4(aoView(uv, aoZ), 1.0), 1.0 / traceSize, -1.0);
      if (past.x >= 0.0) ao = mix(past, ao, aoState.z);
    }
  }
  // The nearest car cell among the output pixels this texel covers (carSpan x carSpan, the trace's divisor), so
  // one-cell lamps and rails stay hittable.
  // Output pixel centres inside this texel: [ceil(start - .5), ceil(end - .5)) per axis (odd sizes included).
  float carZ = 0.0, carWorldZ = worldZ;
  vec2 ratio = outputSize / traceSize;
  ivec2 first = ivec2(ceil((gl_FragCoord.xy - 0.5) * ratio - 0.5)), last = ivec2(ceil((gl_FragCoord.xy + 0.5) * ratio - 0.5)) - 1;
  vec2 carPx = gl_FragCoord.xy * ratio;
  // Empty bins exclude all nine possible positions on each axis, including
  // partial footprints on odd-sized outputs. Preserve the usual order on hits.
#ifdef CAR_LAYER_EMPTY_BINS
  if (carLayerNearby(vec2(first) + 0.5))
#endif
  for (int y = 0; y < 9; y++) {
    if (first.y + y > last.y) break;
    for (int x = 0; x < 9; x++) {
      if (first.x + x > last.x) break;
      vec2 px = vec2(first + ivec2(x, y)) + 0.5;
      float z = carLayerDistanceAt(px);
      if (z <= 0.0 || carZ > 0.0 && z >= carZ) continue;
      float pixelWorldZ = viewDistance(textureLod(worldDepth, depthUv(px / outputSize, worldRect, depthJitter), 0.0).r, projection);
      if (carLayerInFront(z, pixelWorldZ)) { carZ = z; carPx = px; carWorldZ = pixelWorldZ; }
    }
  }
#ifdef CAR_LAYER_RADIANCE
  // CARS: the road mirrors the cars' pre-quantization radiance (smooth body light, the lamps' real HDR red).
  if (carZ > 0.0 && carRadianceOn > 0.5) {
    vec4 carRadiance = carLayerRadianceAt(carPx, carWorldZ);
    if (carRadiance.a > 0.0) radiance = carRadiance.rgb;
  }
#endif
  // AO needs the stationary world behind traffic. Only integrate scattered
  // light up to the same visible surface the reflection march will read.
  aoColour = vec4(ao.x, aoZ, ao.yz);
  float frontZ = carZ > 0. ? carZ : worldZ;
  airColour = vec4(scatteredLight(aoView(uv, frontZ)), frontZ);
  // carLayerFrontDepth's value (the car's where it shows, else the world's), signed: negative where a car shows.
  fragColor = vec4(radiance, carZ > 0.0 ? -carZ : worldZ);
}
`;
}

/** Screen-space reflections of the wet receivers at ½ x ½ output, with Fresnel and the environment fallback. */
export function reflectFragment(groundSlopeGlsl: string): string {
  return COMMON + `
#define ENVMAP_TYPE_CUBE_UV
#define texture2D texture
#define texture2DGradEXT textureGrad
// The cube-UV layout of whichever environment is bound (the local street probe or the scene's), as uniforms: a new
// environment size never recompiles the program.
uniform vec3 cubeUvSize;
#define CUBEUV_TEXEL_WIDTH cubeUvSize.x
#define CUBEUV_TEXEL_HEIGHT cubeUvSize.y
#define CUBEUV_MAX_MIP cubeUvSize.z
` + THREE.ShaderChunk.cube_uv_reflection_fragment + '\n' + groundSlopeGlsl + '\n' + /* glsl */ `
uniform sampler2D traceBuffer;
uniform sampler2D composed;
uniform sampler2D worldDepth;
uniform sampler2D envMap;
uniform vec4 worldRect;
uniform vec2 depthJitter;
uniform vec2 projection;
uniform vec2 traceSize;
uniform mat4 rayProjection;
uniform mat4 rayInverseProjection;
uniform mat4 rayCameraWorld;
uniform mat3 envRotation;
uniform float envIntensity;
uniform float hasEnv;
uniform vec3 skyFallback;
uniform float maxDistance;
uniform float steps;
uniform float skyDistance;
uniform vec3 probePosition;
uniform float probeRadius;
uniform float lampRadiance;
uniform vec2 carCeiling;
uniform float dryScatter;     // 1 on the photographed courses (photo-course.ts)
out vec4 fragColor;

vec3 viewPositionAt(vec2 uv, float distance) {
  vec4 far = rayInverseProjection * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  vec3 direction = far.xyz / far.w;
  return direction * (distance / -direction.z);
}
float interleavedNoise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// A missed ray's light: the local street probe (captured around the followed car; looked up where the ray leaves a
// sphere about it, so receivers away from its centre see the street in the right place) or the scene's environment.
vec3 environment(vec3 worldPosition, vec3 worldDirection, float roughness) {
  if (hasEnv < 0.5) return skyFallback;
  vec3 direction = worldDirection;
  if (probeRadius > 0.0) {
    vec3 offset = worldPosition - probePosition;
    float b = dot(offset, worldDirection), c = dot(offset, offset) - probeRadius * probeRadius;
    if (c < 0.0) direction = normalize(offset + worldDirection * (sqrt(b * b - c) - b));
  }
  return textureCubeUV(envMap, envRotation * direction, roughness).rgb * envIntensity;
}

void main() {
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  vec2 uv = gl_FragCoord.xy / traceSize;
  float gloss = 1.0 - textureLod(composed, uv, 0.0).a;
  vec4 here = texelFetch(traceBuffer, pixel, 0);
  // A texel where a car shows (negative distance) is no wet receiver (its gloss is the road's beside it).
  if (gloss < 0.02 || here.a < 0.0 || here.a >= skyDistance) { fragColor = vec4(0.0); return; }
  vec3 position = viewPositionAt(uv, here.a);
  // Depth normal from the closer neighbour on each axis (no bleeding across silhouettes).
  ivec2 size = ivec2(traceSize) - 1;
  float l = abs(texelFetch(traceBuffer, clamp(pixel - ivec2(1, 0), ivec2(0), size), 0).a);
  float r = abs(texelFetch(traceBuffer, clamp(pixel + ivec2(1, 0), ivec2(0), size), 0).a);
  float d = abs(texelFetch(traceBuffer, clamp(pixel - ivec2(0, 1), ivec2(0), size), 0).a);
  float u = abs(texelFetch(traceBuffer, clamp(pixel + ivec2(0, 1), ivec2(0), size), 0).a);
  vec2 texel = 1.0 / traceSize;
  vec3 dx = abs(r - here.a) < abs(l - here.a) ? viewPositionAt(uv + vec2(texel.x, 0.0), r) - position
                                             : position - viewPositionAt(uv - vec2(texel.x, 0.0), l);
  vec3 dy = abs(u - here.a) < abs(d - here.a) ? viewPositionAt(uv + vec2(0.0, texel.y), u) - position
                                             : position - viewPositionAt(uv - vec2(0.0, texel.y), d);
  vec3 normal = normalize(cross(dx, dy));
  vec3 view = normalize(position);
  if (dot(normal, view) > 0.0) normal = -normal;
  mat3 toWorld = mat3(rayCameraWorld);
  vec3 worldNormal = toWorld * normal;
  vec3 worldPosition = (rayCameraWorld * vec4(position, 1.0)).xyz;
  if (worldNormal.y > 0.7) {
    // Upward receivers: the ground's own slope (asphalt grain, ripples, rain rings where it pools) bends the receiver's
    // own normal (a banked or sloping road, a ramp keep their tilt; within ~3.6 degrees of level counts as level, so
    // depth noise never wobbles the long reflections); filtered to the ground's metres per trace pixel.
    float footprint = max(length((toWorld * dx).xz), length((toWorld * dy).xz));
    vec2 slope = soraRealGroundSlope(worldPosition, footprint, gloss);
    vec3 tilt = worldNormal.y > 0.998 ? vec3(0.0, 1.0, 0.0) : worldNormal;
    worldNormal = normalize(tilt / tilt.y + vec3(-slope.x, 0.0, -slope.y));
    normal = worldNormal * toWorld;
  }
  vec3 ray = reflect(view, normal);
  float cosine = clamp(dot(normal, -view), 0.0, 1.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - cosine, 5.0);
  // In the grazing view down a soaked street, the peaks in front obscure the low facets
  // that mirror the bright horizon. Leave open water and upright receivers alone.
  float film = smoothstep(${b(W.soakedFrom)}, ${b(W.soakedFull)}, gloss) * (1.0 - smoothstep(${b(W.pooledFrom)}, ${b(W.pooledFull)}, gloss));
  fresnel *= 1.0 - .865 * film * smoothstep(.7, .9, worldNormal.y) * (1.0 - .8 * smoothstep(.08, .52, cosine));

  // Dry stone is no mirror. Its facets spread a reflection over tens of degrees, so a car on it shades the sheen and draws
  // no outline, and at a low angle they hide each other, so it never whitens as a film does. It takes the street's own
  // blurred light, unmarched; the film's band and everything wetter keep the trace.
  float dry = dryScatter * smoothstep(.7, .9, worldNormal.y) * (1.0 - smoothstep(.5, .7, gloss));
  fresnel = mix(fresnel, 0.02 + max(gloss - 0.02, 0.0) * pow(1.0 - cosine, 5.0), dry);

  // March the ray in screen space (perspective-correct depth), clipped to the near plane and to the screen.
  float near = rayProjection[3][2] / (rayProjection[2][2] - 1.0);
  float rayLength = maxDistance;
  if (ray.z > 0.0) rayLength = min(rayLength, (-near * 1.5 - position.z) / ray.z);
  rayLength = max(rayLength, 0.0);
  vec4 h0 = rayProjection * vec4(position, 1.0), h1 = rayProjection * vec4(position + ray * rayLength, 1.0);
  float k0 = 1.0 / h0.w, k1 = 1.0 / h1.w;
  vec2 s0 = (h0.xy * k0 * 0.5 + 0.5) * traceSize, s1 = (h1.xy * k1 * 0.5 + 0.5) * traceSize;
  float q0 = position.z * k0, q1 = (position.z + ray.z * rayLength) * k1;
  vec2 delta = s1 - s0;
  // Shorten to the screen rectangle.
  float tMax = 1.0;
  if (delta.x > 0.0) tMax = min(tMax, (traceSize.x - s0.x) / delta.x); else if (delta.x < 0.0) tMax = min(tMax, -s0.x / delta.x);
  if (delta.y > 0.0) tMax = min(tMax, (traceSize.y - s0.y) / delta.y); else if (delta.y < 0.0) tMax = min(tMax, -s0.y / delta.y);
  float pixels = length(delta) * tMax;
  vec3 hit = vec3(0.0);
  float confidence = 0.0, hitDistance = maxDistance;
  bool lampHit = false;
  float climb = (toWorld * ray).y;
  bool ground = worldNormal.y > .7;
  if (pixels > 1.0 && rayLength > 0.01 && dry < 0.99) {
    // The jitter hides the steps on rough film, whose blur evens it out. Still water shows each ray, and there it drew a
    // halftone along the edge of every reflected roof: the rays of a pool march in step, on smaller steps.
    float still = smoothstep(.9, .97, gloss);
    float jitter = mix(interleavedNoise(gl_FragCoord.xy), .5, still);
    // Rough films blur their reflection over many rows: half the steps at gloss 0.
    float raySteps = max(4.0, floor(steps * (mix(0.5, 1.0, gloss) + .35 * still)));
    float startT = 1.0 / length(delta);
    float previousT = startT, previousZ = here.a;
    vec3 lastSky = vec3(-1.0);
    bool endsInSky = false;
    for (float i = 0.0; i < 64.0; i++) {
      if (i >= raySteps) break;
      float f = (i + jitter) / raySteps;
      float t = startT + (tMax - startT) * f * f;
      vec2 at = s0 + delta * t;
      vec4 scene = texelFetch(traceBuffer, ivec2(min(at, traceSize - 1.0)), 0);
      scene.a = abs(scene.a);
      float rayZ = -mix(q0, q1, t) / mix(k0, k1, t);
      float thickness = max(0.2 + 0.04 * scene.a, (rayZ - previousZ) * 1.5);
      endsInSky = scene.a >= skyDistance;
      if (endsInSky) lastSky = scene.rgb;
      else if (rayZ > scene.a && rayZ - scene.a < thickness) {
        // Bisect between the last miss and this hit.
        float a = previousT, b = t;
        // Still water shows each ray on its own: two more halvings keep neighbours in agreement at thin leaves and rails.
        int halvings = gloss > .93 ? 6 : 4;
        for (int j = 0; j < 6; j++) {
          if (j >= halvings) break;
          float m = 0.5 * (a + b);
          vec2 mAt = s0 + delta * m;
          float mScene = abs(texelFetch(traceBuffer, ivec2(min(mAt, traceSize - 1.0)), 0).a);
          float mRay = -mix(q0, q1, m) / mix(k0, k1, m);
          if (mRay > mScene) b = m; else a = m;
        }
        // Recheck the refined point: a ray that slipped behind a thin object is a miss, not a smear of it.
        vec2 hitAt = s0 + delta * b;
        float hitRay = -mix(q0, q1, b) / mix(k0, k1, b);
        vec4 surface = texelFetch(traceBuffer, ivec2(min(hitAt, traceSize - 1.0)), 0);
        float hitSigned = surface.a, hitScene = abs(hitSigned);
        // Four bisections reduce the depth interval sixteenfold. Carrying
        // the coarse thickness forward glued distant signs to foreground rails.
        float fine = max(.065 + .012 * hitScene, abs(rayZ - previousZ) * .1);
        if (abs(hitRay - hitScene) > fine) { previousT = t; previousZ = rayZ; continue; }
        // With the lens near the road a ray skims it for metres and meets the asphalt it left, as unlit asphalt: a black
        // band under the horizon. A fallen leaf is drawn a centimetre or two above the film it is stuck to, and still
        // water mirrored that gap as a slab under every leaf. Until the ray has climbed clear of the road, go on to what
        // stands beyond; a wall's foot is found again one step later, just inside it.
        float travelled = rayLength * b * k1 / mix(k0, k1, b);
        if (ground && hitSigned > 0.0 && climb * travelled < .03 + .006 * travelled) { previousT = t; previousZ = rayZ; continue; }
        vec2 hitUv = hitAt / traceSize;
        // What it hit is a car where the trace shows one (negative: carLayerInFront, as the composite).
        // A car's lit lens (the trace holds its HDR red): its light is the trace's here, not the analytic streak's.
        bool carHit = hitSigned < 0.0;
        vec3 lens = surface.rgb;
        lampHit = carHit && lens.r > lampRadiance && lens.r > 4.0 * max(lens.g, lens.b);
        // The filtered depth changes abruptly at car silhouettes and
        // foreground edges. Take the entire sample from the hit side there.
        vec4 filtered = textureLod(traceBuffer, hitUv, 0.0);
        float discontinuity = abs(filtered.a - hitSigned) / (.04 + .012 * hitScene);
        hit = mix(filtered.rgb, lens, smoothstep(.35, 1.5, discontinuity));
        // A car cell's light, hue kept, eases from carCeiling.x toward carCeiling.y: a small very bright lens (the car
        // layer's lamp radiance, when it hands the trace one) can neither blow out nor feed the pyramid a hot spot; the
        // lamp's light on the film is the analytic streak's (CARS owns it; ownership agreed after m3b).
        float peak = max(hit.r, max(hit.g, hit.b));
        if (carHit && peak > carCeiling.x) {
          float over = peak - carCeiling.x, room = max(carCeiling.y - carCeiling.x, 1e-3);
          hit *= (carCeiling.x + over / (1.0 + over / room)) / peak;
        }
        // b is linear in screen space; the ray's own parameter follows 1/w (perspective): u = b k1 / mix(k0, k1, b).
        hitDistance = rayLength * b * k1 / mix(k0, k1, b);
        vec2 edge = min(hitUv, 1.0 - hitUv);
        confidence = smoothstep(0.0, 0.05, min(edge.x, edge.y)) * (1.0 - smoothstep(0.75, 1.0, hitDistance / maxDistance));
        break;
      }
      previousT = t; previousZ = rayZ;
    }
    // A ray that leaves the screen over open sky reflects that sky; one that went behind something is a miss.
    if (confidence == 0.0 && endsInSky) { hit = lastSky; confidence = 1.0; }
  }
  confidence *= (1.0 - smoothstep(0.1, 0.5, ray.z)) * (1.0 - dry);
  // Alpha: the receiver-to-hit distance (metres; non-zero marks a receiver), which sets the stretch of its reflection;
  // negative where the reflection is (confidently) of a car's lit lens, for the late layer's ownership rule.
  float receiver = max(hitDistance, 0.01);
  // The wet street shades the lamp cores in its own material. Avoid laying the full white
  // bulb over the painted fragments a second time. Keep the darker building shapes intact.
  // The cube-UV lookup uses explicit gradients. Fully resolved hits,
  // including open sky, can skip the parallax correction and both mips.
  if (confidence < 1.0) {
    float roughness = 1.0 - gloss;
    vec3 fallback = environment(worldPosition, toWorld * ray, max(roughness, soraRealGroundMissRoughness(gloss)));
    hit = mix(fallback, hit, confidence);
  }
  vec3 reflected = fresnel * hit;
  float excess = max(dot(reflected, vec3(.21, .72, .07)) - .055, 0.);
  reflected /= 1. + film * smoothstep(.7, .9, worldNormal.y) * 3.75 * excess;
  fragColor = vec4(reflected, lampHit && confidence > 0.5 ? -receiver : receiver);
}
`;
}

/**
 * How far a film spreads its reflection sideways, as a tangent per unit of the view's downward sine: the facets of the
 * lamps' own images (lamp-image.ts), whose GGX slope along one axis stays within twice its width four times in five.
 * A facet tilted by s across the view turns the ray by 2 s sin(elevation). Standing water has no such facets.
 */
const FILM_SIDEWAYS_GLSL = /* glsl */ `
uniform float sideScatter;
float filmSideways(float gloss) {
  return sideScatter * smoothstep(${b(W.filmFrom)}, ${b(W.filmFull)}, gloss) * (1.0 - smoothstep(${b(W.pooledFrom)}, ${b(W.pooledFull)}, gloss))
    * 4.0 * ${LAMP_WATER.film.toFixed(4)} * mix(1.0, .577, smoothstep(.74, .965, gloss));
}
`;

/** One level of the vertical-only blur pyramid (level k: H / 4^k rows, a blur of about 4^k trace rows): a quarter of the rows, a 4-row tent down and a narrow 3-column tent across. */
export const STRETCH_FRAGMENT = /* glsl */ `
uniform sampler2D source;
uniform vec2 sourceTexel;
uniform float across;
uniform float firstLevel;
uniform sampler2D composed;
uniform sampler2D traceBuffer;
uniform mat4 rayCameraWorld, rayInverseProjection;
uniform float focalPx;
out vec4 fragColor;
` + FILM_SIDEWAYS_GLSL + /* glsl */ `
// The unblurred reflections carry the (signed) hit distance in alpha: as a source they count as a receiver mask (0/1),
// decoded per texel before the two rows are blended (a filtered signed distance could cancel).
vec4 decoded(ivec2 p) { vec4 s = texelFetch(source, clamp(p, ivec2(0), textureSize(source, 0) - 1), 0); return vec4(s.rgb, s.a != 0.0 ? 1.0 : 0.0); }
vec4 tap(vec2 uv) {
  if (firstLevel < 0.5) return textureLod(source, uv, 0.0);
  vec2 p = uv * vec2(textureSize(source, 0)) - 0.5;
  ivec2 i = ivec2(floor(p));
  float f = p.y - floor(p.y);
  return mix(decoded(i), decoded(i + ivec2(0, 1)), f);
}
void main() {
  // The first level also spreads the reflection across, as the film's facets do. The eight rows take different columns,
  // so the same 24 samples stand evenly over the whole spread and a mirrored edge falls off without steps or noise. What
  // a sample mirrors sets its own reach: a car at two metres keeps a tighter edge than the street behind it.
  float side = 0.0, eye = 0.0;
  if (firstLevel > 0.5 && sideScatter > 0.0) {
    eye = texelFetch(traceBuffer, ivec2(vUv * vec2(textureSize(traceBuffer, 0))), 0).a;
    float gloss = 1.0 - textureLod(composed, vUv, 0.0).a;
    if (eye > 0.0 && gloss > ${b(W.filmFrom)}) {
      vec3 ray = normalize(mat3(rayCameraWorld) * (rayInverseProjection * vec4(vUv * 2.0 - 1.0, 0.0, 1.0)).xyz);
      side = min(48.0, focalPx * filmSideways(gloss) * max(-ray.y, 0.0));
    }
  }
  if (side > 1.0) {
    ivec2 size = textureSize(source, 0) - 1, base = ivec2(floor(vUv * vec2(textureSize(source, 0)) - vec2(0.0, 3.5)));
    vec4 spread = vec4(0.0);
    float cover = 0.0;
    for (int y = 0; y < 8; y++) {
      float row = (y < 4 ? float(2 * y + 1) : float(15 - 2 * y)) / 96.0;
      // Bit-reversed rows: neighbours in the spread come from rows far apart, light and heavy in turn.
      float stagger = (float((y & 1) * 4 + (y & 2) + (y >> 2)) + 0.5) / 8.0 - 0.5;
      for (int x = -1; x < 2; x++) {
        float u = (float(x) + stagger) / 1.5;
        vec4 s = texelFetch(source, clamp(base + ivec2(int(floor(u * side + 0.5)), y), ivec2(0), size), 0);
        if (s.a == 0.0) continue;
        float reach = 1.0 + eye / abs(s.a);
        spread += row * reach * max(0.0, 1.0 - abs(u) * reach) * vec4(s.rgb, 1.0);
        cover += row;
      }
    }
    if (spread.a > 0.0) { fragColor = vec4(spread.rgb / spread.a, 1.0) * cover; return; }
  }
  // Eight source rows under this row (a tent 1 3 5 7 7 5 3 1), three columns (1 2 1) across.
  vec4 sum = vec4(0.0);
  for (int y = 0; y < 8; y++) {
    float dy = (float(y) - 3.5) * sourceTexel.y;
    float wy = (y < 4 ? float(2 * y + 1) : float(15 - 2 * y)) / 32.0;
    sum += wy * (0.5 * tap(vUv + vec2(0.0, dy)) + 0.25 * tap(vUv + vec2(-across * sourceTexel.x, dy))
      + 0.25 * tap(vUv + vec2(across * sourceTexel.x, dy)));
  }
  fragColor = sum;
}
`;

/**
 * The reflections onto the wet receivers at output size (level picked from the film roughness and distance), plus the
 * combined world/car depth for the late layer's depth test.
 */
export function reflectComposeFragment(carLayerGlsl: string, levels: number): string {
  const samplers = Array.from({ length: levels }, (_, i) => `uniform sampler2D level${i + 1};`).join('\n');
  const picks = Array.from({ length: levels - 1 }, (_, i) => `  if (i == ${i + 1}) return textureLod(level${i + 1}, uv, 0.0);`).join('\n');
  return COMMON + carLayerGlsl + /* glsl */ `
uniform sampler2D composed;
uniform sampler2D worldDepth;
uniform vec2 depthJitter;
uniform sampler2D level0;
${samplers}
uniform vec4 worldRect;
uniform vec2 projection;
uniform vec2 traceSize;
uniform float focalPx;
uniform vec2 gatherRoughness;
uniform float reflections;
uniform float stretch;
uniform vec2 soakedTail;    // ROAD (ground-detail.ts realSoakedTail): the soaked film's long columns, gain and ceiling
uniform float maxDistance;
uniform int debugView;
uniform sampler2D airMap;      // occlusion and world view distance
uniform float aoDebugScale;
${VOLUME_COMPOSE_GLSL}
${WET_RESOLVE_GLSL}
${FILM_SIDEWAYS_GLSL}
out vec4 fragColor;
vec4 levelAt(int i, vec2 uv) {
${picks}
  return textureLod(level${levels}, uv, 0.0);
}
void main() {
  vec4 base = textureLod(composed, vUv, 0.0);
  float rawDepth = textureLod(worldDepth, depthUv(vUv, worldRect, depthJitter), 0.0).r;
  float worldZ = viewDistance(rawDepth, projection);
  float carZ = carLayerDistanceAt(gl_FragCoord.xy);
  float depth = carLayerInFront(carZ, worldZ) ? 0.5 * (projection.y / carZ - projection.x) + 0.5 : rawDepth;
  gl_FragDepth = depth;
  float gloss = 1.0 - base.a;
  vec3 colour = debugView == 0 ? base.rgb : debugView == 1 ? vec3(gloss) * 0.4 : vec3(0.0);
  // The receiver's own (unblurred) reflection, over the receivers among its 3 x 3 nearest trace texels. Bilinear over
  // 2 x 2 showed the half-resolution trace on still water: every roof and rail it mirrored ran in stairs. The quadratic
  // spline has no corners at the texels, and hides the march's checkers too.
  vec2 at = vUv * traceSize;
  ivec2 corner = ivec2(floor(at)) - 1;
  vec2 f = fract(at) - 0.5;
  vec3 columns = vec3(0.5 * (0.5 - f.x) * (0.5 - f.x), 0.75 - f.x * f.x, 0.5 * (0.5 + f.x) * (0.5 + f.x));
  vec3 rows = vec3(0.5 * (0.5 - f.y) * (0.5 - f.y), 0.75 - f.y * f.y, 0.5 * (0.5 + f.y) * (0.5 + f.y));
  vec4 ownSum = vec4(0.0);
  float distanceSum = 0.0, carSum = 0.0;
  for (int k = 0; k < 9; k++) {
    if (reflections <= 0.0 || (gloss <= 0.02 && debugView != 3)) break;
    ivec2 offset = ivec2(k % 3, k / 3);
    vec4 s = texelFetch(level0, clamp(corner + offset, ivec2(0), ivec2(traceSize) - 1), 0);
    float w = columns[offset.x] * rows[offset.y] * (s.a != 0.0 ? 1.0 : 0.0);
    ownSum += w * vec4(s.rgb, 1.0);
    distanceSum += w * abs(s.a);
    carSum += s.a < 0.0 ? w : 0.0;
  }
  vec4 own = ownSum.a > 1e-3 ? vec4(ownSum.rgb / ownSum.a, distanceSum / ownSum.a) : vec4(0.0);
  float carShare = 0.0;
  // Debug 3: receivers by ray result: green = hit (brighter = nearer), blue = a car's lit lens, red = miss or open sky.
  if (debugView == 3 && own.a > 0.0) colour = carSum > 0.5 * ownSum.a ? vec3(0.1, 0.2, 0.9) : own.a >= maxDistance * 0.999 ? vec3(0.4, 0.0, 0.0) : vec3(0.0, 0.4 * (1.0 - own.a / maxDistance), 0.0);
  if (gloss > 0.02 && reflections > 0.0 && own.a > 0.0) {
    carShare = carSum / ownSum.a;
    // Image-space gathering: the reflection's footprint grows with the film's roughness and with the distance from
    // the receiver to what it mirrors (own.a), relative to the eye's distance; the pyramid only stretches it down
    // the screen (grazing wet road), widening it a little across.
    float r = mix(gatherRoughness.x, gatherRoughness.y, gloss);
    float major = clamp(stretch * 2.0 * r * r * focalPx * own.a / (worldZ + own.a), 1.0, ${4 ** levels}.0);
    float level = clamp(0.5 * log2(major), 0.0, ${levels - 1}.999);
    // The spread across is drawn in the first level. Where it is wider than a trace pixel the sharp image gives way to it.
    float sideways = filmSideways(gloss);
    if (sideways > 0.0 && level < 1.0) {
      vec3 ray = normalize(mat3(rayCameraWorld) * (rayInverseProjection * vec4(vUv * 2.0 - 1.0, 0.0, 1.0)).xyz);
      level = max(level, min(1.0, .4 * focalPx * sideways * max(-ray.y, 0.0) * own.a / (worldZ + own.a)));
    }
    int lo = int(floor(level));
    vec4 a = lo == 0 ? vec4(own.rgb, 1.0) : levelAt(lo, vUv);
    vec4 b = levelAt(lo + 1, vUv);
    vec3 ra = a.rgb / max(a.a, 1e-3), rb = b.rgb / max(b.a, 1e-3);
    vec3 gathered = mix(ra, rb, fract(level));
    // A broad lobe from the roughest facets. Keep short paths (rails,
    // wheels, overhanging eaves) local and conserve their reflected energy.
    float soaked = soakedTail.x * smoothstep(${b(W.soakedFrom)}, ${b(W.soakedFull)}, gloss) * (1.0 - smoothstep(${b(W.pooledFrom)}, ${b(W.pooledFull)}, gloss));
    if (soaked > 0.0 && (debugView == 0 || debugView == 2)) {
      vec4 t = levelAt(${levels}, vUv);
      vec3 rt = t.rgb / max(t.a, 1e-3);
      float tail = min(.42, soaked * (.1 + .34 * smoothstep(.7, 12., own.a))) * (1. - carShare);
      gathered = mix(gathered, rt / (1.0 + dot(rt, vec3(0.2126, 0.7152, 0.0722)) / soakedTail.y), tail);
    }
    // Resolve the analytical street lamps already present in the surface
    // and the screen-space image together. The vehicle layer has zero gloss.
    if (debugView == 0 || debugView == 2) {
      colour = resolveWetStreet(colour, gathered, own.rgb, reflections * gloss, gloss, worldZ, major, carShare);
    }
  }
  // Debug 4: ownership: red = the trace's lamp share (streaks blended by DST_ALPHA give way), green = gloss.
  if (debugView == 4) colour = vec3(carShare, gloss, 0.0) * 0.5;
  // Debug 5: the ambient occlusion the next world pass reads (white open, black closed).
  if (debugView == 5) colour = vec3(textureLod(airMap, vUv, 0.0).r) * aoDebugScale;
  if (volumeOn && debugView == 0) {
    // A wheel and its wet contact patch look through the same short
    // column of illuminated air. Fading the haze on the car alone left
    // a bright gap under the tyres when looking into the low beams.
    float z = carLayerFrontDepth(carZ, worldZ);
    float rain = smoothstep(.45, .94, soraRealWet) * smoothstep(.01, .28, soraRealRain);
    float share = carLayerInFront(carZ, worldZ) ? smoothstep(6., 14., carZ) : 1.;
    float closeAir = .09 * smoothstep(.5, 2.5, z) + .91 * smoothstep(3.5, 11., z);
    share = mix(share, closeAir, rain * (1. - smoothstep(5., 9., z)));
    if (share > 0.) colour += share * volumeRadiance(at - 0.5, z);
  }
  // Alpha: 1 - the share of this receiver's reflection that mirrors a car's lit lens. Late-layer lamp reflections
  // (tail streaks) blend as src x DST_ALPHA + dst, so each receiver gets a lamp's light from one owner: the trace where
  // it saw the lens, the analytic streak elsewhere (the dark body's mirror image never hides a streak).
  fragColor = vec4(colour, 1.0 - carShare);
}
`;
}

/** Bloom: the first downsample (13 taps, Karis partial averages against fireflies). */
export const BLOOM_DOWN_FRAGMENT = COMMON + /* glsl */ `
uniform sampler2D source;
uniform vec2 sourceTexel;
uniform float karis;
uniform float knee;
out vec4 fragColor;
// First level: a soft knee, c x L / (L + knee): lamps keep their energy, dim mid-tones barely glow (no lifted blacks).
vec3 tap(vec2 o) {
  vec3 c = textureLod(source, vUv + o * sourceTexel, 0.0).rgb;
  if (karis < 0.5 || knee <= 0.0) return c;
  float l = lumaOf(c);
  return c * (l / (l + knee));
}
vec3 group(vec3 a, vec3 b, vec3 c, vec3 d) {
  vec4 sum = vec4(0.0);
  vec3 s[4] = vec3[4](a, b, c, d);
  for (int i = 0; i < 4; i++) { float w = karis > 0.5 ? 1.0 / (1.0 + lumaOf(s[i])) : 1.0; sum += vec4(s[i] * w, w); }
  return sum.rgb / sum.a;
}
void main() {
  vec3 a = tap(vec2(-2.0, 2.0)), b = tap(vec2(0.0, 2.0)), c = tap(vec2(2.0, 2.0));
  vec3 d = tap(vec2(-2.0, 0.0)), e = tap(vec2(0.0, 0.0)), f = tap(vec2(2.0, 0.0));
  vec3 g = tap(vec2(-2.0, -2.0)), h = tap(vec2(0.0, -2.0)), i = tap(vec2(2.0, -2.0));
  vec3 j = tap(vec2(-1.0, 1.0)), k = tap(vec2(1.0, 1.0)), l = tap(vec2(-1.0, -1.0)), m = tap(vec2(1.0, -1.0));
  vec3 colour = group(j, k, l, m) * 0.5 + (group(a, b, d, e) + group(b, c, e, f) + group(d, e, g, h) + group(e, f, h, i)) * 0.125;
  fragColor = vec4(min(colour, vec3(64000.0)), 1.0);
}
`;

/**
 * Temporal anti-aliasing with upscaling (option `pipeline.aa` = 2): the world is drawn with a Halton sub-pixel jitter
 * at a dynamic scale; each output pixel gathers the 3 x 3 jittered world samples around it (Blackman-Harris weights by
 * their distance in unjittered world pixels), reprojects last frame's output from the nearest depth (camera-only
 * motion: the world pass has no cars), clips it to the neighbourhood's YCoCg variance box and blends.
 */
export const TEMPORAL_FRAGMENT = COMMON + /* glsl */ `
uniform sampler2D worldColor;
uniform sampler2D worldDepth;
uniform sampler2D history;
uniform vec4 worldRect;
uniform vec2 worldSize;
uniform vec2 outputSize;
uniform vec2 jitter;
uniform mat3 tapWeights;
uniform mat4 currentToWorld;
uniform mat4 previousViewProjection;
uniform float historyValid;
uniform float feedback;
out vec4 fragColor;
vec3 toYCoCg(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 fromYCoCg(vec3 c) { return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
vec3 historyAt(vec2 uv) {
  // Catmull-Rom in 5 bilinear taps.
  vec2 position = uv * outputSize, centre = floor(position - 0.5) + 0.5, f = position - centre;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2, tc12 = (centre + w2 / w12) / outputSize, tc0 = (centre - 1.0) / outputSize, tc3 = (centre + 2.0) / outputSize;
  vec3 result = textureLod(history, vec2(tc12.x, tc0.y), 0.0).rgb * (w12.x * w0.y)
    + textureLod(history, vec2(tc0.x, tc12.y), 0.0).rgb * (w0.x * w12.y)
    + textureLod(history, tc12, 0.0).rgb * (w12.x * w12.y)
    + textureLod(history, vec2(tc3.x, tc12.y), 0.0).rgb * (w3.x * w12.y)
    + textureLod(history, vec2(tc12.x, tc3.y), 0.0).rgb * (w12.x * w3.y);
  float weight = (w12.x * w0.y) + (w0.x * w12.y) + (w12.x * w12.y) + (w3.x * w12.y) + (w12.x * w3.y);
  return max(result / weight, vec3(0.0));
}
void main() {
  // This output pixel's centre in (unjittered) world pixels; world texel k holds the scene at k + .5 - jitter.
  vec2 at = vUv * worldSize;
  // The history target starts at (0,0). At 1:1 and sub-half-pixel jitter
  // the centre is always closest, including clamped taps at the borders.
  bool oneToOne = all(equal(worldSize, outputSize)) && all(lessThan(abs(jitter), vec2(0.5)));
  ivec2 base = oneToOne ? ivec2(gl_FragCoord.xy) : ivec2(floor(at + jitter));
  ivec2 limit = ivec2(worldSize) - 1;
  vec3 sum = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0);
  float weights = 0.0, closest = 1.0, glossAlpha = 1.0, nearestDistance = 1e9;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 texel = clamp(base + ivec2(x, y), ivec2(0), limit);
    vec4 sampleColour = texelFetch(worldColor, texel, 0);
    float w;
    if (oneToOne) {
      ivec2 tap = texel - base + 1;
      w = tapWeights[tap.y][tap.x];
      if (x == 0 && y == 0) glossAlpha = sampleColour.a;
    } else {
      vec2 offset = vec2(texel) + 0.5 - jitter - at;
      float d2 = dot(offset, offset);
      w = exp(-2.29 * d2);
      if (d2 < nearestDistance) { nearestDistance = d2; glossAlpha = sampleColour.a; }
    }
    vec3 c = toYCoCg(compressHdr(sampleColour.rgb));
    sum += c * w; weights += w; m1 += c; m2 += c * c;
    closest = min(closest, texelFetch(worldDepth, texel, 0).r);
  }
  vec3 current = sum / max(weights, 1e-4);
  vec3 mean = m1 / 9.0, sigma = sqrt(max(m2 / 9.0 - mean * mean, 0.0));
  vec3 lo = mean - 1.25 * sigma, hi = mean + 1.25 * sigma;
  // Reproject the output pixel with the nearest depth around it (camera motion only).
  vec4 worldPosition = currentToWorld * vec4(vUv * 2.0 - 1.0, closest * 2.0 - 1.0, 1.0);
  worldPosition /= worldPosition.w;
  // (The sky reprojects as its far-plane point: 1 m of travel moves it by a fraction of a pixel.)
  vec4 previous = previousViewProjection * worldPosition;
  vec2 previousUv = previous.xy / previous.w * 0.5 + 0.5;
  bool inside = all(greaterThan(previousUv, vec2(0.0))) && all(lessThan(previousUv, vec2(1.0)));
  vec3 result = current;
  if (historyValid > 0.5 && inside && previous.w > 0.0) {
    vec3 past = toYCoCg(compressHdr(historyAt(previousUv)));
    // Clip toward the neighbourhood mean (not a plain clamp: keeps hue).
    vec3 centre = 0.5 * (hi + lo), extent = 0.5 * (hi - lo) + 1e-4, v = past - centre;
    vec3 units = abs(v / extent);
    float scale = max(units.x, max(units.y, units.z));
    if (scale > 1.0) past = centre + v / scale;
    float motion = length((vUv - previousUv) * outputSize);
    float alpha = clamp(feedback + motion * 0.02, feedback, max(feedback, 0.5));
    // Upscaling: where no current sample lies near this pixel, lean on history a little more.
    alpha *= clamp(weights / 1.2, 0.35, 1.0);
    result = mix(past, current, alpha);
  }
  fragColor = vec4(expandHdr(fromYCoCg(result)), glossAlpha);
}
`;
