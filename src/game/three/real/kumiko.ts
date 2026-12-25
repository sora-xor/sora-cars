/** Ink on paper lanterns. Unit coordinates run from the centre to the
 * outside of the seal. Take the footprint before wrapping at the seam. */
export const SHOP_STAMP_GLSL = /* glsl */ `
  float shopStamp(vec2 p, float stamp, float aa) {
    float r = length(p);
    float line = abs(r - .932) - .057;
    float design = mod(stamp, 5.);
    float mark;
    if (design < .5) {
      // Plum with a pierced centre.
      mark = max(r - .611 + .178 * cos(5. * atan(p.x, p.y + .00001)), .17 - r);
    } else if (design < 1.5) {
      // Two ridges with a sun above the pass.
      vec2 d = p - vec2(.263, .398);
      float ridge = p.y + .05 + .84 * abs(p.x + .176);
      float spur = p.y + .205 + .74 * abs(p.x - .392);
      mark = min(length(d) - .181, max(abs(min(ridge, spur)) - .116, r - .76));
    } else if (design < 2.5) {
      // A pierced lozenge inside a second lozenge.
      float diamond = abs(p.x) + 1.18 * abs(p.y);
      mark = min(abs(diamond - .714) - .098, diamond - .446);
    } else if (design < 3.5) {
      // Three ripples, each with a different chord.
      float wave = p.y + .074 * sin(5.7 * p.x);
      mark = max(min(abs(wave), abs(abs(wave) - .413)) - .109, r - .767);
    } else {
      // Wheel of eight rice grains around a boss.
      float petal = abs(fract(atan(p.x, p.y + .00001) * 1.27324 + .5) - .5);
      mark = min(r - .163, abs(r - .506) + .76 * petal - .287);
      line = min(line, abs(r - .827) - .018);
    }
    return (1. - smoothstep(-aa, aa, min(mark, line))) * (1. - smoothstep(.16, .56, aa));
  }
`;

/** One period equals one cell. Blend towards true area coverage when a
 * pixel spans more than half a cell along the axis of a particular strip.
 * The bars need separate filtering on the long views down a street. */
export const KUMIKO_GLSL = /* glsl */ `
  vec2 woodBars(vec2 grid, vec2 halfBar, vec2 width) {
    vec2 aa = max(vec2(.0001), .5 * width);
    vec2 d = abs(fract(grid + .5) - .5);
    vec2 bars = clamp((min(d+aa, halfBar) - max(d-aa, -halfBar)) / (2. * aa), 0., 1.);
    return mix(bars, 2. * halfBar, smoothstep(.38, .97, width));
  }
  float woodCross(vec2 bars) { return 1. - (1. - bars.x) * (1. - bars.y); }

  // uv covers a complete opening. The bulb is set back from the paper,
  // with enough spill from the room to see the sheets at the far edge.
  vec3 screenLight(vec2 uv, vec2 dims, vec2 fw, float seed) {
    vec2 m = uv * dims;
    float side = fract(seed * 1.389 + .41);
    float high = step(.47, fract(seed * 3.71));
    vec2 centre = vec2(.19 + .62 * side, mix(.35, .76, high));
    vec2 delta = (uv - centre) * dims;
    float pool = 1. / (1. + dot(delta, delta) * mix(6.4, 3.4, high));
    vec2 edge = min(m, dims - m);
    vec2 shadow = smoothstep(vec2(0.), vec2(.157,.118) + min(fw, .12), edge);
    float shade = .39 + .61 * shadow.x * shadow.y;
    float grain = 1. - smoothstep(.012, .064, max(fw.x, fw.y));
    if (grain > 0.) {
      vec2 pos = m + vec2(seed, seed * .41);
      float fibre = washiNoise(pos * vec2(29., 33.));
      float wisp = washiNoise(vec2(pos.x * 139., (pos.y + .33 * pos.x) * 216.));
      shade *= 1. + grain * (.17 * washiNoise(pos * 7.4) + .26 * fibre
             + .29 * wisp * (1. - smoothstep(.001, .009, max(fw.x, fw.y))));
    }
    vec3 base = mix(vec3(.39, .215, .136), vec3(.51, .43, .39), fract(seed * 2.712));
    return shade * (base + pool * mix(vec3(1.33, .905, .57), vec3(1.14, 1.09, 1.14), high));
  }
`;
