/**
 * The image of a lamp in a wet road (round 28).
 *
 * A wet road is a mirror broken into facets. The light a road point sends to the eye from a lens is the lens's radiance,
 * times what water reflects at that angle (Fresnel), times the share of the facets the eye can see that are tilted to
 * reflect some part of the lens. The tilts follow a GGX slope distribution of width `alpha`; the lens covers a small
 * box of tilts, `half` wide on either side of the tilt that mirrors its centre. Nothing else shapes the reflection:
 *
 * - it is tall and narrow, because a tilt along the view moves the mirrored point twice as fast as one across it is
 *   magnified by a low sun angle (the half vector's rise divides the sideways tilt only);
 * - it widens and dims together on rough asphalt and closes to the lens's own bright shape in standing water, with the
 *   same energy;
 * - it never spreads over the lane: a sheet of light needs tilts the water does not have.
 *
 * `lampImageShare` is the CPU copy of the shader's formula. tests/real-picture-lamp-image.test.ts checks it against a
 * brute-force integral over the lens.
 */

/**
 * Slope widths: film over stones, standing water, and the bare tops of the aggregate that stand out of the film. `rain`:
 * the ring waves a shower keeps on standing water. Without them a puddle showed the lens's exact outline or nothing, and
 * lay in the red of a braking car as a black hole with a torn edge.
 */
export const LAMP_WATER = { film: .082, pool: .0105, stones: .235, waves: .031, rain: .052 } as const;
/** What dry asphalt (albedo about .07) scatters of a rear lens's light, for the lens's gain. */
export const LAMP_DRY_POOL = .09;
/** Half the height of a rear lens and of a head lamp's glass (m). */
export const LAMP_HALF_HEIGHT = { tail: .052, head: .072 } as const;

/**
 * The share of visible facets that mirror the lens. `tilt`: the tilt (tangent) toward the eye and across it that
 * mirrors the lens's centre; `half`: the lens's half extents in the same tilts. The lens is spread by the facets, so
 * the two widths add in squares (4 / pi: a box's peak stays 1 when the water is flat); the integral over all tilts is
 * the lens's own area whatever the roughness.
 */
export function lampImageShare(tilt: readonly [number, number], half: readonly [number, number], alpha: number): number {
  const a = alpha * alpha + 4 / Math.PI * half[0] * half[0], b = alpha * alpha + 4 / Math.PI * half[1] * half[1];
  const q = 1 + tilt[0] * tilt[0] / a + tilt[1] * tilt[1] / b;
  return Math.min(1, 4 * half[0] * half[1] / (Math.PI * Math.sqrt(a * b) * q * q));
}

/** How much larger a facet tilted `toward` the eye looks than the average visible one, for an eye `rise` (sine) up. */
export function facetView(rise: number, toward: number, alpha: number): number {
  const c = Math.max(rise, 1e-3);
  return Math.max(0, c + toward) / (.5 * (c + Math.sqrt(c * c + alpha * alpha)));
}

export const LAMP_IMAGE_GLSL = /* glsl */ `
float lampImageShare(vec2 tilt, vec2 extent, float alpha) {
  vec2 spread = alpha * alpha + 1.27324 * extent * extent;
  float q = 1. + dot(tilt * tilt, 1. / spread);
  return min(1., 1.27324 * extent.x * extent.y * inversesqrt(spread.x * spread.y) / (q * q));
}
float facetView(float rise, float toward, float alpha) {
  float c = max(rise, 1e-3);
  return max(0., c + toward) / (.5 * (c + sqrt(c * c + alpha * alpha)));
}
/** Standing water keeps the outline of the glass and, inside it, the lamp's bright bulbs. */
float lampPoolShare(vec2 tilt, vec2 extent, float alpha, float bulbs) {
  vec2 edge = max(vec2(alpha), .22 * extent);
  vec2 inside = smoothstep(extent + edge, extent - edge, abs(tilt));
  float across = tilt.y / extent.y;
  float bulb = bulbs > .5 ? min(abs(across - .42), abs(across + .42)) : abs(across);
  return inside.x * inside.y * (.55 + 1.35 * exp2(-14. * bulb * bulb - 1.6 * tilt.x * tilt.x / (extent.x * extent.x)));
}
`;

/**
 * The body of the streak's fragment stage (tail-streaks.ts REAL_STREAK). In scope there: up, side, axis (from the
 * eye to the lamp), toLens, headTrack, yellow, the plane's vStreak / vStreakPos / vStreakNear (the same point from the camera) / vStreakStart / vStreakLens, and ROAD's fields.
 */
export const LAMP_STREAK_GLSL = /* glsl */ `
          if (tailOptics.x > 0.) {
            // The strip's axis runs from the eye to the lamp.
            vec3 rel = vStreakPos - vStreakStart, eyeward = -axis;
            float span = 1., dryGlow = 1.;
#ifdef USE_COLOR
            span = max(vColor.r, 1.); dryGlow = vColor.b;
#endif
            float past = vStreak.y * STREAK_LENGTH * span - STREAK_UNDER;
            vec2 dx = dFdx(vStreakNear.xz), dy = dFdy(vStreakNear.xz);
            float foot = max(length(fwidth(vStreakNear)), 1e-4), patchFoot = max(length(dFdx(vStreakNear)), length(dFdy(vStreakNear)));
            // The road's own grade and camber under this pixel: the strip is fitted to the asphalt.
            vec3 plane = cross(dFdx(vStreakNear), dFdy(vStreakNear));
            vec3 ground = dot(plane, plane) > 1.e-20 ? normalize(plane) : up;
            if (dot(ground, up) < 0.) ground = -ground;
            float patchEdge = .04 + .5 * patchFoot / ROAD_FILM_CELL, filmed = tailWet.w >= patchEdge ? 1. : tailWet.w <= -1. - patchEdge ? 0.
              : smoothstep(-patchEdge, patchEdge, soraRGNoiseTex(vStreakPos.xz / ROAD_FILM_CELL + ROAD_FILM_OFFSET, patchFoot / ROAD_FILM_CELL).w + tailWet.w);
            // Dry asphalt has no image of the lens, only the light that falls on it: the lamp's distance squared and the
            // two cosines spread it over the first metres behind the car. The headlamps' own beams light the road ahead.
            float away = max(length(toLens), .05);
            float falling = max(dot(toLens, ground), 0.) * max(-dot(toLens, eyeward), 0.) / (away * away * (.12 + away * away));
            vec3 light = vec3(1., .045, .018) * (DRY_POOL * vStreakGain * dryGlow * (1. - filmed) * tailWet.z * falling * (1. - headTrack))
              * (1. - smoothstep(.45, .9, vStreak.y)) * (1. - smoothstep(.2, 1., abs(2. * vStreak.x - 1.)));
            // The strip ends in the dark: on a film without rain the stones' wide lobe reaches its sides, and a short fade
            // there cut the image into a carpet.
            float ends = (1. - smoothstep(.7, 1., vStreak.y)) * (1. - smoothstep(.3, 1., abs(2. * vStreak.x - 1.)));
            if (filmed * ends > 0.) {
              float gloss = -1.;
              if (streakSurfaceActive) gloss = 1. - texelFetch(streakSurface, ivec2(gl_FragCoord.xy), 0).a;
              // Mirrors have no composite to read: follow the same basins.
              else gloss = mix(.86, .985, soraFilmContinuity(soraRealBasin(vStreakPos.xz, foot)));
              float pool = soraPooledLight(gloss), sheet = smoothstep(.74, .965, gloss), coated = smoothstep(.3, .74, gloss);
              // What the pixel resolves of the water's surface tilts the mirror. What it cannot resolve, or what the
              // road's travel through the exposure averages away, widens the spread of tilts instead.
              vec2 travel = soraRGTravel();
              float crest = 0.;
              vec3 rings = foot < .13 && soraRealRain > 0. ? soraRealRipples(vStreakPos.xz, foot, dx, dy, crest) : vec3(0., 0., soraRealRain);
              vec2 slope = rings.xy * mix(.3, 1., sheet) + soraRealUndulationSlope(vStreakPos.xz, foot, travel) * mix(1.05, .4, pool);
              float froth = 0.;
              if (tyreWaterCount > 0 && foot < .48) {
                vec3 ridge = tyreReflection(vStreakPos, dx, dy, foot) * (smoothstep(.6, .95, soraRealWet) * (1. - smoothstep(.19, .48, foot)));
                slope += ridge.xy; froth = min(1., ridge.z);
              }
              float blurred = smoothstep(.012, .2, max(foot, .5 * length(travel)));
              float waves = WAVE_SLOPE * WAVE_SLOPE * (blurred + .6 * soraRealRain * (1. - pool * .5));
              vec3 facing = normalize(ground - vec3(slope.x, 0., slope.y));
              // The tilt that mirrors the lens to the eye, in this patch of water's own frame.
              vec3 toEye = -vStreakNear;
              float eyeRange = length(toEye), lensRange = max(length(toLens), .05);
              vec3 eye = toEye / eyeRange, lens3 = toLens / lensRange;
              vec3 bisector = eye + lens3;
              vec3 toward = normalize(eyeward - facing * dot(eyeward, facing)), across = cross(toward, facing);
              if (dot(across, side) < 0.) across = -across;
              float rise = max(dot(bisector, facing), .012);
              vec2 tilt = vec2(dot(bisector, toward), dot(bisector, across)) / rise;
              float headLamp = headTrack;
              vec2 extent = vec2(.5 * mix(LAMP_TAIL_HEIGHT, LAMP_HEAD_HEIGHT, headLamp) * (1. + tilt.x * tilt.x), vStreakLens.w / rise) / lensRange;
              // A sliding car draws its lamp sideways through the exposure; a distant pixel covers a range of tilts.
              vec2 sweep = vStreakTravel * soraRealMotion - travel;
              float slide = .3 * abs(dot(sweep, side.xz)) / (rise * lensRange);
              vec2 pixel = min(fwidth(tilt), vec2(.5));
              vec2 wide = sqrt(extent * extent + vec2(.08 * pixel.x * pixel.x, slide * slide + .08 * pixel.y * pixel.y));
              float kept = extent.x * extent.y / (wide.x * wide.y);
              float film = sqrt(mix(FILM_SLOPE * FILM_SLOPE, .33 * FILM_SLOPE * FILM_SLOPE, sheet) * tailOptics.y * tailOptics.y + waves);
              float eyeRise = dot(eye, facing);
              float mirrored = lampImageShare(tilt, wide, film) * facetView(eyeRise, tilt.x, film);
              float stones = lampImageShare(tilt, wide, STONE_SLOPE) * facetView(eyeRise, tilt.x, STONE_SLOPE);
              // Close by, the rings drawn above already carry part of the slope the drops give the water.
              float struck = smoothstep(0., .6, soraRealRain), ruffled = sqrt(POOL_SLOPE * POOL_SLOPE + waves + RAIN_SLOPE * RAIN_SLOPE * soraRealRain * mix(.5, 1., blurred));
              float still = lampPoolShare(tilt, wide, ruffled, 1. - headLamp);
              if (struck > 0.) still = mix(still, lampImageShare(tilt, wide, ruffled) * facetView(eyeRise, tilt.x, ruffled), .8 * struck);
              float bare = (1. - sheet) * .32 + .3 * froth;
              float share = mix(mix(mirrored, stones, min(.75, bare)), still, pool * (1. - .7 * froth)) * kept;
              // Bright stones where the film breaks. They run together once the exposure spans several of them.
              if (wetDetail > 0. && foot < .2) {
                float grain = soraStoneLight(vStreakPos.xz, dx, dy, soraWetSweep());
                share *= mix(1., grain, wetDetail * (1. - smoothstep(.04, .2, foot)) * (1. - .8 * sheet) * (1. - pool));
              }
              // Water's reflectance at the facet that does the mirroring.
              float incidence = clamp(dot(eye, normalize(bisector)), 0., 1.);
              float fresnel = .02 + .98 * pow(1. - incidence, 5.);
              // The lens throws most of its light level. The bumper hides it from the road right behind the car.
              float level = clamp(-dot(lens3, eyeward), 0., 1.);
              float throwOut = mix(.12 + .88 * level * level, .3 + .7 * level, headLamp) * smoothstep(.06, .42, past);
              float lit = tailOptics.z * mix(1., tailOptics.w, headLamp) * vStreakGain * fresnel * share * throwOut * coated;
              // A red lens passes a little orange. It only shows where the image is bright enough to saturate the film.
              vec3 glass = mix(vec3(1., .058, .009), mix(vec3(1., .86, .66), vec3(1., .62, .2), yellow), headLamp);
              light += glass * (lit * filmed * ends);
            }
            gl_FragColor = vec4(light * opacity, 1.);
            return;
          }
`;

/** The model's constants as the shader's defines (one source for both). */
export const lampImageDefines = (length: number, under: number, cell: number, offset: number) => /* glsl */ `
#define STREAK_LENGTH ${length.toFixed(3)}
#define STREAK_UNDER ${under.toFixed(3)}
#define ROAD_FILM_CELL ${cell.toFixed(1)}
#define ROAD_FILM_OFFSET ${offset.toFixed(1)}
#define FILM_SLOPE ${LAMP_WATER.film.toFixed(4)}
#define POOL_SLOPE ${LAMP_WATER.pool.toFixed(4)}
#define STONE_SLOPE ${LAMP_WATER.stones.toFixed(4)}
#define WAVE_SLOPE ${LAMP_WATER.waves.toFixed(4)}
#define RAIN_SLOPE ${LAMP_WATER.rain.toFixed(4)}
#define DRY_POOL ${LAMP_DRY_POOL.toFixed(4)}
#define LAMP_TAIL_HEIGHT ${LAMP_HALF_HEIGHT.tail.toFixed(4)}
#define LAMP_HEAD_HEIGHT ${LAMP_HALF_HEIGHT.head.toFixed(4)}
`;
