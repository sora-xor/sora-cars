/**
 * Small recesses in the cockpit are missing from the street's ambient
 * occlusion buffer. Sample the unjittered car depth at the output instead.
 * Opposite slopes in inverse depth cancel on a plane, even at a steep rake.
 * Distances beyond the dashboard must not cast a halo across a glass edge.
 */
export const CABIN_DEPTH_GLSL = /* glsl */ `
  uniform vec3 cockpitLens; // focal length in pixels, occlusion gain, pixels per car cell

  float cabinHorizon(float z, float other, float scale) {
    // The car layer stores metres in half floats. Allow half a depth
    // step on each side so quantisation on a shallow slope cannot turn
    // into alternating stripes of light and shadow as the camera moves.
    float slope = (z - other - .00054*z) * scale / max(.05,other);
    return slope * inversesqrt(1.+slope*slope);
  }

  float cabinAccess(float z, float light) {
    if (cockpitLens.y <= .0 || z <= .0 || z >= 1.) return 1.;
    // Sample in complete car cells. A fixed pattern keeps a paused
    // wheel stable against the independently jittered street.
    const vec2 taps[6] = vec2[6](vec2(1,1),vec2(-1,1),vec2(4,0),
                                 vec2(0,4),vec2(7,4),vec2(-4,7));
    float cell = max(1.,cockpitLens.z);
    float span = max(.76,cockpitLens.x/(540.*cell));
    float blocked = 0.;
    for (int i = 0; i < 6; ++i) {
      vec2 offset = roundEven(span*taps[i]) * cell;
      float scale = cockpitLens.x / length(offset);
      float a = carLayerDistanceAt(gl_FragCoord.xy + offset);
      float b = carLayerDistanceAt(gl_FragCoord.xy - offset);
      float dz = max(abs(a-z),abs(b-z));
      float pair = cabinHorizon(z,a,scale) + cabinHorizon(z,b,scale);
      blocked += (1. - smoothstep(.037,.115,dz)) * clamp(pair-.063,.0,1.);
    }
    // Preserve emissive scales, hot chrome and bright reflected bulbs.
    float shade = (1.-smoothstep(.78,1.,z)) * (1.-smoothstep(.045,.32,light));
    return 1. - .105*blocked*shade*cockpitLens.y;
  }
`;
