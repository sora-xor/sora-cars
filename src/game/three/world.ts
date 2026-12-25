import { decorateOilSlick, setOilSlickWet } from './real/oil-slick';
import { opaqueOrder } from './real/opaque-order';
import * as THREE from 'three';
import './driving-assets';
import { ManagedTextureLoader } from './asset-texture-loader';
import type { RaceState } from '../engine';
import type { RenderOptions, ReplayCamera } from '../renderer';
import { CockpitCamera } from './real/cockpit';
import { cabinLightField } from './real/cabin-light';
import { realTubeLights, realWallLamps } from './real/city';
import { rearUniforms } from './real/rear-view';
import { bladeTime, wiperAngle } from './real/wipers';
import type { CompiledStreetTrack } from '../street/track';
import type { StreetRenderState, StreetRenderOptions } from '../street/renderer';
import { CONTROL, LIVERIES, modulo } from '../rules';
import { clubItem, clubLivery } from '../catalog';
import { periodStreetObjects, periodStreetTrack } from '../street/period-road';
import { autumnCrown, avenueSpacing, avenueTree, floweringDensity, irohazakaCanopy, irohazakaStand, irohazakaVerge, irohazakaVista, kerbCrossingClear, plantingSite, woodlandDensity, woodlandTree } from './period-planting';
import { hakoneFurniture, hakoneRoadside, inOhiradaiCurve } from './period-city/hakone-roadside';
import { MOUNTAIN_BLOSSOM, nikkoFrontage } from './period-city/yasukawa-plan';
import { kiyotakiOpening } from './period-city/kiyotaki-sites';
import { daiyaGround, daiyaRoadside } from './period-city/daiya-plan';
import { yasukawaGround } from './period-city/yasukawa-plan';
import { inKanaya, kanayaGround } from './period-city/kanaya-plan';
import { acrossGorge, hakoneGround } from './period-city/hakone-ground';
import { yumotoGround } from './period-city/yumoto-plan';
import { roadPlantingClear } from './period-city/planting';
import { courseStops, stopPlantingClear } from './period-city/noriba';
import { kasugaBasin, kasugaGlade } from './period-city/kasuga-hollow';
import { hibiyaEntrance } from './period-city/hibiya';
import { irohaOpening } from './period-city/iroha-sites';
import { naraOpening } from './period-city/nara-sites';
import { kyotoOpening } from './period-city/kyoto-sites';
import { aizuOpening } from './period-city/aizu-walk';
import { approachAt, fixtureStation } from './period-city/fixtures';
import { roadSection } from '../road-sections';
import { continuousLines, paintRoadLines } from '../road-lines';
import { createCarModel, type CarModel } from './car';
import { driverCast } from './driver-cast';
import { createBuilding, createApartment, createTree, createStreetLamp, createSign, setFloweringCrown, setSignGlow, setWindowLights } from './scenery';
import { createCinematicPass, RACE_TONE_MAPPING, RACE_TONE_MAPPING_EXPOSURE } from './cinematic';
import { createPixelArtPass } from './pixel-art/pass';
import { publishRealFrame, realFrame, releaseRealFrame } from './real/frame';
import { createRealPass, type RealPass } from './real/pass';
import { PASS_KEY_AZIMUTH } from './real/sunrise';
import { chaseOpacity, chaseShoulder, gridOpacity, hairpinCorrection, pagodaApproach, startingLens, streetLens } from './real/chase';
import { illustratedApproach } from './period-city/riverside';
import { censusOf } from './real/scene-census';
import { brakeLamp } from './real/brake-lamp';
import { carLayerInputs, carLayerSupersample, carsOptions, realSprayLight, skyLightShare, vehicleLampLevel } from './real/car-layer';
import { ParkedCars } from './real/parked-cars';
import { plateRegion } from './real/parked-plates';
import { lightOptions, REAL_POOL_AHEAD, RealLighting, realSpotLevel } from './real/light';
import { realLight as realLightState } from './real/light-state';
import { streetExposure } from './real/story-ink';
import { tradeLightColour } from './period-city/shop-light';
import { MAX_GROUND_EMITTERS, MAX_HAZARDS, type GroundEmitter, type GroundHazard } from './pixel-art/surfaces';
import { createClusteredLighting } from '../../poc/clustered-lighting';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { scannedSurface, scannedSurfacesReady } from './surfaces';
import { getPicture, getPixelFinish, isRealPicture, setDrawablePictures } from './graphics';
import { picturesFor, probeLayouts } from './picture-support';
import { CAR_DETAIL, loadDetailedCarFleet, setDetailedCarNight } from './asset-car';
import { soraEmblemTexture, soraStripTexture, soraWordmarkTexture } from './sora-emblem';
import { TailStreaks } from './tail-streaks';
import { loadDetailedScenery } from './asset-scenery';
import { addGuardrailRun, approachRailSpan, createRoadsideInfrastructure, crossingRailSpan, guardrailGeometry, pedestrianRail, PedestrianRails } from './infrastructure';
import { clearGiEmitters, courseGiLampHeads, decorateWorldGi, giSpotLevel, setGiSpotLayers, GI_EMITTERS, GI_LAMPS, GI_SHOPS, GiEmitterSelection, setGiEmitter, STREET_LAMP, worldGi } from './world-gi';
import { streetPresentation } from '../street/presentation';
import { createDrivingEffects, SPRAY } from './driving-effects';
import { createCrashEffects, type DebrisGround } from './crash-effects';
import { createCarDamage, dentRoom, type CarDamageView } from './car-damage';
import type { DriveEvent } from '../drive/race';
import type { CarBody } from '../drive/parts';
import { originalHarborStation, SHINKO_1986, shinkoStation, type ArcadeRoadRevision } from '../arcade-geography';
import { courseDrawing, type DriveCourse } from '../drive/course';
import { arcadeCourse as arcadeDriveCourse, arcadeDriveEnvironmentAt, localArcadeCourse } from '../drive/setup';
import { createUnderstory, retainedPlantHeights, type UnderstoryField, type UnderstoryPatch } from './undergrowth';
import { createSlopeTerrain, createTerrain, setTerrainRelief, terrainAutumnGolden, terrainGroundMaterial, terrainHeightAt, type SlopeTerrain } from './terrain';
import { mountainChannels } from './period-city/mountain-bridge';
import { createUrbanGround } from './urban-ground';
import { createArcadeGround, createArcadeGroundField } from './arcade-ground';
import { createUrbanPavingMaterial, pavedFrontage } from './urban-paving';
import { TreeBatch } from './tree-batch';
import { NearbyFoliage } from './real/nature-ha';
import { ForestMass } from './forest-mass';
import { CANOPY_GAP_SHARE, setCanopyGapLight, setCanopyGapShare } from './canopy-gaps';
import { VehicleAmbientOcclusion } from './vehicle-ambient';
import { loadShopProps } from './shop-props';
import { createDuskEnvironment } from './dusk-environment';
import { createStreetscape, selectStreetscape, streetscapePlantingClear, type StreetscapeLayout, type StreetscapePlacement } from './streetscape';
import { createCityBlocks, selectCityBlocks, cityBlocksPlantingClear, type CityBlockLayout } from './city-blocks';
import { CityBlockBatch } from './city-block-batch';
import { createGroundHeightSampler } from './ground-sampler';
import { createCityPlots, CityPlotBatch, cityPlotsPlantingClear, type CityPlotLayout } from './city-plots';
import { installSpotlightEarlyOut, prepareSpotlightEarlyOut } from './spotlight-shading';
import { cacheVectorUniforms } from './vector-uniforms';
import { ArchitectureAmbient } from './architecture-ambient';
import { CityGardenBatch, createCityGardens, type CityGardenLayout } from './city-gardens';
import { decorateRoadFinish, shareSpecularLimits, type RoadFinish } from './road-finish';
import { StreetPoolField } from './street-pools';
import { decorateRealAsphalt, decorateRealCover, REAL_COVERS, realRoadOneWay, setRealRoadCrossings, setRealRoadMarks, updateRealGround, updateRealRoadLamps } from './real/road';
import { setRealGroundTravel } from './real/road-glsl';
import type { TyreWater } from './real/tyre-water';
import { buildRealRoadFurniture, railStationCount } from './real/road-furniture';
import { limitRoadDraw } from './real/probe-ranges';
import { RailStations } from './rail-stations';
import { loadSpeakers } from './real/hibiki';
import { ClubBanners, clubSite, pipeClubSite } from './real/club-banners';
import { decorateRealRail, RAIL_STEEL, railDayShare, setRailBeam } from './rail-finish';
import { attachShopfront, setShopfrontGlow, shopfrontReady } from './shopfronts';
import { createLocalCarReflections } from './reflections';
import { createPaintedSky, type RacingSkyMood } from '../../poc/painted-sky';
import { ART_SHORT_SIDE, pixelArtGrid } from './pixel-art/grid';
import { ARCADE_1986_STREET, ARCADE_DISTANT, MOAT, MovingFarLights, PeriodCity, QUAY, moatWidth, periodCityGroundCut, periodFarLandmarks,
  periodCityOpenRuns, periodCityRouteFrame, setPeriodCityLampHeads, setPeriodCityLighting,
  type CityFixture, type PeriodDistrict } from './period-city';
import { streetScene, type StreetScene } from './period-city/street-scenes';
import { cityNight, periodCityClock, setPeriodCityGolden } from './period-city/materials';
import { arcadePeriodScenery, deckOrTaper, mountainDeckSection, periodCityForestVegetationGround, shinkoYardSky, TOKYO_1986_STREET, type PeriodApproach, type PeriodLocals } from './period-city/layout';
import { SIGN_REGIONS } from './period-city/signs';
import { crownDusk, crownDuskGlsl, crownLight, crownLightGlsl, crownThin, crownThinGlsl, crownTranslucencyGlsl, LEAF_HASH_GLSL, leafGrowthGlsl, roadsideLeafGrowth } from './autumn-foliage';
import { CarFleet, plateTexture, raceNumberTexture } from './period-cars/fleet';
import { pavingUniforms } from './paving-joints';
import { StreamPrograms, compileFor, forWarmSpotLayouts, materialTextures, programsNearUnitLimit, releaseRendererHolds, shadowCasterBatches, waitForShaderPrograms, type ReadyShaderProgram } from './shader-warmup';
import { assetUrl } from '../../asset-url';
import { buildColours, type CarBuild } from '../car-builds';
import { dawnSunLight, snapShadowTarget, type SunLightState } from './sun-light';
import { useFirstCorner } from './flat-corner';
import { dimBrokenHeadlights, placeHeadlights } from './headlight-pose';
import { createRaceGovernor, type RaceGovernor } from './race-governor';
import { updateRaceMatrices } from './scene-matrices';
import { createRealFloweringTree, createRealForestTree, createRealStreetTree, kerbBedFootprint, realFloweringKind, realForestKind, realKerbRow, realNatureTexturesLoading, setKerbTree, setRealMoatCurbTree, setStreetSpecies, updateRealNature, type KerbBed } from './real/nature-trees';
import { GROUND_FROM, GroundCover } from './real/nature-ground';
import { decorateRealFarAutumn } from './real/nature-farland';
import { PondEdges, pondShore } from './real/nature-pond';
import { decorateRealWater, setRealHarborWater } from './real/nature-water';
import { CherryWind } from './real/cherry-wind';
import { hasRoadBlossom } from './real/road-petals';
import { illustratedPort } from './period-city/port-fronts';
import { portSkyline } from './real/port-skyline';

// Three's +Z-forward models have +X on the driver's LEFT. Native racing
// coordinates are right-positive. Convert once at the boundary: west = +X,
// north = +Z, and native lateral/yaw are negated. Rotations retain positive
// scale so car liveries, signs, normals and shadows remain correctly oriented.
interface Pose { x: number; y: number; z: number; heading: number; width: number; p: number }
interface Course { storySummer?: boolean; periodWidths?: true; roadRevision?: ArcadeRoadRevision; key: unknown; length: number; circuit: boolean; poses: Pose[]; style: number;
  /** An Arcade course drawn on its real road's plan (the driving model's course): its bends fold back on themselves
   * at hairpins, so its ground is built as a grid around the road rather than as strips beside it. */
  real?: boolean }
interface VisualCar { retired?: boolean; p: number; lateral: number; yaw: number; slip: number; speed: number; color: string; accent?: string; aero?: boolean; boosting: boolean; braking: boolean; steer: number;
  actor: number;
  /** Driving model only: damage points (100 wrecks), detached-part mask and a wreck still on the road. */
  damage?: number; detached?: number; wreck?: boolean;
  /** Crush, hanging panels and bent wheels (drive/parts.ts). */
  body?: CarBody;
  /** The car's body and parts (car-builds.ts); none draws the factory hachiroku. */
  build?: CarBuild }
interface Hazard { id: string; kind: 'tree' | 'sign' | 'oil'; p: number; lateral: number; halfWidth: number; halfLength: number; broken: boolean }
interface ShopAreaLightSlot { fixtureId: string | null; gain: number }
const TAU = Math.PI * 2;
const asset = (name: string) => assetUrl(`assets/${name}`);
const clamp = THREE.MathUtils.clamp;

// Race mood, matched to the cutscene art: violet only in the sky and air,
// warm amber practicals, damp reflective asphalt, charcoal foreground shade.
// One daylight value (0 night .. 1 sunrise) drives the lights and the sky.
/** Dusk on the daylight scale; Tokyo's chapters sweep night -> dusk -> sunrise through it. */
const DUSK_DAYLIGHT = 0.45;
/** Dry roads stay damp enough to mirror lamps; rain saturates them. */
/** Tokyo's night road: freshly rained on, mirroring the lamps and signs (the user's rain-night target). */
const DAMP_ROAD_WETNESS = 0.85;
/** Toward sunrise the road dries to this dampness (sunrise-wide's road is dry, dark asphalt). */
const SUNRISE_ROAD_WETNESS = 0.2;
/** Soft ceilings on the key light's road specular (road-finish.ts): a warm
 * sheen at dusk, never a blown glare disc under the low sunrise. */
const KEY_ROAD_SPECULAR_DUSK = 0.3;
const KEY_ROAD_SPECULAR_SUNRISE = 0.06;
/** A late-day route's golden hours: the low sun's glare sheen on the dry asphalt ahead (its repaints). */
const KEY_ROAD_SPECULAR_GOLDEN = 0.2;
/** In the pixel-art finish the spot lights' road specular gets a soft ceiling
 * too (refine round 2): their smooth highlights read as airbrushed blobs, and
 * the pass draws lamp reflections itself (dashed columns, flecks). Clean keeps
 * the full highlights. Linear radiance before exposure. Refine round 4: 0.01
 * (was 0.12): the lamps' overlapping highlights lit a damp dusk road as an even
 * grey sheen (road L median 0.34 against the dusk repaint's 0.23; 0.28 now),
 * where the repaints keep it navy under the pass's own streaks. */
const PIXEL_ROAD_SPOT_SPECULAR = 0.01;
/** Road albedo: lifted for Neutral's toe at night and dusk, darker asphalt
 * under the low sunrise so the key-lit road stays below the lit subjects. */
const ROAD_ALBEDO = new THREE.Color('#b8b6bc');
const ROAD_ALBEDO_SUNRISE = new THREE.Color('#b6b2ba');
/** A late-day route's dry asphalt in the golden hours: a light neutral grey, warmed by the low sun where the camera
 * faces it (a warm albedo turned the road gold where the camera looks away from the sun, and its repaint paints it cool
 * grey-violet). */
const ROAD_ALBEDO_GOLDEN = new THREE.Color('#c6c2c6');
/** Extra hemisphere fill, key light and shadow opening in a late-day route's golden hours. A route whose own hills hide
 * the sun (its sunHeight) takes no extra key: November 1, Irohazaka's far-land grid has the ridges toward the sun rising
 * above it the whole climb, and its true-light repaints keep the road cool grey and the maples crimson in their shade
 * (region scores against them: maples 0.342 to 0.177, bends 0.297 to 0.285; a quarter of the extra key 0.206 and 0.278). */
// Finish pass (November 11): the extra key 2 -> 2.8. With the shadows closed (GOLDEN_SHADOW_OPEN_BEHIND) the low sun
// reads as the cutscenes paint it: long shadows from the cars, rails, lanterns and trees across a sunlit road. 3.6
// looked the same but for more glare on pale walls and Wakakusa's lawn.
const GOLDEN_FILL = 0.3, GOLDEN_KEY = 2.8, GOLDEN_SHADOW_OPEN = 0.45;
/** A spring dawn's extra hemisphere fill (Nikko's Sakura Pass, Tokyo's last chapter). November 1: the true-light dawn
 * mockups keep the road, pavements and fronts lighter than ours stood (road OKLab L 0.22-0.29 against 0.23-0.43); region
 * scores Tokyo laps 0.8, 0.7, 0.6 and Nikko 0.306, 0.305, 0.244, 0.235 to 0.262, 0.269, 0.243, 0.200. The golden hours'
 * raised key with half their extra key scored better (0.252, 0.270, 0.225, 0.175), but its crisp branch shadows across
 * the near road blinked in motion (Nikko's near road 2-4% to 9-11% of its pixels; at 20 degrees or with open shadows
 * still 6-10%), where this fill adds about one point. */
// Finish pass (November 11): 0.7 -> 1.25, with the environment lifted too (DAWN_ENVIRONMENT). Tokyo's dawn street lies
// in its buildings' shade and read as dusk: road OKLab L 0.27 against its mockup's 0.35, the whole frame 0.36 against
// 0.43; now 0.31 and 0.40, and Nikko's road 0.33 to 0.37 (its mockup 0.36). More fill adds no shadow edges.
const DAWN_FILL = 1.25, DAWN_ENVIRONMENT = 0.15;
/** The shadow opening with the low sun behind the camera (refine round 4: Nara's true-sun repaints paint the road and
 * verges sunlit, the long tree shadows across them light; at 0.45 the shadowed ground kept 40% of the key and the road
 * read near black). With the sun ahead the backlit ground stays as dark as the Irohazaka repaints keep it, and so does a
 * route whose own hills stand higher toward the sun (its sunHeight): Irohazaka's valley lies in their shade, and its
 * bends' repaint keeps the road cool and dark with the sun behind.
 * October 31: 0.55 (was 0.85). The crowns now let sun flecks through (canopy-gaps.ts), so the road under Nara Park's
 * maples is dappled rather than one solid shade; at 0.85 the shade kept 85% of the key and the flecks barely showed.
 * Nara Park's asphalt (lap 0.6) went from L 0.22-0.30 (p10-p90) to 0.22-0.34; the open streets barely change.
 * Finish pass (November 11): 0.12 (was 0.55). Half open, no shadow read at all: the lantern, the walkers, the rails and
 * the cars stood on evenly lit ground, where every golden-hour repaint and cutscene lays long shadows across the road
 * and pavement. Road flicker at 25 m/s: Nara Park 5.7% to 6.2% of its pixels, Sarusawa 2.4% to 3.2%. */
const GOLDEN_SHADOW_OPEN_BEHIND = 0.12;
/** A late-day route's lit rooms and shops in its golden hours, and how much brighter they glow (refine round 4: Nara
 * Sanjō's true-sun repaint lights the tea shop and the rooms above it against the low sun, where ours stood dark). */
const GOLDEN_WINDOW_SHARE = 0.9, GOLDEN_WINDOW_GAIN = 0.8;
/** How far the period city's lamps (globes, lanterns, lamp boxes) burn in a late-day route's golden hours, against the
 * night's (finish pass, round twelve). Off since refine round 4, when the shopping lamps' bare globes drew as white
 * clouds over the golden sky; with their caps and amber limbs (round nine) they glow as the repaints paint them, warm
 * lanterns down Sanjō-dōri where ours hung dark brown. At .7 they read pale cream. The road's light pools stay off. */
const GOLDEN_LAMPS = 0.45;
/** The key light's elevation (rad) in a late-day route's golden hours; the painted sun stays on the horizon. At 8-20
 * degrees the roadside trees' long shadows covered the whole road, which stayed dark under the repaints' sunlit asphalt
 * striped with tree shadows (Irohazaka's near road at 30 degrees: L median 0.45-0.50 against the repaint's 0.46). */
const GOLDEN_KEY_ELEVATION = 0.52;
/** How much of the sun the crowns answer (gold tips, light through the leaves: autumn-foliage.ts crownLight.z) on a
 * route whose own hills hide the sun (its sunHeight). Irohazaka's valley lies in the ridges' shade, and its true-light
 * mockups keep the maples crimson there; answering the stand-in key in full, its backlit maples frame read bright orange
 * (region score 0.348 against the October 31 mockup; 0.5 gave 0.304, 0.2 0.290 but its bends 0.256 against 0.246). */
const VALLEY_CROWN_SUN = 0.35;
/** Street lamps fade toward sunrise (the city switching off), keeping weak streaks. */
const SUNRISE_LAMP_GAIN = 0.45;
/** Their pools on the road fade further (refine round 2): at 45% they still
 * washed the sunrise road near the car warm brown (L0.40, h41), where
 * sunrise-wide's road is dark cool slate (L0.26, h293); the lenses keep 45%
 * for weak reflection streaks. */
const SUNRISE_POOL_GAIN = 0.15;
/** Street-lamp pools: a bright amber centre that falls away within ~12 m, so
 * lit asphalt reads as pools over dark violet-brown rather than a wash. */
const LAMP_POOL = { angle: 1.05, penumbra: 0.7, distance: 30 } as const;
/** Autumn maple crowns, tree by tree (the street routes' repaints: crimson, orange and gold). */
const MAPLE_TONES = [
  // Refine round 4: mostly crimson (the repaints' crowns are about 70% crimson, a little vermilion and orange); a third
  // each of crimson, orange and gold read two-thirds orange.
  { color: '#e04a30', emissive: '#8e2a1a' },
  { color: '#d8402c', emissive: '#882418' },
  { color: '#ea6030', emissive: '#96361a' },
  { color: '#e2502e', emissive: '#8e2c1a' },
  { color: '#f08a3a', emissive: '#a84a20' },
] as const;
/** Most direct light (scene-linear luminance of the diffuse) a lamp puts on the cherry crowns beside it at night. */
const BLOSSOM_DIRECT_CAP = 0.35;
/** The same for the street trees' leaves (refine round 4: lit in full by the lamps beside them, Kanda's kerb trees glowed
 * bright yellow, where every night repaint keeps its street trees dark green with a few lamp-lit leaves). */
const FOLIAGE_DIRECT_CAP = 0.08;
/** The same for their trunks and branches (refine round 4: lit in full beside a lamp, the office frame's kerb tree stood
 * as a bright orange trunk and boughs, where its repaint keeps the tree a dark mass with a faint warm side). */
const BARK_DIRECT_CAP = 0.08;
/** The ceiling by day (no effect: the sun lights the crowns in full). */
const DAY_DIRECT_CAP = 50;
/**
 * The tree assets' leaves and bark caps (capDirectDiffuse). Module-level: the assets' materials outlive a RaceWorld (a
 * picture change across real and not real builds a fresh world on the same page, Codex review #3), so they are
 * decorated once and every world drives the same uniforms.
 */
const FOLIAGE_CAP_UNIFORM = { value: DAY_DIRECT_CAP }, BARK_CAP_UNIFORM = { value: DAY_DIRECT_CAP };
/**
 * The autumn maples' crowns take the painted crown light the street-routes session's flora and authored trees use
 * (autumn-foliage.ts crownLightGlsl): the crown keeps its own crimson through light and shade, its sunlit leaves warm
 * toward gold and its highlights stay under the tone curve's shoulder, where plain lighting paled the lit sides to peach.
 * `amount` 0 for the cherries, which keep their own light. `leaves` (1 for maples, 0 for the cherries) passes the key
 * light through the leaves at any hour: at dusk, without the crown light, the rounded crowns' undersides sank to maroon
 * (Kyoto's torii avenue, crown L median 0.39 to 0.36 against its repaint's 0.54).
 */
/**
 * Lamp windows through the roadside crowns (finish pass, round fourteen). The race's street lamps hang their heads at
 * 6.6 m, half a metre beyond the road's edge, inside the band where the maples' crowns (4 m up and higher, reaching
 * 1-2 m over the road) stand as one wall along the avenue; seen down the road every head beyond about 20 m was hidden,
 * where the repaints line the avenue with lit lamps standing in front of the leaves (Kyoto's torii avenue). Each far
 * lamp head opens a small window, a little larger than its glow, through the leaves that stand between the camera and
 * it, from 30% of its distance in, as a painter draws the lamp over the foliage: a crown nearer the camera stays whole.
 * Per window: NDC x and y, view depth, radius in NDC y. Set for the race camera only (not the reflection probes).
 */
const LAMP_WINDOWS = 24;
const lampWindows = { value: Array.from({ length: LAMP_WINDOWS }, () => new THREE.Vector4()) };
const lampWindowCount = { value: 0 };
const lampWindowAspect = { value: 16 / 9 };
/** A window's radius: about the head's glow (m), and never under this many art cells; lamps nearer than LAMP_WINDOW_NEAR
 * show as they are. The lamp's light on the leaves round its window reaches LAMP_WINDOW_GLOW radii. */
const LAMP_WINDOW_METRES = .3, LAMP_WINDOW_CELLS = 1.5, LAMP_WINDOW_NEAR = 18, LAMP_WINDOW_FULL = 26, LAMP_WINDOW_GLOW = 2;
/** The lamp's light on those leaves (linear), scaled by the lamps' intensity each frame. At twice this and 2.6 radii the
 * lamps stood as large glowing orbs; without it as stark cream dots in the leaves. */
const lampWindowLight = { value: new THREE.Color() };
/** How far (window radii) that light reaches. */
const lampWindowReach = { value: LAMP_WINDOW_GLOW };
const LAMP_WINDOW_LIGHT = new THREE.Color(.8, .52, .28);
function mapleCrownLight(material: THREE.MeshStandardMaterial, amount: { value: number }, leaves: { value: number }): void {
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const baseKey = previousKey === THREE.Material.prototype.customProgramCacheKey ? () => previous.toString() : () => previousKey.call(material);
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.soraCrownLight = crownLight; shader.uniforms.soraMapleLight = amount; shader.uniforms.soraMapleLeaves = leaves;
    // Maple leaves drawn larger with distance (round thirteen); the cherries' petals carry no growth.
    shader.uniforms.soraLeafGrowth = roadsideLeafGrowth;
    shader.uniforms.soraLampWindows = lampWindows; shader.uniforms.soraLampWindowCount = lampWindowCount;
    shader.uniforms.soraLampAspect = lampWindowAspect; shader.uniforms.soraLampWindowLight = lampWindowLight;
    shader.uniforms.soraLampWindowReach = lampWindowReach;
    // Dusk on the maples, leaf by leaf (round eighteen: autumn-foliage.ts crownDuskGlsl).
    shader.uniforms.soraCrownDusk = crownDusk;
    // Round twenty: whole inner sprays folded away (autumn-foliage.ts crownThin).
    shader.uniforms.soraCrownThin = crownThin;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec4 leafCentre;\nuniform vec3 soraLeafGrowth;\nuniform float soraCrownThin;\nvarying vec4 vSoraClip;\nvarying float vSoraLeaf;\nvoid main() {')
      .replace('#include <begin_vertex>', `#include <begin_vertex>${leafGrowthGlsl('soraLeafGrowth')}${crownThinGlsl('soraCrownThin')}\n${LEAF_HASH_GLSL}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSoraClip = gl_Position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform vec3 soraCrownLight; uniform float soraMapleLight; uniform float soraMapleLeaves;
uniform vec4 soraLampWindows[${LAMP_WINDOWS}]; uniform int soraLampWindowCount; uniform float soraLampAspect; uniform vec3 soraLampWindowLight;
uniform float soraLampWindowReach; uniform vec4 soraCrownDusk;
varying vec4 vSoraClip;
varying float vSoraLeaf;
void main() {
  // Lamp windows (LAMP_WINDOWS): the leaves between the camera and a far lamp head, from 30% of its distance in, open
  // round it so it shows over the foliage.
  // Round them the lamp's light falls warm on those leaves, fading out by LAMP_WINDOW_GLOW radii.
  float soraLampGlow = 0.;
  for (int i = 0; i < ${LAMP_WINDOWS}; i++) {
    if (i >= soraLampWindowCount) break;
    vec4 soraWindow = soraLampWindows[i];
    if (vSoraClip.w > soraWindow.z - .5 || vSoraClip.w < soraWindow.z * .3) continue;
    vec2 soraOff = vec2((vSoraClip.x / vSoraClip.w - soraWindow.x) * soraLampAspect, vSoraClip.y / vSoraClip.w - soraWindow.y);
    float soraReach = length(soraOff) / soraWindow.w;
    if (soraReach < 1.) discard;
    soraLampGlow = max(soraLampGlow, 1. - smoothstep(1., soraLampWindowReach, soraReach));
  }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  // Lit by the lamp as its leaves turn amber toward the head: their own colour, and the lamp's beside it.
  vec3 soraLampAdd = (diffuseColor.rgb * .55 + vec3(.32, .2, .07)) * soraLampWindowLight * soraLampGlow * soraLampGlow;
  totalEmissiveRadiance += soraLampAdd;`)
      .replace('#include <opaque_fragment>', `${crownTranslucencyGlsl('soraMapleLeaves * soraCrownLight.z', 1)}
  if (soraMapleLight > 0.) ${crownLightGlsl('soraMapleLight', false)}
  ${crownDuskGlsl('soraCrownDusk.x * soraMapleLeaves', 'soraCrownDusk', 'vSoraLeaf', 'soraLampAdd')}
  #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `${baseKey()}:sora-maple-light-v9`;
}

/**
 * Caps a material's direct diffuse (scene-linear luminance) at `cap` after its own shader hooks (refine round 4), so a
 * lamp beside a crown lights it without blowing it out, and with `specular` its direct specular too (a lamp a metre
 * from a street tree glared off its leaves and bark); the material's own cache key is kept as a prefix.
 */
function capDirectDiffuse(material: THREE.MeshStandardMaterial, cap: { value: number }, key: string, specular = false): void {
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const baseKey = previousKey === THREE.Material.prototype.customProgramCacheKey ? () => previous.toString() : () => previousKey.call(material);
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    shader.uniforms.soraDirectCap = cap;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float soraDirectCap;\nvoid main() {')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { float direct = dot(reflectedLight.directDiffuse, vec3(.2126, .7152, .0722));
    if (direct > soraDirectCap) reflectedLight.directDiffuse *= soraDirectCap / direct;${specular ? `
    float glare = dot(reflectedLight.directSpecular, vec3(.2126, .7152, .0722));
    if (glare > soraDirectCap) reflectedLight.directSpecular *= soraDirectCap / glare;` : ''} }`);
  };
  material.customProgramCacheKey = () => `${baseKey()}:${key}`;
}
/** The harbour's lamp pools: a little wider than the other moods' but not a
 * wash (refine round 1: the 1.3 rad / 42 m cones lit the whole quay road
 * orange-brown, where harbor-wide keeps violet-grey ground between pools with
 * amber flecks near the lamps); the long wet columns come from the wetter road. */
const LAMP_POOL_HARBOR = { angle: 1.1, penumbra: 0.7, distance: 32 } as const;
/** Street-lamp lens (scenery.ts): emissive radiance at the moods' 620 cd, its
 * position in the lamp's frame, and the width of its reflection on wet asphalt
 * for the pixel-art lamp columns (the 0.45 m lens spread by the road's
 * roughness: narrower columns read as stacked glyphs rather than reflections). */
const LAMP_LENS = { radiance: 5, intensity: 620, position: new THREE.Vector3(0, 6.6, -1.28), width: 1.2 } as const;
type StreetLamp = THREE.Group & { head: THREE.Vector3; lens: THREE.Vector3; distanceSq: number; row: number };
/** Environment irradiance on upward ground per unit environmentIntensity (the
 * dusk HDR; an estimate, checked by comparing the pixel-art lit fraction with
 * a render whose pool lights are off), for the pixel-art lamp-pool reference. */
const GROUND_ENVIRONMENT = new THREE.Color(0.5, 0.45, 0.62);
/** Lit night windows, shopfront glow and backlit shop signs (R3 night value):
 * the share of existing window room backs lit (upper floors, ground-floor shop
 * windows), their emissive gain and cool (TV-blue, lavender) share, the
 * shopfront diffuser gain and the sign backlight, at night, dusk and sunrise.
 * Most at night, few toward sunrise (the city switching off). */
const WINDOW_LIGHTS = {
  // Refine round 4: more rooms lit, as the cutscene-style repaints of every course light them (the frames' warm-lit
  // share above the road measured 55-80% of theirs).
  night: { upper: 0.72, ground: 0.9, gain: 2, cool: 0.12, diffuser: 2.8, signs: 0.45 },
  // Refine round 4: more of the city already lit at dusk, as a cutscene-style repaint of the dusk race paints it. The
  // gains about the night's radiance once the pixel pass's day exposure (1.45) lifts them: brighter, the windows went
  // into the tone map's white shoulder and read cream, where the dusk repaints keep them deep amber.
  dusk: { upper: 0.45, ground: 0.65, gain: 1.15, cool: 0.1, diffuser: 1.9, signs: 0.28 },
  // Refine round 4: the cutscene-style sunrise repaints keep many rooms lit, warm against the cool morning walls.
  sunrise: { upper: 0.5, ground: 0.75, gain: 0.95, cool: 0.05, diffuser: 1, signs: 0 },
} as const;
const windowLights = (key: keyof typeof WINDOW_LIGHTS.night, dusk: number, morning: number) => THREE.MathUtils.lerp(
  THREE.MathUtils.lerp(WINDOW_LIGHTS.night[key], WINDOW_LIGHTS.dusk[key], dusk), WINDOW_LIGHTS.sunrise[key], morning);
/** The period city's signs are internally lit acrylic, brighter than the
 * classic enamel boards' backlight (WINDOW_LIGHTS signs). */
const PERIOD_SIGN_GAIN = 2.4;
/**
 * Round 23, the bounce light's emitters (world-gi.ts): the lit shop fronts (GI_SHOPS slots) and the lamp heads
 * (GI_LAMPS), the nearest to a point GI_AHEAD metres before the camera within their ranges. A shop front throws its
 * light out over its pavement from GI_SHOP_HEIGHT of its opening's height, over GI_SHOP_REACH metres; a lamp head lights
 * the bank, stone and crowns within GI_LAMP_REACH of it, less above its hood (GI_LAMP_SPREAD). The lights are scene-linear
 * at the emitter's foot.
 */
const GI_AHEAD = 14, GI_SHOP_RANGE = 70, GI_LAMP_RANGE = 80;
const GI_SHOP_REACH = 7.5, GI_SHOP_HEIGHT = .55, GI_SHOP_LIGHT = new THREE.Color(1, .6, .3), GI_SHOP_GAIN = 5;
const GI_LAMP_REACH = 11, GI_LAMP_SPREAD = .55, GI_LAMP_GAIN = 3;
const GI_DOWN = new THREE.Vector3(0, -1, 0);
/** The city's night (period-city `night`) at which the bounce light starts and at which it is full. */
const GI_NIGHT = [.3, .65] as const;
/**
 * Round 23 (dusk): the facade fill, world and screen-space, eases in later than the spill. At dusk (the city's night
 * about .61-.63: Tokyo dusk, Aizu's castle moat, Shijo) the repaints keep unlit walls near black under a bright sky,
 * so the fill there is about a fifth; Iimoriyama (.73) takes about .6, full night (1 and over) all of it.
 */
const GI_FILL_NIGHT = [.5, .9] as const;
/** Round 23's A/B switch for extinguishing all five shop fixtures, including their wet-ground paint. */
const GI_SHOP_SPOTS = 1;
/**
 * Shop fronts as wet-ground column emitters (pixel art): at most this many of the nearest, their warm light, its gain
 * against a street-lamp lens, the shop front's width (m) and the widest column (art cells).
 */
const SHOP_COLUMNS = 4, SHOP_COLUMN_COLOUR = new THREE.Color(1, .66, .36), SHOP_COLUMN_GAIN = .5, SHOP_COLUMN_WIDTH = 2.8, SHOP_COLUMN_CELLS = 16;
/** Lamps farther than this behind the camera's plane (m) take no reflection slot: the road they mirror in is out of view.
 * The nearest LAMP_COLUMNS lamps ahead take one each: ten a side at the lamps' 22 m, the columns' 220 m reach; the lit
 * shop fronts take the rest (up to SHOP_COLUMNS_MAX). */
const LAMP_BEHIND = 12, LAMP_COLUMNS = 20;
/** Shops nearer the camera than this along its view (m) stand beside it, their pavement out of view. */
const SHOP_COLUMN_AHEAD = 9;
/**
 * Shop fronts may take every emitter slot the lamps leave free, up to this many (refine round 4: on Hakone's and
 * Yokohama's streets, with fewer lamps, the road carried about half the warm reflected light of their cutscene-style
 * repaints).
 */
const SHOP_COLUMNS_MAX = 8;
/** A street lamp head's far light (period-city/far-lights.ts): linear HDR sodium gold, and the head's size (m). */
const LAMP_FAR_LIGHT = new THREE.Color(2.2, 1.25, .4), LAMP_FAR_LIGHT_SIZE = .55;
/** Its bulbs, lanterns and canopy lights toward sunrise. */
const PERIOD_SUNRISE_LAMPS = 0.3;
/** Landmark floodlights per unit of the sign backlight (night .45, dusk .28, sunrise 0). */
const PERIOD_FLOODLIGHTS = 1.1;
/** Night canopies (R3 night value): the mature trees' leaves take this much
 * more of the environment's sky light at night (1 by day), so they read as
 * dark teal crowns with structure instead of featureless black masses. Only
 * the foliage: facades keep their light (no lavender wash). */
const NIGHT_FOLIAGE_ENVIRONMENT = 2.2;
/** Rate of the weather transition (1/s); about 95% within two seconds. */
const WEATHER_RATE = 1.5;
/** Key light offset from its target: world-fixed azimuth, ~20 deg dusk
 * elevation. Its length keeps the shadow camera's near/far range. Before
 * Tokyo's final chapter the key swings through the east and down to ~8 deg,
 * then rises ~3 deg with the painted sun. Azimuths are in the world's XZ plane (X west, Z north): bearing B (degrees
 * from north) is (-sin B, cos B).
 * October 31: the sunrise stands at its true bearing, 88 (due east), where an early-April sun stands 8-11 degrees up
 * over Tokyo (it rises at 83); Tokyo races in cherry-blossom spring. It stood at 7, in the north, so the sun would enter
 * the chase view on the final chapter's north-west run, where the real sunrise lies behind and to the right. */
const KEY_DISTANCE = Math.hypot(52, 24, 38);
const KEY_AZIMUTH = Math.atan2(-38, -52);
const KEY_ELEVATION = Math.asin(24 / KEY_DISTANCE);
const SUNRISE_BEARING = 88 * Math.PI / 180;
const SUNRISE_AZIMUTH = Math.atan2(Math.cos(SUNRISE_BEARING), -Math.sin(SUNRISE_BEARING));
const SUNRISE_ELEVATION = 0.14;
/** The painted sun of a late-day street route (rad): on the horizon at the vanishing point, as every cutscene-style
 * repaint of those routes sets it (at SUNRISE_ELEVATION it stood 9-11 degrees up, behind the roadside crowns). The key
 * light keeps SUNRISE_ELEVATION, so the road keeps its golden light. */
const LOW_SUN_ELEVATION = 0.03;
/** How much of the lamp pools' direct light a soaked road loses at night (road finish pool dim). */
const NIGHT_ROAD_POOL_DIM = 0.8;
/** How much of the direct light and of the ambient a damp road loses at dusk (road finish pool and ambient dims). */
const DUSK_ROAD_DIM = 0.8, DUSK_ROAD_AMBIENT_DIM = 0.7;
/** Shortest signed turn from the dusk key to the sunrise (through the east). */
const SUNRISE_TURN = Math.atan2(Math.sin(SUNRISE_AZIMUTH - KEY_AZIMUTH), Math.cos(SUNRISE_AZIMUTH - KEY_AZIMUTH));
/** Equirect azimuth of the dusk HDR's warm sunset band (u ~0.61). Rotating
 * the environment by this minus the key azimuth keeps the warm band behind
 * the key light, so IBL and car reflections agree with the warm key. */
const HDR_WARM_BAND_ANGLE = (0.61 - 0.5) * TAU;
const MOOD = {
  fillSky: new THREE.Color('#a597c4'), fillGround: new THREE.Color('#3b2d27'),
  // A late-day route's golden hours: warm sky and bounce.
  fillGolden: new THREE.Color('#e8b07e'), fillGoldenGround: new THREE.Color('#6e4a2c'),
  fogNightDry: new THREE.Color('#3a2a4a'), fogDuskDry: new THREE.Color('#8a6a86'),
  fogNightWet: new THREE.Color('#352c4a'), fogDuskWet: new THREE.Color('#7a6a88'),
  // Under the Neutral tone map the dusk key reproduces the cutscenes' sunlit
  // white (#ecbd93, beige-peach) on white paint; oranger keys turn asphalt brown.
  keyMoon: new THREE.Color('#b3a6d9'), keyDusk: new THREE.Color('#ffcf98'),
  keySunrise: new THREE.Color('#ffbf80'), keyWet: new THREE.Color('#f0c49a'),
};
/**
 * A course's cutscene mood (approved by the user: one per Arcade track).
 * Data only: every value feeds the daylight machinery Tokyo's chapters use
 * (key colour and swing, painted sun, sky keyframes, fog, wet road).
 */
interface RaceMood extends RacingSkyMood {
  /** Fixed daylight (0 night, .45 dusk, 1 sunrise); null follows Tokyo's chapter clock. */
  readonly daylight: number | null;
  /** Signed turn (rad) from the dusk key azimuth to the sunrise the key swings to. */
  readonly sunTurn: number;
  /** Road wetness when dry, before the sunrise drying. */
  readonly damp: number;
  /** Street-lamp pools: colour, intensity (cd) and cone. */
  readonly lamp: THREE.Color;
  readonly lampIntensity: number;
  readonly lampCone: { readonly angle: number; readonly penumbra: number; readonly distance: number };
  /** A late-day street route's painted sun sets on the horizon (LOW_SUN_ELEVATION) as the key swings to it. */
  readonly lowSun?: boolean;
  /** Its painted sun's height (rad) where the horizon ahead stands higher (Irohazaka's mountains); LOW_SUN_ELEVATION otherwise. */
  readonly lowSunElevation?: number;
  /** A street route's share of upper and ground-floor windows lit at dusk (its repaints light nearly every one); absent: WINDOW_LIGHTS. */
  readonly windows?: number;
}
const sunTurn = (azimuth: number) => Math.atan2(Math.sin(azimuth - KEY_AZIMUTH), Math.cos(azimuth - KEY_AZIMUTH));
/** Arcade track index -> mood. */
const ARCADE_MOODS: readonly RaceMood[] = [
  // 0 Midnight Circuit, Hakone: radio-wide / beat-blackout night. Violet-indigo
  // sky with stars; the weak lavender moon leaves the amber lamps in charge.
  { daylight: 0, night: 'mountain', stars: 0.75, sunTurn: SUNRISE_TURN, damp: 0.6,
    lamp: new THREE.Color('#ffb065'), lampIntensity: 620, lampCone: LAMP_POOL },
  // 1 Harbor Run, Yokohama: harbor-wide night. Dark navy-plum sky, sodium
  // lamps and the wettest ground of the three.
  { daylight: 0, night: 'harbor', stars: 0.8, sunTurn: SUNRISE_TURN, damp: 0.85,
    lamp: new THREE.Color('#ffa24c'), lampIntensity: 520, lampCone: LAMP_POOL_HARBOR },
  // 2 Sakura Pass, Nikko: sunrise-wide. Peach and amber sky with the flat
  // cream disc ahead-left of the first climb (it stays in the chase view for
  // much of the lap), a low warm key with long shadows, and a drier road.
  { daylight: 1, night: 'mountain', stars: 0, sunTurn: sunTurn(PASS_KEY_AZIMUTH), damp: 0.45,
    lamp: new THREE.Color('#ffb468'), lampIntensity: 620, lampCone: LAMP_POOL },
];
/** Tokyo keeps its five-chapter night -> dusk -> sunrise progression. */
const TOKYO_MOOD: RaceMood = { daylight: null, night: 'city', stars: 1.5, sunTurn: SUNRISE_TURN, damp: DAMP_ROAD_WETNESS,
  lamp: new THREE.Color('#ffb065'), lampIntensity: 620, lampCone: LAMP_POOL };
const worlds = new WeakMap<HTMLCanvasElement, RaceWorld | null>();
/**
 * The picture family (real or not) a canvas's world last failed to build for: its cached null stands for that one. The
 * family asked for, not the one drawn (review 3 #10): a probe that found no drawable picture (a lost context) leaves
 * every picture compared as not real, which kept the null for every later choice.
 */
const failedFamilies = new WeakMap<HTMLCanvasElement, boolean>();
const requestedReal = () => getPicture() === 'real';
const streetCourses = new WeakMap<CompiledStreetTrack, Course>();
const summerStreetCourses = new WeakMap<CompiledStreetTrack, Course>();
const streetscapes = new WeakMap<Course, StreetscapeLayout>();
const cityLayouts = new WeakMap<Course, CityBlockLayout>();
const cityPlotLayouts = new WeakMap<Course, CityPlotLayout>();
const cityGardenLayouts = new WeakMap<Course, CityGardenLayout>();

/** The route sector at a progress on a street course. */
function sectorsFor(course: Course): (p: number) => number {
  const samples = (course.key as CompiledStreetTrack).samples;
  return p => {
    const mm = modulo(p, course.length) * 1000;
    let lo = 0, hi = samples.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >>> 1; if (samples[mid]!.progressMm <= mm) lo = mid; else hi = mid - 1; }
    return samples[lo]!.sector;
  };
}
/** The period city's district on each side of a street course, by route sector. */
function districtsFor(course: Course): (p: number, side: -1 | 1) => PeriodDistrict {
  const scene = sceneFor(course), table = scene?.districts;
  if (!table) return () => 'kanda';
  const sector = sectorsFor(course), overrides = scene.overrides ?? [];
  return (p, side) => {
    // A stretch whose open ground differs from its sector's (Hibiya Park, the Diet's front garden).
    const lap = course.circuit ? modulo(p, course.length) : p;
    const override = overrides.find(item => item.side === side && lap >= item.from && lap < item.to);
    if (override) return override.district;
    const row = table[sector(p)] ?? table[0]!;
    return side < 0 ? row.right : row.left;
  };
}
/** A street route's own people and animals, by route sector (street-scenes.ts `locals`). */
function localsFor(course: Course): (p: number) => PeriodLocals | null {
  const locals = sceneFor(course)?.locals;
  if (!locals?.length) return () => null;
  const sector = sectorsFor(course);
  return p => { const s = sector(p); return locals.find(local => local.sectors.includes(s)) ?? null; };
}
/** A street course's dressing; Arcade courses (numeric keys) have none. */
function sceneFor(course: Course): StreetScene | undefined {
  return typeof course.key === 'number' ? undefined : streetScene((course.key as CompiledStreetTrack).id, course.storySummer, isRealPicture());
}
const sceneMoods = new WeakMap<StreetScene, RaceMood>();
/** The light for a street route at a tick: Tokyo's chapter arc, or the route's own daylight keys. */
function streetLight(track: CompiledStreetTrack, tick: number): { readonly mood: RaceMood; readonly daylight: number } | null {
  const scene = streetScene(track.id); if (!scene) return null;
  const chapter = streetPresentation(track, tick), keys = scene.mood.daylight;
  if (keys === 'dawn-arc') return { mood: TOKYO_MOOD, daylight: THREE.MathUtils.smoothstep(chapter.dawn, 0, 1) };
  let mood = sceneMoods.get(scene);
  if (!mood) {
    mood = { daylight: null, night: scene.mood.night, stars: scene.mood.stars,
      sunTurn: scene.mood.sun === undefined ? SUNRISE_TURN : sunTurn((scene.mood.sun + 90) * Math.PI / 180), lowSun: scene.mood.sun !== undefined,
      lowSunElevation: scene.mood.sunHeight === undefined ? undefined : scene.mood.sunHeight * Math.PI / 180,
      windows: scene.mood.windows, ridges: scene.mood.ridges, ridgeHeight: scene.mood.ridgeHeight,
      damp: scene.mood.damp,
      lamp: new THREE.Color(scene.mood.lamp), lampIntensity: 620, lampCone: LAMP_POOL };
    sceneMoods.set(scene, mood);
  }
  const from = keys[Math.min(chapter.index, keys.length - 1)] ?? 0, to = keys[Math.min(chapter.index + 1, keys.length - 1)] ?? from;
  return { mood, daylight: from + (to - from) * chapter.progress };
}

const drivenCourses = new WeakMap<DriveCourse, Course>();
const summerDrivenCourses = new WeakMap<DriveCourse, Course>();
/** Draw the road selected by the race or replay. Native RaceV1 uses its archived profile, and new
 * local Harbor Run races use the reconstructed pier. Both express progress and lateral offset in metres. */
function drivenCourse(id: number, drive: DriveCourse, storySummer = false): Course {
  const cache = storySummer ? summerDrivenCourses : drivenCourses;
  const cached = cache.get(drive); if (cached) return cached;
  const course: Course = { key: id, storySummer, periodWidths: drive.periodWidths, roadRevision: drive.roadRevision, length: drive.finish, circuit: false, poses: courseDrawing(drive).map(pose => ({ ...pose })), style: id,
    real: drive.topology === 'sprint' };
  cache.set(drive, course); return course;
}
function streetCourse(track: CompiledStreetTrack, storySummer = false): Course {
  const cache = storySummer ? summerStreetCourses : streetCourses;
  const cached = cache.get(track); if (cached) return cached;
  const course = { key: track, storySummer, length: track.lengthMm / 1000, circuit: track.topology === 'circuit', style: streetScene(track.id)?.style ?? 3,
    poses: track.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, y: s.elevationMm / 1000,
      z: s.northMm / 1000, heading: -s.headingMicroturn * TAU / 1e6, width: s.halfWidthMm / 1000 })) };
  cache.set(track, course); return course;
}
/** The canvas fallback shares district boundaries, planting setbacks and
 * world coordinates with the 3D city. Its lateral axis points east. */
export function streetBackdrop(track: CompiledStreetTrack, storySummer = false) {
  const course = streetCourse(track, storySummer);
  const district = districtsFor(course);
  return {
    districtAt: (p: number, side: number) => district(p / 1000, side > 0 ? -1 : 1),
    clear: (east: number, north: number, radius: number) => roadPlantingClear(course, -east / 1000, north / 1000, radius),
  };
}

function poseAt(course: Course, progress: number): Pose {
  const p = course.circuit ? modulo(progress, course.length) : clamp(progress, course.poses[0]!.p, course.poses.at(-1)!.p);
  let lo = 0, hi = course.poses.length - 1;
  while (lo + 1 < hi) { const mid = (lo + hi) >>> 1; if (course.poses[mid]!.p <= p) lo = mid; else hi = mid; }
  const a = course.poses[lo]!, b = course.poses[hi]!, t = (p - a.p) / (b.p - a.p || 1);
  return { p, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t,
    heading: a.heading + (b.heading - a.heading) * t, width: a.width + (b.width - a.width) * t };
}
function carPitch(course: Course, progress: number): number {
  const rise = poseAt(course, progress + 2).y - poseAt(course, progress - 2).y;
  return -Math.atan2(rise, 4);
}
function point(p: Pose, lateral: number, up = 0, forward = 0): THREE.Vector3 {
  return new THREE.Vector3(p.x + Math.cos(p.heading) * lateral + Math.sin(p.heading) * forward,
    p.y + up, p.z - Math.sin(p.heading) * lateral + Math.cos(p.heading) * forward);
}

/** How far from the starting camera (m) the course warm-up uploads textures: what the race's first seconds draw. */
const FIRST_SECONDS_RADIUS = 400;

/** One triangle with an oil slick's attributes, so the shader warm-up compiles the slicks' film program. */
const OIL_FILM_SHAPE = new THREE.BufferGeometry();
OIL_FILM_SHAPE.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1], 3));
OIL_FILM_SHAPE.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
OIL_FILM_SHAPE.setAttribute('oilEdge', new THREE.Float32BufferAttribute([1, 0, 0], 1));
OIL_FILM_SHAPE.setIndex([0, 2, 1]); OIL_FILM_SHAPE.computeVertexNormals();

/**
 * Object3D.clone() drops custom shadow materials: carry them over mesh for mesh, so a knocked-down tree's shadow keeps
 * its leaf cutouts and canopy gaps (and the programs the shader warm-up built for them).
 */
function withShadowMaterials<T extends THREE.Object3D>(source: THREE.Object3D, clone: T): T {
  const meshes: THREE.Object3D[] = [];
  source.traverse(object => { if ((object as THREE.Mesh).isMesh) meshes.push(object); });
  let next = 0;
  clone.traverse(object => {
    if (!(object as THREE.Mesh).isMesh) return;
    const from = meshes[next++];
    if (!from) return;
    object.customDepthMaterial = from.customDepthMaterial;
    object.customDistanceMaterial = from.customDistanceMaterial;
  });
  return clone;
}

const sootCache = new Map<string, string>();
/** A wreck's paint, scorched and dulled. */
function sooty(color: string): string {
  let result = sootCache.get(color);
  if (!result) sootCache.set(color, result = `#${new THREE.Color(color).lerp(new THREE.Color('#231d1c'), 0.62).getHexString()}`);
  return result;
}

/** Round 23: how pixel-art frames paint the sky (RaceWorld.skyCells); 2, the same samples outside the multisampled pass, by default. */
const SKY_CELLS_DEFAULT = 2;

/** One WebGL scene per shared display canvas; both driving modes use the same real 3D assets. */
export class RaceWorld {
  readonly canvas = document.createElement('canvas');
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.12, 600);
  readonly pass;
  /** Hand-drawn pixel-art renderer (docs/pixel-art-renderer.md). */
  readonly pixelArt;
  private realPass: RealPass | null = null;
  private realRig: RealLighting | null = null;
  /**
   * The real picture's pass: a photorealistic world with pixel-art cars (src/game/three/real/). Created with a real
   * world, and never for pixel or clean (Codex review #11): they pay nothing for it.
   */
  get real(): RealPass {
    if (!this.realPass) {
      this.realPass = createRealPass(this.renderer, { output: this.output, surfaces: () => this.periodCity.surfaces,
        street: () => this.periodCity, forest: this.forestMass,
        shadowView: active => this.periodCity.shadowView(active),
        keyLight: this.keyLight, headlights: this.headlights, mounts: this.tailStreaks });
      this.realPass.setMovers(this.cars.map(model => model.group));
    }
    return this.realPass;
  }
  /** The real picture's light rig (real/light.ts): applied after the mood machinery while the real picture draws. */
  private get realLighting(): RealLighting { return this.realRig ??= new RealLighting(this.renderer, this.scene); }
  /** Round 23: the coupes' screen-space detail levels (asset-car.ts CAR_DETAIL): `.value = 0` draws every triangle. */
  readonly carDetail = CAR_DETAIL;
  /**
   * Round 23: the painted sky drawn ahead of the scene pass in pixel-art frames (painted-sky.ts beginArtCells), which
   * then only reads it: 2 paints it once per scene pixel (the samples of 7b75fd5f, outside the multisampled pass),
   * 1 once per art cell, 0 inside the scene pass as in 7b75fd5f. Aerial views always use the depth-tested scene pass.
   */
  readonly skyCells = { value: SKY_CELLS_DEFAULT };
  private readonly localCarReflections;
  private readonly paintedSky = createPaintedSky();
  // With Pixel finish on, both Arcade and Tokyo use the pixel-art renderer.
  // Comparison routes keep the earlier finishes: ?render=regions (display-
  // resolution regions), ?render=grouped (regions plus analytic light planes)
  // and ?render=cinematic (legacy 2x2 sampling). Pixel finish off is clean.
  private readonly renderingMode = new URLSearchParams(window.location.search).get('render');
  private readonly regionRoute = this.renderingMode === 'regions' || this.renderingMode === 'grouped';
  private groupedVisuals = false;
  private pixelArtActive = false;
  /** True while the real picture draws the frame (`?picture=real`). */
  private realActive = false;
  /** Camera view of the last real-picture frame; a change is a cut that resets its temporal history. */
  private realView: string | null = null;
  private readonly cockpit = new CockpitCamera();
  private followedCar = -1;
  /** Dec 7: steps the pixel-art picture down while drawn frames run late (race-governor.ts). */
  private frameGovernor: RaceGovernor | null = null;
  /** This frame is not of a race being driven (the menus' attract race, a pause): the governor does not time it. */
  private governorIdle = false;
  /** Camera view of the last pixel-art frame; a change is a cut that resets its temporal history. */
  private pixelArtView: string | null = null;
  private readonly groupedLighting = this.renderingMode === 'grouped' ? createClusteredLighting() : null;
  readonly effects;
  private tyreWater?: TyreWater;
  private readonly sprayGrades: number[] = [];
  /** Sparks, smoke, fire and broken-off panels from the local driving model. */
  readonly crash;
  private crashTime: number | null = null;
  /** Each car's dents, hanging panels and springs (car-damage.ts). */
  private readonly carDamage = new Map<CarModel, CarDamageView>();
  private readonly crashCarState: { detached: number; velocity: THREE.Vector3; position: THREE.Vector3 }[] = [];
  readonly flag: THREE.Texture;
  /**
   * The road surface per picture: the legacy one carries the pixel finish; the real one (real/road.ts), made on first
   * real use, carries a disabled finish under the wet asphalt. setCourse picks the picture's material together with its
   * ribbons (the real road's roadWidth, the legacy lane ribbons), so a switch in Settings never mixes them.
   */
  private readonly roadMaterials: { legacy: THREE.MeshStandardMaterial; real?: THREE.MeshStandardMaterial };
  /** The picture the road and the rails are built for (setCourse). */
  private roadReal: boolean;
  get roadMaterial(): THREE.MeshStandardMaterial { return this.roadReal ? this.roadMaterials.real! : this.roadMaterials.legacy; }
  private readonly roadFinish: RoadFinish;
  readonly keyLight = new THREE.DirectionalLight(MOOD.keyDusk, 1.3);
  readonly fill = new THREE.HemisphereLight(MOOD.fillSky, MOOD.fillGround, 0.14);
  readonly road = new THREE.Group();
  private wind: CherryWind | null = null;
  private port: ReturnType<typeof portSkyline> | null = null;
  readonly cars: CarModel[] = [];
  /** Each slot's car to its build: the period bodies and built hachiroku (period-cars/fleet.ts). */
  private carFleet: CarFleet | null = null;
  readonly buildings: THREE.Group[] = [];
  readonly trees: THREE.Group[] = [];
  readonly forest: THREE.Group[] = [];
  readonly woodland: THREE.Group[] = [];
  /** Cherry trees for Nikko's Sakura Pass and Chidorigafuchi (procedural blossom crowns). */
  readonly sakura: THREE.Group[] = [];
  private readonly blossom: THREE.MeshStandardMaterial;
  /** The crowns' tones (the first is `blossom`): one cherry pink, or autumn maple's crimson, orange and gold. */
  private readonly blossomTones: THREE.MeshStandardMaterial[];
  private momiji = false;
  /** Chidorigafuchi's progress range on Tokyo (route sector 2), where the cherries stand. */
  private sakuraRange: readonly [number, number] | null = null;
  /** A switchback route's single hillside, which also places its trees. */
  private slope: SlopeTerrain | null = null;
  private treeBatch?: TreeBatch;
  private readonly shoots?: NearbyFoliage;
  /** Round 25: the wooded stretches' massed forest (forest-mass.ts); built for the picture the GPU probe chose. */
  private readonly forestMass: ForestMass;
  /** Round 27, the real picture: grass, sasa, ferns and leaf heaps on the banks (real/nature-ground.ts). */
  private readonly groundCover = new GroundCover();
  private readonly pondEdges = new PondEdges();
  /** The mature trees' shared leaf materials (night canopy light). */
  private readonly foliageMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly vehicleAmbient = new VehicleAmbientOcclusion();
  private readonly architectureAmbient = new ArchitectureAmbient();
  private groundTextures: THREE.Texture[] = [];
  lightingTarget?: THREE.WebGLRenderTarget;
  readonly apartments: THREE.Group[] = [];
  readonly lamps: StreetLamp[] = [];
  private readonly lampMeshes: THREE.InstancedMesh[] = [];
  private readonly lightPools: THREE.SpotLight[] = [];
  private readonly shopLights: THREE.SpotLight[] = [];
  private readonly shopAreaLights: THREE.RectAreaLight[] = [];
  private readonly shopAreaLightSlots: ShopAreaLightSlot[] = [{ fixtureId: null, gain: 0 }, { fixtureId: null, gain: 0 }];
  /** Luminance of the two nearest visible shop tubes; zero disables the study. */
  shopAreaLightLuminance = 65;
  private readonly headlights: THREE.SpotLight[] = [];
  /** Lamp heads handed to the pixel-art ground stage each frame (reused). */
  private readonly groundEmitters: GroundEmitter[] = Array.from({ length: MAX_GROUND_EMITTERS },
    () => ({ position: new THREE.Vector3(), groundY: 0, color: new THREE.Color(), intensity: 0, width: LAMP_LENS.width }));
  private readonly groundAmbient = new THREE.Color();
  /** Oil slicks handed to the pixel-art ground stage each frame (reused). */
  private readonly groundHazards: GroundHazard[] = Array.from({ length: MAX_HAZARDS },
    () => ({ x: 0, z: 0, heading: 0, halfWidth: 0, halfLength: 0 }));
  private detailedHazardTree: ((seed: number) => THREE.Group) | null = null;
  private understory: UnderstoryField | null = null;
  readonly hazards = new Map<string, THREE.Object3D>();
  readonly fog = new THREE.FogExp2('#797087', 0.0048);
  readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private course: Course | null = null;
  private streetscape?: StreetscapeLayout;
  private cityLayout?: CityBlockLayout;
  private cityBatch?: CityBlockBatch;
  private cityPlotLayout?: CityPlotLayout;
  private readonly cityPlotBatch: CityPlotBatch;
  private cityGardenLayout?: CityGardenLayout;
  private readonly cityGardenBatch: CityGardenBatch;
  private cityGround?: (x: number, z: number) => number | null;
  /** The procedural 1986 city on street courses (docs/period-city.md);
   * ?city=classic keeps the earlier template city for comparison. */
  private readonly periodCity: PeriodCity;
  /** Round 27 CARS: the real picture's parked cars in the car parks' bays (real/parked-cars.ts). */
  private readonly parkedCars = new ParkedCars();
  private readonly classicCity = new URLSearchParams(window.location.search).get('city') === 'classic';
  private readonly cityFixtures: CityFixture[] = [];
  private readonly roadWindows: CityFixture[] = [];
  private periodDistrictAt: ((p: number, side: -1 | 1) => PeriodDistrict) | null = null;
  /** Three keys programs on the spot count. Only prepare layouts actually selected on this course and fleet. */
  private warmSpotLayout: 0 | 1 | 2 = 0;
  private streamPrograms = new StreamPrograms();
  private readonly initializedPrograms = new WeakSet<object>();
  private readonly spotWarmups = new Map<0 | 1 | 2, { state: 'loading' | 'ready' | 'failed' }>();
  /** Invalidates queued preparation when the course or fleet changes. */
  private warmGeneration = 0;
  private sceneryCell = NaN;
  private readonly rigidScenery = new WeakMap<THREE.Object3D, THREE.Matrix4>();
  /**
   * The instanced batches' groups (trees, secondary city blocks, plots, gardens): their meshes never move (the batches
   * write instance matrices only), so they are rigid scenery too. Round 26 CPU cut: their full matrix walk was .13 ms
   * of the frame's 1.27 ms (output/r26/perf/pipe-cpu-i.txt, the census). `rigidBatches` false restores the walk (A/B).
   */
  private readonly batchGroups = new WeakSet<THREE.Object3D>();
  static rigidBatches = true;
  private holdRigid(group: THREE.Object3D): void {
    group.updateMatrixWorld(true);
    this.rigidScenery.set(group, group.matrixWorld.clone()); this.batchGroups.add(group);
  }
  private understoryStart = NaN;
  /** Only the current window's seeds keep their sampled roots. */
  private plantHeights = new Map<number, number[]>();
  private lastTime = 0;
  private lastProgress = NaN;
  private speedEnvelope = 0;
  private boostEnvelope = 0;
  /** Smoothed rain state (0 dry, 1 raining) for the road, key and fog. */
  private weather = 0;
  private readonly keyDirection = new THREE.Vector3();
  private readonly paintedSun = new THREE.Vector3();
  /** The night ceiling on the lamps' direct light on the cherry crowns (capDirectDiffuse). */
  private readonly blossomDirectCap = { value: BLOSSOM_DIRECT_CAP };
  /** The night ceiling on the lamps' direct light on the street trees' leaves (capDirectDiffuse). */
  private readonly foliageDirectCap = FOLIAGE_CAP_UNIFORM;
  /** The night ceiling on the lamps' direct light on the street trees' trunks and branches (capDirectDiffuse). */
  private readonly barkDirectCap = BARK_CAP_UNIFORM;
  /** While the crowns are autumn maples, by day: how much of the painted crown light they take (mapleCrownLight). */
  private readonly mapleLight = { value: 0 };
  /** 1 while the crowns are autumn maples: their leaves pass the key light at any hour (mapleCrownLight). */
  private readonly mapleLeaves = { value: 0 };
  /** Visible street-lamp instances, 20 per side. */
  private readonly lampPool = 40;
  /** All lamp heads for the current course, sorted by world X for the GI gather. */
  private giLampHeads: THREE.Vector3[] = [];
  private lampStation: (p: number, side: number) => number | null = p => p;
  private approaches: readonly PeriodApproach[] = [];
  /** This frame's road-finish pool dim (the share of the road's direct light taken off). */
  private roadPoolDim = 0;
  /** This frame's road-finish ambient dim. */
  private roadAmbientDim = 0;
  private readonly scratchColor = new THREE.Color();
  private readonly scratch = new THREE.Object3D();
  /** Wet-road reflections of the cars' tail lamps; built for the picture the GPU probe chose. */
  private readonly tailStreaks: TailStreaks;
  /** The street lamps' heads as glowing points down the street (period-city/far-lights.ts). */
  private readonly lampFarLights: MovingFarLights;
  /** Lamp windows through the roadside crowns (LAMP_WINDOWS): false for A/B captures. */
  lampWindowsOn = true;
  /** Dusk on the autumn crowns (autumn-foliage.ts crownDusk): false for A/B captures. */
  crownDuskOn = true;
  /** The lamp's light on the leaves round each window (LAMP_WINDOW_LIGHT times this; 0 for A/B captures). */
  lampWindowGlow = 1;
  /** Its reach in window radii (LAMP_WINDOW_GLOW), for A/B captures. */
  set lampWindowGlowReach(radii: number) { lampWindowReach.value = radii; }
  /** This frame's lamp windows, and whether the lamps are lit (set where the lighting is). */
  private readonly closestLamps: StreetLamp[] = [];
  private lampIntensityNow = 0;
  private lampIntensityFull = 1;
  /** The period city's lamps in a late-day route's golden hours (GOLDEN_LAMPS; 0 for A/B captures). */
  goldenLamps = GOLDEN_LAMPS;
  /** Round twenty-two: the guard rail's beam takes its galvanized day finish (rail-finish.ts); 0 keeps the steel (A/B captures). */
  railDay = 1;
  /** Round 25 (light, sun-light.ts): the dawn's raised, stronger key against a cooler, weaker fill; 0 as before (A/B captures). */
  dawnSun = 1;
  /** Round 25 (light): the shadow camera moves in whole shadow texels, so still shadows hold still; 0 as before (A/B captures). */
  shadowSnap = 1;
  private readonly sunState: SunLightState = { elevation: 0, key: 0, fill: 0, environment: 0, shadowRadius: 1 };
  private readonly trueSun = new THREE.Vector3();
  private readonly hazeToward = new THREE.Color();
  private readonly hazeAway = new THREE.Color();
  private railBeam: THREE.MeshStandardMaterial;
  /** The real picture's pipe rails on the shopping streets' kerbs, in place of the W-beam (infrastructure.ts): made on
   * first real use, in the scene only while the picture is real. */
  private pedestrianRails: PedestrianRails | null = null;
  /** The guard rail's steel, day beam and folds per picture (the real ones galvanized and rolled, rail-finish.ts). */
  private readonly windowHead = new THREE.Vector3();
  /** The nearest lamp heads, whose spill washes the period city's facades (period-city/materials.ts). */
  private readonly washHeads: THREE.Vector3[] = [];
  private readonly cameraAhead = new THREE.Vector3();
  /** Inspection (A/B captures): false restores the nearest-first lamp reflections, lamps behind the camera included;
   * the limit caps the lamps' emitter slots (12 before the finish pass). */
  lampsAheadOnly = true;  lampSlotLimit = Infinity;
  shopSlotLimit = Infinity;
  /**
   * Round 23, the world's bounce light (world-gi.ts): the night fill on unlit facades, stone and paving, the warm spill
   * of the lit shop fronts and street lamps near the camera on the world about them, and each lit window's spill on its
   * own wall. 1 as shipped, 0 the frame before the round (with `giShopSpots` 1); the parts scale it (A/B captures).
   */
  giWorld = 1;
  readonly giParts = { fill: 1, shops: 1, lamps: 1, windows: 1 };
  /** Round 23: 1 eases the facade fill in from dusk to full night (GI_FILL_NIGHT); 0 gives it the spill's curve at every hour. */
  giDuskFill = 1;
  /** Round 23 comparison switch. Leave at 1 to feed both the street pools and wet-ground paint. */
  giShopSpots = GI_SHOP_SPOTS;
  /** Period-city pixel finish: 0 keeps the round-23 layout, 1 replaces the shops, 2 also replaces the lamp pools. */
  giSpots = 1;
  private readonly streetPools = new StreetPoolField();
  private readonly giFixtures: CityFixture[] = [];
  private readonly giTint = new THREE.Color();
  private readonly giFixturePoints: THREE.Vector3[] = [];
  private readonly giShopPicks = new GiEmitterSelection(GI_SHOPS);
  private readonly giLampPicks = new GiEmitterSelection(GI_LAMPS);
  private readonly giReference = new THREE.Vector3();
  private readonly giAim = new THREE.Vector3();
  private readonly giAt = new THREE.Vector3();
  private readonly scratchVector = new THREE.Vector3();
  /** The road's wetness last frame (umbrellas open on wet nights). */
  private lastRoadWetness = 0;
  /** Backing size and scene supersample of the last pixel-art grid (sky star cells). */
  private artGridWidth = 0;
  private artGridHeight = 0;
  private artGridSupersample = 2;
  private artGridCellsWide = 0;
  private artGridCellsHigh = 0;
  private readonly posts: THREE.InstancedMesh;
  /** The wet film every oil slick shares, compiled with the shader warm-up rather than on the first slick's sight. */
  private readonly oilFilm: THREE.MeshPhysicalMaterial;
  private readonly rails: THREE.InstancedMesh;
  private readonly clubBanners?: ClubBanners;
  private readonly railStations = new RailStations();
  private speakers?: THREE.InstancedMesh;
  private speakerSites = new Set<number>();
  private hallTreeGap?: (p: number, side: number) => boolean;

  /** The picture family this world was built for (real or not): a change across it gets a fresh world (getRaceWorld). */
  readonly realPicture: boolean;
  private disposed = false;

  constructor(private readonly output: HTMLCanvasElement) {
    RectAreaLightUniformsLib.init();
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: false, antialias: false, powerPreference: 'high-performance' });
    useFirstCorner(this.renderer);
    // Round 26 (Codex review #2): which pictures this GPU can render (their framebuffer layouts), before anything here
    // reads the picture; the race then draws the chosen picture or its fallback (graphics.ts racePicture), and with
    // none the 2D compatibility renderer (getRaceWorld).
    const layouts = probeLayouts(this.renderer), drawable = picturesFor(layouts);
    setDrawablePictures(drawable);
    output.dataset.drawablePictures = drawable.join(' ');
    if (drawable.length === 0) {
      this.renderer.dispose(); this.renderer.forceContextLoss();
      throw new Error(`No race picture can render here: framebuffer layouts ${JSON.stringify(layouts)}`);
    }
    // Review 3 #4: the forest and the tail lamps choose their picture when they are made, so they wait for the probe
    // (as field initializers, a cold ?picture=real on a GPU without it built the real ones). The far lamps come after
    // them as before: three breaks draw-order ties by creation order, so pixel and clean draw what they drew.
    this.forestMass = new ForestMass(); this.tailStreaks = new TailStreaks(); this.lampFarLights = new MovingFarLights(40);
    this.realPicture = isRealPicture();
    installSpotlightEarlyOut(this.renderer);
    if (this.realPicture) this.renderer.setOpaqueSort(opaqueOrder(this.renderer));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = RACE_TONE_MAPPING;
    this.renderer.toneMappingExposure = RACE_TONE_MAPPING_EXPOSURE;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.pass = createCinematicPass(this.renderer);
    this.pixelArt = createPixelArtPass(this.renderer);
    // The real picture's own pass and light rig (its rain, air and sky) exist only in a real world.
    if (this.realPicture) { void this.real; void this.realLighting; }
    this.localCarReflections = createLocalCarReflections(this.renderer, this.realPicture
      ? { surfaces: () => this.periodCity.surfaces, street: () => this.periodCity, forest: this.forestMass } : {});
    this.groupedVisuals = this.regionRoute && getPixelFinish();
    this.pass.setPaintedPixelGroups(this.groupedVisuals);
    this.groupedLighting?.configure({
      strength: this.groupedVisuals ? 1 : 0,
      diffuseBands: 1, specularStrength: 0, shadeTint: .35,
    });
    this.effects = createDrivingEffects(this.scene, this.realRig?.rain.wetLights.uniforms);
    this.crash = createCrashEffects(this.scene);
    const loader = new ManagedTextureLoader();
    this.flag = loader.load(asset('sora-flag.png')); this.flag.colorSpace = THREE.SRGBColorSpace;
    this.periodCity = new PeriodCity(asset('branding/sora-emblem-source.png'), asset('sprites/street-people.png'), asset('sprites/window-interiors.png'),
      asset('r22/shops/shopfronts-v3-night.webp'), asset('r21/people/street-people-ladder-v1.png'), asset('r22/shops/shopfronts-v3-day.webp'),
      [asset('r22/people/street-people-ladder-v2-a.png'), asset('r22/people/street-people-ladder-v2-b.png')], asset('r25/city/shop-people-v1.png'), this.flag);
    this.periodCity.multiDraw = this.realPicture && this.renderer.extensions.has('WEBGL_multi_draw');
    this.periodCity.maxTextureSize = this.renderer.capabilities.maxTextureSize;
    this.periodCity.chunkBuilt = chunk => this.warmChunk(chunk);
    this.scene.add(this.periodCity.group); this.scene.add(this.parkedCars.group);
    // Round 26 NATURE: the real picture's moats, canals and harbour water (real/nature-water.ts).
    if (isRealPicture()) decorateRealWater(this.periodCity['materials'].water);
    this.scene.add(this.tailStreaks.mesh, this.lampFarLights.points);
    // Lamp windows only for the race camera, placed as it renders (where it stands this frame; placed earlier in the frame
    // they trailed the lamps by the camera's travel and opened dark rings beside them at speed): the reflection probes
    // render the same scene from their own cameras.
    this.scene.onBeforeRender = (_renderer, _scene, camera) => { lampWindowCount.value = camera === this.camera ? this.placeLampWindows() : 0; };
    const legacyRoad = new THREE.MeshStandardMaterial({ ...scannedSurface('asphalt_02'), normalScale: new THREE.Vector2(0.55, 0.55), color: ROAD_ALBEDO, roughness: 0.88, metalness: 0 });
    this.vehicleAmbient.decorate(legacyRoad);
    this.roadFinish = decorateRoadFinish(legacyRoad);
    this.streetPools.decorate(legacyRoad);
    this.roadMaterials = { legacy: legacyRoad };
    this.roadReal = false;
    this.useRoadPicture(isRealPicture());
    this.oilFilm = new THREE.MeshPhysicalMaterial({ ...scannedSurface('asphalt_02'), color: '#48404c',
      normalScale: new THREE.Vector2(0.12, 0.12), roughness: 0.36, metalness: 0,
      clearcoat: 0.7, clearcoatRoughness: 0.22, transparent: true, opacity: 0.83, depthWrite: false });
    this.oilFilm.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute float oilEdge; varying float oilCoverage; void main() { oilCoverage = oilEdge;');
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float oilCoverage; void main() {')
        .replace('#include <alphatest_fragment>', 'diffuseColor.a *= smoothstep(0.0, 0.14, oilCoverage);\n#include <alphatest_fragment>');
    };
    this.oilFilm.customProgramCacheKey = () => 'sora-oil-asphalt-film-v1';
    this.vehicleAmbient.decorate(this.oilFilm);
    if (this.realPicture) decorateOilSlick(this.oilFilm);
    this.scene.background = new THREE.Color('#202449');
    output.dataset.lightingAsset = 'loading';
    new HDRLoader().load(asset('lighting/qwantani-dusk.hdr'), texture => this.lightingLoaded(texture),
      undefined, error => this.loadFailed('lightingAsset', 'Dusk lighting failed to load.', error));
    this.scene.fog = this.fog;
    // The real picture draws with its own air (haze and ground mist), in place before the shader warm-up compiles.
    if (isRealPicture() && lightOptions.rig > 0) this.realLighting.useAir(this.scene);
    // The shadow map, reflection face and pixel-art pass share the world matrices placed by draw().
    this.scene.matrixWorldAutoUpdate = false;
    this.scene.add(this.fill, this.keyLight, this.keyLight.target, this.road);
    // The procedural cloud field is a visible, direction-anchored sky only.
    // Keep local car reflection probes on layer 0 so their HDR radiance still
    // comes from the scene environment rather than this display sky.
    this.paintedSky.mesh.layers.set(1);
    this.camera.layers.enable(1);
    this.paintedSky.setEnabled(true);
    // Shade only uncovered pixels: the sky draws after the opaque scene.
    this.paintedSky.setDepthOccluded(true);
    this.paintedSky.setOutputToneMapping(RACE_TONE_MAPPING, RACE_TONE_MAPPING_EXPOSURE);
    this.scene.add(this.paintedSky.mesh);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1536, 1536);
    Object.assign(this.keyLight.shadow.camera, { left: -48, right: 48, top: 60, bottom: -36, near: 1, far: 190 });
    this.keyLight.shadow.bias = -0.0005; this.keyLight.shadow.normalBias = 0.035;
    for (let i = 0; i < 8; i++) { const car = createCarModel(LIVERIES[i % 6]!.color, this.flag); this.cars.push(car); this.scene.add(car.group); }
    this.pixelArt.setMovers(this.cars.map(model => model.group)); this.realPass?.setMovers(this.cars.map(model => model.group));
    for (let i = 0; i < 48; i++) { const b = createBuilding(i, this.flag); this.buildings.push(b); this.scene.add(b); }
    for (let i = 0; i < 20; i++) { const b = createApartment(i); this.apartments.push(b); this.scene.add(b); b.visible = false; }
    const plotMaterials = {
      paving: new THREE.MeshStandardMaterial({ ...scannedSurface('concrete_pavement_03'), normalScale: new THREE.Vector2(.45, .45), roughness: 1 }),
      stone: new THREE.MeshStandardMaterial({ ...scannedSurface('japanese_stone_wall'), color: '#b1ada2', normalScale: new THREE.Vector2(.65, .65), roughness: .97 }),
      coping: new THREE.MeshStandardMaterial({ ...scannedSurface('grey_plaster_03'), color: '#aaa9a3', normalScale: new THREE.Vector2(.25, .25), roughness: .92 }),
    };
    Object.values(plotMaterials).forEach(material => this.vehicleAmbient.decorate(material));
    this.cityPlotBatch = new CityPlotBatch(plotMaterials); this.scene.add(this.cityPlotBatch.group); this.holdRigid(this.cityPlotBatch.group);
    const gardenMaterials = {
      clay: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78,
        normalMap: scannedSurface('beige_wall_001').normalMap, normalScale: new THREE.Vector2(.18, .18) }),
      concrete: new THREE.MeshStandardMaterial({ vertexColors: true, ...scannedSurface('concrete_pavement_03'), roughness: .96 }),
      soil: new THREE.MeshStandardMaterial({ vertexColors: true, ...scannedSurface('forest_ground_04'), roughness: 1 }),
      foliage: new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .55, clearcoat: .12, clearcoatRoughness: .35 }),
      wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }),
    };
    this.cityGardenBatch = new CityGardenBatch(gardenMaterials); this.scene.add(this.cityGardenBatch.group); this.holdRigid(this.cityGardenBatch.group);
    for (let i = 0; i < 40; i++) { const t = createTree(i % 2, i % 2 === 0); this.trees.push(t); this.scene.add(t); }
    // 20 a side (refine round 4): the autumn routes' maples stand 8 m apart in two rows (see the population below).
    // Round 26: the real picture's flowering trees are photographed blossom, maple and summer cherry (real/nature-trees.ts).
    for (let i = 0; i < 40; i++) { const t = isRealPicture() ? createRealFloweringTree(i + 300, true) : createTree(i + 300, true); t.visible = false; this.sakura.push(t); this.scene.add(t); }
    this.scene.add(this.forestMass.group);
    if (isRealPicture()) {
      this.shoots = new NearbyFoliage();
      this.scene.add(this.shoots.group);
    }
    this.scene.add(this.groundCover.group);
    if (isRealPicture()) this.groundCover.leaves.decorate(material => { this.vehicleAmbient.decorate(material); this.streetPools.decorate(material); });
    // Blossom, not leaf: pale pink without the leaf texture, glowing softly as
    // lit night cherries (夜桜) and as petals backlit by the sunrise.
    this.blossom = new THREE.MeshStandardMaterial({ color: '#ffe1ea', vertexColors: true, roughness: .85,
      emissive: '#f2a9c4', emissiveIntensity: 0 });
    this.blossom.name = 'Sakura blossom';
    // Refine round 4: a lamp's pool light on the crowns beside it stays under a ceiling (scene-linear luminance of the
    // direct diffuse), so a night cherry is lit pink-white, not blown out brighter than the lit windows; the wet road
    // mirrored the blown-out crown as a broad pale bar where the cutscene-style repaints have the lamp's thin streak.
    const directCap = this.blossomDirectCap;
    this.blossom.userData.directCap = directCap;
    capDirectDiffuse(this.blossom, directCap, 'sora-blossom-cap-v2');
    // Refine round 4 (the street routes' cutscene-style repaints): autumn maples spread from crimson through orange to
    // gold tree by tree; one orange over every crown read salmon. Cherries share one pink.
    this.blossomTones = [this.blossom, ...MAPLE_TONES.slice(1).map(() => this.blossom.clone())];
    this.blossomTones.forEach((tone, i) => {
      if (i) {
        tone.name = `Sakura blossom ${i + 1}`; tone.userData.directCap = directCap;
        capDirectDiffuse(tone, directCap, 'sora-blossom-cap-v2');
      }
      mapleCrownLight(tone, this.mapleLight, this.mapleLeaves);
    });
    if (!isRealPicture()) this.sakura.forEach((tree, i) => tree.traverse(object => {
      if (object instanceof THREE.Mesh && !Array.isArray(object.material) && object.material.vertexColors)
        object.material = this.blossomTones[(i * 7) % this.blossomTones.length]!;
    }));
    // Refine round 4: street lamps every 22 m (they stood 43 m apart, then 26), as the cutscene-style repaints of every
    // course line their roads; 20 a side keeps the row's reach. Against seven repaints 22 m scored best (mean gap 0.259,
    // 26 m 0.275, 18 m 0.271); scene by scene it swings either way with where the lamps fall.
    const lampTemplate = createStreetLamp();
    for (let i = 0; i < this.lampPool; i++) {
      // populate retains each post on its original side of the road.
      const anchor = Object.assign(lampTemplate.clone(false), { head: new THREE.Vector3(), lens: new THREE.Vector3(), distanceSq: 0, row: i % 2 });
      this.lamps.push(anchor); this.scene.add(anchor);
    }
    // The housing and luminous face are each baked in lamp-local coordinates.
    // Keep one transform per light for the pools and reflections, and draw each material once.
    for (const part of lampTemplate.children) {
      if (!(part instanceof THREE.Mesh)) continue;
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, this.lampPool);
      mesh.name = 'Instanced street lamps';
      // These short, recycled rows change inside the sun volume. Recast
      // their two small draws with the cars instead of invalidating the city.
      mesh.userData.realMoving = true;
      mesh.castShadow = part.castShadow; mesh.receiveShadow = part.receiveShadow;
      mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.lampMeshes.push(mesh); this.scene.add(mesh);
    }
    const railMaterial = new THREE.MeshStandardMaterial({ color: '#727b80', roughness: 0.55, metalness: 0.65 });
    // 196 runs plus end posts on both sides of four zebras and the garden drive.
    this.posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.85, 0.13), railMaterial, 208);
    this.rails = new THREE.InstancedMesh(guardrailGeometry(), railMaterial, 200);
    // The beam's day finish (rail-finish.ts): its own material while the sun is up, the posts' steel otherwise.
    this.railBeam = new THREE.MeshStandardMaterial({ ...RAIL_STEEL });
    // Round 23: the rail and its posts before a lit shop take its warm spill (world-gi.ts); the lamps light them already.
    for (const material of [railMaterial, this.railBeam]) decorateWorldGi(material, { fill: .6, shops: .35, wrap: .55, floor: .1, key: 'rail-v6' });
    // The real picture's galvanized zinc with its rain film (rail-finish.ts).
    if (isRealPicture()) for (const material of [railMaterial, this.railBeam]) decorateRealRail(material);
    for (const material of [railMaterial, this.railBeam]) this.streetPools.decorate(material, 'steel');
    this.posts.castShadow = this.rails.castShadow = true;
    this.posts.receiveShadow = this.rails.receiveShadow = true;
    this.posts.frustumCulled = this.rails.frustumCulled = false;
    this.scene.add(this.posts, this.rails);
    // Amber sodium-style pools (colour and intensity follow the mood). A soft
    // penumbra keeps a bright centre and dark asphalt between lamps, while the
    // outer cone still reaches the mirror points of lamps ~20 m away; the
    // pixel-art pass adds screen-space columns for farther lamp heads.
    for (let i = 0; i < 6; i++) {
      const light = new THREE.SpotLight('#ffb468', 480, LAMP_POOL.distance, LAMP_POOL.angle, LAMP_POOL.penumbra, 2);
      this.lightPools.push(light); this.scene.add(light, light.target);
    }
    for (let i = 0; i < 5; i++) {
      const light = new THREE.SpotLight('#ffb870', 170, 12, 0.96, 0.8, 2);
      this.shopLights.push(light); this.scene.add(light, light.target);
    }
    // The existing 1.72 m twin tubes are visible geometry. Their small,
    // road-facing radiance can form shaped reflections in car clearcoat using
    // Three's LTC area-light BRDF, without a texture or another scene render.
    // Only the classic city's shopfronts light them: the period city's fixtures
    // are never merchandise bays, so there they stay dark for the whole race.
    // A dark area light still compiles its LTC integrals into every lit
    // material, which cost nearly a fifth of a 1080p frame's GPU time, so the
    // period city's scene leaves the two tubes out.
    for (let i = 0; i < 2; i++) {
      const light = new THREE.RectAreaLight('#ffd29a', 0, 1.72, 0.14);
      light.name = `SORA shop fluorescent area light ${i + 1}`;
      this.shopAreaLights.push(light);
      if (this.classicCity) this.scene.add(light);
    }
    for (let i = 0; i < 2; i++) {
      const light = new THREE.SpotLight('#ffedc3', 18, 32, 0.35, 0.7, 2);
      this.headlights.push(light); this.scene.add(light, light.target);
    }
    // Their pools become lit-ground flecks in the pixel-art renderer.
    this.pixelArt.setPoolLights([...this.lightPools, ...this.shopLights, ...this.headlights]);
    output.dataset.renderer = 'webgl-3d'; output.dataset.carAsset = 'loading';
    output.dataset.sceneryAsset = 'loading';
    output.dataset.understoryAsset = 'loading';
    void createUnderstory({ maxPlants: 7000 }).then(field => this.understoryLoaded(field))
      .catch(error => this.loadFailed('understoryAsset', 'Forest understory failed to load.', error));
    const emblemUrl = asset('branding/sora-emblem-source.png');
    // A wide white ring round the roof and bonnet emblems, so the exact emblem's red disc reads on a red car's roof
    // seen at the chase camera's low angle (refine round 4; the garage's part viewer keeps the thin ring).
    const carEmblem = soraEmblemTexture(emblemUrl, 512, .3), carStrip = soraStripTexture(emblemUrl), wordmark = soraWordmarkTexture(emblemUrl);
    if (this.realPicture) {
      this.clubBanners = new ClubBanners(carStrip, periodCityClock);
      this.scene.add(this.clubBanners);
    }
    const speakersReady = this.realPicture && loadSpeakers(asset('models/hibiki/hibiki.glb'), cityNight, carEmblem, this.lampPool)
      .then(mesh => {
        if (this.disposed) { mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose(); return; }
        this.speakers = mesh;
        this.scene.add(mesh);
      }).catch(error => console.warn('Course loudspeakers unavailable', error));
    void Promise.all([loadDetailedScenery(), loadShopProps(), scannedSurfacesReady(), speakersReady,
      this.architectureAmbient.apply([...this.buildings, ...this.apartments]), this.periodCity.artReady()]).then(async ([assets, props]) => {
      // Round 26 review 3 #1: nothing for a world disposed while it loaded (and again after the await below).
      if (this.disposed) return;
      this.trees.forEach((tree, i) => {
        // Round 26: the real picture plants 1986 Tokyo's street species (real/nature-trees.ts).
        const pine = isRealPicture() ? createRealStreetTree(i) : assets.createMatureTree(i);
        pine.position.copy(tree.position); pine.rotation.copy(tree.rotation);
        pine.visible = tree.visible; pine.userData = { ...pine.userData, ...tree.userData };
        this.scene.remove(tree); this.scene.add(pine); this.trees[i] = pine;
      });
      const woodsTree = (seed: number, near = false) => !isRealPicture() ? assets.createMatureTree(seed)
        : near ? createRealStreetTree(seed, ['oak', 'sugi', 'beech', 'maple', 'pine'], .62, false) : createRealForestTree(seed);
      for (let i = 0; i < 112; i++) { const tree = woodsTree(i + 40, true); this.forest.push(tree); this.scene.add(tree); }
      for (let i = 0; i < 96; i++) { const tree = woodsTree(i + 152); this.woodland.push(tree); this.scene.add(tree); }
      this.treeBatch = new TreeBatch([...this.trees, ...this.forest, ...this.woodland, ...(isRealPicture() ? this.sakura : [])], isRealPicture());
      // Round 27 (FRAME): one hidden hazard tree for the course warm-ups (three compiles hidden objects too): in the real
      // picture no other tree wears its materials, so the first hazard in range compiled them mid-race (53-389 ms). Its
      // crown and bark are finished as the first street tree's, in every picture (a pixel world finished them anyway).
      const warmTree = assets.createHazardTree(0); warmTree.visible = false; warmTree.userData.soraWarm = true; this.scene.add(warmTree);
      // Third pass: and one hazard sign. Its foot is the source plaster, which nothing else wears once the buildings take
      // their baked clones (architecture-ambient.ts); Kyoto's first sign, 12% into the lap, compiled it mid-race.
      const warmSign = createSign(this.flag); warmSign.visible = false; warmSign.userData.soraWarm = true; this.scene.add(warmSign);
      for (const root of [this.trees[0], warmTree]) root?.traverse(object => {
        const material = (object as THREE.Mesh).material;
        if (material instanceof THREE.MeshStandardMaterial && /leaves/i.test(material.name)
          && !this.foliageMaterials.includes(material)) {
          this.foliageMaterials.push(material);
          // Once per material, not per world (the assets' materials outlive it).
          if (!material.userData.soraFoliageCap) {
            material.userData.soraFoliageCap = true;
            capDirectDiffuse(material, this.foliageDirectCap, 'sora-foliage-cap-v2', true);
            // Round 23: the crowns beside a lamp head or a lit shop take its light all round (world-gi.ts).
            decorateWorldGi(material, { lamps: .3, wrap: 1, floor: .03, key: 'leaf-v2' });
            material.needsUpdate = true;
          }
        } else if (material instanceof THREE.MeshStandardMaterial && /trunk|branches/i.test(material.name) && !material.userData.soraBarkCap) {
          material.userData.soraBarkCap = true;
          capDirectDiffuse(material, this.barkDirectCap, 'sora-bark-cap-v1', true);
          material.needsUpdate = true;
        }
      });
      this.scene.add(this.treeBatch.group); this.holdRigid(this.treeBatch.group);
      this.detailedHazardTree = assets.createHazardTree;
      for (const [id, old] of this.hazards) {
        if (old.userData.raceHazardKind !== 'tree') continue;
        const tree = assets.createHazardTree(id.length);
        tree.position.copy(old.position); tree.rotation.copy(old.rotation); tree.visible = old.visible;
        tree.userData.raceHazardKind = 'tree'; this.scene.remove(old); this.scene.add(tree); this.hazards.set(id, tree);
      }
      this.buildings.forEach((building, index) => {
        if (building.userData.openGarage) {
          const workshop = props.create('workshop'); workshop.position.fromArray(building.userData.workshopPosition); building.add(workshop);
          const vending = props.create('vending'); vending.position.fromArray(building.userData.vendingPosition); building.add(vending);
        } else {
          const shutter = assets.createShutter(); shutter.position.fromArray(building.userData.shutterPosition);
          shutter.scale.fromArray(building.userData.shutterScale); building.add(shutter);
        }
        const pipes = assets.createPipes(); pipes.position.fromArray(building.userData.pipesPosition);
        pipes.scale.fromArray(building.userData.pipesScale); building.add(pipes);
        attachShopfront(building, index % 4, this.flag);
      });
      await shopfrontReady();
      this.sceneryPlaced();
    }).catch(error => this.loadFailed('sceneryAsset', 'Detailed roadside assets failed to load.', error));
    this.carFleet = new CarFleet(this.scene, { flag: this.flag, emblem: carEmblem, strip: carStrip, wordmark, plate: plateTexture(), number: raceNumberTexture });
    void loadDetailedCarFleet(this.flag, carEmblem, carStrip, wordmark).then(fleet => this.carFleetLoaded(fleet))
      .catch(error => this.loadFailed('carAsset', 'Detailed vehicle asset failed to load.', error));
  }

  // Round 26 review 3 #1: a Picture change across families disposes a world while it loads (getRaceWorld). Its loaders'
  // callbacks had captured the shared canvas, so a dead world reported its readiness as the next world's and filtered
  // its HDR with its lost renderer. Each now checks that the world is live (after every await) and releases a late result.

  private lightingLoaded(texture: THREE.DataTexture): void {
    if (this.disposed) { texture.dispose(); return; }
    this.lightingTarget = createDuskEnvironment(this.renderer, texture);
    texture.dispose();
    this.scene.environment = this.lightingTarget.texture; this.scene.environmentIntensity = 0.36;
    this.scene.background = this.lightingTarget.texture; this.scene.backgroundIntensity = 0.12;
    // draw() keeps the HDR's warm band behind the key light every frame.
    this.scene.backgroundRotation.y = this.scene.environmentRotation.y = HDR_WARM_BAND_ANGLE - KEY_AZIMUTH;
    this.output.dataset.lightingAsset = 'detailed';
  }

  private understoryLoaded(field: UnderstoryField): void {
    if (this.disposed) { field.dispose(); return; }
    this.understory = field; this.scene.add(field.group); this.sceneryCell = NaN;
    this.output.dataset.understoryAsset = 'detailed';
  }

  /** The roadside scenery is attached and its shop fronts drawn: the city blocks' batch, the rigid bodies, readiness. */
  private sceneryPlaced(): void {
    if (this.disposed) return;
    this.cityBatch = new CityBlockBatch({ buildings: this.buildings.slice(0, 4), apartments: this.apartments.slice(0, 2) });
    this.scene.add(this.cityBatch.group); this.holdRigid(this.cityBatch.group);
    // Once the props are attached, placement moves each complete model as one rigid body.
    // Include every LOD and hidden part when taking its initial world transform.
    for (const group of [...this.buildings, ...this.apartments, ...this.trees, ...this.forest, ...this.woodland, ...this.sakura, ...this.lamps]) {
      group.updateMatrixWorld(true);
      this.rigidScenery.set(group, group.matrixWorld.clone());
    }
    this.prepareCityBlocks();
    this.sceneryCell = NaN;
    this.output.dataset.sceneryAsset = 'detailed';
  }

  private carFleetLoaded(fleet: CarModel[]): void {
    // A dead world's cars would stay in the night registry (asset-car.ts carNight) for ever.
    if (this.disposed) { for (const model of fleet) model.dispose?.(); return; }
    const geometry = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
    for (const model of this.cars) {
      this.scene.remove(model.group);
      model.group.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        geometry.add(object.geometry);
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
      });
    }
    geometry.forEach(g => g.dispose()); materials.forEach(m => m.dispose());
    this.cars.splice(0, this.cars.length, ...fleet);
    for (const model of fleet) this.scene.add(model.group);
    this.carFleet!.setStock(fleet);
    this.pixelArt.setMovers(this.cars.map(model => model.group)); this.realPass?.setMovers(this.cars.map(model => model.group));
    this.output.dataset.carAsset = 'detailed';
  }

  private loadFailed(key: 'lightingAsset' | 'understoryAsset' | 'sceneryAsset' | 'carAsset', what: string, error: unknown): void {
    if (!this.disposed) this.output.dataset[key] = 'failed';
    console.error(what, error);
  }

  /** Fixed-state comparison between procedural visible sky and HDR backdrop. */
  setPaintedSkyEnabled(enabled: boolean): void {
    this.paintedSky.setEnabled(enabled);
  }

  private applyGiSpotLayout(level: 0 | 1 | 2): void {
    setGiSpotLayers(level, this.shopLights, this.lightPools);
    this.streetPools.enabled = level > 0;
  }

  private selectGiSpotLayout(level: 0 | 1 | 2): void {
    if (this.warmSpotLayout === level) return;
    this.warmSpotLayout = level;
    // Drop even a partially captured cube: its faces otherwise mix the two lighting layouts.
    this.localCarReflections.invalidate();
    this.output.dataset.shaderAsset = this.spotWarmups.get(level)?.state === 'failed' ? 'failed' : 'loading';
  }

  private invalidateShaderWarmup(): void {
    this.warmGeneration++;
    this.streamPrograms = new StreamPrograms();
    this.spotWarmups.clear();
    this.output.dataset.shaderAsset = 'loading';
  }

  /**
   * Compile programs off the frame. Both finishes draw the scene into an HDR target (no tone map, linear output),
   * so `compile` runs with one bound: screen-target programs never match.
   */
  private async warmShaders(compile: (warming: Promise<unknown>[]) => void, textures: () => readonly THREE.Texture[] = () => []): Promise<void> {
    const generation = this.warmGeneration;
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }), previous = this.renderer.getRenderTarget();
    const warming: Promise<unknown>[] = [];
    try {
      this.renderer.setRenderTarget(target);
      try { compile(warming); } finally { this.renderer.setRenderTarget(previous); }
      await Promise.all(warming);
      if (generation === this.warmGeneration) await this.readyForDrawing(textures(), generation);
    } finally { target.dispose(); }
  }

  /**
   * Give every compiled program its first use, and upload `textures`, a few at a time between frames. three.js reads
   * a program's info logs and its uniform and attribute locations on first use, and the browser finishes linking it on
   * that first query, even after the parallel compile reports it complete; it uploads a texture the first time a
   * material using it is drawn. On 3 November the 100-700 ms frames 3-9 s after GO were all of these, for programs and
   * textures the scene already had: car paint, tree, sign and understory shadows, and the understory's 2048² maps.
   * A course's warm-up does this before the scene preparation ends (`shaderAsset`). Used programs and uploaded
   * textures cost nothing again.
   */
  private async readyForDrawing(textures: readonly THREE.Texture[], generation: number): Promise<void> {
    const programs = (this.renderer.info.programs ?? []).filter(program => !this.initializedPrograms.has(program));
    // compileAsync tracks material.currentProgram. A later reflection/shadow
    // variant can replace that pointer while an earlier variant still links.
    // Wait on every actual program before a first-use info-log query can block.
    await waitForShaderPrograms(programs as unknown as ReadyShaderProgram[], () => generation !== this.warmGeneration);
    if (generation !== this.warmGeneration) return;
    const tasks: (() => void)[] = [...programs.map(program => () => {
      // This idle slice can run after the owning course and its last material have been disposed.
      if (program.usedTimes > 0) {
        cacheVectorUniforms(program.getUniforms());
        this.initializedPrograms.add(program);
      }
    }),
      ...textures.map(texture => () => this.renderer.initTexture(texture))];
    return new Promise((resolve, reject) => {
      const step = () => {
        // A course switch may dispose the textures left over from the previous idle slice.
        if (generation !== this.warmGeneration) { resolve(); return; }
        try {
          const until = performance.now() + 6;
          while (tasks.length && performance.now() < until) tasks.pop()!();
          if (tasks.length) next(); else resolve();
        } catch (error) { reject(error); }
      };
      const next = () => { if (typeof requestIdleCallback === 'function') requestIdleCallback(step, { timeout: 50 }); else setTimeout(step, 0); };
      next();
    });
  }

  /**
   * A period-city chunk streams in hundreds of metres ahead: compile its surfaces and their shadow programs now, so
   * the first that only appear later on a route (the moat, its flora) do not stall the race when they come near.
   */
  private warmChunk(chunk: THREE.Group): void {
    if (!this.spotWarmups.size) return; // The course's own warm-up covers it.
    prepareSpotlightEarlyOut(this.renderer, chunk);
    const surfaces = this.streamPrograms.collect(chunk);
    const shadowBatches = shadowCasterBatches(chunk, this.streamPrograms.depth);
    if (!surfaces.length && !shadowBatches.length) return;
    // Its textures still upload on first sight: an upload mid-race stalls the frame it lands in, idle or not.
    void this.warmShaders(warming => {
      forWarmSpotLayouts(this.warmSpotLayout, this.spotWarmups.keys(), level => this.applyGiSpotLayout(level), () => {
        warming.push(compileFor(this.renderer, this.scene, this.camera, surfaces));
        for (const batch of shadowBatches)
          warming.push(compileFor(this.renderer, this.scene, this.camera, batch(), { fog: false, lights: !this.realActive }));
      });
    }).catch(error => {
      this.streamPrograms = new StreamPrograms();
      console.warn('Streamed scenery shader warm-up failed.', error);
    });
  }

  renderArcade(state: RaceState, options: RenderOptions, time: number): HTMLCanvasElement {
    // The course the race runs on: the driving model's (local races), or the same real road for RaceV1's.
    const drive = options.course ?? (state.cars[0]?.heading === undefined ? arcadeDriveCourse(state.trackId) : localArcadeCourse(state.trackId));
    const course = drivenCourse(state.trackId, drive, options.storySummer);
    const controls = options.controls ?? 0;
    const cars = state.cars.map((car, i): VisualCar => {
      const appearance = options.appearances?.[i];
      const livery = clubLivery(LIVERIES[options.skins[i] ?? i % 6] ?? LIVERIES[0]!, appearance), build = options.builds?.[i] ?? undefined;
      // A club livery repaints the car; otherwise a build's own paint.
      const base = { actor: driverCast(options.names, i), p: car.progress / 1000, lateral: -car.x / 1000, speed: car.speed * 0.03, accent: clubItem(appearance?.skin)?.accent,
        color: build && !clubItem(appearance?.skin) ? buildColours(build).paint : livery.color, aero: appearance?.upgrade === 'club-aero-86', build };
      // The driving model supplies each car's real heading, slip, wheels and damage.
      if (car.heading !== undefined) return { ...base, retired: car.finishTick !== null || car.dnf && !car.solid, wreck: car.dnf && car.solid,
        yaw: -car.heading, slip: -(car.slip ?? 0), steer: -(car.wheel ?? 0), boosting: !!car.boosting, braking: !!car.braking,
        damage: car.damage, detached: car.detached, body: car.body };
      return { ...base, retired: car.dnf || car.finishTick !== null, yaw: clamp(-car.vx / 450, -0.42, 0.42),
        slip: i === options.playerSlot && controls & CONTROL.drift ? clamp(-car.vx / 450, -0.42, 0.42) : 0,
        boosting: i === options.playerSlot && !!(controls & CONTROL.boost) && car.energy >= 25 && car.speed > 0,
        braking: i === options.playerSlot && !!(controls & CONTROL.brake), steer: i === options.playerSlot ? ((controls & CONTROL.left ? 1 : 0) - (controls & CONTROL.right ? 1 : 0)) * 0.25 : 0 };
    });
    const env = options.environment ?? arcadeDriveEnvironmentAt(state.trackId, Math.round(state.tick), drive);
    const hazards = env.objects.map(o => ({ id: `arc-${o.id}`, kind: o.kind, p: o.progress / 1000, lateral: -o.x / 1000,
      halfWidth: o.halfWidth / 1000, halfLength: o.halfLength / 1000, broken: options.broken?.includes(o.id) ?? false }));
    this.governorIdle = !!(options.attract || options.paused);
    const began = performance.now();
    this.draw(course, cars, options.playerSlot, options.camera ?? 'chase', hazards, env.rain > 0, time, null,
      options.events ? { events: options.events, props: hazards.filter(hazard => hazard.kind !== 'tree') } : null,
      options.gridIntro && state.tick === 0 ? options.countdown : undefined, options.raceSeconds ?? state.tick / 30);
    dentRoom(performance.now() - began);
    return this.canvas;
  }

  /**
   * Lets go of this world's GPU context and of the shared output canvas (getRaceWorld then builds a fresh one). Loading
   * callbacks still in flight release what they bring and write no readiness (review 3 #1), and anything else still
   * holding `output` writes to a detached canvas, never the next world's.
   */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    (this as unknown as { output: HTMLCanvasElement }).output = document.createElement('canvas');
    // Review 3 #2: its warm-up stops, whatever its lost context still links.
    this.invalidateShaderWarmup();
    // A real world's light rig changed values every world shares (the bounce fill, the shop pools, the lamp profile, the
    // published camera): put them back as switching away in place does (real/light.ts release), or the next world,
    // pixel or clean, draws its walls and pavements under the real picture's light.
    this.realRig?.release(this.scene, null, this.paintedSky);
    releaseRealFrame(this.camera);
    this.shoots?.dispose();
    try {
      this.localCarReflections.dispose(); this.realPass?.dispose(); this.realRig?.dispose(); this.parkedCars.dispose();
      // Round 27: its cars leave the night registries, and three lets go of what it drew (review 2 #8: the shared
      // assets' dispose listeners kept every disposed world's renderer reachable).
      this.carFleet?.dispose();
      for (const damage of this.carDamage.values()) damage.dispose();
      this.carDamage.clear();
      for (const model of this.cars) model.dispose?.();
      releaseRendererHolds(this.scene);
    } finally {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
    }
  }

  renderStreet(track: CompiledStreetTrack, state: StreetRenderState, options: StreetRenderOptions, time: number): HTMLCanvasElement {
    const cars = state.cars.map((car, i): VisualCar => ({
      actor: driverCast(options.names, i),
      // A driving-model wreck (status 2) stays on the road until it is towed.
      retired: car.status !== 0 && !(car.status === 2 && car.solid === 1), wreck: car.status === 2 && car.solid === 1,
      p: car.progressMm / 1000, lateral: -car.lateralMm / 1000,
      yaw: -car.bodyYawMicroturn * TAU / 1e6, slip: (car.velocityYawMicroturn - car.bodyYawMicroturn) * TAU / 1e6, speed: car.speedMmPerTick * 0.03,
      color: options.builds?.[i] ? buildColours(options.builds[i]!).paint : LIVERIES[car.skin]?.color ?? LIVERIES[0]!.color, build: options.builds?.[i] ?? undefined, boosting: car.boosting === 1,
      braking: car.braking !== undefined ? car.braking === 1 : i === options.playerSlot && !!(options.controls & CONTROL.brake),
      steer: car.wheel !== undefined ? -car.wheel : clamp((car.velocityYawMicroturn - car.bodyYawMicroturn) * TAU / 1e6, -0.4, 0.4),
      damage: car.damage, detached: car.detached, body: car.body }));
    const objects = state.periodWidths && options.objects ? periodStreetObjects(track, options.objects, state.streetRevision) : options.objects;
    if (state.periodWidths) track = periodStreetTrack(track);
    // v1–v3 and native races still collide at the old planter sites. A small
    // race marker shows that footprint without drawing a tree in traffic.
    const hazards = (objects ?? []).map((o, i): Hazard => ({ id: `street-${o.id}`, kind: o.kind === 'oil' ? 'oil' : 'sign',
      p: o.progressMm / 1000, lateral: -o.lateralMm / 1000, halfWidth: o.halfWidthMm / 1000, halfLength: o.halfLengthMm / 1000,
      broken: Math.floor((state.worldBrokenMask ?? 0) / 2 ** i) % 2 === 1 }));
    this.governorIdle = !!options.paused;
    const began = performance.now();
    this.draw(streetCourse(track, options.storySummer), cars, options.playerSlot, options.camera ?? 'chase', hazards, (options.rain ?? 0) > 0,
      options.paused ? state.tick / 30 : time, streetLight(track, state.tick), options.events ? { events: options.events, props: hazards } : null,
      0, options.raceSeconds ?? state.tick / 30);
    dentRoom(performance.now() - began);
    return this.canvas;
  }

  /** The pipe rails while the picture is real (made on first use); out of the scene otherwise. */
  private realPedestrianRails(): PedestrianRails | null {
    const rails = this.pedestrianRails;
    if (!this.roadReal) {
      if (rails?.rails.parent) this.scene.remove(rails.rails, rails.posts);
      return null;
    }
    const made = rails ?? (this.pedestrianRails = new PedestrianRails(200, material => {
      decorateWorldGi(material, { fill: .6, shops: .35, wrap: .55, floor: .1, key: 'rail-v6' }); this.streetPools.decorate(material, 'steel');
    }));
    if (!made.rails.parent) this.scene.add(made.rails, made.posts);
    return made;
  }

  /**
   * Builds the road for the world's picture family (once: a change between real and not real builds a new world, review
   * 2 #9): the real picture's wet asphalt (real/road.ts) replaces the pixel-art finish's patches and dims, which the
   * kerbs and the gutter share (off in real).
   */
  private useRoadPicture(real: boolean): void {
    this.roadReal = real;
    this.roadFinish.setEnabled(!real);
    if (real && !this.roadMaterials.real) {
      // No metalness map (metalness 0 scales it to nothing): its texture unit carries the ambient occlusion (real/ao.ts).
      const road = new THREE.MeshStandardMaterial({ ...scannedSurface('asphalt_02'), metalnessMap: null, normalScale: new THREE.Vector2(0.55, 0.55), color: ROAD_ALBEDO, roughness: 0.88, metalness: 0 });
      this.vehicleAmbient.decorate(road);
      decorateRoadFinish(road).setEnabled(false);
      this.streetPools.decorate(road);
      this.tyreWater = this.tailStreaks.tyreWater;
      decorateRealAsphalt(road, this.tyreWater);
      this.roadMaterials.real = road;
    }
  }

  private setCourse(course: Course): void {
    if (this.course === course) return;
    this.invalidateShaderWarmup();
    this.localCarReflections.invalidate();
    this.effects.reset();
    this.tyreWater?.reset();
    this.crash.reset(); for (const damage of this.carDamage.values()) damage.reset();
    this.course = course; this.sceneryCell = NaN; this.lastProgress = NaN;
    this.shopAreaLightSlots.forEach(slot => { slot.fixtureId = null; slot.gain = 0; });
    this.shopAreaLights.forEach(light => { light.intensity = 0; });
    this.streetscape = streetscapes.get(course) ?? createStreetscape(course);
    streetscapes.set(course, this.streetscape);
    this.cityLayout = undefined; this.cityGround = undefined; this.cityPlotLayout = undefined; this.cityGardenLayout = undefined;
    this.periodCity.clear(); this.periodDistrictAt = null;
    this.cityBatch?.setPlacements({ buildings: [], apartments: [] });
    this.cityPlotBatch.setPlots(null, { buildings: [], apartments: [] });
    this.cityGardenBatch.setGardens(null, { buildings: [], apartments: [] });
    for (const group of [...this.buildings, ...this.apartments, ...this.trees, ...this.sakura]) delete group.userData.raceSceneryStation;
    this.sakuraRange = null; this.slope = null;
    setTerrainRelief(null);
    const scene = sceneFor(course), flowering = scene?.trees;
    if (flowering?.sectors.length) {
      const sector = (course.key as CompiledStreetTrack).samples.filter(s => flowering.sectors.includes(s.sector)).map(s => s.progressMm / 1000);
      if (sector.length) this.sakuraRange = [Math.min(...sector), Math.max(...sector)];
    }
    // The flowering-tree crowns turn from cherry blossom to autumn maple.
    const momiji = flowering?.kind === 'momiji';
    this.momiji = momiji;
    this.blossomTones.forEach((tone, i) => {
      if (course.storySummer) {
        tone.color.set('#5e8744'); tone.emissive.set('#172c18');
      } else {
        tone.color.set(momiji ? MAPLE_TONES[i]!.color : '#ffe1ea'); tone.emissive.set(momiji ? MAPLE_TONES[i]!.emissive : '#f2a9c4');
      }
    });
    // Palmate maple leaves on a rounded crown (scenery.ts), where the cherry's blossom sprays read as orange ovals.
    for (const tree of this.sakura) {
      if (isRealPicture()) setStreetSpecies(tree, realFloweringKind(momiji && !course.storySummer, !!course.storySummer));
      else setFloweringCrown(tree, momiji || !!course.storySummer);
    }
    this.mapleLeaves.value = momiji ? 1 : 0;
    const oldMaterials = new Set<THREE.Material>();
    this.road.traverse(o => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
          if (material !== this.roadMaterials.legacy && material !== this.roadMaterials.real) oldMaterials.add(material);
        }
      }
    });
    oldMaterials.forEach(material => material.dispose()); this.road.clear();
    this.port = isRealPicture() && course.key === 1 ? portSkyline(course.poses, course.roadRevision) : null;
    if (this.port) this.road.add(this.port.mesh);
    this.wind = isRealPicture() && hasRoadBlossom(course) ? new CherryWind(course) : null;
    if (this.wind) this.road.add(this.wind.mesh);
    for (const h of this.hazards.values()) {
      this.scene.remove(h);
      // Oil is unique to the track. Prop groups share their cached asset data.
      if (h instanceof THREE.Mesh) { h.geometry.dispose(); (h.material as THREE.Material).dispose(); }
    }
    this.hazards.clear();
    const route = typeof course.key === 'number' ? `arcade-${course.key}` : (course.key as CompiledStreetTrack).id;
    // Kyoto's lanterns have the same two batches and light anchors as
    // the highway lamps. Keep both instance buffers across route changes.
    if (isRealPicture()) {
      const fixture = createStreetLamp(route);
      this.lampMeshes.forEach((mesh, i) => {
        const part = fixture.children[i] as THREE.Mesh;
        mesh.geometry = part.geometry;
        mesh.boundingSphere = null;
      });
    }
    const sections = course.poses.map(p => roadSection(route, p.p, p.width, course.roadRevision));
    // Each ribbon uses shared native endpoints. Solid continuous triangles avoid the cracks of screen-space strips.
    const ribbon = (left: (p: Pose) => number, right: (p: Pose) => number, up: number, material: THREE.Material) => {
      const positions: number[] = [], uvs: number[] = [], widths: number[] = [], lanes: number[] = [];
      const realRoad = this.roadReal && material === this.roadMaterial;
      // The asphalt scan covers 3 × 3 metres. Stretching it across 6 × 10
      // metres turns its aggregate and small cracks into oversized road damage.
      // The 3 m asphalt scan is drawn at twice its authored scale: aggregate
      // clusters must survive the art grid instead of resolving into flat grey.
      const across = 6;
      const along = material === this.roadMaterial ? 6 : 10;
      for (let i = 0; i < course.poses.length - 1; i++) {
        const a = course.poses[i]!, b = course.poses[i + 1]!;
        const sameLayout = realRoad && continuousLines(sections[i]!, sections[i + 1]!);
        const la = left(a), ra = right(a), lb = left(b), rb = right(b);
        const corners = [point(a, la, up), point(a, ra, up), point(b, rb, up), point(b, lb, up)];
        const tex = [[la / across, a.p / along], [ra / across, a.p / along], [rb / across, b.p / along], [lb / across, b.p / along]];
        for (const index of [0, 2, 1, 0, 3, 2]) {
          const v = corners[index]!; positions.push(v.x, v.y, v.z); uvs.push(...tex[index]!);
          if (realRoad) {
            const section = sections[index < 2 ? i : i + 1]!;
            widths.push(index < 2 ? ra : rb);
            // The strip shares an integer lane count. Only the offsets interpolate.
            lanes.push(sameLayout ? section.lanes : 1, section.edge, section.inner, section.pitch);
          }
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      if (realRoad) {
        g.setAttribute('roadWidth', new THREE.Float32BufferAttribute(widths, 1));
        g.setAttribute('roadLanes', new THREE.Float32BufferAttribute(lanes, 4));
      }
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true; this.road.add(mesh);
      if (this.realPicture) limitRoadDraw(mesh);
      if (realRoad) this.tailStreaks.setRoad(mesh);
    };
    const pavedArcade = isRealPicture() && typeof course.key === 'number' && !!course.real && !this.classicCity;
    const ground = course.style === 3 || pavedArcade ? createUrbanPavingMaterial(pavedArcade ? 6 : 3.15)
      : new THREE.MeshStandardMaterial({ ...scannedSurface('forest_ground_04'), color: '#a9a2a6', normalScale: new THREE.Vector2(0.7, 0.7), roughness: 1 });
    this.groundTextures = ground.userData.urbanPavingTextures ?? [ground.map, ground.normalMap, ground.roughnessMap];
    const shoulder = new THREE.MeshStandardMaterial({ ...scannedSurface('grey_plaster_03'), color: '#999b9e', roughness: 0.96 });
    for (const material of [ground, shoulder]) this.vehicleAmbient.decorate(material);
    if (isRealPicture()) {
      decorateRealCover(shoulder, REAL_COVERS.gutter);
      if (course.style === 3 || pavedArcade) decorateRealCover(ground, REAL_COVERS.paving);
    }
    // Round 23: the ground beyond the kerb and the gutter strip take the bounce light (world-gi.ts).
    decorateWorldGi(ground, { fill: 1.2, shops: 1, floor: .05, key: 'ground-v2' });
    decorateWorldGi(shoulder, { fill: .8, shops: 1, floor: .05, key: 'shoulder-v5' });
    // The gutter strip takes the road's key-specular ceiling (R3 Nikko glare),
    // and so does the moat: a smooth sheet otherwise mirrors the key as one pink band.
    shareSpecularLimits(shoulder, this.roadFinish, true);
    for (const material of [ground, shoulder]) this.streetPools.decorate(material);
    shareSpecularLimits(this.periodCity.water, this.roadFinish);
    if (course.style === 3) {
      // The period city's moats and lawns replace the paved ground beside them.
      const districtAt = districtsFor(course), open = this.classicCity ? [] : periodCityOpenRuns(course, districtAt);
      this.periodDistrictAt = this.classicCity ? null : districtAt;
      const crossings = !this.classicCity ? scene?.crossings ?? [] : [];
      const urbanGround = createUrbanGround(course.poses, ground, periodCityGroundCut(course, open, crossings, scene?.street?.forestBanks,
        !this.classicCity ? scene?.street?.canals ?? [] : []));
      this.road.add(urbanGround);
      // Wooded hills on a city route (Iimoriyama, Keage) rise as forest banks;
      // a climb that switches back on itself (Wakakusa-yama) shares one hillside.
      const wooded = (p: number) => districtAt(p, -1) === 'forest' || districtAt(p, 1) === 'forest';
      if (open.some(run => run.district === 'forest') && scene?.terrain === 'slope') {
        // Autumn routes lay leaf drifts over the hillside (terrain.ts), as their repaints carpet every verge; a park beside
        // the road (Wakakusa-yama's summit lawns) grows straw-coloured grass instead.
        const dips = isRealPicture() && route === 'nara-1986' ? [kasugaBasin] : [];
        this.slope = createSlopeTerrain(course.poses, dips, wooded, !course.storySummer && scene?.trees?.kind === 'momiji' ? 1 : 0, (p, side) => districtAt(p, side) === 'park');
        this.road.add(this.slope.group);
      } else if (open.some(run => run.district === 'forest')) this.road.add(createTerrain(course.poses, 2, (p, side) => districtAt(p, side < 0 ? -1 : 1) !== 'forest',
        !course.storySummer && scene?.trees?.kind === 'momiji' ? 'autumn' : 'summer', 'town'));
      this.cityGround = createGroundHeightSampler(urbanGround);
      // The city ground is clipped out of Nara's forest hills. Only vegetation samples those slopes; lots and
      // roadside structures keep the urban sampler, and the park's grazed lawns remain open.
      const vegetationGroundHeightAt = this.slope
        ? periodCityForestVegetationGround(course, districtAt, this.cityGround, this.slope) : undefined;
      const track = course.key as CompiledStreetTrack;
      if (!this.classicCity) this.periodCity.setCourse(course, { groundHeightAt: this.cityGround, vegetationGroundHeightAt, districtAt, localsAt: localsFor(course), open, crossings,
        landmarks: scene?.landmarks ?? [], street: scene?.street, distant: scene?.distant ?? [], snow: scene?.snow ?? 0,
        signs: scene?.signs ? SIGN_REGIONS[scene.signs] : null,
        origin: scene?.tokyoSkyline ? { lon: track.originE7[0] / 1e7, lat: track.originE7[1] / 1e7 } : undefined });
      this.prepareCityBlocks();
    } else if (this.classicCity) {
      ribbon(() => -110, () => 110, -0.08, ground);
      this.road.add(createTerrain(course.poses, course.style));
    } else {
      // Arcade: onsen towns, Yokohama's quays and Nikko's street stand on the
      // flat strip before the banks rise. The harbour is flat and opens onto
      // the water at its quays; Nikko's gorge cuts across the route.
      // Street routes in a mountain style keep their own districts by sector.
      const base = arcadePeriodScenery(course.style, course.roadRevision, course.periodWidths);
      const arcade = !scene && isRealPicture() ? (course.style === 1 ? illustratedPort(base) : illustratedApproach(base, course.style)) : base;
      const districtAt = scene ? districtsFor(course) : arcade.districtAt;
      const open = periodCityOpenRuns(course, districtAt), crossings = scene ? scene.crossings : arcade.crossings;
      const landmarks = scene ? scene.landmarks : arcade.landmarks, street = scene ? scene.street : arcade.street;
      this.periodDistrictAt = districtAt;
      const quay = (p: number, side: -1 | 1) => open.some(run => run.district === 'quay' && run.side === side && p >= run.start - 4 && p <= run.end + 4);
      const gorge = (p: number) => acrossGorge(crossings, p);
      // Yamashita Park ends at its sea wall, with the harbour beyond (the street plan's `seaPark`).
      const sea = scene ? undefined : street?.seaPark;
      const seaward = (p: number, side: -1 | 1) => !!sea && sea.side === side && p >= sea.from - 4 && p <= sea.to + 4;
      const flat = (p: number, side: number) => gorge(p) || (street?.nikkoStations && side < 0 && p < 420)
        || (street?.nikkoStations && p >= 2225 && p <= 2428)
        || (street?.hakone1986 && yumotoGround(p, side).flat)
        || seaward(p, side < 0 ? -1 : 1) || ['harbour', 'freight-yard', 'quay'].includes(districtAt(p, side < 0 ? -1 : 1));
      // A real road is cut into its hillside: the land rises on one side and falls to the valley on the other.
      const banks = scene ? null : arcade.bankAt;
      setTerrainRelief(banks);
      const valley = (p: number, side: -1 | 1) => !!banks && banks(p, side) < 0;
      const frame = periodCityRouteFrame(course, 120);
      let groundHeightAt = (x: number, z: number) => {
        const at = frame(x, z);
        if (!at || gorge(at.p) || quay(at.p, at.side) && at.beyond > QUAY.edge - .5 || seaward(at.p, at.side) && at.beyond > sea!.edge - .5) return null;
        // The strip and the banks are measured from the road beside them, which climbs with its real hill.
        return poseAt(course, at.p).y + (at.beyond < 18 || flat(at.p, at.side) ? -0.08 : terrainHeightAt(at.beyond, at.p, at.side));
      };
      if (scene?.terrain === 'slope') {
        // Stacked hairpins share one hillside; the flat strip and banks would roof over the other legs.
        const slope = this.slope = createSlopeTerrain(course.poses, mountainChannels(course, crossings),
          undefined, !course.storySummer && scene?.trees?.kind === 'momiji' ? 1 : 0);
        this.road.add(slope.group);
        groundHeightAt = (x, z) => { const at = frame(x, z), h = slope.heightAt(x, z); return !at || gorge(at.p) || !Number.isFinite(h) ? null : h; };
      } else if (course.real) {
        // The real road turns back on itself at its hairpins and passes its own stretches a hillside apart: one ground
        // round all of it, each station's strip and banks blended with its neighbours' (arcade-ground.ts). Each station
        // says where its ground ends (a gorge's bridge, a quay, the sea wall) and whether it stays level.
        const rawField = createArcadeGroundField(course.poses, (p, side) => ({ flat: flat(p, side),
          paved: pavedArcade && pavedFrontage(districtAt(p, side)),
          edge: gorge(p) ? 0 : street?.hakone1986 ? yumotoGround(p, side).edge
            : districtAt(p, side) === 'ravine' ? .56 : quay(p, side) ? QUAY.edge - .5 : seaward(p, side) ? sea!.edge - .5 : Infinity }),
          isRealPicture() && course.key === 0 ? 104 : 0);
        const field = street?.hakone1986 ? hakoneGround(rawField, course)
          : street?.nikkoStations ? yasukawaGround(daiyaGround(kanayaGround(rawField, course), course), course, frame) : rawField;
        this.road.add(createArcadeGround(course.poses, field, { strip: ground, bank: terrainGroundMaterial() }));
        const heightAt = (x: number, z: number) => field.heightAt(x, z) ?? NaN;
        // The forests' trees stand on it, clear of the other stretches of road, as on a switchback route's hillside.
        this.slope = { group: new THREE.Group(), heightAt, clearOfOtherLegs: field.clearOfOtherLegs };
        groundHeightAt = (x, z) => field.heightAt(x, z);
      } else {
        // The level strip stops where a valley side begins to fall away (the banks take over at 18 m).
        ribbon(p => gorge(p.p) ? -(p.width + 1.7) : quay(p.p, -1) ? -(p.width + QUAY.edge) : seaward(p.p, -1) ? -(p.width + sea!.edge)
          : valley(p.p, -1) ? -(p.width + 18.2) : -110,
          p => gorge(p.p) ? p.width + 1.7 : quay(p.p, 1) ? p.width + QUAY.edge : seaward(p.p, 1) ? p.width + sea!.edge
            : valley(p.p, 1) ? p.width + 18.2 : 110, -0.08, ground);
        this.road.add(createTerrain(course.poses, course.style, flat));
      }
      this.periodCity.setCourse(course, { groundHeightAt, districtAt, localsAt: scene ? localsFor(course) : undefined, open, crossings, landmarks, street,
        // The gorge is closed to lots. Its banks still carry the riverside woods.
        vegetationGroundHeightAt: scene?.terrain === 'slope' ? this.slope?.heightAt : undefined,
        valley: !scene && (course.style === 0 || course.style === 2),
        // A painted valley already contains the mountain chain. A second set
        // of summits would cut across the forests and the winding road lights.
        distant: scene ? scene.distant : [...(street?.riverside || street?.nikkoStations ? [] : ARCADE_DISTANT[course.style] ?? []), ...periodFarLandmarks(course, landmarks)],
        snow: scene ? scene.snow : !course.storySummer && course.style === 0 ? .9 : 0,
        signs: scene?.signs ? SIGN_REGIONS[scene.signs] : null });
    }
    const bridges = this.periodCity.bridges().filter(site => site.mountainSpans || site.rail === 'concrete' || site.rail === 'giboshi');
    // The concrete strip shows through as a shallow gutter beside the narrower
    // asphalt. The white lines and the driveable road keep their own widths.
    const shoulderEdge = (p: Pose) => p.width + (bridges.length ? mountainDeckSection(bridges, p.p, p.width).kerb - .02 : 1.65);
    const asphaltEdge = (p: Pose) => bridges.length ? mountainDeckSection(bridges, p.p, p.width).asphalt : p.width;
    ribbon(p => -shoulderEdge(p), shoulderEdge, -0.015, shoulder);
    ribbon(p => -asphaltEdge(p), asphaltEdge, 0, this.roadMaterial);
    // The real picture paints its lines into the asphalt itself (real/road.ts). The ribbons' materials are made and
    // registered only here, so a real course leaves none unattached (the teardown finds materials through the road).
    if (!isRealPicture()) {
      const stripes = { white: [] as number[], yellow: [] as number[] };
      for (let i = 0; i < course.poses.length - 1; i++) {
        const a = course.poses[i]!, b = course.poses[i + 1]!;
        paintRoadLines(sections[i]!, sections[i + 1]!, Math.floor((a.p + b.p) / 10) % 2 === 0, (from, to, colour) => {
          const corners = [point(a, from - .075, .013), point(a, from + .075, .013), point(b, to + .075, .013), point(b, to - .075, .013)];
          for (const index of [0, 2, 1, 0, 3, 2]) {
            const v = corners[index]!; stripes[colour].push(v.x, v.y, v.z);
          }
        });
      }
      for (const colour of ['white', 'yellow'] as const) {
        if (!stripes[colour].length) continue;
        const paint = new THREE.MeshStandardMaterial({ color: colour === 'white' ? '#d7cebe' : '#c2a368', roughness: .89 });
        this.vehicleAmbient.decorate(paint); this.streetPools.decorate(paint);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(stripes[colour], 3)); g.computeVertexNormals();
        const mesh = new THREE.Mesh(g, paint); mesh.receiveShadow = true; this.road.add(mesh);
      }
    }
    // The period city builds its own lot edges; its Arcade forests and the
    // classic city keep their boundary walls.
    const districts = this.periodDistrictAt;
    const zebras = this.periodCity.zebraCrossings();
    // Leave boarding points open in both kinds of rail. The raised walk
    // stays at boarding height, unlike the lowered kerb across a driveway.
    const approaches = this.periodCity.approaches();
    const stops = isRealPicture() && this.periodCity.active ? courseStops(course) : [];
    this.approaches = [...approaches, ...stops];
    const hakone = this.periodCity.hakone1986, nikko = this.periodCity.nikko1986;
    if (this.realPicture) {
      this.speakerSites = this.periodCity.speakerSites();
      this.hallTreeGap = this.periodCity.hallTreeGaps();
    }
    this.lampStation = (p, side) => (course.style === 2 && Math.abs(p) < 62 && districts?.(p, side < 0 ? -1 : 1) === 'ravine')
      || (nikko && daiyaRoadside(p, side) && p < (side > 0 ? 1844 : 1820))
      || (hakone && side > 0 && p >= 4950 && p < 5145)
      ? null : fixtureStation(hakone && side > 0 && p === 6006 ? 6011 : p,
        side, zebras, bridges, approaches, course.circuit ? course.length : 0);
    // The hillside's ground, for the real picture's boundary wall: only the spans it holds up (critique 3's E2).
    const posts = isRealPicture() && this.periodCity.active ? this.parkedCars.posts : undefined;
    this.parkedCars.posts.length = 0;
    const infrastructure = createRoadsideInfrastructure(course.poses, course.style === 3, !this.periodCity.active
      || (course.style !== 3 && !!districts && ((p: number, side: number) =>
        districts(p, side < 0 ? -1 : 1) === 'forest' && !(hakone && hakoneRoadside(p, side))
        && !(nikko && (daiyaRoadside(p, side) || nikkoFrontage(p, side) || isRealPicture() && kiyotakiOpening(p, side))))),
      this.slope?.heightAt, p => districts?.(p, -1) === 'ravine' || this.lampStation(p, -1) !== p
        || (hakone && inOhiradaiCurve(p)), bridges, approaches, posts);
    // The open mountain sky lights the upper lip of the steel and bounces
    // off the ochre paving. Clear the shared rail tint when leaving the pass.
    const iroha = isRealPicture() && route === 'irohazaka-1986';
    this.railBeam.emissive.setHex(iroha ? 0xb4a59a : 0);
    (this.posts.material as THREE.MeshStandardMaterial).emissive.setHex(iroha ? 0x776c69 : 0);
    if (iroha) shoulder.emissive.setRGB(.078, .037, .021);
    // Kerbs and sidewalks too: under the low sunrise their rough concrete
    // otherwise scatters one smooth cream glare band along the shoulder,
    // where sunrise-wide's roadside stays diffuse (faint warm speckle).
    infrastructure.traverse(object => {
      if (!(object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial)) return;
      // The indexed utility fittings include the shader-expanded cables.
      if (this.realPicture) limitRoadDraw(object, !!object.geometry.index);
      if (object.name === 'Beveled curb and sidewalk') {
        shareSpecularLimits(object.material, this.roadFinish, true);
        if (iroha) object.material.emissive.setRGB(.57, .32, .2);
      }
      if (object.material.userData.worldGi) this.streetPools.decorate(object.material);
    });
    this.road.add(infrastructure);
    if (isRealPicture()) setRealRoadCrossings(this.periodCity.active ? this.periodCity.zebraCrossings() : [], typeof course.key === 'number' ? undefined : (course.key as CompiledStreetTrack).id);
    if (isRealPicture()) {
      // Round 27 (ROAD): the period paint and road furniture (real/road-marks.ts, real/road-furniture.ts), once per course.
      const dressing = scene ?? (typeof course.key === 'number' && this.periodDistrictAt ? arcadePeriodScenery(course.style, course.roadRevision, course.periodWidths) : undefined);
      const plan = setRealRoadMarks({ course, districtAt: this.periodDistrictAt, crossings: this.periodCity.active ? this.periodCity.zebraCrossings() : [],
        customFurniture: (p, side) => !!approachAt(stops, p, side, .3)
          || (hakone && hakoneFurniture(p)) || (nikko && p >= 1730 && p < 1800),
        bridges: dressing?.crossings ?? [], markers: this.periodCity.active ? dressing?.street?.markers : undefined,
        cityMirrors: p => !!dressing?.street?.litter?.some(([a, b]) => p >= a && p < b) },
        route === 'tokyo-1986' ? THREE.MathUtils.radToDeg(SUNRISE_AZIMUTH)
          : route === 'nara-1986' || route === 'irohazaka-1986' ? scene?.mood.sun : undefined,
        course.key === 2 ? this.periodCity.avenueTrees() : undefined,
        course.key === 2 ? this.periodCity.avenueFronts : undefined);
      const furniture = buildRealRoadFurniture(plan, course);
      if (furniture) { limitRoadDraw(furniture); this.road.add(furniture); }
    }
    this.giLampHeads = this.periodCity.active ? courseGiLampHeads(course, p => poseAt(course, p), this.lampStation, posts) : [];
    // Round 25 (forest-mass.ts): the wooded stretches' massed forest, on the ground the trees already stand on.
    const slope = this.slope, wooded = districts;
    // The Arcade passes only: the street routes plant their own verges (period-city flora), which low-poly crowns crowded,
    // and Nikkō's cherry avenue (style 2) keeps its open dawn views, which a forest behind the cherries closed and darkened.
    // Round 26, the real picture only: the old capitals' momiji hills too (Nara's forest slopes: photographed trees),
    // past their own roadside maples.
    const realMomiji = isRealPicture() && (course.style === 3 || course.style === 2) && sceneFor(course)?.trees?.kind === 'momiji';
    this.forestMass.setCourse(this.periodCity.active && (course.style !== 2 && course.style !== 3 && !sceneFor(course) || realMomiji) && slope && wooded ? { length: course.length, circuit: course.circuit,
      from: course.poses[0]!.p, to: course.poses.at(-1)!.p, pose: p => poseAt(course, p), groundAt: slope.heightAt,
      clear: (x, z, radius, p, road) => stopPlantingClear(stops, x, z, radius)
        && !(realMomiji && route === 'nara-1986' && kasugaGlade(x, z))
        && slope.clearOfOtherLegs(x, z, p, road) && this.periodCity.plantingClear(x, z, radius),
      wooded: (p, side) => wooded(p, side) === 'forest', lamps: this.giLampHeads,
      stand: realMomiji && route === 'irohazaka-1986' ? irohazakaStand : undefined,
      season: this.momiji && !course.storySummer ? 'autumn' : 'summer', ...(realMomiji ? course.style === 2 ? { verge: false, density: .35, sugi: .5 } : { verge: false, density: .5 } : {}) } : null);
    this.groundCover.setCourse(isRealPicture() && this.periodCity.active && districts ? { length: course.length, circuit: course.circuit,
      from: course.poses[0]!.p, to: course.poses.at(-1)!.p, pose: p => poseAt(course, p), season: this.momiji && !course.storySummer ? 'autumn' : 'summer',
      groundAt: (x, z) => { const h = slope?.heightAt(x, z); return h !== undefined && Number.isFinite(h) ? h : this.cityGround?.(x, z) ?? null; },
      clear: (x, z, radius, p) => stopPlantingClear(stops, x, z, radius)
        && this.periodCity.plantingClear(x, z, radius) && (!slope || slope.clearOfOtherLegs(x, z, p, GROUND_FROM)),
      cover: (p, side) => {
        // The stone cap beside Shinkyō, the walking route and the
        // station-side approach have planting beds of their own.
        if (nikko && (daiyaRoadside(p, side) && p < (side > 0 ? 1844 : 1806) || nikkoFrontage(p, side))) return null;
        if (route === 'nara-1986' && side === 1 && p >= 3731 && p < 3746) return 'open';
        const d = districts(p, side);
        return d === 'forest' ? 'wood' : ['rural', 'park', 'moat', 'shrine', 'temple', 'pond', 'nikko'].includes(d) ? 'open' : null;
      },
      walkwayAt: bridges.length ? p => !deckOrTaper(bridges, p) : undefined,
      canopy: scene?.street?.mountainWoods === 'irohazaka' ? irohazakaCanopy : undefined,
      litter: scene?.street?.litter, oneWay: realRoadOneWay(typeof course.key === 'number' ? undefined : (course.key as CompiledStreetTrack).id) } : null);
    if (isRealPicture()) decorateRealFarAutumn(this.scene, this.momiji && !course.storySummer ? 1 : 0);
    if (isRealPicture()) this.pondEdges.plant(this.scene, this.periodCity.group, this.periodCity.active ? this.periodCity.water : undefined,
      this.momiji && !course.storySummer, pondShore(course.poses, this.periodDistrictAt, scene?.street?.canals),
      (x, z, radius) => roadPlantingClear(course, x, z, radius));
  }

  private prepareCityBlocks(): void {
    if (this.course?.style !== 3 || this.periodCity.active || !this.streetscape || !this.cityBatch || !this.cityGround) return;
    this.cityLayout = cityLayouts.get(this.course) ?? createCityBlocks(this.streetscape, this.cityBatch.bounds,
      { groundHeightAt: this.cityGround });
    cityLayouts.set(this.course, this.cityLayout);
    this.cityPlotLayout = cityPlotLayouts.get(this.course) ?? createCityPlots(this.cityLayout, this.streetscape,
      this.cityBatch.bounds, { groundHeightAt: this.cityGround });
    cityPlotLayouts.set(this.course, this.cityPlotLayout);
    this.cityGardenLayout = cityGardenLayouts.get(this.course) ?? createCityGardens(this.cityPlotLayout, { groundHeightAt: this.cityGround });
    cityGardenLayouts.set(this.course, this.cityGardenLayout);
  }

  private placeScenery(course: Course, progress: number): void {
    const cell = Math.floor(progress / 20); if (cell === this.sceneryCell) return;
    const refresh = Number.isNaN(this.sceneryCell);
    this.sceneryCell = cell;
    this.forestMass.place(progress);
    const place = (group: THREE.Object3D, p: number, side: number, clearance: number, facing = true) => {
      const at = poseAt(course, p); group.position.copy(point(at, side * (at.width + clearance)));
      group.rotation.y = at.heading + (facing ? side === -1 ? -Math.PI / 2 : Math.PI / 2 : 0);
      group.visible = course.circuit || p >= course.poses[0]!.p && p <= course.poses.at(-1)!.p;
    };
    // Keep shared stations fixed in the world. Only instances that have left
    // the visible window are reassigned to newly arriving stations.
    const populate = (groups: THREE.Group[], spacing: number, behind: number, phase: number,
      update: (group: THREE.Group, station: number, p: number, side: number) => void,
      avenue?: ReturnType<typeof avenueSpacing>) => {
      const stationCount = Math.max(1, Math.ceil(course.length / spacing));
      const step = course.circuit ? course.length / stationCount : spacing;
      const position = course.circuit ? modulo(progress, course.length) : progress;
      const start = Math.floor((avenue ? avenue.grid(position - behind) : position - behind) / step);
      for (let sideIndex = 0; sideIndex < 2; sideIndex++) {
        const pool = groups.filter((_, i) => i % 2 === sideIndex);
        const count = course.circuit ? Math.min(pool.length, stationCount) : pool.length;
        const stations = Array.from({ length: count }, (_, i) => course.circuit ? modulo(start + i, stationCount) : start + i);
        const wanted = new Set(stations);
        const retained = new Map<number, THREE.Group>();
        const available: THREE.Group[] = [];
        for (const group of pool) {
          const station = group.userData.raceSceneryStation as number | undefined;
          if (station !== undefined && wanted.has(station) && !retained.has(station)) retained.set(station, group);
          else { group.visible = false; available.push(group); }
        }
        for (const station of stations) {
          const existing = retained.get(station);
          // A station's transform and planting clearance are fixed for the course. The street-tree
          // models may be replaced asynchronously while their detailed assets load.
          if (existing && !refresh && groups !== this.trees) continue;
          const group = existing ?? available.pop()!;
          group.userData.raceSceneryStation = station;
          const offset = station * step + (sideIndex ? phase : 0);
          const p = avenue ? avenue.road(offset) : offset;
          update(group, avenue ? avenue.seed(station, p) : station, p, sideIndex ? 1 : -1);
        }
      }
    };
    const periodCity = this.periodCity.active;
    const crossings = this.periodCity.zebraCrossings(), lap = course.circuit ? course.length : 0;
    const nikko = this.periodCity.nikko1986;
    const kasuga = isRealPicture() && typeof course.key !== 'number' && (course.key as CompiledStreetTrack).id === 'nara-1986';
    // The close, individually placed maples may overhang a bus stop. Keep
    // their trunks and root flares off the paving, as for the massed forest.
    const stops = periodCity && isRealPicture() ? courseStops(course) : [];
    const clear = (x: number, z: number, radius: number) => periodCity
      ? !(kasuga && kasugaGlade(x, z)) && !(nikko && inKanaya(course, x, z))
        && stopPlantingClear(stops, x, z, Math.min(radius, .68)) && this.periodCity.plantingClear(x, z, radius)
      : roadPlantingClear(course, x, z, radius);
    const layout = this.streetscape!, window = selectStreetscape(layout, progress);
    const assign = (pool: THREE.Group[], placements: readonly StreetscapePlacement[], variants: number) => {
      const available = new Set(pool), retained = new Map(pool.map(group => [group.userData.raceSceneryStation, group]));
      const wanted = new Set(placements.map(placement => placement.id));
      for (const group of pool) group.visible = false;
      for (const placement of placements) {
        const group = retained.get(placement.id) ?? pool.find((candidate, index) => available.has(candidate)
          && !wanted.has(candidate.userData.raceSceneryStation) && (variants === 1 || index % variants === placement.variant));
        if (!group) continue;
        available.delete(group); group.userData.raceSceneryStation = placement.id;
        group.userData.streetscapeBlock = placement.block;
        place(group, placement.p, placement.side, placement.clearance, placement.kind !== 'tree');
        group.scale.fromArray(placement.scale); group.rotation.y += placement.yaw;
        if (placement.kind === 'tree') group.visible = group.visible && clear(group.position.x, group.position.z, group.scale.x);
      }
    };
    const route = typeof course.key === 'number' ? `arcade-${course.key}` : (course.key as CompiledStreetTrack).id;
    const shifted = (p: number, shift: number) => course.circuit ? modulo(p + shift, course.length) : p + shift;
    const authored = (p: number) => course.roadRevision === SHINKO_1986 ? originalHarborStation(p) : p;
    const gion = isRealPicture() && sceneFor(course)?.signs === 'kyoto';
    // Shijō has its own staggered row below the galleries. A second
    // avenue of keyaki here would grow through the projecting inn signs.
    const shijo = (p: number) => gion && p >= 3160 && p < 3510;
    const tokyoGardens = isRealPicture() && route === 'tokyo-1986';
    const irohaSites = isRealPicture() && route === 'irohazaka-1986';
    const aizuGardens = isRealPicture() && route === 'aizu-wakamatsu-1986';
    const clearing = (p: number, side: number, far = false) => (irohaSites && irohaOpening(p, side))
      || (nikko && isRealPicture() && !far && kiyotakiOpening(p, side))
      || (kasuga && naraOpening(p, side, far)) || (aizuGardens && aizuOpening(p, side, far)) || (gion && kyotoOpening(p, side, far));
    const forecourt = (p: number, side: number) => (nikko && (daiyaRoadside(p, side) || nikkoFrontage(p, side)))
      || clearing(p, side)
      || (tokyoGardens && side < 0 && (hibiyaEntrance(p) || Math.abs(p - TOKYO_1986_STREET.torii!) < 16))
      || !!approachAt(this.approaches, p, side, 2.5);
    const avenue = avenueSpacing(route, course.roadRevision === SHINKO_1986 ? shinkoStation(2190) : 2190);
    assign(this.buildings, periodCity ? [] : window.buildings, 4);
    assign(this.apartments, periodCity ? [] : window.apartments, 2);
    const beds: KerbBed[] = [];
    if (!periodCity) assign(this.trees, window.trees, 1);
    // Preserve the alignment of planted avenues, with individual gaps and growth.
    else populate(this.trees, 15, 60, 7.5, (tree, station, p, side) => {
      const site = plantingSite(station, side, 'avenue');
      const park = avenue?.kerb(p, site.shift, STREET_LAMP.spacing);
      p = park?.p ?? shifted(p, site.shift * 1.2);
      const district = this.periodDistrictAt?.(p, side as -1 | 1);
      const kind = avenueTree(route, authored(p), district, site.gap);
      if (!kind || shijo(p) || forecourt(p, side) || course.style === 2 || this.hallTreeGap?.(p, side)) { tree.visible = false; return; }
      // Keep the planters square to the kerb and clear of the shopping-street lamps.
      const kerb = district === 'kanda' || (isRealPicture() && realKerbRow(typeof course.key === 'number' ? undefined : (course.key as CompiledStreetTrack).id, district));
      place(tree, p, side, park?.clearance ?? (kerb ? 1.15 : 2.55 + .35 * site.depth), false);
      tree.scale.setScalar((kerb ? .61 : .59) + site.growth * .2);
      // Pollard the street trees below the projecting trade signs at Kanda.
      if (isRealPicture() && route === 'tokyo-1986' && district === 'kanda') {
        tree.scale.multiplyScalar(side > 0 && p > 6640 && p < 6710 ? .51 : .76);
      }
      tree.rotation.y += site.yaw;
      if (isRealPicture()) {
        if (kerb) tree.visible = tree.visible && setKerbTree(tree, kind, site.yaw, p, crossings, clear, lap);
        else setStreetSpecies(tree, kind);
      } else if (kerb && !kerbCrossingClear(crossings, p, .9, lap)) tree.visible = false;
      tree.visible = tree.visible && (!kerb || modulo(p, 16) > 3 && modulo(p, 16) < 13)
        && clear(tree.position.x, tree.position.z, park?.radius ?? (kerb ? .9 : 2.1));
      if (tree.visible && kerb && isRealPicture()) beds.push(kerbBedFootprint(tree, site.yaw));
    }, avenue);
    this.periodCity.setKerbBeds(beds);
    // Keep water, the freight yards and Wakakusa's grazed summit clear.
    const wooded = (p: number, side: number) => !periodCity
      || woodlandDensity(route, authored(p), this.periodDistrictAt?.(p, side as -1 | 1), false, side) > 0;
    // Wild cherries around Nikkō, and the planted walk on Chidorigafuchi's left curb.
    const flowering = sceneFor(course)?.trees;
    // On the real Nikkō road they stand only where its street plan says (none along the main street).
    const groves = nikko ? MOUNTAIN_BLOSSOM : sceneFor(course) ? undefined : ARCADE_1986_STREET[course.style]?.blossom;
    const blossoming = (p: number, side: number) => periodCity && (!sceneFor(course) && course.style === 2
      ? !(nikko && daiyaRoadside(p, side)) && wooded(p, side) && (!groves || groves.some(([from, to]) => p >= from && p < to))
      : !!flowering && (side > 0 || flowering.bothSides) && !!this.sakuraRange && p >= this.sakuraRange[0] && p <= this.sakuraRange[1]
        && (!flowering.bothSides || wooded(p, side)));
    // Chiyoda's 1979 Chidorigafuchi walk has roughly 100 cherries over 700 m.
    // In the hills the flowering trees occur in loose groups at varied depths.
    const momiji = flowering?.kind === 'momiji', walk = route === 'tokyo-1986';
    const spacing = walk ? 7 : momiji ? 8 : 12;
    populate(this.sakura, spacing, momiji || walk ? 16 : 50, spacing / 2, (tree, station, p, side) => {
      const site = plantingSite(station, side, 'flowering');
      p = shifted(p, site.shift * (walk ? .8 : 1.9));
      const district = this.periodDistrictAt?.(p, side as -1 | 1);
      // Smaller, staggered maples at the shop doors leave a view of the dining galleries.
      const kerb = shijo(p) && modulo(station, 5) === (side > 0 ? 1 : 4);
      if (kerb && !kerbCrossingClear(crossings, p, .85, lap)) { tree.visible = false; return; }
      if (clearing(p, side)) { tree.visible = false; return; }
      if (!kerb && (!blossoming(p, side) || site.gap >= floweringDensity(route, district))) { tree.visible = false; return; }
      const iroha = irohaSites && !course.storySummer;
      if (iroha) setStreetSpecies(tree, autumnCrown(irohazakaVerge(p, side), site.species, true));
      // In the spring illustration the wild cherries grow behind the planted double row.
      const behindWalk = isRealPicture() && course.key === 2 && !nikko && !course.storySummer;
      const verge = iroha && irohazakaCanopy(p) > 0;
      const offset = kerb ? 1.3 : walk ? 2.85 + site.depth * .45 : verge ? 3.1 + site.depth ** 2 * 3.6 : (behindWalk ? 7 : 2.9) + site.depth ** 2 * 6;
      place(tree, p, side, offset, false);
      if (district === 'forest') {
        if (this.slope) tree.position.y = this.slope.heightAt(tree.position.x, tree.position.z);
        else tree.position.y += terrainHeightAt(offset, p, side);
      }
      tree.scale.setScalar(kerb ? .43 + site.growth * .15 : 1.04 + site.growth * .36);
      if (walk && isRealPicture()) {
        // Use every second bay for the larger spreading crowns. Keep
        // their lower boughs above the pedestrians and the water in view.
        if (station % 2 !== 0) { tree.visible = false; return; }
        tree.scale.setScalar(1.21 + .19 * site.growth);
        tree.position.y -= .09;
      }
      if (verge) {
        // Young broad crowns below the lamps alternate with taller,
        // narrower ones. Keep the fork clear of the road edge.
        const spread = .82 + .26 * site.depth;
        tree.scale.set(spread, .97 + .35 * site.growth, spread);
        tree.scale.multiplyScalar(1 - .19 * irohazakaVista(p));
      }
      tree.rotation.y += site.yaw;
      tree.visible = tree.visible && Number.isFinite(tree.position.y) && clear(tree.position.x, tree.position.z, kerb ? .85 : 2.2)
        && (!this.slope || this.slope.clearOfOtherLegs(tree.position.x, tree.position.z, p, 2.5));
    });
    if (this.cityLayout && this.cityBatch) {
      const cityWindow = selectCityBlocks(this.cityLayout, progress);
      this.cityBatch.setPlacements(cityWindow);
      this.cityPlotBatch.setPlots(this.cityPlotLayout ?? null, cityWindow);
      this.cityGardenBatch.setGardens(this.cityGardenLayout ?? null, cityWindow);
      for (const tree of this.trees) tree.visible = tree.visible
        && cityBlocksPlantingClear(this.cityLayout, tree.position.x, tree.position.z, 5.1 * tree.scale.x)
        && (!this.cityPlotLayout || cityPlotsPlantingClear(this.cityPlotLayout, tree.position.x, tree.position.z, 5.1 * tree.scale.x));
    }
    // The same stand continues up the slope. The two pools scatter independently
    // across it, retaining a species mix specific to that part of the road.
    const plantWoods = (tree: THREE.Group, station: number, p: number, side: number, far: boolean) => {
      const site = plantingSite(station, side, far ? 'ridge' : 'wood');
      if (periodCity) p = shifted(p, site.shift * (far ? 3 : 1.9));
      const district = this.periodDistrictAt?.(p, side as -1 | 1);
      if (periodCity && (site.gap >= woodlandDensity(route, authored(p), district, far, side)
        || (far ? clearing(p, side, true) : forecourt(p, side)))) {
        tree.visible = false; return;
      }
      const autumn = this.momiji && !course.storySummer;
      if (isRealPicture()) setStreetSpecies(tree, periodCity
        ? woodlandTree(route, authored(p), side, district, far, autumn, site.species)
        : realForestKind(station + (far ? 5000 : 0), side, autumn));
      if (periodCity && course.style === 3) {
        const open = this.periodCity.openAt(p, side as -1 | 1), variant = Math.floor(site.growth * 11);
        if (!open) { tree.visible = false; return; }
        let offset = far ? 26 + site.depth * 27 : 8 + site.depth * 15, lift = 0;
        if (open.district === 'moat') {
          // Chidorigafuchi's curb is planted with the cherries instead.
          if (!far && this.sakuraRange && p >= this.sakuraRange[0] && p <= this.sakuraRange[1]) { tree.visible = false; return; }
          offset = far ? MOAT.water + moatWidth(p) + MOAT.batter + 5 + site.depth * 13.5 : 2.75 + site.depth * .35;
          lift = far ? MOAT.top : 0;
        } else if (open.district === 'forest' && !this.slope) lift = terrainHeightAt(offset, p, side);
        place(tree, p, side, offset, false);
        tree.position.y += lift;
        if (open.district === 'forest' && this.slope) {
          tree.position.y = this.slope.heightAt(tree.position.x, tree.position.z);
          if (!Number.isFinite(tree.position.y) || !this.slope.clearOfOtherLegs(tree.position.x, tree.position.z, p, 3)) { tree.visible = false; return; }
        }
        tree.scale.setScalar((far ? 1.18 : .85) + site.growth * .53);
        if (isRealPicture() && !far && open.district === 'moat') setRealMoatCurbTree(tree, variant, this.momiji && !course.storySummer);
        if (isRealPicture() && route === 'tokyo-1986' && !far && open.district === 'moat') {
          // Leave the stone wall and its reflection visible between the
          // pines. Keep the older, taller trees on the palace bank.
          if (station % 2 === 0) { tree.visible = false; return; }
          tree.scale.multiplyScalar(.64 + site.growth * .1);
          tree.position.y -= .12;
        }
        // Young maples on the narrow grass strip at Tsuruga-jō. Set the
        // root flares into the verge and keep the parapet visible between them.
        if (isRealPicture() && route === 'aizu-wakamatsu-1986' && open.district === 'moat') {
          if (!far) {
            // An opening in every three planting bays gives a
            // clear view over the railing to the stonework and lanterns.
            if (station % 3 === 1) { tree.visible = false; return; }
            tree.scale.multiplyScalar(.43 + site.growth * .07);
          }
          tree.position.y -= .14;
        }
        tree.rotation.y += site.yaw;
        const radius = !far && open.district === 'moat' ? 1.4 : 3;
        tree.visible = tree.visible && clear(tree.position.x, tree.position.z, radius);
        return;
      }
      const offset = far ? 54 + site.depth * 38 : 19 + site.depth * 16;
      place(tree, p, side, offset, false);
      tree.scale.setScalar((far ? 1.4 : 1.29) + site.growth * (far ? .66 : .54));
      if (route === 'irohazaka-1986' && !course.storySummer && isRealPicture()) tree.scale.multiplyScalar(1 - .5 * irohazakaVista(p));
      tree.rotation.y += site.yaw;
      if (course.style === 3) {
        tree.scale.multiplyScalar(.75);
        tree.visible = tree.visible && !far && site.gap < .29;
      } else if (this.slope) {
        tree.position.y = this.slope.heightAt(tree.position.x, tree.position.z);
        tree.visible = tree.visible && Number.isFinite(tree.position.y) && this.slope.clearOfOtherLegs(tree.position.x, tree.position.z, p, 3);
      } else tree.position.y += terrainHeightAt(offset, p, side);
      tree.visible = tree.visible && clear(tree.position.x, tree.position.z, 3.6 * tree.scale.x)
        && streetscapePlantingClear(layout, p, side as -1 | 1, offset, 5.1 * tree.scale.x);
      if (this.cityLayout) tree.visible = tree.visible
        && cityBlocksPlantingClear(this.cityLayout, tree.position.x, tree.position.z, 5.1 * tree.scale.x);
      if (this.cityPlotLayout) tree.visible = tree.visible
        && cityPlotsPlantingClear(this.cityPlotLayout, tree.position.x, tree.position.z, 5.1 * tree.scale.x);
    };
    populate(this.forest, 8, 65, 4, (tree, station, p, side) => plantWoods(tree, station, p, side, false));
    populate(this.woodland, 12, 70, 6, (tree, station, p, side) => plantWoods(tree, station, p, side, true));
    const patchSpacing = 24, patchCount = Math.max(1, Math.ceil(course.length / patchSpacing));
    const patchStep = course.circuit ? course.length / patchCount : patchSpacing;
    const patchStart = Math.floor((progress - 48) / patchStep);
    if (this.understory && (refresh || this.understoryStart !== patchStart)) {
      const patches: UnderstoryPatch[] = [];
      if (refresh) this.plantHeights.clear();
      const nextHeights = new Map<number, number[]>();
      for (let i = 0; i < 15; i++) for (const side of [-1, 1]) {
        const station = course.circuit ? modulo(patchStart + i, patchCount) : patchStart + i, p = station * patchStep;
        if (!course.circuit && (p < course.poses[0]!.p || p > course.poses.at(-1)!.p)) continue;
        if (nikko && (daiyaRoadside(p, side) || nikkoFrontage(p, side))) continue;
        if (course.style === 3 && modulo(station, 3) !== 0) continue;
        const at = poseAt(course, p), offset = course.style === 3 ? 18 : 31, width = course.style === 3 ? 5 : 16;
        if (!streetscapePlantingClear(layout, p, side as -1 | 1, offset, course.style === 3 ? 5 : 11)) continue;
        const center = point(at, side * (at.width + offset));
        if (this.cityLayout && !cityBlocksPlantingClear(this.cityLayout, center.x, center.z, 5)) continue;
        if (this.cityPlotLayout && !cityPlotsPlantingClear(this.cityPlotLayout, center.x, center.z, Math.hypot(width, patchStep) / 2)) continue;
        if (!wooded(p, side) || this.periodCity.openAt(p, side as -1 | 1)?.district === 'moat') continue;
        const bankHeight = (distance: number, stationP: number) => {
          return course.style === 3 ? 0 : terrainHeightAt(distance, stationP, side);
        };
        const slope = this.slope;
        if (slope) {
          center.y = slope.heightAt(center.x, center.z);
          if (!Number.isFinite(center.y) || !slope.clearOfOtherLegs(center.x, center.z, p, 9)) continue;
        } else center.y += bankHeight(offset, p);
        const seed = station * 31 + side * 197;
        const heights = this.plantHeights.get(seed) ?? [];
        nextHeights.set(seed, heights);
        const c = Math.cos(at.heading), s = Math.sin(at.heading);
        patches.push({ seed, placementKey: heights, x: center.x, y: center.y, z: center.z, clear,
          heading: at.heading, width, depth: patchStep,
          density: course.style === 3 ? 0.45 : 0.85, detail: 'far', castShadow: i < 5,
          heightAt: retainedPlantHeights(heights, slope ? (x, z) => {
            // A patch is a rigid rectangle, even inside a hairpin. Sample its actual roots.
            const h = slope.heightAt(center.x + c * x + s * z, center.z - s * x + c * z);
            return Number.isFinite(h) ? h - center.y : 0;
          } : (x, z) => bankHeight(offset + side * x, p + z) - bankHeight(offset, p) + poseAt(course, p + z).y - at.y) });
      }
      this.understory.setPatches(patches);
      this.plantHeights = nextHeights;
      this.understoryStart = patchStart;
    }
    populate(this.lamps, STREET_LAMP.spacing, 50, 0, (lamp, index, p, side) => {
      const station = this.lampStation(p, side);
      // A retained lamp skips this callback until its station changes.
      lamp.userData.speaker = station === p && index > 0 && this.speakerSites.has(side * index);
      if (station === null) lamp.visible = false;
      else place(lamp, station, side, STREET_LAMP.clearance);
    });
    this.closestLamps.length = 0;
    const speakers = this.speakers;
    if (speakers) speakers.count = 0;
    for (const lamp of this.lamps) {
      if (!lamp.visible) continue;
      lamp.updateWorldMatrix(true, false);
      lamp.head.set(0, STREET_LAMP.headHeight, -STREET_LAMP.arm).applyMatrix4(lamp.matrixWorld);
      lamp.lens.copy(LAMP_LENS.position).applyMatrix4(lamp.matrixWorld);
      for (const mesh of this.lampMeshes) mesh.setMatrixAt(this.closestLamps.length, lamp.matrix);
      if (speakers && lamp.userData.speaker) speakers.setMatrixAt(speakers.count++, lamp.matrix);
      this.closestLamps.push(lamp);
    }
    if (speakers && speakers.count) speakers.instanceMatrix.needsUpdate = true;
    for (const mesh of this.lampMeshes) {
      mesh.count = this.closestLamps.length; mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    this.posts.count = this.rails.count = 0;
    const banners = this.clubBanners;
    if (banners) banners.count = 0;
    const railCount = railStationCount(course.length);
    const railStep = course.circuit ? course.length / railCount : 5;
    const railProgress = course.circuit ? modulo(progress, course.length) : progress;
    const railStart = Math.floor((railProgress - 70) / railStep);
    const decks = periodCity ? this.periodCity.bridges() : undefined;
    const pipes = this.realPedestrianRails();
    pipes?.begin(course, Math.floor(railStart / 20));
    this.railStations.place({ course, refresh, start: railStart, circuitStations: course.circuit ? railCount : 0,
      beams: this.rails, posts: this.posts, banners, pipes }, (railIndex, pipe) => {
      const p = railIndex * railStep;
      if (!course.circuit && (p < course.poses[0]!.p || p + railStep > course.poses.at(-1)!.p)) return;
      // At Ōhiradai the guardrail follows the outer apron, with a break
      // at the lane down to the lodge. The island has its own low kerb.
      if (this.periodCity.hakone1986 && inOhiradaiCurve(p)) return;
      const span = crossingRailSpan(p, railStep, crossings, this.roadReal, lap, decks);
      if (!span) return;
      const a = poseAt(course, span.from), b = poseAt(course, span.to);
      for (const side of [-1, 1]) {
        if (course.style === 2 && this.periodDistrictAt?.(p + railStep / 2, side as -1 | 1) === 'ravine') continue;
        const drive = approachAt(this.approaches, p + railStep / 2, side, railStep / 2 + .1);
        const district = this.periodDistrictAt?.(p, side as -1 | 1);
        if (pipes && pedestrianRail(district)) {
          const run = drive ? approachRailSpan(span.from, span.to, drive) : span;
          if (!run) continue;
          const start = run.from === span.from ? a : poseAt(course, run.from);
          const end = run.to === span.to ? b : poseAt(course, run.to);
          const first = point(start, side * (start.width + .6), .7), last = point(end, side * (end.width + .6), .7);
          pipe(first, last, start.heading, span.last || end !== b, district);
          if (banners && !drive && !span.first && !span.last && span.from === p && span.to === p + railStep
            && pipeClubSite(railIndex, side, district)) banners.hangPipe(first, last, side, railIndex);
          continue;
        }
        const before = this.rails.count;
        addGuardrailRun(this.rails, this.posts, this.scratch, a, b, side, this.roadReal, periodCity ? course : null, span.first, span.last, drive);
        if (banners && !drive && !span.first && !span.last && span.from === p && span.to === p + railStep
          && this.rails.count > before && clubSite(railIndex, side, district)) banners.hang(this.scratch.matrix);
      }
    });
    this.posts.instanceMatrix.needsUpdate = this.rails.instanceMatrix.needsUpdate = true;
    banners?.upload();
    pipes?.end();
  }

  /** Round 25 (cars, carTailReflect): the lens-wide tail reflection only where the pixel-art pass paints the wet road. */
  private tailLook(): number {
    return this.pixelArtActive && this.pixelArt.wetPaintActive ? this.pixelArt.carTailReflect : 0;
  }

  private updateSceneMatrices(): void {
    updateRaceMatrices(this.scene, this.rigidScenery, this.batchGroups, RaceWorld.rigidBatches);
  }

  /**
   * The lamp windows (LAMP_WINDOWS) for this render of the race camera: lit lamps nearer than LAMP_WINDOW_NEAR or off
   * screen take none; returns how many there are.
   */
  private placeLampWindows(): number {
    let windows = 0;
    if (this.lampWindowsOn && this.lampIntensityNow > 0) {
      const camera = this.camera, tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), minimum = LAMP_WINDOW_CELLS * 2 / ART_SHORT_SIDE;
      for (const lamp of this.closestLamps) {
        if (windows >= LAMP_WINDOWS) break;
        const head = this.windowHead.copy(lamp.head);
        const depth = -head.applyMatrix4(camera.matrixWorldInverse).z;
        if (depth <= LAMP_WINDOW_NEAR) continue;
        head.applyMatrix4(camera.projectionMatrix);
        if (Math.abs(head.x) > 1.05 || Math.abs(head.y) > 1.05) continue;
        // A lamp coming nearer than LAMP_WINDOW_FULL closes its window gradually, so no hole pops shut at LAMP_WINDOW_NEAR.
        lampWindows.value[windows++]!.set(head.x, head.y, depth, Math.max(LAMP_WINDOW_METRES / (depth * tanHalf), minimum)
          * THREE.MathUtils.smoothstep(depth, LAMP_WINDOW_NEAR, LAMP_WINDOW_FULL));
      }
    }
    lampWindowAspect.value = this.camera.aspect;
    lampWindowLight.value.copy(LAMP_WINDOW_LIGHT).multiplyScalar(this.lampWindowGlow * Math.min(1, this.lampIntensityNow / Math.max(1e-3, this.lampIntensityFull)));
    return windows;
  }

  private damageOf(model: CarModel): CarDamageView {
    let damage = this.carDamage.get(model);
    if (!damage) this.carDamage.set(model, damage = createCarDamage(model));
    return damage;
  }

  /** Follows one thrown piece along the course from `p`: the road under it, and the rails on either side of it. */
  private debrisGround(course: Course, p: number): DebrisGround {
    return (position, velocity) => {
      let pose = poseAt(course, p);
      p += (position.x - pose.x) * Math.sin(pose.heading) + (position.z - pose.z) * Math.cos(pose.heading);
      pose = poseAt(course, p);
      const outX = Math.cos(pose.heading), outZ = -Math.sin(pose.heading);
      const lateral = (position.x - pose.x) * outX + (position.z - pose.z) * outZ, over = Math.abs(lateral) - pose.width - 0.45;
      // Anything lower than the rail's top comes back off it; a high piece clears it.
      if (over > 0 && over < 1.2 && position.y < pose.y + 0.85) {
        const side = Math.sign(lateral), out = (velocity.x * outX + velocity.z * outZ) * side;
        position.x -= outX * side * over; position.z -= outZ * side * over;
        if (out > 0) { velocity.x -= outX * side * out * 1.3; velocity.z -= outZ * side * out * 1.3; }
      }
      return pose.y;
    };
  }

  /** Driving-model crashes: sparks at contacts, panels and props thrown down the road, smoke and fire from damaged cars. */
  private crashFrame(course: Course, cars: VisualCar[], crashes: { events: readonly DriveEvent[]; props: readonly Hazard[] } | null, time: number, near: THREE.Vector3): void {
    const reduced = this.reduced.matches, dt = Math.max(1e-3, time - (this.crashTime ?? time - 1 / 60));
    this.crashTime = time;
    const views = this.cars.map((model, i) => {
      const car = cars[i], state = this.crashCarState[i] ??= { detached: 0, velocity: new THREE.Vector3(), position: new THREE.Vector3() };
      const position = model.group.position;
      if (position.distanceToSquared(state.position) < 400) state.velocity.subVectors(position, state.position).divideScalar(dt);
      else state.velocity.set(0, 0, 0);
      state.position.copy(position);
      return { visible: model.group.visible && !!car, object: model.group, velocity: state.velocity, damage: car?.damage ?? 0, wreck: !!car?.wreck };
    });
    for (const event of crashes?.events ?? []) {
      const pose = poseAt(course, event.s), at = point(pose, -event.d, 0.45);
      const model = this.cars[event.slot], seed = (event.tick * 31 + event.slot * 7 + event.other * 13) % 997;
      const jitter = (k: number) => ((seed * (k + 3) * 7919) % 1000) / 1000 - 0.5;
      const forward = new THREE.Vector3(Math.sin(pose.heading), 0, Math.cos(pose.heading));
      const right = new THREE.Vector3(-Math.cos(pose.heading), 0, Math.sin(pose.heading));
      if (event.kind === 'wall' || event.kind === 'scrape' || event.kind === 'car' || event.kind === 'wreck') {
        const velocity = this.crashCarState[event.slot]?.velocity ?? forward;
        this.crash.sparks(at, velocity.clone().multiplyScalar(0.55), Math.min(event.kind === 'scrape' ? 4 : 18, event.kind === 'wreck' ? 14 : event.strength), time, reduced);
        const psi = -(cars[event.slot]?.yaw ?? 0);
        // The hit's change of velocity, turned from the road's axes to the car's, rocks the body on its springs.
        if (model && (event.vs || event.vd)) this.damageOf(model).jolt(event.vs * Math.sin(psi) - event.vd * Math.cos(psi), event.vs * Math.cos(psi) + event.vd * Math.sin(psi));
        if (event.strength > 9 && (event.kind === 'car' || event.kind === 'wall')) this.crash.glass(at, velocity, Math.min(40, Math.round(event.strength * 2)), 0, time, pose.y, reduced);
      } else if (event.kind === 'loose') {
        this.crash.sparks(at, forward.clone().multiplyScalar(event.vs * 0.5), 2, time, reduced);
      } else if (event.kind === 'part' && model?.breakPart) {
        const piece = this.damageOf(model).take(event.other);
        if (!piece) continue;
        model.group.updateMatrixWorld();
        piece.object.applyMatrix4(model.group.matrixWorld);
        const velocity = forward.clone().multiplyScalar(event.vs * 0.82).addScaledVector(right, event.vd)
          .add(new THREE.Vector3(jitter(1) * 4, 2 + Math.abs(jitter(2)) * 4, jitter(3) * 4));
        this.crash.debris(piece.object, velocity, new THREE.Vector3(jitter(4) * 14, jitter(5) * 14, jitter(6) * 14), time, piece.size, pose.y, this.debrisGround(course, event.s));
        this.crash.sparks(at, velocity.clone().multiplyScalar(0.3), 5, time, reduced);
        // Lamps (bits 2 and 3) and mirrors (8 and 9) leave their glass behind.
        if (event.other === 2 || event.other === 3) { this.crash.glass(piece.object.position, velocity, 22, 0, time, pose.y, reduced); this.crash.glass(piece.object.position, velocity, 8, 1, time, pose.y, reduced); }
        else if (event.other === 6) this.crash.glass(piece.object.position, velocity, 16, 2, time, pose.y, reduced);
        else if (event.other === 8 || event.other === 9) this.crash.glass(piece.object.position, velocity, 10, 0, time, pose.y, reduced);
      } else if (event.kind === 'prop') {
        const hazard = crashes?.props[event.other], source = hazard && this.hazards.get(hazard.id);
        if (!source) continue;
        const piece = withShadowMaterials(source, source.clone()); piece.visible = true;
        piece.position.copy(source.position); piece.quaternion.copy(source.quaternion); piece.scale.copy(source.scale);
        const velocity = forward.clone().multiplyScalar(event.vs).addScaledVector(right, event.vd).add(new THREE.Vector3(0, 2.5 + Math.abs(jitter(1)) * 3, 0));
        this.crash.debris(piece, velocity, new THREE.Vector3(jitter(2) * 6, jitter(3) * 3, jitter(4) * 6), time, 1, poseAt(course, hazard.p).y, this.debrisGround(course, hazard.p));
        if (model) this.damageOf(model).jolt(0, -event.strength);
      }
    }
    this.crash.setPainted(this.pixelArtActive && this.pixelArt.carFxPaint > 0);
    this.crash.update(views, time, reduced, near);
    const stats = this.crash.stats;
    this.output.dataset.crashEffects = `${stats.sparks} ${stats.smoke} ${stats.fire} ${stats.debris}`;
  }

  /**
   * Round 23: this frame's bounce light (world-gi.ts). The levels follow the city's night (none by day), the windows'
   * gain and the lamps; the emitters are the lit shop fronts and lamp heads nearest a point ahead of the camera, each
   * fading in from nothing as it enters the set.
   */
  private updateWorldGi(mood: RaceMood, lampIntensity: number, windowGain: number): void {
    const master = this.periodCity.active && Number.isFinite(this.giWorld) ? Math.max(0, this.giWorld) : 0;
    // The city's night runs from 0 by day through about .67 at dusk to 1 and over at night, and stays a little above 0
    // through a late-day route's golden hours: the bounce light waits for dusk (GI_NIGHT), so a sunlit street is untouched.
    const night = THREE.MathUtils.smoothstep(this.periodCity.night, GI_NIGHT[0], GI_NIGHT[1]);
    const lampShare = this.lampIntensityFull > 0 ? THREE.MathUtils.clamp(lampIntensity / this.lampIntensityFull, 0, 1) : 0;
    const parts = this.giParts;
    const dusk = this.giDuskFill > 0;
    const fillNight = dusk ? THREE.MathUtils.smoothstep(this.periodCity.night, GI_FILL_NIGHT[0], GI_FILL_NIGHT[1]) : night;
    this.pixelArt.setGiFill(dusk && this.periodCity.active ? fillNight : 1);
    worldGi.level.value.set(parts.shops * windowGain / WINDOW_LIGHTS.night.gain, parts.fill * (night > 0 ? fillNight / night : 0), parts.windows, parts.lamps * lampShare).multiplyScalar(night * master);
    if (!(worldGi.level.value.x > 0 || worldGi.level.value.w > 0)) return;
    this.camera.getWorldDirection(this.giAim);
    const reference = this.giReference.copy(this.camera.position).addScaledVector(this.giAim.setY(0).normalize(), GI_AHEAD);
    let slot = 0;
    const fixtures = this.periodCity.fixturesNear(reference, GI_SHOP_RANGE, this.giFixtures), points = this.giFixturePoints;
    points.length = fixtures.length;
    for (let i = 0; i < fixtures.length; i++) points[i] = fixtures[i]!.position;
    const shops = this.giShopPicks.select(points, reference, GI_SHOP_RANGE);
    for (let i = 0; i < shops; i++) {
      const pick = this.giShopPicks.picks[i]!;
      const { position, target, hue } = fixtures[pick.index]!;
      // Out over the pavement from a little before the front, part way up its opening.
      const aim = this.giAim.set(target.x - position.x, 0, target.z - position.z);
      if (aim.lengthSq() < 1e-6) aim.set(0, -1, 0); else aim.normalize();
      const at = this.giAt.set(position.x, target.y + (position.y - target.y) * GI_SHOP_HEIGHT, position.z);
      const tint = this.realActive ? tradeLightColour(hue, GI_SHOP_LIGHT, this.giTint) : GI_SHOP_LIGHT;
      setGiEmitter(slot++, at, GI_SHOP_REACH, tint, GI_SHOP_GAIN * pick.weight, aim, 1);
    }
    clearGiEmitters(slot, GI_SHOPS);
    slot = GI_SHOPS;
    const lamps = this.giLampPicks.select(this.giLampHeads, reference, GI_LAMP_RANGE, true);
    // LIGHT publishes a unit-luminance fixture. Use the same spectrum for
    // the spill, keeping the existing bounce energy on the verge.
    const lamp = this.realActive && lightOptions.rig > 0 ? this.giTint.copy(realLightState.lamps.colour)
      .multiplyScalar(.2126 * mood.lamp.r + .7152 * mood.lamp.g + .0722 * mood.lamp.b) : mood.lamp;
    for (let i = 0; i < lamps; i++) {
      const pick = this.giLampPicks.picks[i]!;
      setGiEmitter(slot++, this.giLampHeads[pick.index]!, GI_LAMP_REACH, lamp, GI_LAMP_GAIN * pick.weight, GI_DOWN, GI_LAMP_SPREAD);
    }
    clearGiEmitters(slot, GI_EMITTERS);
  }

  /** The real picture's lamp lenses this frame (nearest first; reused). */
  private readonly realLenses: THREE.Vector3[] = [];
  private realLampHeads(lamps: readonly StreetLamp[]): THREE.Vector3[] {
    this.realLenses.length = lamps.length;
    for (let i = 0; i < lamps.length; i++) this.realLenses[i] = lamps[i]!.lens;
    return this.realLenses;
  }

  private draw(course: Course, cars: VisualCar[], slot: number, view: ReplayCamera, hazards: Hazard[], wet: boolean, time: number,
    light: { readonly mood: RaceMood; readonly daylight: number } | null = null, crashes: { events: readonly DriveEvent[]; props: readonly Hazard[] } | null = null,
    countdown = 0, raceSeconds = time): void {
    this.setCourse(course);
    const pixelFinish = getPixelFinish();
    const useStreetGi = pixelFinish && !this.regionRoute && this.renderingMode !== 'cinematic'
      && this.periodCity.active && Number.isFinite(this.giWorld) && this.giWorld > 0;
    const spotLevel = (isRealPicture() ? realSpotLevel() : null) ?? giSpotLevel(this.giSpots, useStreetGi);
    if (spotLevel !== this.warmSpotLayout) {
      this.applyGiSpotLayout(spotLevel);
      this.selectGiSpotLayout(spotLevel);
    }
    // Keep material variants and geometry stable while their async compilation runs.
    // Simulation and download progress continue independently of rendering.
    const preparation = this.spotWarmups.get(this.warmSpotLayout);
    if (preparation && preparation.state !== 'ready') return;
    const player = cars[slot]; if (!player) return;
    const at = poseAt(course, player.p), ahead = poseAt(course, player.p + 20);
    const reset = !Number.isFinite(this.lastProgress) || player.p < this.lastProgress - 5 || Math.abs(player.p - this.lastProgress) > 100;
    // The real pass's census walks the whole scene after a reset (LIGHT marks the window built whole at once).
    if (reset) censusOf(this.scene)?.requestWhole();
    const dt = reset ? 1 : clamp(time - this.lastTime, 0, 0.1); this.lastTime = time; this.lastProgress = player.p;
    const speed = this.reduced.matches ? 0 : clamp(player.speed / 78, 0, 1);
    // Paving joints that cross the travel fade at speed, where they would strobe (paving-joints.ts).
    pavingUniforms.soraPavingTravel.value.set(Math.sin(at.heading), Math.cos(at.heading)).multiplyScalar(player.speed / 30);
    this.speedEnvelope += (speed - this.speedEnvelope) * (1 - Math.exp(-dt * 7));
    this.boostEnvelope += ((player.boosting && !this.reduced.matches ? 1 : 0) - this.boostEnvelope) * (1 - Math.exp(-dt * 10));
    this.placeScenery(course, player.p);
    this.periodCity.worldGiEnabled = Number.isFinite(this.giWorld) && this.giWorld > 0;
    this.periodCity.update(player.p, reset);
    this.parkedCars.update(isRealPicture() && this.periodCity.active ? this.periodCity['layout'] : null, player.p,
      plateRegion(typeof course.key === 'number' ? course.key : (course.key as CompiledStreetTrack).id));
    const crowdWetness = this.lastRoadWetness;
    const playerPosition = point(at, player.lateral);
    const closestLamps = this.closestLamps;
    // The real picture spends its pools on the road the camera sees: nearest a point ahead of the car (real/light.ts).
    const poolCentre = isRealPicture() && lightOptions.rig > 0 ? point(at, player.lateral, 0, REAL_POOL_AHEAD) : playerPosition;
    for (const lamp of closestLamps) lamp.distanceSq = lamp.position.distanceToSquared(poolCentre);
    // Use the original pool order when lamps are equidistant, including after reversing through the course.
    closestLamps.sort((a, b) => a.distanceSq - b.distanceSq || a.id - b.id);
    this.lightPools.forEach((light, i) => {
      // Fixed slots serve both the scene and wet-road paint. Empty stations get zero intensity below.
      const lamp = closestLamps[i];
      if (lamp) {
        light.position.copy(lamp.head);
        light.target.position.copy(light.position); light.target.position.y -= 7;
      }
    });
    // The nearest heads wash the facades beside them; every visible lamp's head also stays a glowing point down
    // the street (the user's rain-night concept).
    this.washHeads.length = Math.min(6, closestLamps.length);
    for (let i = 0; i < this.washHeads.length; i++) this.washHeads[i] = closestLamps[i]!.head;
    setPeriodCityLampHeads(this.washHeads);
    for (let i = 0; i < closestLamps.length; i++)
      this.lampFarLights.set(i, closestLamps[i]!.head, LAMP_FAR_LIGHT, LAMP_FAR_LIGHT_SIZE);
    this.lampFarLights.commit(closestLamps.length);
    // The period city's shop fronts, or the classic frontage's bays and fixtures.
    const shopSources = this.periodCity.active
      ? this.periodCity.nearestFixtures(playerPosition, 12, this.cityFixtures).map((fixture, i) => ({
        position: fixture.position, target: fixture.target, fixtureId: `period-city:${i}`, bay: false, secondary: false,
        merchandise: false, areaPosition: null as THREE.Vector3 | null, areaTarget: null as THREE.Vector3 | null,
        hue: fixture.hue ?? 0 }))
      : this.buildings.filter(building => building.visible && building.position.distanceToSquared(playerPosition) < 60 ** 2)
      .flatMap(building => {
        const bay = !!building.userData.openGarage;
        // One primary source per shop keeps the visible merchandise lit before
        // allocating a second light to an already illuminated building.
        const sources = [{
          position: bay ? building.userData.garageLightPosition : building.userData.shopfrontLightPosition ?? building.userData.shopLightPosition,
          target: bay ? building.userData.garageLightTarget : building.userData.shopfrontLightTarget ?? building.userData.shopLightTarget,
          fixtureId: `${building.uuid}:${building.userData.raceSceneryStation ?? 'fixed'}`,
          bay, secondary: false, merchandise: !bay && !!building.userData.shopfrontLightPosition,
        }, { position: building.userData.shopLightPosition, target: building.userData.shopLightTarget,
          fixtureId: '', bay: false, secondary: true, merchandise: false }];
      return sources.map(source => ({ ...source,
          position: building.localToWorld(new THREE.Vector3().fromArray(source.position)),
          target: building.localToWorld(new THREE.Vector3().fromArray(source.target)),
          areaPosition: source.merchandise
            ? building.localToWorld(new THREE.Vector3(source.position[0], 2.819, building.userData.front - 0.92))
            : null,
          areaTarget: source.merchandise
            ? building.localToWorld(new THREE.Vector3(source.position[0], 1.25, building.userData.front - 5))
            : null,
        }));
      });
    const closestShops = shopSources.sort((a, b) => {
        const score = (shop: typeof a) => {
          const longitudinal = (shop.position.x - playerPosition.x) * Math.sin(at.heading)
            + (shop.position.z - playerPosition.z) * Math.cos(at.heading);
          const behind = view !== 'aerial' && longitudinal < -6;
          return shop.position.distanceToSquared(playerPosition) + (behind ? 3600 : 0) + (shop.secondary ? 10000 : 0);
        };
        return score(a) - score(b);
      });
    this.shopLights.forEach((light, i) => {
      const shop = closestShops[i];
      // Keep the bounded light layout stable through quiet blocks so crossing
      // a shop threshold does not trigger new shaders throughout the scene.
      // Round 23's diagnostic switch extinguishes the source. giSpots only changes its beauty layer.
      light.visible = this.giShopSpots > 0;
      if (!shop || !light.visible) { light.intensity = 0; return; }
      // A physical pool of tungsten light connects the illuminated fixture to
      // its doorway and pavement, using the same local mount as the geometry.
      light.position.copy(shop.position); light.target.position.copy(shop.target);
      // Round 27: the shop's trade (period-city CityFixture.hue), which the real picture's rig tints the light by.
      light.userData.tradeHue = 'hue' in shop ? shop.hue : 0;
      light.angle = shop.merchandise ? 1.30 : .96;
      light.penumbra = shop.merchandise ? .22 : .8;
      light.intensity = shop.bay ? 255 : shop.merchandise ? 90 : 170;
    });
    const fluorescentShops = closestShops.filter(shop => shop.merchandise && !shop.secondary).slice(0, this.shopAreaLights.length);
    const selected = new Map(fluorescentShops.map(shop => [shop.fixtureId, shop]));
    // A ranked shop can change every few metres. Never teleport an emitting
    // area source between two different visible fixtures during continuous
    // driving: extinguish it at the old tube, then relight it at the new one.
    const fadeSeconds = 0.10;
    this.shopAreaLightSlots.forEach((slot, i) => {
      if (reset) { slot.fixtureId = null; slot.gain = 0; }
      const shop = slot.fixtureId ? selected.get(slot.fixtureId) : null;
      if (shop) {
        this.shopAreaLights[i]!.position.copy(shop.areaPosition!);
        this.shopAreaLights[i]!.lookAt(shop.areaTarget!);
        slot.gain = Math.min(1, slot.gain + dt / fadeSeconds);
      } else if (slot.fixtureId) {
        slot.gain = Math.max(0, slot.gain - dt / fadeSeconds);
        if (slot.gain <= 1e-6) { slot.gain = 0; slot.fixtureId = null; }
      }
    });
    const assigned = new Set(this.shopAreaLightSlots.map(slot => slot.fixtureId));
    for (const shop of fluorescentShops) {
      if (assigned.has(shop.fixtureId)) continue;
      const i = this.shopAreaLightSlots.findIndex(slot => slot.fixtureId === null);
      if (i < 0) break;
      const slot = this.shopAreaLightSlots[i]!;
      slot.fixtureId = shop.fixtureId;
      // Relocation occurs only in a dark frame; the next draw fades in.
      slot.gain = reset ? 1 : 0;
      this.shopAreaLights[i]!.position.copy(shop.areaPosition!);
      this.shopAreaLights[i]!.lookAt(shop.areaTarget!);
      assigned.add(shop.fixtureId);
    }
    this.shopAreaLights.forEach((light, i) => {
      const slot = this.shopAreaLightSlots[i]!;
      light.intensity = slot.fixtureId === null ? 0 : this.shopAreaLightLuminance * slot.gain;
    });
    // Real follows the car up and down the pass. Pixel and Clean keep their level lamps.
    const playerPitch = carPitch(course, player.p);
    const beam = player.build?.headlights === 'yellow' ? 0xffd27a : 0xffedc3;
    placeHeadlights(this.headlights, playerPosition, at.heading + player.yaw, this.realPicture ? playerPitch : 0, beam);
    dimBrokenHeadlights(this.headlights, player.detached ?? 0, player.body?.loose ?? 0);
    // Rain eases in and out instead of stepping; a course change or seek snaps.
    this.weather = reset ? Number(wet) : this.weather + (Number(wet) - this.weather) * (1 - Math.exp(-dt * WEATHER_RATE));
    // Each Arcade track keeps its own cutscene mood; street routes bring their
    // own light, and Tokyo's chapter clock sweeps it from night to sunrise.
    const mood = light?.mood ?? ARCADE_MOODS[course.style] ?? ARCADE_MOODS[0]!;
    const daylight = light ? light.daylight : mood.daylight ?? 0;
    // One control, two legs: night -> dusk, then dusk -> sunrise.
    const dusk = clamp(daylight / DUSK_DAYLIGHT, 0, 1);
    const morning = clamp((daylight - DUSK_DAYLIGHT) / (1 - DUSK_DAYLIGHT), 0, 1);
    const swing = THREE.MathUtils.smoothstep(daylight, 0.6, 0.9);
    const sunrise = THREE.MathUtils.smoothstep(daylight, 0.86, 1);
    // Refine round 4: a late-day route's golden hours (its cutscene-style repaints: dry asphalt facing the low sun warm
    // grey-gold with a glare sheen, warm bounce on the verges and in the shade). With the lamps off by afternoon light,
    // the lavender fill alone lit the road violet.
    const golden = mood.lowSun ? THREE.MathUtils.smoothstep(daylight, 0.7, 0.95) : 0;
    // A spring dawn (Nikko's Sakura Pass, Tokyo's last chapter); a late-day route's low sun is an afternoon one.
    const dawn = mood.lowSun ? 0 : sunrise;
    // Damp asphalt mirrors the lamps (most at the harbour) and dries toward
    // sunrise; rain saturates it. The low sun's specular gets a soft ceiling.
    // A late-day route dries in its golden hours too (refine round 4: its repaints keep the afternoon road dry under
    // the low sun, wet only after dusk; half dry, the leaf carpets on its verges glittered like a wet road).
    const roadWetness = THREE.MathUtils.lerp(THREE.MathUtils.lerp(mood.damp, SUNRISE_ROAD_WETNESS, Math.max(sunrise, golden)), 1, this.weather);
    this.roadFinish.setWetness(roadWetness); this.lastRoadWetness = roadWetness;
    // A soaked night road stays navy under the lamps' own reflections (the rain-night target); dusk keeps its glowing sky.
    // Refine round 4: a damp dusk road is dark too (the street routes' dusk repaints: a navy road between the lights'
    // streaks, where the dusk key and sky lit ours grey-violet); sunrise and afternoon roads keep their light.
    const duskRoad = dusk * (1 - morning) * THREE.MathUtils.smoothstep(roadWetness, 0.35, 0.8);
    // Refine round 4: from a damp road (0.35; was 0.55) and to 80% of the pool light (was 60%): Hakone's damp night
    // road (0.6) kept nearly all of its lamp pools and read as pale grey-violet asphalt between the streaks, where its
    // repaint keeps the road dark.
    const nightRoad = (1 - dusk) * THREE.MathUtils.smoothstep(roadWetness, 0.35, 0.9);
    this.roadFinish.setEnvironmentDim(Math.max(nightRoad * 0.8, duskRoad * DUSK_ROAD_DIM));
    this.roadPoolDim = Math.max(nightRoad * NIGHT_ROAD_POOL_DIM, duskRoad * DUSK_ROAD_DIM);
    this.roadFinish.setPoolDim(this.roadPoolDim);
    this.roadAmbientDim = duskRoad * DUSK_ROAD_AMBIENT_DIM;
    this.roadFinish.setAmbientDim(this.roadAmbientDim);
    this.roadFinish.setKeySpecularLimit(THREE.MathUtils.lerp(THREE.MathUtils.lerp(KEY_ROAD_SPECULAR_DUSK, KEY_ROAD_SPECULAR_SUNRISE, sunrise),
      KEY_ROAD_SPECULAR_GOLDEN, golden));
    // Refine round 4: a late-day route's street lamps are off by afternoon light and come on as it turns to dusk, as
    // its cutscene-style repaints paint it; lit, the near shopping-lamp globes drew as white clouds over the golden sky.
    const lampsOn = mood.lowSun ? 1 - THREE.MathUtils.smoothstep(daylight, 0.62, 0.85) : 1;
    const lampIntensity = mood.lampIntensity * THREE.MathUtils.lerp(1, SUNRISE_LAMP_GAIN, sunrise) * lampsOn;
    this.lampIntensityNow = lampIntensity; this.lampIntensityFull = mood.lampIntensity;
    const poolIntensity = mood.lampIntensity * THREE.MathUtils.lerp(1, SUNRISE_POOL_GAIN, sunrise) * lampsOn;
    this.lightPools.forEach((light, i) => {
      light.color.copy(mood.lamp); light.intensity = closestLamps[i] ? poolIntensity : 0;
      light.angle = mood.lampCone.angle; light.penumbra = mood.lampCone.penumbra; light.distance = mood.lampCone.distance;
    });
    this.roadMaterial.color.lerpColors(ROAD_ALBEDO, ROAD_ALBEDO_SUNRISE, sunrise).lerp(ROAD_ALBEDO_GOLDEN, golden);
    // Lit windows, shopfronts and signs follow the mood: night -> dusk -> sunrise.
    // A route that lights nearly every window at dusk (refine round 4: Kyoto's and Aizu's repaints) raises the dusk
    // shares toward its own, easing back to the night's and the sunrise's.
    const routeWindows = mood.windows === undefined ? 0 : THREE.MathUtils.clamp(mood.windows, 0, 1) * dusk * (1 - morning);
    const goldenShare = GOLDEN_WINDOW_SHARE * golden;
    const upperLit = Math.max(windowLights('upper', dusk, morning), routeWindows, goldenShare);
    const groundLit = Math.max(windowLights('ground', dusk, morning), routeWindows, goldenShare);
    const windowGain = windowLights('gain', dusk, morning) * (1 + GOLDEN_WINDOW_GAIN * goldenShare);
    setWindowLights(upperLit, groundLit, windowGain, windowLights('cool', dusk, morning));
    setShopfrontGlow(windowLights('diffuser', dusk, morning), windowLights('signs', dusk, morning));
    setSignGlow(windowLights('signs', dusk, morning));
    // Maples glow far less than lit night cherries: an even glow over the crowns flattened them to salmon.
    const crownGlow = (.12 + .32 * (1 - dusk) + .28 * sunrise) * (this.momiji ? .35 : 1);
    // The painted crown light only by day: at dusk it held the lamp-lit crowns under its highlight ceiling, darker than
    // the repaints' lamp-lit reds (Kyoto's torii avenue).
    this.mapleLight.value = this.momiji ? THREE.MathUtils.smoothstep(daylight, 0.55, 0.8) : 0;
    // Round eighteen: at dusk the autumn crowns are relit leaf by leaf (autumn-foliage.ts crownDusk), from the afterglow
    // (daylight .75 to .55) until the night's light takes over below .4. Only on a valley route (its sunHeight), whose
    // crowns the afterglow lights: under Kyoto's lamp-lit dusk the avenue's crowns turned ochre-brown, where its repaint
    // keeps them red.
    crownDusk.value.x = this.momiji && this.crownDuskOn && mood.lowSunElevation !== undefined
      ? THREE.MathUtils.smoothstep(daylight, 0.25, 0.4) * (1 - THREE.MathUtils.smoothstep(daylight, 0.55, 0.75)) : 0;
    for (const tone of this.blossomTones) tone.emissiveIntensity = crownGlow;
    setPeriodCityLighting(upperLit, groundLit, windowGain, windowLights('cool', dusk, morning),
      windowLights('signs', dusk, morning) * PERIOD_SIGN_GAIN, THREE.MathUtils.lerp(1, PERIOD_SUNRISE_LAMPS, morning) * Math.max(lampsOn, this.goldenLamps * golden),
      windowLights('signs', dusk, morning) * PERIOD_FLOODLIGHTS);
    // The cutscenes separate cream/gold illuminated surfaces from charcoal
    // foreground shadows and violet exterior air. Avoid blue fill overwhelming
    // the physical paint, concrete and amber practical lights.
    this.scene.backgroundIntensity = 0.025 + daylight * 0.06;
    // Night keeps a violet moonlit floor (unlit asphalt reads dark violet-
    // brown, not black) under the amber pools.
    const night = 1 - dusk;
    for (let i = 0; i < this.foliageMaterials.length; i++)
      this.foliageMaterials[i]!.envMapIntensity = THREE.MathUtils.lerp(1, NIGHT_FOLIAGE_ENVIRONMENT, night);
    // The ceiling only bites after dark: by day the sun lights the crowns in full.
    this.blossomDirectCap.value = THREE.MathUtils.lerp(DAY_DIRECT_CAP, BLOSSOM_DIRECT_CAP, night);
    this.foliageDirectCap.value = THREE.MathUtils.lerp(DAY_DIRECT_CAP, FOLIAGE_DIRECT_CAP, night);
    this.barkDirectCap.value = THREE.MathUtils.lerp(DAY_DIRECT_CAP, BARK_DIRECT_CAP, night);
    // Round 25: a dawn moves light from the fill to a raised key (sun-light.ts; dawnSun 0 leaves the values as they were).
    const sun = this.sunState;
    sun.elevation = THREE.MathUtils.lerp(THREE.MathUtils.lerp(KEY_ELEVATION, SUNRISE_ELEVATION, swing) + 0.05 * sunrise,
      GOLDEN_KEY_ELEVATION, golden);
    sun.environment = 0.09 + daylight * 0.16 + 0.05 * night + DAWN_ENVIRONMENT * dawn;
    sun.fill = 0.08 + daylight * 0.12 + 0.12 * night + GOLDEN_FILL * golden + DAWN_FILL * dawn;
    sun.key = 0.6 + 0.9 * dusk + 0.3 * morning + GOLDEN_KEY * golden * (mood.lowSunElevation === undefined ? 1 : 0);
    sun.shadowRadius = 1;
    const trueElevation = sun.elevation;
    dawnSunLight(sun, dawn, this.dawnSun);
    this.keyLight.shadow.radius = sun.shadowRadius;
    this.scene.environmentIntensity = sun.environment;
    this.fill.intensity = sun.fill;
    this.fill.color.copy(MOOD.fillSky).lerp(MOOD.fillGolden, golden);
    this.fill.groundColor.copy(MOOD.fillGround).lerp(MOOD.fillGoldenGround, golden);
    const air = daylight * 0.55;
    this.fog.color.lerpColors(MOOD.fogNightDry, MOOD.fogDuskDry, air)
      .lerp(this.scratchColor.lerpColors(MOOD.fogNightWet, MOOD.fogDuskWet, air), this.weather);
    this.fog.density = THREE.MathUtils.lerp(0.0028, 0.0052, this.weather);
    // A weak lavender moon at night lets the amber practicals dominate; the
    // warm dusk key becomes a low amber sunrise. Rain keeps the key warm.
    // The golden hours' low sun is the brightest light of the day, and its long tree shadows stay warm and open (the
    // late-day routes' repaints paint the road sunlit through the crowns).
    // Not where the route's own hills hide the sun (its sunHeight): there the low sun lights only the far slopes.
    this.keyLight.intensity = sun.key;
    setPeriodCityGolden(golden);
    setRailBeam(this.rails, this.posts.material as THREE.Material, this.railBeam, this.railDay * railDayShare(golden, sunrise));
    // The banks' leaf carpet takes gold leaves in the golden hours only (lamp-lit, they speckled the night verges).
    terrainAutumnGolden.value = golden;
    this.keyLight.color.lerpColors(MOOD.keyMoon, MOOD.keyDusk, dusk).lerp(MOOD.keySunrise, morning)
      .lerp(MOOD.keyWet, this.weather * dusk * (1 - sunrise));
    // The sun keeps its world direction through corners; only the shadow
    // volume follows the race to retain detail along long routes. Tokyo's
    // late chapters swing it low toward the painted sunrise, which rises.
    // A late-day route keeps its sun's bearing through dusk (refine round 4: Akechidaira's repaint sets the afterglow
    // ahead over the mountains; swinging back to the dusk key put the glow behind the camera).
    const azimuth = KEY_AZIMUTH + mood.sunTurn * (mood.lowSun ? 1 : swing);
    // In a late-day route's golden hours the key stands higher than the painted sun (GOLDEN_KEY_ELEVATION): at the
    // sun's 8-11 degrees it grazed the road and verges, which stayed dark where the repaints bathe them in warm light.
    const elevation = sun.elevation;
    this.keyDirection.set(Math.cos(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.sin(azimuth) * Math.cos(elevation));
    this.trueSun.set(Math.cos(azimuth) * Math.cos(trueElevation), Math.sin(trueElevation), Math.sin(azimuth) * Math.cos(trueElevation));
    setCanopyGapLight(this.keyDirection);
    // A route whose own hills stand higher toward the sun (its sunHeight) keeps solid crowns: its valley lies in their
    // shade, which the race-local shadow map cannot cast, and sun flecks lit Irohazaka's bends (region score 0.351 to
    // 0.371), whose repaint keeps the road in shade.
    setCanopyGapShare(mood.lowSunElevation === undefined ? CANOPY_GAP_SHARE : 0);
    crownLight.value.z = mood.lowSunElevation === undefined ? 1 : VALLEY_CROWN_SUN;
    // The golden shadows open with the sun behind the camera (GOLDEN_SHADOW_OPEN_BEHIND).
    const sunAhead = (this.keyDirection.x * Math.sin(at.heading) + this.keyDirection.z * Math.cos(at.heading))
      / Math.max(Math.hypot(this.keyDirection.x, this.keyDirection.z), 1e-6);
    const behindOpen = mood.lowSunElevation === undefined ? GOLDEN_SHADOW_OPEN_BEHIND : GOLDEN_SHADOW_OPEN;
    this.keyLight.shadow.intensity = 1 - THREE.MathUtils.lerp(GOLDEN_SHADOW_OPEN, behindOpen,
      THREE.MathUtils.smoothstep(-sunAhead, 0.2, 0.8)) * golden;
    this.keyLight.target.position.copy(point(at, 0, 0, 16));
    if (this.shadowSnap > 0) snapShadowTarget(this.keyLight.target.position, this.keyDirection, this.keyLight.shadow.camera, this.keyLight.shadow.mapSize);
    this.keyLight.position.copy(this.keyLight.target.position).addScaledVector(this.keyDirection, KEY_DISTANCE);
    this.scene.backgroundRotation.y = this.scene.environmentRotation.y = HDR_WARM_BAND_ANGLE - azimuth;
    if (mood.lowSun) {
      const low = THREE.MathUtils.lerp(trueElevation, mood.lowSunElevation ?? LOW_SUN_ELEVATION, swing);
      this.paintedSun.set(Math.cos(azimuth) * Math.cos(low), Math.sin(low), Math.sin(azimuth) * Math.cos(low));
    } else this.paintedSun.copy(this.trueSun);
    const freightYard = course.roadRevision === SHINKO_1986 ? shinkoYardSky(player.p) : 0;
    this.paintedSky.setRacingSky(daylight, this.paintedSun, sunrise, mood, freightYard);
    // A late-day route's afterglow (refine round 4: Akechidaira's repaint, the sun just set ahead): the golden sky holds
    // through dusk toward its bearing, fading into the night below daylight 0.3.
    this.paintedSky.setRacingGolden(mood.lowSun ? Math.max(THREE.MathUtils.smoothstep(daylight, 0.6, 0.85),
      THREE.MathUtils.smoothstep(daylight, 0.3, 0.5)) : 0);
    // A spring dawn paints its own sky.
    this.paintedSky.setRacingDawn(dawn);
    // Round 25: the pixel finish's haze carries the distance into the painted sky's own horizon (pixel-art/atmosphere.ts).
    this.paintedSky.racingHorizon(this.hazeToward, this.hazeAway);
    this.pixelArt.setAtmosphere(this.paintedSun, this.hazeToward, this.hazeAway, THREE.MathUtils.smoothstep(daylight, .3, .9));
    this.pixelArt.setDaylight(daylight);
    if (this.realRig) this.realRig.sky.capture = this.lightingTarget?.texture ?? null;
    if (isRealPicture() && lightOptions.rig > 0) this.realLighting.apply({ daylight, sunElevation: trueElevation, night: mood.night ?? 'city',
      courseStyle: typeof course.key === 'number' ? course.style : undefined,
      weather: this.weather, golden, dawn, lampsOn, keyDirection: this.keyDirection, wet: roadWetness, time, height: this.output.height,
      route: (this.course?.key as { id?: string } | undefined)?.id }, {
      scene: this.scene, camera: this.camera, keyLight: this.keyLight, fill: this.fill, fog: this.fog, lampPools: this.lightPools,
      lampPoolsLit: i => !!closestLamps[i], lampDistance: i => Math.sqrt(closestLamps[i]?.distanceSq ?? Infinity), shopLights: this.shopLights, lampHeads: this.realLampHeads(closestLamps), paintedSky: this.paintedSky,
      headLights: this.headlights, farLamps: this.lampFarLights.points, cars: this.cars,
      // PeriodCity keeps its layout private; the street canyon reads its lots (LIGHT).
      city: { layout: this.periodCity['layout'], progress: player.p } });
    else this.realRig?.release(this.scene, this.lightingTarget?.texture ?? null, this.paintedSky);
    // Round 26 (pipeline): ONE presentation weather this frame for every real area (road, tail streaks, spray, foliage,
    // cars, the frame snapshot): the rain LIGHT pictures, just published above (the race's rain, Tokyo's rainy night, or
    // LIGHT's forced value), else the race's.
    // Outside the real picture these are the race's own values.
    const realRain = isRealPicture() && lightOptions.rig > 0 ? realLightState.rain : this.weather;
    // The road's wetness is LIGHT's photograph's (realLightState.wet: a clear dry night's road is dry) while its rig draws.
    const realWetness = isRealPicture() ? Math.max(lightOptions.rig > 0 ? realLightState.wet : roadWetness, Math.min(1, 1.25 * realRain)) : roadWetness;
    if (isRealPicture()) {
      setRealHarborWater(this.port?.x ?? 0, this.port?.z ?? 0, this.port?.radius ?? 0, this.port?.quays);
      updateRealGround(realWetness, realRain, time);
    }
    // Ease back from the left shoulder at the rail, on narrow screens and through fast turns.
    const aspect = this.output.width / this.output.height, mobile = aspect < 0.8;
    if (view === 'cockpit' && !this.realPicture) view = 'chase';
    const storyChase = view === 'chase' && isRealPicture();
    const grid = storyChase && typeof course.key === 'number';
    // Show the front three-quarter composition from the course paintings while
    // both rows are stationary. The last second belongs entirely to the driver.
    const opening = grid && aspect > 1.35 && countdown > 1.2 && player.speed === 0 && !this.reduced.matches;
    const streetRoute = typeof course.key === 'number' ? undefined : (course.key as CompiledStreetTrack).id;
    const pond = storyChase && !this.reduced.matches && streetRoute === 'nara-1986'
      ? pagodaApproach(at.p) : 0;
    const lens = streetLens(this.speedEnvelope, this.reduced.matches ? 0 : ahead.heading - at.heading, pond, player.lateral, streetRoute);
    // Leave the view up the station street open between the two starting lanes.
    const gridShoulder = course.key === 2 ? .45 : .77;
    const shoulder = storyChase && !(grid && this.reduced.matches)
      ? chaseShoulder(aspect, at.width - player.lateral, this.speedEnvelope, ahead.heading - at.heading)
        * (grid ? gridShoulder : lens.shoulder) : 0;
    if (this.carFleet?.sync(this.cars, cars.map(car => car?.build))) {
      // New bodies bring new paint: warm their reflection and shadow programs too.
      this.invalidateShaderWarmup();
      for (const [model, damage] of this.carDamage) if (!this.cars.includes(model)) { damage.dispose(); this.carDamage.delete(model); }
      this.pixelArt.setMovers(this.cars.map(model => model.group)); this.realPass?.setMovers(this.cars.map(model => model.group));
    }
    // The fleet can still be waiting for a driver or the requested body.
    // Attach to the car actually on screen and stay outside a stand-in.
    const followed = this.cars[slot]!;
    if (view === 'cockpit' && !followed.cockpit) view = 'bumper';
    const angle = opening ? 'grid' : view;
    const realCut = reset || angle !== this.realView || followed.group.id !== this.followedCar;
    this.followedCar = followed.group.id;
    const wiping = !this.reduced.matches && realRain > .025 && lightOptions.rainDraw > 0;
    this.cars.forEach((model, i) => {
      const car = cars[i]; model.group.visible = !!car && !(view === 'bumper' && i === slot) && !(car?.retired && i !== slot);
      if (!car) { this.vehicleAmbient.setCar(i, model.group.position, 0, 0); return; }
      const cp = poseAt(course, car.p); model.group.position.copy(point(cp, car.lateral, 0.003));
      model.group.rotation.set(0, cp.heading + car.yaw, 0);
      const pitch = i === slot ? playerPitch : carPitch(course, car.p);
      model.group.rotateX(pitch);
      if (this.realActive) this.sprayGrades[i] = -Math.tan(pitch);
      if (model.group.position.distanceToSquared(point(at, player.lateral)) > 450 ** 2) model.group.visible = false;
      let gap = car.p - player.p;
      if (course.circuit) gap = modulo(gap + course.length / 2, course.length) - course.length / 2;
      // Fade a following car only where it would pass through the sightline to the player.
      const lateral = car.lateral - player.lateral;
      const opacity = view === 'aerial' || view === 'cockpit' || i === slot ? 1 : opening ? gridOpacity(gap, lateral, true)
        : storyChase ? chaseOpacity(gap, lateral, shoulder)
        : Math.abs(lateral) < 1.4 ? clamp((gap + 2.9) / 2.2, 0, 1) : 1;
      // Road contact and wet reflections follow the same sightline fade as the body.
      model.group.userData.chaseOpacity = opacity;
      model.setOpacity(opacity); if (opacity === 0) model.group.visible = false;
      // A bumper camera hides the body for viewing but the physical car still
      // blocks sky light. Retired/distant cars and corridor fades clear the field.
      const castsAmbient = !(car.retired && i !== slot) && model.group.position.distanceToSquared(point(at, player.lateral)) <= 450 ** 2;
      this.vehicleAmbient.setCar(i, model.group.position, cp.heading + car.yaw, castsAmbient ? opacity : 0);
      model.setDriver?.(car.actor);
      model.setAppearance(car.wreck ? sooty(car.color) : car.color, car.accent, car.aero);
      // Round 25 (cars): satin alloy rims unless a capture switches carWheelFinish off; the painted boost flame.
      model.setFinish?.(!this.pixelArtActive || this.pixelArt.carWheelFinish > 0, this.pixelArtActive && this.pixelArt.carFxPaint > 0);
      // The real picture's stop lamps are filament bulbs (real/brake-lamp.ts); every receiver below reads this level.
      const stopLamp = this.realActive ? brakeLamp(carLayerInputs.braking[i], car.braking, dt) : undefined;
      model.animate(car.speed, car.steer, car.braking, car.boosting, time, stopLamp);
      this.damageOf(model).update(car.body, car.detached ?? 0, car.speed, time, this.reduced.matches);
      // Keep the same phase on every camera, pause and replay seek. The
      // other drivers start at different points in the motor cycle.
      if (model.cockpit) model.cockpit.wipers.value = wiping ? wiperAngle(bladeTime(raceSeconds, i)) : 0;
      // Distant cars are drawn in their livery's palette ramp.
      this.pixelArt.setMoverColour(i, car.color);
      if (this.realActive) { carLayerInputs.colours[i] = car.color; carLayerInputs.braking[i] = stopLamp!; }
    });
    if (this.realPicture) setOilSlickWet(this.oilFilm, this.realActive ? realWetness : 0, skyLightShare(daylight));
    // Wet roads mirror the tail lamps in long red streaks (the user's rain-night target).
    this.tailStreaks.setLook(this.tailLook());
    // (The real picture lays its streaks once, after this frame's camera is placed, below: Codex review 1 #22.)
    if (!isRealPicture()) this.tailStreaks.update(this.cars, realWetness, this.camera.position);
    if (reset) this.effects.reset();
    // Round 25 (cars): painted smoke and (carFxSpray) wet-road spray, fed the road's wetness.
    this.effects.setPainted(this.pixelArtActive && this.pixelArt.carFxPaint > 0, this.pixelArt.carFxSpray > 0);
    const lampLevel = vehicleLampLevel(daylight, dawn);
    if (this.realActive) this.effects.setRealSpray(carsOptions.spray > 0, realSprayLight(1 - skyLightShare(daylight), this.scratchColor),
      carsOptions.sprayTail, dawn, carsOptions.sprayLamp, realRain);
    this.effects.update(cars.map((car, i) => {
      const cp = poseAt(course, car.p), heading = cp.heading + car.yaw;
      const data = this.cars[i]?.group.userData;
      const contacts = (data?.rearTyreContacts ?? [[0.7, 0, -1.13], [-0.7, 0, -1.13]]) as number[][];
      const tyres = data?.tyreContacts as number[][] | undefined;
      const contactAt = (contact: number[]) => {
        const tyre = point(cp, car.lateral).add(point({ ...cp, x: 0, y: 0, z: 0, heading }, contact[0]!, 0, contact[2]!));
        tyre.y = poseAt(course, car.p + contact[2]! * Math.cos(car.yaw) - contact[0]! * Math.sin(car.yaw)).y;
        return tyre;
      };
      const fronts = this.realActive && carsOptions.plume > 0 && carsOptions.spray > 0 && !this.reduced.matches
        && Math.max(realWetness, realRain) >= SPRAY.wet[0] && car.speed > 12 && tyres?.length === 4
        ? [contactAt(tyres[0]!), contactAt(tyres[1]!)] : undefined;
      return { rearTyres: contacts.map(contactAt), frontTyres: fronts, steer: car.steer, heading, grade: this.sprayGrades[i],
        speed: car.speed, slip: car.slip, braking: car.braking, visible: !car.retired && (!storyChase || !!this.cars[i]?.group.visible) };
    }), time, wet, this.reduced.matches, Math.max(realWetness, realRain), this.camera.position);
    this.tyreWater?.update(cars, this.cars, this.effects, slot, time, course.circuit ? course.length : 0,
      this.realActive && realWetness > .6 && !this.reduced.matches && !reset, p => poseAt(course, p));
    for (const mesh of this.hazards.values()) mesh.visible = false;
    for (const hazard of hazards) {
      let relative = hazard.p - player.p;
      if (course.circuit) relative = modulo(relative + 100, course.length) - 100;
      if (relative < -80 || relative > 410) continue;
      let mesh = this.hazards.get(hazard.id);
      if (!mesh) {
        if (hazard.kind === 'tree') mesh = this.detailedHazardTree?.(hazard.id.length) ?? createTree(7, false);
        else if (hazard.kind === 'sign') mesh = createSign(this.flag);
        else {
          const centre = poseAt(course, hazard.p), origin = point(centre, hazard.lateral);
          const c = Math.cos(centre.heading), s = Math.sin(centre.heading);
          const halfWidth = Math.max(0.1, hazard.halfWidth), halfLength = Math.max(0.1, hazard.halfLength);
          const rows = Math.max(8, Math.min(48, Math.ceil(halfLength * 4))), columns = 8;
          const positions: number[] = [], indices: number[] = [], uvs: number[] = [], edge: number[] = [];
          for (let row = 0; row <= rows; row++) {
            const v = row / rows * 2 - 1, rowPose = poseAt(course, hazard.p + v * halfLength);
            const width = halfWidth * Math.sqrt(Math.max(0, 1 - v * v));
            for (let column = 0; column <= columns; column++) {
              const vertex = point(rowPose, hazard.lateral + (column / columns * 2 - 1) * width);
              const dx = vertex.x - origin.x, dz = vertex.z - origin.z;
              positions.push(c * dx - s * dz, vertex.y - origin.y, s * dx + c * dz);
              uvs.push((hazard.lateral + (column / columns * 2 - 1) * width) / 3, rowPose.p / 3);
              edge.push(1 - Math.sqrt(v * v + ((column / columns * 2 - 1) * width / halfWidth) ** 2));
            }
          }
          for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
            const a = row * (columns + 1) + column, b = a + 1, c = a + columns + 1, d = c + 1;
            indices.push(a, c, b, b, c, d);
          }
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
          geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
          geometry.setAttribute('oilEdge', new THREE.Float32BufferAttribute(edge, 1));
          geometry.setIndex(indices); geometry.computeVertexNormals();
          mesh = new THREE.Mesh(geometry, this.oilFilm);
          mesh.receiveShadow = true;
          // The slick's ellipse, for the pixel-art hazard drawing.
          mesh.userData.oilHalfWidth = halfWidth; mesh.userData.oilHalfLength = halfLength;
        }
        mesh.userData.raceHazardKind = hazard.kind;
        this.hazards.set(hazard.id, mesh); this.scene.add(mesh);
      }
      const hp = poseAt(course, hazard.p); mesh.position.copy(point(hp, hazard.lateral, 0.025)); mesh.rotation.set(0, hp.heading, 0);
      mesh.visible = !hazard.broken;
      if (hazard.kind === 'tree') {
        // Arcade's decorative trees are behind their own rail, but a returning
        // bend may run through that verge. Test the trunk against the whole route.
        const { x, z } = mesh.position;
        mesh.visible = mesh.visible && (this.periodCity.active
          ? this.periodCity.plantingClear(x, z, .8) : roadPlantingClear(course, x, z, .8));
        mesh.scale.setScalar(.65);
      } else if (hazard.kind === 'sign') {
        const scale = Math.min(1, hazard.halfWidth / 1.04);
        mesh.scale.set(scale, Math.max(.6, scale), 1);
      }
    }
    this.crashFrame(course, cars, crashes, time, point(at, player.lateral));
    this.camera.aspect = aspect;
    // The driver's eyes and mouth are part of the same rig as the hands.
    // Clip the head without editing the pose or its shadows.
    this.camera.near = view === 'cockpit' ? .205 : .12;
    this.camera.fov = 55 + this.speedEnvelope * 5 + this.boostEnvelope * 3;
    if (opening) {
      const side = player.lateral >= 0 ? 1 : -1;
      const t = THREE.MathUtils.smoothstep(3 - countdown, 0, 1.8);
      // Roll in past the inns, across the quay or along the river. Keep the
      // rival and the landmark beyond the rail in view throughout the move.
      const lens = startingLens(course.style, t);
      const offset = Math.min(at.width - .55, lens.offset);
      this.camera.position.copy(point(at, side * offset, lens.height, lens.distance));
      this.camera.lookAt(point(at, side * lens.pan, lens.aim));
      this.camera.fov = lens.fov;
    } else if (view === 'cockpit') {
      this.cockpit.place(this.camera, followed.group, followed.cockpit!, player, bladeTime(raceSeconds, slot), realCut, this.reduced.matches);
    } else if (view === 'aerial') {
      this.camera.position.copy(point(at, player.lateral * 0.35, 42, -28));
      this.camera.lookAt(point(at, player.lateral * 0.35, 0, 9)); this.camera.fov = 55;
    } else if (view === 'bumper') {
      const anchor = point(at, player.lateral, 0.88), yaw = at.heading + player.yaw;
      this.camera.position.copy(anchor).add(new THREE.Vector3(Math.sin(yaw) * 1.9, 0, Math.cos(yaw) * 1.9));
      this.camera.lookAt(anchor.add(new THREE.Vector3(Math.sin(yaw) * 30, ahead.y - at.y, Math.cos(yaw) * 30)));
    } else {
      const distance = (mobile ? 10.2 : 7.4) + this.speedEnvelope * 0.9 + this.boostEnvelope * 0.6;
      const framing = storyChase ? THREE.MathUtils.smoothstep(aspect, .85, 1.6) : 0;
      const centre = grid ? framing : 0;
      const street = framing - centre;
      // Open the frame to the facing dock and the top of the gantries.
      const quay = course.key === 1 ? centre : 0;
      // Keep the upper branches, shop eaves and dawn saddle above the pack.
      const pass = course.key === 2 ? centre : 0;
      // Look a little further out over the water on the high mountain road.
      const river = centre && this.periodDistrictAt?.(Math.max(0, at.p), -1) === 'ravine'
        ? centre * (1 - THREE.MathUtils.smoothstep(at.p, 130, 206)) : 0;
      this.camera.fov += (lens.fov - 55 - this.speedEnvelope * 5) * street - 9.25 * centre + 2.35 * quay + 2.1 * pass;
      // A lower boom keeps the horizon near eye level and gives the kerbs
      // and buildings their street scale. Unwind the drop at racing speed.
      const drop = framing * (.46 - .31 * this.speedEnvelope);
      // Frame the near quarter panel, looking along the open lane. At speed
      // the lens widens and the boom lifts clear of the cars ahead.
      this.camera.position.copy(point(at, player.lateral * (.9 + .09 * centre + lens.follow * street) + 2.25 * shoulder,
        mobile ? 3.5 : 2.7 + .13 * river + .16 * quay + .09 * pass + centre * (.23 * this.speedEnvelope - .39) + (lens.height - 2.7) * street - drop,
        -distance - .68 * centre - .24 * river + (7.4 + .9 * this.speedEnvelope - lens.distance) * street));
      const target = point(at, player.lateral * (.5 + .38 * centre + lens.aim * street) + (grid ? -1.15 : lens.pan) * shoulder - .62 * river + lens.turn * street,
        1.15 + .39 * centre + .32 * drop + (grid ? .14 : .35) * shoulder + .59 * river + .28 * quay + .19 * pass + (.55 + .74 * pond + lens.tilt) * street + (ahead.y - at.y) * 0.5, mobile ? 13 : 19);
      // Keep the camera inside the outer kerb on the mountain roads
      // and the tight turn past the trees and banners at Okazaki. Hakone
      // and Nikkō bend as sharply, with poles and lamps just past the rail.
      if (storyChase && (course.key === 0 || course.key === 2
        || streetRoute === 'irohazaka-1986' || streetRoute === 'aizu-wakamatsu-1986'
        || streetRoute === 'kyoto-1986' || streetRoute === 'nara-1986')) {
        const eye = this.camera.position;
        const behind = poseAt(course, player.p - (distance + .68 * centre + .24 * river
          + (lens.distance - 7.4 - .9 * this.speedEnvelope) * street));
        const nx = Math.cos(behind.heading), nz = -Math.sin(behind.heading);
        const delta = hairpinCorrection((eye.x - behind.x) * nx + (eye.z - behind.z) * nz, behind.width);
        eye.x += delta * nx; eye.z += delta * nz;
        // Turn the lens back toward the driver as the boom moves inward.
        target.x -= 2.15 * delta * nx; target.z -= 2.15 * delta * nz;
      }
      this.camera.lookAt(target);
    }
    this.camera.updateProjectionMatrix();
    // A trackside camera can pass right beside a spectator even when
    // the centre of the road is several lanes away. Use this frame's
    // final lens position for the closest portrait detail.
    this.periodCity.animate(player.p, this.reduced.matches ? 0 : time, crowdWetness, this.camera.position,
      this.realActive && !this.reduced.matches ? cars : undefined);
    // Both the sky and the finish change as the car leaves the starting town.
    // Use distance along the course, so a seek or a camera cut gets the same light.
    const openRoad = typeof course.key === 'number' ? THREE.MathUtils.smoothstep(at.p, 156, 384) : 1;
    this.periodCity.placeSkyline(this.camera.position, daylight, openRoad, this.camera, playerPosition, view === 'cockpit');
    if (isRealPicture()) {
      const reflectWindows = course.key === 0 || course.key === 1 || streetRoute === 'tokyo-1986' || streetRoute === 'kyoto-1986';
      const windows = realWetness > .6 && reflectWindows
        ? this.periodCity.fixturesNear(this.camera.position, 82, this.roadWindows) : undefined;
      updateRealRoadLamps(this.camera, closestLamps, lightOptions.rig > 0 ? realLightState.lamps : null, this.shopLights, windows);
    }
    // Review 3 #20: lookAt turned the camera after its world matrix was last made; the stars and the moon read it.
    if (isRealPicture() && lightOptions.rig > 0) {
      this.camera.updateMatrixWorld();
      this.realLighting.afterCamera(this.camera, this.output.width, this.output.height, dt, realCut, this.reduced.matches, at.y);
      // The street camera swings across the lane on bends and during slides.
      // Expose the wet pavement along that path, including the hairpin correction.
      if (streetRoute) setRealGroundTravel(this.realLighting.rain.wetLights.uniforms.wetCameraVelocity.value);
    }
    // Everything is placed for this frame: the one matrix update every render below uses.
    this.updateSceneMatrices();
    this.periodCity.green?.place(this.camera.position, this.trees, this.forest, this.woodland, this.sakura);
    if (this.realActive) this.understory?.placeCover(this.camera.position, playerPosition, this.camera, this.keyLight);
    this.treeBatch?.update(this.camera, this.keyLight);
    this.updateWorldGi(mood, lampIntensity, windowGain);
    this.wind?.update(player.p, this.camera.position, time, cars, this.reduced.matches);
    this.groundCover.place(player.p, this.camera.position, time, cars); this.pondEdges.update();
    // Off the period city the course's own lamps (the window LIGHT lights) light the crowns.
    if (isRealPicture()) updateRealNature(time, this.camera, this.giLampHeads.length ? this.giLampHeads : this.realLenses, mood.lamp, THREE.MathUtils.smoothstep(this.periodCity.night, .3, .65)
      * (this.lampIntensityFull > 0 ? Math.min(1, lampIntensity / this.lampIntensityFull) : 0), realWetness, !this.giLampHeads.length,
      course.key === 0 ? 1 - THREE.MathUtils.smoothstep(at.p, 355, 470) : 0);
    this.shoots?.update(this.camera.position, this.treeBatch?.group, this.forestMass.group, this.periodCity.group, this.camera);
    if (isRealPicture() && lightOptions.rig > 0) this.realLighting.afterGi();
    if (spotLevel > 0) this.streetPools.update(this.shopLights, spotLevel === 2 ? this.lightPools : []);
    const groupedVisuals = this.regionRoute && pixelFinish;
    if (groupedVisuals !== this.groupedVisuals) {
      this.groupedVisuals = groupedVisuals;
      this.pass.setPaintedPixelGroups(groupedVisuals);
      this.groupedLighting?.configure({strength:groupedVisuals ? 1 : 0});
    }
    // The cinematic composer stays idle, with no region or 2x2 work, while
    // the pixel-art renderer draws the frame.
    this.pixelArtActive = pixelFinish && !this.regionRoute && this.renderingMode !== 'cinematic';
    this.realActive = isRealPicture();
    if (this.realActive && realCut) this.real.resetHistory();
    if (this.realActive) Object.assign(carLayerInputs, { night: 1 - dusk, lampLevel, wetness: realWetness, rain: realRain, daylight, player: slot });
    this.realView = this.realActive ? angle : null; // re-entering the real picture restarts its history
    this.roadFinish.setSpotSpecularLimit(this.pixelArtActive ? PIXEL_ROAD_SPOT_SPECULAR : 0);
    this.roadFinish.setRelief(this.pixelArtActive ? this.pixelArt.roadReliefStrength : 1);
    if (this.pixelArtActive) {
      // Wet-ground reflections follow the road finish's wetness; a camera cut
      // (view change) or a course change or seek restarts the temporal history.
      this.pixelArt.setWetness(roadWetness, this.weather);
      this.pixelArt.setNight(1 - dusk);
      setDetailedCarNight(1 - dusk);
      if (reset || view !== this.pixelArtView) this.pixelArt.resetHistory();
      // Lamp heads for the analytic wet-ground columns (nearest first), and
      // the ambient light the lamp pools are measured against.
      let emitters = 0;
      const lampSlots = Math.min(this.lampSlotLimit, LAMP_COLUMNS, this.groundEmitters.length - (this.periodCity.active ? SHOP_COLUMNS : 0));
      const shopSlots = Math.min(this.shopSlotLimit, SHOP_COLUMNS_MAX);
      this.camera.getWorldDirection(this.cameraAhead);
      for (const lamp of closestLamps) {
        if (emitters >= lampSlots) break;
        // Only lamps ahead of the camera mirror in the road it sees (finish pass, November 11): nearest to the car first,
        // three of every eight slots went to lamps behind the camera, and the streaks stopped 90 m down the street where
        // every night repaint runs them to the vanishing point. Those just behind it stay: their heads still light the
        // crowns at the frame's edges.
        if (this.lampsAheadOnly && this.scratchVector.subVectors(lamp.position, this.camera.position).dot(this.cameraAhead) < -LAMP_BEHIND) continue;
        const emitter = this.groundEmitters[emitters++]!;
        emitter.position.copy(lamp.lens);
        emitter.groundY = lamp.position.y;
        emitter.color.copy(mood.lamp);
        emitter.intensity = LAMP_LENS.radiance * lampIntensity / LAMP_LENS.intensity;
        emitter.width = LAMP_LENS.width; emitter.head = true; emitter.maxCells = 0;
      }
      // The nearest lit shop fronts mirror in the wet pavement and road as well (the repaints paint the pavement under
      // every lit shop gold; the screen-space trace from the pavement runs off the screen before it meets them): wide
      // columns, no lamp head, as bright as the shops are lit (none by day).
      // The shops ahead of the camera, where their pavement is in view (the nearest to the car stand beside it).
      const shopGlow = this.periodCity.active ? windowLights('ground', dusk, morning) / WINDOW_LIGHTS.night.ground : 0;
      this.camera.getWorldDirection(this.cameraAhead);
      for (let i = 0, shops = 0; shopGlow > 0.05 && i < closestShops.length && shops < shopSlots; i++) {
        const shop = closestShops[i]!;
        if (emitters >= this.groundEmitters.length) break;
        if (this.scratchVector.subVectors(shop.position, this.camera.position).dot(this.cameraAhead) < SHOP_COLUMN_AHEAD) continue;
        const emitter = this.groundEmitters[emitters++]!; shops++;
        emitter.position.copy(shop.position); emitter.groundY = shop.target.y - 0.2;
        emitter.color.copy(SHOP_COLUMN_COLOUR);
        emitter.intensity = LAMP_LENS.radiance * SHOP_COLUMN_GAIN * shopGlow;
        emitter.width = SHOP_COLUMN_WIDTH; emitter.head = false; emitter.maxCells = SHOP_COLUMN_CELLS;
      }
      this.pixelArt.setGroundEmitters(this.groundEmitters, emitters);
      // The road finish dims the road's direct light (its pool dim) and, at dusk, its ambient by different shares:
      // measured against the undimmed lamp pools, the ground stage took most of a damp dusk road's sky light for lamp
      // light and gathered it into amber flecks over the whole carriageway (refine round 4). The ambient, scaled by
      // the share of it kept over the share of direct light kept, measures the pools as dimmed.
      const ambientShare = (1 - this.roadAmbientDim) / Math.max(1 - this.roadPoolDim, 0.2);
      this.groundAmbient.copy(this.keyLight.color).multiplyScalar(this.keyLight.intensity * Math.max(0, this.keyDirection.y))
        .add(this.scratchColor.copy(this.fill.color).multiplyScalar(this.fill.intensity * ambientShare))
        .add(this.scratchColor.copy(GROUND_ENVIRONMENT).multiplyScalar((this.scene.environment ? this.scene.environmentIntensity : 0) * ambientShare));
      this.pixelArt.setGroundAmbient(this.groundAmbient);
      // Oil slicks on screen: flat outlined gloss instead of styled asphalt.
      let slicks = 0;
      for (const mesh of this.hazards.values()) {
        if (slicks >= this.groundHazards.length) break;
        if (!mesh.visible || mesh.userData.raceHazardKind !== 'oil') continue;
        const slick = this.groundHazards[slicks++]!;
        slick.x = mesh.position.x; slick.z = mesh.position.z; slick.heading = mesh.rotation.y;
        slick.halfWidth = mesh.userData.oilHalfWidth ?? 0.5; slick.halfLength = mesh.userData.oilHalfLength ?? 1;
      }
      this.pixelArt.setHazards(this.groundHazards, slicks);
    }
    this.pixelArtView = view;
    // Sky stars are whole art cells: scene samples per cell in pixel art, a
    // small square at display resolution otherwise.
    if (this.pixelArtActive && (this.output.width !== this.artGridWidth || this.output.height !== this.artGridHeight)) {
      this.artGridWidth = this.output.width; this.artGridHeight = this.output.height;
      const grid = pixelArtGrid(this.output.width, this.output.height);
      this.artGridSupersample = grid.supersample; this.artGridCellsWide = grid.artWidth; this.artGridCellsHigh = grid.artHeight;
    }
    this.paintedSky.setArtCell(this.pixelArtActive ? this.artGridSupersample
      : Math.max(1, Math.round(Math.min(this.output.width, this.output.height) / 540)));
    this.tailStreaks.setArtCell(this.pixelArtActive ? this.artGridSupersample : 0);
    // Round 26: the real picture's people are drawn in the car layer, at its supersample per art cell (real/car-layer.ts).
    this.periodCity.setArtCell(this.pixelArtActive ? this.artGridSupersample : 0);
    // Round 26: the real picture's people are drawn in the car layer, at its supersample per cell.
    if (this.realActive) this.periodCity.setArtCell(carLayerSupersample());
    this.tailStreaks.setPaint(this.pixelArtActive && this.pixelArt.wetPaintActive);
    this.tailStreaks.setFineWidth(this.pixelArtActive ? this.pixelArt.wetFineWidth : 0);
    // Round 25 (cars): the lens-wide reflections, aimed from this frame's camera (placed above); re-laid when the
    // look changed since the streaks were placed, so a switch never shows one frame of the other look's matrices.
    if (this.realActive) this.tailStreaks.setMotion(cars, this.realLighting.rain.wetLights);
    const tailLook = this.tailStreaks.look;
    this.tailStreaks.setLook(this.tailLook());
    if (this.tailStreaks.look > 0 || tailLook !== this.tailStreaks.look) this.tailStreaks.update(this.cars, this.lastRoadWetness, this.camera.position);
    // Round 26: the real picture's streaks and glow too (Codex's m1b review: aimed after the final camera placement).
    else if (this.realActive) this.tailStreaks.update(this.cars, realWetness, this.camera.position);
    if (this.realActive) this.tyreWater?.light(this.realLighting.rain.wetLights,
      carsOptions.spray > 0 && carsOptions.plume > 0 ? carsOptions.sprayTail * (.12 + .88 * realRain) : 0);
    this.pass.setPixelation(this.renderingMode === 'cinematic' && pixelFinish);
    // Streamed scenery can add materials after world creation. Install the
    // same analytic light-value shader on each newly visible material.
    if (this.groupedVisuals) this.groupedLighting?.apply(this.scene);
    // Texture readiness must not depend on drawing an unfinished scene. Those
    // early draws used to synchronously link each new material while downloads
    // were still running, blocking both progress updates and fetch callbacks.
    this.output.dataset.groundAsset = this.groundTextures.some(texture => texture.userData.sourceLoadState === 'failed') ? 'failed' : this.groundTextures.every(texture => {
      const image = texture?.image as HTMLImageElement | undefined;
      return image && image.complete !== false && (image.naturalWidth ?? image.width) > 0 && (image.naturalHeight ?? image.height) > 0;
    }) ? 'detailed' : 'loading';
    const assetsReady = ['sceneryAsset', 'carAsset', 'understoryAsset', 'lightingAsset', 'groundAsset']
      .every(key => this.output.dataset[key] === 'detailed') && (!this.realPicture || !realNatureTexturesLoading());
    if (!assetsReady) return;
    if (!this.spotWarmups.has(this.warmSpotLayout)) {
      // The compiler walks the scene synchronously, before the courseArt
      // promise below resolves. Register both printed materials first.
      if (this.realActive && !this.periodCity.preparePrintedFronts()) return;
      if (this.realActive && !this.spotWarmups.size && !this.periodCity.prepareOpening(this.renderer)) return;
      const layout = this.warmSpotLayout;
      const job: { state: 'loading' | 'ready' | 'failed' } = { state: 'loading' };
      this.spotWarmups.set(layout, job);
      this.streamPrograms = new StreamPrograms();
      this.output.dataset.shaderAsset = 'loading';
      prepareSpotlightEarlyOut(this.renderer, this.scene);
      const carGroups = this.cars.map(model => model.group);
      void this.warmShaders(warming => {
        // Let route-specific scenery finish decoding before the countdown.
        const courseArt = this.periodCity.courseArtReady;
        if (courseArt) warming.push(courseArt);
        // Include HDR/probe paint variants, reflection capture, shadow casters,
        // and every active fullscreen pass under its actual output target.
        this.localCarReflections.warm(this.scene, carGroups,
          () => warming.push(this.renderer.compileAsync(this.scene, this.camera)));
        warming.push(this.localCarReflections.prepare(this.scene, carGroups));
        this.streamPrograms.collect(this.periodCity.group);
        for (const batch of shadowCasterBatches(this.scene, this.streamPrograms.depth))
          warming.push(compileFor(this.renderer, this.scene, this.camera, batch(), { fog: false, lights: !this.realActive }));
        const slick = new THREE.Mesh(OIL_FILM_SHAPE, this.oilFilm);
        prepareSpotlightEarlyOut(this.renderer, slick);
        // At night the beam shares the posts' steel. Warm the material daybreak will put on the same instances.
        const alternateRail = Object.create(this.rails) as THREE.InstancedMesh;
        alternateRail.material = this.rails.material === this.railBeam ? this.posts.material : this.railBeam;
        if (this.groupedVisuals) this.groupedLighting?.apply(alternateRail);
        prepareSpotlightEarlyOut(this.renderer, alternateRail);
        const mountain = this.realActive && this.periodCity.mountainSurface();
        const surfaces: THREE.Object3D[] = [slick, alternateRail];
        if (mountain) {
          prepareSpotlightEarlyOut(this.renderer, mountain);
          surfaces.push(mountain);
        }
        warming.push(compileFor(this.renderer, this.scene, this.camera, surfaces)
          .finally(() => { if (mountain) mountain.dispose(); }));
        warming.push((this.pixelArtActive ? this.pixelArt : this.realActive ? this.real : this.pass)
          .prepare(this.scene, this.camera, this.output.width, this.output.height, time));
        if (this.pixelArtActive) warming.push(this.paintedSky.compileArtCells(this.renderer, this.camera, this.scene));
      }, () => materialTextures(this.scene, new THREE.Sphere(this.camera.position.clone(), FIRST_SECONDS_RADIUS)))
        .then(() => {
          job.state = 'ready';
          // Development: the programs one sampler from a failed link (shader-warmup.ts programsNearUnitLimit).
          if (import.meta.env.DEV && this.realActive) for (const near of programsNearUnitLimit(this.renderer.getContext() as WebGL2RenderingContext, this.renderer.info.programs ?? [], 0))
            console.info(`Real picture: program ${near.name} uses ${near.units} of ${near.max} texture units.`);
        })
        .catch(error => {
          job.state = 'failed';
          if (this.spotWarmups.get(this.warmSpotLayout) === job) this.output.dataset.shaderAsset = 'failed';
          console.error('Driving scene shader preparation failed.', error);
        });
      return;
    }
    // The frame governor times this drawn frame and may step the picture down before it renders. A new course starts
    // it afresh at full quality; after a scene preparation (new materials or lamp layout) it warms its levels again.
    if (this.pixelArtActive) (this.frameGovernor ??= createRaceGovernor(this.pixelArt))
      .begin(performance.now(), this.course, this.warmGeneration * 4 + this.warmSpotLayout, this.governorIdle);
    else this.frameGovernor?.leave();
    // Build a nearby radiance probe from the actual road, shops and sky. One
    // cube face is captured per frame, then roughness-filtered for all nearby
    // car paint and glass before the display-resolution pixel regions form.
    // The capture temporarily hides cars, so no vehicle reflects itself.
    // A reflection capture reuses the beauty pass's shadows with updates disabled.
    // On the very first frame that depth-comparison texture does not exist yet:
    // drawing receivers would bind a colour placeholder to sampler2DShadow.
    // Let the first beauty pass create it, then start the probe next frame.
    // The real picture's quality ladder times the frame's GPU work from here (probe, sky, world, cars, post), after its
    // CPU work above (round 26 review 2 #12: begun before it, the GPU's wait for that work counted as frame time).
    if (isRealPicture()) this.real.beginFrame();
    // Round 27 (light, Codex review 3 #16): the sky's GPU work (a rebuild's cubes and filter) inside the timed frame.
    if (isRealPicture()) this.realRig?.drawSky(this.scene);
    // The batch's source trees draw nothing in any pass: out of the probe's, the shadow map's and the beauty pass's
    // scene walks until the frame is drawn (TreeBatch.hideSources), and back even if a step throws.
    let skyCells = false;
    try {
      this.treeBatch?.hideSources();
      if (this.scene.environment && this.keyLight.shadow.map !== null) {
        const probePosition = playerPosition.clone();
        probePosition.y += 1.1;
        const reflection = this.localCarReflections.update(this.scene,
          this.cars.map(model => model.group), probePosition, time, this.treeBatch, this.giWorld,
          isRealPicture() && this.realRig ? this.realRig.sky.generations * 2 + (this.realRig.sky.fading ? 1 : 0) : undefined,
          this.realActive ? this.understory ?? undefined : undefined);
        this.output.dataset.localReflectionReady = String(reflection.ready);
        this.output.dataset.localReflectionGenerations = String(reflection.generations);
      }
      // In the aerial view, terrain occludes most or all of the sky before its procedural shader runs.
      skyCells = this.pixelArtActive && view !== 'aerial' && this.skyCells.value > 0
        && this.paintedSky.beginArtCells(this.renderer, this.camera, this.artGridCellsWide, this.artGridCellsHigh, this.artGridSupersample,
          this.skyCells.value >= 2);
      // Round 26 (pipeline): the real picture's one read-only frame snapshot, after everything is placed (real/frame.ts).
      if (this.realActive) publishRealFrame({ camera: this.camera, view, time, cars: this.cars.map(model => model.group), playerSlot: slot, rain: realRain,
        cockpit: view === 'cockpit' && lightOptions.rainDraw > 0 ? this.cockpit : undefined,
        courseStyle: typeof course.key === 'number' ? course.style : undefined,
        openRoad: this.periodCity.active && (course.key === 0 || course.key === 2)
          ? streetExposure(openRoad, playerPosition, this.cityFixtures) : openRoad,
        route: typeof course.key === 'number' ? undefined : (course.key as CompiledStreetTrack).id, daylight,
        wetness: realWetness, night: 1 - dusk, reset: realCut }, closestLamps, mood.lamp, lampIntensity);
      if (this.realActive) {
        const lights = this.realLighting.rain.wetLights;
        lights.update(this.headlights, realFrame, this.tailStreaks, cars);
        realFrame.cockpit?.spray.update(realFrame, cars, followed.cockpit?.drop, carsOptions.spray > 0 && carsOptions.plume > 0);
        cabinLightField.update(realFrame, followed.cockpit, lights.uniforms, realTubeLights.value, realWallLamps.value);
      }
      if (this.realActive && view === 'cockpit' && this.keyLight.shadow.map !== null) {
        const image = this.localCarReflections.rear(this.scene, realFrame, raceSeconds,
          this.realLighting.rain.wetLights.uniforms.wetViewport.value, this.treeBatch);
        if (image) {
          const { x, y, z } = followed.group.position;
          rearUniforms.soraRearMount.value.set(x, y, z, 1);
          rearUniforms.soraRearImage.value = image;
        }
      }
      (this.pixelArtActive ? this.pixelArt : this.realActive ? this.real : this.pass)
        .render(this.scene, this.camera, this.output.width, this.output.height, time);
      // The governor's levels get their first draw after this frame (a preparation's first frame; after a resize).
      if (this.pixelArtActive) this.frameGovernor?.warm(this.scene, this.camera);
    } finally {
      // No mirror sampler can point at its own attachment in the next capture.
      rearUniforms.soraRearImage.value = null;
      rearUniforms.soraRearMount.value.w = 0;
      this.treeBatch?.showSources();
      if (skyCells) this.paintedSky.endArtCells();
    }
    // A successful real first frame, after compilation and texture upload, is
    // the readiness boundary. Finishing the compile promise alone is not enough.
    this.output.dataset.shaderAsset = 'detailed';
    this.output.dataset.pixelFinish = String(pixelFinish);
    this.output.dataset.renderStyle = this.pixelArtActive ? 'pixel-art' : this.realActive ? 'real' : this.groupedVisuals ? 'grouped-pixels' : 'cinematic';
    this.output.dataset.renderer = 'webgl-3d';
    this.output.dataset.sceneMeshes = String(this.renderer.info.memory.geometries);
  }
}

export function getRaceWorld(canvas: HTMLCanvasElement): RaceWorld | null {
  const cached = worlds.get(canvas);
  // A lost WebGL canvas draws nothing. Copying it to the HUD would
  // leave the previous frame in place and accumulate snow and sparks.
  // Both race renderers can draw the road in 2D while Three restores
  // its context. Keep the world, loaders and chosen picture intact.
  if (cached?.renderer.getContext().isContextLost()) {
    canvas.dataset.renderer = 'webgl-recovering';
    return null;
  }
  // Round 26 (Codex review #3): materials, road, city, light rig and warm-up are built for one picture family; a
  // Settings change across real and not real gets a fresh world on the same canvas (as a fresh load would).
  if (cached && cached.realPicture !== isRealPicture()) { cached.dispose(); worlds.delete(canvas); }
  // Round 26 review 2 #5: a world that failed to build for one family is built again for the other (switching back to
  // a family that built before must not keep the compatibility renderer); for the same family the failure stands.
  else if (cached === null && failedFamilies.get(canvas) !== requestedReal()) worlds.delete(canvas);
  else if (worlds.has(canvas)) return cached!;
  let world: RaceWorld | null = null;
  try { world = new RaceWorld(canvas); failedFamilies.delete(canvas); }
  catch (error) {
    console.warn('3D renderer unavailable; using the compatibility renderer.', error); canvas.dataset.renderer = 'canvas-compatibility';
    failedFamilies.set(canvas, requestedReal());
  }
  worlds.set(canvas, world); return world;
}
