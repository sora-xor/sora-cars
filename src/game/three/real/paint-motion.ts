/** Filtering for wet road markings. Distance and exposure are in the
 * road ribbon's own metres, so they follow each bend and hill. */
export const PAINT_MOTION_GLSL = /* glsl */ `
float soraRealBand(float x, float a, float b, float f) {
  return clamp((min(x + .5 * f, b) - max(x - .5 * f, a)) / f, 0., 1.);
}
float soraRealDashIntegral(float t) { return floor(t) * .5 + min(fract(t), .5); }
float soraRealDash(float t, float f) {
  // The integral rises by .5 a period, so the phase alone keeps precision far down the course.
  f = max(f, 1e-4); t = fract(t);
  return (soraRealDashIntegral(t + .5 * f) - soraRealDashIntegral(t - .5 * f)) / f;
}

// Match the variance of the pixel and shutter boxes independently
// along both axes. Travel along a stripe leaves its width unchanged.
vec2 soraPaintFootprint(vec2 pixel, vec2 travel) {
  return sqrt(pixel * pixel + travel * travel);
}

// Across the full width of a stop line the two boxes are both resolved.
// Integrate the ramps at the ends of their convolution as well as its
// flat centre. Evaluate only the nearer half to keep precision on long bars.
float soraShutterBand(float x, float a, float b, float pixel, float travel) {
  float hi = max(pixel, abs(travel)), lo = min(pixel, abs(travel));
  if (lo < 1e-5) return soraRealBand(x, a, b, hi);
  vec2 d = x - vec2(a, b);
  vec2 t = max(.5 * (hi + lo) - abs(d), vec2(0.));
  vec2 ramp = min(t, lo);
  vec2 area = (.5 * ramp * ramp / lo + (t - ramp)) / hi;
  vec2 cdf = mix(area, 1. - area, step(vec2(0.), d));
  return clamp(cdf.x - cdf.y, 0., 1.);
}

// Wear lowers the raised paint. A pool can overtop it, or a shallower
// film can collect between its beads. Only unresolved pores disappear
// during an exposure. The mean water level survives a high-speed pass.
vec2 soraPaintFilm(float soaked, float footprint, float pool, float waterline,
                   float sheet, float relief, float wear, vec2 wake) {
  float closeUp = soaked * (1. - smoothstep(.063, .24, footprint));
  float crown = mix(.134, .052, wear);
  float submerged = closeUp * pool * smoothstep(crown - .048, crown + .048, waterline);
  float hollows = .4 + .27 * (sheet - .5) + .22 * wear - 3.8 * relief;
  // Behind the wheel the rubber exposes the beads. The displaced
  // film runs up the edge of the cleared strip on either side.
  float coat = smoothstep(.23, .73, hollows + .13 * wake.y) * (1. - .9 * min(1., wake.x));
  return vec2(submerged, max(submerged, .84 * closeUp * coat));
}
`;
