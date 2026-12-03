import { GI_SOURCE_GLSL } from './gi-radiance';

/** Scene-linear light to add after reflect, before the single tone map. */
export const GI_COMPOSITE_GLSL = /* glsl */ `
${GI_SOURCE_GLSL}
uniform sampler2D giFineRadiance;
uniform sampler2D giCoarseRadiance;
uniform sampler2D giCoarseCentre;
uniform float giNight;
uniform float giExposure;
uniform float giBounce;
uniform float giAmbient;
uniform float giFill;
uniform float giReflectReady;

vec3 giGather(sampler2D level, float scale, bool broad, vec2 centre, float depth, vec3 depthRay, vec3 viewNormal) {
  vec2 p = centre / scale - .5;
  ivec2 first = ivec2(floor(p)), last = textureSize(level, 0) - 1;
  vec2 f = fract(p);
  vec3 sum = vec3(0.);
  for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) {
    ivec2 tile = clamp(first + ivec2(x, y), ivec2(0), last);
    vec4 source = texelFetch(level, tile, 0);
    if (source.a <= 0.) continue;
    float reach = min(3.5 + .075 * min(depth, source.a), 6.5);
    if (abs(source.a - depth) >= reach) continue;
    vec2 corner = vec2(tile) * scale;
    vec2 sourceCentre = broad ? texelFetch(giCoarseCentre, tile, 0).rg : .5 * (corner + min(corner + scale, artSize));
    vec2 offset = sourceCentre - centre;
    vec3 delta = depthRay * (source.a - depth) + vec3(offset * artCellWorldSize(source.a), 0.);
    float d2 = dot(delta, delta);
    float proximity = 1. - smoothstep(.08, 1., d2 / (reach * reach));
    if (broad) {
      float radius = max(4., .15 * artSize.y);
      proximity *= 1. - smoothstep(.04, 1., dot(offset, offset) / (radius * radius));
      if (proximity <= 0.) continue;
      // An intervening foreground silhouette shadows the broad pool. Depth
      // along the projected segment is reciprocal-linear in perspective.
      float midZ = texelFetch(resolvedData, artClamp(ivec2(centre + .5 * offset)), 0).x;
      float rayZ = artCameraPerspective > .5 ? 2. * depth * source.a / (depth + source.a) : .5 * (depth + source.a);
      proximity *= 1. - smoothstep(.6, 1.6, rayZ - midZ);
    }
    // Tangential light still spills along a sill. A kerb or the underside
    // of a crown facing the actual light receives more than its reverse.
    float cosine = dot(viewNormal, delta) * inversesqrt(max(d2, .0001));
    float facing = .65 + .55 * cosine;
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
  vec4 resolved = texelFetch(resolvedColor, cell, 0);
  float brightness = max(giSourceBrightness(exposed), giSourceBrightness(resolved.rgb * giExposure));
  float ambientMask = 1. - smoothstep(.16, .32, brightness);
  float localMask = 1. - smoothstep(.27, GI_SOURCE_START, max(brightness, resolved.a * giExposure));

  float luminance = artLuminance(exposed);
  vec3 diffuse = mix(vec3(luminance), exposed, .35);
  float shade = 1. - smoothstep(.035, .22, luminance);
  vec3 ambient = vec3(.072, .084, .172) * (giAmbient * giFill * ambientMask * shade / giExposure);
  vec3 indirect = ambient * inversesqrt(max(luminance, .0025));
  if (giNight > 0. && localMask > 0.) {
    vec2 centre = vec2(cell) + .5;
    vec3 depthRay = artCameraPerspective > .5 ? artViewPosition(centre, data.x) / max(data.x, .0001) : vec3(0., 0., -1.);
    vec3 viewNormal = transpose(mat3(artCameraWorld)) * texelFetch(normals, cell, 0).xyz;
    vec3 fine = giGather(giFineRadiance, 4., false, centre, data.x, depthRay, viewNormal);
    vec3 broad = giGather(giCoarseRadiance, 32., true, centre, data.x, depthRay, viewNormal);
    indirect += (.78 * fine + .82 * broad) * (giNight * localMask * inversesqrt(max(luminance, .0004)));
  }
  return (giBounce * receiver) * diffuse * indirect;
}
`;
