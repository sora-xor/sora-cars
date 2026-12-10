import * as THREE from 'three';
import { REAL_AO_ESTIMATE_GLSL, REAL_AO_LOOKUP_GLSL } from './ao';
import { bandGlsl as b, WATER_BANDS as W } from './ground-detail';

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
` + RESOLVE_WORLD + /* glsl */ `
void main() {
  vec4 world = fromWorld > 0.5 ? resolveWorld(vUv) : textureLod(resolved, vUv, 0.0);
  float worldZ = viewDistance(textureLod(worldDepth, depthUv(vUv, worldRect, depthJitter), 0.0).r, projection);
  vec4 car = carLayerAt(gl_FragCoord.xy, worldZ);
  // Alpha stays 1 - gloss of the world; a car cell is matte.
  fragColor = vec4(car.rgb + world.rgb * (1.0 - car.a), mix(world.a, 1.0, car.a));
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

/**
 * The output: glare, exposure, grade, the one tone map, grain. Over the pixel cars (in front of the world) the glare is
 * the narrow lobe's first level only: a lamp's wide haze lies on the street around a car, never over its cells, and
 * neither the halation, the grain nor the dither touches their cells (round 27: their finished colours stay exact).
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
uniform int tone;
uniform float grain;
uniform float grainClump;
uniform sampler2D grainTexture;
uniform vec2 grainOffset;
uniform float grainUnit;
uniform float vignette;
uniform float veil;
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
void main() {
  vec3 glare = vec3(0.0);
  float flare = 0.0;
  bool glows = bloomCore > 0.0 || bloomWide > 0.0;
  // Where a pixel car shows: the glare narrows there, and the veil and the chroma toe leave its finished colours alone.
  float carZ = (glows && (carGlare < 1.0 || veil > 0.0)) || chromaToe > 0.0 || grain > 0.0 || dither > 0.0
    ? carLayerDistanceAt(gl_FragCoord.xy) : 0.0;
  float onCar = carLayerInFront(carZ, viewDistance(textureLod(worldDepth, depthUv(vUv, worldRect, depthJitter), 0.0).r, projection)) ? 1.0 : 0.0;
  if (glows) {
    glare = bloomCore * textureLod(bloom0, vUv, 0.0).rgb;
    float spread = mix(1.0, carGlare, onCar);
    if (spread > 0.0) {
      vec3 near = bicubic(bloom1, vUv) + bicubic(bloom2, vUv);
      glare += spread * (bloomCore * near + bloomWide * (bicubic(bloom3, vUv) + bicubic(bloom4, vUv) + bicubic(bloom5, vUv)));
      // Halation: light through the emulsion, back off the film base, into the red layer: a warm rim a few pixels wide
      // about each bright lamp and sky edge, never on the pixel cars (spread 0 over them by default).
      glare += spread * halation * realGradeLuma(near) * halationTint;
    }
    // The lens's veiling glare: the frame's light (its smallest bloom level, nine taps for its mean), scattered evenly
    // and without colour; the pixel cars keep their finished colours.
    if (veil > 0.0) {
      vec3 sum = vec3(0.0);
      for (int i = 0; i < 9; i++) sum += textureLod(bloom5, vec2(float(i - (i / 3) * 3) + 0.5, float(i / 3) + 0.5) / 3.0, 0.0).rgb;
      flare = veil * realGradeLuma(sum / 9.0) * (1.0 - onCar);
    }
  }
  vec3 colour = (textureLod(hdr, vUv, 0.0).rgb + glare + flare) * exposure;
  vec2 centred = (vUv - 0.5) * vec2(resolution.x / resolution.y, 1.0);
  colour *= 1.0 - vignette * smoothstep(0.35, 1.25, length(centred));
  // The grade before the curve: contrast about mid grey on luminance (deeper blacks, brighter practicals) and
  // saturation about luminance.
  colour = realGrade(colour, contrast, saturation);
  // The chroma toe: the deepest darks lose their colour toward black, as film's and the eye's do (not the cars).
  if (chromaToe > 0.0) {
    float l = realGradeLuma(colour);
    colour = mix(colour, vec3(l), (1.0 - smoothstep(0.0, chromaToe, l)) * (1.0 - onCar));
  }
  colour = tone == 0 ? NeutralToneMapping(colour) : tone == 1 ? ACESFilmicToneMapping(colour) : AgXToneMapping(colour);
  colour = srgbOetf(clamp(colour, 0.0, 1.0));
  if (grainClump > 0.0) {
    // Film grain (critique 2 B9): clumps about 2-3 px across from the grain tile at a new offset each frame, very
    // slightly coloured, strongest in the low mid-tones and nearly absent in black and in the highlights. Unit
    // variance x .41 matches the white noise's spread at its peak.
    ivec2 at = ivec2(mod(gl_FragCoord.xy + grainOffset, vec2(textureSize(grainTexture, 0))));
    vec3 clump = texelFetch(grainTexture, at, 0).rgb * grainUnit - 128.0 / 255.0 * grainUnit;
    float l = lumaOf(colour);
    colour += clump * (0.41 * grain * smoothstep(0.0, 0.2, l) * (1.0 - smoothstep(0.4, 0.95, l))) * (1.0 - onCar);
  } else {
    // Fine luminance grain, strongest in the mid tones, new each frame (per-pixel white noise).
    float noise = hash(gl_FragCoord.xy + vec2(frame * 37.0, frame * 17.0)) + hash(gl_FragCoord.xy * 1.37 + frame) - 1.0;
    float mid = 4.0 * lumaOf(colour) * (1.0 - lumaOf(colour));
    colour += noise * grain * (0.25 + 0.75 * mid) * (1.0 - onCar);
  }
  // The grain fades to nothing in black, so the dark sky's slow gradients still quantized into rings: a triangular
  // dither of one 8-bit step, new each frame, breaks them up (invisible as noise; not on the pixel cars).
  if (dither > 0.0) {
    vec2 seed = gl_FragCoord.xy + vec2(frame * 5.3, frame * 11.7);
    colour += dither * (1.0 - onCar) * (hash(seed * 0.71) + hash(seed * 1.13 + 19.0) - 1.0) / 255.0;
  }
  fragColor = vec4(colour, 1.0);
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
` + REAL_AO_LOOKUP_GLSL + REAL_AO_ESTIMATE_GLSL + /* glsl */ `
void main() {
  // Trace texel centres are the march's convention (uv = fragment / trace size; odd output sizes included).
  vec2 uv = gl_FragCoord.xy / traceSize;
  vec3 radiance = textureLod(composed, uv, 0.0).rgb;
  float worldZ = viewDistance(textureLod(worldDepth, depthUv(uv, worldRect, depthJitter), 0.0).r, projection);
  // The world's occlusion (r, 1 open) and its view distance (g) here, blended with the last frame's where it agrees.
  float ao = 1.0;
  float aoZ = aoDistance(uv);
  if (aoState.x > 0.5 && aoZ < aoState.w) {
    ao = soraAoEstimate(uv, aoZ, gl_FragCoord.xy);
    if (aoState.y > 0.5) {
      float past = soraAoLookup(aoHistory, aoToHistory * vec4(aoView(uv, aoZ), 1.0), 1.0 / traceSize, -1.0);
      if (past >= 0.0) ao = mix(past, ao, aoState.z);
    }
  }
  aoColour = vec4(ao, aoZ, 0.0, 1.0);
  // The nearest car cell among the output pixels this texel covers (carSpan x carSpan, the trace's divisor), so
  // one-cell lamps and rails stay hittable.
  // Output pixel centres inside this texel: [ceil(start - .5), ceil(end - .5)) per axis (odd sizes included).
  float carZ = 0.0, carWorldZ = worldZ;
  vec2 ratio = outputSize / traceSize;
  ivec2 first = ivec2(ceil((gl_FragCoord.xy - 0.5) * ratio - 0.5)), last = ivec2(ceil((gl_FragCoord.xy + 0.5) * ratio - 0.5)) - 1;
  vec2 carPx = gl_FragCoord.xy * ratio;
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
  vec4 carRadiance = carLayerRadianceAt(carPx, carWorldZ);
  if (carZ > 0.0 && carRadiance.a > 0.0 && carRadianceOn > 0.5) radiance = carRadiance.rgb;
#endif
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
  float roughness = 1.0 - gloss;
  vec3 fallback = environment(worldPosition, toWorld * ray, max(roughness, soraRealGroundMissRoughness(gloss)));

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
  if (pixels > 1.0 && rayLength > 0.01) {
    float jitter = interleavedNoise(gl_FragCoord.xy);
    // Rough films blur their reflection over many rows: half the steps at gloss 0.
    float raySteps = max(4.0, floor(steps * mix(0.5, 1.0, gloss)));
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
        for (int j = 0; j < 4; j++) {
          float m = 0.5 * (a + b);
          vec2 mAt = s0 + delta * m;
          float mScene = abs(texelFetch(traceBuffer, ivec2(min(mAt, traceSize - 1.0)), 0).a);
          float mRay = -mix(q0, q1, m) / mix(k0, k1, m);
          if (mRay > mScene) b = m; else a = m;
        }
        // Recheck the refined point: a ray that slipped behind a thin object is a miss, not a smear of it.
        vec2 hitAt = s0 + delta * b;
        float hitRay = -mix(q0, q1, b) / mix(k0, k1, b);
        float hitSigned = texelFetch(traceBuffer, ivec2(min(hitAt, traceSize - 1.0)), 0).a, hitScene = abs(hitSigned);
        if (abs(hitRay - hitScene) > thickness) { previousT = t; previousZ = rayZ; continue; }
        vec2 hitUv = hitAt / traceSize;
        // What it hit is a car where the trace shows one (negative: carLayerInFront, as the composite).
        // A car's lit lens (the trace holds its HDR red): its light is the trace's here, not the analytic streak's.
        bool carHit = hitSigned < 0.0;
        vec3 lens = texelFetch(traceBuffer, ivec2(min(hitAt, traceSize - 1.0)), 0).rgb;
        lampHit = carHit && lens.r > lampRadiance && lens.r > 4.0 * max(lens.g, lens.b);
        hit = textureLod(traceBuffer, hitUv, 0.0).rgb;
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
  confidence *= 1.0 - smoothstep(0.1, 0.5, ray.z);
  // Alpha: the receiver-to-hit distance (metres; non-zero marks a receiver), which sets the stretch of its reflection;
  // negative where the reflection is (confidently) of a car's lit lens, for the late layer's ownership rule.
  float receiver = max(hitDistance, 0.01);
  fragColor = vec4(fresnel * mix(fallback, hit, confidence), lampHit && confidence > 0.5 ? -receiver : receiver);
}
`;
}

/** One level of the vertical-only blur pyramid (level k: H / 4^k rows, a blur of about 4^k trace rows): a quarter of the rows, a 4-row tent down and a narrow 3-column tent across. */
export const STRETCH_FRAGMENT = /* glsl */ `
uniform sampler2D source;
uniform vec2 sourceTexel;
uniform float across;
uniform float firstLevel;
out vec4 fragColor;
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
uniform sampler2D aoDebug;      // debug 5: the world's ambient occlusion (r), x aoDebugScale (1 / the frame's exposure)
uniform float aoDebugScale;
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
  // The receiver's own (unblurred) reflection: bilinear over the receivers among its 2 x 2 nearest trace texels (no
  // half-resolution blocks or march-jitter checkers on sharp films).
  vec2 at = vUv * traceSize - 0.5;
  ivec2 corner = ivec2(floor(at));
  vec2 f = at - floor(at);
  vec4 ownSum = vec4(0.0);
  float distanceSum = 0.0, carSum = 0.0;
  for (int k = 0; k < 4; k++) {
    if (reflections <= 0.0 || (gloss <= 0.02 && debugView != 3)) break;
    ivec2 offset = ivec2(k & 1, k >> 1);
    vec4 s = texelFetch(level0, clamp(corner + offset, ivec2(0), ivec2(traceSize) - 1), 0);
    float w = (offset.x == 1 ? f.x : 1.0 - f.x) * (offset.y == 1 ? f.y : 1.0 - f.y) * (s.a != 0.0 ? 1.0 : 0.0);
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
    int lo = int(floor(level));
    vec4 a = lo == 0 ? vec4(own.rgb, 1.0) : levelAt(lo, vUv);
    vec4 b = levelAt(lo + 1, vUv);
    vec3 ra = a.rgb / max(a.a, 1e-3), rb = b.rgb / max(b.a, 1e-3);
    if (debugView == 0 || debugView == 2) colour += reflections * gloss * mix(ra, rb, fract(level));
    // ROAD: a soaked film (gloss .9-.97) also draws every light's reflection down the road through the longest level, a
    // column under each window and sign; softly capped, so the lamps and lenses (their columns are the road's and the
    // cars' own, analytic) add only a faint glow to theirs.
    float soaked = soakedTail.x * smoothstep(${b(W.soakedFrom)}, ${b(W.soakedFull)}, gloss) * (1.0 - smoothstep(${b(W.pooledFrom)}, ${b(W.pooledFull)}, gloss));
    if (soaked > 0.0 && (debugView == 0 || debugView == 2)) {
      vec4 t = levelAt(${levels}, vUv);
      vec3 rt = t.rgb / max(t.a, 1e-3);
      colour += reflections * gloss * soaked * rt / (1.0 + dot(rt, vec3(0.2126, 0.7152, 0.0722)) / soakedTail.y);
    }
  }
  // Debug 4: ownership: red = the trace's lamp share (streaks blended by DST_ALPHA give way), green = gloss.
  if (debugView == 4) colour = vec3(carShare, gloss, 0.0) * 0.5;
  // Debug 5: the ambient occlusion the next world pass reads (white open, black closed).
  if (debugView == 5) colour = vec3(textureLod(aoDebug, vUv, 0.0).r) * aoDebugScale;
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
  ivec2 base = ivec2(floor(at + jitter));
  ivec2 limit = ivec2(worldSize) - 1;
  vec3 sum = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0);
  float weights = 0.0, closest = 1.0, glossAlpha = 1.0, nearestDistance = 1e9;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 texel = clamp(base + ivec2(x, y), ivec2(0), limit);
    vec4 sampleColour = texelFetch(worldColor, texel, 0);
    vec2 offset = vec2(texel) + 0.5 - jitter - at;
    float d2 = dot(offset, offset);
    float w = exp(-2.29 * d2);
    vec3 c = toYCoCg(compressHdr(sampleColour.rgb));
    sum += c * w; weights += w; m1 += c; m2 += c * c;
    closest = min(closest, texelFetch(worldDepth, texel, 0).r);
    if (d2 < nearestDistance) { nearestDistance = d2; glossAlpha = sampleColour.a; }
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
