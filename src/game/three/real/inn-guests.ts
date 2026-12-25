import { GUEST_PRINT } from '../period-city/geometry';

// The guests share the paper lamp batch. Preserve the lamp's light level
// but use the local exposure of a seated person below the pendant. The
// texture is a cutout, so the shoji and mullions behind it remain visible.
export const INN_GUEST_GLSL = /* glsl */ `
  uniform float innGuestsReady;
  uniform sampler2D innGuests;
  vec3 innGuest(vec2 coord, vec3 lamp, inout vec3 surface) {
    if (innGuestsReady < .5) discard;
    vec2 at = vec2(coord.x, -coord.y - ${GUEST_PRINT}.);
    vec4 guest = texture2D(innGuests, at, -.34);
    if (guest.a < .49) discard;
    float overhead = 1. - fract(at.y * 2.);
    float exposure = .46 + .63 * smoothstep(.06, .84, overhead);
    surface = guest.rgb * .23;
    return guest.rgb * lamp * vec3(.76, .54, .41) * exposure;
  }
`;
