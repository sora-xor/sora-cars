/** The wet road between light streaks, in linear HDR before the shared grade. */
export const WET_FINE_GLSL = /* glsl */ `
// One stationary layer of fine aggregate. Interpolating the four stone values keeps a
// camera crossing a lattice edge from flipping an entire cell. Only rare tips of
// the same field catch a glint, so each glint belongs to a particular stone.
vec2 wetFineLayer(vec2 worldXZ, float pitch, float footprint, float travelMetres) {
  float spatial = 1. - smoothstep(1., 5., footprint / pitch);
  float temporal = 1. - smoothstep(.22, 1., travelMetres / pitch);
  float visible = spatial * temporal;
  if (visible <= 0.) return vec2(0.);

  vec2 p = worldXZ / pitch;
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * (3. - 2. * f);
  float a = artHash01(ivec3(i, 12601));
  float b = artHash01(ivec3(i + ivec2(1, 0), 12601));
  float c = artHash01(ivec3(i + ivec2(0, 1), 12601));
  float d = artHash01(ivec3(i + ivec2(1, 1), 12601));
  float stone = mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  return vec2((stone - .5) * visible, smoothstep(.87, .97, stone) * visible * visible);
}

vec3 wetFineAsphalt(vec2 worldXZ, float cellMetres, float viewCosine, float travelMetres,
                    vec3 mirror, vec3 ambientSheen, vec3 reflectedLight, float exposure, float grain) {
  // Only the local mirror's light level reaches the blue-grey film. Cap it in exposed
  // units so even a bright window cannot lay a broad coloured patch across the road.
  float e = max(exposure, 1e-4);
  float filmLight = .4 * min(max(artLuminance(mirror), artLuminance(ambientSheen)), .055 / e);
  vec3 film = vec3(.72, 1., 1.28) * filmLight;
  if (grain <= 0.) return film;

  // Two fixed world lattices straddle the desired pitch of about one art cell.
  // Blending their values leaves each stone in place as depth changes. The cell's
  // long, foreshortened footprint filters both layers towards the horizon.
  float lod = log2(clamp(cellMetres * 1.4, .015625, .125));
  float pitch = exp2(floor(lod));
  float footprint = cellMetres / max(viewCosine, .04);
  vec2 fine = wetFineLayer(worldXZ, pitch, footprint, travelMetres);
  vec2 coarse = wetFineLayer(worldXZ, 2. * pitch, footprint, travelMetres);
  vec2 stone = mix(fine, coarse, smoothstep(0., 1., fract(lod)));

  // Scale the actual light in all three channels together: red, cyan and amber
  // sources cast their own chips. A missing source contributes exactly zero.
  float peak = max(reflectedLight.r, max(reflectedLight.g, reflectedLight.b));
  vec3 glint = reflectedLight * (.075 / (.8 + peak * e));
  return film * (1. + .56 * grain * stone.x) + glint * (grain * stone.y);
}
`;
