/**
 * The real picture's light, mood by mood (round 26, LIGHT): pure data and functions, no three.js objects, so the
 * tables, the sky model, the falloff and the exposure are unit-tested (tests/real-picture-light*.test.ts).
 *
 * Photographs are made of light. Every mood here is set as a photographer would meet it:
 *
 * - The sky is a physically based single-scattering atmosphere (Rayleigh + Mie, Nishita's model) for whatever lights
 *   it (the sun by day, the moon at night), blended toward the CIE overcast distribution as cloud cover rises, plus the
 *   city's own light pollution under the cloud base at night. No painted clouds, no cartoon stars.
 * - The key light's colour is the sun's (or moon's) light after the atmosphere it crosses (reddened at the horizon).
 * - Values are "pre-exposed" (as Unreal's pre-exposure): one scene-linear scale in which the night's street lamps keep
 *   their candela (world.ts's 620 cd lamp pools at decay 2), and each mood's sun and sky are set in that scale as a
 *   photograph of that hour would balance them against the lamps. `exposure` is the camera's remaining bias for the
 *   pipeline's tone map; `white` its white balance (per-channel multipliers, luminance-neutral).
 */

export type Rgb = readonly [number, number, number];
type MutableRgb = [number, number, number];

/** 1986 Japan's light sources, linear Rec.709 chromaticity at unit luminance (blackbody/line spectra, approximated). */
export const LAMP_TYPES = {
  /** High-pressure sodium (arterial roads, the Shuto expressway since the 1970s): about 2000 K, orange-pink. */
  sodium: [1.0, 0.56, 0.2],
  /** Mercury vapour (side streets, older posts): blue-green-white. */
  mercury: [0.72, 0.98, 0.96],
  /** Low-voltage incandescent (shops, lanterns, homes): about 2700 K. */
  incandescent: [1.0, 0.68, 0.4],
  /** Cool-white fluorescent tubes (offices, convenience stores): about 4200 K, a touch green. */
  fluorescent: [0.9, 1.0, 0.96],
} as const satisfies Record<string, Rgb>;
export type LampType = keyof typeof LAMP_TYPES;

const luminance = (c: Rgb) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** A lamp type's colour scaled to unit luminance (so intensity stays the lamp's photometric value). */
export function lampColour(type: LampType): Rgb {
  const c = LAMP_TYPES[type], l = luminance(c);
  return [c[0] / l, c[1] / l, c[2] / l];
}

/**
 * Irradiance a point source of `intensity` (cd) puts on a surface `distance` metres away whose normal makes `cosine`
 * with the direction to it: inverse square times Lambert's cosine. Within `radius` the source is treated as a disc
 * (no singularity at the bulb).
 */
export function pointIrradiance(intensity: number, distance: number, cosine = 1, radius = 0.25): number {
  const d2 = Math.max(distance * distance, radius * radius);
  return intensity * Math.max(cosine, 0) / d2;
}

// ---------------------------------------------------------------------------------------------------------------
// The atmosphere (single scattering, Nishita 1993; Mie as in Bruneton & Neyret 2008; Rayleigh and ozone per channel).
// ---------------------------------------------------------------------------------------------------------------
const EARTH = 6360e3, TOP = 6420e3, H_R = 8e3, H_M = 1.2e3;
/**
 * Rayleigh scattering per metre at sea level for the picture's linear sRGB channels: lambda^-4 averaged over each
 * channel's sensitivity (CIE 1931 through sRGB's matrix, equal-energy light), not the usual single wavelengths 680, 550
 * and 440 nm (5.8, 13.5, 33.1). Red at 680 nm scattered a quarter too little: the sky lit by a low sun too cyan, the sun
 * itself too red.
 */
const BETA_R: Rgb = [7.33e-6, 13.74e-6, 32.64e-6];
const BETA_M = 21e-6, MIE_EXTINCTION = 1.11, MIE_G = 0.76;
const VIEW_STEPS = 12, LIGHT_STEPS = 6;
/**
 * Ozone's absorption (per metre at the layer's peak, 300 Dobson units; it scatters nothing), in a layer peaking at 25
 * km and gone at 10 and 40 (critique 2's C2), averaged over the channels as Rayleigh's is. The Chappuis band peaks at
 * 600 nm, inside the red channel: it takes red and some green out of light that has crossed a long slant of air and
 * leaves blue, which is why the zenith stays blue after sunset. The single wavelengths (0.650, 1.881, 0.085 per 1000 km
 * at 680, 550 and 440 nm) took green three times as fast as red and turned a set sun's sky magenta
 * (kyoto-1986:0:0.5, round 26 m7b: the open shade's light R 1.47 : G .85 : B 1.04 at unit luminance).
 */
const BETA_O: Rgb = [2.66e-6, 1.71e-6, 0];
const ozone = (height: number) => Math.max(0, 1 - Math.abs(height - 25e3) / 15e3);
/** The horizon's lift (rad, about 3.4 degrees): skyScatter. */
const HORIZON_LIFT = 0.06;

function rayToTop(height: number, mu: number): number {
  // Distance from radius `height` along a ray with cosine `mu` to the atmosphere's top.
  const b = height * mu, c = height * height - TOP * TOP;
  return -b + Math.sqrt(Math.max(b * b - c, 0));
}
function hitsGround(height: number, mu: number): boolean {
  if (mu >= 0) return false;
  const b = height * mu, c = height * height - EARTH * EARTH;
  return b * b - c >= 0;
}

/** Optical depth (Rayleigh, Mie, ozone) from a point at radius `height` toward a direction with cosine `mu`. */
function opticalDepth(height: number, mu: number, out: MutableRgb): MutableRgb | null {
  if (hitsGround(height, mu)) return null;
  const length = rayToTop(height, mu), step = length / LIGHT_STEPS;
  let r = 0, m = 0, o = 0;
  for (let i = 0; i < LIGHT_STEPS; i++) {
    const t = (i + 0.5) * step;
    const h = Math.sqrt(height * height + t * t + 2 * height * t * mu) - EARTH;
    r += Math.exp(-h / H_R) * step; m += Math.exp(-h / H_M) * step; o += ozone(h) * step;
  }
  out[0] = r; out[1] = m; out[2] = o;
  return out;
}

const scratchDepth: MutableRgb = [0, 0, 0];

/** Transmittance of the light from a source at `elevation` (rad) down to the ground: the sun's (or moon's) colour. */
export function sourceTransmittance(elevation: number, out: MutableRgb = [0, 0, 0]): Rgb {
  const depth = opticalDepth(EARTH + 2, Math.sin(Math.max(elevation, -0.02)), scratchDepth);
  if (!depth) { out[0] = out[1] = out[2] = 0; return out; }
  const [r, m, o] = depth;
  for (let k = 0; k < 3; k++) out[k] = Math.exp(-(BETA_R[k]! * r + BETA_M * MIE_EXTINCTION * m + BETA_O[k]! * o));
  return out;
}

/**
 * The share of a source's light (transmittance per channel) that reaches a cloud layer `altitude` metres up with the
 * source at `elevation` (rad, below the horizon too): the clouds of a sunset. A cloud a few kilometres up still sees a
 * sun that has set on the ground, through the long slant of low air that reddens it (2 degrees down for 4 km, 3 for 8
 * km); once the ray toward it grazes the ground the cloud is in the Earth's shadow. The edge is soft over the lowest
 * kilometre (the sun's disc, refraction and the haze near the ground). Integrated in 96 steps (a grazing slant's air is
 * thickest at its tangent point, which 6 steps miss).
 */
export function cloudSunlight(elevation: number, altitude: number): Rgb {
  const r = EARTH + Math.max(altitude, 1), mu = Math.sin(Math.max(Math.min(elevation, Math.PI / 2), -0.2));
  // The ray's lowest point: the cloud itself if the source is up, else its tangent point.
  const lowest = mu >= 0 ? r - EARTH : r * Math.sqrt(1 - mu * mu) - EARTH;
  const lit = smoothstep(0, 1000, lowest);
  if (!(lit > 0)) return [0, 0, 0];
  const length = rayToTop(r, mu), steps = 96, step = length / steps;
  let dr = 0, dm = 0, dO = 0;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * step;
    const h = Math.sqrt(r * r + t * t + 2 * r * t * mu) - EARTH;
    dr += Math.exp(-h / H_R) * step; dm += Math.exp(-h / H_M) * step; dO += ozone(h) * step;
  }
  return BETA_R.map((beta, k) => lit * Math.exp(-(beta * dr + BETA_M * MIE_EXTINCTION * dm + BETA_O[k]! * dO))) as unknown as Rgb;
}

/**
 * Sky radiance toward a direction at `elevation` (rad, above the horizon) and `azimuth` (rad, from the light's
 * azimuth), lit by a source of unit irradiance at `lightElevation`. Below the horizon the view is clamped to it (the
 * ground and the haze above it are handled by the fog and the scene).
 */
export function skyScatter(elevation: number, azimuth: number, lightElevation: number): Rgb {
  // Single scattering leaves the last degrees above the horizon dark and orange (the light scattered there is put out
  // again over hundreds of kilometres of air); multiple scattering fills them with the bright haze a camera sees. The
  // view is lifted smoothly by HORIZON_LIFT there, which keeps the gradient above it.
  const e = Math.hypot(Math.max(elevation, 0), HORIZON_LIFT);
  const view: Rgb = [Math.cos(e) * Math.cos(azimuth), Math.sin(e), Math.cos(e) * Math.sin(azimuth)];
  const light: Rgb = [Math.cos(lightElevation), Math.sin(lightElevation), 0];
  const mu = view[0] * light[0] + view[1] * light[1] + view[2] * light[2];
  const phaseR = 3 / (16 * Math.PI) * (1 + mu * mu);
  const g2 = MIE_G * MIE_G;
  const phaseM = 3 / (8 * Math.PI) * ((1 - g2) * (1 + mu * mu)) / ((2 + g2) * Math.pow(1 + g2 - 2 * MIE_G * mu, 1.5));
  const height = EARTH + 2, length = rayToTop(height, view[1]), step = length / VIEW_STEPS;
  let sumR0 = 0, sumR1 = 0, sumR2 = 0, sumM0 = 0, sumM1 = 0, sumM2 = 0, depthR = 0, depthM = 0, depthO = 0;
  for (let i = 0; i < VIEW_STEPS; i++) {
    const t = (i + 0.5) * step;
    const x = view[0] * t, y = height + view[1] * t, z = view[2] * t;
    const radius = Math.sqrt(x * x + y * y + z * z), h = radius - EARTH;
    const hr = Math.exp(-h / H_R) * step, hm = Math.exp(-h / H_M) * step;
    depthR += hr; depthM += hm; depthO += ozone(h) * step;
    // The light's cosine at this sample (the local up is the sample's radius).
    const lightMu = (x * light[0] + y * light[1] + z * light[2]) / radius;
    const toLight = opticalDepth(radius, lightMu, scratchDepth);
    if (!toLight) continue;
    const tauR = depthR + toLight[0], tauM = (depthM + toLight[1]) * MIE_EXTINCTION, tauO = depthO + toLight[2];
    const a0 = Math.exp(-(BETA_R[0] * tauR + BETA_M * tauM + BETA_O[0] * tauO));
    const a1 = Math.exp(-(BETA_R[1] * tauR + BETA_M * tauM + BETA_O[1] * tauO));
    const a2 = Math.exp(-(BETA_R[2] * tauR + BETA_M * tauM + BETA_O[2] * tauO));
    sumR0 += a0 * hr; sumR1 += a1 * hr; sumR2 += a2 * hr;
    sumM0 += a0 * hm; sumM1 += a1 * hm; sumM2 += a2 * hm;
  }
  return [
    sumR0 * BETA_R[0] * phaseR + sumM0 * BETA_M * phaseM,
    sumR1 * BETA_R[1] * phaseR + sumM1 * BETA_M * phaseM,
    sumR2 * BETA_R[2] * phaseR + sumM2 * BETA_M * phaseM,
  ];
}

/** The sky lookup's layout: elevation rows (denser near the horizon) by azimuth columns (0..pi from the light). */
export const SKY_LUT = { width: 16, height: 32 } as const;
/** Elevation (rad) of lookup row coordinate `v` in 0..1: v^2 spreads the rows toward the horizon. */
export const skyLutElevation = (v: number) => v * v * (Math.PI / 2);

/**
 * The twilight's multiply scattered sky (per unit source irradiance) at a direction for the sun at `lightElevation`.
 * Single scattering goes black away from a set sun and collapses some 600 times from 3 to 7 degrees under the horizon;
 * the real zenith falls about ten times per 3 degrees and the whole sky stays the blue hour's deep blue (ozone takes the
 * orange). This adds 0.8 of single scattering's zenith at 3 degrees down (unit luminance colour), the same above it
 * fading out by the time the sun is 6 degrees up (the calibrated day sky is single scattering's), and ten times less
 * per 3 degrees below it.
 */
export function twilightScatter(elevation: number, azimuth: number, lightElevation: number): Rgb {
  const deg = lightElevation * 180 / Math.PI;
  const fade = 1 - smoothstep(0, 6, deg);
  if (!(fade > 0)) return [0, 0, 0];
  const level = TWILIGHT_ZENITH * Math.pow(10, (Math.min(deg, -3) + 3) / 3) * fade;
  // A little brighter low and toward the set sun; blue.
  const shape = (0.75 + 0.25 * (1 - Math.sin(Math.max(elevation, 0)))) * (0.8 + 0.4 * (0.5 + 0.5 * Math.cos(azimuth)));
  return [TWILIGHT_BLUE[0] * level * shape, TWILIGHT_BLUE[1] * level * shape, TWILIGHT_BLUE[2] * level * shape];
}
/** 0.8 of single scattering's zenith with the sun 3 degrees down (2.6e-4 per unit irradiance), and its colour. */
const TWILIGHT_ZENITH = 2.1e-4;
const TWILIGHT_BLUE: Rgb = [0.55, 0.96, 2.7];

/**
 * Fills an RGBA float lookup (SKY_LUT) with skyScatter (and the twilight's multiple scattering) for a light at
 * `lightElevation`: every row, or rows fromRow..toRow-1 (a rebuild spread over frames, light-sky.ts).
 */
export function fillSkyLut(out: Float32Array, lightElevation: number, fromRow = 0, toRow: number = SKY_LUT.height): Float32Array {
  const { width, height } = SKY_LUT;
  for (let row = Math.max(fromRow, 0); row < Math.min(toRow, height); row++) {
    const elevation = skyLutElevation(row / (height - 1));
    for (let column = 0; column < width; column++) {
      const azimuth = column / (width - 1) * Math.PI;
      const c = skyScatter(elevation, azimuth, lightElevation), m = twilightScatter(elevation, azimuth, lightElevation);
      const i = (row * width + column) * 4;
      out[i] = c[0] + m[0]; out[i + 1] = c[1] + m[1]; out[i + 2] = c[2] + m[2]; out[i + 3] = 1;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// The moods.
// ---------------------------------------------------------------------------------------------------------------

/** What the race knows about the hour and the weather (world.ts computes these for every picture). */
export interface RealLightInput {
  /** world.ts's daylight scale: 0 night, .45 dusk, 1 sunrise. */
  readonly daylight: number;
  /** The key light's true elevation (rad): the sun from dusk on, the moon at night (world.ts sun.elevation). */
  readonly sunElevation: number;
  /** The course's night: Tokyo's city, Hakone's mountain pass, Yokohama's harbour. */
  readonly night: 'city' | 'mountain' | 'harbor';
  /** 0..1 rain falling (the race's weather), already eased. */
  readonly weather: number;
  /** A late-day route's golden hours (world.ts `golden`), 0..1. */
  readonly golden: number;
  /** A spring dawn (world.ts `dawn`), 0..1. */
  readonly dawn: number;
  /** The street lamps' share of their night intensity (world.ts lamp fade, 0..1). */
  readonly lampsOn: number;
}

/** Everything the real picture's light sets for one frame. Colours are linear Rec.709. */
export interface RealLightFrame {
  /** Night share (1 full night, 0 day): the photograph's hour. */
  readonly night: number;
  /** 0 clear .. 1 overcast. */
  readonly cloud: number;
  /** The altocumulus field's cover and the cirrus (0..1), above the broken cumulus and under any deck (light-sky.ts). */
  readonly alto: number; readonly cirrus: number;
  /** 0..1 rain falling in the picture (the race's weather, or the mood's own rainy night). */
  readonly rain: number;
  /** The elevation (rad) of what lights the sky: the moon at night, else the sun, below the horizon through twilight. */
  readonly skyElevation: number;
  /** 1 while the moon lights the sky (night), 0 the sun. */
  readonly moon: number;
  /** The key light (sun or moon) after the atmosphere, and its strength in the scene's pre-exposed units. */
  readonly keyColour: Rgb; readonly keyIntensity: number;
  /** The hemisphere fill: sky and ground colours, intensity. */
  readonly fillSky: Rgb; readonly fillGround: Rgb; readonly fillIntensity: number;
  /** Gain on the sky model (the LUT is per unit source irradiance), its overcast radiance and the city's glow under it. */
  readonly skyGain: number; readonly overcast: Rgb; readonly cityGlow: Rgb;
  /** The environment (the real sky's own PMREM) intensity. */
  readonly environment: number;
  /** Fog: in-scattered colour (the horizon's radiance) and exp2 density (1/m). */
  readonly fogColour: Rgb; readonly fogDensity: number;
  /** Ground mist: density at the ground (1/m), thinning with height (real/light-fog.ts). */
  readonly mist: number;
  /** Street-lamp pools: colour (unit luminance), intensity (cd at the pool spot) and the lens/halo gain. */
  readonly lampColour: Rgb; readonly lampIntensity: number; readonly lampHalo: number;
  /**
   * The lamps' glow at the lens (cd, as `lampIntensity`): their halos. Through the golden hours the lamps come on and
   * glow, but the light they throw (`lampIntensity`: pools, spill, head lamps) is lost in the sun's (round 27 pass 3).
   */
  readonly lampLens: number;
  /**
   * The graduated filter over the sky at dusk and twilight (stops): the visible sky held back this much from about 13
   * degrees up, graded to nothing at the horizon band (its light on the scene is not filtered).
   */
  readonly skyHold: number;
  /**
   * The hold's colour (its saturation, the violet above and the orange band toward the sun) at least this share whatever
   * its stops (round 27 pass 5: a sunrise's sky, its colour without holding the sky back).
   */
  readonly skyGrade: number;
  /** The grad's stops without its colour (round 27 pass 5: a raining deck by day held over its bright band low). */
  readonly deckHold: number;
  /** The altocumulus kept toward the horizon (1 all; dusk thins it there so the band under it shows). */
  readonly altoHorizon: number;
  /** The lamps' level against the course's night (0 by day .. 1 at night): their bounce light (world-gi.ts) follows it. */
  readonly lampLevel: number;
  /**
   * The player's head lamps as a share of their night beam: the lamps' level from dusk to night, a little under a raining
   * deck by day (the beam lost in the daylight but for its glints on the wet road), none in the sun.
   */
  readonly headLamps: number;
  /**
   * The weight of PIPELINE's ambient occlusion for the mood (1 as tuned): a low sun's shade is lit by the open evening
   * sky and the sunlit ground, which the occlusion's crush took to black (round 27 pass 4; `realLight.ao`).
   */
  readonly ao: number;
  /** Shop-front spill (cd per fixture) and colour. */
  readonly shopColour: Rgb; readonly shopIntensity: number;
  /**
   * The city's pavement pools before the lit fronts (period-city/shop-light.ts `shopPoolLight`, CITY's; rule F2: LIGHT
   * calibrates them): the light at the facade (scene-linear), the metres it falls by e toward the kerb, the curb face's
   * share of the walk's edge light.
   */
  readonly shopPool: number; readonly shopPoolFall: number; readonly shopPoolKerb: number;
  /** Lit windows (scenery and period city): upper and ground share lit, emissive gain, cool share; shop diffusers; signs. */
  readonly windowsUpper: number; readonly windowsGround: number; readonly windowGain: number; readonly windowCool: number;
  readonly diffuser: number; readonly signs: number;
  /**
   * The landmarks' floodlights (CITY's floodlit stone, `setPeriodCityLighting`): their wash at the foot and their cut of
   * the sky's light on the stone (pass 4: cut by DUSK_FLOOD_CUT through blue hour, while the sky still lights it).
   */
  readonly flood: number;
  /** The world bounce fill's colour and its share of the old pixel-art fill. */
  readonly giFill: Rgb; readonly giFillShare: number;
  /**
   * The share of world.ts's damp road (its painted wetness before the weather) a photograph of this hour keeps: 0 a dry
   * road (a clear moonlit night's), 1 world.ts's own. Rain, the race's or the mood's, wets it whatever the share
   * (`realRoadWetness`).
   */
  readonly damp: number;
  /** The camera: exposure bias (linear, times the pipeline's base) and white balance (per-channel, luminance-neutral). */
  readonly exposure: number; readonly white: Rgb;
  /** The pipeline's glare share (wet air and rain scatter more of each lamp into its halo). */
  readonly bloom: number;
}

/** A course's own photograph of each hour (the keys interpolate by daylight). */
interface MoodKey {
  readonly cloud: number; readonly rain: number;
  /** The sky's altocumulus (cover of its field, 0..1) and cirrus (0..1): the clouds a low sun lights (light-sky.ts). */
  readonly alto: number; readonly cirrus: number;
  readonly key: number; readonly fill: number; readonly fillSky: Rgb; readonly fillGround: Rgb;
  readonly skyGain: number; readonly overcast: Rgb; readonly cityGlow: Rgb;
  readonly fogDensity: number; readonly mist: number;
  readonly lamp: LampType; readonly lampIntensity: number; readonly halo: number; readonly shop: number;
  readonly shopPool: number; readonly shopPoolFall: number; readonly shopPoolKerb: number;
  readonly windowsUpper: number; readonly windowsGround: number; readonly windowGain: number; readonly windowCool: number;
  readonly diffuser: number; readonly signs: number;
  readonly giFill: Rgb; readonly giFillShare: number; readonly damp: number;
  readonly exposure: number; readonly kelvin: number; readonly bloom: number;
}

/**
 * The night keys per course. Tokyo's night is the owner's target: an overcast, rainy city night (a near-black blue-grey
 * cloud deck lit faintly by the city from below, sodium lamps as the light, lit rooms the brightest large areas). Hakone's
 * pass is a clear mountain night under a moon; Yokohama's harbour an overcast damp night with the wettest ground.
 */
const NIGHT_KEYS: Record<RealLightInput['night'], MoodKey> = {
  city: {
    cloud: 1, rain: 1, alto: 0, cirrus: 0, key: 0.0, fill: 0.018, fillSky: [0.55, 0.62, 0.8], fillGround: [0.36, 0.34, 0.33],
    // The deck: a dark blue-grey ceiling in banks over black rooflines, lifting into the city's lit haze at the horizon
    // (the target's sky samples (21, 28, 37) between banks, (38, 46, 59) on them and (41, 48, 59) over the far blocks:
    // through the pipeline about .029/.048/.052 red); it also feeds the environment, the facades' sky light. Round 27:
    // a violet-blue deck lit from below in an orange-pink glow from the streets, bright enough to silhouette the roofs,
    // towers and wires (the mock-ups' rainy nights; the grey deck read as a black sky on the sheets). Pass 2: about
    // twice pass 1's (.04, .05, .092) and (.032, .022, .03); the sky band at 0:0.3 sRGB (51, 45, 53) to (80, 63, 73).
    // Pass 4: that read as a lilac sheet from horizon to zenith, its haze lifting the blacks. A blue deck (the owner's
    // photograph's sky (28, 36, 45) at the zenith) and a sodium glow kept low (light-sky-glsl.ts: little of it over the
    // deck's height at night; the scud lit by it only near the horizon; the haze half of it): the zenith at 0:0.3
    // (69, 53, 69) to (26, 28, 43), the low sky over the far blocks (127, 95, 89) to (90, 70, 63).
    skyGain: 0, overcast: [0.035, 0.06, 0.15], cityGlow: [0.05, 0.028, 0.01],
    // The air brought forward: about 80%, 57%, 19% through 50, 100, 200 m of street in the rain (haze x1.5, mist x1.6).
    fogDensity: 0.0035, mist: 0.0028, lamp: 'sodium', lampIntensity: 420, halo: 1, shop: 1.1, shopPool: 0.5, shopPoolFall: 1.5, shopPoolKerb: 0.2,
    // The street is lit by its rooms, fronts and signs, the lamps its accents (m1b): more upper rooms lit (CITY's real
    // glass keeps about .6 of them), signs and diffusers a little brighter.
    windowsUpper: 0.9, windowsGround: 0.95, windowGain: 4, windowCool: 0.3, diffuser: 4.2, signs: 0.8,
    // The city's own bounce on every wall and crown away from the lamps (its lit rooms, signs and lamps off the street
    // and the deck): dark, never black, the tile grid readable as the target's (its unlit walls sample sRGB 30-45, about
    // .04-.056 through the pipeline: a quarter-albedo tile under some .12 of fill with the deck's own light).
    giFill: [0.105, 0.112, 0.133], giFillShare: 1, damp: 1, exposure: 1, kelvin: 4300, bloom: 1,
  },
  mountain: {
    cloud: 0.15, rain: 0, alto: 0.25, cirrus: 0.1, key: 0.05, fill: 0.012, fillSky: [0.55, 0.65, 0.95], fillGround: [0.3, 0.3, 0.3],
    skyGain: 2, overcast: [0.006, 0.007, 0.01], cityGlow: [0.004, 0.0035, 0.0035],
    fogDensity: 0.0016, mist: 0.005, lamp: 'mercury', lampIntensity: 480, halo: 0.6, shop: 1, shopPool: 0.8, shopPoolFall: 1.5, shopPoolKerb: 0.2,
    windowsUpper: 0.55, windowsGround: 0.85, windowGain: 2.6, windowCool: 0.2, diffuser: 3, signs: 0.5,
    // A clear, dry night under the moon: no rain has fallen, so the road is dry (world.ts's damp .6 is the pixel art's
    // painted sheen; it gave the arcade's moonlit mountain full mirror tail-lamp tracks).
    giFill: [0.025, 0.03, 0.05], giFillShare: 0.3, damp: 0, exposure: 1.05, kelvin: 4800, bloom: 0.7,
  },
  harbor: {
    cloud: 0.8, rain: 0, alto: 0, cirrus: 0, key: 0.01, fill: 0.016, fillSky: [0.55, 0.65, 0.9], fillGround: [0.36, 0.34, 0.33],
    // Yokohama's deck: like Tokyo's, a little thinner and warmer-lit from the port's sodium below.
    skyGain: 1, overcast: [0.03, 0.035, 0.046], cityGlow: [0.018, 0.017, 0.017],
    fogDensity: 0.0032, mist: 0.003, lamp: 'sodium', lampIntensity: 480, halo: 0.85, shop: 1.15, shopPool: 0.8, shopPoolFall: 1.5, shopPoolKerb: 0.2,
    windowsUpper: 0.65, windowsGround: 0.9, windowGain: 3, windowCool: 0.3, diffuser: 3.4, signs: 0.6,
    giFill: [0.03, 0.034, 0.05], giFillShare: 0.35, damp: 1, exposure: 1, kelvin: 4300, bloom: 0.9,
  },
};

/** Dusk (daylight .45): a real gradient sky after sunset, the lamps coming on, the first rooms lit. */
const DUSK_KEY: MoodKey = {
  cloud: 0.3, rain: 0, alto: 0.7, cirrus: 0.45, key: 0.5, fill: 0.08, fillSky: [0.55, 0.62, 0.95], fillGround: [0.4, 0.32, 0.28],
  skyGain: 200, overcast: [0.08, 0.075, 0.085], cityGlow: [0.02, 0.014, 0.01],
  fogDensity: 0.0022, mist: 0.001, lamp: 'sodium', lampIntensity: 400, halo: 0.45, shop: 1.1, shopPool: 0.8, shopPoolFall: 1.5, shopPoolKerb: 0.2,
  // The town lit as dusk falls (pass 3: the rooms, fronts and signs carry the street against the sky's fading light, as
  // the mock-ups' lit windows do): more rooms lit and twice pass 2's gain (1.6, diffusers 2, signs .35).
  windowsUpper: 0.6, windowsGround: 0.8, windowGain: 3.5, windowCool: 0.25, diffuser: 3.5, signs: 0.5,
  giFill: [0.05, 0.055, 0.08], giFillShare: 0.25, damp: 1, exposure: 1.1, kelvin: 5600, bloom: 0.5,
};

/**
 * Sunrise / day (daylight 1): a low warm sun, long shadows, a physically lit sky, morning mist, lamps nearly out.
 * Calibrated as a photograph at f/8 (round 26 m1b: the sky at gain 200 lit the scene five to seventeen times more than
 * the sun did and its horizon, the haze's colour, glowed at 3-4 times white): the sky now stands to the sun as a clear
 * sky does. Gain 10 (round 26 day4; 20 before): on level ground the sun gives 2.7 times the sky's light with the sun
 * 30 degrees up (a clear city sky's, turbidity 3-4; gain 20 gave 1.3, a hazy sky's: shadows grey and flat, the zenith
 * pale), 1.2 times with it 10 degrees up, 3.5 times at 45; the sky's own shape (its irradiance over pi and the zenith,
 * 2.03) is CIE clear's (2.04). The hemisphere fill is only the ground's bounce (the sky's own PMREM is the sky
 * light; round 27 halved it, .1 to .05: it laid a grey floor under every shadow, the sky's blue in the shade now
 * shows), and the exposure puts sunlit asphalt in the low mid-tones and a sunlit white wall just under the shoulder
 * (through the pipeline's base exposure 1 and its contrast 1.2 about mid grey).
 */
const DAY_KEY: MoodKey = {
  cloud: 0.15, rain: 0, alto: 0.12, cirrus: 0.2, key: 2.6, fill: 0.05, fillSky: [0.62, 0.74, 1.0], fillGround: [0.42, 0.38, 0.33],
  skyGain: 10, overcast: [0.5, 0.52, 0.56], cityGlow: [0, 0, 0],
  // A clear day's air: half the light gone over 700 m (a hazy 1986 city morning, not a fog); dawn thickens it.
  fogDensity: 0.0013, mist: 0.0012, lamp: 'sodium', lampIntensity: 0, halo: 0, shop: 0.4, shopPool: 0, shopPoolFall: 1.5, shopPoolKerb: 0.2,
  windowsUpper: 0.35, windowsGround: 0.55, windowGain: 0.7, windowCool: 0.1, diffuser: 0.8, signs: 0,
  giFill: [0.05, 0.055, 0.07], giFillShare: 0, damp: 1, exposure: 1.8, kelvin: 6000, bloom: 0.25,
};

/**
 * The photograph's sun in a late route's golden hours (rad): 2 degrees, minutes before sunset (the mock-ups' hour), its
 * light amber through the air and its shadows long (round 27; world.ts keeps its key at 30 degrees for the painted art,
 * a midday look under the real sky: the real key is aimed at this sun, no lower than 10 degrees, light.ts). 14 degrees
 * (day5) kept the midday white; 6 (pass 1) warmed the walls but, with a stop more exposure, washed the sky white; 2
 * with a third of a stop (pass 2) keeps the sky's gradient, cream at the sun's horizon and blue overhead.
 */
export const GOLDEN_SUN = 2 * Math.PI / 180;
/** The golden hours' air: clear evening air, the haze thinned by this share (pass 1's read milky over the far land). */
const GOLDEN_CLEAR_AIR = 0.45;
/**
 * The golden hours' shade (pass 3): the hemisphere fill at GOLDEN_FILL, its sky a clear evening's blue and its ground the
 * sunlit ground's warm bounce (the key's colour at GOLDEN_BOUNCE of its luminance), so the shade falls blue with its
 * texture, not black. The key's colour is normalised and its strength the table's, so a 2-degree sun stands some ten
 * times too strong against its own sky (the air passes .08 of its light at 2 degrees, .76 at 30), the sun's shade
 * crushed six stops under its light (pass 2: 9-14% of Irohazaka's pixels under 2%): the fill is the sky light a real
 * sunset's shade has, about a fifth of the sun's on a wall turned away (2.6 / 4.6, the sky's own .1 of it). Pass 5: a
 * low sun's whole sky as an up-facing surface sees it (its warm band toward the sun with the blue overhead), not the
 * zenith's blue alone: the road in shade read blue-grey (Irohazaka 0:0.3 blue/red 1.15-1.21 without ROAD's `bounce`, .99
 * now), and the ground's bounce GOLDEN_GROUND of the key's luminance on the walls, trunks and car sides (the ground term
 * reaches only faces turned from the sky; the dawn's stays GOLDEN_BOUNCE). With ROAD's `bounce` at .04 the shaded road
 * reads a touch warm (.91, Nara .84); at its .08 brown (.85, .81).
 */
const GOLDEN_FILL = 1.4, GOLDEN_FILL_SKY: Rgb = [0.62, 0.68, 0.92], GOLDEN_BOUNCE = 0.55, GOLDEN_GROUND = 0.85;
/**
 * The camera opened up for the golden hours' low sun, metered for the sky and the sunlit faces (their highlights kept;
 * the shade falls): a third of a stop more than the day's (pass 1's full stop washed the sky white).
 */
const GOLDEN_EXPOSURE = 0.35;
/**
 * Blue hour's fill (pass 4): the sky's bounce (the hemisphere fill and the world fill's share) up by DUSK_FILL at full
 * blue hour, the sky still lit while the night's keys set it low: Kyoto 0.5:0.453's riverbank crowns and stone stood
 * near black against the lit sky (2.3% of pixels under 2% luma; 1.2% at three times the fill). Pass 5: DUSK_SHALLOW_FILL
 * of it just after sunset, whole from the sun 4.5 degrees down (`deep`), so the facades fall dark under the lamps.
 */
const DUSK_FILL = 2, DUSK_SHALLOW_FILL = 0.5;
/**
 * The landmarks' floodlights: FLOOD of the signs' level (world.ts's own since round 23), cut by DUSK_FLOOD_CUT at full
 * blue hour. CITY's floodlit stone loses .8 of the sky's light under full floodlighting and its wash fades out by 14 m,
 * so at dusk Kyoto's 24 m great torii stood black against the lit sky; at a quarter it reads vermilion.
 */
const FLOOD = 1.1, DUSK_FLOOD_CUT = 0.75;
/**
 * Rain by day: a darker, cooler exposure under the deck (its white sky), the street lamps switched on (a share of their
 * night light and halo) and the head lamps at a share of their night beam (pass 2's .35 left a pool round the car).
 */
const RAIN_DAY_EXPOSURE = 0.35, RAIN_DAY_LAMPS = 0.35, RAIN_DAY_HALO = 0.4, RAIN_DAY_HEAD = 0.03;
/**
 * Rain by day's deck (pass 5): the visible deck held RAIN_DECK stops over its bright band low as a grey grad (with
 * a twilight's hold, the greater of the two), so a heavy, textured deck hangs over the far light and the wet road
 * mirrors a dark sky over a bright band rather than an even pale one (Tokyo 1:0.3 in rain: the upper sky 180-205 of
 * 255, 120-155 now). A camera's grad: the light on the street is the deck's own (the environment never reads it), so
 * the fill, in proportion to that light, stays.
 */
const RAIN_DECK = 1;
/**
 * The street lamps' glow at the lens through the golden hours (on as the sun sets: a share of their night intensity)
 * and its halo. Only the lens: a sunlit road shows no lamp's pool (pass 2 also threw the light, and the head lamps at
 * this share left a milky pool round the car).
 */
const GOLDEN_LAMPS = 0.2, GOLDEN_HALO = 0.2;
/**
 * The graduated filter's hold on the sky (stops) through dusk and twilight, from the sun a degree up to the horizon's
 * and on until night: the sky's gradient and its clouds' colour kept against a street exposed for its lamps (pass 3:
 * pass 2's dusks were a pale sky over a grey or black street). Pass 5: DUSK_HOLD of it just after sunset, all of it
 * from 4.5 degrees down (pass 3 opened the street half a stop under it, gone with pass 5's darker dusk camera).
 */
export const SKY_HOLD = 1.5;
/**
 * The ambient occlusion's weight through the golden hours (pass 4): at FRAME's 1.5 the shoulders by the rails, the
 * gutters and the crowns' hearts went black under a 2-degree sun (Irohazaka 0:0.3 4.4% of pixels under 2% luma); at a
 * quarter 1.6-1.8%, the crowns still dark at heart.
 */
const GOLDEN_AO = 0.25;

/**
 * A sunrise (round 27 pass 5: Tokyo's last chapter and Nikko's pass, world.ts's `dawn`). world.ts keeps its key 11-25
 * degrees up for the painted art, which under the real sky read as mid-morning: a flat blue sky, white cumulus, neutral
 * light and short shadows, where the sunrise mock-ups paint a low orange sun under pink and violet cloud, its light
 * raking the street and the buildings half in cool shade. The photograph's sun stands DAWN_SUN up (its light amber
 * through the long air; the key aimed at it as at golden, on the route's own sunrise bearing where it has one, light.ts),
 * the shade lit by a cool violet sky (DAWN_FILL_SKY at DAWN_FILL) and the warm ground's bounce. The cumulus cleared and a
 * full mackerel field of altocumulus (DAWN_ALTO), lit gold from below by the low sun; the sky graded rose and violet (its
 * hold's colour at full share, `skyGrade`, light-sky.ts) and held DAWN_HOLD of the twilight's stops, so the colour stays
 * against the street without the dark navy a full hold made of it (trials: 1.5 stops navy, .33 still dark). The lamps at
 * the lens only and most rooms and fronts still lit (DAWN_ROOMS of the way to dusk's). Under rain the deck takes the sun
 * and the sunrise's light with it.
 */
export const DAWN_SUN = 1.5 * Math.PI / 180;
const DAWN_FILL = 0.9, DAWN_FILL_SKY: Rgb = [0.6, 0.56, 1], DAWN_HOLD = 0.15, DAWN_ROOMS = 0.8, DAWN_ALTO = 1;

/** A low sun's altocumulus cover and cirrus (golden hours and dawn). */
const LOW_SUN_ALTO = 0.62, LOW_SUN_CIRRUS = 0.4;

/** Rain on any mood: overcast, wetter air, more glare, a little more fill from the bright cloud deck by day. */
const RAIN = { cloud: 1, fogDensity: 1.5, mist: 1.6, halo: 1.4, bloom: 1.3, key: 0.15 } as const;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const DEG = Math.PI / 180;
/** Below this daylight the moon lights the night sky; from it the (set) sun lights the twilight. */
export const MOON_UNTIL = 0.3;
/**
 * The set sun's elevation (degrees) at dusk (daylight .45) and at .62 (round 27 pass 5: -1.5 at .62, on the horizon
 * before). Kyoto and Aizu begin at .55 and .6, the sun then 1.2 and .4 degrees down: the sky toward it cream, the street
 * bright under it and the camera wide open, a late afternoon against the mock-ups' deep blue hour. A later dusk: 2.1
 * and 1.7 degrees down.
 */
const DUSK_SUN = [-3, -1.5] as const;
/**
 * The blue hour (round 27 pass 5). Pass 2-4 opened the camera a stop as the sun set and half a stop under the grad, with
 * the lamps at the night's level: exposure 2-3, the road under each lamp a cream-white patch (Kyoto 0:0.262, Aizu
 * 0.5:0.118) and the facades lit like late afternoon. Now the camera stays at the dusk key's just after sunset and opens
 * DUSK_OPEN more only as the sun sinks to 4.5 degrees down (`deep`: the sky's light gone); the lamps' pools never brighter
 * in the picture than at an exposure of DUSK_POOL (the night's is about 1); the lit rooms, fronts and diffusers DUSK_ROOMS
 * brighter at full blue hour, carrying the street; the fill a warm mauve (DUSK_FILL_SKY: the lamp-lit street's bounce
 * under the violet sky; the blue fill and the graded sky in the cars' reflections read the white car lavender). The sky,
 * at the twilight's share: the cumulus cleared (DUSK_CLEAR), a full field of altocumulus (DUSK_ALTO), graded rose and
 * violet (DUSK_GRADE of the sunrise's `skyGrade`), held DUSK_HOLD of SKY_HOLD just after sunset: the mock-ups' violet
 * cloud over a thin warm band. Tried: the sun 4.5 degrees down at .45 (Kyoto 0.5:0.453's sky black, its torii lost);
 * exposure .45 of pass 4's (the deep frames black); the floodlights' dusk cut at .9 (no change: the torii is lamp-lit).
 */
const DUSK_FILL_SKY: Rgb = [0.78, 0.64, 0.7];
const DUSK_CLEAR = 1, DUSK_ALTO = 1, DUSK_GRADE = 0.5, DUSK_ROOMS = 0.4, DUSK_HOLD = 0.5, DUSK_OPEN = 1.5, DUSK_POOL = 1.6;
/**
 * The real sun's elevation (rad) on world.ts's daylight scale between night and sunrise: -8 degrees as the sky first
 * turns (.3), -3 at dusk (.45, the blue hour: the lamps on, the sky still lit), -1.5 at .62 (DUSK_SUN) and 8 degrees at
 * sunrise (1), where world.ts's own key stands (SUNRISE_ELEVATION .14 rad).
 */
export function sunElevationAt(daylight: number): number {
  const keys: readonly (readonly [number, number])[] = [[0.3, -8], [0.45, DUSK_SUN[0]], [0.62, DUSK_SUN[1]], [0.8, 4], [1, 8]];
  const d = Math.min(Math.max(daylight, keys[0]![0]), 1);
  for (let i = 1; i < keys.length; i++) {
    const [x1, y1] = keys[i]!, [x0, y0] = keys[i - 1]!;
    if (d <= x1) return (y0 + (y1 - y0) * (d - x0) / (x1 - x0)) * Math.PI / 180;
  }
  return 8 * Math.PI / 180;
}
/** Geometric interpolation (a zero end interpolates linearly). */
const logLerp = (a: number, b: number, t: number) => a > 0 && b > 0 ? a * Math.pow(b / a, t) : lerp(a, b, t);
const lerp3 = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const scale3 = (c: Rgb, k: number, out: MutableRgb): Rgb => { out[0] = c[0] * k; out[1] = c[1] * k; out[2] = c[2] * k; return out; };
const lerp3Into = (a: Rgb, b: Rgb, t: number, out: MutableRgb): Rgb => {
  out[0] = lerp(a[0], b[0], t); out[1] = lerp(a[1], b[1], t); out[2] = lerp(a[2], b[2], t); return out;
};
const clamp01 = (x: number) => Math.min(Math.max(Number.isFinite(x) ? x : 0, 0), 1);
const smoothstep = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** A mood key the frame mixes into (its colours written in place). */
type MixedKey = { -readonly [K in keyof MoodKey]: MoodKey[K] extends Rgb ? MutableRgb : MoodKey[K] };
/** The keys' fields, listed once (every key has the same). */
const KEY_FIELDS = Object.keys(DAY_KEY) as (keyof MoodKey)[];
const mixedKey = (): MixedKey => {
  const out: Record<string, unknown> = {};
  for (const field of KEY_FIELDS) { const x = DAY_KEY[field]; out[field] = Array.isArray(x) ? [...x] : x; }
  return out as unknown as MixedKey;
};
/**
 * The frame's two mixes of the keys, reused (round 27 pass 4: a frame's mixes had made two fresh 33-field records and
 * their colours, some 10 kB of garbage a frame). Nothing of them leaves `realLightFrame`: the frame copies its colours.
 */
const duskMix = mixedKey(), dayMix = mixedKey();
/** Scratch the frame reads and lets go (the light's transmittance, the golden ground's bounce, the white balance's). */
const scratchTransmittance: MutableRgb = [0, 0, 0], scratchBounce: MutableRgb = [0, 0, 0], scratchFill: MutableRgb = [0, 0, 0];
const scratchDusk: MutableRgb = [0, 0, 0];
const scratchIlluminant: MutableRgb = [0, 0, 0], scratchGains: MutableRgb = [0, 0, 0];

function mixKeys(a: MoodKey, b: MoodKey, t: number, out: MixedKey): MixedKey {
  const o = out as unknown as Record<string, unknown>;
  for (const field of KEY_FIELDS) {
    const x = a[field], y = b[field];
    if (typeof x === 'number') o[field] = lerp(x, y as number, t);
    else if (Array.isArray(x)) {
      const c = o[field] as MutableRgb, z = y as Rgb;
      c[0] = lerp(x[0]!, z[0], t); c[1] = lerp(x[1]!, z[1], t); c[2] = lerp(x[2]!, z[2], t);
    } else o[field] = t < 0.5 ? x : y;
  }
  return out;
}
const copy3 = (c: Rgb): Rgb => [c[0], c[1], c[2]];

/**
 * White balance for a correlated colour temperature (K) against D65, as per-channel gains normalised to unit luminance.
 * A night photograph balanced near 4300 K keeps sodium amber and lifts the overcast toward its true blue-grey.
 */
let WHITE_REFERENCE: Rgb | undefined;
export function whiteBalance(kelvin: number): Rgb {
  // The illuminant's colour (Tanner Helland's blackbody fit, linearised), then its inverse.
  const t = Math.min(Math.max(kelvin, 1500), 12000) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const lin = (c: number) => { const s = Math.min(Math.max(c / 255, 0), 1); return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  const ill = scratchIlluminant;
  ill[0] = lin(r); ill[1] = lin(g); ill[2] = Math.max(lin(b), 1e-3);
  // D65 is about 6500 K: normalise so 6500 K is neutral.
  const ref = WHITE_REFERENCE ??= [1, lin(99.4708025861 * Math.log(65) - 161.1195681661), lin(138.5177312231 * Math.log(55) - 305.0447927307)];
  const gains = scratchGains;
  gains[0] = ref[0] / ill[0]; gains[1] = ref[1] / ill[1]; gains[2] = ref[2] / ill[2];
  const l = luminance(gains);
  return [gains[0] / l, gains[1] / l, gains[2] / l];
}

/**
 * The real picture's light for one frame. Pure: the same input gives the same frame.
 * `override` lets a live switch force rain (the hero mood's rainy night) or cloud.
 */
export function realLightFrame(input: RealLightInput, override: { rain?: number; cloud?: number } = {}): RealLightFrame {
  const daylight = clamp01(input.daylight);
  const dusk = clamp01(daylight / 0.45), morning = clamp01((daylight - 0.45) / 0.55);
  const nightKey = NIGHT_KEYS[input.night] ?? NIGHT_KEYS.city;
  const duskShare = smoothstep(0, 1, dusk), dayShare = smoothstep(0, 1, morning);
  const key = mixKeys(mixKeys(nightKey, DUSK_KEY, duskShare, duskMix), DAY_KEY, dayShare, dayMix);
  // The sky's gain is the sun's light in the scene's pre-exposed scale (the camera opens up some four stops from day to
  // dusk): it moves by ratios, not differences.
  key.skyGain = logLerp(logLerp(nightKey.skyGain, DUSK_KEY.skyGain, duskShare), DAY_KEY.skyGain, dayShare);
  // The mood's own rain (Tokyo's rainy night) fades out with the night; the race's weather adds to it at any hour.
  const moodRain = key.rain * (1 - smoothstep(0.15, 0.45, daylight));
  const rain = clamp01(override.rain ?? Math.max(moodRain, input.weather));
  const night = 1 - smoothstep(0, 1, dusk);
  // (The twilight's share, as below: the blue hour's sky clears.)
  const clearing = daylight < MOON_UNTIL ? 0 : DUSK_CLEAR * (1 - smoothstep(-0.5 * DEG, 1 * DEG, sunElevationAt(daylight))) * (1 - night)
    * (1 - clamp01(input.golden)) * (1 - clamp01(input.dawn));
  const cloud = clamp01(override.cloud ?? Math.max(key.cloud * (1 - clamp01(input.dawn)) * (1 - clearing), rain * RAIN.cloud));
  // Overcast takes the direct sun (and the sky's blue) away and leaves the diffuse deck.
  const direct = 1 - 0.85 * cloud;
  // The photograph's sun: below the horizon through twilight (world.ts keeps its key high at dusk for the old art), on
  // world.ts's own low sunrise from daylight .86, and the world's elevation through a late-day route's golden hours.
  const moon = daylight < MOON_UNTIL ? 1 : 0;
  const twilight = sunElevationAt(daylight);
  const golden = clamp01(input.golden), dawn = clamp01(input.dawn);
  const skyElevation = moon ? input.sunElevation
    : lerp(lerp(lerp(twilight, input.sunElevation, smoothstep(0.86, 1, daylight)), GOLDEN_SUN, golden), DAWN_SUN, dawn);
  const sunUp = moon ? 0 : smoothstep(-0.01, 0.05, skyElevation);
  const transmittance = sourceTransmittance(moon ? 0.6 : skyElevation, scratchTransmittance);
  const tl = Math.max(luminance(transmittance), 1e-4);
  // The key's colour is the light through the air (normalised: its strength is the table's), the moon's bluish-white.
  const sunColour: Rgb = [transmittance[0] / tl, transmittance[1] / tl, transmittance[2] / tl];
  const moonColour: Rgb = [0.78, 0.86, 1.05];
  const keyColour = moon ? moonColour : sunColour;
  // The moon lights until the sky turns (its key fades out first); the sun only once it stands above the horizon.
  const moonKey = NIGHT_KEYS[input.night]?.key ?? 0;
  const keyIntensity = (moon ? moonKey * (1 - smoothstep(MOON_UNTIL - 0.12, MOON_UNTIL - 0.02, daylight)) : key.key * sunUp)
    * direct * (1 - rain * (1 - RAIN.key));
  // Golden hours and dawn keep the world.ts schedule's warmth: a little more key, a warmer white balance (a camera set
  // to a higher colour temperature renders the light warmer; a lower one, as at night, cools it).
  const fogDensity = key.fogDensity * (1 + (RAIN.fogDensity - 1) * rain) * (1 + 0.35 * dawn) * (1 - GOLDEN_CLEAR_AIR * golden);
  // The ground mist: rain's spray over the road, and dawn's mist lying in the valleys and over water (three times the
  // hour's own), not on a city street at eye height: there half again (critique 2's C3: Tokyo's sunrise was a mint wash).
  const mist = key.mist * (1 + (RAIN.mist - 1) * rain) * (1 + (input.night === 'city' ? 0.5 : 2) * dawn);
  const lampsOn = clamp01(input.lampsOn);
  // Blue hour: the sun just under (or on) the horizon before night falls; rain by day: the deck's dark street.
  const blueHour = moon ? 0 : (1 - smoothstep(-4.5 * DEG, 0.5 * DEG, skyElevation)) * (1 - night);
  const rainDay = rain * (1 - night);
  // Lamps on by day under a raining deck; minutes before sunset (the golden hours) they glow at the lens only.
  const lampsDay = RAIN_DAY_LAMPS * rainDay * nightKey.lampIntensity;
  const lampLight = Math.max(key.lampIntensity * lampsOn, lampsDay);
  // Dusk and twilight: the sky held back against the street (the moon's night and full night none), its altocumulus
  // thinned toward the horizon.
  const twilightSky = moon ? 0 : (1 - smoothstep(-0.5 * DEG, 1 * DEG, skyElevation)) * (1 - night);
  // The sunrise's light where no deck hides it; its sky held as the twilight's is.
  const sunrise = dawn * (1 - rain);
  // How far the blue hour has gone (the sun 2 to 4.5 degrees down): the camera opens and the grad holds more.
  const deep = smoothstep(-2 * DEG, -4.5 * DEG, skyElevation);
  const skyHold = SKY_HOLD * Math.max(twilightSky * lerp(DUSK_HOLD, 1, deep), DAWN_HOLD * sunrise);
  const kelvin = key.kelvin + 700 * golden + 400 * dawn;
  // A low sun's sky (a late route's golden hours, a spring dawn): a mackerel field of altocumulus and high cirrus, the
  // clouds that catch its colour (the courses' mock-ups paint every evening and morning so).
  const lowSun = Math.max(golden, dawn);
  const rooms = 1 + DUSK_ROOMS * blueHour;
  const exposure = key.exposure * (1 + GOLDEN_EXPOSURE * golden) * (1 + DUSK_OPEN * deep * (1 - night)) * (1 - RAIN_DAY_EXPOSURE * rainDay);
  // The lamps' pools under the twilight's camera at most as bright as under DUSK_POOL's (their lens and halo whole; the
  // night's camera, the rain by day's and the lamps' lens at golden all stand under it).
  const pools = Math.min(1, DUSK_POOL / exposure);
  return {
    night, cloud, rain, skyElevation, moon,
    alto: lerp(lerp(lerp(key.alto, LOW_SUN_ALTO, lowSun), DAWN_ALTO, dawn), DUSK_ALTO, clearing), cirrus: lerp(key.cirrus, LOW_SUN_CIRRUS, lowSun),
    keyColour, keyIntensity: keyIntensity * (1 + 0.25 * golden),
    fillSky: lerp3(lerp3Into(lerp3Into(key.fillSky, DUSK_FILL_SKY, blueHour, scratchDusk), GOLDEN_FILL_SKY, golden, scratchFill), DAWN_FILL_SKY, sunrise),
    fillGround: lerp3(key.fillGround, scale3(keyColour, golden + sunrise > 0 ? (GOLDEN_GROUND * golden + GOLDEN_BOUNCE * sunrise) / (golden + sunrise) : GOLDEN_BOUNCE, scratchBounce),
      Math.max(golden, sunrise)),
    // An overcast deck lights everything evenly: the fill rises as the key falls under it (by day).
    fillIntensity: lerp(lerp(key.fill * (1 + 1.2 * cloud * (1 - night)), GOLDEN_FILL, golden), DAWN_FILL, sunrise)
      * (1 + DUSK_FILL * blueHour * lerp(DUSK_SHALLOW_FILL, 1, deep)),
    // Under the moon (until the sky turns, MOON_UNTIL) the sky is the night's: the dusk's gain belongs to the set sun's
    // twilight (Kyoto's blue hour at daylight .22 drew a moonlit sky as bright as day).
    skyGain: moon ? nightKey.skyGain : key.skyGain, overcast: copy3(key.overcast), cityGlow: copy3(key.cityGlow),
    environment: 1,
    fogColour: [0, 0, 0], fogDensity, mist,
    lampColour: lampColour(key.lamp), lampIntensity: lampLight * pools,
    lampLens: Math.max(lampLight, GOLDEN_LAMPS * Math.max(golden, sunrise) * nightKey.lampIntensity), skyHold,
    skyGrade: Math.max(sunrise, DUSK_GRADE * twilightSky * (1 - rain)),
    deckHold: Math.max(0, RAIN_DECK * rainDay - skyHold),
    altoHorizon: 1 - 0.75 * twilightSky,
    lampLevel: nightKey.lampIntensity > 0 ? Math.max(key.lampIntensity, lampsDay) / nightKey.lampIntensity : 0,
    headLamps: Math.max(nightKey.lampIntensity > 0 ? key.lampIntensity / nightKey.lampIntensity : 0, RAIN_DAY_HEAD * rainDay),
    ao: lerp(1, GOLDEN_AO, Math.max(golden, sunrise)),
    // The halo's gain (its light also scales with the lamp's intensity, which carries lampsOn: applied once).
    lampHalo: Math.max(key.halo, RAIN_DAY_HALO * rainDay, GOLDEN_HALO * Math.max(golden, sunrise)) * (1 + (RAIN.halo - 1) * rain),
    shopColour: lampColour('incandescent'), shopIntensity: lerp(key.shop, DUSK_KEY.shop, DAWN_ROOMS * sunrise) * rooms,
    shopPool: key.shopPool, shopPoolFall: key.shopPoolFall, shopPoolKerb: key.shopPoolKerb,
    windowsUpper: lerp(key.windowsUpper, DUSK_KEY.windowsUpper, DAWN_ROOMS * sunrise),
    windowsGround: lerp(key.windowsGround, DUSK_KEY.windowsGround, DAWN_ROOMS * sunrise),
    windowGain: lerp(key.windowGain, DUSK_KEY.windowGain, DAWN_ROOMS * sunrise) * rooms, windowCool: key.windowCool,
    diffuser: lerp(key.diffuser, DUSK_KEY.diffuser, DAWN_ROOMS * sunrise) * rooms, signs: key.signs, flood: key.signs * FLOOD * (1 - DUSK_FLOOD_CUT * blueHour),
    giFill: copy3(key.giFill), giFillShare: key.giFillShare * (1 + DUSK_FILL * blueHour * lerp(DUSK_SHALLOW_FILL, 1, deep)), damp: key.damp,
    exposure, white: whiteBalance(kelvin), bloom: key.bloom * (1 + (RAIN.bloom - 1) * rain),
  };
}

/**
 * The road's wetness in the photograph (0 dry .. 1 soaked): world.ts's damp road `wet` (its weather already in) at the
 * hour's share (`damp`), the race's `weather` and the rain falling in the picture wetting it whatever the share.
 */
export function realRoadWetness(wet: number, weather: number, frame: Pick<RealLightFrame, 'damp' | 'rain'>): number {
  const share = clamp01(frame.damp), rain = clamp01(weather);
  return clamp01(Math.max(clamp01(wet) * share + (1 - share) * rain, Math.min(1, 1.25 * clamp01(frame.rain))));
}

/**
 * The sky's radiance at the horizon (looking away from the light) for a frame: what distant things dissolve into, so
 * the fog's colour. `lut` is the current light's scatter at elevation ~0.
 */
export function horizonRadiance(frame: RealLightFrame, horizonScatter: Rgb): Rgb {
  const clear = 1 - frame.cloud;
  const out: MutableRgb = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    // CIE overcast at the horizon is a third of its zenith; the city glow stands brightest there (twice under a deck).
    out[i] = horizonScatter[i]! * frame.skyGain * clear + frame.overcast[i]! * frame.cloud / 3 * 1.6 + frame.cityGlow[i]! * (1 + frame.cloud);
  }
  return out;
}
