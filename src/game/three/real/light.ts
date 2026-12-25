import { dawnCapture } from './street-light';
import * as THREE from 'three';
import { valleyLight } from './valley-light';
import { KEY_LOWEST } from './sunrise';
import { realOptions } from './options';
import { realLight } from './light-state';
import { realLightFrame, realRoadWetness, whiteBalance, type RealLightFrame, type RealLightInput, type Rgb } from './light-moods';
import { RealSky, SUN_CAP } from './light-sky';
import { RealHalos } from './light-halos';
import { CONE_SIGMA, RealLampCones } from './light-cones';
import { RAIN_LIGHTS, RealRain, type RainLight } from './rain';
import { RealStars } from './light-stars';
import { StaticShadowCasters } from './light-casters';
import { installSkyView, SkyView, skyViewInstalled, uninstallSkyView } from './light-skyview';
import { installRealFog, RealFog, realFogInstalled, realFogUniforms, uninstallRealFog } from './light-fog';
import { realFarLandOn } from './light-farland';
import { isRealPicture } from '../graphics';
import { giFade, worldGi } from '../world-gi';
import { photoCourse } from './photo-course';
import { snapShadowTarget } from '../sun-light';
import { setSignGlow, setWindowLights } from '../scenery';
import { setShopfrontGlow } from '../shopfronts';
import { setPeriodCityLighting } from '../period-city';
import type { PeriodCityLayout } from '../period-city/layout';
import { shopPoolLight, tradeLightColour } from '../period-city/shop-light';
import { streetLampProfile } from '../street-pools';

/**
 * A 1986 halogen low beam at this scene's scale (a street lamp of a few hundred: some half of the real candela): about
 * 1,500 cd across the beam toward the road ahead. By day the scale is the sun's: the same beam (about 15,000 real cd) is
 * some 0.4 cd beside a sun of 2.6, a share of 3e-4 (lights on in the rain and under trees). A tenth (150 cd) put a pool
 * brighter than sunlight on the rail and road beside the car (Yokohama's chapter 14 by day, nara-1986 at 0:0.5).
 */
const HEAD_LAMP_CD = 1500, HEAD_LAMP_DAY = 3e-4;
/** The key's direction is held until the sun turns this far (radians, about 0.1 degree): a turn redraws the cache. */
const KEY_TURN = .002;
/** White (the neutral white balance the mood's is mixed toward). */
const UNIT = new THREE.Vector3(1, 1, 1);
/**
 * The real picture's light rig (round 26, LIGHT). `RaceWorld.draw` runs the old mood machinery for every picture and,
 * while the real picture draws, calls `apply` once after it: this overrides the key, fill, environment, fog, sky, lamp
 * pools, shop spill, lit windows and the world bounce fill with the photograph's values (real/light-moods.ts), and
 * publishes `realLight` for the pipeline and the other areas. `release` puts back what it changed when the picture is
 * switched away, so the pixel and clean pictures never see a value of ours.
 *
 * Live switches: `window.__soraReal.configure('light', { ... })`.
 */
export const lightOptions = realOptions('light', {
  /** 1 the real rig, 0 the clean picture's rig (A/B). */
  rig: 1,
  /** Rain falling in the picture: -1 follows the mood (Tokyo's night rains) and the race's weather, 0..1 forces it. */
  rain: -1,
  /** Cloud cover: -1 follows the mood, 0..1 forces it. */
  cloud: -1,
  /** The real sky (and its environment) instead of the painted sky and the dusk HDRI. */
  sky: 1,
  /** Multipliers (A/B and tuning): exposure, street-lamp intensity, shop spill, window gain, fog density, ambient fill. */
  exposure: 1, lamps: 1, shops: 1, windows: 1, fog: 1, fill: 1, environment: 1,
  /** Lamp halos and cores in wet air (real/light-halos.ts), 0 off. */
  halos: 1,
  /** The lit wet air in each street lamp's cone (real/light-cones.ts), its scattering a multiple of CONE_SIGMA; 0 off. */
  cones: 1,
  /** 0 neutral white balance (WYSIWYG through any tone map), 1 the mood's photographic white balance. */
  whiteBalance: 0,
  /** 1: every lamp pool and shop spill drawn by the analytic street-pools field; 0: as three.js spot lights (A/B, cost). */
  analyticLamps: 1,
  /**
   * The street lamps' light straight down as a share of their peak (a road luminaire's batwing, street-pools.ts): the
   * road under a lamp stays charcoal while the light thrown 60-70 degrees along it lights the wet road's long streaks.
   * 0: a downward cone over a skirt (below; the batwing's peak lit the wet aggregate between the lamps as brightly as
   * under them). Kept as an option (e.g. 0.12).
   */
  lampFloor: 0,
  /**
   * With `lampFloor` 0: the downward cone's half-angle (degrees; 0 keeps world.ts's 60) and penumbra share, and the
   * flat skirt round it out to 72-82 degrees from nadir as a share of its peak (0 none). 34 degrees with a soft edge is
   * the pool under each lamp; the skirt still reaches the road and its paint between the pools (lane markings stay
   * readable: the player steers by them) and lights the long streaks on the wet road. The cone alone (skirt 0) starved
   * the carriageway black (m3b). The asphalt's own darkness is its wet albedo's (ROAD), not the lamps'.
   */
  lampCone: 34, lampPenumbra: 0.5, lampSkirt: 0.3,
  /**
   * The player's head lamps in the real picture (candela at this scene's pre-exposed scale, where a street lamp is a few
   * hundred): a 1986 halogen low beam lights the road and its paint ahead. world.ts's own 18 (the pixel picture's flecks)
   * is put back on release. 0 keeps world.ts's.
   */
  headLamps: HEAD_LAMP_CD,
  /**
   * Rain streaks: on (1) / off (0), their brightness, the wind across the course (m/s): a still night's 0.7, so the
   * streaks stand near vertical as the target's (2.2 leaned them like sleet).
   */
  rainDraw: 1, rainGain: 1, wind: 0.7,
  /** Stars and moon on clear nights (multiplier; 0 off). */
  stars: 1,
  /** Ground mist (real/light-fog.ts) multiplier; 0 none (the haze alone), -1 three's own exp2 fog (A/B). */
  mist: 1,
  /** The overcast deck's and the city glow's radiance (multiplier; tuning). */
  deck: 1,
  /** The clear sky's radiance (multiplier on the mood's skyGain; tuning, A/B). */
  skyGain: 1,
  /** Broken cloud below half cover (1: cumulus by day, lit undersides at dusk), or the even blend toward the deck (0; A/B). */
  clouds: 1,
  /**
   * The graduated filter over the sky at dusk and twilight (multiplier on the mood's hold, `RealLightFrame.skyHold`; 0
   * none, A/B): the visible sky held back above its horizon band against a street exposed for its lamps.
   */
  skyHold: 1,
  /**
   * A finished sky rebuild (a change of weather, a moving dawn) fades in over twelve frames, the seen sky and the light
   * it gives together (1), or is swapped in at once (0; A/B).
   */
  skyFade: 1,
  /** The mood's weight on PIPELINE's ambient occlusion (`realLight.ao`; 1 the mood's, 0 the pipeline's own; A/B). */
  aoWeight: 1,
  /** The landmarks' floodlighting (CITY's floodlit stone: its wash and its cut of the sky's light) against the mood's. */
  flood: 1,
  /**
   * The clouds' drift: the low clouds' wind in m/s (the altocumulus and cirrus twice it), the hidden sky cube drawn again
   * a face a frame (real/light-sky.ts); 0 holds the sky still.
   */
  drift: 6,
  /**
   * The key's shadows (0..1; -1 leaves world.ts's): full, as a photograph's, since the real sky's own light is what fills
   * them. world.ts opens them to .55-.88 in a late-day route's golden hours for the painted art, which has no sky light.
   */
  shadow: 1,
  /** The key aimed at the photograph's sun (its elevation in the real sky, at least 10 degrees), not world.ts's (A/B). */
  keyAim: 1,
  /** The road's wetness as the photograph's (1: a clear moonlit night's road is dry); 0 keeps world.ts's (A/B). */
  dryRoad: 1,
  /**
   * The key's static scenery cached (PIPELINE's cached caster path, real/light-casters.ts): the light and its target
   * move in steps of this many metres along the light's axes and its box is a step wider, so the scenery's depth is
   * drawn again once a step (a few times a second at speed); the cars and the swaying plants every frame. 0: every
   * caster every frame, world.ts's texel snap (A/B).
   */
  shadowStep: 8,
  /**
   * The plants NATURE sways (crowns, bark, flora) cached with the scenery too: their shadows stand still, taking the wind's
   * pose of the last redraw. Sun shadows cost 0.7-0.9 ms a frame either way (the cars about half), over the 0.3 ms that
   * would have kept the crowns' shadows swaying (docs/real-picture/light.md); 0 draws them every frame (A/B).
   */
  stillPlants: 1,
  /**
   * The trees' shadow batches, which TreeBatch refills from the camera every frame (each tree's level of detail), held
   * as a static copy refilled only when the key's frame steps (real/light-casters.ts): cached as they are, a tree crossing
   * a level redrew the cache on half the frames of a forest drive (review 2 #3); 0 caches the batches themselves (A/B).
   */
  holdTrees: 1,
  /**
   * The street canyon (real/light-skyview.ts): the sky's light at each point as its share of the sky the city's frontages
   * leave it (0 off, A/B); the blocked sky's replacement for the diffuse light and the reflections (a share of the sky's).
   */
  skyView: 1, skyViewBounce: 0.35, skyViewGlint: 0.35,
  /**
   * The haze's colour by direction (real/light-fog.ts): the horizon's toward the light mixed in by a Henyey-Greenstein
   * phase of this g (0: the one colour away from the light everywhere, A/B), the toward colour at most `hazeToward` times
   * the away colour's luminance (the low sun's own disc and aureole stay the sky's).
   */
  hazePhase: 0.7, hazeToward: 3,
  /** The far land (period-city/far-land.ts) in the real air and light (real/light-farland.ts; 0 the repaints' paint, A/B). */
  farLand: 1,
  /** The sun's disc as drawn (scene-linear before exposure: a sensor's clip; 0 the physical disc, A/B). */
  sunDisc: SUN_CAP,
});
/**
 * A drop's scattering efficiency: a drop much larger than the light's wavelength takes twice its cross-section out of the
 * beam (extinction paradox), so its disc shows 2 x irradiance x phase; the streak spreads that over its length
 * (rain.ts coverage). Physical, not tuned: each drawn drop stands for one drop at its place.
 */
const RAIN_GAIN = 2;
/** A drop's share of the sky's light (the horizon radiance), so the nearest drops still read against the dark. At .6 the
 * rain was as bright over an unlit wall as beside a lamp. */
const RAIN_AMBIENT = 0.34;
/** Lights a drop can take: the nearest lamp lenses, then the shop fronts and the head lamps. */
const RAIN_LAMPS = 9;
/**
 * The street lamps' light on the facades, pavements and stone beside them (world-gi's lamp emitters, which CITY's walls,
 * the embankment stone and the ground take; the road has its own analytic pool, the crowns NATURE's own lamp level)
 * against world.ts's level for the pixel art: four times, so each lamp warms the wall near it as the target's do
 * (walls1: at 1 the office front by a lamp stayed dark, at 10 the whole front turned orange).
 */
const LAMP_SPILL = 4;
/** The nearest lamps that get rain boxes of their own (the rest of rain.ts's LIGHT_BOXES go to the beams and shops). */
const RAIN_BOX_LAMPS = 6;
/** The brightest stars' radiance on a clear night exposed for the lamps, and the moon's disc (blown to white). */
const STARS = 0.6, MOON = 30;
/**
 * How far ahead of the car (m) the real picture centres its choice of lamp pools (world.ts): the camera sits ~7 m behind
 * the car looking forward, so pools behind it are light nobody sees while the lamps down the road stand dark.
 */
export const REAL_POOL_AHEAD = 12;
/** A batwing street lamp's light toward the rain: down and out to 12 degrees above the horizontal (cosine of the half-angle). */
const LAMP_CONE = Math.cos((90 + 12) * Math.PI / 180);

/** What `apply` changes, handed over by `RaceWorld` (its own objects; nothing is created here but the sky and halos). */
export interface RealLightTargets {
  readonly scene: THREE.Scene;
  readonly camera: THREE.Camera;
  readonly keyLight: THREE.DirectionalLight;
  readonly fill: THREE.HemisphereLight;
  readonly fog: THREE.FogExp2;
  /** The street-lamp pool lights (drawn analytically by the street-pools field in the real picture). */
  readonly lampPools: readonly THREE.SpotLight[];
  /** Which pool lights stand on a lamp this frame. */
  readonly lampPoolsLit: (index: number) => boolean;
  /** The distance (m) from the player of the i-th nearest lamp (Infinity past the last): pools fade at the set's edge. */
  readonly lampDistance: (index: number) => number;
  /** The shop-front spill lights (analytic in the real picture too). */
  readonly shopLights: readonly THREE.SpotLight[];
  /** The visible street-lamp heads this frame (lens centres), nearest first. */
  readonly lampHeads: readonly THREE.Vector3[];
  /** The painted sky's switch (off while the real sky draws). */
  readonly paintedSky: { setEnabled(enabled: boolean): void };
  /** The player's head lamps (they catch the rain). */
  readonly headLights: readonly THREE.SpotLight[];
  /** world.ts's far lamp beacons (a glowing point per lamp head): the halos draw each lamp instead. */
  readonly farLamps: THREE.Object3D;
  /** The race's cars: they cast every frame, never from the key's cached scenery. */
  readonly cars: readonly { readonly group: THREE.Object3D }[];
  /** CITY's layout of the period city and the car's progress along its course (the street canyon), if one is built. */
  readonly city?: { readonly layout: PeriodCityLayout | null; readonly progress: number };
}

export interface RealLightApply extends RealLightInput {
  /** Arcade course artwork index, absent on street routes. */
  readonly courseStyle?: number;
  /** The key's unit direction (toward the light) world.ts placed this frame. */
  readonly keyDirection: THREE.Vector3;
  /** The road's wetness world.ts set (0..1). */
  readonly wet: number;
  /** Seconds (render clock). */
  readonly time: number;
  /** The output's height in pixels (the halos' smallest lens). */
  readonly height: number;
  /** The street route's id (world.ts's track), for the real sky's own sun bearing (REAL_SUN_AZIMUTH); absent elsewhere. */
  readonly route?: string;
}

/**
 * The real picture's own sun bearing on a route (world azimuth, rad, atan2(z, x); round 27 pass 4), in place of
 * world.ts's for the sky (its twilight band, the clouds' light, the haze toward the light, what the wet road mirrors)
 * while the sun has just set: the bearing holds until the sun is HELD_FROM under the horizon, then eases back to
 * world.ts's by RETURN_BELOW, so later in the story the sky is the one before. world.ts's key light and the old pictures
 * keep theirs. Aizu: at chapter 0 its dusk straight (lap 0.45) looks along 1.74 rad and world.ts's sun stood 125
 * degrees behind it, so the set sun's band lay behind the camera; here it sets ahead. Its chapter 0.5 (the sun 2.5
 * degrees under, lap 0.118 facing -0.9 rad) keeps world.ts's bearing, whose glow sits ahead of that street.
 */
export const REAL_SUN_AZIMUTH: Readonly<Record<string, number>> = { 'aizu-wakamatsu-1986': 1.74 };
const HELD_FROM = -0.015, RETURN_BELOW = -0.04;
/**
 * A route's own sunrise bearing (round 27 pass 5), taken with world.ts's `dawn`: Tokyo's last chapter looks along -2.72
 * rad at lap 0.6 (the sunrise mock-up there sets the sun at the end of the road, a little left of it), -1.83 at 0.3 and
 * 1.62 at 0.9; world.ts's sun stands at 3.11 (26 degrees left at 0.6). Here it rises 10 degrees left of the 0.6 road.
 */
export const REAL_DAWN_AZIMUTH: Readonly<Record<string, number>> = { 'tokyo-1986': -2.9 };

/** The sky's sun bearing (rad) on `route` with the sun at `elevation` (rad) and world.ts's `dawn`, given its `azimuth`. */
export function realSunAzimuth(route: string | undefined, azimuth: number, elevation: number, dawn = 0): number {
  const turnTo = (own: number) => Math.atan2(Math.sin(own - azimuth), Math.cos(own - azimuth));
  const set = route === undefined ? undefined : REAL_SUN_AZIMUTH[route];
  const rise = route === undefined ? undefined : REAL_DAWN_AZIMUTH[route];
  if (rise !== undefined && dawn > 0) return azimuth + turnTo(rise) * THREE.MathUtils.clamp(dawn, 0, 1);
  if (set === undefined) return azimuth;
  return azimuth + turnTo(set) * THREE.MathUtils.smoothstep(elevation, RETURN_BELOW, HELD_FROM);
}

/** Defaults we override on shared objects, restored by `release`. */
interface Saved {
  giFill: THREE.Vector3; paintedSky: boolean; shopPool: THREE.Vector4; shops: { light: THREE.SpotLight; colour: THREE.Color }[];
  /** world.ts's head lamps (it sets their intensity once). */
  heads: { light: THREE.SpotLight; intensity: number }[];
}

/** The analytic light layout (world-gi.ts giSpotLevel) the real picture uses: every lamp pool and shop spill drawn by the
 * world-space street-pools field, none as a three.js spot light; null leaves world.ts's own choice. */
export function realSpotLevel(): 0 | 2 | null { return lightOptions.rig > 0 ? lightOptions.analyticLamps > 0 ? 2 : 0 : null; }

/**
 * The real worlds that hold three's patched fog and light chunks (real/light-fog.ts, real/light-skyview.ts). The last one
 * disposed puts the stock chunks and uniforms back, so a pixel or clean world built after a visit to the real picture
 * compiles the programs a fresh load does (review 2 #4).
 */
let patchHolders = 0;
/** The night fill of the photographed courses (real/photo-course.ts) over the mood's. */
const PHOTO_NIGHT_FILL = 4;

/** How many real worlds hold the patched chunks (tests). */
export function realPatchHolders(): number { return patchHolders; }

export class RealLighting {
  private nightFill = 1;
  readonly sky: RealSky;
  readonly halos = new RealHalos();
  readonly cones = new RealLampCones();
  readonly rain = new RealRain();
  readonly stars = new RealStars();
  /** The scene's fog while the real rig draws: haze and ground mist (real/light-fog.ts). */
  readonly air = new RealFog();
  /** The fog the air replaced (world.ts's FogExp2), put back by `release`. */
  private replacedFog: THREE.Scene['fog'] | undefined;
  private readonly rainLights: RainLight[] = Array.from({ length: RAIN_LIGHTS }, () => ({ position: new THREE.Vector3(), colour: new THREE.Color(), intensity: 0,
    direction: new THREE.Vector3(0, -1, 0), cone: -1, skirt: 0, outer: 1 }));
  private rainLightCount = 0;
  private readonly rainAmbient = new THREE.Color();
  private readonly wind = new THREE.Vector3();
  private rainTime = 0;
  private readonly moonDirection = new THREE.Vector3(0, 1, 0);
  /** This frame's mood (inspection, tests in the page). */
  frame: RealLightFrame | null = null;
  private saved: Saved | null = null;
  /** world.ts's background and environment while the real sky stands in for them (`apply`, the `sky` option). */
  private readonly worldSky: { background: THREE.Scene['background']; environment: THREE.Scene['environment'] } = { background: null, environment: null };
  /** The far lamp beacons we hid (shown again by `release`). */
  private farLamps: THREE.Object3D | null = null;
  private readonly scratch = new THREE.Color();
  private readonly skyDirection = new THREE.Vector3();
  private readonly keyAim = new THREE.Vector3();
  /** The key light's static casters and its stepped frame (PIPELINE's cache draws them). */
  private readonly casters = new StaticShadowCasters();
  /** The street canyon's map around the car. */
  private readonly skyView = new SkyView();
  /** Whether this world counts among the patch holders. */
  private holdsPatches = false;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.sky = new RealSky(renderer);
    scene.add(this.halos.mesh, this.cones.mesh, this.rain.mesh, this.stars.mesh, this.sky.fadeMesh);
    // With the visible sky (layer 1: the race camera's, not the reflection probe's).
    this.stars.mesh.layers.set(1);
    if (isRealPicture()) this.holdPatches();
  }

  /** Patches three's fog and light chunks (once in the page) and counts this world among their holders. */
  private holdPatches(): void {
    installRealFog(); installSkyView();
    if (!this.holdsPatches && (realFogInstalled() || skyViewInstalled())) { this.holdsPatches = true; patchHolders++; }
  }

  /**
   * Makes the air (haze and ground mist) the scene's fog. world.ts calls this once its own fog is in place, before any
   * program compiles, so the shader warm-up builds the real picture's programs; `apply` keeps it there every frame.
   */
  useAir(scene: THREE.Scene): void {
    this.holdPatches();
    if (!realFogInstalled() || lightOptions.mist < 0) {
      if (this.replacedFog !== undefined && scene.fog === this.air) scene.fog = this.replacedFog;
      this.replacedFog = undefined;
      return;
    }
    if (scene.fog !== this.air) { this.replacedFog = scene.fog; scene.fog = this.air; }
  }

  apply(input: RealLightApply, targets: RealLightTargets): void {
    const o = lightOptions;
    this.halos.mesh.visible = false; this.cones.mesh.visible = false;
    this.rainLightCount = 0;
    if (!(o.rig > 0) || !(o.sky > 0)) this.sky.stopFade();
    if (!(o.rig > 0)) return;
    const { scene, keyLight, fill, fog } = targets;
    if (!this.saved) this.saved = { giFill: worldGi.fill.value.clone(), paintedSky: false, shopPool: shopPoolLight.value.clone(),
      shops: targets.shopLights.map(light => ({ light, colour: light.color.clone() })),
      heads: targets.headLights.map(light => ({ light, intensity: light.intensity })) };
    let frame = realLightFrame(input, { rain: o.rain >= 0 ? o.rain : undefined, cloud: o.cloud >= 0 ? o.cloud : undefined });
    frame = valleyLight(frame, input.courseStyle);
    if (o.deck !== 1) {
      const k = Math.max(o.deck, 0), scale = (c: Rgb): Rgb => [c[0] * k, c[1] * k, c[2] * k];
      frame = { ...frame, overcast: scale(frame.overcast), cityGlow: scale(frame.cityGlow) };
    }
    if (o.skyGain !== 1) frame = { ...frame, skyGain: frame.skyGain * Math.max(o.skyGain, 0) };
    this.frame = frame;
    const set = (colour: THREE.Color, rgb: Rgb, gain = 1) => colour.setRGB(rgb[0] * gain, rgb[1] * gain, rgb[2] * gain, THREE.LinearSRGBColorSpace);

    // Key (sun or moon through the air) and the hemisphere fill.
    set(keyLight.color, frame.keyColour);
    keyLight.intensity = frame.keyIntensity;
    // The sky's sun: world.ts's key's bearing (or the route's own) at the photograph's own elevation.
    const sunAzimuth = realSunAzimuth(input.route, Math.atan2(input.keyDirection.z, input.keyDirection.x), frame.skyElevation, input.dawn);
    // (A sunrise's key too, round 27 pass 5, at the sky's bearing; under rain the deck hides the sun.)
    const lowSun = Math.max(input.golden, input.dawn * (1 - frame.rain));
    if (o.keyAim > 0 && lowSun > 0 && !frame.moon && frame.keyIntensity > 0) {
      this.aimKey(keyLight, input.keyDirection, frame.skyElevation, lowSun, sunAzimuth);
    }
    if (o.shadow >= 0) keyLight.shadow.intensity = Math.min(o.shadow, 1);
    this.casters.update(targets.scene, keyLight, targets.cars, Math.max(o.shadowStep, 0), KEY_TURN, o.stillPlants > 0, targets.camera.layers.mask,
      o.holdTrees > 0);
    this.skyView.update(targets.city?.layout ?? null, targets.city?.progress ?? NaN, Math.max(o.skyView, 0), o.skyViewBounce, o.skyViewGlint);
    set(fill.color, frame.fillSky); set(fill.groundColor, frame.fillGround);
    // Fast film at a wide stop still holds an unlit front against the night sky. On the photographed courses the sky's
    // and the street's scattered light keep the shape of what no lamp reaches (by day the sun's own fill stands).
    this.nightFill = 1 + (PHOTO_NIGHT_FILL - 1) * photoCourse.value * frame.night;
    fill.intensity = frame.fillIntensity * o.fill * this.nightFill;

    // The sky and the light it gives: our own radiance, not the painted sky or the dusk HDRI.
    if (o.sky > 0) {
      // What lights the sky: the key's azimuth at the photograph's own elevation (the sun below the horizon at dusk).
      const e = frame.skyElevation, azimuth = sunAzimuth;
      this.skyDirection.set(Math.cos(azimuth) * Math.cos(e), Math.sin(e), Math.sin(azimuth) * Math.cos(e));
      const sunVisible = frame.moon ? 0 : THREE.MathUtils.smoothstep(e, -.01, .02);
      this.sky.sunCap = Math.max(o.sunDisc, 0); this.sky.broken = o.clouds > 0 ? 1 : 0;
      this.sky.saddle = input.courseStyle === 2;
      this.sky.spa = input.courseStyle === 0;
      if (this.sky.saddle) this.sky.capture = dawnCapture(targets.city?.layout);
      this.sky.route = input.route;
      this.sky.clock = input.time; this.sky.drift = Math.max(o.drift, 0); this.sky.hold = frame.skyHold * Math.max(o.skyHold, 0);
      this.sky.deck = frame.deckHold * Math.max(o.skyHold, 0);
      this.sky.fade = o.skyFade > 0;
      this.sky.update(frame, this.skyDirection, sunVisible);
      // The first sky is drawn now (the scene's environment exists before any program compiles, and no race frame is
      // timed yet); every later rebuild's GPU work waits for `drawSky`, inside the timed frame.
      if (!this.sky.environment) { this.sky.render(); this.sky.prepareFade(scene, targets.camera); }
      this.moonDirection.copy(this.skyDirection);
      if (!this.saved.paintedSky) { targets.paintedSky.setEnabled(false); this.saved.paintedSky = true; }
      // world.ts's own background and environment (its dusk HDRI may load after the real sky took over), put back if
      // the option goes off.
      if (!this.sky.owns(scene.background)) this.worldSky.background = scene.background;
      if (!this.sky.owns(scene.environment)) this.worldSky.environment = scene.environment;
      scene.background = this.sky.background.texture;
      scene.backgroundIntensity = 1;
      scene.environment = this.sky.environment ?? scene.environment;
      scene.environmentIntensity = frame.environment * o.environment;
      scene.backgroundRotation.set(0, 0, 0); scene.environmentRotation.set(0, 0, 0);
    } else if (this.saved.paintedSky) {
      // The option turned off after the real sky drew (review 3 #21): the painted sky and world.ts's background and
      // environment again (it sets their intensities and turns every frame), not the real sky's last frame.
      targets.paintedSky.setEnabled(true); this.saved.paintedSky = false;
      scene.background = this.worldSky.background; scene.environment = this.worldSky.environment;
    }
    // Aerial perspective: distant things dissolve into the horizon's own radiance.
    const horizon = this.sky.horizon(frame);
    set(fog.color, horizon);
    fog.density = frame.fogDensity * o.fog;
    // The air the scene draws with: the same haze, and the mist lying along the ground.
    this.useAir(scene);
    this.air.color.copy(fog.color); this.air.haze = fog.density; this.air.mist = frame.mist * Math.max(o.mist, 0) * o.fog;
    this.air.lattice = this.sky.uniforms.skyVolume.value;
    this.air.wind = o.wind;
    // The haze toward the light: brighter and warmer (its luminance at most hazeToward times the away colour's).
    const luminance = (c: Rgb) => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
    const toward = this.sky.horizon(frame, true), awayLum = luminance(horizon), towardLum = luminance(toward);
    const cap = towardLum > 0 ? Math.min(1, Math.max(o.hazeToward, 1) * awayLum / towardLum) : 0;
    realFogUniforms.soraFogToward.value.set(toward[0] * cap, toward[1] * cap, toward[2] * cap, o.hazePhase > 0 ? 1 : 0);
    realFarLandOn.value = o.farLand > 0;
    realFogUniforms.soraFogLight.value.set(this.skyDirection.x, this.skyDirection.y, this.skyDirection.z, Math.min(Math.max(o.hazePhase, 0), .95));

    // Street lamps: one fixture, one radiance. The pool (analytic field), the bounce, the halo all scale from it.
    const lampIntensity = frame.lampIntensity * o.lamps;
    // The pools follow the nearest lamps; each fades out as it nears the edge of that set (the next lamp's distance),
    // so a pool never pops on or off down the road when the order changes (giFade, as the bounce light's emitters).
    const edge = targets.lampDistance(targets.lampPools.length);
    const cone = o.lampCone > 0 && !(o.lampFloor > 0) ? THREE.MathUtils.degToRad(Math.min(o.lampCone, 89)) : 0;
    targets.lampPools.forEach((light, i) => {
      set(light.color, frame.lampColour);
      // world.ts writes the mood's own cone every frame before this: narrowed here only while the override is on.
      if (cone > 0) { light.angle = cone; light.penumbra = THREE.MathUtils.clamp(o.lampPenumbra, 0, 1); }
      light.intensity = targets.lampPoolsLit(i) ? lampIntensity * (Number.isFinite(edge) ? giFade(targets.lampDistance(i), edge) : 1) : 0;
    });
    // Their distribution: a road luminaire's batwing (the analytic field's lamp slots).
    streetLampProfile.value.x = o.lampFloor > 0 ? o.lampFloor : cone > 0 ? -THREE.MathUtils.clamp(o.lampSkirt, 0, 1) : 0;
    // The head lamps light the road ahead as the street lamps come on (their own pools stay world.ts's beam).
    for (const [i, light] of targets.headLights.entries()) {
      const own = this.saved.heads[i];
      if (own?.light !== light) continue;
      light.intensity = o.headLamps > 0 ? o.headLamps * Math.max(frame.headLamps, HEAD_LAMP_DAY) : own.intensity;
    }
    // Shop fronts: warm incandescent spill on their pavement (their placement and cone stay world.ts's).
    for (const light of targets.shopLights) {
      // Round 27: each shop's own trade colour at the mood's luminance (CITY's tradeLightColour; hue 0 is the mood's own).
      tradeLightColour(light.userData.tradeHue as number | undefined, set(light.color, frame.shopColour), light.color);
      light.intensity *= frame.shopIntensity * o.shops;
    }
    // The city's pavement pools before the lit fronts (CITY's shop-light.ts; F2: calibrated here): light at the facade,
    // its fall toward the kerb, the curb face's share. Their ends' fade stays CITY's.
    const pool = shopPoolLight.value;
    pool.set(frame.shopPool * o.shops, frame.shopPoolFall, this.saved.shopPool.z, frame.shopPoolKerb);
    // Lit rooms, shop diffusers and signs: the brightest large areas of a night photograph.
    const gain = frame.windowGain * o.windows;
    setWindowLights(frame.windowsUpper, frame.windowsGround, gain, frame.windowCool);
    setShopfrontGlow(frame.diffuser * o.windows, frame.signs);
    setSignGlow(frame.signs);
    const resort = input.courseStyle === 0;
    setPeriodCityLighting(frame.windowsUpper, frame.windowsGround, gain, frame.windowCool, frame.signs * 2.4,
      input.lampsOn, frame.flood * Math.max(o.flood, 0), resort ? .31 : .12);
    // The world bounce fill (world-gi.ts): a faint neutral sky bounce, not the pixel art's violet.
    // (Its level, `afterGi`, carries the `fill` switch: applied once.)
    worldGi.fill.value.set(frame.giFill[0], frame.giFill[1], frame.giFill[2]);

    // Halos round the lamp heads in the wet air. They are the lamps seen down the street, so world.ts's far beacons
    // (a second glowing point on each head) stay hidden while the halos draw.
    // (Their glow at the lens: through the golden hours the lamps glow but throw no light of their own.)
    const lens = frame.lampLens * o.lamps;
    this.halos.mesh.visible = o.halos > 0 && frame.lampHalo > 0 && lens > 0;
    this.farLamps = targets.farLamps;
    targets.farLamps.visible = !(o.halos > 0);
    this.halos.uniforms.haloCity.value = resort ? 1.35 * frame.night : input.route === 'tokyo-1986' ? frame.night : 0;
    if (targets.camera instanceof THREE.PerspectiveCamera) this.halos.setResolution(input.height, targets.camera.fov);
    if (this.halos.mesh.visible) this.halos.update(targets.lampHeads, set(this.scratch, frame.lampColour), lens,
      frame.lampHalo * o.halos, frame.fogDensity * o.fog, horizon, undefined, this.air.mist > 0 && scene.fog === this.air ? -this.air.far : 0);
    // The wet air lit in each lamp's cone: as the halos, the mood's wet air (its halo share) scatters it.
    this.cones.mesh.visible = this.halos.mesh.visible && o.cones > 0 && lampIntensity > 0;
    if (this.cones.mesh.visible) this.cones.update(targets.lampHeads, this.scratch, lampIntensity, CONE_SIGMA * o.cones * frame.lampHalo,
      cone > 0 ? cone : Math.PI / 3, cone > 0 ? -Math.min(streetLampProfile.value.x, 0) : 0,
      (streetLampProfile.value.z + streetLampProfile.value.w) / 2, frame.fogDensity * o.fog,
      this.air.mist > 0 && scene.fog === this.air ? -this.air.far : 0);

    // The lights the rain catches: the nearest lamp lenses, the head lamps' beams, the shop fronts, then the farther
    // lamps. The first LIGHT_BOXES also get drops of their own (rain.ts): the drizzle in the nearest lamps' light, the
    // beams and the lit shop fronts, where drops show backlit against the dark.
    const rl = this.rainLights;
    let n = 0;
    const lamp = (i: number) => {
      // A batwing luminaire (lampFloor > 0) shines down and out, a little above the horizontal at most.
      rl[n]!.headlamp = false;
      rl[n]!.position.copy(targets.lampHeads[i]!); set(rl[n]!.colour, frame.lampColour); rl[n]!.intensity = lampIntensity;
      // The cone the pool is lit by (a little past its edge, as a spot's), so the drizzle shows brightest in the light's
      // cone, and the skirt round it at its share (to the middle of its cut-off).
      rl[n]!.direction.set(0, -1, 0); rl[n]!.cone = cone > 0 ? Math.cos(Math.min(cone * 1.15, Math.PI)) : LAMP_CONE;
      rl[n]!.skirt = cone > 0 ? -Math.min(streetLampProfile.value.x, 0) : 0;
      rl[n]!.outer = (streetLampProfile.value.z + streetLampProfile.value.w) / 2; n++;
    };
    const spot = (light: THREE.SpotLight, headlamp = false) => {
      if (n >= rl.length || !(light.intensity > 0) || !light.visible) return;
      rl[n]!.headlamp = headlamp;
      rl[n]!.position.copy(light.position); rl[n]!.colour.copy(light.color); rl[n]!.intensity = light.intensity;
      // A spot light's own beam (a head lamp lights nothing behind its housing), a little past its cone's edge.
      rl[n]!.direction.subVectors(light.target.position, light.position).normalize();
      rl[n]!.cone = Math.cos(Math.min(light.angle * 1.15, Math.PI)); rl[n]!.skirt = 0;
      n++;
    };
    const lamps = lampIntensity > 0 ? Math.min(targets.lampHeads.length, RAIN_LAMPS) : 0, first = Math.min(lamps, RAIN_BOX_LAMPS);
    for (let i = 0; i < first; i++) lamp(i);
    for (const light of targets.headLights) spot(light, true);
    for (const light of targets.shopLights) spot(light);
    for (let i = first; i < lamps && n < rl.length; i++) lamp(i);
    this.rainLightCount = n;
    set(this.rainAmbient, horizon, RAIN_AMBIENT);
    this.rainTime = input.time;
    // The wind blows across the course's north (world X) with a slow gusting swing.
    this.wind.set(o.wind * (0.8 + 0.2 * Math.sin(input.time * 0.37)), 0, o.wind * 0.35);

    // Publish.
    const white = o.whiteBalance > 0 ? frame.white : whiteBalance(6500);
    realLight.exposure = frame.exposure * o.exposure;
    realLight.key.colour.copy(keyLight.color); realLight.key.intensity = keyLight.intensity;
    realLight.key.direction.subVectors(keyLight.position, keyLight.target.position).normalize();
    // Keep the arcade valleys' broad return in the lighting pass so
    // surfaces see it in the street probe and in the main view alike.
    const valley = input.courseStyle === 0 || input.courseStyle === 2;
    this.skyView.light(realLight.key.direction, keyLight.color, keyLight.intensity, frame.shopColour, gain,
      frame.moon > 0, valley ? Math.max(0, o.skyViewBounce) / .35 : 0);
    realLight.fill.sky.copy(fill.color); realLight.fill.ground.copy(fill.groundColor); realLight.fill.intensity = fill.intensity;
    realLight.white.set(white[0], white[1], white[2]).lerp(UNIT, 1 - Math.min(Math.max(o.whiteBalance, 0), 1));
    realLight.bloom = Math.min(1, frame.bloom);
    realLight.ao = 1 + (frame.ao - 1) * THREE.MathUtils.clamp(o.aoWeight, 0, 1);
    // The photograph's road: world.ts's damp at the hour's share (a clear moonlit night's road is dry), wet by any rain.
    // world.ts hands it to ROAD's film and CARS' lamp tracks in the real picture.
    realLight.rain = frame.rain;
    realLight.wet = o.dryRoad > 0 ? realRoadWetness(input.wet, input.weather, frame, input.route) : Math.max(input.wet, Math.min(1, 1.25 * frame.rain));
    realLight.night = frame.night; realLight.cloud = frame.cloud;
    realLight.fog.copy(fog.color); realLight.fogDensity = fog.density; realLight.mist = this.air.mist;
    set(realLight.lamps.colour, frame.lampColour); realLight.lamps.intensity = lampIntensity; realLight.lamps.halo = frame.lampHalo * o.halos;
    realLight.lamps.lens = lens;
    realLight.frame++;
  }

  /**
   * The key light aimed at the photograph's sun through a late route's golden hours (round 27): world.ts's key keeps
   * the painted art's stand-in at 30 degrees, so a golden hour lit like midday under a low sun. The key takes the sun's
   * azimuth (world.ts's) at the sky's elevation (at least KEY_LOWEST: a grazing key stretches the shadow map's texels)
   * at the golden hours' `share`, its shadow target snapped to the texels of its own view as world.ts snaps it. A
   * sunrise is aimed too (round 27 pass 5), turned to the sky's bearing (`toward`, the route's own sunrise bearing):
   * round 27's day sheets kept world.ts's 25 degrees over an 11-degree sun because aimed there the backlit street read
   * grey, but under the sunrise's violet fill and lit rooms the low key rakes the moat wall and the road warm. No
   * allocation.
   */
  private aimKey(keyLight: THREE.DirectionalLight, direction: THREE.Vector3, elevation: number, share: number,
    toward = Math.atan2(direction.z, direction.x)): void {
    const current = Math.asin(THREE.MathUtils.clamp(direction.y / Math.max(direction.length(), 1e-6), -1, 1));
    const t = Math.min(share, 1), e = THREE.MathUtils.lerp(current, Math.max(elevation, KEY_LOWEST), t);
    const from = Math.atan2(direction.z, direction.x);
    const azimuth = from + Math.atan2(Math.sin(toward - from), Math.cos(toward - from)) * t;
    if (Math.abs(current - e) < 1e-3 && Math.abs(azimuth - from) < 1e-3) return;
    const target = keyLight.target.position;
    const distance = keyLight.position.distanceTo(target);
    const aim = this.keyAim.set(Math.cos(azimuth) * Math.cos(e), Math.sin(e), Math.sin(azimuth) * Math.cos(e));
    snapShadowTarget(target, aim, keyLight.shadow.camera, keyLight.shadow.mapSize);
    keyLight.position.copy(target).addScaledVector(aim, distance);
    keyLight.target.updateMatrixWorld();
  }

  /**
   * The sky's GPU work for this frame (Codex review 3 #16): world.ts calls this right after the real pass's
   * `beginFrame()`, so a rebuild's cubes and filter (Tokyo's dawn, a change of weather) fall inside the frame the
   * quality ladder times. A rebuild that finishes swaps the scene's background and environment together.
   */
  drawSky(scene: THREE.Scene): void {
    if (!(lightOptions.rig > 0) || !(lightOptions.sky > 0) || !this.frame) return;
    if (!this.sky.render()) return;
    if (this.sky.owns(scene.background)) scene.background = this.sky.background.texture;
    if (this.sky.owns(scene.environment) && this.sky.environment) scene.environment = this.sky.environment;
  }

  /**
   * After world.ts set this frame's bounce light (world-gi.ts, from its own lamp and window levels): the same fixtures at
   * the photograph's levels, so a lamp's bounce goes with its pool, halo and rain light (rule F2), and the night fill
   * takes its share of the old one.
   */
  afterGi(): void {
    // The trees' batches are filled for the frame: the held copies of them take their trees if the key's frame stepped.
    this.casters.hold();
    const frame = this.frame, o = lightOptions;
    if (!frame || !(o.rig > 0)) return;
    const level = worldGi.level.value;
    level.x *= Math.max(o.shops, 0);
    level.y *= frame.giFillShare * Math.max(o.fill, 0) * this.nightFill;
    level.w *= frame.lampLevel * Math.max(o.lamps, 0) * LAMP_SPILL;
  }

  /**
   * After the camera is placed for the frame (world.ts): the rain round it, the stars and the moon, the mist's height
   * over the road (`roadHeight`, the road's height at the car). `still` freezes the fall (reduced motion).
   */
  afterCamera(camera: THREE.PerspectiveCamera, width: number, height: number, dt: number, reset: boolean, still: boolean,
    roadHeight = NaN): void {
    const frame = this.frame, o = lightOptions;
    // The mist lies on the ground under the camera: the chase view's 2.5 m, the bumper's, the aerial view's 42.
    this.air.cameraHeight = camera.position.y - roadHeight;
    if (this.cones.mesh.visible) this.cones.placeMist(this.air, still ? 0 : this.rainTime, frame?.night ?? 0);
    // The clouds stand over the land: they pass overhead as the car drives (drawn by the sky's drift redraws).
    this.sky.origin.set(camera.position.x, camera.position.z);
    const clear = frame && o.sky > 0 ? (1 - frame.cloud) * frame.night : 0;
    this.stars.update(camera, clear * clear * STARS * o.stars * (this.sky.spa ? .18 : 1), this.moonDirection, frame?.moon ? clear * MOON * o.stars : 0,
      (frame?.fogDensity ?? 0) * 60);
    const amount = frame && o.rig > 0 && o.rainDraw > 0 ? frame.rain : 0;
    this.rain.update(camera, width, height, this.rainTime, dt, amount, this.wind, this.rainLights,
      this.rainAmbient, (frame?.fogDensity ?? 0) * o.fog, RAIN_GAIN * o.rainGain, still, reset, this.rainLightCount);
  }

  /**
   * Puts back the shared values we changed (the picture switched away from real, or the rig is off): the bounce fill,
   * the painted sky and the dusk HDRI as background and environment (`hdr`; world.ts's colour until it has loaded).
   */
  release(scene: THREE.Scene, hdr: THREE.Texture | null, paintedSky: { setEnabled(enabled: boolean): void }): void {
    this.casters.release(); this.skyView.release(); realFogUniforms.soraFogToward.value.w = 0;
    this.halos.mesh.visible = false; this.cones.mesh.visible = false; this.rain.mesh.visible = false; this.stars.mesh.visible = false;
    // (Switched back, the rain starts over as on a fresh load.)
    this.rain.reset();
    this.sky.stopFade();
    this.frame = null;
    streetLampProfile.value.x = 0;
    this.worldSky.background = this.worldSky.environment = null;
    if (this.farLamps) { this.farLamps.visible = true; this.farLamps = null; }
    if (this.replacedFog !== undefined) {
      if (scene.fog === this.air) scene.fog = this.replacedFog;
      this.replacedFog = undefined;
    }
    if (!this.saved) return;
    worldGi.fill.value.copy(this.saved.giFill);
    shopPoolLight.value.copy(this.saved.shopPool);
    for (const { light, colour } of this.saved.shops) light.color.copy(colour);
    for (const { light, intensity } of this.saved.heads) light.intensity = intensity;
    // The published camera back to neutral (no real rig is setting it).
    realLight.exposure = 1; realLight.white.set(1, 1, 1); realLight.bloom = 1; realLight.ao = 1;
    if (this.saved.paintedSky) paintedSky.setEnabled(true);
    scene.background = hdr ?? new THREE.Color('#202449');
    scene.environment = hdr;
    this.saved = null;
  }

  dispose(): void {
    this.casters.release(); this.skyView.release(); this.sky.dispose(); this.halos.dispose(); this.cones.dispose(); this.rain.dispose(); this.stars.dispose();
    if (this.holdsPatches) {
      this.holdsPatches = false;
      if (--patchHolders === 0) { uninstallRealFog(); uninstallSkyView(); }
    }
  }
}
