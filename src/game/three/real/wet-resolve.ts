import { RAIN_SURFACE_GLSL } from './road-glsl';

/**
 * The reflection trace is half resolution, then stretched for the wet
 * road. Resolve the fraction of the lamp or window caught by individual
 * wet stones *after* that gather. No new render target or texture data.
 */
export const STONE_LIGHT_GLSL = /* glsl */ `
uniform sampler2D roadAggregate;
uniform float wetDetail;

// Soften the edge of the pooled gloss band at the waterline.
float soraPooledLight(float gloss) { return smoothstep(.968, .979, gloss); }

// Include shutter travel in the projected pixel ellipse. If D = [dx,dy],
// the new footprint has covariance D D^T + sweep sweep^T. This rank-one
// update preserves the detail perpendicular to the motion even in a pan.
void soraWetFootprint(inout vec2 dx, inout vec2 dy, vec2 sweep) {
  float area = dx.x * dy.y - dx.y * dy.x;
  vec2 d = vec2(sweep.x * dy.y - sweep.y * dy.x, dx.x * sweep.y - dx.y * sweep.x);
  vec2 weight = d * (sign(area) / max(1e-12, abs(area) + sqrt(area * area + dot(d,d))));
  dx += weight.x * sweep;
  dy += weight.y * sweep;
}

float soraStoneLight(vec2 p, vec2 dx, vec2 dy, vec2 sweep) {
  // R is one on a quarter of the aggregate. Two rotated repeats keep
  // the bright pebbles sparse. Resolve up to 1/15 m (about four stones)
  // along the shutter with the existing anisotropic taps. Longer exposures
  // also narrow the distribution of bright facets towards its mean.
  float travel2 = dot(sweep,sweep);
  soraWetFootprint(dx,dy,sweep * inversesqrt(1. + 225. * travel2));
  mat2 turn = mat2(.8,.6,-.6,.8);
  vec2 grain = vec2(9.4,7.7);
  float grit = textureGrad(roadAggregate, p / grain, dx / grain, dy / grain).r;
  float fines = textureGrad(roadAggregate, turn * p / 4.6, turn * dx / 4.6, turn * dy / 4.6).r;
  vec2 held = inversesqrt(1. + travel2 * vec2(74.,185.));
  float exposed = dot(vec2(grit,fines) - .25, vec2(.88,.79) * held);
  // Restrict high returns to the few facets turned into the light.
  float flash = max(0.,exposed - .18);
  return max(.24, 1. - .17 * held.x + 2.46 * exposed + 11. * flash * flash);
}
`;

export const WET_RESOLVE_GLSL = /* glsl */ `
#define SORA_RIPPLE_RIMS
${RAIN_SURFACE_GLSL}
#undef SORA_RIPPLE_RIMS
${STONE_LIGHT_GLSL}
uniform mat4 rayCameraWorld, rayInverseProjection;
uniform vec2 displaySize;

vec3 resolveWetLight(vec3 reflected, float gloss, float z, out float clearFilm) {
  clearFilm = 0.;
  float wet = smoothstep(.62,.94,soraRealWet) * smoothstep(.79,.93,gloss);
  if (wetDetail <= 0. || wet <= 0. || z > 37.) return reflected;

  // A depth texel records the jittered view. Intersect the *display*
  // ray with the horizontal plane through that sample, so the fine
  // detail holds still when TAA or the dynamic viewport moves the sample.
  vec2 grid = worldRect.xy / worldRect.zw;
  vec2 sampleUV = (floor(vUv * grid + depthJitter / worldRect.zw) + .5
                 - depthJitter / worldRect.zw) / grid;
  mat3 toWorld = mat3(rayCameraWorld) * mat3(rayInverseProjection);
  vec3 eye = rayCameraWorld[3].xyz;
  vec3 ray = mat3(rayCameraWorld) * (rayInverseProjection * vec4(vUv * 2. - 1., 0., 1.)).xyz;
  if (ray.y >= -.055) return reflected;
  vec2 shift = 2. * (sampleUV - vUv);
  float hit = z * (1. + (toWorld[0].y * shift.x + toWorld[1].y * shift.y) / ray.y);
  vec2 p = eye.xz + ray.xz * hit;
  // Pixel footprint projected onto the same plane, including foreshortening.
  vec2 slope = ray.xz / ray.y;
  vec2 dx = (toWorld[0].xz - slope * toWorld[0].y) * (2. * hit / displaySize.x);
  vec2 dy = (toWorld[1].xz - slope * toWorld[1].y) * (2. * hit / displaySize.y);
  float span = max(length(dx),length(dy));
  float keep = wetDetail * wet * (1. - smoothstep(.049,.29,span)) * (1. - smoothstep(19.,37.,z));
  if (keep <= 0.) return reflected;

  vec2 sweep = soraWetSweep();
  float travel = length(sweep);
  float pond = soraPooledLight(gloss);
  // A deep pool screens most of the stones from view.
  float gain = soraStoneLight(p,dx,dy,sweep);
  float lit = smoothstep(.018,.145,dot(reflected,vec3(.213,.715,.072)));
  vec3 light = reflected * mix(1.,gain,(1. - .66 * pond) * (.63 + .37 * lit));
  // Small patches of the film share a slope. They return the window in
  // short groups of highlights with dark gaps, even when the individual
  // stones have fallen below a pixel. Use the same noise as the water
  // surface, integrating over the shutter travel as well as the pixel.
  const float patchSize = .063;
  float width = max(span, travel);
  float stones = 1. - smoothstep(.025,.14,width);
  vec4 patchSlope = vec4(0.);
  if (stones > 0.) patchSlope = soraRGNoiseTex(p / patchSize, width / patchSize);
  // Larger hollows remain visible at racing speed. Average both halves
  // of the exposure along the path through their slopes, preserving
  // narrow bands of light across the path. At speed this uses the tap
  // freed up by the unresolved fine patches above.
  mat2 turn = mat2(.8,-.6,.6,.8);
  vec2 centre = turn * p / .16 + 1.9;
  vec2 offset = turn * sweep * (.25 / .16);
  float halfWidth = max(span, .5 * travel) / .16;
  vec4 hollow = soraRGNoiseTex(centre - offset, halfWidth);
  if (travel > 0.) hollow = .5 * (hollow + soraRGNoiseTex(centre + offset, halfWidth));
  vec2 along = ray.xz / max(length(ray.xz), .001);
  vec2 crossSlope = vec2(-along.y,along.x);
  vec2 ridge = hollow.yz * turn;
  // The .16 m field is also one of the depressions filled by soraRealBasin.
  // A level patch of water between stones can return the actual window
  // or eave in a much narrower lobe. Estimate its area using the same
  // shutter-filtered height and slope. Rain and travel soften the image.
  float hollowFill = smoothstep(.17,.83,hollow.x);
  float levelArea = (.14 + .46 * hollowFill) / (1. + 1.3 * dot(ridge,ridge));
  clearFilm = keep * mix(levelArea,.93,pond) * (1. - .4 * smoothstep(0.,.8,soraRealRain))
            * inversesqrt(1. + 12. * travel * travel);
  float groups = 1. - smoothstep(.087,.37,width);
  vec2 slopePair = .7 * ridge + .82 * stones * patchSlope.yz;
  float tilt = dot(slopePair,along) + .6 * stones * (patchSlope.w - .5);
  float sideTilt = dot(slopePair,crossSlope);
  float glint = smoothstep(-.48,.57, tilt) / (1. + 1.86 * sideTilt * sideTilt);
  float patches = groups * (1. - .9 * pond);
  light *= mix(1., .17 + 2.77 * glint * glint, patches * (.32 + .68 * lit));
  // A small incandescent source inside a window is only resolved on
  // the fraction of facets facing it. Exchange area with the unlit part
  // of the pane. The facet weight is a scalar on actual incident RGB,
  // so it cannot paint a red or amber streak over a dark reflection.
  float tungsten = soraOnsen * smoothstep(.008,.087,reflected.g)
                 * smoothstep(.006,.061,reflected.r - reflected.b);
  float filament = tungsten * groups * (1. - smoothstep(.036,.14,width));
  if (filament > 0.) {
    float tiltAcross = dot(ridge,crossSlope);
    float alignment = .56 * glint + .44 * hollow.w - .14 * tiltAcross
                    + stones * (.33 * (patchSlope.x - .5) + .09 * dot(patchSlope.yz,along));
    float area = smoothstep(.18,.78,alignment + .09*clamp(gain - 1.,-1.,1.));
    float focused = .135 + 2.93 * area * area;
    light = mix(light, reflected * focused, filament);
  }
  if (soraRealRain > 0. && soraRealRippleGain > 0. && span < .13 && soraRealPocketRung > .5) {
    // The same moving footprint softens the front of a ring first.
    // Limit the blur to the local crest, leaving longer travel to the
    // ring layer's own fade so a drop never bleeds out of its cell.
    soraWetFootprint(dx,dy,sweep * inversesqrt(1. + 1024. * travel * travel));
    float rim;
    vec2 normal = soraRealRipples(p,span,dx,dy,rim).xy;
    // Opposite rims face different parts of the street. Let the brighter
    // side pick up skylight even across a gap between reflected windows.
    float edge = max(0.,rim + .69 * dot(normal,along));
    float open = edge * min(1.,soraRealRippleGain) * (1. - smoothstep(.038,.13,span))
                 * (1. - smoothstep(.04,.33,travel)) * (.54 + .46 * pond);
    light += open * (vec3(.14,.16,.19) + min(reflected,vec3(1.5)) * 1.85);
  }
  return mix(reflected,light,keep);
}

vec3 resolveWetLight(vec3 reflected, float gloss, float z) {
  float clearFilm;
  return resolveWetLight(reflected, gloss, z, clearFilm);
}

// A narrow image of the street inside the broader reflection from the
// stones. Both carry the same Fresnel term. Exchange coverage between
// them, keeping direct illumination and the reflected hue intact. A
// footprint containing a car lamp keeps the original energy split with
// the late streak pass, even on the very edge of the lens.
vec3 resolveWetStreet(vec3 surface, vec3 broad, vec3 narrow, float gain,
                      float gloss, float z, float major, float carShare) {
  vec3 wet = surface + gain * broad;
  float clearFilm;
  vec3 stones = resolveWetLight(wet, gloss, z, clearFilm);
  // The extended window, its frame and the car remain legible in
  // standing water. Only rougher surfaces expose the small chips which
  // scatter that image over multiple pixels. Compress individual bright
  // outliers relative to the source while preserving their chromaticity.
  float scatter = (.23 + .4 * smoothstep(1.,20.,major)) * (1. - .88 * soraPooledLight(gloss));
  float spike = max(0., dot(stones - wet,vec3(.2126,.7152,.0722)));
  vec3 rough = mix(wet, stones, scatter / (1. + .7 * spike));
  if (clearFilm <= 0. || carShare > 0.) return rough;
  // A single bright texel in a wide footprint covers only a small part
  // of it. Limit its area as a whole so e.g. a red lantern stays red.
  const vec3 luma = vec3(.2126,.7152,.0722);
  float coverage = min(1., (.028 + .6 * dot(broad,luma)) / max(.001,dot(narrow - broad,luma)));
  return mix(rough, surface + gain * narrow, clearFilm * coverage);
}
`;
