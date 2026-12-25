// A long lens separates a nearby subject from the shop behind it. The
// driving lenses use their fixed marks and the normal reconstruction.
// The gate, f-stop and resolution scale are shared with night-lens.ts.
export const CLOSE_FOCUS_GLSL = /* glsl */ `
float subjectDepth(vec2 uv) {
  float world = viewDistance(textureLod(worldDepth,depthUv(uv,worldRect,depthJitter),0.).r,projection);
  float body = carLayerDistanceAt(uv*resolution);
  return carLayerInFront(body,world) ? body : world;
}
vec3 focusField(vec3 centre, float z) {
  // Diameter per dioptre, relative to the gate. The optical effect
  // becomes significant with a lens longer than about 49 mm.
  float scale = nightLens.w / resolution.y;
  if (scale <= .027 || cockpitLens.x > .0) return centre;
  // A median rejects a petal or thin wire crossing the focus point.
  float a = subjectDepth(vec2(.466,.5));
  float b = subjectDepth(vec2(.50,.506));
  float c = subjectDepth(vec2(.534,.5));
  float mark = max(.72,max(min(a,b),min(max(a,b),c)));
  float amount = smoothstep(.027,.055,scale) * (1. - smoothstep(3.,6.,mark));
  if (amount <= 0.) return centre;
  // Use a stopped-down aperture for close work. Hold a band of depth
  // around the head so that the lashes and ear can both resolve.
  float separation = max(0.,1./mark - 1./max(z,.05) - .078);
  float radius = min(.0067*resolution.y,.166*nightLens.w*separation) * amount;
  if (radius <= .42) return centre;
  vec3 sum = centre;
  float weight = 1.;
  // Two staggered annuli integrate the disc in linear light. Do not
  // pull the foreground silhouette across a bright background.
  vec2 phase = vec2(.935,.354);
  const mat2 spin = mat2(-.737369,.675490,-.675490,-.737369);
  for (int i = 0; i < 16; ++i) {
    vec2 p = vUv + phase * (sqrt((float(i)+.5)/16.) * radius) / resolution;
    float distanceM = subjectDepth(p);
    float gate = smoothstep(mark+.13,mark+.44,distanceM);
    sum += textureLod(hdr,p,0.).rgb * gate;
    weight += gate;
    phase = spin * phase;
  }
  return mix(centre,sum/weight,smoothstep(.42,1.36,radius));
}
`;
