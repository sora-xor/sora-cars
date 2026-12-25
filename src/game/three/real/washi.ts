/** One sheet across the painted crest and the unprinted ends. UV spans
 * half a turn and the full 790 mm of paper. Work in metres for the fibre
 * texture and fade the ridges to their mean coverage at a distance. */
export const WASHI_GLSL = /* glsl */ `
  float washiHash(vec2 p) {
    vec3 a = fract(p.xyx * vec3(.1031, .1030, .0973));
    a += dot(a, a.yzx + 33.33);
    return fract((a.x + a.y) * a.z);
  }
  float washiNoise(vec2 p) {
    vec2 i = floor(p), a = fract(p);
    a *= a * (3. - 2. * a);
    return mix(mix(washiHash(i), washiHash(i + vec2(1.,0.)), a.x),
               mix(washiHash(i + vec2(0.,1.)), washiHash(i + 1.), a.x), a.y) - .5;
  }
  float washiSheet(vec2 sheet, vec2 footprint) {
    vec2 metres = vec2(1.05,.79);
    vec2 p = sheet * metres;
    float width = max(footprint.x * metres.x, footprint.y * metres.y);
    float detail = 1. - smoothstep(.008, .046, width);
    float density = 1.;
    if (detail > 0.) {
      float pulp = washiNoise(p * vec2(31., 44.));
      float thread = washiNoise(vec2(p.x * 110., (p.y + p.x * .24) * 265.));
      float wash = washiNoise(p * vec2(8., 11.));
      density += (.34 * pulp + .23 * wash) * detail + .31 * thread * (1. - smoothstep(.002,.009,width));
    }
    float rib = sheet.y * 17.;
    float aa = max(.001, footprint.y * 8.5);
    float line = 1. - smoothstep(.058 - aa, .058 + aa, abs(fract(rib + .5) - .5));
    float resolved = 1. - smoothstep(.18, .49, aa);
    // The paper turns over the split bamboo. The fine bright return
    // survives in a close view, while the core stays shaded.
    float crease = (.104 * sin(6.2831853 * rib) - .036 * cos(12.566371 * rib)) * resolved;
    float end = 1. - smoothstep(.006,.077,min(sheet.y, 1. - sheet.y));
    return density * (1. + crease - .61 * mix(.116, line, resolved)) * (1. - .65 * end);
  }

  // Incandescent light through vermilion paper. The source is just
  // above the equator. The shoulders catch less of it, with a second
  // steep falloff where the doubled paper tucks under each lacquer rim.
  // Both the central print and the plain end caps use this function.
  const vec3 washiRed = vec3(.87,.057,.014);
  vec3 washiBulb(float y, float facing, float night) {
    float dy = y - .547;
    float hot = 1. / (1. + 8.4 * dy * dy);
    float ends = smoothstep(0., .114, min(y, 1. - y));
    vec3 light = mix(vec3(.32,.15,.079), vec3(1.93,1.83,1.44), facing * facing);
    light *= mix(vec3(.39,.24,.16), vec3(1.04,1.31,1.49), hot);
    return light * (.4 + .6 * ends) * mix(.42, 1.53, night);
  }
`;
