import * as THREE from 'three';
import { photoCourse, setPhotoCourse, setPhotoStrength } from './photo-course';
import { ManagedTextureLoader } from '../asset-texture-loader';
import { realOptions } from './options';
import { REAL_GROUND_GLSL, realGroundNoise, realGroundUniforms, roadAggregate, shareRealGroundUniforms } from './road-glsl';
import { decorateRealGloss } from './gloss';
import { TYRE_WATER_GLSL, TyreWater } from './tyre-water';
import { PAINT_MOTION_GLSL } from './paint-motion';
import { realSoakedTailSetting, setRealGroundSlope } from './ground-detail';
import { realLight } from './frame';
import { KERB_STONE, KERB_STONE_END } from '../paving-joints';
import { BUS_BOX, planRoadMarks, roadMarkRows, ROAD_WORDS, STOP_BAR, WORD, WORD_LENGTH, type RoadPlan, type RoadPlanInput } from './road-marks';
import { setRealFurnitureShown, updateRoadPetals } from './road-furniture';
import { hasRoadBlossom } from './road-petals';
import { bakeCherryShade, bakeEaveShade, CHERRY_ROWS, type CherryCrown, type Frontage } from './road-cherries';
import { bakeMorningVerge, MORNING_VERGE } from './road-morning';
import { GiEmitterSelection } from '../world-gi';
import { tradeLightColour } from '../period-city/shop-light';
import type { CityFixture } from '../period-city/buildings';

/**
 * The real picture's ground (round 26, ROAD): wet asphalt that reads as a photograph, physically based so PIPELINE's
 * screen-space reflections do the mirroring (docs/real-picture/road.md).
 *
 * Built only when `isRealPicture()` holds (constant for a race world), after the road's existing decorators: the
 * scanned asphalt at its authored 3 m repeat in road space, near-black wet albedo, a low-roughness water film over the
 * rough aggregate, standing water from a world-anchored low-frequency mask shaped by the crossfall and the wheel
 * tracks, rain rings on that water, tyre polish and oil drip lines by day. The HDR alpha carries `1 - gloss`.
 *
 * Live switches: `window.__soraReal.configure('road', { … })` (REAL_ROAD_DEFAULTS).
 */
export const REAL_ROAD_DEFAULTS = {
  /** Standing water extent (0 none, 1 authored, up to 2 flooded). */
  puddles: 1,
  /** Rain rings on standing water (0-1+). */
  ripples: 1,
  /** How much the water film darkens and smooths the ground (0 dry look whatever the weather, 1 physical). */
  film: 1,
  /** Dry asphalt albedo multiplier on the 3 m scan (linear mean about .10 before it). */
  albedo: .82,
  /**
   * Round 27, fifth pass: the dry road's own lift over `albedo` (none under a complete film, so a soaked road keeps
   * `wetAlbedo` exactly). Aged, sun-bleached asphalt is .10-.18; the scan at .82 gave .093 (.08 in the oiled lane
   * centres), a black strip beside the mock-ups' mid warm grey. 1.4 puts dry asphalt near .13, a touch warmer (the
   * bleached binder shows its aggregate); `mountainAge` lifts the old mountain roads (the zone row's mountain
   * stretches) a further 12%, to about .15, and `paintWear` takes their paint down from fresh (.62) to worn (.53).
   */
  dryLift: 1.4, mountainAge: 1.12, paintWear: .86,
  /**
   * The scan's own ambient occlusion (its aoMap, mean .72) on a dry road, as a share (1 at a soaked road's wetness): on
   * a flat road it doubled PIPELINE's occlusion and took 30% off every bit of fill light the road gets in shade.
   */
  dryAo: .45,
  /** `paintGlow`'s share by day (1 at night, by LIGHT's night share): the sky-glow floor glared on sunlit lines. */
  dayGlow: .15,
  /**
   * The low sun's warm bounce onto the road (a share of the key's irradiance, by day only, falling to none at night):
   * sunlit trunks, walls and verges throw it back onto the asphalt in shade. LIGHT's fill is the sky's. Seventh pass:
   * .04 (was .08): LIGHT's fifth pass warms the golden-hour fill itself (its ground term), and at .08 the shaded road
   * at Irohazaka 0:0.3 went brown (sRGB 103/88/82 against .04's 94/84/80 and none's neutral 85/79/79).
   */
  bounce: .04,
  /** Water film reflectance at normal incidence (F0). */
  filmF0: .02,
  /**
   * Road paint's glass beads (a 1986 marking is retro-reflective): the share of a light's perpendicular illuminance the
   * paint returns toward a nearby eye, at the lobe's peak (4 degrees wide). Game-tuned above a wet bead's physical
   * .1-.3 because the race's head lamps are dim beside its street lamps; the player steers by these lines.
   */
  paintRetro: 3,
  /**
   * The city's sky glow on the paint (irradiance, scene units): enough for a lane line to read as a pale band with
   * no lamp in reach; the asphalt (albedo .04 wet) is left to the scene's own light, so it stays dark.
   */
  paintGlow: .5,
  /**
   * `paintRetro` and `paintGlow` on a soaked road (blended in as the road's wetness goes from .6 to .95, as the film's
   * roughness is): a film over the beads drowns most of their return, and on a rainy night the lines fall in and out of
   * the lamps' light, as in the target photograph, where at 3 and .5 the double yellow beyond the cars turned white and
   * the edge lines stayed lit between the lamps (critique 3's B2, tokyo:0:0.25, 0.62, 0.95). 1 and .2 keep the next
   * two dashes readable beyond the head lamps' return and in a stretch between lamps.
   */
  paintRetroSoaked: 1,
  paintGlowSoaked: .2,
  /**
   * The aggregate's sparkle (0 off, 1 authored): each pixel takes the share of glinting stones its own footprint holds
   * (soraRealFacets, mip and anisotropy filtered), so a lamp's highlight on the asphalt breaks into specks and a film's
   * reflections into dashes with darker gaps close up, evening out with distance as a pixel takes in more stones.
   */
  sparkle: 1,
  /**
   * The film's fine break-up (0 off, 1 authored): the slope band at the pixel's own scale that cuts every lamp column
   * and tail-lamp track into short dashes (road-glsl.ts soraRealUndulationSlope; PIPELINE's reflections take it too).
   */
  fine: 1,
  /**
   * The asphalt's albedo kept under a complete film (water fills the pores; the share in between follows the film):
   * wet asphalt is near black, so the lamps' pools light it little and its reflections and glints carry the light.
   * The paint darkens far less (.84), so the lines stand out more when wet.
   */
  wetAlbedo: .21,
  /** Heavy rain's dense small rings on the water (0 off, 1 authored; road-glsl.ts soraRealRipples). */
  dense: 1,
  /**
   * Glints on the film (0 off, 1 authored): a sparse population of the aggregate's tops (1 in 16 close up), each a
   * small mirror tilted at random, catching the lamps in a lobe much wider than the film's own; world-anchored.
   */
  glints: 1,
  /**
   * The rain rings' ridges' glints against a glinting top's (a ridge wholly in the pixel; 0 off): water's ridges are
   * smoother mirrors than stone, so 3 (round 26 sw6: 1 barely showed, 6 read as glitter).
   */
  ridges: 3,
  /** Shutter as a fraction of one 60 Hz frame. A short exposure keeps the reflected lights broken at speed. */
  motion: .42,
  /**
   * The soaked film's pockets (0 flat, 1 authored; road-glsl.ts soraRealPockets): water between the aggregate's tops,
   * each pocket tilted its own way, so a lamp's mirror column breaks into bright fragments over dark ground.
   */
  pockets: 1,
  /**
   * The pockets' steep tail (round 27, second pass; 0 the first pass's even tilts): the cells tilted furthest tilt up
   * to 1 + this times as far, so every light up the street leaves a long broken streak down the road.
   */
  pocketTail: 4,
  /**
   * The most a lamp's mirror image in the soaked film or standing water reaches (scene-linear radiance, hue kept): about
   * the lamp lens LIGHT draws (~40) times water's reflectance at the race camera's angle to the road (~.15).
   */
  lampMirror: 6,
  /** The long glints under street lamps and shop windows, including lamps beyond the direct-light slots. */
  lampScatter: 1,
  /** Grazing reflections off the wet stone faces under lights at night (0 restores the two original lobes). */
  nightGlints: 1,
  /** Broken pigment and pools of reflected colour on the race artwork's asphalt. */
  strokes: 1,
  /**
   * The photographed road on Midnight Circuit and Sakura Pass: the scan, its water and the scene's own lights reach the
   * lens without the artwork's pigment. 0 puts the painted finish back on both (A/B); other courses keep `strokes`.
   */
  photographic: 1,
  /** 1: lamps on the soaked film and standing water through the short-tailed lamp-wide lobe; 0 the plain GGX (A/B). */
  filmLobe: 1,
  /**
   * The soaked road's sheen (round 27, second pass): the street's environment seen through the water's rough share
   * (the stone tops' wet faces, roughness sheenRough), with water's Fresnel, on top of the pipeline's mirror: the gaps
   * between the streaks carry the sky's and the street's glow, the far road brightens toward the vanishing point.
   */
  sheen: .24,
  sheenRough: .3,
  /**
   * Round 27, fifth pass: soaked paint stays legible. A marking stands a millimetre or two proud of the asphalt and
   * sheds its water, so it carries a thin, smooth film over a bright base: under the film it keeps `paintSoakedBase`
   * of its albedo (it was .84) and takes `paintSheen` of the road's sheen (the rough share of the asphalt's film, which
   * on the paint lifted the road and the lettering alike until the バス box vanished under the sky). Its mirror and the
   * lamp-wide lobe are unchanged, so the night's columns still cross the lines. Its film is thin over a rough bead
   * surface: `paintSoakedRough` .35 (it was .1, a mirror like the asphalt's), so the paint takes the overcast sky's
   * average, not the same mirror image as the road beside it, and stays out of the pockets' soaked band.
   */
  paintSoakedBase: 1, paintSheen: 0, paintSoakedRough: .35,
  /**
   * Round 27, sixth pass: the road's wetness follows its target with this time constant (s), so a road going from dry
   * to wet darkens and glosses over the seconds the sky takes (LIGHT cross-fades the sky as the race's rain eases in).
   * The target reached 1 at a third of the rain (a road under rain is never patchy), within about 14 frames, and the
   * soaked band's pockets, columns and blurred misses (gloss .895-.905) switched on in one frame: an 11.6-level step
   * at tokyo:1:0.3. Eased, the approach to soaked is slow (the band is crossed over many frames). A frozen, rewound or
   * jumping clock (a still, a seek) shows the target at once. 0 = no easing (the BEFORE).
   */
  wetOnset: .5,
  /**
   * The sheen's soft ceiling (scene-linear luminance of the environment it reads): the night's dim glow passes whole, a
   * bright day or dawn sky (which the pipeline's mirror already returns in full) adds almost nothing on top.
   */
  sheenCap: .05,
  /**
   * Round 27, third pass (PIPELINE's composite and miss rule, for soaked receivers only): `soakedTail` the gain of each
   * light's long column down the road (the reflection pyramid's longest level; 0 none), `soakedTailCap` its soft ceiling
   * (scene-linear luminance: windows and signs pass, lamps and lenses, whose columns are analytic, add a faint glow),
   * `missRough` the roughness a missed ray's environment lookup takes at least (the lit street blurred, not dark).
   */
  soakedTail: .46,
  soakedTailCap: .5,
  missRough: .15,
  /** 1: the Second Irohazaka painted one way uphill (white lane line, no centre line); 0 the two-way paint (A/B). */
  oneWay: 1,
  /**
   * Round 27, fourth pass (road-marks.ts, road-furniture.ts): 1 paints the period lettering, the centre line's variants,
   * the shopping streets' yellow edge, cat's-eyes and gutter lids, and stands the road furniture; 0 the third pass's road.
   */
  periodPaint: 1,
  /**
   * Round 27, seventh pass (the hero's pale wet pavement): 1 soaks the covers (kerb flags, frontage paving, gutter strip,
   * gutter lids) to about the soaked asphalt's albedo, scales the world bounce light with them, and darkens the flags'
   * joints as wet grooves; 0 the second pass's covers (REAL_COVERS_SECOND_PASS, the bounce light's albedo floor, joints of
   * standing water), for A/B and the paired cost.
   */
  coverSoak: 1,
  /** Extra wetness (−1 … 1) on top of the game's, for A/B captures. */
  wetBias: 0,
  /**
   * 1 draws the ground's gloss (the HDR alpha's 1 - a) as a false colour (red: gloss², green: gloss), for checking the
   * water mask. On the asphalt: 2 its water bands (red the soaked film's pockets, green standing water, blue the stone
   * tops), 3 its lamps' specular, 4 its environment specular, 5 its lamps' diffuse, 6 its slope (red x, green z).
   */
  debugGloss: 0,
};
export type RealRoadOptions = typeof REAL_ROAD_DEFAULTS;

/** The glinting stones: one in four 7 mm cells (a 512-cell tile, 3.58 m), as the sparkle's base level. */
const FACET_CELLS = 512, FACET_SIZE = .007, FACET_SHARE = .25;
/** A glinting top's light against the film's own lobe (option glints scales it). */
const GLINT_GAIN = 8;
/** A street lamp's lens seen in the water (half its angular size: .3-.6 m at 10-15 m), the film lobe's least width. */
const LAMP_LOBE = .007;
/**
 * The aggregate's glinting stones as a white-noise mask (1 in FACET_SHARE of the cells), mipmapped: a pixel's filtered
 * read is the share of glinting stones in its own footprint, whose spread narrows as the footprint takes in more
 * stones, so the sparkle needs no scale of its own and does not alias. Stationary, built once from a fixed seed.
 */
export function createFacetTexture(): THREE.DataTexture {
  // All 16 texture units are occupied. Share the same mip chain between stone glints (R), lane
  // lettering (G) and two channels of the painted asphalt (BA). Start with neutral pigment.
  const data = new Uint8Array(FACET_CELLS * FACET_CELLS * 4);
  for (let i = 0; i < FACET_CELLS * FACET_CELLS; i++) {
    // An integer hash of the cell (lowbias32): independent cells, no lattice of its own.
    let h = (Math.imul(i, 0x9e3779b9) + 0x0a6e1986) | 0;
    h = Math.imul(h ^ (h >>> 16), 0x21f0aaad); h = Math.imul(h ^ (h >>> 15), 0x735a2d97); h ^= h >>> 15;
    data[i * 4] = (h >>> 0) / 4294967296 < FACET_SHARE ? 255 : 0;
    data[i * 4 + 2] = 51;
    data[i * 4 + 3] = 128;
  }
  const texture = new THREE.DataTexture(data, FACET_CELLS, FACET_CELLS, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.name = 'Real road facets';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true; texture.anisotropy = 8; texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** Once per Real world family, downsample the painting and retain its lightness and warm/cool
 * variation about the tile's mean (51 and -8 in sRGB bytes). The shader can then light each
 * daub with the street's current lights, while the brighter ochre stones retain their colour. */
function roadFacets(): THREE.DataTexture {
  if (asphaltUniforms.soraRealFacets.value) return asphaltUniforms.soraRealFacets.value;
  const texture = asphaltUniforms.soraRealFacets.value = createFacetTexture();
  if (typeof document === 'undefined') return texture;
  new ManagedTextureLoader().load(`${import.meta.env?.BASE_URL ?? '/'}assets/race-painted/asphalt-v1.png`, source => {
    const context = document.createElement('canvas').getContext('2d');
    if (context) {
      const size = FACET_CELLS;
      context.canvas.width = context.canvas.height = size;
      context.imageSmoothingQuality = 'high';
      context.drawImage(source.image, 0, 0, size, size);
      const pixel = context.getImageData(0, 0, size, size).data, data = texture.image.data as Uint8Array;
      for (let i = 0; i < data.length; i += 4) {
        const r = pixel[i]!, g = pixel[i + 1]!, b = pixel[i + 2]!;
        data[i + 2] = Math.round(.299 * r + .587 * g + .114 * b);
        data[i + 3] = THREE.MathUtils.clamp(128 + 4 * (r - b + 8), 0, 255);
      }
      texture.needsUpdate = true;
    }
    source.dispose();
  });
  return texture;
}

const ROAD_LAMPS = 12;
const ROAD_SHOPS = 8;
const windowPicks = new GiEmitterSelection(ROAD_SHOPS / 2);
const windowSlots = new Int32Array(ROAD_SHOPS);
const windowWeights = new Float32Array(ROAD_SHOPS);
const windowCentres: THREE.Vector3[] = [];
const windowFocus = new THREE.Vector3();
const windowAmber = new THREE.Color(1, .63, .34);
const roadForward = new THREE.Vector3();

// Gather along each pavement. A dense row of shop fronts close to the
// driver used to take every slot, leaving the opposite lane unlit. The
// overlapping searches keep a fixture fading smoothly through a bend.
function reflectedWindows(windows: readonly CityFixture[], eye: THREE.Vector3) {
  windowCentres.length = windows.length;
  for (let i = 0; i < windows.length; i++) windowCentres[i] = windows[i]!.position;
  let count = 0;
  for (let side = -1; side <= 1; side += 2) {
    windowFocus.copy(eye).addScaledVector(roadForward, 33);
    windowFocus.x -= side * 9 * roadForward.z;
    windowFocus.z += side * 9 * roadForward.x;
    const found = windowPicks.select(windowCentres, windowFocus, 47);
    for (let i = 0; i < found; i++) {
      const pick = windowPicks.picks[i]!;
      let slot = 0;
      while (slot < count && windowSlots[slot] !== pick.index) slot++;
      if (slot === count) {
        windowSlots[slot] = pick.index;
        windowWeights[slot] = pick.weight;
        count++;
      } else windowWeights[slot] = Math.max(windowWeights[slot]!, pick.weight);
    }
  }
  windowCentres.length = 0;
  return count;
}

const asphaltUniforms = {
  soraRoadStrokes: { value: REAL_ROAD_DEFAULTS.strokes },
  soraRoadPhoto: photoCourse,
  soraRoadSunrise: { value: 0 },
  soraRoadBlossom: { value: 0 },
  soraMapleBearing: { value: new THREE.Vector2() },
  soraArcadeNight: { value: 0 },
  soraOnsen: realGroundUniforms.soraOnsen,
  soraWetStreet: { value: 0 },
  soraStreetFinish: { value: new THREE.Vector2() },
  soraIroha: { value: 0 },
  soraTokyo: { value: 0 },
  soraKyoto: { value: 0 },
  soraQuay: { value: 0 },
  soraQuayRows: { value: [new THREE.Vector3(), new THREE.Vector3()] },
  soraLampEye: { value: new THREE.Vector3() },
  soraShopDirections: { value: Array.from({ length: ROAD_SHOPS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  soraLanternDirections: { value: Array.from({ length: ROAD_SHOPS }, () => new THREE.Vector4()) },
  soraShopScatter: { value: Array.from({ length: ROAD_SHOPS }, () => new THREE.Color(0, 0, 0)) },
  soraShopCount: { value: 0 },
  soraLampDirections: { value: Array.from({ length: ROAD_LAMPS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  soraLampCount: { value: 0 },
  soraLampScatter: { value: new THREE.Color(0, 0, 0) },
  soraNightGlints: { value: 0 },
  soraRealFilm: { value: REAL_ROAD_DEFAULTS.film },
  soraRealAlbedo: { value: REAL_ROAD_DEFAULTS.albedo },
  soraRealFilmF0: { value: REAL_ROAD_DEFAULTS.filmF0 },
  soraRealPaintRetro: { value: REAL_ROAD_DEFAULTS.paintRetro },
  soraRealPaintGlow: { value: REAL_ROAD_DEFAULTS.paintGlow },
  soraRealPaintRetroSoaked: { value: REAL_ROAD_DEFAULTS.paintRetroSoaked },
  soraRealPaintGlowSoaked: { value: REAL_ROAD_DEFAULTS.paintGlowSoaked },
  soraRealSparkleGain: { value: REAL_ROAD_DEFAULTS.sparkle },
  soraRealWetAlbedo: { value: REAL_ROAD_DEFAULTS.wetAlbedo },
  soraRealDryLift: { value: REAL_ROAD_DEFAULTS.dryLift },
  soraRealMountainAge: { value: REAL_ROAD_DEFAULTS.mountainAge },
  soraRealPaintWear: { value: REAL_ROAD_DEFAULTS.paintWear },
  soraRealPaintSoakedBase: { value: REAL_ROAD_DEFAULTS.paintSoakedBase },
  soraRealPaintSheen: { value: REAL_ROAD_DEFAULTS.paintSheen },
  soraRealPaintSoakedRough: { value: REAL_ROAD_DEFAULTS.paintSoakedRough },
  soraRealBounce: { value: new THREE.Vector3() },
  soraRealAoShare: { value: 1 },
  soraRealGlintGain: { value: REAL_ROAD_DEFAULTS.glints },
  soraRealRidgeGlint: { value: REAL_ROAD_DEFAULTS.ridges },
  soraRealLampMirror: { value: REAL_ROAD_DEFAULTS.lampMirror },
  soraRealFilmLobeGain: { value: REAL_ROAD_DEFAULTS.filmLobe },
  soraRealSheenGain: { value: REAL_ROAD_DEFAULTS.sheen },
  soraRealSheenRough: { value: REAL_ROAD_DEFAULTS.sheenRough },
  soraRealSheenCap: { value: REAL_ROAD_DEFAULTS.sheenCap },
  /** Made on first real use (decorateRealAsphalt): the pixel and clean pictures never build it. */
  soraRealFacets: roadAggregate,
};

const debugUniform = { soraRealDebugGloss: { value: 0 } };

/** Generated decals (public/assets/r26/road/, docs/art-prompts/r26-road.json), loaded on first use. */
let decals: { soraRealManhole: THREE.IUniform<THREE.Texture>; soraRealGrate: THREE.IUniform<THREE.Texture> } | null = null;
function roadDecals() {
  if (decals) return decals;
  const loader = new ManagedTextureLoader();
  const load = (file: string) => {
    const texture = loader.load(`${import.meta.env?.BASE_URL ?? '/'}assets/r26/road/${file}`);
    texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; texture.name = `Real road ${file}`;
    texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
    return texture;
  };
  return decals = { soraRealManhole: { value: load('manhole-cover-v1.webp') }, soraRealGrate: { value: load('drain-grate-v1.webp') } };
}

let options: RealRoadOptions | null = null;
/** 1 while the course built is a one-way road (realRoadOneWay), whatever the option says. */
let courseOneWay = 0;
let onsenRoad = false;
/** The road area's live options (registered once per page, on first use). */
export function realRoadOptions(): RealRoadOptions {
  if (options) return options;
  // First real use: bake the noise before PIPELINE's reflection pass takes the uniforms.
  realGroundNoise();
  setRealGroundSlope(REAL_GROUND_GLSL, realGroundUniforms);
  function apply(values: RealRoadOptions): void {
    asphaltUniforms.soraRoadStrokes.value = THREE.MathUtils.clamp(values.strokes, 0, 1);
    setPhotoStrength(values.photographic);
    realGroundUniforms.soraRealPuddleGain.value = values.puddles;
    realGroundUniforms.soraRealRippleGain.value = values.ripples;
    realGroundUniforms.soraRealFineGain.value = Math.max(0, values.fine);
    realGroundUniforms.soraRealDenseGain.value = Math.max(0, Math.min(1, values.dense));
    realGroundUniforms.soraRealMotion.value = Math.max(0, Math.min(1, values.motion));
    realGroundUniforms.soraRealPocketGain.value = Math.max(0, values.pockets);
    realGroundUniforms.soraRealPocketTail.value = Math.max(0, values.pocketTail);
    asphaltUniforms.soraRealWetAlbedo.value = Math.max(0, values.wetAlbedo);
    asphaltUniforms.soraRealDryLift.value = Math.max(0, values.dryLift);
    asphaltUniforms.soraRealMountainAge.value = Math.max(0, values.mountainAge);
    asphaltUniforms.soraRealPaintWear.value = Math.max(0, values.paintWear);
    asphaltUniforms.soraRealPaintSoakedBase.value = Math.max(0, values.paintSoakedBase);
    asphaltUniforms.soraRealPaintSheen.value = Math.max(0, values.paintSheen);
    asphaltUniforms.soraRealPaintSoakedRough.value = THREE.MathUtils.clamp(values.paintSoakedRough, .03, 1);
    asphaltUniforms.soraRealGlintGain.value = Math.max(0, values.glints);
    asphaltUniforms.soraRealRidgeGlint.value = Math.max(0, values.ridges);
    asphaltUniforms.soraRealLampMirror.value = Math.max(1e-3, values.lampMirror);
    asphaltUniforms.soraRealFilmLobeGain.value = Math.max(0, Math.min(1, values.filmLobe));
    asphaltUniforms.soraRealSheenGain.value = Math.max(0, values.sheen);
    asphaltUniforms.soraRealSheenRough.value = Math.max(.02, Math.min(1, values.sheenRough));
    asphaltUniforms.soraRealSheenCap.value = Math.max(1e-3, values.sheenCap);
    realSoakedTailSetting.set(Math.max(0, values.soakedTail), Math.max(1e-3, values.soakedTailCap));
    realGroundUniforms.soraRealMissRough.value = Math.max(0, Math.min(1, values.missRough));
    crossingUniforms.soraRealOneWay.value = courseOneWay * (values.oneWay > 0 ? 1 : 0);
    markUniforms.soraRealPeriodPaint.value = values.periodPaint > 0 ? 1 : 0;
    coverUniforms.soraRealCoverSoak.value = values.coverSoak > 0 ? 1 : 0;
    setRealFurnitureShown(values.periodPaint > 0);
    asphaltUniforms.soraRealFilm.value = values.film;
    asphaltUniforms.soraRealAlbedo.value = values.albedo;
    asphaltUniforms.soraRealFilmF0.value = values.filmF0;
    asphaltUniforms.soraRealPaintRetro.value = Math.max(0, values.paintRetro);
    asphaltUniforms.soraRealPaintGlow.value = Math.max(0, values.paintGlow);
    asphaltUniforms.soraRealPaintRetroSoaked.value = Math.max(0, values.paintRetroSoaked);
    asphaltUniforms.soraRealPaintGlowSoaked.value = Math.max(0, values.paintGlowSoaked);
    asphaltUniforms.soraRealSparkleGain.value = Math.max(0, Math.min(1, values.sparkle));
    debugUniform.soraRealDebugGloss.value = values.debugGloss;
  }
  // Registration doesn't fire the change hook. Synchronise the shared motion and reflection
  // uniforms on the first frame as well as on later live adjustments.
  options = realOptions('road', { ...REAL_ROAD_DEFAULTS }, apply);
  apply(options);
  return options;
}

/** Zebra crossings (progress, m) as a 16 m bucket table: each bucket a crossing reaches holds its progress. */
const CROSSING_BUCKET = 16;
const crossingUniforms = {
  soraRealCrossings: { value: new THREE.DataTexture(new Float32Array([-1e6]), 1, 1, THREE.RedFormat, THREE.FloatType) as THREE.DataTexture },
  soraRealCrossingBuckets: { value: 0 },
  /** 1 on a one-way course (realRoadOneWay): two lanes one way, a white lane line down the middle, no centre line. */
  soraRealOneWay: { value: 0 },
};
crossingUniforms.soraRealCrossings.value.needsUpdate = true;
/** Round 27, fourth pass: 0 hides the period paint (option periodPaint), for the BEFORE frames. */
const markUniforms = { soraRealPeriodPaint: { value: 1 } };
/** Round 27, seventh pass: 0 restores the second pass's covers (option coverSoak), for the BEFORE frames. */
const coverUniforms = { soraRealCoverSoak: { value: 1 }, soraRoadPhoto: photoCourse };
const ROAD_FONT = '"Hiragino Kaku Gothic ProN", SoraJP, "Noto Sans JP", sans-serif';
/**
 * The lane lettering's glyphs into the facet texture's green channel: each word in ROAD_WORDS' order fills a 512 x 128
 * cell (the first at the top), its ink squeezed or stretched to the cell; the shader lays the cell over the lettering's
 * width and length, so the strokes come out elongated along the lane as the road font's are. Drawn per course (a web
 * font may have arrived since the last), at most a 512 x 512 upload.
 */
function drawRealWords(texture: THREE.DataTexture): void {
  const context = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!context) return;
  const size = FACET_CELLS, cell = size / ROAD_WORDS.length, canvas = context.canvas;
  canvas.width = canvas.height = size;
  context.fillStyle = '#000'; context.fillRect(0, 0, size, size);
  context.fillStyle = '#fff'; context.textAlign = 'left'; context.textBaseline = 'alphabetic';
  ROAD_WORDS.forEach((word, i) => {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.font = `700 100px ${ROAD_FONT}`;
    const m = context.measureText(word);
    const w = Math.max(1, m.actualBoundingBoxLeft + m.actualBoundingBoxRight), h = Math.max(1, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
    const sx = (size - 16) / w, sy = (cell - 10) / h;
    context.setTransform(sx, 0, 0, sy, 8 + m.actualBoundingBoxLeft * sx, i * cell + 5 + m.actualBoundingBoxAscent * sy);
    context.fillText(word, 0, 0);
  });
  const pixels = context.getImageData(0, 0, size, size).data, data = texture.image.data as Uint8Array;
  // The texture's rows run bottom up (texel row 0 is v = 0): canvas row y lands in texel row size - 1 - y.
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data[((size - 1 - y) * size + x) * 4 + 1] = pixels[(y * size + x) * 4]!;
  texture.needsUpdate = true;
}

/** The course's crossing rows and period-paint rows (road-marks.ts roadMarkRows), as one table (setRealRoadTable). */
let crossingRows: { data: Float32Array; buckets: number } = { data: new Float32Array([-1e6, -1e6]), buckets: 1 };
let markRows: { data: Float32Array; buckets: number } = { data: new Float32Array(0), buckets: 0 };
/**
 * One float table for the asphalt (and the kerb), 16 m a texel: rows 0 and 1 the crossings and their diamonds (red),
 * rows 2 and 3 the left and right sides' lettering, row 4 the zone (road-marks.ts).
 * Only spring Nikkō appends cherry and eave shade after row 4, sharing the same texture unit.
 */
function setRealRoadTable(verge?: Omit<RoadPlanInput, 'oneWay'>, bearing?: number, trees?: Iterable<CherryCrown>, fronts?: readonly Frontage[]): void {
  const width = Math.max(crossingRows.buckets, markRows.buckets, 1);
  const height = 5 + (trees && verge ? CHERRY_ROWS * (fronts?.length ? 2 : 1) : 0);
  const data = new Float32Array(width * height * 4);
  if (trees && verge) bakeCherryShade(data.subarray(5 * width * 4), width, verge.course, trees);
  if (trees && verge && fronts?.length) bakeEaveShade(data.subarray((5 + CHERRY_ROWS) * width * 4), width, verge.course, fronts);
  for (let k = 0; k < width; k++) for (let row = 0; row < 4; row++) data[(row * width + k) * 4] = -1e6;
  for (let row = 0; row < 2; row++) for (let k = 0; k < crossingRows.buckets; k++) data[(row * width + k) * 4] = crossingRows.data[row * crossingRows.buckets + k]!;
  for (let row = 0; row < 3; row++) for (let k = 0; k < markRows.buckets; k++) for (let c = 0; c < 4; c++) {
    data[((row + 2) * width + k) * 4 + c] = markRows.data[(row * markRows.buckets + k) * 4 + c]!;
  }
  if (verge) bakeMorningVerge(data, width, verge, bearing);
  crossingUniforms.soraRealCrossings.value.dispose();
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  texture.name = 'Real road crossings and marks'; texture.needsUpdate = true;
  crossingUniforms.soraRealCrossings.value = texture;
  crossingUniforms.soraRealCrossingBuckets.value = width;
}

/**
 * Round 27, fourth pass: the course's period paint (road-marks.ts planRoadMarks) into the asphalt's table, once per
 * course (after setRealRoadCrossings, whose one-way flag it takes); returns the plan for the furniture (road-furniture.ts).
 */
export function setRealRoadMarks(input: Omit<RoadPlanInput, 'oneWay'>, vergeSunDegrees?: number, trees?: Iterable<CherryCrown>, fronts?: readonly Frontage[]): RoadPlan {
  const key = 'key' in input.course ? input.course.key : undefined;
  asphaltUniforms.soraArcadeNight.value = key === 0 || key === 1 ? 1 : 0;
  onsenRoad = key === 0 && input.districtAt?.(0, 1) === 'onsen';
  asphaltUniforms.soraOnsen.value = 0;
  asphaltUniforms.soraRoadBlossom.value = hasRoadBlossom(input.course) ? 1 : 0;
  setPhotoCourse(onsenRoad || asphaltUniforms.soraRoadBlossom.value > 0);
  const route = input.route ?? (key && typeof key === 'object' && 'id' in key && typeof key.id === 'string' ? key.id : undefined);
  asphaltUniforms.soraIroha.value = route === 'irohazaka-1986' ? 1 : 0;
  asphaltUniforms.soraQuay.value = key === 1 ? 1 : 0;
  asphaltUniforms.soraTokyo.value = route === 'tokyo-1986' ? 1 : 0;
  asphaltUniforms.soraKyoto.value = route === 'kyoto-1986' ? 1 : 0;
  asphaltUniforms.soraStreetFinish.value.set(route === 'nara-1986' ? 1 : 0,
    route === 'kyoto-1986' || route === 'aizu-wakamatsu-1986' ? 1 : 0);
  const plan = planRoadMarks({ ...input, route, oneWay: courseOneWay > 0 });
  markRows = { data: roadMarkRows(plan), buckets: plan.buckets };
  const sun = vergeSunDegrees === undefined || input.course.storySummer ? undefined : THREE.MathUtils.degToRad(vergeSunDegrees);
  const bearing = asphaltUniforms.soraMapleBearing.value;
  if (sun === undefined) bearing.set(0, 0);
  else bearing.set(Math.cos(sun), Math.sin(sun));
  setRealRoadTable(asphaltUniforms.soraRoadBlossom.value || sun !== undefined ? input : undefined, sun,
    asphaltUniforms.soraRoadBlossom.value ? trees : undefined, fronts);
  drawRealWords(roadFacets());
  return plan;
}

/** Where the diamond marks before a crossing lie (m along the traffic before its near edge) and their extent. */
export const CROSSING_DIAMONDS = [30, 50] as const, DIAMOND_HALF = [.75, 2.5] as const;

/**
 * The routes painted one way in 1986. The Second Irohazaka (第二いろは坂, Umagaeshi to Akechidaira) was built as the
 * climb's uphill road and has run one way uphill, two lanes, since it opened in 1965, when the old road became the First
 * Irohazaka, downhill (the stretch beyond Akechidaira to the lake stayed two-way until 2019; the course ends at
 * Akechidaira). Its 1986 lane paint is not documented that we found; we paint the standard two-lane one-way layout:
 * white edge lines and a white dashed lane line (車線境界線, 5 m on 5 m off), no yellow centre line.
 */
const ONE_WAY_ROUTES: ReadonlySet<string> = new Set(['irohazaka-1986']);
export function realRoadOneWay(route: string | undefined): boolean { return route !== undefined && ONE_WAY_ROUTES.has(route); }

/**
 * The course's ladder crossings (梯子型, as Japan painted them before 1992) and their stop lines, by progress (m).
 * Row 0 of the table: per 16 m of the course, the crossing painted there; row 1: the crossing whose diamond marks
 * (横断歩道あり, 30 and 50 m before it on each approach) lie there. route: the street route's id (realRoadOneWay).
 */
export function setRealRoadCrossings(crossings: readonly number[], route?: string): void {
  asphaltUniforms.soraWetStreet.value = route === 'tokyo-1986' || route === 'kyoto-1986' || route === 'aizu-wakamatsu-1986' ? 1 : 0;
  courseOneWay = realRoadOneWay(route) ? 1 : 0;
  crossingUniforms.soraRealOneWay.value = courseOneWay * (realRoadOptions().oneWay > 0 ? 1 : 0);
  const valid = crossings.filter(p => Number.isFinite(p) && p > -1e5);
  const reach = CROSSING_DIAMONDS[1] + DIAMOND_HALF[1] + 6;
  const buckets = Math.max(1, Math.min(8192, Math.ceil((Math.max(0, ...valid) + reach) / CROSSING_BUCKET) + 1));
  const data = new Float32Array(buckets * 2).fill(-1e6);
  const fill = (row: number, p: number, from: number, to: number) => {
    for (let k = Math.max(0, Math.floor(from / CROSSING_BUCKET)); k <= Math.floor(to / CROSSING_BUCKET) && k < buckets; k++) data[row * buckets + k] = p;
  };
  for (const p of valid) {
    fill(0, p, p - 2.5, p + 6.5);
    // Approaching on the left (toward +progress) before p; on the right (toward -progress) beyond its far rail at p + 4.
    fill(1, p, p - reach + 6, p - CROSSING_DIAMONDS[0] + DIAMOND_HALF[1] + 1);
    fill(1, p, p + 4 + CROSSING_DIAMONDS[0] - DIAMOND_HALF[1] - 1, p + 4 + reach - 6);
  }
  crossingRows = { data, buckets };
  // A new course's marks follow (setRealRoadMarks); until then none.
  markRows = { data: new Float32Array(0), buckets: 0 };
  setRealRoadTable();
}

/** The road's eased wetness and the clock it was last eased at (sixth pass, `wetOnset`). */
let wetEased = -1, wetClock = Number.NaN;

/**
 * The long glints of the lamps on the street ahead. A lamp casts them along its bearing from the eye.
 * Pack that bearing (XZ), its height above the eye and inverse range once for the whole road.
 */
export function updateRealRoadLamps(camera: THREE.PerspectiveCamera, lamps: readonly { lens: THREE.Vector3; row?: number }[],
  fixture: { colour: THREE.Color; intensity: number; lens?: number } | null, shops: readonly THREE.SpotLight[],
  windows?: readonly CityFixture[]): void {
  updateRoadPetals(camera.position);
  const { soraLampCount, soraLampScatter, soraLampDirections, soraShopCount, soraShopDirections, soraShopScatter } = asphaltUniforms;
  soraLampCount.value = 0;
  soraShopCount.value = 0;
  asphaltUniforms.soraOnsen.value = 0;
  const quayRows = asphaltUniforms.soraQuayRows.value;
  for (const row of quayRows) row.set(0, 0, 0);
  asphaltUniforms.soraLampEye.value.copy(camera.position);
  soraLampScatter.value.setRGB(0, 0, 0);
  for (const direction of soraLampDirections.value) direction.set(0, 0, 0, 0);
  for (const direction of soraShopDirections.value) direction.set(0, 0, 0, 0);
  for (const direction of asphaltUniforms.soraLanternDirections.value) direction.set(0, 0, 0, 0);
  for (const colour of soraShopScatter.value) colour.setRGB(0, 0, 0);
  const gain = realRoadOptions().lampScatter;
  // In the golden hours the lens still shines after the lamp pools fade.
  const lens = Math.max(0, fixture?.lens ?? 0);
  const sunrise = THREE.MathUtils.smoothstep(lens - (fixture?.intensity ?? 0), 0, 76);
  asphaltUniforms.soraRoadSunrise.value = sunrise;
  if (!fixture || (fixture.intensity <= 0 && !sunrise) || (wetEased <= .6 && !sunrise) || gain <= 0) return;
  roadForward.set(0, 0, -1).applyQuaternion(camera.quaternion);
  if (roadForward.y < -.8) return;
  // Scale both sources with the rig's actual light. The shop spots carry their individual trade colours.
  soraLampScatter.value.copy(fixture.colour).multiplyScalar(Math.max(fixture.intensity, lens * sunrise) * gain / 420);
  const eye = camera.position;
  // At the far end of the quay the row of street lights converges into
  // a single streak on each side. Accumulate the angular centroid and
  // suppress it when the posts fan out around a bend. This uses the same
  // visible lamps as the near field without increasing the per-pixel loop.
  const kyoto = asphaltUniforms.soraKyoto.value;
  if (asphaltUniforms.soraQuay.value || kyoto) {
    for (const lamp of lamps) {
      const x = lamp.lens.x - eye.x, z = lamp.lens.z - eye.z;
      const ahead = x * roadForward.x + z * roadForward.z;
      if (ahead <= 98 || ahead >= 322) continue;
      const r = Math.hypot(x, z);
      const w = THREE.MathUtils.smoothstep(ahead, 98, 154) * (1 - THREE.MathUtils.smoothstep(ahead, 220, 322));
      const side = lamp.row ?? (x * roadForward.z < z * roadForward.x ? 1 : 0);
      const row = quayRows[side]!;
      row.x += w * x / r; row.y += w * z / r; row.z += w;
    }
    for (const row of quayRows) {
      const length = Math.hypot(row.x, row.y);
      if (length <= .001) continue;
      const spread = 1 - length / row.z;
      row.x /= length; row.y /= length;
      row.z = THREE.MathUtils.smoothstep(row.z, .2, 5) * (1 - THREE.MathUtils.smoothstep(spread, .0004, .004));
    }
  }
  const reach = asphaltUniforms.soraArcadeNight.value || asphaltUniforms.soraWetStreet.value ? 150 : 100;
  for (const { lens } of lamps) {
    const x = lens.x - eye.x, z = lens.z - eye.z;
    if (x * roadForward.x + z * roadForward.z < 1) continue;
    const distance = Math.sqrt(x * x + z * z);
    if (distance >= reach) continue;
    soraLampDirections.value[soraLampCount.value++]!.set(x / distance, z / distance, lens.y - eye.y, 1 / distance);
    if (soraLampCount.value === ROAD_LAMPS) break;
  }
  // On the wide avenues and quays a shop's image falls inside
  // the lane while the fixture is still outside the local spotlight pool.
  // Use the visible shop anchors, fading the last slot into its successor.
  if ((asphaltUniforms.soraTokyo.value || asphaltUniforms.soraQuay.value || kyoto || onsenRoad) && windows?.length && wetEased > .6) {
    // A village can end on one side before it does on the other. Let the last
    // shop fall behind the camera before the plain mountain finish takes over.
    if (onsenRoad) {
      let nearest = 82 * 82;
      for (const shop of windows) nearest = Math.min(nearest, eye.distanceToSquared(shop.position));
      asphaltUniforms.soraOnsen.value = (1 - THREE.MathUtils.smoothstep(Math.sqrt(nearest), 22, 63))
        * THREE.MathUtils.smoothstep(wetEased, .6, .85);
    }
    const count = reflectedWindows(windows, eye);
    for (let i = 0; i < count; i++) {
      const shop = windows[windowSlots[i]!]!;
      const x = shop.position.x - eye.x, z = shop.position.z - eye.z;
      const ahead = x * roadForward.x + z * roadForward.z;
      if (ahead <= 3) continue;
      const range = Math.hypot(x, z), slot = soraShopCount.value++;
      soraShopDirections.value[slot]!.set(x / range, z / range, shop.position.y - eye.y, 1 / range);
      if (onsenRoad) {
        // Use the fixture's outward axis to locate the lower paper lamp
        // under the eave. Reproject the two sources independently, even
        // as the camera passes the entrance or looks across the street.
        const nx = shop.target.x - shop.position.x, nz = shop.target.z - shop.position.z;
        const length = Math.max(.001, Math.hypot(nx, nz));
        const lx = x + (.78 * nx - 1.07 * nz) / length;
        const lz = z + (.78 * nz + 1.07 * nx) / length;
        const distance = Math.hypot(lx, lz);
        asphaltUniforms.soraLanternDirections.value[slot]!.set(lx / distance, lz / distance,
          shop.position.y - eye.y - .37, 1 / distance);
      }
      const level = onsenRoad ? .48 * asphaltUniforms.soraOnsen.value : asphaltUniforms.soraQuay.value ? .48 : kyoto ? .26 : .32;
      tradeLightColour(shop.hue, windowAmber, soraShopScatter.value[slot]!).multiplyScalar(
        level * gain * windowWeights[i]! * THREE.MathUtils.smoothstep(ahead, 3, 17));
    }
    return;
  }
  for (const shop of shops) {
    if (!shop.visible || shop.intensity <= 0) continue;
    const x = shop.position.x - eye.x, z = shop.position.z - eye.z;
    const ahead = x * roadForward.x + z * roadForward.z;
    if (ahead < 1) continue;
    const distance = Math.sqrt(x * x + z * z);
    if (distance >= 32) continue;
    const slot = soraShopCount.value++;
    soraShopDirections.value[slot]!.set(x / distance, z / distance, shop.position.y - eye.y, 1 / distance);
    soraShopScatter.value[slot]!.copy(shop.color).multiplyScalar(shop.intensity * gain *
      THREE.MathUtils.smoothstep(ahead, 1, 10) * (1 - THREE.MathUtils.smoothstep(distance, 16, 32)) / 540);
    if (soraShopCount.value === ROAD_SHOPS) break;
  }
}

/** Per frame: the game's road wetness (0-1), the rain falling (0-1) and the clock (s). */
export function updateRealGround(wetness: number, rain: number, time: number): void {
  const o = realRoadOptions();
  const clamp = (v: number) => Number.isFinite(v) ? THREE.MathUtils.clamp(v, 0, 1) : 0;
  // The rain falling in the picture, when LIGHT publishes one (real/light-state.ts `rain`: Tokyo's night chapter rains
  // in the real picture even when the race's weather is dry). It is set after the world's update, so this is the last
  // frame's (LIGHT smooths it). Where rain is falling at all (streaks in the picture) the road is soaked: a road under
  // rain is never patchy, whatever the hour's dry-out (the dawn arc lowers the game's wetness toward .2).
  const pictured = (realLight() as { rain?: unknown }).rain;
  const falling = Math.max(clamp(rain), typeof pictured === 'number' ? clamp(pictured) : 0);
  const wet = clamp(Math.max(clamp(wetness), THREE.MathUtils.smoothstep(falling, .02, .3)) + o.wetBias);
  const dt = Number.isFinite(time) && Number.isFinite(wetClock) ? time - wetClock : NaN;
  wetClock = time;
  wetEased = !(dt > 0) || dt > .25 || !(o.wetOnset > 0) || !(wetEased >= 0) ? wet : wetEased + (wet - wetEased) * (1 - Math.exp(-dt / o.wetOnset));
  realGroundUniforms.soraRealWet.value = wetEased;
  realGroundUniforms.soraRealRain.value = falling;
  // Wrapped well before float precision suffers; ring cells re-seed per period, so the wrap is invisible.
  realGroundUniforms.soraRealTime.value = Number.isFinite(time) ? time % 4096 : 0;
  // Round 27, fifth pass: by day the sky-glow floor on the paint falls to `dayGlow` of itself, the key's warm bounce
  // lights the road (none at night), and the scan's occlusion eases on a dry road. No allocation.
  const light = realLight() as { night?: unknown; key?: { colour?: THREE.Color; intensity?: unknown } };
  const night = typeof light.night === 'number' ? clamp(light.night) : 1;
  asphaltUniforms.soraNightGlints.value = clamp(o.nightGlints) * night * THREE.MathUtils.smoothstep(wetEased, .6, .95);
  asphaltUniforms.soraRealPaintGlow.value = Math.max(0, o.paintGlow) * (o.dayGlow + (1 - o.dayGlow) * night);
  const keyGain = typeof light.key?.intensity === 'number' && light.key.colour ? Math.max(0, light.key.intensity) * Math.max(0, o.bounce) * (1 - night) : 0;
  if (keyGain > 0) asphaltUniforms.soraRealBounce.value.set(light.key!.colour!.r, light.key!.colour!.g, light.key!.colour!.b).multiplyScalar(keyGain);
  else asphaltUniforms.soraRealBounce.value.set(0, 0, 0);
  asphaltUniforms.soraRealAoShare.value = Math.max(0, o.dryAo) + (1 - Math.max(0, o.dryAo)) * THREE.MathUtils.smoothstep(realGroundUniforms.soraRealWet.value, .3, .9);
}

/** Chains a decorator onto a material's existing hooks and cache key. */
function chain(material: THREE.Material, key: string,
  hook: (shader: THREE.WebGLProgramParametersWithUniforms) => void): void {
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const baseKey = previousKey === THREE.Material.prototype.customProgramCacheKey
    ? () => previous.toString() : () => previousKey.call(material);
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    hook(shader);
  };
  material.customProgramCacheKey = () => `${baseKey()}:${key}`;
  material.needsUpdate = true;
}

function replace(source: string, anchor: string, text: string, where: 'before' | 'after' | 'replace', what: string): string {
  if (!source.includes(anchor)) throw new Error(`Unsupported ${what} shader layout (${anchor})`);
  return source.replace(anchor, where === 'replace' ? text : where === 'before' ? `${text}\n${anchor}` : `${anchor}\n${text}`);
}

/** The gloss as a false colour (option debugGloss). PIPELINE's decorateRealGloss writes the HDR alpha itself. */
const GLOSS_DEBUG = 'if (soraRealDebugGloss > .5) gl_FragColor.rgb = .04 * vec3(pow(soraRealGroundGloss, 6.), soraRealGroundGloss, .15);';
/** The asphalt's own debug views (option debugGloss 2-6). */
const ASPHALT_DEBUG = /* glsl */ `
if (soraRealDebugGloss > 5.5) gl_FragColor.rgb = .3 * vec3(.5 + 12. * soraRealDebugSlope, 0.);
else if (soraRealDebugGloss > 4.5) gl_FragColor.rgb = reflectedLight.directDiffuse;
else if (soraRealDebugGloss > 3.5) gl_FragColor.rgb = reflectedLight.indirectSpecular;
else if (soraRealDebugGloss > 2.5) gl_FragColor.rgb = reflectedLight.directSpecular;
else if (soraRealDebugGloss > 1.5) gl_FragColor.rgb = .3 * soraRealDebugBands;`;

const ASPHALT_FRAGMENT = /* glsl */ `
uniform highp sampler2D soraRealCrossings;
uniform float soraRealCrossingBuckets;
uniform float soraRealPeriodPaint;
uniform float soraRealCoverSoak;
uniform float soraRealOneWay;
uniform sampler2D soraRealManhole;
uniform sampler2D soraRealGrate;
${PAINT_MOTION_GLSL}
varying vec3 soraRealWorld;
varying vec3 soraRealRoad;
varying vec4 soraRealLanes;
uniform float soraRealFilm;
uniform float soraRealAlbedo;
uniform float soraRealFilmF0;
uniform float soraRealDebugGloss;
float soraRealGroundGloss = 0.;
float soraRealWetCover = 0.;
/** Option debugGloss 2 and 6: the water bands (the soaked film's pockets, standing water, the stone tops) and the slope. */
vec3 soraRealDebugBands = vec3(0.);
vec2 soraRealDebugSlope = vec2(0.);
uniform float soraRealPaintRetro;
uniform float soraRealPaintGlow;
uniform float soraRealDryLift;
uniform float soraRealMountainAge;
uniform float soraRealPaintWear;
uniform float soraRealPaintSoakedBase;
uniform float soraRealPaintSheen;
uniform float soraRealPaintSoakedRough;
uniform vec3 soraRealBounce;
uniform float soraRealAoShare;
uniform float soraRealPaintRetroSoaked;
uniform float soraRealPaintGlowSoaked;
/** The paint here (0-1) and its retro-reflected colour (the paint's, blunted under a film); set before the lights. */
float soraRealPaintMask = 0.;
/** Water above the marking's glass beads, from exposed tips to a continuous mirror. */
float soraPaintWater = 0.;
vec3 soraRealRetro = vec3(0.);
/** The beads' return and the sky-glow floor at this road's wetness (paintRetro … paintRetroSoaked); set before the lights. */
float soraRealRetroGain = 0.;
float soraRealGlowGain = 0.;
uniform sampler2D soraRealFacets;
uniform float soraRealSparkleGain;
uniform float soraRealWetAlbedo;
uniform float soraRealGlintGain;
uniform float soraRealRidgeGlint;
/** The stones' glint here (1 where there is none to add: paint, standing water); scales the lamps' specular. */
float soraRealSparkle = 1.;
/** The tilted stone tops' glints here (0 none): their wide lobe's share of each lamp (soraRealPaintDirect). */
float soraRealGlint = 0.;
/** The share of the pixel under a soaked film's pockets or standing water, and their lobe's width (Beckmann alpha). */
float soraRealFilmLobe = 0.;
float soraRealFilmAlpha = .02;
uniform float soraRealLampMirror;
uniform float soraRoadStrokes, soraRoadPhoto;
uniform float soraRoadSunrise;
uniform float soraRoadBlossom;
uniform vec2 soraMapleBearing;
uniform float soraArcadeNight;
uniform float soraWetStreet;
// x: the dry approach to Sarusawa, y: the two streets at blue hour.
uniform vec2 soraStreetFinish;
uniform float soraIroha;
uniform float soraTokyo;
uniform float soraKyoto;
uniform float soraQuay;
#define soraBoulevard (soraTokyo + soraQuay)
float soraOchre = 0.;
vec2 soraStreetGrain = vec2(0.);
vec4 soraPigment = vec4(0.);
vec2 soraStonePaint = vec2(0.);
vec2 soraRoadWash = vec2(0.);
// Standing water, surface continuity and polish in the wheel paths.
vec3 soraRoadSurface = vec3(0.);
// Sealed crack, sunward lip, shade under the crowns, and sky through the gaps.
vec4 soraSpringPaving = vec4(0.);
${MORNING_VERGE}
uniform vec4 soraLampDirections[${ROAD_LAMPS}];
uniform vec3 soraQuayRows[2];
uniform vec3 soraLampEye;
uniform vec4 soraShopDirections[${ROAD_SHOPS}];
uniform vec4 soraLanternDirections[${ROAD_SHOPS}];
uniform vec3 soraShopScatter[${ROAD_SHOPS}];
uniform int soraShopCount;
uniform int soraLampCount;
uniform vec3 soraLampScatter;
uniform float soraNightGlints;
vec3 soraRealLampGlints = vec3(0.);

// Compare elevation to the actual lens as seen from this patch. Relative
// to the eye, (1 - range / distance) of the horizontal run remains.
// The angular error grows rapidly under the pole, where the reflection ends.
// The second lobe is light scattered by exposed stones, wider in both axes.
vec3 soraRoadReflection(vec4 src, vec2 dir, float eyeTangent, float eyeY, float range,
    vec2 width, float spread) {
  vec2 gap = src.xy - dir;
  // Reject the lights outside the broad lobe before normalising
  // either axis. Most lamps face a different strip of pavement.
  float offset2 = dot(gap, gap);
  vec2 width2 = width * width;
  float run = 1. - range * src.w;
  if (offset2 > 9. * width2.y || run <= 0.) return vec3(0.);
  vec2 side = offset2 / width2;
  float slope = (eyeY + src.z) * src.w / max(run, .001);
  float tilt = eyeTangent - slope;
  float error = tilt / spread;
  vec2 lobes = exp(-side - vec2(1., .22) * error * error);
  // The sloping wet faces reach farther toward the driver than toward
  // the foot of the pole. Keep their image narrow across the lane.
  float tail = 0.;
  if (soraNightGlints > 0.) {
    // The slope distribution collapses as the basin fills. A high lamp
    // in a mirror should project a lens, while thin film retains its tail.
    float drift = tilt / (spread + (tilt > 0. ? .16 : .073) * smoothstep(.018,.12,spread));
    float falloff = 1. / (1. + drift * drift);
    tail = exp(-(3.6 + 3.9 * soraOnsen) * side.y) * falloff * falloff;
  }
  return smoothstep(0., .2, run) * vec3(lobes, tail);
}
uniform float soraRealFilmLobeGain;
uniform float soraRealSheenGain;
uniform float soraRealSheenRough;
uniform float soraRealSheenCap;
/** The share of the pixel under soaked film or standing water (the sheen's). */
float soraRealSheenShare = 0.;
/**
 * The facets' share in a pixel's footprint (uv in facet cells / 512; travel the frame's, in the same units): the one
 * implicit read; moving, its spread about the mean narrows as averaging it over the stones the camera crosses within
 * a frame would (the square root of the stones in the footprint over those along the travel), so a stone is not
 * glinting afresh each frame. Standing, the read exactly. Derivatives taken in uniform flow.
 */
float soraRealFacetShare(vec2 uv, vec2 travel) {
  float share = texture(soraRealFacets, uv).r;
  if (travel == vec2(0.)) return share;
  float stones = max(1., ${FACET_CELLS}. * max(length(dFdx(uv)), length(dFdy(uv)))), crossed = ${FACET_CELLS}. * length(travel);
  return crossed <= stones ? share : mix(${FACET_SHARE.toFixed(2)}, share, sqrt(stones / crossed));
}
`;

/**
 * Every direct light (three's spots, the street pools' lamps and shops) through the material's own response, then the
 * paint's glass beads: light returned toward its source in a lobe about 4 degrees wide, so a lane line ahead lights up
 * in the player's head lamps and toward a lamp behind the camera, and the asphalt beside it does not. The observation
 * angle is the one between the light and the eye seen from the paint. The asphalt's specular from each light takes
 * the stones' sparkle (soraRealSparkle) and their glints (soraRealGlint). Inserted before main, after any earlier wrapper.
 */
const PAINT_RETRO = /* glsl */ `
/** A directional light's (the sun's, the moon's): three hands RE_Direct its very direction uniform, so it compares equal. */
bool soraRealSkyLight(const in vec3 direction) {
#if NUM_DIR_LIGHTS > 0
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) if (directionalLights[i].direction == direction) return true;
#endif
  return false;
}
void soraRealPaintDirect(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal,
    const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material,
    inout ReflectedLight reflectedLight) {
  vec3 specularBefore = reflectedLight.directSpecular;
  // All film (most of a soaked road): the lamp's lobe below replaces GGX whole, so RE_Direct is skipped and only its
  // diffuse is added (as three's, with the same Fresnel share taken off).
  // The sun keeps GGX: a lamp's lens is small and its glare a lie, while a low sun's long glare across a wet road is
  // the picture (it still breaks over the pockets' normals).
  float filmLobe = soraRealSkyLight(directLight.direction) ? 0. : soraRealFilmLobe;
  bool filmOnly = filmLobe >= 1.;
  if (!filmOnly) RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  vec3 specularAdded = reflectedLight.directSpecular - specularBefore;
  // Soaked film and standing water: a lamp's mirror image through a short-tailed lobe (Beckmann) as wide as the lamp's
  // lens and the slopes the pixel does not resolve (soraRealFilmAlpha), in place of GGX, whose long tail laid a
  // smooth glare round every lamp a thousand times over white and hid the pockets' fragments under it.
  if (filmLobe > 0.) {
    vec3 filmHalf = normalize(directLight.direction + geometryViewDir);
    float filmNL = saturate(dot(geometryNormal, directLight.direction)), filmNV = saturate(dot(geometryNormal, geometryViewDir));
    float filmNH = saturate(dot(geometryNormal, filmHalf)), filmA2 = soraRealFilmAlpha * soraRealFilmAlpha, filmH2 = max(filmNH * filmNH, 1e-4);
    float filmD = exp((filmH2 - 1.) / (filmA2 * filmH2)) / (PI * filmA2 * filmH2 * filmH2);
    vec3 filmF = F_Schlick(material.specularColorBlended, material.specularF90, saturate(dot(geometryViewDir, filmHalf)));
    vec3 filmSpecular = filmNL * directLight.color * filmF * (V_GGX_SmithCorrelated(soraRealFilmAlpha, filmNL, filmNV) * filmD);
    if (filmOnly) reflectedLight.directDiffuse += filmNL * directLight.color * BRDF_Lambert(material.diffuseContribution)
      * (1. - F_Schlick(material.specularColor, material.specularF90, saturate(dot(geometryViewDir, filmHalf))));
    // No brighter than the lamp's own lens seen in water (soraRealLampMirror, hue kept): a point light's peak in a
    // near mirror is tens of times the lens LIGHT draws, and its bright core would swallow the fragments around it.
    float filmPeak = max(filmSpecular.r, max(filmSpecular.g, filmSpecular.b));
    if (filmPeak > 0.) filmSpecular *= soraRealLampMirror * (1. - exp(-filmPeak / soraRealLampMirror)) / filmPeak;
    specularAdded = mix(specularAdded, filmSpecular, filmLobe);
  }
  reflectedLight.directSpecular = specularBefore + specularAdded * soraRealSparkle;
  // The glinting stone tops: small mirrors tilted a little at random (a lobe of roughness .2 about the surface, wider
  // than the film's), so a lamp's mirror column breaks into points with a few points about it.
  if (soraRealGlint > 0.) {
    PhysicalMaterial glintFacets = material;
    glintFacets.roughness = .2;
    reflectedLight.directSpecular += soraRealGlint * saturate(dot(geometryNormal, directLight.direction)) * directLight.color
      * BRDF_GGX(directLight.direction, geometryViewDir, geometryNormal, glintFacets);
  }
  if (soraRealPaintMask > 0. && dot(geometryNormal, directLight.direction) > 0.) {
    float observed = 2. * max(1. - dot(directLight.direction, geometryViewDir), 0.);
    reflectedLight.directDiffuse += soraRealRetro * (soraRealRetroGain * exp(-observed / (2. * .07 * .07))) * directLight.color;
  }
}
#undef RE_Direct
#define RE_Direct soraRealPaintDirect
`;

/**
 * The road surface. Needs the road ribbon's UVs (lateral / 6, progress / 6, world.ts) and, for its crossfall and
 * lanes, roadWidth (half width, m) and roadLanes (count, outer and inner lines, lane width in m).
 */
export function decorateRealAsphalt(material: THREE.MeshStandardMaterial, water = new TyreWater()): void {
  realRoadOptions();
  roadFacets();
  chain(material, 'sora-real-asphalt-v3', shader => {
    shareRealGroundUniforms(shader);
    Object.assign(shader.uniforms, asphaltUniforms, debugUniform, crossingUniforms, markUniforms, coverUniforms, roadDecals(), water.uniforms);
    let vertex = shader.vertexShader, fragment = shader.fragmentShader;
    vertex = 'attribute float roadWidth;\nattribute vec4 roadLanes;\nvarying vec4 soraRealLanes;\nvarying vec3 soraRealWorld;\nvarying vec3 soraRealRoad;\n' + vertex;
    vertex = replace(vertex, '#include <uv_vertex>', /* glsl */ `
      // Road space: lateral and progress metres from the ribbon's UVs; the scan at its authored 3 m.
      soraRealRoad = vec3(uv * 6., roadWidth > 0. ? roadWidth : 7.);
      soraRealLanes = roadLanes.x > 0. ? roadLanes : vec4(2., min(3.25, .95 * soraRealRoad.z), 0., min(3.25, .95 * soraRealRoad.z));
      vec2 soraRealScanUv = vec2(uv.x * (6. / 3.2) + .37, uv.y * 2.);
      #ifdef USE_MAP
        vMapUv = soraRealScanUv;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv = soraRealScanUv;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv = soraRealScanUv;
      #endif
      #ifdef USE_METALNESSMAP
        vMetalnessMapUv = soraRealScanUv;
      #endif
      #ifdef USE_AOMAP
        vAoMapUv = soraRealScanUv;
      #endif`, 'after', 'real asphalt');
    vertex = replace(vertex, '#include <project_vertex>', /* glsl */ `
      vec4 soraRealPosition = vec4(transformed, 1.);
      #ifdef USE_BATCHING
        soraRealPosition = batchingMatrix * soraRealPosition;
      #endif
      #ifdef USE_INSTANCING
        soraRealPosition = instanceMatrix * soraRealPosition;
      #endif
      soraRealWorld = (modelMatrix * soraRealPosition).xyz;`, 'after', 'real asphalt');
    fragment = REAL_GROUND_GLSL + TYRE_WATER_GLSL + ASPHALT_FRAGMENT + fragment;
    fragment = replace(fragment, '#include <lights_physical_fragment>', /* glsl */ `
    {
      vec3 sW = soraRealWorld;
      // A pixel's step over the ground, measured from the eye: kilometres from the origin a world position moves in
      // steps of a quarter millimetre, as wide as the pixels of a lens held just above the road.
      vec3 sEyeward = vViewPosition * mat3(viewMatrix), sStepX = -dFdx(sEyeward), sStepY = -dFdy(sEyeward);
      float sFoot = max(length(sStepX), length(sStepY));
      // The footprint as two vectors (a pixel across, a pixel down; world XZ) for the rain rings' own filter.
      vec2 sFx2 = sStepX.xz, sFz2 = sStepY.xz;
      float sHalf = soraRealRoad.z, sAcross = abs(soraRealRoad.x), sAlong = soraRealRoad.y;
      // Match the painted lanes, including the tram reservation on Sanjō. A single
      // unmarked road has one set of wheel tracks centred on the whole road.
      bool sUnmarked = soraRealLanes.x < 1.5;
      float sCount = max(1., floor(soraRealLanes.x * .5 + .5));
      float sLaneEdge = soraRealLanes.y, sMedian = soraRealLanes.z;
      float sPitch = max(.1, soraRealLanes.w);
      float sLane1 = sUnmarked ? 0. : sMedian + .5 * sPitch;
      float sLane2 = sUnmarked ? 0. : .5 * (sLaneEdge + sMedian + (sCount - 1.) * sPitch);
      float sIndex = max(0., floor((sAcross - sMedian) / sPitch));
      float sLane = sIndex >= sCount - 1. ? sLane2 : sLane1 + sPitch * sIndex;
      float sFromLane = abs(sAcross - sLane);
      // Traffic wanders laterally. Each lane has a slightly different
      // pair of polished tyre paths, following the road around bends.
      vec2 sTraffic = soraRGNoiseTex(vec2(sAlong / 9., sLane * sign(soraRealRoad.x)), sFoot / 9.).xw - .5;
      float sTrack = sFromLane - .82 + .21 * sTraffic.x * sign(sAcross - sLane);
      float sTrackWidth = .29 + .12 * sTraffic.y;
      float sRutQ = sTrack / sTrackWidth, sOilQ = sFromLane / .38;
      float sRut = exp(-sRutQ * sRutQ);
      float sOil = exp(-sOilQ * sOilQ) * (.55 + .45 * soraRGNoiseTex(vec2(sAlong / 5.3, sAcross), sFoot).w);
      float sGutter = smoothstep(sHalf - .7, sHalf - .05, sAcross);

      // A second cut of the same scan at a shallow angle. Parallel runs
      // of the long crack otherwise continue for the length of the pass.
      // Use identical coordinates for the binder colour and its finish.
      vec2 sCourse = soraRGNoiseTex(sW.xz / 7.3 + 3.1, sFoot / 7.3).xw;
      vec2 sScanB = mat2(.958,.287,-.287,.958) * soraRealRoad.xy / vec2(2.45,2.3)
                  + vec2(.61,.29) + vec2(.53,.35) * (sCourse.yx - .5);
      float sBlend = .14 + .72 * smoothstep(.23, .77, sCourse.x);
      vec3 sScan = vec3(.1);
      float sScanRough = .77;
      #ifdef USE_MAP
        sScan = mix(sampledDiffuseColor.rgb, texture2D(map, sScanB).rgb, sBlend);
        // The photograph holds one long crack, so every tile repeated it at full black down the whole course. Where the
        // road was relaid the crack is only a faint line under traffic film; it opens in some stretches of old surface.
        if (soraRoadPhoto > .0) {
          float sOldRoad = smoothstep(.56, .74, soraRGNoise(vec2(sAlong / 46. + 9.3, sLane * .21 + sign(soraRealRoad.x))));
          float sInkOf = dot(sScan, vec3(.2126, .7152, .0722)), sFloor = .082 * (1. - .8 * sOldRoad) * soraRoadPhoto;
          sScan *= (sInkOf + .72 * max(sFloor - sInkOf, 0.)) / max(sInkOf, .002);
        }
      #endif
      #ifdef USE_ROUGHNESSMAP
        sScanRough = mix(texelRoughness.g, texture2D(roughnessMap, sScanB).g, sBlend);
      #endif

      // Water: a film where wet, standing water where the ground is low (basins, wheel tracks, the gutter).
      float sWet = soraRealWet * soraRealFilm;
      float sSoaked = smoothstep(.6, .95, sWet);
      float sLevel = soraRealWaterLevel() + .54 * (smoothstep(.45, 1., soraRealWet) - smoothstep(.45, 1., sWet));
      float sLowRest = .14 * sRut + .42 * sGutter - .1 * (1. - sAcross / max(sHalf, 1.)) + .08 * (.75 - sScanRough);
      // The same stones show through the wet binder and the worn road paint.
      // Let the shorter bands merge as the shutter crosses them.
      vec2 sInkUV = soraRealRoad.xy;
      vec2 sGrain = soraRGNoiseTex(sInkUV / vec2(.033, .026), sFoot / .026).xw;
      vec2 sBreaks = soraRGNoiseTex(sInkUV / vec2(.094, .072) + 4.7, sFoot / .072).xw;
      vec2 sCoarse = soraRGNoiseTex(sInkUV / vec2(.29, .23) + 1.3, sFoot / .23).xw;
      vec2 sWash = soraRGNoiseTex(sInkUV / vec2(.91, 1.16) + .22 * sCoarse, sFoot).xw;
      float sShutter = max(sFoot, length(soraWetSweep()));
      vec2 sRoadDx = dFdx(soraRealRoad.xy), sRoadDy = dFdy(soraRealRoad.xy);
      mat2 sJw = mat2(sFx2, sFz2), sJr = mat2(sRoadDx, sRoadDy);
      float sDet = determinant(sJw);
      mat2 sToRoad = abs(sDet) > 1e-12 ? inverse(sJw) : mat2(0.), sWorldToRoad = sJr * sToRoad;
      // The place along the road is kilometres too; the place across it is a few metres, and exact. Where the road is
      // laid out square (as poseAt does: across is a right angle from along), take both directions from that one.
      vec2 sCrossways = vec2(sRoadDx.x, sRoadDy.x) * sToRoad;
      if (abs(dot(sCrossways, sCrossways) - 1.) < .2) {
        sWorldToRoad = mat2(sCrossways.x, -sCrossways.y, sCrossways.y, sCrossways.x);
        sRoadDx = sWorldToRoad * sFx2; sRoadDy = sWorldToRoad * sFz2;
      }
      vec2 sRoadTravel = sWorldToRoad * soraWetSweep();
      // Water leaves a shallower film in each tread and a broken ridge
      // beside it. Both the street and the late lamps read this gloss.
      vec3 sGeo = normalize((vec4(nonPerturbedNormal, 0.) * viewMatrix).xyz);
      vec4 sWake = vec4(0.);
      vec2 sWakeSlope = vec2(0.);
      if (tyreWaterCount > 0 && sSoaked > 0. && sFoot < .48) {
        vec2 sBanks = mix(sCoarse, sBreaks, .46 * (1. - smoothstep(.026, .19, sShutter)));
        vec3 sReflection = reflect(normalize(sW - cameraPosition), sGeo);
        float sHeld = sSoaked * (1. - smoothstep(.19, .48, sFoot));
        sWake = tyreWater(soraRealRoad.xy, sRoadDx, sRoadDy, sRoadTravel, sBanks, sW, sReflection, sWakeSlope) * sHeld;
        sWakeSlope = transpose(sWorldToRoad) * sWakeSlope * sHeld;
      }
      float sRelief = .12 * (sWash.y - .5) + .17 * (sCoarse.x - .5) * (1. - smoothstep(.12,.43,sShutter))
        + .09 * (sBreaks.y - .5) * (1. - smoothstep(.035,.16,sShutter));
      // Crossfall carries water from the crown towards each gutter. It
      // collects against the uphill wall of a rut and thins over the lip
      // on the far side. The signed slope peaks at 1/sqrt(2) rut widths.
      float sBankSlope = 2.33 * sRutQ * sRut * sign(sAcross - sLane) * soraRGKeep(sFoot, .92);
      float sDrain = sRelief + .029 * sBankSlope + .052 * max(sBankSlope, 0.);
      // A shallow rut can only hold water up to its lower lip. Deeper
      // depressions belong to the ground's basin field below.
      sLowRest -= max(-.032, sDrain) * sSoaked;
      // The waterline winds around individual chips at the shallow edge.
      // Reuse the grain that breaks through the paint. At speed the
      // smallest chips merge first, leaving the larger depressions.
      float sBed = .085 * (sGrain.x - .5) * (1. - smoothstep(.014, .084, sShutter))
        + .061 * (sBreaks.x - .5) * (1. - smoothstep(.043, .18, sShutter));
      float sPool = 0., sBasin = .5, sWaterline = -1.;
      // The same sampled depression controls standing water, thinning
      // film and light scatter, even where water cannot collect.
      if (sWet >= .01 && (sLowRest + .62 > sLevel || sWet > .6)) {
        sBasin = soraRealBasin(sW.xz, sFoot);
        float sLow = .62 * sBasin + sLowRest - sSoaked * sBed + .085 * sWake.y - .24 * sWake.x;
        // Runoff backs up in the lee of a depression on nearly level
        // ground. A steep bank drains before it can form a still mirror.
        // Keep a continuous sheet across the low spots between the ruts,
        // broken by the very same raised stones as the shallower film.
        float sDrainage = smoothstep(.0004, .0064, dot(sGeo.xz,sGeo.xz));
        float sHollow = smoothstep(.36,.68,sBasin + .2 * (sWash.x - .5));
        float sHead = (.094 + .072 * sCourse.y) * sHollow;
        sLow += sSoaked * mix(sHead, -.066, sDrainage) * (1. - sWake.x) * min(1.,soraRealPuddleGain);
        sWaterline = sLow - sLevel;
        float sBank = .014 + .065 * min(sFoot, 1.);
        // Gravel just below the waterline still scatters a lamp. Fade the
        // reflection into clear water over the submerged shoulder as well.
        sPool = smoothstep(sLevel - sBank, sLevel + sBank + .072 * sSoaked, sLow) * (1. - .72 * sWake.x);
      }
      float sSheet = soraFilmContinuity(sBasin);
      // A damp road dries in patches: each place is either filmed or bare aggregate (two looks, not one averaged
      // roughness), the filmed share rising with the wetness (none to .45, a sixth at .6, three quarters at .7, all from
      // .85: a damp night road keeps a few wet patches, not a mirror); the patch edges are filtered to the pixel.
      // (A soaked road films everywhere whatever the noise, 0-1: no fetch then.)
      float sEdge = .04 + .5 * sFoot / 3.1, sLift = 1.4 * smoothstep(.4, .95, sWet) - 1.15;
      float sFilm = (sLift >= sEdge ? 1. : smoothstep(-sEdge, sEdge, soraRGNoiseTex(sW.xz / 3.1 + 9.2, sFoot / 3.1).w + sLift)) * step(.01, sWet);
      // Aggregate tops break through a thin film; a soaked road covers them.
      float sPeak = smoothstep(.62, .95, sScanRough);
      float sCover = sFilm * (1. - .45 * sPeak * (1. - smoothstep(.75, 1., sWet)));
      sCover = max(sCover, sPool);
      soraRealWetCover = sCover;

      // Rain rings on the standing water (faint on the film); unresolved rings become roughness. The slope they and the
      // undulations give is taken from the final gloss below (soraRealWaterSlope), as PIPELINE's reflections take it.
      vec3 sRings = vec3(0.);
      // The displaced water rides above both puddles and flooded ruts.
      vec2 sSlope = sWakeSlope;
      float sCrest = 0.;
      if (sCover > 0.) sRings = soraRealRipples(sW.xz, sFoot, sFx2, sFz2, sCrest);
      // Road-space relief to world slopes: the screen Jacobians give road metres to world metres (a rotation).
      {
        if (abs(sDet) > 1e-12) {
          mat2 sToWorld = transpose(sWorldToRoad);
          // Wheel-track ruts (6 mm, 0.6 m wide) bend the film's reflections where the lane is worn; the gutter's
          // running water in rain: ripples carried along the kerb.
          float sSide = sign(soraRealRoad.x + 1e-6);
          // h = -6 mm * exp(-((d - .82) / .3)^2), d the distance from the nearest lane centre.
          float sRutSlope = 2. * sTrack / (sTrackWidth * sTrackWidth) * sRut * .006 * soraRGKeep(sFoot, .6);
          vec2 sRoadSlope = vec2(sRutSlope * sSide * sign(sAcross - sLane), 0.);
          float sFlowKeep = soraRGKeep(sFoot, .08) * sGutter * soraRealRain;
          if (sFlowKeep > 0.) {
            vec2 sFlowAt = vec2(soraRealRoad.x * 9., (sAlong - soraRealTime * .9) * 3.5);
            sRoadSlope += soraRGNoiseMoving(sFlowAt, sFoot * 9., vec2(0., length(soraRGTravel()) * 3.5)).yz * vec2(9., 3.5) * .0016 * sFlowKeep;
          }
          // Under standing water the surface is the water's: the rut no longer tilts it.
          sSlope += sToWorld * sRoadSlope * (1. - sPool);
        }
      }

      // Dry, compacted wheel paths are smoother and less porous.
      float sDry = clamp(.56 + .38 * sScanRough - .13 * sRut + .08 * sTraffic.y, .48, .98);
      // The soaked film is a mosaic of water pockets between the aggregate's tops (road-glsl.ts soraRealPockets): each
      // pocket a near mirror with its own tilt, the tops between them rough wet stone (close up only).
      float sPocketLost = 0.;
      vec3 sPockets = sSoaked > 0. ? soraRealPockets(sW.xz, sFoot, soraRGTravel(), sPocketLost) : vec3(0.);
      float sTops = sPockets.z * sSoaked * (1. - sPool);
      // Shallow water follows the exposed texture. The deepest film
      // enters the reflection pass's soaked band (.895 gloss), leaving
      // the standing-water band (.97) for actual pooled water.
      // The aggregate breaks through at the crests. Use the scan at road
      // scale for the reflection footprint as well as for its diffuse pigment.
      float sCrestStone = smoothstep(.094,.175,dot(sScan,vec3(.2126,.7152,.0722)));
      // Drainage exposes islands of rough stone above the film. A puddle
      // drowns them again, leaving its own smooth surface and rain rings.
      float sScour = sSoaked * smoothstep(.015, .103, sDrain + .026 * sPeak + .018 * sCrestStone - .033 * sRut);
      float sDepth = clamp(.74 * sSheet + .21 * sRut + .17 * (1. - sPeak) - .32 * sCrestStone - .2 * sScour, 0., 1.);
      // Preserve a level interface on unbroken water. The tyre wake can
      // push it right out of the clear band at gloss .975.
      float sPoolRough = .012 + .012 * sRings.z + .054 * sWake.z;

      // Albedo: the scan near-black when wet (porous asphalt), oil drip lines in the lanes, lighter tyre tracks. Bare
      // aggregate on a damp road is darker too (water held in its pores), without the film's shine.
      vec3 sAlbedo = sScan * soraRealAlbedo * vec3(.97, .98, 1.02);
      sAlbedo *= (1. - .22 * sOil) * (1. + .3 * sRut * (1. - sCover)) * mix(1., .72, smoothstep(.05, .5, sWet) * (1. - sCover));
      // The stone tops between the pockets stand out of the water: wet grey stone against the black-filled voids.
      sAlbedo *= 1. + 1.4 * sTops;
      sDry = mix(sDry, .8 + .1 * sScanRough, smoothstep(.05, .5, sWet) * .5);
      // The kerb's strip, where no tyre sweeps: road dust and sand blown pale over the outer metre (in drifts along the
      // road), and the last 25 cm stained dark where the rain runs off. The edge line lies in it, dusted over.
      float sDust = smoothstep(sHalf - 1.3, sHalf - .5, sAcross) * smoothstep(.2, .7, soraRGNoiseTex(vec2(sAlong / 6.1, sAcross / 1.7) + 4.4, sFoot / 1.7).y);
      float sStain = smoothstep(sHalf - .25, sHalf - .05, sAcross);
      float sDry0 = 1. - smoothstep(.05, .4, sWet);
      sAlbedo = mix(sAlbedo, sAlbedo * vec3(1.45, 1.38, 1.22) + vec3(.02, .018, .013), sDust * sDry0) * (1. - .4 * sStain);
      sDry = mix(sDry, .95, .5 * sDust * sDry0);

      // Markings: raised, worn thermoplastic in road space, box-filtered over the pixel (no shimmer, no z-fight).
      float sFx = max(fwidth(sAcross), 1e-4), sFy = max(fwidth(sAlong), 1e-4);

      // Repairs: in some 31 m stretches a patch of newer, darker asphalt over part of a lane, its cut edges sealed
      // with tar; in some 47 m stretches a crack sealed with tar wandering along a lane. Tar is near-black and smooth.
      float sTar = 0., sPatch = 0.;
      float sPatchCell = floor(sAlong / 31.), sPatchH = soraRGHash(vec2(sPatchCell, 21.7));
      if (sPatchH < .45) {
        float sPLane = (soraRGHash(vec2(sPatchCell, 4.9)) < .5 ? -1. : 1.) * (soraRGHash(vec2(sPatchCell, 6.1)) < .5 ? sLane1 : sLane2);
        float sPW = .7 + .9 * soraRGHash(vec2(sPatchCell, 2.3)), sPL = 1.6 + 6. * soraRGHash(vec2(sPatchCell, 8.3));
        float sP0 = sPatchCell * 31. + 2. + (27. - sPL) * soraRGHash(vec2(sPatchCell, 9.7));
        float sPx = soraRealRoad.x - sPLane;
        sPatch = soraRealBand(sPx, -sPW, sPW, sFx) * soraRealBand(sAlong, sP0, sP0 + sPL, sFy);
        float sRimX = (soraRealBand(sPx, -sPW - .04, -sPW + .02, sFx) + soraRealBand(sPx, sPW - .02, sPW + .04, sFx))
          * soraRealBand(sAlong, sP0 - .04, sP0 + sPL + .04, sFy);
        float sRimY = (soraRealBand(sAlong, sP0 - .04, sP0 + .02, sFy) + soraRealBand(sAlong, sP0 + sPL - .02, sP0 + sPL + .04, sFy))
          * soraRealBand(sPx, -sPW - .04, sPW + .04, sFx);
        sTar = max(sRimX, sRimY) * .8;
      }
      float sSnakeCell = floor(sAlong / 47.), sSnakeH = soraRGHash(vec2(sSnakeCell, 33.1));
      if (sSnakeH < .5) {
        float sBase = (soraRGHash(vec2(sSnakeCell, 2.9)) < .5 ? -1. : 1.) * mix(sLane1 - 1., sLane2 + .9, soraRGHash(vec2(sSnakeCell, 5.3)));
        float sFrom = sSnakeCell * 47. + 2. + 15. * fract(sSnakeH * 13.), sLen = 8. + 22. * fract(sSnakeH * 29.);
        // The line's lean widens its filter (a bound on the wander's slope along the road).
        float sSnakeF = sFx + .5 * sFy;
        if (abs(soraRealRoad.x - sBase) < .55 + sSnakeF && sAlong > sFrom - sFy && sAlong < sFrom + sLen + sFy) {
          float sWander = (soraRGNoise(vec2(sAlong / 2.7, sSnakeCell)) - .5) * .8 + (soraRGNoise(vec2(sAlong / .5, sSnakeCell + 4.)) - .5) * .1;
          float sHalfW = .012 + .012 * soraRGNoise(vec2(sAlong / 1.3, 7.));
          float sX = soraRealRoad.x - sBase - sWander;
          sTar = max(sTar, soraRealBand(sX, -sHalfW, sHalfW, sSnakeF) * soraRealBand(sAlong, sFrom, sFrom + sLen, sFy));
        }
      }
      // Most patches are fresh and darker; some old ones have weathered paler than the road round them.
      bool sFreshPatch = fract(sPatchH * 17.) < .7;
      float sRepair = sPatch * (sFreshPatch ? .26 : -.21);
      sAlbedo *= mix(1., sFreshPatch ? .66 : 1.2, sPatch);
      sDry = mix(sDry, .7 + .15 * sScanRough, sPatch);
      sAlbedo = mix(sAlbedo, vec3(.03, .03, .032), sTar);
      sDry = mix(sDry, .38, sTar);
      // Round 27, fourth pass (periodPaint): the crown between the two directions' inner wheel tracks worn pale (in
      // drifts), and in some 19 m stretches a square utility patch (a backfilled trench, 1-1.6 m) with tar-sealed seams.
      if (soraRealPeriodPaint > .5) {
        float sCrown = (1. - smoothstep(.12 * sHalf, .38 * sHalf, sAcross)) * (1. - soraRealOneWay);
        sAlbedo *= 1. + .22 * sCrown * sDry0 * (.5 + .5 * soraRGNoiseTex(vec2(sAlong / 9.7, sAcross / 2.1) + 1.7, sFoot / 2.1).z);
        float sUCell = floor(sAlong / 19.), sUH = soraRGHash(vec2(sUCell, 41.3));
        if (sUH < .3) {
          float sUS = .5 + .3 * soraRGHash(vec2(sUCell, 3.7));
          float sUx = soraRealRoad.x - (soraRGHash(vec2(sUCell, 5.9)) * 2. - 1.) * max(sHalf - .6 - sUS, 0.);
          float sUy = sAlong - (sUCell * 19. + 2. + 15. * soraRGHash(vec2(sUCell, 7.1)));
          float sU = soraRealBand(sUx, -sUS, sUS, sFx) * soraRealBand(sUy, -sUS, sUS, sFy);
          float sURim = .85 * max(soraRealBand(abs(sUx), sUS - .02, sUS + .03, sFx) * soraRealBand(sUy, -sUS - .03, sUS + .03, sFy),
            soraRealBand(abs(sUy), sUS - .02, sUS + .03, sFy) * soraRealBand(sUx, -sUS - .03, sUS + .03, sFx));
          bool sFreshCut = fract(sUH * 23.) < .5;
          sRepair = mix(sRepair, sFreshCut ? .19 : -.24, sU);
          sAlbedo *= mix(1., sFreshCut ? .7 : 1.22, sU);
          sDry = mix(sDry, .72 + .12 * sScanRough, sU);
          sAlbedo = mix(sAlbedo, vec3(.03, .03, .032), sURim);
          sDry = mix(sDry, .38, sURim);
          sTar = max(sTar, sURim);
        }
      }
      // On the city streets, smooth patches of compressed binder carry
      // a continuous reflection between islands of coarse chip. Reuse
      // the metre-scale wash and its broken edges from the worn paint.
      // As they blur into one pixel, keep the original average film.
      float sGlaze = clamp(soraArcadeNight + soraWetStreet, 0., 1.) * sSoaked * (1. - sPool);
      if (sGlaze > 0.) {
        float sCompaction = .72 * (sWash.x - .5) - sDrain
          + .28 * (sCoarse.y - .5) * (1. - smoothstep(.12, .43, sShutter));
        float sContrast = .27 * (1. - .62 * sRut) * (1. - smoothstep(.31, .94, sShutter));
        float sVariation = sContrast * (2. * smoothstep(-.19, .19, sCompaction) - 1.);
        // A new patch sheds less of its film than the open texture of
        // an old one. The sealed perimeter catches a thin, sharp streak.
        float sFill = mix(sVariation + sRepair, .96 - sDepth, sTar);
        sDepth = clamp(sDepth + sGlaze * sFill, 0., 1.);
        sScour *= 1. - sGlaze * sTar;
      }
      sDepth = clamp(sDepth * (1. - .86 * sWake.x) + .32 * sWake.y, 0., 1.);
      sScour = max(sScour, sWake.x * (.57 + .43 * sPeak));
      float sFilmRough = mix(.25 + .2 * sScanRough,
        mix(mix(.235, .058, sDepth) + .14 * sScour, .36, sTops), sSoaked);
      // Integrate the moving paint before evaluating its colour, gloss
      // and retroreflection. The same edges then appear in the lamp pass.
      vec2 sPixel = vec2(sFx, sFy);
      vec2 sExposure = sRoadTravel * sSoaked;
      vec2 sInkFoot = soraPaintFootprint(sPixel, sExposure);
      sFx = sInkFoot.x;
      sFy = sInkFoot.y;
      float sEdgeLine = sUnmarked ? 0. : soraRealBand(sAcross, sLaneEdge - .075, sLaneEdge + .075, sFx) * (1. - .5 * sDust * sDry0);
      // Only the nearest lane boundary can cover the pixel. The uphill road
      // has one white divider at zero, a two-way pair has no white divider.
      float sBoundary = clamp(floor((sAcross - sMedian) / sPitch + .5), 1., max(1., sCount - 1.));
      float sDividerAt = mix(sMedian + sBoundary * sPitch, 0., soraRealOneWay);
      float sDivider = sCount > 1.5 || soraRealOneWay > .5
        ? soraRealBand(sAcross, sDividerAt - .075, sDividerAt + .075, sFx) * soraRealDash(sAlong / 10., sFy / 10.) : 0.;
      float sCentre = soraRealBand(sAcross, .07, .19, sFx) * (1. - soraRealOneWay);
      // Crossings: ladder bars along the traffic (.45 m every .9 m), rails across their ends, stop lines either side.
      float sZebra = 0., sClear = 0.;
      int sBucket = int(floor(sAlong / 16.));
      if (sBucket >= 0 && float(sBucket) < soraRealCrossingBuckets) {
        float sRel = sAlong - texelFetch(soraRealCrossings, ivec2(sBucket, 0), 0).r;
        if (sRel > -2.6 && sRel < 6.6) {
          float sBars = soraShutterBand(sRel, 0., 4., sPixel.y, sExposure.y)
            * soraRealDash((soraRealRoad.x + sHalf - .3) / .9, sFx / .9)
            * soraRealBand(soraRealRoad.x, .3 - sHalf, sHalf - .3, sFx);
          float sAcrossAll = soraRealBand(soraRealRoad.x, .02 - sHalf, sHalf - .02, sFx);
          float sRails = (soraShutterBand(sRel, -.2, 0., sPixel.y, sExposure.y)
                        + soraShutterBand(sRel, 4., 4.2, sPixel.y, sExposure.y)) * sAcrossAll;
          float sStop = (soraShutterBand(sRel, -2.2, -1.75, sPixel.y, sExposure.y)
                       + soraShutterBand(sRel, 5.75, 6.2, sPixel.y, sExposure.y)) * sAcrossAll;
          sZebra = clamp(sBars + sRails + sStop, 0., 1.);
          sClear = soraShutterBand(sRel, -1.75, 5.75, sPixel.y, sExposure.y);
        }
      }
      sDivider *= 1. - sClear; sCentre *= 1. - sClear;
      // Diamond marks (横断歩道あり): a lane-wide rhombus outline in each approaching lane, 30 and 50 m before it.
      if (sBucket >= 0 && float(sBucket) < soraRealCrossingBuckets) {
        float sDP = texelFetch(soraRealCrossings, ivec2(sBucket, 1), 0).r;
        // Traffic keeps left: lateral > 0 runs toward +progress.
        float sBefore = soraRealOneWay > .5 || soraRealRoad.x > 0. ? sDP - sAlong : sAlong - (sDP + 4.);
        float sV = sBefore - (sBefore < ${(CROSSING_DIAMONDS[0] + CROSSING_DIAMONDS[1]) / 2}. ? ${CROSSING_DIAMONDS[0]}. : ${CROSSING_DIAMONDS[1]}.);
        float sU = sAcross - sLane;
        vec2 sAB = vec2(${DIAMOND_HALF[0]}, ${DIAMOND_HALF[1]});
        if (abs(sV) < sAB.y + .3 && abs(sU) < sAB.x + .3) {
          // Signed distance to the rhombus' sides (metres), its pixel footprint along their normal.
          vec2 sNrm = normalize(vec2(1. / sAB.x, 1. / sAB.y));
          float sD = (abs(sU) / sAB.x + abs(sV) / sAB.y - 1.) / length(vec2(1. / sAB.x, 1. / sAB.y));
          float sDF = dot(sNrm, sPixel);
          vec2 sSign = vec2(sign(soraRealRoad.x), (soraRealOneWay > .5 || soraRealRoad.x > 0. ? -1. : 1.));
          float sDiagonal = dot(sExposure * sSign, sign(vec2(sU, sV)) * sNrm);
          sDivider = max(sDivider, soraShutterBand(sD, -.2, 0., sDF, sDiagonal));
        }
      }
      // Round 27, fourth pass (road-marks.ts): the course's period paint. Row 2 of the marks texture is the zone (the
      // centre line's variant, the shopping sides' yellow edge, cat's-eyes, the sides with gutter lids); rows 0 and 1
      // the left and right sides' lettering (止まれ and its stop bar, the speed numerals, バス in its bus-stop box).
      // Texture gradients from here on are taken outside the branches (implicit ones are undefined in divergent flow).
      vec4 sZone = vec4(0.);
      float sWords = 0., sClearSide = 0., sJointP = -1e6;
      if (soraRealPeriodPaint > .5 && sBucket >= 0 && float(sBucket) < soraRealCrossingBuckets) {
        sZone = texelFetch(soraRealCrossings, ivec2(sBucket, 4), 0);
        sJointP = texelFetch(soraRealCrossings, ivec2(sBucket, 2), 0).a - 1.;
        vec4 sMark = texelFetch(soraRealCrossings, ivec2(sBucket, soraRealRoad.x > 0. ? 2 : 3), 0);
        if (!sUnmarked && sMark.y > .5) {
          int sWord = int(sMark.y + .5) - 1;
          float sTravel = sMark.z, sT = sTravel * (sAlong - sMark.x);
          // Keep the lettering inside the same lanes as the wheel tracks.
          float sInner = sMedian + mix(.25, .14, soraRealOneWay), sOuter = sLaneEdge - .12;
          float sBoxIn = max(sInner + .3, sOuter - 2.5);
          float sCx = sLane, sWd = min(sPitch - .5, 1.7), sLen = ${WORD_LENGTH[1]}., sT0 = 0.;
          if (sWord == ${WORD.stop}) { sCx = .5 * (sInner + sOuter); sWd = min(sOuter - sInner - .4, 3.2); sLen = ${WORD_LENGTH[0]}; }
          else if (sWord == ${WORD.bus}) { sCx = .5 * (sBoxIn + sOuter); sWd = min(sOuter - sBoxIn - .5, 1.7); sLen = ${WORD_LENGTH[3]}; sT0 = 3.; }
          // The reader's left is the kerb's side, except on the right of a one-way road (its traffic runs the other way).
          float sToLeft = sTravel * sign(soraRealRoad.x);
          vec2 sUV = vec2(.5 + sToLeft * (sCx - sAcross) / sWd, (sT - sT0) / sLen);
          if (all(greaterThanEqual(sUV, vec2(0.))) && all(lessThanEqual(sUV, vec2(1.)))) {
            // The atlas cell (four words stacked, the first at the top) and its gradients.
            float sDu = -sToLeft * sign(soraRealRoad.x) / sWd, sDv = .25 * sTravel / sLen;
            vec2 sGDx = vec2(sDu * sRoadDx.x, sDv * sRoadDx.y), sGDy = vec2(sDu * sRoadDy.x, sDv * sRoadDy.y);
            vec2 sCell = vec2(sUV.x, (${ROAD_WORDS.length - 1}. - float(sWord) + sUV.y) * .25);
            float sInk = textureGrad(soraRealFacets, sCell, sGDx, sGDy).g;
            // Worn: thinned where the wheels run (the lettering spans the tracks) and flaked in patches.
            float sFlake = smoothstep(.45, .75, soraRGNoise(vec2(sAlong * 2.3, sAcross * 2.9) + fract(sMark.x * .01) * 50.));
            sInk *= (1. - .5 * sRut) * (1. - .55 * sFlake);
            // Partly re-painted: under some, the old coat's ghost a hand's breadth off the new.
            if (fract(sMark.x * .1373) < .45) sInk = max(sInk, .4 * textureGrad(soraRealFacets, sCell + vec2(.06, -.02), sGDx, sGDy).g);
            sWords = sInk;
          }
          if (sWord == ${WORD.stop}) {
            sWords = max(sWords, soraShutterBand(sT, sLen + ${STOP_BAR.gap}, sLen + ${STOP_BAR.gap + STOP_BAR.width}, sPixel.y, sExposure.y)
              * soraRealBand(sAcross, sInner - .1, sOuter + .1, sFx));
            sClearSide = soraRealBand(sT, -.5, sLen + 1.8, sFy);
          } else if (sWord == ${WORD.bus}) {
            float sBox = soraRealBand(sT, ${BUS_BOX.from}., ${BUS_BOX.to}., sFy) * soraRealBand(sAcross, sBoxIn, sOuter + .1, sFx);
            float sHole = soraRealBand(sT, ${BUS_BOX.from + .15}, ${BUS_BOX.to - .15}, sFy) * soraRealBand(sAcross, sBoxIn + .15, sOuter - .05, sFx);
            sWords = max(sWords, sBox - sHole);
            sClearSide = soraRealBand(sT, ${BUS_BOX.from}., ${BUS_BOX.to}., sFy);
          }
        }
      }
      sDivider *= 1. - sClearSide;
      // The centre line's variants (two-way roads): 0 the double yellow, 1 one yellow line, 2 and 3 yellow on one side
      // with a white dashed line on the other (the white side may pass), 4 a white dashed line (passing allowed).
      int sCentreKind = int(sZone.x + .5);
      float sWhiteCentre = 0.;
      if (sCentreKind != 0) {
        float sC1 = soraRealBand(soraRealRoad.x, -.075, .075, sFx), sCD = soraRealDash(sAlong / 10., sFy / 10.);
        float sYl = soraRealBand(soraRealRoad.x, .07, .19, sFx), sYr = soraRealBand(soraRealRoad.x, -.19, -.07, sFx);
        float sKeep = (1. - soraRealOneWay) * (1. - sClear);
        sCentre = (sCentreKind == 1 ? sC1 : sCentreKind == 2 ? sYr : sCentreKind == 3 ? sYl : 0.) * sKeep;
        sWhiteCentre = (sCentreKind == 2 ? sYl : sCentreKind == 3 ? sYr : sCentreKind == 4 ? sC1 : 0.) * sCD * sKeep;
      }
      if (sMedian > .05) {
        sCentre = soraRealBand(sAcross, sMedian - .075, sMedian + .075, sFx) * (1. - sClear);
        sWhiteCentre = 0.;
      }
      if (sUnmarked) { sCentre = 0.; sWhiteCentre = 0.; sDivider = 0.; }
      // Only fit lids where there is room outside the running lane.
      bool sLidded = sLaneEdge <= sHalf - .52 && (int(sZone.w + .5) & (soraRealRoad.x > 0. ? 1 : 2)) != 0;
      // The shopping streets' no-parking edge: a dashed yellow line in place of the white one (and the kerb painted).
      float sYellowEdge = 0.;
      if ((int(sZone.y + .5) & (soraRealRoad.x > 0. ? 1 : 2)) != 0) { sYellowEdge = sEdgeLine * soraRealDash(sAlong / 4. + .25, sFy / 4.); sEdgeLine = 0.; }
      float sPaint = max(max(max(sEdgeLine, sDivider), sZebra), max(sWords, sWhiteCentre)), sYellow = max(sCentre, sYellowEdge);
      sFx = sPixel.x;
      sFy = sPixel.y;
      float sCoverage = max(sPaint, sYellow);
      vec3 sPaintColour = vec3(.62, .61, .58);
      // The wear and tone noise only where there is paint (most of the road has none).
      if (sCoverage > 0.) {
        float sWear = smoothstep(.45, .85, .55 * soraRGNoise(vec2(sAlong * 1.3, sAcross * 6.)) + .35 * sRut + .3 * sPeak);
        // Round 27: a third of the 57 m stretches re-painted from a point on (the new coat crisp, little worn), and the
        // paint cracked with the asphalt under it: the scan's own cracks show through, and close up a fine net.
        if (soraRealPeriodPaint > .5) {
          float sCoat = soraRGHash(vec2(floor(sAlong / 57.), 41.3));
          float sFresh = step(sCoat, .35) * step(57. * (floor(sAlong / 57.) + fract(sCoat * 7.1)), sAlong);
          sWear *= 1. - .7 * sFresh;
          float sNet = (1. - smoothstep(0., .07, abs(soraRGNoise(sW.xz * 2.9) - .5))) * (1. - smoothstep(.006, .02, mix(sFoot, sShutter, sSoaked)));
          float sCrack = max(.8 * sNet, .7 * (1. - smoothstep(.03, .07, dot(sScan, vec3(.3, .55, .15)))));
          // Around an old stripe the binder chips off the stone tops
          // first. Break its coverage on the same aggregate that takes
          // the light, including the reflection visible through a chip.
          float sDist = min(abs(abs(sAcross - sLaneEdge) - .075),
            min(abs(abs(sAcross - sDividerAt) - .075), abs(abs(sAcross - .13) - .06)));
          // Hot-laid paint keeps a clean edge for years. On the photographed courses it chips a centimetre in.
          float sFray = (1. - smoothstep(.003, mix(.037, .013, soraRoadPhoto), sDist)) * (1. - max(sWords, sZebra)) * mix(1., .6, soraRoadPhoto);
          float sChip = smoothstep(.62, .78, dot(vec3(sGrain.x, sBreaks.y, sCoarse.x),
            vec3(.48,.35,.17)) + .21 * sFray + .075 * sWear);
          // Small flakes merge into a worn rim as the shutter crosses
          // the stripe. Keep the lane boundaries intact in the distance.
          float sRim = (.08 + .53 * sFray) * (.31 + .62 * sCoarse.x);
          float sLoss = mix(sChip, sRim, smoothstep(.036, .2, sShutter));
          // Rain darkens the porous gaps in older thermoplastic. Keep
          // renewed stripes, crosswalks and lettering easy to read.
          float sPores = smoothstep(-.025, .081, sRelief + .035 * sCrestStone);
          float sOld = sSoaked * (1. - .78 * sFresh) * (1. - max(sWords, sZebra));
          sLoss = max(sLoss, sOld * (.16 + .61 * sPores));
          sCrack = max(sCrack, .91 * sLoss * (1. - smoothstep(.074, .25, sFoot)));
          sPaint *= 1. - sCrack; sYellow *= 1. - sCrack;
        }
        // A renewed coat on these streets. Leave the existing cracks, worn
        // wheel tracks, gutters, unmarked sections and rail reservations.
        sWear *= 1. - .56 * (soraStreetFinish.x + soraStreetFinish.y + soraIroha + soraBoulevard + soraRoadBlossom) * soraRealPeriodPaint;
        sPaint *= 1. - .75 * sWear; sYellow *= 1. - .6 * sWear;
        sPaintColour = (sPaint >= sYellow ? vec3(.62, .61, .58) : vec3(.55, .36, .085))
          * (.86 + .14 * soraRGNoise(vec2(sAlong * 3.1, sAcross * 9.)));
      }
      float sMarked = max(sPaint, sYellow);
      soraOchre = step(sPaint, sYellow);
      float sPainted = sMarked;
      // Glass beads in the paint (soraRealPaintDirect): its own colour returned toward the lights, a film blunting them.
      soraRealPaintMask = sMarked;
      soraRealRetro = sPaintColour * (sMarked * mix(1., .7, sCover) / .62);
      // A soaked road drowns the beads and lowers the glow's floor: the lines fall in and out of the lamps' light.
      soraRealRetroGain = mix(soraRealPaintRetro, soraRealPaintRetroSoaked, sSoaked);
      soraRealGlowGain = mix(soraRealPaintGlow, soraRealPaintGlowSoaked, sSoaked);
      // Raised thermoplastic parts shallow water. Wear lowers its crown,
      // so a pool climbs over the chipped edges before covering the line.
      // In lighter water, small depressions between the beads still hold
      // a smoother film. Limit the effect to resolved, soaked markings.
      float sSubmerged = 0.;
      if (sMarked > 0. && sSoaked * soraRealPeriodPaint > 0.) {
        // A stripe crossing half the exposure is still full height.
        // Normalise out coverage before measuring the paint worn away.
        float sWear = clamp(1. - sMarked / max(.001, sCoverage) + .42 * sRut, 0., 1.);
        vec2 sCoat = soraPaintFilm(sSoaked * soraRealPeriodPaint, sFoot, sPool, sWaterline,
          sSheet, sBed + sRelief, sWear, sWake.xy);
        sSubmerged = sCoat.x;
        soraPaintWater = sCoat.y;
        // A buried bead loses its retroreflection as the water above it
        // picks up the lamp's image. Keep the colour under the surface.
        soraRealRetro *= 1. - .84 * soraPaintWater;
        soraRealGlowGain *= 1. - .52 * soraPaintWater;
      }
      sPool *= 1. - .85 * sMarked * (1. - sSubmerged);
      // Fifth pass: the dry road's lift (aged, bleached, warmer; more on the old mountain roads), none under a film.
      vec3 sDryLift = soraRealDryLift * (sZone.z > .5 ? soraRealMountainAge : 1.) * mix(vec3(1.), vec3(1.03, 1., .95), clamp((soraRealDryLift - 1.) * 2.5, 0., 1.));
      sAlbedo = mix(sAlbedo * mix(sDryLift, vec3(soraRealWetAlbedo), sCover) * mix(1., .78, sPool),
        sPaintColour * mix(sZone.z > .5 ? soraRealPaintWear : 1., soraRealPaintSoakedBase, sCover), sMarked);
      float sRough = mix(mix(sDry, sFilmRough, sCover), sPoolRough, sPool);
      // Exposed wet paint keeps its own roughness. Only a pool deep
      // enough to overtop the marking can carry a clear mirror across it.
      float sPaintRough = mix(.55, mix(.3, soraRealPeriodPaint > .5 ? soraRealPaintSoakedRough : .3, sSoaked), sCover);
      sPaintRough = mix(sPaintRough, .125, soraPaintWater);
      sRough = mix(sRough, mix(sPaintRough, sPoolRough, sSubmerged), sMarked);
      float sMetal = 0.;
      // Round 27, fourth pass: cat's-eyes on the mountain roads' centre line, every 8 m (cast body, amber glass at each end).
      if (!sUnmarked && sZone.z > .5 && sMedian < .05) {
        float sA = sAlong - 8. * floor(sAlong / 8.) - 4.;
        float sBody = soraRealBand(soraRealRoad.x, -.055, .055, sFx) * soraRealBand(sA, -.075, .075, sFy);
        float sFoot2 = soraRealBand(soraRealRoad.x, -.085, .085, sFx) * soraRealBand(sA, -.11, .11, sFy) - sBody;
        float sGlass = soraRealBand(soraRealRoad.x, -.04, .04, sFx) * (soraRealBand(sA, -.075, -.055, sFy) + soraRealBand(sA, .055, .075, sFy));
        sAlbedo = mix(sAlbedo * (1. - .4 * sFoot2), vec3(.3, .29, .27), sBody);
        sRough = mix(sRough, mix(.45, .2, sCover), sBody);
        sPool *= 1. - sBody - sFoot2;
        sMarked = max(sMarked, sBody);
        soraRealPaintMask = max(soraRealPaintMask * (1. - sBody), sGlass);
        soraRealRetro = mix(soraRealRetro, vec3(1.9, 1.25, .38), sGlass);
      }
      // Gutter lids: 50 cm concrete lids across the 45 cm by the kerb, two lifting slots at each joint, and one lid in
      // eleven of steel grating.
      if (sLidded && sAcross > sHalf - .45 - sFx) {
        float sLx = sAcross - (sHalf - .45), sLa = sAlong / .5, sLid = floor(sLa);
        float sIn = soraRealBand(sLx, 0., .5, sFx);
        float sJ = sAlong - .5 * floor(sLa + .5);
        float sSeam = max(soraRealBand(sJ, -.008, .008, sFy), soraRealBand(sLx, -.01, .012, sFx));
        float sSlot = soraRealBand(sJ, -.022, .022, sFy) * (soraRealBand(sLx, .07, .15, sFx) + soraRealBand(sLx, .3, .38, sFx));
        float sTone = .8 + .35 * soraRGHash(vec2(sLid, 7.3 + sign(soraRealRoad.x))) + .25 * (soraRGNoise(sW.xz * 7.) - .5);
        // Soaked (round 27, seventh pass) as dark as the flags beside the road (REAL_COVERS), under the same film.
        vec3 sLidAlbedo = vec3(.27, .26, .24) * sTone * mix(1., mix(.5, .07, soraRealCoverSoak), sCover) * (1. - .85 * max(sSeam, sSlot));
        // Dry, a lid that has carried forty years of silt is little paler than the road beside it.
        if (soraRoadPhoto > .5) sLidAlbedo *= mix(vec3(.6, .61, .63), vec3(1.), sCover);
        float sLidRough = mix(.88, mix(.22, .11, soraRealCoverSoak), sCover);
        if (soraRGHash(vec2(sLid, 19.1 + sign(soraRealRoad.x))) < .09) {
          vec2 sG = vec2(fract(sLa), sLx / .45);
          vec2 sGDx = vec2(sRoadDx.y / .5, sign(soraRealRoad.x) * sRoadDx.x / .45), sGDy = vec2(sRoadDy.y / .5, sign(soraRealRoad.x) * sRoadDy.x / .45);
          vec3 sTex = textureGrad(soraRealGrate, sG, sGDx, sGDy).rgb;
          float sBar = smoothstep(.07, .2, dot(sTex, vec3(.3, .55, .15)));
          sLidAlbedo = sTex * mix(1., .4, sCover); sLidRough = mix(mix(.9, .5, sBar), mix(.9, .28, sBar), sCover);
          sMetal = mix(sMetal, .55 * sBar, sIn);
        }
        sAlbedo = mix(sAlbedo, sLidAlbedo, sIn);
        sRough = mix(sRough, sLidRough, sIn);
        sPool *= 1. - .7 * sIn;
        sMarked = max(sMarked, sIn);
        soraRealPaintMask *= 1. - sIn; soraRealRetro *= 1. - sIn;
      }
      // Round 27, fourth pass: on the mountain roads grit and soil washed onto the asphalt's last 40 cm in a ragged
      // edge (a soft meeting with the verge); on a bridge, steel finger joints across the road at each end of the deck.
      if (sZone.z > .5) {
        float sVerge = smoothstep(sHalf - .5 + .3 * soraRGNoiseTex(vec2(sAlong / 3.3, sAcross) + 7.7, sFoot / 3.3).x, sHalf + .02, sAcross);
        sAlbedo = mix(sAlbedo, vec3(.12, .095, .065) * mix(1., .45, sCover), .7 * sVerge * (1. - sMarked));
        sRough = mix(sRough, mix(.95, .4, sCover), .7 * sVerge * (1. - sMarked));
        sPool *= 1. - .6 * sVerge;
      }
      if (abs(sAlong - sJointP) < .3 + sFy && sAcross < sHalf + sFx) {
        float sJ = sAlong - sJointP, sPlate = soraRealBand(sJ, -.2, .2, sFy) * soraRealBand(sAcross, 0., sHalf, sFx);
        float sD = soraRealDash(soraRealRoad.x / .1, sFx / .1);
        float sGap = sD * soraRealBand(sJ, .03, .05, sFy) + (1. - sD) * soraRealBand(sJ, -.05, -.03, sFy);
        float sRimJ = soraRealBand(abs(sJ), .185, .2, sFy);
        sAlbedo = mix(sAlbedo, vec3(.27, .26, .25) * (1. - .9 * max(sGap, .7 * sRimJ)) * mix(1., .55, sCover), sPlate);
        sRough = mix(sRough, mix(.5, .2, sCover), sPlate);
        sMetal = mix(sMetal, .75 * (1. - sGap), sPlate);
        sPool *= 1. - sPlate;
        sMarked = max(sMarked, sPlate);
        soraRealPaintMask *= 1. - sPlate; soraRealRetro *= 1. - sPlate;
      }

      // Set into the road: a manhole cover in some 23 m stretches, a drain grate at the kerb every 15 m or so.
      float sCell = floor(sAlong / 23.);
      if (soraRGHash(vec2(sCell, 3.1)) < .42) {
        float sPick = soraRGHash(vec2(sCell, 1.3));
        float sSide = sPick < .5 ? -1. : 1.;
        vec2 sAt = vec2(sSide * (fract(sPick * 2.) < .55 ? sLane1 : sLane2) + (soraRGHash(vec2(sCell, 5.5)) - .5) * .7,
          sCell * 23. + 2. + 19. * soraRGHash(vec2(sCell, 8.7)));
        vec2 sD = vec2(soraRealRoad.x, sAlong) - sAt;
        float sR = length(sD);
        // The rim's footprint along the radius (both screen axes), and the bounds widened by half of it.
        vec2 sRadial = sD / max(sR, 1e-4);
        float sRimF = clamp(abs(dot(sRoadDx, sRadial)) + abs(dot(sRoadDy, sRadial)), 1e-4, .3);
        // Its collar: the 12 cm of asphalt laid round the frame when it was set, newer, finer and darker than the road.
        float sCollar = (1. - smoothstep(.43, .45 + sRimF, sR)) * step(.3, sR);
        if (sCollar > 0.) {
          sAlbedo *= 1. - .3 * sCollar;
          sRough = mix(sRough, sRough * mix(.85, .9, sCover), sCollar);
        }
        if (sR < .318 + .5 * sRimF) {
          vec3 sTex = textureGrad(soraRealManhole, sD / .653 + .5, sRoadDx / .653, sRoadDy / .653).rgb;
          float sIn = 1. - smoothstep(.318 - .5 * sRimF, .318 + .5 * sRimF, sR);
          float sLum = dot(sTex, vec3(.3, .55, .15));
          // Studs and rim polished by tyres; water stands only in the recesses.
          float sRaised = smoothstep(.06, .16, sLum);
          // Wet cast iron goes near black like the asphalt round it (round 26 kept .7 of it: a pale dry disc on a
          // black road); the frame's joint is a dark seam a few millimetres wide, filtered by the pixel.
          float sSeam = 1. - .8 * soraRealBand(sR, .309, .318, sRimF);
          sAlbedo = mix(sAlbedo, sTex * mix(1., .3, sCover) * sSeam, sIn);
          sRough = mix(sRough, mix(mix(.62, .4, sRaised), mix(.12, .3, sRaised), sCover), sIn);
          sMetal = mix(sMetal, .35 * sRaised, sIn);
          sPool *= 1. - sIn;
          // The recesses hold water as the film does (its mirror and pockets); only the studs and rim are dry metal.
          sMarked = max(sMarked, sIn * .6 * sRaised);
          soraRealPaintMask *= 1. - sIn; soraRealRetro *= 1. - sIn;
        }
      }
      float sGrateCell = floor(sAlong / 15.);
      float sGrateSide = soraRealRoad.x < 0. ? -1. : 1.;
      float sGrateHash = soraRGHash(vec2(sGrateCell, 11.7 + sGrateSide));
      if (sGrateHash < .7 && sAcross > sHalf - .52 - .5 * sFx && !sLidded) {
        vec2 sG = vec2((sAlong - (sGrateCell * 15. + 2.5 + 10. * fract(sGrateHash * 7.3))) / .92 + .5,
          (sAcross - (sHalf - .5)) / .46);
        vec2 sGPad = .5 * vec2(sFy / .92, sFx / .46);
        if (all(greaterThan(sG, -sGPad)) && all(lessThan(sG, 1. + sGPad))) {
          vec2 sGDx = vec2(sRoadDx.y / .92, -sign(soraRealRoad.x) * sRoadDx.x / .46), sGDy = vec2(sRoadDy.y / .92, -sign(soraRealRoad.x) * sRoadDy.x / .46);
          vec3 sTex = textureGrad(soraRealGrate, vec2(sG.x, 1. - sG.y), sGDx, sGDy).rgb;
          float sBar = smoothstep(.07, .2, dot(sTex, vec3(.3, .55, .15)));
          float sIn = soraRealBand(sG.x, 0., 1., sFy / .92) * soraRealBand(sG.y, 0., 1., sFx / .46);
          sAlbedo = mix(sAlbedo, sTex * mix(1., .4, sCover), sIn);
          sRough = mix(sRough, mix(mix(.9, .5, sBar), mix(.9, .28, sBar), sCover), sIn);
          sMetal = mix(sMetal, .55 * sBar, sIn);
          sPool *= 1. - sIn;
          sMarked = max(sMarked, sIn);
          soraRealPaintMask *= 1. - sIn; soraRealRetro *= 1. - sIn;
        }
      }

      // Sparkle: the share of glinting stone tops in this pixel's own footprint over its mean (soraRealFacets, mip and
      // anisotropy filtered, world-anchored: stationary, unaliased): pin-point glints and gaps close up, evening out
      // with distance. Where a pixel holds more tops than its mean they glint in the lamps and rough the film's
      // mirror (the gloss below), so a reflection breaks into dashes. Not on paint or standing water.
      // (The options at 0 skip the fetches: uniform branches, so the implicit derivatives hold.)
      float sStones = 1.;
      vec2 sTravel = soraRGTravel() * ${(1 / (FACET_CELLS * FACET_SIZE)).toFixed(6)};
      if (soraRealSparkleGain + soraRealGlintGain > 0.) {
        mat2 sTurn = mat2(.921, .391, -.391, .921);
        sStones = soraRealFacetShare(sTurn * sW.xz * ${(1 / (FACET_CELLS * FACET_SIZE)).toFixed(6)}, sTurn * sTravel) * ${(1 / FACET_SHARE).toFixed(2)};
      }
      float sBare = soraRealSparkleGain * (1. - sPool) * (1. - sMarked);
      soraRealSparkle = mix(1., min(sStones, 4.), sBare);
      // Glints: where a second, coarser draw of the tops (turned 48 degrees, 1.37 times the size) meets the first, 1 in
      // 16 of the close film is a tilted top; only a pixel mostly on one glints (sparse points, not a glitter), and a
      // pixel holding many tops (far off, or moving) averages to none. The rain rings' ridges glint alike, on the film
      // and on standing water (their share of the pixel, sCrest): arcs of points round each drop where a lamp is in reach.
      if (soraRealGlintGain > 0.) {
        mat2 sTurn = mat2(.669, -.743, .743, .669);
        float sTops = sStones * soraRealFacetShare(sTurn * sW.xz * ${(1 / (FACET_CELLS * FACET_SIZE * 1.37)).toFixed(6)} + vec2(.31, .77),
          sTurn * sTravel / 1.37) * ${(1 / FACET_SHARE).toFixed(2)};
        soraRealGlint = soraRealGlintGain * ${GLINT_GAIN.toFixed(1)} * (smoothstep(.35, .8, sTops / 16.) * sCover * (1. - sPool)
          + soraRealRidgeGlint * sCrest * max(sCover, sPool)) * (1. - sMarked);
      }

      // Far off, the aggregate's tilts are finer than a pixel: they become roughness (Toksvig-like), not sparkle.
      // Water fills the aggregate (the share flattened below); only the exposed share's tilts become roughness.
      float sFlat = max(sPool, mix(.7, .94, sSoaked) * sCover);
      float sFar = smoothstep(.015, .06, sFoot);
      sRough = mix(sRough, max(sRough, .55), .6 * sFar * (1. - sFlat));
      // The lamps' lobe on the soaked film's pockets and on standing water (soraRealPaintDirect): the water's own
      // roughness, the lamp's lens (a 1986 mercury head, about 2.4 cm a metre of its distance) and the slope the pixel
      // does not resolve (soraRealPockets' dish across it, and in motion what the frame's travel took).
      soraRealSheenShare = max(sCover * sSoaked, sPool) * mix(1., soraRealPaintSheen, sPainted);
      soraRealFilmLobe = soraRealFilmLobeGain * max(sCover * sSoaked * (1. - sTops), sPool) * (1. - clamp(sMarked - .85 * sSoaked * sPainted * soraRealPeriodPaint, 0., 1.));
      // Submerged gravel no longer scatters the image of the lamp.
      float sVariance = sPocketLost * (1. - sPool);
      soraRealFilmAlpha = sqrt(pow(sRough * sRough, 2.) + ${(LAMP_LOBE * LAMP_LOBE).toFixed(6)} + sVariance * sVariance);
      roughnessFactor = sRough;
      metalnessFactor = sMetal;
      soraRealGroundGloss = (1. - sRough) * (1. - .6 * sMetal);
      // A thin film's mirror roughens where a pixel holds many tops; a soaked film's tops are its pockets' rims (sTops).
      soraRealGroundGloss *= 1. - .45 * sBare * sCover * (1. - sSoaked) * smoothstep(.6, 1.6, sStones);
      vec2 sFacets = sSoaked > 0. ? soraLightFacets(sW.xz, sFoot, max(sDepth, sPool)) : vec2(0.,1.);
      // A stone breaking the film diffuses the reflected world too.
      // Leave mirrors, road paint and ironwork at their own roughness.
      float sExposed = max(0., 1. - sFacets.y) * (1. - sPool) * (1. - sMarked);
      soraRealGroundGloss *= 1. - .135 * sExposed * sCover * sSoaked;
      // Paint and raised ironwork retain their own roughness. Only the
      // fully submerged asphalt is smooth enough for a clear reflection.
      soraRoadSurface = vec3(sPool, sDepth, sRut);
      diffuseColor.rgb = sAlbedo;
      // The water's slope from the gloss (exactly what the reflection pass computes), plus the ruts' and the gutter's.
      sSlope += soraRealWaterSlope(sRings, sPockets, sW.xz, sFoot, soraRealGroundGloss);
      // Broken pigment. Patches in the binder pick up the cool sky, broken by much smaller
      // flecks in the aggregate. Keep them attached to road metres as the camera travels.
      // The canvas carries the artist's actual aggregate. Keep the marks longer up the road
      // so they still read at a shallow angle, crossing the two repeats to break up tiling.
      vec2 sOchre = texture(soraRealFacets, sInkUV / vec2(4.3, 8.6)).ba;
      vec2 sPebble = texture(soraRealFacets, sInkUV.yx / vec2(4.9, -2.45) + .34).ba;
      vec2 sAggregate = mix(sOchre, sPebble, .22 + .38 * sBlend) - vec2(.2, .502);
      float sStone = clamp(sAggregate.x * 12., -.96, 2.45);
      float sCopper = smoothstep(.005, .21, sAggregate.y);
      soraStonePaint = vec2(sStone, sCopper);
      float sTooth = .53 * sGrain.x + .32 * sBreaks.x + .15 * sCoarse.x;
      float sStipple = smoothstep(.52, .74, sTooth + .13 * sStone);
      float sBody = .56 * sWash.x + .26 * sCoarse.x + .18 * sBreaks.x + .19 * (sGrain.y - .5);
      float sShadow = 1. - smoothstep(.385, .45, sBody);
      float sTone = smoothstep(.52, .58, sBody);
      float sChips = smoothstep(.42, .58, .47 * sCoarse.y + .36 * sBreaks.y + .17 * sGrain.y);
      float sVergeShade = smoothstep(.05, .58, sAcross / sHalf);
      soraPigment = vec4((.28 + .22 * sVergeShade) * sShadow - .18 * sTone, sStipple, sChips, sCover * sSoaked);
      // Wear and wheel polish under the reflected lights.
      soraRoadWash = vec2(smoothstep(.29, .71, .52 * sBlend + .28 * sWash.y + .2 * sCoarse.y),
        clamp(.6 * sOil + .72 * sRut, 0., 1.));
      if (soraStreetFinish.x + soraStreetFinish.y + soraIroha + soraBoulevard + soraRoadBlossom + soraOnsen > 0.) {
        // Use the same tilted stone tops as the physical glints, at two
        // scales. Long, shallow flakes of wet light cross the direction of
        // travel, while the dry aggregate is almost round. The projection
        // footprint filters distant stones to their mean of one quarter.
        vec2 sChipUV = mix(vec2(6.7, 7.3), vec2(9.4, 7.7), sSoaked);
        float sGrit = textureGrad(soraRealFacets, sInkUV / sChipUV,
          sRoadDx / sChipUV, sRoadDy / sChipUV).r;
        vec2 sDustUV = vec2(5.8, 4.3);
        float sFines = textureGrad(soraRealFacets, sInkUV.yx / sDustUV + .41,
          sRoadDx.yx / sDustUV, sRoadDy.yx / sDustUV).r;
        float sMotion = smoothstep(.02, .53, length(soraRGTravel()));
        soraStreetGrain = (vec2(sGrit, sFines) - .25) * (1. - vec2(.34, .55) * sMotion);
      }
      if (soraRoadBlossom > .5) {
        // The dry road begins at the station. Keep the enamel lit
        // along the shopfronts while the unpainted tar stays cool.
        soraDryPass = soraRoadSunrise
          * (1. - smoothstep(.02, .32, soraRealRain)) * (1. - smoothstep(.45, .82, sWet));
        if (soraDryPass > 0.) {
          soraMorningLight = soraMorningDapple(sInkUV, sHalf, sFoot, sCoarse, sWash, sBreaks);
          // Measure the distance to the actual kerb. Fall off into
          // the lane and spare the bright wedge in direct sunshine.
          float setback = max(0.,sHalf - abs(sInkUV.x));
          soraAwning = (1. - .82*soraMorningLight.x) / (1. + .19*setback*setback);
        }
        // Fine tar repairs follow the course, branching and tapering away between
        // the wheel tracks. Filter the seam and its raised lip at the pixel footprint.
        vec2 sFault = soraRGNoiseTex(sInkUV / vec2(1.74, 4.6) + .16 * sWash, sFoot / 1.74).xw;
        float sCut = sFault.x - .5 + dot(vec3(sCoarse.x, sBreaks.y, sGrain.x) - .5, vec3(.12, .054, .025));
        float sFeather = max(.002, .63 * fwidth(sCut));
        float sMend = smoothstep(.31, .58, sFault.y) * (1. - smoothstep(.066, .23, sFoot));
        float sTar = 1. - smoothstep(.0035 - sFeather, .0035 + sFeather, abs(sCut));
        float sLip = 1. - smoothstep(.002 - sFeather, .002 + sFeather, abs(sCut - .006));
        // Only the projected crowns and eaves above shade the road. A
        // second noise shadow used to darken the open sky between them.
        float sPore = dot(sScan,vec3(.2126,.7152,.0722));
        float sPolished = .438 + .24 * sScanRough - .054 * sRut;
        soraSpringPaving = vec4(sMend * sTar, sMend * sLip, sPolished, sPore);
      }
      // Branch shadows turn with the morning sun over the Imperial moat
      // and with the afternoon sun on the two autumn climbs.
      if (dot(soraMapleBearing, soraMapleBearing) > .5) {
        float sun = (1. - smoothstep(.01,.29,soraRealRain)) * (1. - smoothstep(.45,.86,sWet));
        if (soraTokyo > .5) soraDryPass = sun * (1. - smoothstep(.26,.54,sWet));
        else soraMapleLight = sun;
        if (soraMapleLight + soraDryPass > 0.) soraMorningLight = soraMorningDapple(sInkUV, sHalf, sFoot, sCoarse, sWash, sBreaks);
      }
      // The lamps still glow on the walk. Their reflections stay on the
      // pond, leaving the coarse tar and markings dry until the rain comes.
      float sDryNara = soraStreetFinish.x * (1. - smoothstep(.02,.31,soraRealRain)) * (1. - smoothstep(.45,.84,sWet));
      soraDryPass = max(soraDryPass, max(sDryNara, soraMapleLight * soraIroha));
      // The local cube probe has a different eye and bearings.
      if ((soraLampCount + soraShopCount > 0 || soraQuayRows[0].z + soraQuayRows[1].z > 0.) && all(equal(cameraPosition, soraLampEye))
        && sSoaked * sCover + soraRoadSunrise > 0. && soraDryPass < 1.) {
        vec3 sEye = cameraPosition - sW;
        float sRange = max(length(sEye.xz), .1);
        vec2 sDir = -sEye.xz / sRange;
        float sWater = sCover * sSoaked;
        float sRaised = max(0., sMarked - soraPaintWater * soraRealPaintMask);
        float sNightFilm = soraNightGlints * sCover * (1. - sRaised);
        float sMirror = max(sDepth, sPool);
        float sOpen = clamp(soraArcadeNight + soraWetStreet, 0., 1.) * sWater;
        vec2 sRight = vec2(-sDir.y, sDir.x);
        // Bend the image with the same world-space water normal as the
        // reflection rays. Limit unresolved tilts near the horizon and
        // filter the stone-scale term as the shutter crosses each stone.
        vec2 sTilt = clamp(sSlope, vec2(-.042), vec2(.042));
        float sTravelBlur = smoothstep(.016, .21, length(soraRGTravel()));
        float sResolved = (1. - smoothstep(.035, .32, sFoot)) * (1. - .82 * sTravelBlur);
        float sGrit = dot(soraStreetGrain, vec2(.54, .41));
        float sRipple = (.34 * sGrit + .66 * (sBreaks.y - .5)) * sResolved;
        // A climb tilts both arms of the reflection. Measure the eye's
        // elevation and that of the lens against the same road plane.
        float sGrade = -sNightFilm * dot(sGeo.xz, sDir) / max(sGeo.y, .5);
        float sView = max(sEye.y + sGrade * sRange, .01) / sRange;
        float sLean = clamp(1.65 * sView, .15, .63) * dot(sRight, sTilt)
          + (.021 - .018 * sMirror) * sRipple;
        // A column in the wet film resolves many small, tilted
        // mirrors. The centre follows the mean slope of the water,
        // while the wider halo sees the shoulders of the aggregate.
        float sValley = soraOnsen * sNightFilm;
        // The narrow image of the lamp wanders between stone faces.
        // Keep the larger, shutter-filtered variation in the wheel
        // tracks. Only a continuous pool can return a straight column.
        // The facets below the water affect the scattered light. As
        // the film fills up they stop bending the image of the lamp.
        // Avoid counting the same lateral normal twice in an inn street.
        float sStagger = .034 * sFacets.x * (1. - sValley * (.32 * sMirror + .6 * sPool));
        vec2 sBent = sDir + sRight * (sLean + sStagger);
        float sTangent = sView + sGrade + 1.7 * dot(sDir, sTilt);
        // An extended lamp scatters further along the grazing view than
        // across it. The thin bright image sits inside a much softer lobe.
        float sWidth = mix(mix(.175, .062, sMirror), .013 + .014*sRings.z, sPool);
        vec2 sSpread = mix(vec2(.009, .036), vec2(.003, .018), sMirror);
        // A shallow pool makes a much clearer image of the lamp head than
        // of the light scattered off the stones just under the surface.
        sSpread *= mix(vec2(1.), vec2(.52,.65), sValley);
        vec2 sPoleSpread = sSpread * mix(vec2(1.), vec2(.67, .79), sNightFilm);
        vec3 sLight = vec3(0.);
        for (int i = 0; i < ${ROAD_LAMPS}; ++i) {
          if (i >= soraLampCount) break;
          vec4 src = soraLampDirections[i];
          float fade = mix(smoothstep(.01, .016, src.w), smoothstep(1./150., .012, src.w), sOpen);
          // The source subtends progressively less of the scatter lobe
          // as it recedes. Normalise by its convolved solid angle, so a
          // distant row of poles doesn't merge into a solid gold stripe.
          float solid = src.w * src.w;
          float share = solid / (solid + .001);
          vec3 lens = mix(vec3(1.), vec3(2.18,.8,1.66) * share, sNightFilm);
          sLight += fade * lens * soraRoadReflection(src, sBent, sTangent, sEye.y, sRange,
            sPoleSpread + vec2(.115, .32) * src.w, sWidth + .23 * src.w);
        }
        vec3 sWindows = vec3(0.), sLanterns = vec3(0.);
        if (soraQuay + soraKyoto > .5) {
          // At the end of long straights a row is a single unresolved
          // source. Ease it in at the reflection distance of those lamps.
          float farLight = smoothstep(18., 48., sRange) * (1. - smoothstep(79., 160., sRange));
          for (int i = 0; i < 2; i++) {
            vec3 row = soraQuayRows[i];
            vec2 gap = row.xy - sBent;
            vec2 tightness = mix(vec2(19400.,1790.),vec2(36600.,4680.),soraQuay);
            sLight.xy += row.z * farLight * exp(-dot(gap, gap) * tightness) * vec2(.57, .61);
          }
        }
        for (int i = 0; i < ${ROAD_SHOPS}; ++i) {
          if (i >= soraShopCount) break;
          vec4 src = soraShopDirections[i];
          // Both the pane and the neighbouring lantern are behind the
          // reflected point once the ray has passed the shop.
          if (sRange * src.w >= 1. && (soraOnsen <= 0. || sRange * soraLanternDirections[i].w >= 1.)) continue;
          vec2 spread = sSpread + mix(vec2(.27, .54),vec2(.19,.42),sValley) * src.w;
          vec3 glints = soraRoadReflection(src, sBent, sTangent, sEye.y, sRange, spread, sWidth + .58 * src.w);
          sWindows += soraShopScatter[i] * (glints.x + .19 * glints.y + .84 * sNightFilm * glints.z);
          // A red lantern hangs beside the glass on the inn streets.
          // Its separation from the window shrinks with angular size.
          if (soraOnsen > 0.) {
            vec4 paper = soraLanternDirections[i];
            vec3 lamp = soraRoadReflection(paper, sBent, sTangent, sEye.y, sRange,
              sSpread * .71 + vec2(.117,.28) * paper.w, sWidth);
            sLanterns += soraShopScatter[i] * (lamp.x + .63 * lamp.z + .13 * lamp.y);
          } else if (soraKyoto > 0.) {
            vec2 edge = sBent + sRight * (.68 * src.w);
            sLanterns += soraShopScatter[i] *
              soraRoadReflection(src, edge, sTangent, sEye.y, sRange, spread * .62, sWidth).x;
          }
        }
        float sEyeHeight = mix(sEye.y, dot(sEye, sGeo), sNightFilm);
        float sFresnel = .02 + .98 * pow(1. - saturate(sEyeHeight / length(sEye)), 5.);
        float sScatter = mix(.30, 1., sMirror);
        float sFleck = clamp(1. + (.87 * (sTooth - .5) + .55 * sGrit + .14 * sStone)
          * sResolved * (1. - .85 * sPool) + .29 * (sCoarse.y - .5), .48, 1.61);
        // Integrate source radiance once per pixel. Keep the source hue
        // as overlapping lamps approach the film's highlight shoulder.
        vec3 sGlass = 1.28 * sWindows + vec3(1., .16, .11) * sLanterns * soraKyoto;
        // The reflection pass already sees the upper floors, window
        // frames and visible emitters. These lobes supply unresolved
        // lamps and chipped stone. Under standing water only a small
        // lens contribution is missing from the traced image.
        vec3 sSource = soraLampScatter * vec3(1.12, .93, .8);
        float sPolish = smoothstep(.68,.95,soraRealGroundGloss);
        float sVisibleFacet = mix(sFacets.y, 1., sPool);
        float sFacing = sResolved * (1. - sPool) * (sFacets.y - 1. + .43 * (sCoarse.y - .5));
        float sChipArea = clamp(sVisibleFacet + .47 * sFacing, .1, 2.38);
        float sSkirt = (1. - .88 * sPool) * (.64 + .36 * sPolish);
        vec3 sNight = sSource * (3.3 * sLight.x * sVisibleFacet + .2 * sLight.y);
        sNight += sSource * sLight.z * sNightFilm * sSkirt * (1.3 + 2.6 * sValley);
        sNight += sGlass * (1. + 1.42 * sValley);
        sNight += vec3(1.82,.24,.115) * sLanterns * sValley;
        sNight *= mix(1.,sChipArea,.65*sNightFilm);
        sNight *= mix(sFleck,1.,sPool) * (.027 + .973 * sFresnel) * sScatter;
        sNight *= 1. - .69 * sPool;
        sNight /= 1. + mix(.49, .31 - .102*sValley, sNightFilm * sPolish) * max(sNight.r, max(sNight.g, sNight.b));
        vec3 sDaySource = sGlass + soraLampScatter * (1.24 * sLight.x + .21 * sLight.y);
        vec3 sDawn = .074 * sDaySource * sFleck * (.25 + .75 * sRut + .18 * sGutter) * (1. - soraDryPass);
        // These narrow facets supplement the traced window and lantern
        // image. In rain the larger continuous film already reflects it.
        sNight *= 1. - .42 * sNightFilm;
        soraRealLampGlints = mix(sDawn * soraRoadSunrise, sNight, sWater) * (1. - (.55 + .37 * sOpen) * sRaised);
        soraRealSparkle *= mix(1., .46 * sFleck, sWater);
      }
      if (sWake.w > 0.) {
        float cosine = saturate(dot(normalize(cameraPosition - sW), sGeo));
        float waterF = .02 + .98 * pow(1. - cosine, 5.);
        float scatter = sWake.w * waterF * smoothstep(.5, .94, soraRealGroundGloss);
        float glints = clamp(.71 + .23 * sStones + .38 * sStone + .49 * sWake.z, .23, 2.7);
        soraRealLampGlints += vec3(1., .026, .014) * scatter * glints * (.43 + .33 * sPool);
      }
      soraRealDebugSlope = sSlope;
      soraRealDebugBands = vec3(smoothstep(.895, .905, soraRealGroundGloss) * (1. - smoothstep(.97, .975, soraRealGroundGloss)),
        smoothstep(.97, .975, soraRealGroundGloss), sTops);

      // Normal: the scan's aggregate, flattened under water, plus the film's undulations and the rings.
      vec3 sN = normalize((vec4(normal, 0.) * viewMatrix).xyz);
      // A soaked film fills the voids: only the aggregate's tops still tilt it (the rest is roughness).
      sN = normalize(mix(sN, sGeo, max(sFlat, max(.6 * sMarked, sFar))));
      if (soraRoadBlossom > .5) soraMorningNormal = normalize(mix(sGeo,sN,.24));
      vec3 sTilt = vec3(sSlope.x, 0., sSlope.y);
      sN = normalize(sN - (sTilt - sN * dot(sTilt, sN)));
      normal = normalize((viewMatrix * vec4(sN, 0.)).xyz);
    }`, 'before', 'real asphalt');
    // Dielectric film: F0 about .02 where water covers the asphalt's .04.
    fragment = replace(fragment, '#include <lights_fragment_begin>', /* glsl */ `
      material.specularColor = vec3(mix(.04, soraRealFilmF0, soraRealWetCover));
      material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);`, 'before', 'real asphalt');
    fragment = replace(fragment, 'void main() {', PAINT_RETRO, 'before', 'real asphalt');
    // The sky glow on the paint alone: a lane line reads as a pale band with no lamp in reach.
    fragment = replace(fragment, '#include <lights_fragment_end>', /* glsl */ `
      reflectedLight.indirectDiffuse += soraRealGlowGain * soraRealPaintMask * BRDF_Lambert(material.diffuseColor);
      reflectedLight.indirectDiffuse += soraRealBounce * BRDF_Lambert(material.diffuseColor);`, 'before', 'real asphalt');
    // The soaked road's sheen (after the pipeline's gloss rule has taken the mirror's share of the environment away).
    fragment = replace(fragment, '#include <aomap_fragment>', /* glsl */ `
      #if defined( USE_ENVMAP ) && defined( STANDARD )
      if (soraRealSheenShare > 0. && soraRealSheenGain > 0.) {
        float sSheenF = .02 + .98 * pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 5.);
        vec3 sSheen = getIBLRadiance(geometryViewDir, geometryNormal, soraRealSheenRough);
        sSheen /= 1. + dot(sSheen, vec3(.2126, .7152, .0722)) / soraRealSheenCap;
        reflectedLight.indirectSpecular += soraRealSheenGain * soraRealSheenShare * sSheenF * sSheen;
      }
      #endif
      // Fifth pass: the scan's own occlusion at \`dryAo\` of itself on a dry road (all of it soaked); a uniform, not a
      // material setting, so no list of materials is kept. Sixth pass: read from the roughness map's red channel when
      // the aoMap is that same texture (the scan's ARM), as three's chunk would, so the program binds one sampler fewer.
      #ifdef SORA_REAL_SCAN_AO
      {
        float ambientOcclusion = (texture2D(roughnessMap, vRoughnessMapUv).r - 1.) * soraRealAoIntensity * soraRealAoShare + 1.;
        reflectedLight.indirectDiffuse *= ambientOcclusion;
        #if defined( USE_ENVMAP ) && defined( STANDARD )
          float dotNV = saturate(dot(geometryNormal, geometryViewDir));
          reflectedLight.indirectSpecular *= computeSpecularOcclusion(dotNV, ambientOcclusion, material.roughness);
        #endif
      }
      #else
      #define aoMapIntensity (aoMapIntensity * soraRealAoShare)
      #endif`, 'before', 'real asphalt');
    fragment = replace(fragment, '#include <aomap_fragment>', /* glsl */ `
      #ifndef SORA_REAL_SCAN_AO
      #undef aoMapIntensity
      #endif`, 'after', 'real asphalt');
    // Sixth pass (texture units: the asphalt with FRAME's occlusion bound all 16): the scan's aoMap is its roughness
    // map (ARM), so three's own aoMap sampler is dropped and the block above reads the red channel instead.
    if (material.aoMap && material.aoMap === material.roughnessMap) {
      shader.uniforms.soraRealAoIntensity = { get value() { return material.aoMapIntensity; } };
      fragment = '#ifdef USE_AOMAP\n#undef USE_AOMAP\n#define SORA_REAL_SCAN_AO\nuniform float soraRealAoIntensity;\n#endif\n' + fragment;
    }
    fragment = replace(fragment, '#include <opaque_fragment>', /* glsl */ `
      if (soraRoadPhoto > .5) {
        // Leave the light alone. The scan, the tar repairs and the wheel paths have
        // already changed the albedo and roughness under it. What remains is the
        // uneven return of the aggregate, visible while the stones are resolved, and
        // the soft shoulder of the film stock over a lamp's image in the water.
        float wet = soraPigment.w, depth = max(soraRoadSurface.x, soraRoadSurface.y);
        float grit = dot(soraStreetGrain, vec2(.62, .41)) + .13 * (soraPigment.z - .5);
        outgoingLight *= clamp(1. + (.62 - .5 * wet * depth) * grit * (1. - .5 * soraRealPaintMask), .55, 1.6);
        // Tar and rubber fill the wheel paths. Binder bleaches between them.
        outgoingLight *= 1. + (1. - wet) * (1. - soraRealPaintMask) * (.16 * (soraRoadWash.x - .5) - .15 * soraRoadWash.y);
        float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
        outgoingLight /= 1. + wet * .30 * max(0., peak - .22);
        outgoingLight += soraRealLampGlints * mix(1., .72, wet);
      } else
      // The porous aggregate and the painted lines wear at different rates.
      {
        float ink = soraPigment.x, flake = soraPigment.y, chip = soraPigment.z, wet = soraPigment.w;
        float stripe = soraRealPaintMask;
        float grain = soraStonePaint.x, copper = soraStonePaint.y;
        float polish = soraRoadSurface.z;
        float grit = dot(soraStreetGrain, vec2(.71,.52));
        float mineral = clamp(1. + .29 * grain + .42 * grit + .16 * (chip - .5)
          - .32 * ink + .095 * flake, .53, 1.57);
        // Keep the scan and the light's actual colour. Worn binder in
        // the wheel paths darkens slightly, with fine polished stones.
        float value = dot(outgoingLight, vec3(.21, .72, .07));
        vec3 dryPaint = mix(outgoingLight, vec3(value), .16) * mix(mineral, .89 + .12 * grit, polish);
        dryPaint += value * vec3(.11, .063, .042) * flake * copper;
        if (soraRoadBlossom > .5) {
          // The scan already resolves the chippings. Apply its albedo
          // just once to the soft sky and the sun visible through each
          // gap. Keep the occlusion beneath the cars in both lobes.
          float lit = smoothstep(.002, .048, value);
          float shelter = soraMorningLight.y;
          float aggregate = clamp(.76 + 2.7 * soraSpringPaving.w, .8, 1.34);
          float gritShare = clamp(1. + .24 * grit + .059 * grain, .84, 1.25);
          float binder = aggregate * gritShare * (1. - .14 * polish) * (1. - .21 * soraRoadWash.y);
          vec3 morning = outgoingLight * vec3(.95,.935,.91) / (1. + 6.4 * value);
          morning *= 1. - .33 * shelter;
          vec3 sky = vec3(.035,.042,.055) * (1. - .49 * shelter);
          vec3 sun = vec3(.122,.077,.044) * soraMorningLight.x;
          morning += (sky + sun) * binder * lit;
          vec3 toward = normalize(soraRealWorld - cameraPosition);
          morning += soraMorningStone(toward,soraSpringPaving.z,polish) * lit * gritShare;
          dryPaint = mix(dryPaint, morning, soraDryPass);
          dryPaint *= 1. - .58 * soraSpringPaving.x;
          dryPaint += vec3(.037, .021, .014) * soraSpringPaving.y * lit;
        }
        if (soraMapleLight > 0.) {
          float grit = clamp(.68 + .57 * chip + .31 * grain + .32 * flake, .2, 1.76);
          // Keep the warm glints on the aggregate. A broad pale patch of
          // sun on the dry straights read as a wet reflection at speed.
          vec3 tar = dryPaint * vec3(.78,.72,.71) * (1. - .44 * soraMorningLight.y);
          tar *= max(.48, .95 + .16 * grain + .19 * flake);
          tar += vec3(.122,.056,.012) * grit * soraMorningLight.x * smoothstep(.003,.058,value);
          dryPaint = mix(dryPaint, tar, soraMapleLight);
        }
        if (soraStreetFinish.x + soraIroha > .5) {
          // Sarusawa: coarse amber chips in a charcoal binder. Compress
          // the sky sheen on wheel tracks without lifting contact shadows.
          float grit = dot(soraStreetGrain, vec2(.82, .67));
          vec3 asphalt = dryPaint * vec3(.77, .78, .61) / (1. + 2.4 * value);
          asphalt *= clamp(.97 + grit, .42, 1.83);
          asphalt += vec3(.057, .027, .008) * max(0., grit + .22 * flake) * smoothstep(.003, .042, value);
          dryPaint = mix(dryPaint, asphalt, soraMapleLight);
        }
        if (soraTokyo * soraDryPass > 0.) {
          float grit = clamp(.88 + dot(soraStreetGrain, vec2(.94, .66)) + .19 * grain, .26, 1.9);
          vec3 tar = dryPaint * vec3(.69,.74,.82) * (1. - .55 * soraMorningLight.y);
          tar *= .71 + .35 * grit;
          tar += vec3(.26,.131,.036) * grit * soraMorningLight.x * smoothstep(.003,.052,value);
          dryPaint = mix(dryPaint, tar, soraDryPass);
        }
        dryPaint = mix(dryPaint, outgoingLight * (.97 + .048 * grain), stripe);
        if (soraRoadBlossom > .5) {
          dryPaint += stripe * soraDryPass * vec3(.24,.132,.052)
            * soraMorningLight.x * smoothstep(.002,.075,value);
        }
        // Water fills the porous stone from the bottom up. A thin film
        // shows sharper grain, a clear pool chiefly shows the mirror pass.
        float depth = max(soraRoadSurface.x, soraRoadSurface.y);
        // Attenuate light transmitted through the film on both legs.
        // Specular light from the water stays on top. Keep the nocturnal
        // colour of the actual source rather than tinting each shadow blue.
        vec3 towardEye = normalize(cameraPosition - soraRealWorld);
        float waterF = .02 + .98 * pow(1. - clamp(towardEye.y,0.,1.),5.);
        float transmit = 1. - waterF;
        float textureContrast = mix(.48, .14, depth);
        vec3 wetPaint = outgoingLight * mix(vec3(.31, .34, .39), vec3(.56,.54,.57), stripe);
        wetPaint /= 1. + dot(wetPaint, vec3(.21, .72, .07)) * mix(1.34, .97, stripe);
        vec3 ground = mix(vec3(.004,.005,.007), vec3(.015,.017,.022), soraRoadWash.x);
        ground *= (1. - .45 * soraRoadWash.y) * (1. - .61 * depth);
        wetPaint += ground * (1. - stripe) * transmit * transmit;
        wetPaint *= mix(1., mineral, mix(textureContrast, .32, stripe));
        // Warm glass beads in the enamel take a little more of the sky
        // between lamps. Drive them with the actual worn coverage, leaving
        // the thin strip of dark tar between each pair of lines visible.
        float coat = (.84 * soraRoadBlossom * soraDryPass + soraStreetFinish.x * soraMapleLight + soraStreetFinish.y * wet
          + soraIroha * max(wet, soraMapleLight) + soraBoulevard * (.84 + .22 * wet) + .8 * soraOnsen * wet) * stripe * soraRealPeriodPaint;
        if (coat > 0.) {
          vec3 pigment = mix(vec3(.12,.105,.091), vec3(.19,.102,.023), soraOchre);
          pigment *= clamp(.87 + .28 * chip + .21 * grain + .24 * soraStreetGrain.y, .35, 1.64);
          wetPaint += coat * pigment * (1. - .69 * soraPaintWater);
          dryPaint += coat * pigment * .66;
        }
        outgoingLight = mix(outgoingLight, mix(dryPaint, wetPaint, wet), soraRoadStrokes) + soraRealLampGlints;
      }`, 'before', 'real asphalt');
    fragment = replace(fragment, '#include <dithering_fragment>', GLOSS_DEBUG + ASPHALT_DEBUG, 'after', 'real asphalt');
    shader.vertexShader = vertex; shader.fragmentShader = fragment;
  });
  // PIPELINE's helper (last): the HDR alpha's 1 - gloss, and rule F2 (the probe reflection steps aside by the gloss
  // while its reflections run).
  decorateRealGloss(material, 'soraRealGroundGloss');
}

/** How a non-asphalt ground surface takes the water (its own roughness and porosity). */
export interface RealCover {
  /** Perceptual roughness dry and under a film. */
  dry: number; wet: number;
  /**
   * The share of the albedo kept under a full film (round 27, seventh pass: chosen so a soaked cover lands near the
   * soaked asphalt's albedo). The world bounce light it takes is scaled by the same share, past its albedo floor.
   */
  darken: number;
  /** Albedo multiplier on the material's own (1 keeps it). */
  albedo?: number;
  /** Cache key suffix. */
  key: string;
  /** The kerb (paving-joints.ts decorateKerb's varyings): 1986 warning blocks on the walkway at crossings. */
  tactile?: boolean;
  /**
   * Jointed flags, wet joint by joint: 'kerb' (decorateKerb's walkway: granite kerb stones, then 45 cm grey concrete
   * flags in place of its running-bond planks) or 'urban' (urban-paving.ts's frontage flags, its soraSlab* values).
   */
  slabs?: 'kerb' | 'urban';
}

/**
 * A ground surface beside or on the road (paint, gutter, kerb tops, pavements): wet where it faces up, its own film
 * roughness, no standing water. Writes the gloss alpha. Faces that do not face up keep their own look and stay matte
 * in the alpha (vertical kerb risers, poles sharing a material).
 */
export function decorateRealCover(material: THREE.MeshStandardMaterial, cover: RealCover): void {
  realRoadOptions();
  chain(material, `sora-real-cover-${cover.key}-v2`, shader => {
    shareRealGroundUniforms(shader);
    Object.assign(shader.uniforms, debugUniform, coverUniforms);
    let vertex = shader.vertexShader, fragment = shader.fragmentShader;
    vertex = 'varying vec3 soraRealCoverWorld;\n' + (cover.tactile ? 'attribute float roadSide;\nvarying float soraKerbSide, soraKerbBand;\n' : '') + vertex;
    vertex = replace(vertex, '#include <project_vertex>', /* glsl */ `
      ${cover.tactile ? /* glsl */ `
      soraKerbSide = roadSide;
      // Unfold the riser onto the bevel. roadEdge alone is constant down the vertical face.
      // The profile's V retains the original height there, even where driveways drop the walk.
      soraKerbBand = roadEdge - max(0., .12 - 2.4 * uv.y);` : ''}
      vec4 soraRealCoverPosition = vec4(transformed, 1.);
      #ifdef USE_BATCHING
        soraRealCoverPosition = batchingMatrix * soraRealCoverPosition;
      #endif
      #ifdef USE_INSTANCING
        soraRealCoverPosition = instanceMatrix * soraRealCoverPosition;
      #endif
      soraRealCoverWorld = (modelMatrix * soraRealCoverPosition).xyz;`, 'after', 'real cover');
    if (cover.slabs === 'kerb') fragment = replace(fragment, KERB_TONE, KERB_TONE.replace('soraPavingStrength)', 'soraPavingStrength * 0.)'), 'replace', 'real kerb flags');
    fragment = REAL_GROUND_GLSL + 'varying vec3 soraRealCoverWorld;\nuniform float soraRealDebugGloss;\nfloat soraRealGroundGloss = 0.;\nfloat soraRealWetCover = 0.;\n'
      + 'uniform float soraRealCoverSoak;\nfloat soraRealCoverKeep = 1., soraRealCoverGroove = 0.;\nvec3 soraRealCoverWetAlbedo = vec3(0.), soraRealCoverEmissive = vec3(0.);\n'
      + (cover.tactile ?'uniform highp sampler2D soraRealCrossings;\nuniform float soraRealCrossingBuckets;\nuniform float soraRealPeriodPaint;\nvarying float soraKerbSide, soraKerbBand;\n' : '') + fragment;
    if (cover.tactile) Object.assign(shader.uniforms, crossingUniforms, markUniforms);
    if (cover.slabs) {
      const { soraOnsen, soraQuay, soraLampEye, soraLampDirections, soraLampCount, soraLampScatter } = asphaltUniforms;
      Object.assign(shader.uniforms, { soraOnsen, soraQuay, soraLampEye, soraLampDirections, soraLampCount, soraLampScatter });
      fragment = `uniform float soraQuay, soraRoadPhoto;
        uniform vec3 soraLampEye, soraLampScatter;
        uniform vec4 soraLampDirections[${ROAD_LAMPS}];
        uniform int soraLampCount;
      ` + fragment;
      // Unlike the broad asphalt reflections, the narrow pavement catches
      // light directly below the overhanging lamps. Scatter on broken flags
      // while keeping the recessed joints and the kerb's vertical face dark.
      fragment = replace(fragment, '#include <opaque_fragment>', /* glsl */ `
        float apron = (soraOnsen + .92 * soraQuay) * ${cover.slabs === 'urban' ? '.54' : '1.'};
        if (apron > 0. && soraRoadPhoto < .5 && all(equal(cameraPosition, soraLampEye))) {
          vec3 point = soraRealCoverWorld;
          vec2 delta = point.xz - cameraPosition.xz;
          float footprint = max(length(dFdx(point)),length(dFdy(point)));
          float pool = 0.;
          if (soraRealWetCover > .001 && dot(delta,delta) < 3600.) {
            for (int i = 0; i < 6; i++) {
              if (i >= soraLampCount) break;
              vec4 lamp = soraLampDirections[i];
              vec2 d = delta - lamp.xy / lamp.w;
              pool += exp2(-.058 * dot(d,d)) * smoothstep(0., 4., 1. / lamp.w);
            }
            vec2 chips = soraRGNoiseTex(point.xz * 15., footprint * 15.).xw;
            float face = smoothstep(.31,.72, .65 * chips.x + .35 * chips.y);
            float joint = 1. - .83 * soraRealCoverGroove;
            vec3 fleck = vec3(.038,.024,.055) + vec3(1.,.76,.41) * soraLampScatter * (.09 + .73 * pool);
            outgoingLight += fleck * (.02 + .38 * face * face) * joint * soraRealWetCover * apron
              * (1. - smoothstep(1600., 3600., dot(delta,delta)));
          }
        }`, 'before', 'wet inn and quay paving');
    }
    fragment = replace(fragment, '#include <lights_physical_fragment>', /* glsl */ `
    {
      vec3 cW = soraRealCoverWorld;
      float cFoot = max(length(dFdx(cW)), length(dFdy(cW)));
      vec3 cGeo = normalize((vec4(nonPerturbedNormal, 0.) * viewMatrix).xyz);
      float cUp = smoothstep(.55, .85, cGeo.y);
      // Like the asphalt, a drying pavement is filmed in patches (filtered to the pixel), not one averaged sheen.
      float cEdge = .04 + .5 * cFoot / 2.7, cLift = 1.4 * smoothstep(.4, .95, soraRealWet) - 1.15;
      float cFilm = (cLift >= cEdge ? 1. : smoothstep(-cEdge, cEdge, soraRGNoiseTex(cW.xz / 2.7 + 4.4, cFoot / 2.7).w + cLift))
        * step(.01, soraRealWet) * cUp;
      ${cover.slabs === 'urban' ? 'cFilm *= soraUrbanPavingWeight;' : ''}
      soraRealWetCover = cFilm;
      // Risers and vertical faces darken a little in rain (splash), never mirror. soraRealCoverKeep: the share of the
      // dry albedo the water leaves (the world bounce light below is scaled by it too).
      soraRealCoverKeep = mix(1., mix(${REAL_COVERS_SECOND_PASS[cover.key as keyof typeof REAL_COVERS_SECOND_PASS]?.toFixed(3) ?? cover.darken.toFixed(3)}, ${cover.darken.toFixed(3)}, soraRealCoverSoak), cFilm)
        * (1. - .12 * soraRealWet * (1. - cUp));
      diffuseColor.rgb *= ${(cover.albedo ?? 1).toFixed(3)} * soraRealCoverKeep;
      roughnessFactor = mix(${cover.slabs === 'urban'
        ? `mix(roughnessFactor, ${cover.dry.toFixed(3)}, soraUrbanPavingWeight)` : cover.dry.toFixed(3)}, ${cover.wet.toFixed(3)}, cFilm);
      vec2 cSlabSlope = vec2(0.);
      ${cover.slabs ? SLABS_GLSL(cover.slabs) : ''}
      ${cover.tactile ? TACTILE_GLSL : ''}
      soraRealGroundGloss = (1. - roughnessFactor) * cUp * (1. - .75 * soraRealCoverGroove);
      ${cover.slabs === 'urban' ? 'soraRealGroundGloss *= soraUrbanPavingWeight;' : ''}
      // The water's slope from the gloss, exactly as the reflection pass takes it; the flags' tilt is the cover's own.
      vec2 cSlope = cSlabSlope + soraRealGroundSlope(cW, cFoot, soraRealGroundGloss);
      vec3 cN = normalize((vec4(normal, 0.) * viewMatrix).xyz);
      cN = normalize(mix(cN, cGeo, .5 * cFilm));
      vec3 cTilt = vec3(cSlope.x, 0., cSlope.y);
      cN = normalize(cN - (cTilt - cN * dot(cTilt, cN)));
      normal = normalize((viewMatrix * vec4(cN, 0.)).xyz);
    }`, 'before', 'real cover');
    fragment = replace(fragment, '#include <lights_fragment_begin>', /* glsl */ `
      material.specularColor = vec3(mix(.04, .02, soraRealWetCover)) * (1. - .75 * soraRealCoverGroove);
      material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);
      material.specularF90 = 1. - .75 * soraRealCoverGroove;`, 'before', 'real cover');
    // The world bounce light (world-gi.ts, added after lights_fragment_end whichever decorator came first) lights the
    // dry albedo, then takes the water's share: its spill's albedo floor would otherwise hold a soaked flag pale.
    fragment = replace(fragment, '#include <lights_fragment_end>', /* glsl */ `
      soraRealCoverWetAlbedo = diffuseColor.rgb;
      soraRealCoverEmissive = totalEmissiveRadiance;
      if (soraRealCoverSoak > .5 && soraRealCoverKeep < 1.) diffuseColor.rgb /= max(soraRealCoverKeep, 1e-3);`, 'before', 'real cover');
    fragment = replace(fragment, '#include <aomap_fragment>', /* glsl */ `
      if (soraRealCoverSoak > .5 && soraRealCoverKeep < 1.)
        totalEmissiveRadiance = soraRealCoverEmissive + (totalEmissiveRadiance - soraRealCoverEmissive) * soraRealCoverKeep;
      diffuseColor.rgb = soraRealCoverWetAlbedo;`, 'before', 'real cover');
    fragment = replace(fragment, '#include <dithering_fragment>', GLOSS_DEBUG, 'after', 'real cover');
    shader.vertexShader = vertex; shader.fragmentShader = fragment;
  });
  decorateRealGloss(material, 'soraRealGroundGloss');
}

/**
 * Yellow warning blocks (点状ブロック, Japan's own invention, laid at crossings by the 1980s): two rows of 30 cm blocks
 * of 5 x 5 domes on the walkway, 0.55-1.15 m beyond the road edge, across a crossing's 4 m. Box-filtered domes fade
 * where a block spans few pixels. Needs decorateKerb's soraKerbEdge / soraKerbAlong.
 */
const TACTILE_GLSL = /* glsl */ `
      // Derivatives before any branch (they are undefined in divergent control flow).
      float tAlongStep = max(fwidth(soraKerbAlong), 1e-4), tEdgeStep = max(fwidth(soraKerbEdge), 1e-4);
      float tBandStep = max(fwidth(soraKerbBand), 1e-4);
      if (soraKerbEdge > .5 && soraKerbEdge < 1.2) {
        int tBucket = int(floor(soraKerbAlong / 16.));
        if (tBucket >= 0 && float(tBucket) < soraRealCrossingBuckets) {
          float tRel = soraKerbAlong - texelFetch(soraRealCrossings, ivec2(tBucket, 0), 0).r;
          float tIn = clamp((min(tRel + .5 * tAlongStep, 4.) - max(tRel - .5 * tAlongStep, 0.)) / tAlongStep, 0., 1.)
            * clamp((min(soraKerbEdge + .5 * tEdgeStep, 1.15) - max(soraKerbEdge - .5 * tEdgeStep, .55)) / tEdgeStep, 0., 1.);
          if (tIn > 0.) {
            vec2 tQ = vec2(tRel, soraKerbEdge - .55) / .3;
            vec2 tDome = fract(tQ * 5.) - .5;
            float tDetail = 1. - smoothstep(.04, .09, max(tAlongStep, tEdgeStep));
            float tRaised = (1. - smoothstep(.2, .32, length(tDome))) * tDetail;
            float tJoint = max(1. - smoothstep(.0, .04, min(fract(tQ.x), 1. - fract(tQ.x))), 1. - smoothstep(.0, .04, min(fract(tQ.y), 1. - fract(tQ.y)))) * tDetail;
            vec3 tYellow = vec3(.58, .38, .035) * (1. + .18 * tRaised) * (1. - .35 * tJoint);
            diffuseColor.rgb = mix(diffuseColor.rgb, tYellow * mix(1., .8, cFilm), tIn);
            soraRealCoverKeep = mix(soraRealCoverKeep, mix(1., .8, cFilm), tIn);
            // Plastic-hard concrete blocks: the domes shed water, the flat between keeps a film.
            roughnessFactor = mix(roughnessFactor, mix(mix(.7, .45, cFilm), .65, tRaised), tIn);
          }
        }
      }
      // Granite blocks, including their vertical faces. On the unfolded section the gutter is at
      // .13, the bevel from .25 to .31. Dirt wicks up from the gutter and collects in the joints.
      if (soraKerbSide != 0. && soraKerbEdge > .2 && soraKerbEdge < ${KERB_STONE_END.toFixed(3)}) {
        float kQ = soraKerbAlong / ${KERB_STONE.toFixed(3)}, kStep = tAlongStep / ${KERB_STONE.toFixed(3)};
        float kTravel = length(soraPavingTravel);
        float kKeep = soraTravelKeep(kTravel / ${KERB_STONE.toFixed(3)});
        float kDetail = kKeep * soraSlabKeep(kStep);
        float kJoint = kKeep * soraJoint(kQ, kStep, .014);
        float kStone = floor(kQ), kH = soraRGHash(vec2(kStone, soraKerbSide));
        vec2 kUV = vec2(soraKerbAlong, soraKerbBand + 5.7 * soraKerbSide);
        float kFoot = max(tAlongStep, tBandStep);
        // Paving travel is per 30 Hz tick, the noise filter takes a 60 Hz exposure. The broad
        // eroded patches survive at speed as individual chips merge into the stone.
        vec2 kFrame = vec2(.5 * kTravel, 0.);
        vec2 salt = soraRGNoiseTex(kUV * vec2(.72, 4.), max(.72 * tAlongStep, 4. * tBandStep)).xw - .5;
        vec2 wash = soraRGNoiseMoving(kUV * vec2(4., 11.), max(4. * tAlongStep, 11. * tBandStep), 4. * kFrame).xw - .5;
        vec2 grit = soraRGNoiseMoving(kUV * 24., 24. * kFoot, 24. * kFrame).xw - .5;
        float kToe = 1. - smoothstep(.128, .206, soraKerbBand + .058 * wash.x + .042 * grit.x + .031 * salt.x);
        float kShade = (1. - .71 * kToe) * (1. - .38 * kJoint);
        float kNose = abs(soraKerbBand - .28);
        float kBreak = 0.;
        // Occasional spalls on the exposed edge, cut into the same grime and paint as the stone.
        if (soraRealPeriodPaint > .5 && kH < .33 && kNose < .095) {
          vec2 span = vec2(.04 + .1 * fract(kH * 13.), .028 + .036 * fract(kH * 29.));
          vec2 d = vec2((fract(kQ) - .15 - .7 * fract(kH * 7.)) * ${KERB_STONE.toFixed(3)}, kNose) / span;
          float r = length(d) + .38 * grit.x, aa = .06 + .5 * length(vec2(tAlongStep, tBandStep) / span);
          kBreak = kDetail * (1. - smoothstep(1. - aa, 1. + aa, r));
          float rim = kDetail * (1. - smoothstep(1.24 - aa, 1.24 + aa, r)) - kBreak;
          kShade *= 1. - .45 * kBreak + .3 * rim;
        }
        // The no-parking zone is marked on each side separately. Expose granite through
        // irregular wear instead of stamping the same flake all the way down the face.
        int yBucket = int(floor(soraKerbAlong / 16.));
        if (soraRealPeriodPaint > .5 && yBucket >= 0 && float(yBucket) < soraRealCrossingBuckets
          && (int(texelFetch(soraRealCrossings, ivec2(yBucket, 4), 0).y + .5) & (soraKerbSide > 0. ? 1 : 2)) != 0) {
          float yWear = .48 * (1. - smoothstep(.0, .032, kNose)) + .4 * kToe
            + .76 * wash.y + .95 * grit.y + .83 * salt.x;
          float yEdge = soraKerbEdge + .042 * wash.x + .02 * grit.x;
          float yPaint = (1. - smoothstep(.25, .61, yWear)) * (1. - kBreak) * (1. - kJoint)
            * (1. - smoothstep(${(KERB_STONE_END - .1).toFixed(3)}, ${(KERB_STONE_END - .04).toFixed(3)}, yEdge));
          float yKeep = mix(.78, .42, cFilm) * (1. - .2 * soraRealWet * (1. - cUp));
          vec3 yOchre = vec3(.35, .235, .064) * (1. + .46 * salt.y + .32 * wash.x + .28 * grit.x + .25 * (kH - .5) * kDetail);
          diffuseColor.rgb = mix(diffuseColor.rgb, yOchre * yKeep, yPaint);
          soraRealCoverKeep = mix(soraRealCoverKeep, yKeep, yPaint);
          roughnessFactor = mix(roughnessFactor, mix(.69, .28, cFilm) + .14 * grit.x + .17 * wash.x, yPaint);
        }
        diffuseColor.rgb *= kShade * (1. + .28 * grit.y + .18 * wash.y);
        soraRealCoverKeep *= kShade;
        roughnessFactor = mix(roughnessFactor, mix(.92, .53, cFilm), max(kBreak, kToe));
      }`;

/** decorateKerb's own tone line (paving-joints.ts), switched off where the real kerb draws its flags. */
const KERB_TONE = 'diffuseColor.rgb *= mix(1., soraTone, soraPavingStrength);';

/**
 * Jointed flags in the wet (real picture): each flag a grey concrete (or granite kerb stone) of its own tone, set a
 * hair out of level (its film tilts the reflections flag by flag), joints that hold water (dark, then pooled), and in a
 * downpour some sunken flags standing in a puddle. Uses paving-joints.ts's soraJoint / soraPavingHash / travel fade.
 */
function SLABS_GLSL(kind: 'kerb' | 'urban'): string {
  const coords = kind === 'kerb' ? /* glsl */ `
      // Kerb stones (.9 m granite) to ${KERB_STONE_END} m beyond the edge, then 45 cm flags in a grid.
      float sStone = step(soraKerbEdge, ${KERB_STONE_END.toFixed(3)});
      vec2 sQ = sStone > .5 ? vec2(soraKerbAlong / ${KERB_STONE.toFixed(3)}, soraKerbEdge / ${KERB_STONE_END.toFixed(3)})
        : vec2(soraKerbAlong, soraKerbEdge - ${KERB_STONE_END.toFixed(3)}) / .45;
      vec2 sF = sStone > .5 ? vec2(sAlongStep / ${KERB_STONE.toFixed(3)}, sEdgeStep / ${KERB_STONE_END.toFixed(3)}) : vec2(sAlongStep, sEdgeStep) / .45;
      float sTravel = soraTravelKeep(length(soraPavingTravel) / (sStone > .5 ? ${KERB_STONE.toFixed(3)} : .45));
      float sOn = step(.2, soraKerbEdge) * step(soraKerbEdge, 1.7);
      float sJ = sOn * max(soraJoint(sQ.x, sF.x, sStone > .5 ? .014 : .03) * sTravel, sStone > .5 ? 0. : soraJoint(sQ.y, sF.y, .03));
      sJ = max(sJ, sOn * (1. - smoothstep(.5 * max(.02, 2. * sEdgeStep), max(.02, 2. * sEdgeStep), abs(soraKerbEdge - ${KERB_STONE_END.toFixed(3)}))) * soraSlabKeep(sEdgeStep / .3));
      vec2 sCell = floor(sQ) + vec2(sStone * 37.);
      float sKeep = sOn * soraSlabKeep(max(sF.x, sF.y)) * sTravel;
      // Granite kerb stones light grey with a speckle; the flags a cooler concrete grey.
      vec3 sGrey = vec3(dot(diffuseColor.rgb, vec3(.3, .55, .15)));
      diffuseColor.rgb = mix(diffuseColor.rgb, sGrey * (sStone > .5 ? vec3(1.02, 1.02, 1.04) : vec3(.9, .93, .97)), sOn * .8);` : /* glsl */ `
      // urban-paving.ts's frontage: its 45 cm flags (soraSlab, its joints already darkened), concrete only.
      vec2 sQ = soraSlab, sF = soraSlabStep;
      float sOn = soraUrbanPavingWeight;
      float sJ = soraSlabJoint * sOn;
      vec2 sCell = floor(sQ);
      float sKeep = sOn * soraSlabDetail;
      vec3 sGrey = vec3(dot(diffuseColor.rgb, vec3(.3, .55, .15)));
      diffuseColor.rgb = mix(diffuseColor.rgb, sGrey * vec3(.92, .94, .98), sOn * .6);`;
  return /* glsl */ `{
      ${kind === 'kerb' ? 'float sAlongStep = max(fwidth(soraKerbAlong), 1e-4), sEdgeStep = max(fwidth(soraKerbEdge), 1e-4);' : ''}
      ${coords}
      float sTone = mix(.5, soraPavingHash(sCell + 5.3), sKeep);
      diffuseColor.rgb *= mix(1., (.9 + .2 * sTone) * (1. - .45 * sJ), sOn);
      // In a downpour a sunken flag stands in water, filled from its middle out; the joints hold water first.
      vec2 sIn = abs(fract(sQ) - .5);
      // Where a flag spans few pixels its puddle fades to the average (a fifth of the flags, half of each) so it cannot flicker.
      float sSoak = smoothstep(.82, 1., soraRealWet), sDetail = sKeep / max(sOn, 1e-3);
      float sSunk = step(soraPavingHash(sCell + 9.1), .2) * (1. - smoothstep(.3, .46, max(sIn.x, sIn.y)));
      // Worn low spots across the flags (1-2 m, no grid, so no travel fade): standing water at any speed, about a tenth.
      vec4 sWear = soraRGNoiseTex(cW.xz / 1.4 + vec2(3.7, -8.2), cFoot / 1.4);
      float sLow = smoothstep(.72, .76, sWear.x + .04 * sSoak);
      float sPuddle = sOn * ${kind === 'kerb' ? '(1. - sStone) * ' : ''}sSoak * max(sLow, mix(.1, sSunk, sDetail));
      // Round 27, seventh pass: a joint is wet grit in a groove under a concave meniscus, dark, and what it mirrors is
      // the groove's own walls (soraRealCoverGroove takes its share of the film's reflection away, below): between the
      // flags' films the joints read as darker wet lines, in the reflections as well as the albedo. Standing water
      // drowns them.
      // (coverSoak 0: the second pass's joints, standing water as soon as the road is wet.)
      float sJointWet = sJ * smoothstep(.25, .6, soraRealWet) * cUp;
      sPuddle = max(sPuddle * cUp, .8 * sJointWet * (1. - soraRealCoverSoak));
      soraRealCoverGroove = sJointWet * (1. - sPuddle) * soraRealCoverSoak;
      // Grit catches in the porous shoulders of the joints. Wear at metre
      // scale survives when the smaller repeating grid fades out at speed.
      // The back of the forecourt can be soil. Keep it out of the mirror.
      vec2 sGrit = soraRGNoiseTex(cW.xz * 6.75, cFoot * 6.75).xw;
      float sDust = (.25 + .75 * sWear.w) * (.35 + .65 * sGrit.y);
      float sStain = sOn * (.22 * sDust + .21 * sJ) * (1. - .86 * sPuddle);
      diffuseColor.rgb *= 1. - vec3(.81, .96, 1.19) * sStain;
      // Dry concrete at the edge of the road is stained by wheel spray.
      // Individual flags retain different amounts of silt after drying.
      float sSilt = .19 + .22 * sDust + .17 * (1. - sTone) + .12 * sJ;
      diffuseColor.rgb *= 1. - sOn * sSilt * (1. - cFilm);
      // Ten winters of traffic leave a dry flag a mid grey. New-cement albedo burnt out to cream under a low sun.
      diffuseColor.rgb *= 1. - soraRoadPhoto * sOn * (1. - cFilm) * vec3(.52, .52, .5);
      float sPorous = smoothstep(.37, .83, sGrit.x * .57 + sWear.w * .43 + .21 * sJ);
      // The smoothest film on a polished lip stays glossy. Water in
      // coarse, dirty stone scatters strongly until a puddle covers it.
      float sGrain = ${kind === 'kerb' ? 'mix(.235, .16, sStone)' : '.235'};
      roughnessFactor += sOn * cFilm * (.008 + sGrain * sPorous + .07 * sDust);
      ${kind === 'kerb' ? /* glsl */ `
      // Traffic splash stains the vertical face from the gutter up. The
      // exposed bevel stays pale, interrupted by small nicks in the stone.
      float sLip = smoothstep(.242,.269,soraKerbBand) * (1. - smoothstep(.302,.325,soraKerbBand));
      float sMud = 1. - smoothstep(.131,.274,soraKerbBand + .04 * (sWear.w - .5));
      diffuseColor.rgb *= 1. + sOn * sStone * (.27 * sLip * (.4 + sGrit.y)
        - vec3(.48,.55,.64) * sMud * (.56 + .43 * sGrit.x));
      ` : ''}
      float sDim = mix(1., .6, sPuddle) * mix(1., .4, soraRealCoverGroove);
      diffuseColor.rgb *= sDim;
      soraRealCoverKeep *= sDim;
      roughnessFactor = mix(roughnessFactor, .018, sPuddle);
      cFilm = max(cFilm, sPuddle);
      soraRealWetCover = max(soraRealWetCover, sPuddle);
      // Each flag a hair out of level (about 0.4 degrees): its film breaks the reflections flag by flag.
      cSlabSlope = (vec2(soraPavingHash(sCell + 1.7), soraPavingHash(sCell + 3.1)) - .5) * .014 * sKeep * cFilm * (1. - sPuddle);
    }`;
}

/** The road's covers by kind (concrete gutter, granite kerb and concrete flags). */
export const REAL_COVERS = {
  // Running water in the channel stays smooth. Rain on the larger
  // stone and concrete pores scatters a broader, dimmer shop reflection.
  gutter: { dry: .85, wet: .11, darken: .15, albedo: .8, key: 'gutter' },
  kerb: { dry: .82, wet: .13, darken: .06, albedo: .78, key: 'kerb', tactile: true, slabs: 'kerb' },
  paving: { dry: .9, wet: .145, darken: .12, key: 'paving', slabs: 'urban' },
} as const satisfies Record<string, RealCover>;
/** The second pass's darkening (option coverSoak 0, for A/B). */
const REAL_COVERS_SECOND_PASS = { gutter: .45, kerb: .36, paving: .36 } as const;
