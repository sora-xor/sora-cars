import { GI_SOURCE_GLSL } from './gi-radiance';

/** Scene-linear light to add after reflect, before the single tone map. */
export const GI_COMPOSITE_GLSL = /* glsl */ `
${GI_SOURCE_GLSL}
uniform sampler2D giFineRadiance;
uniform sampler2D giCoarseRadiance;
uniform float giExposure;
uniform float giBounce;
uniform float giAmbient;
uniform float giReflectReady;

vec3 giGather(sampler2D level, float scale, vec2 centre, float depth, vec3 depthRay, vec3 viewNormal) {
  vec2 p = centre / scale - .5;
  ivec2 first = ivec2(floor(p)), last = textureSize(level, 0) - 1;
  vec2 f = fract(p);
  vec3 sum = vec3(0.);
  for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) {
    ivec2 tile = clamp(first + ivec2(x, y), ivec2(0), last);
    vec4 source = texelFetch(level, tile, 0);
    if (source.a <= 0.) continue;

    // Each tap has a real source depth. Reconstruct its offset from the
    // receiver before mixing the four colours. A foreground lamp and a far
    // facade can never blend to create a light at an intermediate depth.
    vec2 tileStart = vec2(tile) * scale;
    vec2 sourceCentre = .5 * (tileStart + min(tileStart + scale, artSize));
    vec3 delta = depthRay * (source.a - depth)
               + vec3((sourceCentre - centre) * artCellWorldSize(source.a), 0.);
    float d2 = dot(delta, delta);
    float reach = min(2.8 + .075 * min(depth, source.a), 6.5);
    float proximity = 1. - smoothstep(.25, 1., d2 / (reach * reach));
    // A window set into a facade can light the coplanar jamb, while a face
    // turned away from the opening receives little of its light.
    float facing = .52 + .48 * dot(viewNormal, delta) * inversesqrt(max(d2, .0001));
    vec2 w = mix(1. - f, f, vec2(x, y));
    sum += source.rgb * (w.x * w.y * proximity * facing);
  }
  return sum;
}

vec3 artGiIndirect(ivec2 cell, vec4 base) {
  if (giBounce <= 0. || giExposure <= 0.) return vec3(0.);
  vec4 data = texelFetch(resolvedData, cell, 0);
  if (giProtectedCell(cell, data)) return vec3(0.);

  // Material coverage protects asphalt and water even at their mixed MSAA
  // edges. On the pavement retain strong reflected streaks and paint too.
  // Without reflect, alpha instead stores the brightest resolve sample.
  float receiver = giReflectReady > .5 ? 1. - smoothstep(.04, .4, base.a) : 1.;
  if (receiver <= 0.) return vec3(0.);
  vec3 exposed = max(base.rgb * giExposure, vec3(0.));
  vec3 resolved = texelFetch(resolvedColor, cell, 0).rgb * giExposure;
  float brightness = max(giSourceBrightness(exposed), giSourceBrightness(resolved));
  receiver *= 1. - smoothstep(.5 * GI_SOURCE_START, GI_SOURCE_START, brightness);
  if (receiver <= 0.) return vec3(0.);

  vec2 centre = vec2(cell) + .5;
  vec3 depthRay = artCameraPerspective > .5 ? artViewPosition(centre, data.x) / max(data.x, .0001) : vec3(0., 0., -1.);
  vec3 viewNormal = transpose(mat3(artCameraWorld)) * texelFetch(normals, cell, 0).xyz;
  vec3 fine = giGather(giFineRadiance, 4., centre, data.x, depthRay, viewNormal);
  vec3 coarse = giGather(giCoarseRadiance, 16., centre, data.x, depthRay, viewNormal);

  // A square-root response recovers dark diffuse detail without a flat
  // black lift. Keep some material colour so brick, timber and foliage
  // receive different tints. Zero radiance has zero reflectance.
  float luminance = artLuminance(exposed);
  vec3 albedo = mix(vec3(luminance), exposed, .35) * inversesqrt(max(luminance, .0025));
  float shade = 1. - smoothstep(.035, .22, luminance);
  vec3 ambient = vec3(.072, .084, .172) * (giAmbient * shade / giExposure);
  return (giBounce * receiver) * albedo * (mix(coarse, fine, .4) + ambient);
}
`;
