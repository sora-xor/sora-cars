/** Shared by the folded siding and the three floodlights on its roof. */
export const QUAY_BOARD = {
  left: -13.68, width: 19.38, folds: 51, margin: .035,
  lower: { bottom: 5.19, top: 6.85, v0: .105, v1: .36 },
  upper: { bottom: 7.19, top: 10.88, v0: .36, v1: .925 },
  lamps: [-10, -3.7, 3.12],
  height: 11.32, standoff: .87,
} as const;

const { left, width, margin, lower, upper, lamps, height, standoff } = QUAY_BOARD;

/** Map the two strips of the sign atlas back to metres on the siding.
 * The letters are painted onto the folded steel. The fixture pools stay
 * registered to the geometry even when the shed moves with a road revision. */
export const RC_QUAY_GLSL = /* glsl */ `
vec3 rcQuayPaint(vec2 uv, float ink, float wet, out float light, out float rough) {
  vec2 p;
  p.x = ${left} + ${width} * (1. - uv.x - ${margin}) / ${1 - 2 * margin};
  // The upper and lower panels meet at the girder in the original print.
  p.y = uv.y > ${lower.v1}
    ? mix(${upper.bottom}, ${upper.top}, (uv.y - ${upper.v0}) / ${upper.v1 - upper.v0})
    : mix(${lower.bottom}, ${lower.top}, (uv.y - ${lower.v0}) / ${lower.v1 - lower.v0});
  vec3 dx = p.x - vec3(${lamps.map(x => x.toFixed(2)).join(', ')});
  float drop = ${height} - p.y;
  // Long reflectors on short brackets cast overlapping fans, broadening
  // down the wall. Keep a cool skylight between the warm highlights.
  vec3 fan = dx / (1.22 + .39 * drop);
  vec3 pools = 1. / (1. + fan * fan * 2.1);
  light = .51 + dot(pools, vec3(2.08, 1.89, 2.24)) / (${standoff} + .29 * drop * drop);
  float run = rcNoise(p * vec2(3.6, .23));
  float chalk = rcNoise(p * vec2(1.35, .91));
  float stain = smoothstep(.44, .84, run * .74 + .26 * chalk);
  float oxide = stain * (1. - smoothstep(.0, .84, p.y - ${lower.bottom}));
  rough = .52 - wet * (.23 + .09 * run) + .34 * oxide;
  vec3 paint = mix(vec3(.003, .026, .188), vec3(.53, .36, .215), ink);
  paint *= 1.08 - .27 * stain - .17 * chalk;
  return mix(paint, vec3(.085, .038, .015), .44 * oxide);
}
`;
