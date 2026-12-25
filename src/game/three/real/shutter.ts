/**
 * The shutter is measured in seconds. Divide by the actual time between
 * simulated poses so the same drive at 30 and 60 Hz has the same exposure.
 * Reject long gaps, paused frames, seeks and invalid history.
 */
export function shutterFraction(seconds: number, elapsed: number, valid: boolean): number {
  if (!valid || !(seconds > 0) || !(elapsed > 0 && elapsed < .1)) return 0;
  return Math.min(.85, seconds / elapsed);
}

/**
 * Reproject the unjittered street into the previous camera. Combine the
 * current frame's static layers inside the exposure so railings, people and
 * parked cars sweep together. Race cars composite over it afterwards.
 */
export const SHUTTER_GLSL = /* glsl */ `
uniform mat4 clipToPrevious;
uniform float shutter;
uniform vec2 outputPixels;

// Keep the centre's wet-film mask independent of camera motion.
vec4 overStreet(vec4 layer, vec4 street) {
  return vec4(layer.rgb + street.rgb * (1. - layer.a), mix(street.a, 1., layer.a));
}

vec3 streetTap(vec2 uv, bool nearby) {
  vec4 street = textureLod(resolved, uv, 0.);
#ifdef CAR_LAYER_SCENERY
  // The centre's empty bin also excludes each shutter sample (at most 3.2 px).
  if (!nearby) return compressHdr(street.rgb);
  // Only a scenery hit needs a world depth and a colour fetch. Test each
  // against its own rail or kerb, including on the street side of an edge.
  ivec2 cell = carLayerCell(uv * outputPixels);
  vec2 hit = texelFetch(carLayerDepth, cell, 0).rg;
  if (carLayerScenery(hit)) {
    float depth = textureLod(worldDepth, depthUv(uv, worldRect, depthJitter), 0.).r;
    if (carLayerInFront(hit.x, viewDistance(depth, projection)))
      street = overStreet(texelFetch(carLayerColor, cell, 0), street);
  }
#endif
  return compressHdr(street.rgb);
}

vec3 exposeStreet(vec3 centre, float depth, bool nearby) {
  vec4 oldClip = clipToPrevious * vec4(vec3(vUv, depth) * 2. - 1., 1.);
  if (oldClip.w <= 0.) return centre;
  vec2 travel = (oldClip.xy / oldClip.w * .5 + .5 - vUv) * shutter;
  float span = length(travel * outputPixels);
  if (span < .85) return centre;
  // A short exposure lets a nearby railing sweep while the vanishing point
  // holds. Cap the footprint so signs remain legible during a spin.
  float cap = clamp(outputPixels.y * .008, 3., 8.);
  vec2 stepUV = travel * (min(span,cap) / (span * 5.));
  vec3 sum = compressHdr(centre);
  for (int i = 1; i <= 2; i++) {
    vec2 offset = stepUV * float(i);
    sum += streetTap(vUv - offset, nearby) + streetTap(vUv + offset, nearby);
  }
  return mix(centre, expandHdr(sum * .2), .87 * smoothstep(.85, 2.65, span));
}
`;
