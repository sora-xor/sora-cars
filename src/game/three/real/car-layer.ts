import * as THREE from 'three';
import type { PixelArtGrid } from '../pixel-art/grid';
import { createPixelArtPass, type PixelArtLayerCells, type PixelArtOptions, type PixelArtPass } from '../pixel-art/pass';
import { GROUND_EMITTER_NOMINAL, MAX_MOVERS, type GroundEmitter } from '../pixel-art/surfaces';
import { artTarget, stageMaterial, type PixelArtFrame, type PixelArtStage } from '../pixel-art/stages';
import type { CarLayer as CarLayerContract, CarLayerModule, CarLayerOutput as CarLayerOutputContract } from './car-contract';
import { CarContactShadows } from './car-shadows';
import { realFrame, realLight, type RealEmitter } from './frame';
import { realLight as realLightState } from './light-state';
import { DETAIL_VIEW, detailLevels } from '../detail-levels';
import { isRealPicture } from '../graphics';
import { periodCityAttachments } from '../period-city/attachments';
import { censusOf } from './scene-census';
import { realOptions } from './options';
import { REAL_GRADE_GLSL } from './pipeline-glsl';
import { PARKED_SLOTS, parkedCars, setParkedGlow } from './parked-spots';

/** A vec4 per four mover slots (the export's per-slot arrays). */
const slotVectors = () => Array.from({ length: MAX_MOVERS / 4 }, () => new THREE.Vector4());

/**
 * The real picture's car layer (round 26, CARS): in a world drawn as a photograph the cars, and the people, cats and
 * bikes on the pavements, are proud, chunky pixel art on purpose.
 *
 * A private instance of the approved pixel-art pass (pixel-art/pass.ts in its layer mode) draws ONLY this layer's
 * objects: the world is hidden for its scene render (lights stay; the shadow maps the world pass drew are reused, so
 * the cars still sit in the trees' and buildings' shadows), and only the car stages run (resolve, normals, carMask, a
 * neutral grade, carPaint, quantize, carLines with glints). Every pixel-picture choice of the car look is kept: the
 * mask, flat paint bands, outline and panel lines, lamp blocks, plates, the roof emblem.
 *
 * The art grid has square cells of a whole number of output pixels (`carLayerGrid`), anchored at the output's top-left.
 * The finished cells are turned back into scene-linear HDR (the inverse of the one tone map the cells were finished
 * under, divided by its exposure), lamps get real radiance (`lampRadiance`) so bloom halos them and the wet road
 * mirrors them, and the result is handed to the real pipeline at the art grid:
 *
 *   color    RGBA16F: premultiplied linear HDR rgb, coverage a (0 or 1 per cell)
 *   radiance RGBA16F: the cell's lit radiance BEFORE the pixel finish (smooth HDR body and lamps, for reflections), a coverage
 *   depth    RGBA16F: r positive view depth along the camera axis in metres (0 empty), g car slot + 1 (0 inhabitant), b kind
 *
 * The pipeline composites it at OUTPUT resolution with nearest cells and a per-output-pixel depth test against the world
 * (`CAR_LAYER_GLSL`, `bindCarLayer`): a guard rail in front of a car covers part of a chunky cell.
 */

export const CARS_DEFAULTS = {
  /**
   * Art rows on the output's short side; the cell is the nearest whole number of output pixels. Round 27 (owner's
   * decision: compare 470 with 360 against the target): 360, 3 px cells at 1080p and 4 px at 1440p, the same 360 rows at
   * both, where 470 drew 2 px (540 rows) at 1080p and 3 px (480 rows) at 1440p; no row count between gives another whole
   * cell at 1080p. Beside the target's car (about 345 rows) the 3 px car reads as its chunky, iconic pixel car; the plate
   * keeps a legible serial in 3 x 5 figures (LAYER_PIXEL_OPTIONS carPlateSerial 2). Sheets: output/r27/cars/grid.
   */
  gridRows: 360,
  /**
   * Scene samples per cell along each axis, and the cars-only render's MSAA samples. 1 x MSAA 4: 2 x 2 cost 1.7 ms GPU
   * of the layer's 2.1 at tokyo:0:0.95 for cells a 3x crop barely tells apart (cars/perf/v8, shots/v9 ss1).
   */
  supersample: 1, msaa: 4,
  /**
   * How far (art cells) a car mesh's level of detail may deviate from the full mesh in the layer's render
   * (detail-levels.ts DETAIL_VIEW): a cell is several centimetres wide, the full coupe's millimetres are lost in it.
   * 0 chooses for the render's samples, as the world pass does.
   */
  lodCells: .5,
  /** 1 holds the player's car on a fixed sub-cell phase: it moves across the screen in whole cells, never crawls. */
  snap: 1,
  /**
   * 1 draws the layer with the world pass's matrices (drawn just before it, nothing moves between): no second
   * scene.updateMatrixWorld over the whole city.
   */
  reuseMatrices: 1,
  /**
   * 1 draws the cars from a scene of their own (the cars, the inhabitants and the shown lights, at the world pass's
   * matrices; PIPELINE's CPU breakdown: three walked the whole hidden city for the cars' camera, 1.7-2.9 ms a
   * frame); 0 hides the world in the scene itself.
   */
  ownScene: 1,
  /**
   * Far cars' small parts (wheels' discs and calipers, mirrors, wipers, kit pieces): a mesh whose bounding sphere's
   * radius covers less than this many art cells is left out of the layer's render (one draw call each; at most a
   * sliver of one cell's colour). The lamps, plate, emblem, flags and numbers always draw. 0 draws every part.
   */
  farCells: 0,
  /**
   * 1 draws only the art cells round the cars and people (critique 2 F3): the tiles (`scissorTile` cells) under each one's
   * projected bounds plus `scissorPad` cells (the stages' widest reach), with the last two frames' (the cells they leave
   * are drawn empty again; the pass's image history alternates two targets); the scene pass is scissored to their bounds,
   * the stages cover their rectangles only (LayerTiles). 0 draws every cell (the tiles still kept: A/B frame by frame).
   */
  scissor: 1, scissorPad: 8, scissorTile: 16,
  /** 1 lights the cars with the scene's shown lights (the own scene); 0 with none: a measurement switch only. */
  layerLights: 1,
  /** 1 draws the cars and people into the layer's scene target; 0 draws an empty scene (stages only): measurement only. */
  layerScene: 1,
  /**
   * Lamp radiance (scene-linear, before exposure) of a lit tail lens at night, under braking, and the share by day: the
   * planned levels (PIPELINE's finding after m1b: at 1.3 / 4.2 a lamp mirrored at about .1 sank below the street's own
   * light). The warm bulb cells' radiance over the lens's (Codex m1b: x5 turned the lamps salmon; saturated red
   * housings with one or two hot cells).
   */
  lampTail: 6,
  lampBrake: 25,
  lampBulb: 1.6,
  /**
   * Critique 2 D: the bulb cells' radiance over their finished colour (1 + bulbLift: the target's lamps are saturated
   * red blocks with one or two hot bulb cells per side; at 1.5 they went pale yellow-white), and rain beads at night in
   * the rain (layerBeadShares: x rain x night): the share of the body's upper cells (roof, boot) and of the rear glass's
   * cells that catch a lamp, one cell each, on a car-anchored lattice of rainBeadSize metres (coarser while a box spans
   * under two cells), at rainBeadLevel of near white (display): pale speckles like the target's, not stars. At .04 / .12
   * the glass read as snow, at .12 / .2 (2x2 blobs before one-cell beads) as frost, at .02 / .06 white as a starfield.
   */
  bulbLift: .5, rainBeads: .015, rainBeadsGlass: .04, rainBeadSize: .03, rainBeadLevel: .6,
  lampDay: .45,
  /**
   * The lamps' radiance as the reflections see it (the layer's radiance output, over lampRadiance; the cells keep
   * their finished colour). 0: the trace mirrors the lens's finished colour and the streak owns the lamp's light on the
   * film (streakAlpha 0); with PIPELINE's rule (streakAlpha 1) about streakReflect / .08 of Fresnel, so the trace and
   * the streak hand over at one level (where the trace lands on the car the streak fades by the frame's alpha). One
   * owner of the lamp's light per receiver either way.
   */
  lampReflect: 0,
  /**
   * With lampReflect 0, the lens cells as the trace mirrors them: their finished colour x this (the streak carries the
   * lamp's light and shape; at 1 the trace's mirror of the bright lens added a wide blob 60 px under the bumper, m3b).
   */
  lampMirror: .25,
  /**
   * The tail lamps' red glow in the rain around each lit lens (tail-streaks.ts, late layer), as a share of its radiance:
   * a halo round the lamp, little over the lens cells themselves (output/r26/cars/shots/v4/under.png: .14 of the old
   * 1.3 tail washed the bumper's cells red; .015 of 6 is half that halo).
   */
  lampGlow: .015,
  /** A head lamp's radiance over a tail lamp's (its white reflections on the wet road when a car faces the camera). */
  lampHead: 4,
  /** Exposure the cells are finished under; 0 follows renderer.toneMappingExposure. */
  exposure: 0,
  /**
   * The cars' own light over the world's, at night and by day: every car cell but the rear lamps' leaves the layer
   * x this (night-weighted), its reflections' radiance too. The frame's exposure left the cream car's trunk #594536
   * at tokyo:0:0.95 where the pixel picture finishes it #d5966b and the target's is #f7ba87 (m2a: "dim grey-beige");
   * the lamp clusters keep the frame's colour (saturated red, their radiance their own). The pavement people stay
   * as the world lights them.
   */
  lift: 3, liftDay: 1,
  /**
   * The car's tones at full night (layerBodyTone; faded in over the night's last half like the rain beads, so dusk, dawn
   * and day never change), live for A/B. The painted body (feature-0 body cells: paint bands and trims; saturated cells
   * such as the roof emblem keep the night lift) takes `bodyLift` x the night lift and a warmth (`bodyWarm` 1: about
   * 20% more red and 20% less blue at the same luminance), its rain beads the same lift, by how pale its livery is
   * (paleLivery: a deep red keeps today's); only a warm paint takes the warmth (warmLivery: warmed, silver, sky blue
   * and mint all read as cream beside the beige and champagne cars); the plate's background and the rear glass's dark pane take `plateLift` and
   * `paneLift` x the night lift (the lettering, the plate's border, the glass's catches and the club strip keep the
   * body's); the lit lens's red cells round the bulbs darken by `lensDeep` x the night. 1, 0, 1, 1, 0 is the look
   * before round 26. Codex critique 3 D proposed the plate, pane and lens shares, but at tokyo:0:0.95 they alone left
   * the cream boot at luma 140 (the target's boot 197, its plate 199). Round 26's body experiment took the boot to
   * 202 / 194 / 181 at tokyo:0:0.95 / 0.25 / 0.62 (from 144 / 133 / 117); the red car, the lamps, the glass and the
   * emblem kept their colours. The plate's background sits just under the boot as in the target (its plate 199, its
   * boot 197): 196 at `plateLift` .27 (245 before the round; .21 read a dull grey-green at 178, .33 out-shone the boot).
   */
  bodyLift: 2.15, bodyWarm: 2, plateLift: .27, paneLift: .6, lensDeep: 0,
  /**
   * Round 27: the plate's and the dark pane's tints at night (shares of PLATE_WARM and PANE_WARM, faded in as the body
   * tone): the plate read a cool white (199, 197, 185) beside the target's warm (215, 197, 175), now 214, 197, 176 at
   * tokyo:0:0.95; the pane read navy (median 41, 41, 67) where the target's is near black (26, 24, 37), now 23, 22, 35 with
   * `paneLift` .6 (1 before), its beads standing out as the target's do. `glassSky`: by day the rear screen mirrors the
   * sky (LIGHT's haze) by Fresnel times this over the cabin (glassSkyShare; it read as a dead charcoal slab at
   * nara-1986:0:0.5). Sheets: output/r27/cars/glass. Second pass (integration, LIGHT's golden hour): 1.2, and the sky
   * the screen mirrors is the haze's luminance in a cool grey, never its colour (LIGHT's golden haze is green, 0.17, 0.2,
   * 0.16 at irohazaka-1986:0:0.3: the screen read a noisy grey-green slab).
   */
  plateWarm: 1, paneWarm: 1, glassSky: 1.2,
  /**
   * Round 27, second pass (integration: the white car read mottled grey under LIGHT's golden key and flat grey at dusk).
   * By day the cars hold their own exposure: each car's painted body is measured on the art grid (carLevels: the mean
   * of its body cells' lit radiance x the frame's exposure / its livery's linear luminance, 120 samples, specular capped)
   * and raised toward `bodyFloor` (at most `bodyFloorMax` x), faded out toward night (the night bodies keep `bodyLift`).
   * It reads the light the cars are actually drawn under, so it holds whatever key, sky and exposure LIGHT sets.
   * `despeckle` 1: by day a painted cell whose same-paint neighbours mostly lie across the light (a crown shadow sampled
   * once per cell) takes the nearest of theirs, so a shadow falls on the body in coherent stepped shapes, not speckle.
   * `lensHold`: by day a rear lens cell the golden key washed toward orange-white keeps the lamp's red (its red level,
   * green and blue held to .2 and .16 of it); the reverse lamp's white and saturated amber are left.
   */
  bodyFloor: 1.2, bodyFloorMax: 3.5, despeckle: 1, lensHold: 1,
  /**
   * Round 27: at night a dark paint (black, midnight blue: livery luminance under .1) catches the street lamps in one
   * stepped line of cells where its body turns from its sides up to its top (the shoulder, the boot lid's and the
   * bumper's edges; the roof's edge over the rear screen): this much warm display level added there (0 none). The rest
   * of the paint is left as it is; .13 barely read on the black hibari (output/r27/cars/pass2/dark).
   */
  darkLine: .22,
  /**
   * Round 27: a deep coloured paint's body lift at full night (deepLivery's share; its darker cells, never the ink),
   * faded in as the body tone. 1: none (the star-night blue read black under the sodium lamps). 2 keeps a navy and a
   * wine; 3 and more turned the blue's highlights grey-lavender (output/r27/cars/lineup/deep.png).
   */
  deepLift: 2,
  /** 1 draws the pavement people, cats and bikes in the layer (crisp cells), 0 leaves them to the world pass. */
  inhabitants: 1,
  /** Search reach (cells) for the body around a car's glass, which takes the body's depth. */
  glassDepthReach: 40,
  /**
   * Darkest occlusion of the contact shadow under each car (car-shadows.ts: four tyre contacts in a softer undertray),
   * 0 off, and how much of the wet film's gloss the undertray hides (the pipeline's reflections under the chassis).
   */
  shadow: .7, shadowGloss: .9,
  /**
   * The car's dark mirror image in a soaked road film (car-shadows.ts wetMirrorAt), scaled by the road's wetness, while
   * the pipeline's reflections are off (on, they mirror the body themselves: output/r26/cars/shots/v5/sheet-bottom.png).
   */
  mirror: .5,
  /**
   * Lamp reflections on the wet road (tail-streaks.ts realStreakGain): gain, the share of the lamp's radiance the film
   * returns toward the camera, held softly under a peak (scene-linear: about .94 for a tail lamp, under 1.3 braking,
   * so the track stays deep red; .2 without a peak blew it to orange-white, m3b), and PIPELINE's alpha rule (0 off).
   * Critique 2 B3 found the tracks at about half the target's energy: .18 and .9 held a tail lamp at .63 (at 1.6 the
   * brighter dashes leaned orange: red pixels (213, 74, 53) against the target's (182, 49, 41)).
   */
  streaks: 1, streakReflect: .24, streakPeak: 1.3, streakAlpha: 0,
  /**
   * The track's shape (tail-streaks.ts REAL_STREAK): how level ROAD's film must lie along the view to catch the lamp
   * (tan; smaller: shorter dashes, longer gaps), the track's edge across the view beyond the lens (tan), the gain on
   * ROAD's film slope (soraRealUndulationSlope: the undulations a water film follows, not the rain rings, which
   * stamped rings into the track at x4) and its share across (ragged edges, no widening), how far off the track's
   * centre line the film is read (0: straight horizontal dashes; at 1, the fragment itself, diagonal worms), the
   * footprint ROAD's bands fade by, as a share of the pixel's narrow side (1: the aggregate's grain stays in, one value
   * per screen row: the track breaks into specks and short dashes as the target's; 0: the whole footprint, ROAD's own
   * fade, which left only its long swells: blocks a hand tall, v11), how far down the road the
   * track fades (m, from under the lamp), and the mirror's own geometry along the view (1: dark under the bumper,
   * brightest at the mirror point, m3a; 0: the whole track in the mirror, from the car's bottom edge, as the target).
   * Critique 2 B3: at .024 (was .013) the tracks are as dense as the target's columns (red pixels .46 of the track's
   * box at tokyo:0:0.95 against the target's .475; .31 before).
   */
  streakAlong: .024, streakAcross: .02, streakFilm: 1, streakFilmAcross: .15, streakRagged: .2, streakSpeck: 1,
  streakLength: 2.5, streakMirror: 0,
  /**
   * The track's width as a share of the lens's (the target's columns run narrower than the lamps) and its core: how much
   * denser, brighter and warmer its centre line is than its edges (0: even across; the target's columns have a hot core
   * of close specks thinning outward, v13).
   */
  streakWidth: .7, streakCore: .8,
  /**
   * The track's tint (red 1): green and blue along it, then in its hot core (critique 2 B3: deep red, never orange).
   * PIPELINE's grade keeps colour ratios since a5a1ebd1 (contrast on luminance; the per-channel power had raised every
   * ratio to the contrast, 1.2), so these are the old (1, .03, .02) and (1, .14, .05) raised to 1.2: the track lands on
   * the deep red it had (red pixels' mean (182, 44, 20) at tokyo:0:0.95 against (195, 44, 15) before; the old tints
   * under the new grade gave (183, 56, 28), m7c). Critique 2 B3: the brighter, denser tracks take less green and more
   * blue, toward the target's crimson instead of orange (the target's red pixels (182, 49, 41), green and blue .27 and
   * .23 of red; with .015 / .009 / .094 / .027 the B3 tracks gave (213, 74, 53) at peak 1.6, these (208, 47, 45) at
   * 1.3 on ROAD's final film, .23 and .22); the critic's hotter core tints went orange-pink (196, 94, 65).
   */
  streakTintG: .008, streakTintB: .03, streakCoreG: .07, streakCoreB: .07,
  /**
   * Critique 2 B3: the bumper's own shadow on the film: the track starts streakGap metres from the lamp's plane (none
   * under the rest of the car) and rises over streakRise metres (tail-streaks.ts realStreakRise; below -.9, off: the
   * track from under the car). The race camera sees the film under the rear overhang just below the layer's dark
   * undertray rows (the target's black band under the bumper), so -.7 starts the track a third of that band's height
   * below it, the target's small dark gap; 0 left a gap three times the target's (output/r26/cars/sheets/b3-gap.png).
   */
  streakGap: -.7, streakRise: .2,
  /**
   * Round 27: the target's column (tail-streaks.ts REAL_STREAK, tailFrag; 0 the round 26 track of full-width strokes
   * above): a soft column `streakColumn` of the lens wide, brightest down its centre and right under the lamp
   * (`streakNear` more light over `streakNearLength` m), in lumps along it (`streakLump` m, world-anchored on the centre
   * line, `streakLumpFloor` their darkest) and specks (the aggregate's grain, `streakSpeckSize` m, each the maximum along
   * `streakStretch` specks toward the camera, so it reads about square on screen, not as a stroke across the track).
   * `streakDensity`: how fast the specks merge as the column brightens; toward the sides (`streakScatter` of sparse specks
   * beyond the column) and the end (narrowing to `streakTaper` of its width) they thin out. A lit speck shines
   * `streakBase` plus its own grain, the hot specks down the core (an independent noise) `streakHot` more. Its colour
   * follows its radiance: deep red (`streakDeepG/B`), orange (`streakMidG/B`) from `streakHotAt` / 2, a peach-white core
   * (`streakHotG/B`) past `streakHotAt`. At tokyo:0:0.95 against the target's columns (red pixels' share of the track's box
   * .34-.37, mean (175, 36, 39); hot pixels .035-.08 near the lamp, (248, 160, 105); 2.7 runs per row): see
   * docs/real-picture/cars.md. Second pass: narrower (.6 -> .45), deeper red down the length (orange .2/.1 -> .14/.07),
   * the hot core held to the first third (`streakNear` 1.4 over .35 m, `streakHotAt` 2) and longer, sparser strokes
   * (output/r27/cars/pass2/tracks/sheet-tune3.png, v9).
   */
  /**
   * Round 27: a head lamp's track on the wet road (a car facing the camera): its reach over the tail's (the white
   * tracks of a rival 25 m ahead were two specks under its bumper) and its core: warm gold where faint, white-hot where
   * the specks merge under the lamp (1; 0 the even warm white of round 26). `headGrow` (m): a far car's track spans
   * (distance / headGrow)^2 of the tail's length (tail-streaks.ts realHeadSpan), so it keeps its length on screen; 0 none.
   */
  headReach: 2.2, headCore: 1, headGrow: 8,
  streakFragments: 1, streakSpeckSize: .01, streakDensity: .55, streakLump: .15, streakLumpFloor: .45, streakStretch: 6,
  streakScatter: .5, streakTaper: .7, streakColumn: .45, streakBase: .35, streakDeepG: .04, streakDeepB: .05,
  streakMidG: .14, streakMidB: .07, streakHotG: .55, streakHotB: .17, streakHot: 1.4, streakHotAt: 2,
  streakNear: 1.4, streakNearLength: .35,
  /**
   * Round 27: the share of a lamp's track left by day (realStreakGain, by the hour: 1 at night): under an overcast dawn the
   * film mirrors the bright sky and the tracks read as faint red, not the night's saturated columns (at 1, tokyo:1:0.9's
   * tracks were as deep and red as the night's).
   */
  streakDay: .35,
  /**
   * The lamp's short red glow on the bare asphalt right behind it (a share of the track's peak). The mirror track itself
   * follows ROAD's film (tail-streaks.ts realStreakWet: on the filmed patches only, by the road's own curve; its own
   * wetness ramp left the arcade's clear night, wetness .6, a sixth filmed, with full red tracks, m4c); the glow stays
   * off the filmed patches and fades as the film spreads (on a soaked road it laid a red haze between the tracks, v12;
   * .15 a red pool a metre long behind the car on the arcade's dry night, v15d).
   */
  streakGlowDry: .05,
  /** Soft real spray from the rear tyres on wet roads (driving-effects.ts), its light at night and by day, and the tail
   * lamps' red glow on it near the car (a share of the lamp radiance). */
  spray: 1, sprayNight: .05, sprayDay: .55, sprayTail: .04,
  /**
   * Round 27: the nearest street lamps' gold on the mist and the dawn exhaust (a lamp at full candela, a metre off; 1 and
   * the tail's old .013 left the night mist invisible on the wet road, output/r27/cars/pass2/spray).
   */
  sprayLamp: 6,
  /** Round 27 (third pass): two-sided transparent lamp covers in one pass (singlePassCover; 0 three's two passes). */
  coverSingle: 1,
  /** Round 27: the wet spray as one continuous plume behind each rear tyre (driving-effects.ts PLUME; 0 the puffs). */
  plume: 1,
  /**
   * Round 27 (third pass): 1 draws the parked cars (parked-cars.ts) in the layer's second pass, with slots of their own
   * (they once borrowed the far race cars' slots); 0 draws none (nor their contact shadows). Off at the third pass's
   * integration (its second pass cost about 9 ms of GPU at the hero); on again since the fourth pass draws them in the
   * race pass (`parkedPass` 0): paired on-minus-off within the perf tool's noise at the hero (docs/real-picture/cars.md).
   */
  parked: 1,
  /**
   * Round 27 (fourth pass): 0 draws the parked cars with the race cars, in the race pass's own scene, as the layer's
   * scenery cells (like the street people: no car slot, no car stages); 1 the third pass's second pixel-art pass. Each
   * stage of a pass is a render pass of its own, and on the M1 Ultra each costs about 0.35 ms of measured GPU frame
   * whatever it draws (14 clears of 4 x 4 targets cost 4-5 ms): the second pass's 22 or so were its 9 ms.
   */
  parkedPass: 0,
  /**
   * Round 27 (fourth pass): at full night a parked car drawn as scenery gives off this share of its paint's colour
   * (parkedCars.glow): without the car stages' night lift a white van read slate blue under the street lamps.
   */
  parkedGlow: .2,
};
export type CarsOptions = typeof CARS_DEFAULTS;
export const carsOptions: CarsOptions = realOptions('cars', { ...CARS_DEFAULTS });
/**
 * The pipeline's live options (registered by real/pass.ts; empty until it does): the layer finishes its cells under
 * the pipeline's own tone map (`tone`: 0 Neutral, 1 ACES, 2 AgX) and exposure (LIGHT's exposure x `exposure`), and
 * inverts exactly that on export, so the frame's one tone map lands every car cell on its finished colour.
 */
const pipelineValues = realOptions('pipeline', {}) as Partial<Record<'tone' | 'exposure' | 'ssr' | 'contrast' | 'saturation', number>>;

/**
 * The pipeline's grade (REAL_GRADE_GLSL: contrast about mid grey, saturation about luminance, before the tone map), as
 * its output clamps them; 1, 1 without a pipeline. The export inverts it so the palette survives the frame's finish.
 */
export function layerGrade(pipeline: Partial<Record<'contrast' | 'saturation', number>> = pipelineValues): { contrast: number; saturation: number } {
  const contrast = pipeline.contrast, saturation = pipeline.saturation;
  return {
    contrast: Number.isFinite(contrast) ? THREE.MathUtils.clamp(contrast!, .5, 2) : 1,
    saturation: Number.isFinite(saturation) ? THREE.MathUtils.clamp(saturation!, 0, 2) : 1,
  };
}

/**
 * The tone map (0 Neutral, 1 ACES, 2 AgX) the layer finishes under, the exposure it finishes at (`finish`: the
 * pipeline's, or `cars.exposure` to light the cars brighter or darker) and the exposure the frame's one tone map applies
 * (`frame`, which the export divides out so each cell lands on its finished colour). Pure apart from the live options.
 */
export function layerToneAndExposure(rendererExposure: number, options: Pick<CarsOptions, 'exposure'> = carsOptions,
  pipeline: Partial<Record<'tone' | 'exposure', number>> = pipelineValues, lightExposure = realLight().exposure):
  { tone: number; finish: number; frame: number } {
  const tone = pipeline.tone === undefined ? 0 : Math.min(2, Math.max(0, Math.round(pipeline.tone)));
  const frameExposure = pipeline.tone === undefined ? rendererExposure : lightExposure * (pipeline.exposure ?? 1);
  const frame = Number.isFinite(frameExposure) && frameExposure > 0 ? frameExposure : 1;
  return { tone, finish: options.exposure > 0 ? options.exposure : frame, frame };
}
const TONE_NAMES = ['neutral', 'aces', 'agx'] as const;

/** Scene samples per art cell of the layer's render (the people's sprites sample their ladder by it). */
export function carLayerSupersample(): number { return carLayerGrid(1, 1, 1, carsOptions.supersample).supersample; }

/** The layer's art grid: a PixelArtGrid whose cells are `cell` output pixels square. */
export interface CarLayerGrid extends PixelArtGrid { readonly cell: number }

/**
 * Pure: square cells of a whole number of output pixels, `rows` cells on the short side (rounded to the nearest whole
 * cell), the grid covering the output from its top-left (the last column and row may run past the output's edge).
 * outputWidth / outputHeight are the grid's extent in output pixels (cells x cell).
 */
export function carLayerGrid(outputWidth: number, outputHeight: number, rows = CARS_DEFAULTS.gridRows,
  supersample = CARS_DEFAULTS.supersample): CarLayerGrid {
  const width = Math.max(1, Math.round(Number.isFinite(outputWidth) ? outputWidth : 1));
  const height = Math.max(1, Math.round(Number.isFinite(outputHeight) ? outputHeight : 1));
  const cell = Math.max(1, Math.round(Math.min(width, height) / Math.max(1, Number.isFinite(rows) ? rows : CARS_DEFAULTS.gridRows)));
  const artWidth = Math.ceil(width / cell), artHeight = Math.ceil(height / cell);
  const s = Math.min(4, Math.max(1, Math.round(Number.isFinite(supersample) ? supersample : 2)));
  return {
    outputWidth: artWidth * cell, outputHeight: artHeight * cell, artWidth, artHeight, supersample: s,
    sceneWidth: artWidth * s, sceneHeight: artHeight * s, cellWidth: cell, cellHeight: cell, cell,
  };
}

/** Pure: the shift (grid pixels, |shift| <= cell / 2) that puts a point at `gridPx` on the centre of its cell. */
export function snapShift(gridPx: number, cell: number): number {
  if (!Number.isFinite(gridPx) || !(cell > 0)) return 0;
  return (Math.floor(gridPx / cell) + .5) * cell - gridPx;
}

/**
 * Pure: the clip-space affine taking the camera's projection (output NDC) to the layer grid's NDC: the grid's extent
 * (cells x cell, anchored at the output's top-left) and a shift in output pixels (x right, y up).
 * Row-major [sx, 0, 0, tx; 0, sy, 0, ty; 0, 0, 1, 0; 0, 0, 0, 1].
 */
export function gridClipAffine(width: number, height: number, grid: Pick<CarLayerGrid, 'artWidth' | 'artHeight' | 'cell'>,
  shiftX = 0, shiftY = 0): { sx: number; sy: number; tx: number; ty: number } {
  const gw = grid.artWidth * grid.cell, gh = grid.artHeight * grid.cell;
  const sx = width / gw, sy = height / gh;
  return { sx, sy, tx: sx - 1 + 2 * shiftX / gw, ty: 1 - sy + 2 * shiftY / gh };
}

/** Pure: the grid cell (column, row from the bottom) holding output pixel centre (x, y), y up from the bottom. */
export function cellAt(x: number, y: number, outputHeight: number, grid: Pick<CarLayerGrid, 'artHeight' | 'cell'>): [number, number] {
  const lift = grid.artHeight * grid.cell - outputHeight;
  return [Math.floor(x / grid.cell), Math.floor((y + lift) / grid.cell)];
}

/**
 * Lamp radiance (scene-linear, the same units as the world's lit surfaces before exposure) of a lit rear lens cell:
 * the tail level at night, more under braking (night or day), a share of the tail level by day (a lit tail lamp in
 * daylight is a red lens, barely a light). Pure; `night` 0 day .. 1 night, `braking` 0..1.
 */
export function lampRadiance(night: number, braking: number, options: Pick<CarsOptions, 'lampTail' | 'lampBrake' | 'lampDay'> = CARS_DEFAULTS): number {
  const n = THREE.MathUtils.clamp(Number.isFinite(night) ? night : 0, 0, 1);
  const b = THREE.MathUtils.clamp(Number.isFinite(braking) ? braking : 0, 0, 1);
  const tail = Math.max(0, options.lampTail) * THREE.MathUtils.lerp(Math.max(0, options.lampDay), 1, n);
  return THREE.MathUtils.lerp(tail, Math.max(tail, Math.max(0, options.lampBrake) * THREE.MathUtils.lerp(.6, 1, n)), b);
}

/** The cars' own light over the world's at this hour (`lift` at night, `liftDay` by day); pure. */
export function carLift(night: number, options: Pick<CarsOptions, 'lift' | 'liftDay'> = CARS_DEFAULTS): number {
  const n = THREE.MathUtils.clamp(Number.isFinite(night) ? night : 0, 0, 1);
  const day = Number.isFinite(options.liftDay) ? Math.max(0, options.liftDay) : 1;
  const lit = Number.isFinite(options.lift) ? Math.max(0, options.lift) : 1;
  return THREE.MathUtils.lerp(day, lit, n);
}

/**
 * The car's tones at this hour (CARS_DEFAULTS bodyLift .. lensDeep): factors on the night lift for the painted body,
 * the plate's background and the dark pane, the body's tint (Rec. 709 luminance 1) and the lens's deepening. Faded in
 * over the night's last half (as the rain beads): identity at dusk, dawn and by day. Pure.
 */
/** layerBodyTone's result; pass one back in to fill it in place (the layer's frame allocates nothing, round 27). */
export interface LayerBodyTone {
  body: number; tint: [number, number, number]; plate: number; pane: number; lens: number;
  plateTint: [number, number, number]; paneTint: [number, number, number]; deep: number;
}
const toneValue = (v: number, fallback: number, max: number) => Number.isFinite(v) ? THREE.MathUtils.clamp(v, 0, max) : fallback;
export function layerBodyTone(night: number, options: Pick<CarsOptions, 'bodyLift' | 'bodyWarm' | 'plateLift' | 'paneLift' | 'lensDeep'>
  & Partial<Pick<CarsOptions, 'plateWarm' | 'paneWarm' | 'deepLift'>> = CARS_DEFAULTS,
  out: LayerBodyTone = { body: 1, tint: [1, 1, 1], plate: 1, pane: 1, lens: 0, plateTint: [1, 1, 1], paneTint: [1, 1, 1], deep: 1 }): LayerBodyTone {
  const n = THREE.MathUtils.clamp(Number.isFinite(night) ? night : 0, 0, 1);
  const t = THREE.MathUtils.clamp((n - .5) / .5, 0, 1), w = t * t * (3 - 2 * t);
  const lerp = THREE.MathUtils.lerp;
  const warm = toneValue(options.bodyWarm, 0, 3) * w, r = 1 + .2 * warm, b = 1 - .2 * warm;
  const luminance = .2126 * r + .7152 + .0722 * b;
  out.body = lerp(1, toneValue(options.bodyLift, 1, 4), w);
  out.tint[0] = r / luminance; out.tint[1] = 1 / luminance; out.tint[2] = b / luminance;
  out.plate = lerp(1, toneValue(options.plateLift, 1, 1), w); out.pane = lerp(1, toneValue(options.paneLift, 1, 1), w);
  out.lens = toneValue(options.lensDeep, 0, 1) * n;
  towards(PLATE_WARM, toneValue(options.plateWarm ?? 0, 0, 2) * w, out.plateTint);
  towards(PANE_WARM, toneValue(options.paneWarm ?? 0, 0, 2) * w, out.paneTint);
  out.deep = lerp(1, toneValue(options.deepLift ?? 1, 1, 8), w);
  return out;
}

/** Round 27: the plate's warm white at night (the target's (215, 197, 175) beside the boot: linear red up, blue down). */
export const PLATE_WARM = [1.32, 1, .86] as const;
/** Round 27: the dark pane's tint at night (the target's near-black (26, 24, 37), not navy: blue down most). */
export const PANE_WARM = [1.04, 1, .88] as const;
/** 1 + (tint - 1) x share, per channel, into `out`. */
function towards(tint: readonly [number, number, number], share: number, out: [number, number, number]): [number, number, number] {
  for (let i = 0; i < 3; i++) out[i] = 1 + (tint[i]! - 1) * share;
  return out;
}

/** Round 27: the rear screen's mirror of the sky (cars.glassSky) by the hour: none at night, all of it by day. Pure. */
export function glassSkyShare(night: number, options: Pick<CarsOptions, 'glassSky'> = carsOptions): number {
  const n = THREE.MathUtils.clamp(Number.isFinite(night) ? night : 0, 0, 1);
  return (Number.isFinite(options.glassSky) ? THREE.MathUtils.clamp(options.glassSky, 0, 20) : 0) * (1 - THREE.MathUtils.smoothstep(n, .2, .7));
}

const paleColour = new THREE.Color();
/**
 * How pale a livery is (0 a deep or dark paint .. 1 a white or cream one), by its relative luminance: the share of the
 * body's night tone (layerBodyTone) a car takes. A pale body under street lamps reads bright; a deep red lifted as
 * far turns salmon pink under the tone map. Pure apart from a scratch colour.
 */
export function paleLivery(hex: string): number {
  paleColour.set(0, 0, 0);
  try { paleColour.set(hex); } catch { return 0; }
  const luminance = .2126 * paleColour.r + .7152 * paleColour.g + .0722 * paleColour.b;
  return THREE.MathUtils.smoothstep(luminance, PALE_LIVERY[0], PALE_LIVERY[1]);
}
/** paleLivery's ramp of linear relative luminance: the reds (#e04a30 .2) none, silver and beige (.5) most, pearl (.8) all. */
export const PALE_LIVERY = [.25, .6] as const;
/**
 * The share of the night tone's warmth (layerBodyTone's tint) a livery takes: 1 for a warm paint (linear red over
 * blue: cream, pearl, beige, champagne, pink), 0 for a neutral or cool one (silver, sky blue, mint), which takes the
 * light alone and keeps its colour. Pure apart from a scratch colour.
 */
export function warmLivery(hex: string): number {
  paleColour.set(0, 0, 0);
  try { paleColour.set(hex); } catch { return 0; }
  return THREE.MathUtils.smoothstep(paleColour.r - paleColour.b, WARM_LIVERY[0], WARM_LIVERY[1]);
}
/** warmLivery's ramp of linear red minus blue: silver (#b6babf -.05) none, pearl (#efe8de .13) and cream (.16) all. */
export const WARM_LIVERY = [0, .1] as const;
/**
 * Round 27: how deep and coloured a livery is (0 .. 1): dark by linear luminance (DEEP_LIVERY) and strongly coloured
 * (linear chroma over DEEP_CHROMA): the star-night blue, the red-sky wine, the aurora green. Under the sodium lamps the
 * palette took them to black (the blue hibari's boot 5, 5, 11 at tokyo:0:0.95); black and gunmetal stay black. Pure
 * apart from a scratch colour.
 */
export function deepLivery(hex: string): number {
  paleColour.set(0, 0, 0);
  try { paleColour.set(hex); } catch { return 0; }
  const { r, g, b } = paleColour, peak = Math.max(r, g, b);
  const luminance = .2126 * r + .7152 * g + .0722 * b, chroma = peak > 0 ? (peak - Math.min(r, g, b)) / peak : 0;
  return (1 - THREE.MathUtils.smoothstep(luminance, DEEP_LIVERY[0], DEEP_LIVERY[1])) * THREE.MathUtils.smoothstep(chroma, DEEP_CHROMA[0], DEEP_CHROMA[1]);
}
/** deepLivery's ramps: linear luminance (#22305a .03 all, the reds .2 none) and linear chroma (black .33 none, blue .84 all). */
export const DEEP_LIVERY = [.04, .12] as const, DEEP_CHROMA = [.45, .7] as const;

/** The real spray's light (linear rgb on the mist) for the hour, into `out`; pure. */
export function realSprayLight(night: number, out: THREE.Color, options: Pick<CarsOptions, 'sprayNight' | 'sprayDay'> = carsOptions): THREE.Color {
  const n = THREE.MathUtils.clamp(Number.isFinite(night) ? night : 0, 0, 1);
  const level = THREE.MathUtils.lerp(Math.max(0, options.sprayDay), Math.max(0, options.sprayNight), n);
  return out.setRGB(level * .95, level, level * 1.08);
}

/** World-side inputs of the layer, written by RaceWorld each frame while the real picture is on. */
export const carLayerInputs = {
  /** 0 day .. 1 night (world.ts: 1 - dusk). */
  night: 1,
  /** Road wetness 0.6 damp .. 1 rain, and the rain 0-1. */
  wetness: 1, rain: 1,
  /** Mood daylight (0 night, .45 dusk, 1 day). */
  daylight: 0,
  /** The player's mover slot (the car the chase camera follows), -1 none. */
  player: 0,
  /** The output height (px) the layer last drew for. */
  outputHeight: 0,
  /** Per mover slot: livery colour (sRGB hex) and braking 0/1. */
  colours: [] as string[],
  braking: [] as number[],
};

/** Lamp heads the rear glass catches (the pixel pass's CAR_STREET_LAMPS). */
const GLASS_LAMPS = 8;
/** A street lamp's intensity (cd) at which its head reads full in the glass (world.ts LAMP_LENS: level 1 at 620 cd). */
const GLASS_LAMP_FULL = 620;

/**
 * The rear glass's lamp heads (Codex review 1 #19: the real picture fed none, so the glass never caught a lamp): the
 * world's nearby-lamp selection (`lamps`, realFrame's, nearest first) at the real rig's lamp intensity (cd), as the
 * pixel pass's ground emitters (heads only, level intensity / GROUND_EMITTER_NOMINAL = cd / 620). Returns the count.
 */
export function glassLampHeads(lamps: readonly RealEmitter[], candela: number, out: GroundEmitter[]): number {
  const level = Number.isFinite(candela) ? Math.max(0, candela) / GLASS_LAMP_FULL : 0;
  let count = 0;
  for (const lamp of lamps) {
    if (count >= GLASS_LAMPS || !(level > 0)) break;
    const head = out[count] ??= { position: new THREE.Vector3(), groundY: 0, color: new THREE.Color(), intensity: 0, width: 1.2, head: true, maxCells: 0 };
    head.position.copy(lamp.position); head.groundY = lamp.position.y; head.color.copy(lamp.color);
    head.intensity = GROUND_EMITTER_NOMINAL * level;
    count++;
  }
  return count;
}

/** What the pipeline composites, valid after `render` until the next call (car-contract.ts plus the layer's extras). */
export interface CarLayerOutput extends CarLayerOutputContract {
  readonly grid: CarLayerGrid;
  readonly color: THREE.Texture;
  readonly radiance: THREE.Texture;
  readonly depth: THREE.Texture;
  /** Output size the layer was drawn for (the composite's frame). */
  readonly width: number;
  readonly height: number;
}

export interface CarLayer extends CarLayerContract {
  /** The cars (one group each, in mover-slot order). */
  setMovers(objects: readonly THREE.Object3D[]): void;
  /** Further pixel-art inhabitants drawn with the cars (besides the scene's objects tagged `userData.pixelInhabitant`). */
  setExtras(objects: readonly THREE.Object3D[]): void;
  /**
   * Hides the layer's objects for the world pass (the cars, and the pixel-art inhabitants: objects tagged
   * `userData.pixelInhabitant`, found in the scene by the layer's render); returns the restore. `reflections`: this
   * frame's effective reflection strength (the pipeline's: 0 when its trace does not run); omitted, the configured one.
   */
  hideForWorld(reflections?: number): () => void;
  /** Draws the layer for an output of width x height pixels from `camera` (unjittered). */
  render(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, time: number): CarLayerOutput;
  prepare(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, time: number): Promise<void>;
  resetHistory(): void;
  /** The private pixel-art pass (inspection and A/B captures). */
  readonly pass: PixelArtPass;
  dispose(): void;
}

/**
 * Round 26 (critique 2 F3): how far an instanced inhabitant reaches from its instance's origin (m, before the instance's
 * scale): a sphere of `radius` about the point `up` above it. The street people's quads (period-city/people.ts) are
 * sized in their vertex shader: SPRITE_CELL.height / SPRITE_PIXELS_PER_METRE x the figure's scale (at most 1.05) tall
 * (2.2 m), up to 1.33 times that wide (a profile bicycle), swaying .08 of their height, standing on the origin.
 */
export const INHABITANT_REACH = { up: 1.2, radius: 2.1 } as const;

/**
 * Critique 2 D: the rain beads' shares of the body's upper cells and of the rear glass's (the export's layerBeads.xy):
 * `rainBeads` and `rainBeadsGlass` x the rain x night (none by day: the lamps they catch are off). Pure.
 */
export function layerBeadShares(rain: number, night: number, options: Pick<CarsOptions, 'rainBeads' | 'rainBeadsGlass'> = carsOptions): [number, number] {
  const clamp01 = (v: number) => Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
  const n = clamp01(night), t = Math.min(1, Math.max(0, (n - .5) / .5)), wet = clamp01(rain) * t * t * (3 - 2 * t);
  return [Math.max(0, options.rainBeads) * wet, Math.max(0, options.rainBeadsGlass) * wet];
}



/**
 * The pixel picture's car stages on a cars-only view, with the world's stages off and a neutral grade: the pipeline's
 * one tone map and grade finish the frame, the cars included.
 */
export const LAYER_PIXEL_OPTIONS: Partial<PixelArtOptions> = {
  // World stages off: surfaces and wet ground, temporal hold, GI, aerial haze, framing, accumulation, world linework.
  surfaceField: 0, wetGround: 0, litFlecks: 0, oilHazards: 0, temporal: 0, giBounce: 0, aerial: 0, nightAerial: 0,
  framing: 0, framingDusk: 0, framingDay: 0, temporalAccumulate: 0, lines: 0, glow: 0, cleanup: 0, foliage: 0,
  // A neutral grade: no pixel-picture drives (the real pipeline grades the whole frame once).
  dayExposure: 1, exposure: 1, chroma: 1, nightChroma: 1, contrast: 0, nightContrast: 0, contrastLight: 0, nightContrastLight: 0,
  shadowStrength: 0, highlightStrength: 0, floor: 0, nightFloor: 0, darkChromaCompression: 0, nightDarkChromaCompression: 0,
  lightChromaCompression: 0, nightLightChromaCompression: 0, plumStrength: 0, groundLift: 0, nightFoliageOlive: 0,
  // The lamps' red bloom on the cells around them is the pipeline's (optical bloom on real radiance).
  carLampHalo: 0,
  // The nearby lamps (glassLampHeads) light the rear glass's catches, and (critique 2 D) a modest warm edge on the upper
  // surfaces: at .6 the cream roof warms by about 7 levels and its bands stay flat (the pixel picture's candidate 2.4).
  carRimLamp: .6, carRimCabin: 1,
  // Critique 2 D: darker rear glass, nearly neutral (the target's reads near black, (37, 30, 40), with a few sharp
  // catches; the pixel picture's .1 / .6 / .04 gave an indigo (37, 40, 82) at tokyo:0:0.95, these (39, 38, 56)). Only
  // the cabin's darker cells (carGlassMax .2): at the pixel picture's .32 the darker remap also took the rear glass's
  // SORA banner, emblem and all, to a murky grey; at .2 it keeps its own colours as on the target.
  carGlassFloor: .03, carGlassKeep: .4, carGlassChroma: .01, carGlassMax: .2,
  // Round 27: plates too small for the full lettering (the chunkier cells) still carry their serial in 3 x 5 figures.
  carPlateSerial: 2,
  // Round 27: the plate box from the rear plate alone (the procedural fleet's front and rear plates spanned the car).
  carRearPlate: 1,
  sceneSamples: 4,
};

/** Round 27 (CARS): the real picture's tyre shadow draws its geometry's coarsest detail level; the full range after. */
export function coarseTyreShadow(mesh: THREE.Mesh): void {
  const before = mesh.onBeforeShadow, after = mesh.onAfterShadow;
  mesh.onBeforeShadow = function (renderer, object, camera, shadowCamera, geometry, material, group) {
    before.call(this, renderer, object, camera, shadowCamera, geometry, material, group);
    const levels = detailLevels(geometry);
    if (!isRealPicture() || !levels || levels.length < 2) return;
    const coarse = levels[levels.length - 1]!;
    geometry.drawRange.start = coarse.start; geometry.drawRange.count = coarse.count;
  };
  mesh.onAfterShadow = function (renderer, object, camera, shadowCamera, geometry, material, group) {
    const full = detailLevels(geometry)?.[0];
    if (full && isRealPicture()) { geometry.drawRange.start = full.start; geometry.drawRange.count = full.count; }
    after.call(this, renderer, object, camera, shadowCamera, geometry, material, group);
  };
}

/**
 * Round 27 (cars.coverSingle, third pass): a two-sided transparent lamp cover draws in one pass in the real picture (three
 * draws such a material twice, back faces then front, each with its program's setup: the car layer's draw count). Set
 * per draw, so the other pictures keep their two passes.
 */
const coversHooked = new WeakSet<THREE.Mesh>();
export function singlePassCover(mesh: THREE.Mesh): void {
  const material = mesh.material as THREE.Material;
  if (coversHooked.has(mesh) || Array.isArray(mesh.material) || !material || !material.transparent || material.side !== THREE.DoubleSide
    || !/LampCover/.test(material.name)) return;
  coversHooked.add(mesh);
  const before = mesh.onBeforeRender;
  mesh.onBeforeRender = function (renderer, scene, camera, geometry, drawn, group) {
    before.call(this, renderer, scene, camera, geometry, drawn, group);
    drawn.forceSinglePass = isRealPicture() && carsOptions.coverSingle > 0;
  };
}

/** GLSL for the export stage: the finished cell back to scene-linear HDR, lamps given real radiance (exported for tests). */
/**
 * Round 27: one rain bead on the car's surface at this point (car-local metres, the view ray in the car's frame, the
 * cell's size in metres, the bead share, the lattice's base size). The lattice no longer jumps an octave at once as the
 * car's distance changes (every bead popped): the two octaves about the cell's size share the beads by how far between
 * them it lies, each bead with its own threshold, each octave hashed by its own level, so as a car draws away its beads
 * hand over one at a time and the count holds at the share.
 */
export const LAYER_BEAD_GLSL = /* glsl */ `
bool layerBeadHit(vec3 local, vec3 ray, float size, float share, float beadSize) {
  float octave = log2(max(2. * size / beadSize, 1.)), within = fract(octave);
  bool hit = false;
  for (int k = 0; k < 2; k++) {
    float level = floor(octave) + float(k), bead = beadSize * exp2(level);
    float weight = k == 0 ? 1. - within : within;
    vec3 q = floor(local / bead) + vec3(17., 31., 7.) * level;
    float lit = fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    vec3 point = (floor(local / bead) + .25 + .5 * fract(sin(q.yzx * vec3(39.35, 27.17, 91.73) + q.zxy) * 43758.5453)) * bead;
    vec3 d = local - point;
    d -= ray * dot(d, ray);
    hit = hit || (lit < share * weight * (bead / size) * (bead / size) && dot(d, d) < .25 * size * size);
  }
  return hit;
}
`;

/** Round 27: the export's layerGain (mirrored for tests): a body measured at light `level` raised toward the floor by day. */
export function bodyFloorGain(level: number, night: number, options: Pick<CarsOptions, 'bodyFloor' | 'bodyFloorMax'> = carsOptions): number {
  const day = 1 - THREE.MathUtils.clamp(Number.isFinite(night) ? night : 0, 0, 1);
  if (!(options.bodyFloor > 0) || !(level >= 0)) return 1;
  return 1 + (THREE.MathUtils.clamp(options.bodyFloor / Math.max(level, 1e-3), 1, Math.max(1, options.bodyFloorMax)) - 1) * day;
}
/**
 * Round 27: the export's lens hold (cars.lensHold, mirrored for tests): a washed lens cell's display colour by day. A
 * braking car's lens is left (`braking` 1): its lit bulb's warm-white core is the lamp, not the key's wash.
 */
export function lensHeld(display: readonly [number, number, number], hold: number, braking = 0): [number, number, number] {
  const [r0, g, b] = display, r = Math.max(r0, .01), s = THREE.MathUtils.smoothstep;
  const amber = (1 - s(b / r, .12, .2)) * s(g / r, .42, .5) * (1 - s(g / r, .75, .85));
  const lens = s(r0 - b, .12, .3) * (1 - s(g / r, .9, .97)) * (1 - amber) * hold * (1 - THREE.MathUtils.clamp(braking, 0, 1));
  return [r0, g + (Math.min(g, r0 * .2) - g) * lens, b + (Math.min(b, r0 * .16) - b) * lens];
}
/**
 * Round 27: the export's cabin test (layerFeature, mirrored for tests) on a grid of features (`at(x, y)`: -1 off the car,
 * else its feature; y up) for a dark painted cell at (x, y): glass within 12 cells left, right and above.
 */
export function cabinThroughGlass(at: (x: number, y: number) => number, x: number, y: number): boolean {
  const find = (dx: number, dy: number) => {
    for (let i = 1; i <= 12; i++) {
      const f = at(x + dx * i, y + dy * i);
      if (f < 0) return false;
      if (f === 3) return true;
    }
    return false;
  };
  return find(0, 1) && find(-1, 0) && find(1, 0);
}
/** Round 27 (review 6): the least cosine between a speck's normal and its neighbours' mean for the despeckle to take it. */
export const DESPECKLE_NORMAL = .98;
/** A despeckle neighbour: its luminance, whether it is its car's unmarked plain paint like the cell's, and its normal. */
export interface SpeckNeighbour { readonly lum: number; readonly paint: boolean; readonly normal: readonly [number, number, number] }
/**
 * Round 27: the export's despeckle (layerDespeckled, mirrored for tests): the index of the neighbour whose colour a cell
 * of luminance `lum` and normal `normal` takes, or -1 when it is left.
 */
export function despeckled(lum: number, normal: readonly [number, number, number], neighbours: readonly SpeckNeighbour[]): number {
  if (neighbours.length !== 8 || neighbours.some(n => !n.paint)) return -1;
  const around = [0, 0, 0];
  for (const n of neighbours) for (let i = 0; i < 3; i++) around[i]! += n.normal[i]!;
  const length = (v: readonly number[]) => Math.hypot(v[0]!, v[1]!, v[2]!);
  if (length(normal) < .5 || length(around) < .5) return -1;
  if ((normal[0] * around[0]! + normal[1] * around[1]! + normal[2] * around[2]!) / (length(normal) * length(around)) < DESPECKLE_NORMAL) return -1;
  let best = -1, bestGap = Infinity, up = 0, down = 0;
  for (const [i, n] of neighbours.entries()) {
    if (n.lum > lum * 1.18 + .015) up++;
    else if (n.lum < lum / 1.18 - .015) down++;
    else continue;
    if (Math.abs(n.lum - lum) < bestGap) { bestGap = Math.abs(n.lum - lum); best = i; }
  }
  return up === 8 || down === 8 ? best : -1;
}
/** Round 27: the street lamps' warm catch on a dark paint's line (cars.darkLine), relative to its level. */
export const DARK_LINE_TINT = [1, .84, .6] as const;
/** Round 27: the cool grey the rear screen's day sky takes (times the haze's luminance). */
export const GLASS_SKY_TINT = [.84, .94, 1.1] as const;
/** Round 27: a livery's linear luminance (the light level's reference: a white body reflects most, a red one little). */
const albedoColour = new THREE.Color();
export function liveryAlbedo(hex: string): number {
  albedoColour.set(hex);
  return Math.max(.02, .2126 * albedoColour.r + .7152 * albedoColour.g + .0722 * albedoColour.b);
}

/**
 * Round 27: where a car's light level is read: points on its body box in the box's own terms (x across, y up, z along),
 * two bands round its sides at door height, so they ride with the car (a grid fixed on the screen found three or four
 * body cells on the red car and stepped its gain as one came and went).
 */
export const LEVEL_POINTS: readonly (readonly [number, number, number])[] = [.42, .58].flatMap(y => [
  ...[.15, .38, .62, .85].flatMap(x => [[x, y, 0], [x, y, 1]] as [number, number, number][]),
  ...[.15, .38, .62, .85].flatMap(z => [[0, y, z], [1, y, z]] as [number, number, number][]),
]);

export const EXPORT_FRAGMENT = REAL_GRADE_GLSL + LAYER_BEAD_GLSL + /* glsl */ `
uniform float layerExposure;
uniform vec2 layerGrade;         // the pipeline's grade before its tone map: contrast, saturation (1, 1 none)
uniform int layerTone;           // the tone map the cells were finished under: 0 Neutral, 1 ACES, 2 AgX (three's curves)
uniform vec4 layerLamp;          // x tail radiance, y brake radiance (both at this hour, lampRadiance), z bulb gain, w gain
uniform vec4 layerBraking[${MAX_MOVERS / 4}];    // per mover slot: braking 0/1
uniform vec4 layerPale[${MAX_MOVERS / 4}];       // per mover slot: how pale its livery is (paleLivery: the body tone's share)
uniform vec4 layerWarm[${MAX_MOVERS / 4}];       // per mover slot: how warm its paint is (warmLivery: the tone's tint's share)
uniform vec4 layerDeep[${MAX_MOVERS / 4}];       // round 27, per mover slot: how deep and coloured its paint is (deepLivery)
uniform float layerDeepLift;     // round 27: a deep paint's body lift at this hour (cars.deepLift faded in at night)
uniform vec4 layerCarDepth[${MAX_MOVERS / 4}];   // per mover slot: the view depth of the car's box centre (m; 0 unknown)
uniform float layerLampReflect;  // the lamps' radiance for the reflections over the lens's finished radiance
uniform float layerLampMirror;   // the lens cells as the trace mirrors them while the streak owns their light
uniform float layerLift;         // the cars' own light over the world's (cars.lift at this hour): car cells but the lamps'
uniform vec3 layerPartLift;      // x the plate background's, y the dark pane's factor on layerLift (1 none); z the lens's deepening
uniform vec3 layerPlateTint;     // round 27: the plate background's tint at night (cars.plateWarm; 1 none)
uniform vec3 layerPaneTint;      // round 27: the dark pane's tint at night (cars.paneWarm; 1 none)
uniform vec4 layerGlassSky;      // round 27: rgb the sky's radiance the rear screen mirrors by day, w its share (cars.glassSky x day)
uniform vec4 layerBody;          // x the painted body's factor on layerLift, yzw its tint (1 none)
uniform int layerGlassReach;
uniform float layerInhabitants;
uniform vec4 layerBeads;         // rain beads (night rain): x share of the body's upper cells, y of the glass's; z bead (m); w bulb lift
uniform float layerBeadLevel;    // the beads' display level (1: near white)
uniform mat4 layerToLocal[${MAX_MOVERS}];   // per mover slot: world to the car's own frame (the beads' lattice)
uniform sampler2D layerPoints;   // round 27, per mover slot (row): its LEVEL_POINTS on the art grid, two a texel (-1: none)
uniform vec4 layerAlbedo[${MAX_MOVERS / 4}];   // round 27, per mover slot: its livery's linear luminance
uniform vec4 layerFloor;         // round 27 (cars.bodyFloor): x the level held to, y the most it raises, z its share (day)
uniform float layerLevelExposure; // round 27: the exposure the light level is read under (the finish's)
uniform float layerDespeckle;    // round 27: 1 by day (cars.despeckle), 0 at night
uniform float layerLensHold;     // round 27: the lens's red hold by day (cars.lensHold x day)
uniform vec4 layerDarkLine;      // round 27: rgb the display level a dark paint's lamp line adds (cars.darkLine x night), w 1 on
uniform float layerParked;       // round 27 (third pass): 1 merges the parked cars' own layer (below) by depth
uniform float layerCabinGlass;   // round 27: 1 reads the cabin seen through a race car's rear screen as glass (layerFeature); 0 parked cars
uniform sampler2D layerParkedColour;
uniform sampler2D layerParkedRadiance;
uniform sampler2D layerParkedDepth;
layout(location = 0) out vec4 outColour;
layout(location = 1) out vec4 outRadiance;
layout(location = 2) out vec4 outDepth;
vec3 layerLinear(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(vec3(.04045), c)); }
/** Inverse of THREE.NeutralToneMapping: its highlight desaturation and peak compression undone, then its toe. */
vec3 neutralInverse(vec3 color) {
  color = min(color, vec3(.995));
  float newPeak = max(color.r, max(color.g, color.b));
  if (newPeak > .76) {
    float peak = .0576 / (1. - newPeak) + .52;
    float g = 1. - 1. / (.15 * (peak - newPeak) + 1.);
    color = (color - g * newPeak) / (1. - g) * (peak / newPeak);
  }
  float floorLevel = max(min(color.r, min(color.g, color.b)), 0.);
  color += floorLevel < .04 ? .4 * sqrt(floorLevel) - floorLevel : .04;
  return color;
}
/** Inverse of THREE.ACESFilmicToneMapping (before its exposure): the output matrix, the RRT+ODT fit's quadratic, the input matrix. */
vec3 acesInverse(vec3 color) {
  const mat3 inputMat = mat3(vec3(.59719, .07600, .02840), vec3(.35458, .90834, .13383), vec3(.04823, .01566, .83777));
  const mat3 outputMat = mat3(vec3(1.60475, -.10208, -.00327), vec3(-.53108, 1.10813, -.07276), vec3(-.07367, -.00605, 1.07602));
  vec3 y = clamp(inverse(outputMat) * min(color, vec3(.995)), 0., 1.);
  vec3 a = 1. - .983729 * y, b = .0245786 - .432951 * y, c = -(.000090537 + .238081 * y);
  vec3 v = (-b + sqrt(max(b * b - 4. * a * c, vec3(0.)))) / (2. * a);
  return inverse(inputMat) * v * .6;
}
vec3 agxContrast(vec3 x) {
  vec3 x2 = x * x, x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + .4298 * x2 + .1191 * x - .00232;
}
/** Inverse of THREE.AgXToneMapping (before its exposure): matrices, gamma, the contrast curve by bisection, log2 range. */
vec3 agxInverse(vec3 color) {
  const mat3 rec2020ToSrgb = mat3(vec3(1.6605, -.1246, -.0182), vec3(-.5876, 1.1329, -.1006), vec3(-.0728, -.0083, 1.1187));
  const mat3 srgbToRec2020 = mat3(vec3(.6274, .0691, .0164), vec3(.3293, .9195, .0880), vec3(.0433, .0113, .8956));
  const mat3 inset = mat3(vec3(.856627153315983, .137318972929847, .11189821299995), vec3(.0951212405381588, .761241990602591, .0767994186031903),
    vec3(.0482516061458583, .101439036467562, .811302368396859));
  const mat3 outset = mat3(vec3(1.1271005818144368, -.1413297634984383, -.14132976349843826), vec3(-.11060664309660323, 1.157823702216272, -.11060664309660294),
    vec3(-.016493938717834573, -.016493938717834257, 1.2519364065950405));
  vec3 c = inverse(outset) * pow(max(inverse(rec2020ToSrgb) * clamp(color, 0., .995), vec3(0.)), vec3(1. / 2.2));
  vec3 lo = vec3(0.), hi = vec3(1.);
  for (int i = 0; i < 16; i++) {
    vec3 mid = (lo + hi) * .5;
    vec3 below = vec3(lessThan(agxContrast(mid), c));
    lo = mix(lo, mid, below); hi = mix(mid, hi, below);
  }
  vec3 ev = (lo + hi) * .5 * (4.026069 + 12.47393) - 12.47393;
  return inverse(srgbToRec2020) * (inverse(inset) * exp2(ev));
}
/** A finished cell's display colour back to scene-linear radiance: the tone map, then the pipeline's grade, undone. */
vec3 layerRadiance(vec3 display) {
  vec3 color = layerLinear(clamp(display, 0., 1.));
  color = layerTone == 1 ? acesInverse(color) : layerTone == 2 ? agxInverse(color) : neutralInverse(color);
  return realGradeInverse(color, layerGrade.x, layerGrade.y) / layerExposure;
}
float layerBrake(int id) {
  int slot = clamp(id - 1, 0, ${MAX_MOVERS - 1});
  vec4 v = layerBraking[slot / 4];
  int k = slot - (slot / 4) * 4;
  return k == 0 ? v.x : k == 1 ? v.y : k == 2 ? v.z : v.w;
}
float layerPaleOf(int id) {
  int slot = clamp(id - 1, 0, ${MAX_MOVERS - 1});
  vec4 v = layerPale[slot / 4];
  int k = slot - (slot / 4) * 4;
  return k == 0 ? v.x : k == 1 ? v.y : k == 2 ? v.z : v.w;
}
float layerWarmOf(int id) {
  int slot = clamp(id - 1, 0, ${MAX_MOVERS - 1});
  vec4 v = layerWarm[slot / 4];
  int k = slot - (slot / 4) * 4;
  return k == 0 ? v.x : k == 1 ? v.y : k == 2 ? v.z : v.w;
}
float layerDeepOf(int id) {
  int slot = clamp(id - 1, 0, ${MAX_MOVERS - 1});
  vec4 v = layerDeep[slot / 4];
  int k = slot - (slot / 4) * 4;
  return k == 0 ? v.x : k == 1 ? v.y : k == 2 ? v.z : v.w;
}
float layerAlbedoOf(int id) {
  int slot = clamp(id - 1, 0, ${MAX_MOVERS - 1});
  vec4 v = layerAlbedo[slot / 4];
  int k = slot - (slot / 4) * 4;
  return k == 0 ? v.x : k == 1 ? v.y : k == 2 ? v.z : v.w;
}
/** Round 27: a white car's cream (relative to its luminance), which a pale body takes as the floor raises it. */
const vec3 LAYER_CREAM = vec3(1.04, 1., .9);
/** Round 27: the car's body gain by day (1 without one). */
/**
 * Round 27 (cars.bodyFloor): the car's body gain by day (1 without one). The cells under its LEVEL_POINTS, its own
 * unmarked painted cells only, each lit radiance x the exposure / the livery's luminance, capped at 2.5 (a sun glint
 * does not stand for the body); fewer than four such cells: none. Every cell of a car reads the same samples (cached),
 * so the gain is the car's own; read here, not in a pass of its own (an 8 x 1 pass of them cost 2-4 ms on the M1 Ultra:
 * a serial stall between the stages).
 */
float layerGain(int id) {
  if (id <= 0 || layerFloor.z <= 0.) return 1.;
  int slot = id - 1;
  vec4 a = layerAlbedo[slot / 4];
  int k = slot - (slot / 4) * 4;
  float albedo = k == 0 ? a.x : k == 1 ? a.y : k == 2 ? a.z : a.w;
  if (albedo <= 0.) return 1.;
  // In log terms, then again over the samples within 2.5 times of that: a white decal or stripe on a red car (eight
  // times its light) moving in and out of the samples stepped the whole car's gain from frame to frame.
  float logs[${LEVEL_POINTS.length}];
  float sum = 0., n = 0.;
  for (int i = 0; i < ${LEVEL_POINTS.length}; i++) {
    logs[i] = 99.;
    vec4 pair = texelFetch(layerPoints, ivec2(i / 2, slot), 0);
    vec2 at = i - (i / 2) * 2 == 0 ? pair.xy : pair.zw;
    if (at.x < 0.) continue;
    ivec2 c = ivec2(at);
    if (artCarId(c) != id || artCarKind(c) != 1 || artCarFeature(c) != 0 || texelFetch(marks, artClamp(c), 0).r > .5) continue;
    float level = dot(texelFetch(resolvedColor, artClamp(c), 0).rgb, vec3(.2126, .7152, .0722)) * layerLevelExposure / albedo;
    logs[i] = log(clamp(level, 1e-3, 2.5));
    sum += logs[i]; n += 1.;
  }
  if (n < 4.) return 1.;
  float centre = sum / n, kept = 0.;
  sum = 0.;
  for (int i = 0; i < ${LEVEL_POINTS.length}; i++) {
    if (abs(logs[i] - centre) > .92) continue;
    sum += logs[i]; kept += 1.;
  }
  float level = exp(kept > 0. ? sum / kept : centre);
  return mix(1., clamp(layerFloor.x / max(level, 1e-3), 1., layerFloor.y), layerFloor.z);
}
float layerLum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
/** Round 27: two painted cells of one paint (both near grey, or of one hue and saturation). */
bool layerSamePaint(vec3 a, vec3 b) {
  float pa = max(a.r, max(a.g, a.b)), pb = max(b.r, max(b.g, b.b));
  float sa = (pa - min(a.r, min(a.g, a.b))) / max(pa, .04), sb = (pb - min(b.r, min(b.g, b.b))) / max(pb, .04);
  if (abs(sa - sb) > .25) return false;
  if (sa < .15 && sb < .15) return true;
  vec3 ca = a - layerLum(a), cb = b - layerLum(b);
  return dot(ca, cb) > .85 * length(ca) * length(cb);
}
/**
 * Round 27 (cars.despeckle): a lone painted speck (a crown shadow's single sample) takes the nearest of its neighbours'
 * colours: all eight neighbours its car's unmarked paint, no feature, the same paint, every one across the light from it
 * (brighter or darker by a sixth), and its normal with theirs (DESPECKLE_NORMAL). A cell next to a feature, on a panel
 * line (two of its neighbours as dark), or at a change of normal (a door handle, a crease) is left (despeckled(),
 * mirrored for tests).
 */
vec3 layerDespeckled(ivec2 cell, int id, vec3 display) {
  float l = layerLum(display);
  int up = 0, down = 0;
  vec3 upBest = display, downBest = display, around = vec3(0.);
  float upGap = 1e9, downGap = 1e9;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    if (x == 0 && y == 0) continue;
    ivec2 c = artClamp(cell + ivec2(x, y));
    if (artCarId(c) != id || artCarKind(c) != 1 || artCarFeature(c) != 0) return display;
    vec4 m = texelFetch(marks, c, 0);
    if (m.r > .5 || m.g > .3 || m.b > .5) return display;
    vec3 d = texelFetch(image, c, 0).rgb;
    if (!layerSamePaint(d, display)) return display;
    around += texelFetch(normals, c, 0).xyz;
    float k = layerLum(d);
    if (k > l * 1.18 + .015) { up++; if (k - l < upGap) { upGap = k - l; upBest = d; } }
    else if (k < l / 1.18 - .015) { down++; if (l - k < downGap) { downGap = l - k; downBest = d; } }
  }
  vec3 own = texelFetch(normals, cell, 0).xyz;
  if (dot(own, own) < .25 || dot(around, around) < .25 || dot(normalize(own), normalize(around)) < ${DESPECKLE_NORMAL}) return display;
  if (up == 8) return upBest;
  if (down == 8) return downBest;
  return display;
}
float layerCarDepthOf(int id) {
  int slot = clamp(id - 1, 0, ${MAX_MOVERS - 1});
  vec4 v = layerCarDepth[slot / 4];
  int k = slot - (slot / 4) * 4;
  return k == 0 ? v.x : k == 1 ? v.y : k == 2 ? v.z : v.w;
}
/** Depth of the body around a glass cell (glazing writes no depth; the world behind it is hidden). */
float glassDepth(ivec2 cell, int id) {
  float best = 0.;
  ivec2 dirs[4] = ivec2[4](ivec2(0, 1), ivec2(0, -1), ivec2(1, 0), ivec2(-1, 0));
  for (int d = 0; d < 4; d++) {
    for (int i = 1; i <= 64; i++) {
      if (i > layerGlassReach) break;
      ivec2 c = cell + dirs[d] * i;
      if (c.x < 0 || c.y < 0 || c.x >= int(artSize.x) || c.y >= int(artSize.y)) break;
      if (artCarId(c) != id) break;
      vec4 data = texelFetch(resolvedData, c, 0);
      // Round 27: only the car's own surfaces (kind 1), never what another glass cell sees beyond the car.
      if (data.w < .5 && data.x > 0. && artCarKind(c) != 2) { best = best > 0. ? min(best, data.x) : data.x; break; }
    }
  }
  return best;
}
/**
 * Round 27: the car feature the export treats a cell as. A dark body cell with the car's cabin glass (feature 3) left,
 * right and above it within a few cells is the cabin seen through the rear screen (the seats, the headrests, the driver:
 * forward of the cabin box the mask reads), so it takes the glass's tone, sky and beads; by day it stood as a dark hole
 * in the screen's reflection, at night the pale body's lift lit it. A pillar between the side glass and the screen has
 * the roof above it, not glass: it stays the body (cabinThroughGlass, mirrored for tests).
 */
int layerFeature(ivec2 cell, int id, int kind, vec3 display) {
  int feature = artCarFeature(cell);
  if (feature != 0 || kind != 1 || layerCabinGlass < .5 || dot(display, vec3(.2126, .7152, .0722)) >= .25) return feature;
  bool above = false;
  for (int i = 1; i <= 12; i++) {
    ivec2 c = cell + ivec2(0, i);
    if (artCarId(c) != id) break;
    if (artCarFeature(c) == 3) { above = true; break; }
  }
  if (!above) return feature;
  bool left = false, right = false;
  for (int i = 1; i <= 12; i++) {
    ivec2 c = cell - ivec2(i, 0);
    if (artCarId(c) != id) break;
    if (artCarFeature(c) == 3) { left = true; break; }
  }
  if (!left) return feature;
  for (int i = 1; i <= 12; i++) {
    ivec2 c = cell + ivec2(i, 0);
    if (artCarId(c) != id) break;
    if (artCarFeature(c) == 3) { right = true; break; }
  }
  return right ? 3 : feature;
}
void layerMain() {
  ivec2 cell = artCell();
  int id = artCarId(cell);
  vec4 data = texelFetch(resolvedData, cell, 0);
  bool inhabitant = id == 0 && data.w < .5 && layerInhabitants > .5;
  if (id == 0 && !inhabitant) { outColour = vec4(0.); outRadiance = vec4(0.); outDepth = vec4(0.); return; }
  vec3 display = texelFetch(image, cell, 0).rgb;
  vec3 radiance = layerRadiance(display);
  vec3 lit = texelFetch(resolvedColor, cell, 0).rgb;
  int kind = id > 0 ? artCarKind(cell) : 0;
  if (id > 0 && kind == 1 && layerDespeckle > .5 && artCarFeature(cell) == 0 && layerFeature(cell, id, kind, display) == 0) {
    vec4 own = texelFetch(marks, cell, 0);
    if (own.r <= .5 && own.g <= .3 && own.b <= .5) { display = layerDespeckled(cell, id, display); radiance = layerRadiance(display); }
  }
  if (id > 0 && layerLensHold > 0. && artCarFeature(cell) == 1) {
    // Round 27 (cars.lensHold): by day the lens keeps its red where the key washed it toward orange-white; a braking
    // car's lit lens is left (its bulb's warm-white core is the lamp's).
    float r = max(display.r, .01);
    float amber = (1. - smoothstep(.12, .2, display.b / r)) * smoothstep(.42, .5, display.g / r) * (1. - smoothstep(.75, .85, display.g / r));
    float lens = smoothstep(.12, .3, display.r - display.b) * (1. - smoothstep(.9, .97, display.g / r)) * (1. - amber);
    display = mix(display, vec3(display.r, min(display.g, display.r * .2), min(display.b, display.r * .16)),
      lens * layerLensHold * (1. - clamp(layerBrake(id), 0., 1.)));
    radiance = layerRadiance(display);
  }
  // Round 27: a glass cell over what lies beyond the car (kind 2: a street figure, another car's far side) never takes
  // that depth: it is the glass's, the body's around it (a figure behind the rear screen pulled the glass back to the
  // figure, so a rail between them covered the car's window).
  float depth = data.w < .5 && kind != 2 ? data.x : 0.;
  if (id > 0 && depth <= 0.) depth = glassDepth(cell, id);
  // Codex review 3 #6: no opaque cell of its car within the search (the grid's edge, other cells between): the car's
  // own depth; with none known the cell stays empty. A covered cell without a depth drew over a rail in front of the
  // car while bloom, the reflections and the rain took the pixel for the world.
  if (id > 0 && depth <= 0.) depth = layerCarDepthOf(id);
  if (depth <= 0.) { outColour = vec4(0.); outRadiance = vec4(0.); outDepth = vec4(0.); return; }
  float bodyLift = 1.;
  bool behindGlass = false;
  if (id > 0 && kind == 1 && (artCarFeature(cell) == 0 || artCarFeature(cell) == 2)) {
    // Round 27 (cars.bodyFloor): the body's gain by day, in display terms (its square root) so the paint keeps its hue
    // and saturation and lands on its own colour; held under the white and faded out on the dark trim and the ink.
    float gain = layerGain(id);
    if (gain > 1.) {
      float peak = max(display.r, max(display.g, display.b));
      float raise = max(1., min(sqrt(gain), .97 / max(peak, .01)));
      float share = smoothstep(.06, .3, layerLum(display));
      // A pale body takes the cream of a white car as it is raised (the dusk sky's cast read lavender).
      float pale = 1. - smoothstep(.12, .3, (peak - min(display.r, min(display.g, display.b))) / max(peak, .04));
      display *= mix(1., raise, share);
      display = mix(display, layerLum(display) * LAYER_CREAM, pale * share * min(1., (raise - 1.) * 2.));
      radiance = layerRadiance(display);
    }
  }
  if (id > 0 && artCarFeature(cell) != 1) {
    vec3 lift = vec3(layerLift);
    int feature = layerFeature(cell, id, kind, display);
    if (feature == 0 && artCarKind(cell) == 1) {
      // A pale car's painted body at full night (cars.bodyLift, bodyWarm): its own light and warmth. A deep paint, and
      // a saturated cell on a pale car (the roof emblem's red, a lamp's warm catch), keep today's: lifted as far a red
      // turned salmon pink under the tone map, and the warmth took the emblem's red to orange. The warmth is a warm
      // paint's alone: a silver, sky blue or mint car takes the light and keeps its colour.
      float peak = max(display.r, max(display.g, display.b));
      float saturation = (peak - min(display.r, min(display.g, display.b))) / max(peak, .04);
      float pale = layerPaleOf(id) * (1. - smoothstep(.45, .7, saturation));
      bodyLift = mix(1., layerBody.x, pale);
      // Round 27: a deep coloured paint's own lift (cars.deepLift), its darker cells only and never the ink, so its hue
      // stays under the sodium lamps where the palette took it to black.
      float deep = layerDeepOf(id) * (1. - smoothstep(.15, .3, dot(display, vec3(.2126, .7152, .0722))))
        * step(texelFetch(marks, cell, 0).r, .5);
      bodyLift *= mix(1., layerDeepLift, deep);
      lift *= bodyLift * mix(vec3(1.), layerBody.yzw, pale * layerWarmOf(id));
    } else if (feature == 2 || feature == 3) {
      // Critique 3 D (cars.plateLift, paneLift): the plate's background and the rear glass's dark pane take their own
      // share of the lift; the lettering, the plate's border, the glass's catches (marked) and the club strip (the
      // glass's lighter cells) keep the body's. Round 27: each its own tint at night (plateWarm, paneWarm).
      vec4 marked = texelFetch(marks, cell, 0);
      bool drawn = marked.r > .5 || marked.g > .3 || marked.b > .5;
      if (!drawn && feature == 2) lift *= layerPartLift.x * layerPlateTint;
      else if (!drawn && feature == 3 && dot(display, vec3(.2126, .7152, .0722)) < .25) lift *= layerPartLift.y * layerPaneTint;
      // Round 27: all the cabin behind the rear screen, its inked shapes too, takes the screen's mirror of the sky; the
      // glass's own catches and glows do not.
      behindGlass = feature == 3 && marked.g <= .3 && marked.b <= .5;
    }
    radiance *= lift; lit *= lift;
  }
  if (behindGlass && layerGlassSky.w > 0. && id <= ${MAX_MOVERS}) {
    // Round 27: by day the rear screen mirrors the bright sky behind the camera over the dim cabin, by Fresnel at the
    // screen's own slope (its normal in the car's frame: up .935, back .354; asset-car.ts's club strip lies on it),
    // brighter where the mirrored ray climbs.
    vec3 n = normalize(transpose(mat3(layerToLocal[id - 1])) * vec3(0., .935, -.354));
    vec3 view = normalize(artWorldRay(vec2(cell) + .5));
    float facing = clamp(-dot(n, view), 0., 1.), fresnel = .04 + .96 * pow(1. - facing, 5.);
    vec3 mirrored = reflect(view, n);
    vec3 sky = layerGlassSky.rgb * mix(.45, 1., smoothstep(-.05, .45, mirrored.y));
    float share = min(fresnel * layerGlassSky.w, .85);
    radiance = mix(radiance, sky, share); lit = mix(lit, sky, share);
  }
  if (id > 0 && artCarFeature(cell) == 1 && layerLampReflect <= 0.) lit = radiance * layerLampMirror;
  else if (id > 0 && artCarFeature(cell) == 1) {
    // A lit rear lens: the finished cell's colour decides what it is (red lens, warm bulb, dark housing, pale insert).
    // The cell keeps the colour the finish drew (deep red under the frame's tone map; a hotter lens turns salmon), lifted
    // a little under braking; the reflections see the lamp as the light it is, as bright as the finish drew the lens
    // (lit tone #ec2427 full, the shade tone #a9141b about a third), bulbs hotter.
    float red = smoothstep(.3, .75, display.r) * smoothstep(1.8, 3.2, display.r / max(max(display.g, display.b), .04));
    float bulb = smoothstep(.8, .95, display.r) * smoothstep(.4, .6, display.g);
    float braking = layerBrake(id);
    float level = mix(layerLamp.x, max(layerLamp.x, layerLamp.y), braking) * layerLamp.w;
    radiance *= 1. + .5 * braking * max(red, bulb);
    vec3 lens = vec3(1., .045, .03) * level * pow(clamp(display.r / .925, 0., 1.2), 3.);
    vec3 hot = vec3(1., .42, .2) * level * layerLamp.z;
    lit = max(max(lit, radiance), max(lens * red, hot * bulb) * layerLampReflect);
  }
  if (id > 0 && artCarFeature(cell) == 1 && layerBeads.w > 0.) {
    // Critique 2 D: the bulb cells (the finish's warm centre and cream core) burn hotter than the lens round them.
    float bulbCell = smoothstep(.8, .95, display.r) * smoothstep(.4, .6, display.g);
    radiance *= 1. + layerBeads.w * bulbCell;
  }
  if (id > 0 && artCarFeature(cell) == 1 && layerPartLift.z > 0.) {
    // Critique 3 D (cars.lensDeep, x night): the lens's red cells round the bulbs a little deeper, the bulbs as they are.
    float lensRed = smoothstep(.3, .75, display.r) * smoothstep(1.8, 3.2, display.r / max(max(display.g, display.b), .04));
    float bulbCell = smoothstep(.8, .95, display.r) * smoothstep(.4, .6, display.g);
    radiance *= 1. - layerPartLift.z * lensRed * (1. - bulbCell);
  }
  if (id > 0 && (layerBeads.x > 0. || layerBeads.y > 0.)) {
    // Critique 2 D: rain beads catching the lamps on the roof, the boot and the rear glass at night in the rain, single
    // cells that ride with the car: a car-local lattice of boxes (layerBeads.z metres, an octave coarser while a box
    // spans under two cells), each lit box one point, drawn by the one cell whose ray passes within half a cell of it
    // (a bead never grows into a blob). The share is the cells': a box holds (box / cell)^2 of them. The layer runs no
    // surface stage (its anchors are unset): the position comes from the cell's depth and the car's own world-to-local.
    // The approved parts stay as drawn: no bead on a marked cell (ink, the roof emblem, the glass's own catches and
    // rain, glows) nor on the glass's lighter cells (the club strip and its emblem; the beads sit on the dark pane).
    int feature = layerFeature(cell, id, kind, display);
    vec3 n = texelFetch(normals, cell, 0).xyz;
    vec4 marked = texelFetch(marks, cell, 0);
    bool drawn = marked.r > .5 || marked.g > .3 || marked.b > .5;
    float share = drawn ? 0. : feature == 3 ? (dot(display, vec3(.2126, .7152, .0722)) < .25 ? layerBeads.y : 0.)
      : feature == 0 && n.y > .55 ? layerBeads.x : 0.;
    if (share > 0. && depth > 0. && id <= 8) {
      float size = artCellWorldSize(depth);
      mat4 toLocal = layerToLocal[id - 1];
      vec3 local = (toLocal * vec4(artWorldPosition(vec2(cell) + .5, depth), 1.)).xyz;
      vec3 ray = normalize(mat3(toLocal) * artWorldRay(vec2(cell) + .5));
      bool hit = layerBeadHit(local, ray, size, share, layerBeads.z);
      if (hit) radiance = max(radiance, layerRadiance(layerBeadLevel * (feature == 3 ? vec3(.92, .94, 1.) : vec3(.98, .95, .88))) * bodyLift);
    }
  }
  if (id > 0 && kind == 1 && layerDarkLine.w > 0.) {
    // Round 27 (cars.darkLine): a dark paint at night catches the street lamps in one stepped line of cells where its
    // body turns up toward them. Its own unmarked painted cells only (the top contour already has linework's lit rim);
    // the paint around them is left as it is.
    float dark = 1. - smoothstep(.04, .1, layerAlbedoOf(id));
    vec4 marked = texelFetch(marks, cell, 0);
    if (dark > 0. && layerFeature(cell, id, kind, display) == 0 && marked.r <= .5 && marked.g <= .3 && marked.b <= .5) {
      // Where the body turns from its sides up to its top (its normal passes 45 degrees up between this cell and the
      // one below): a one-cell contour along the shoulder and the boot lid's edge; and the roof's edge over the screen.
      vec3 n = texelFetch(normals, cell, 0).xyz;
      ivec2 below = artClamp(cell - ivec2(0, 1));
      bool ownBelow = artCarId(below) == id;
      float edge = ownBelow && artCarKind(below) == 1 && n.y >= .45 && texelFetch(normals, below, 0).y < .45 ? 1.
        : ownBelow && artCarKind(below) == 2 ? 1. : 0.;
      edge *= smoothstep(.1, .4, n.y) * dark;
      if (edge > 0.) radiance = max(radiance, layerRadiance(min(display + layerDarkLine.rgb * edge, vec3(1.))));
    }
  }
  outColour = vec4(radiance, 1.);
  outRadiance = vec4(lit, 1.);
  outDepth = vec4(depth, float(id), float(kind), 1.);
}
void main() {
  layerMain();
  if (layerParked < .5) return;
  // Round 27 (third pass): the parked cars' cell where it is nearer than this layer's (their ids follow the race's).
  ivec2 cell = artCell();
  vec4 parked = texelFetch(layerParkedDepth, cell, 0);
  if (parked.x > 0. && (outDepth.x <= 0. || parked.x < outDepth.x)) {
    outColour = texelFetch(layerParkedColour, cell, 0);
    outRadiance = texelFetch(layerParkedRadiance, cell, 0);
    outDepth = vec4(parked.x, parked.y + ${MAX_MOVERS}., parked.zw);
  }
}`;

/**
 * The layer's scene plan: the scene's lights and inhabitants (objects tagged `userData.pixelInhabitant`), and (for
 * `ownScene` 0) every object but the layer's own and the lights to hide, descending only into groups that hold a
 * light or a kept object. Round 27 (FRAME): `found` gives the lights and inhabitants from the real pass's scene census
 * (scene-census.ts `censusOf`) instead of a walk of the whole scene (2-3.4 ms at each of a drive's chunk streams).
 */
export function hidePlan(scene: THREE.Scene, movers: readonly THREE.Object3D[], withInhabitants: boolean,
  found?: { readonly allLights: readonly THREE.Object3D[]; readonly inhabitants: readonly THREE.Object3D[] } | null):
  { hide: THREE.Object3D[]; inhabitants: THREE.Object3D[]; lights: THREE.Object3D[] } {
  const lights: THREE.Object3D[] = found ? [...found.allLights] : [], inhabitants: THREE.Object3D[] = found ? [...found.inhabitants] : [];
  if (!found) scene.traverse(object => {
    if ((object as THREE.Light).isLight) lights.push(object);
    else if (object.userData.pixelInhabitant === true) inhabitants.push(object);
  });
  const keep = new Set([...movers, ...(withInhabitants ? inhabitants : [])]);
  const marked = new Set<THREE.Object3D>();
  const mark = (object: THREE.Object3D | null) => {
    for (let o = object; o && o !== scene && !marked.has(o); o = o.parent) marked.add(o);
  };
  for (const light of lights) mark(light.parent);
  for (const object of keep) mark(object.parent);
  const hide: THREE.Object3D[] = [];
  const visit = (parent: THREE.Object3D) => {
    for (const child of parent.children) {
      if (keep.has(child) || (child as THREE.Light).isLight) continue;
      if (marked.has(child)) visit(child);
      else hide.push(child);
    }
  };
  visit(scene);
  return { hide, inhabitants, lights };
}

/** What a plan was made under: the scene, its child count, the period city's attachment count, the people switch. */
export interface PlanKey { scene: THREE.Scene | null; children: number; attachments: number; inhabitants: number }

/**
 * True while a plan made under `planned` still holds `now`. Codex review 1 #5: the period city attaches a streamed chunk
 * beneath its group (kept for its street people), the scene's own child count unchanged, so a plan re-read on that count
 * alone drew the new buildings as pixel art; CITY's count of the city's attachments (period-city/attachments.ts) moves
 * with every chunk attached or detached. Critique 2 F3: no re-read on a timer (the every-30-frames traverse showed as
 * p95 spikes); new movers or builds re-plan through `setMovers`.
 */
export function planCurrent(planned: PlanKey, now: PlanKey): boolean {
  return planned.scene === now.scene && planned.children === now.children && planned.attachments === now.attachments
    && planned.inhabitants === now.inhabitants;
}

/** True when `object` and every ancestor up to `scene` is visible (false when it hangs outside the scene). */
function shownIn(object: THREE.Object3D, scene: THREE.Scene, skip: ReadonlySet<THREE.Object3D>): boolean {
  for (let o: THREE.Object3D | null = object; o; o = o.parent) {
    if (!o.visible || skip.has(o)) return false;
    if (o === scene) return true;
  }
  return false;
}

export function createCarLayer(renderer: THREE.WebGLRenderer): CarLayer {
  const options = carsOptions;
  let current: CarLayerGrid | null = null;
  const tiles = new LayerTiles();
  let drawsTiles = false;
  const gridFor = (width: number, height: number) => {
    const next = carLayerGrid(width, height, options.gridRows, options.supersample);
    return current && sameLayerGrid(current, next) ? current : (current = next);
  };
  const pass = createPixelArtPass(renderer, { grid: gridFor, cells: () => drawsTiles ? tiles : null });
  pass.configure({ ...LAYER_PIXEL_OPTIONS, toneMapping: 'neutral' });
  let msaa = LAYER_PIXEL_OPTIONS.sceneSamples!;

  const output = artTarget(THREE.HalfFloatType, 'SORA real car layer', 3);
  // Round 27: each slot's LEVEL_POINTS on the art grid (a row a slot, two points a texel), written each frame.
  const levelPointData = new Float32Array(MAX_MOVERS * LEVEL_POINTS.length * 2).fill(-1);
  const levelPoints = new THREE.DataTexture(levelPointData, LEVEL_POINTS.length / 2, MAX_MOVERS, THREE.RGBAFormat, THREE.FloatType);
  levelPoints.name = 'SORA real car layer light points';
  levelPoints.minFilter = levelPoints.magFilter = THREE.NearestFilter; levelPoints.generateMipmaps = false;
  levelPoints.needsUpdate = true;
  const exportUniforms = {
    layerExposure: { value: 1 }, layerGrade: { value: new THREE.Vector2(1, 1) }, layerTone: { value: 0 }, layerLampReflect: { value: 1 },
    layerLift: { value: 1 }, layerLampMirror: { value: .25 }, layerPartLift: { value: new THREE.Vector3(1, 1, 0) },
    layerPlateTint: { value: new THREE.Vector3(1, 1, 1) }, layerPaneTint: { value: new THREE.Vector3(1, 1, 1) },
    layerGlassSky: { value: new THREE.Vector4() },
    layerPoints: { value: levelPoints },
    layerAlbedo: { value: slotVectors() }, layerFloor: { value: new THREE.Vector4() }, layerLevelExposure: { value: 1 }, layerDespeckle: { value: 0 }, layerLensHold: { value: 0 }, layerDarkLine: { value: new THREE.Vector4() },
    layerBody: { value: new THREE.Vector4(1, 1, 1, 1) },
    layerLamp: { value: new THREE.Vector4(6, 22, 2.2, 1) },
    layerBraking: { value: slotVectors() },
    layerPale: { value: slotVectors() },
    layerWarm: { value: slotVectors() },
    layerDeep: { value: slotVectors() }, layerDeepLift: { value: 1 },
    layerCarDepth: { value: slotVectors() },
    layerGlassReach: { value: 40 },
    layerInhabitants: { value: 1 },
    layerBeads: { value: new THREE.Vector4() },
    layerBeadLevel: { value: 1 },
    layerToLocal: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Matrix4()) },
    layerParked: { value: 0 }, layerCabinGlass: { value: 1 }, layerParkedColour: { value: null as THREE.Texture | null },
    layerParkedRadiance: { value: null as THREE.Texture | null }, layerParkedDepth: { value: null as THREE.Texture | null },
  };
  let exportMaterial: THREE.RawShaderMaterial | null = null;
  const exportStage: PixelArtStage = {
    name: 'carExport', enabled: true,
    setSize(grid) { output.setSize(grid.artWidth, grid.artHeight); },
    render(frame: PixelArtFrame) {
      // Round 27: each car's light level on its own cells first (cars.bodyFloor), then the export reads it.
      exportMaterial ??= stageMaterial('SORA real car layer export', frame.uniforms, EXPORT_FRAGMENT, exportUniforms);
      frame.draw(exportMaterial, output);
    },
    dispose() { exportMaterial?.dispose(); levelPoints.dispose(); },
  };
  pass.insertStage(exportStage, pass.stageNames().at(-1)!);

  /*
   * Round 27 (third pass): the parked cars' own pass. The race's eight mover slots fill the car programs' uniform room
   * (15 vectors a slot in the car lines; WebGL 2 guarantees 224), so the parked cars (parked-cars.ts) draw in a second
   * instance of the same pass with slots of their own, and no race car ever gives one up. Same programs (three shares a
   * program by its source), same grid and camera, the same options; no lamps, streaks or inhabitants. Its export writes
   * the parked cars' cells to `parkedOutput`; the race export (drawn after it) takes a parked cell where it is nearer.
   */
  const parkedTiles = new LayerTiles();
  let parkedDrawsTiles = false, parkedQuiet = 3;
  const parkedPass = createPixelArtPass(renderer, { grid: gridFor, cells: () => parkedDrawsTiles ? parkedTiles : null });
  parkedPass.configure({ ...LAYER_PIXEL_OPTIONS, toneMapping: 'neutral' });
  const parkedOutput = artTarget(THREE.HalfFloatType, 'SORA real parked car layer', 3);
  exportUniforms.layerParkedColour.value = parkedOutput.textures[0]!;
  exportUniforms.layerParkedRadiance.value = parkedOutput.textures[1]!;
  exportUniforms.layerParkedDepth.value = parkedOutput.textures[2]!;
  const parkedPointData = new Float32Array(MAX_MOVERS * LEVEL_POINTS.length * 2).fill(-1);
  const parkedPoints = new THREE.DataTexture(parkedPointData, LEVEL_POINTS.length / 2, MAX_MOVERS, THREE.RGBAFormat, THREE.FloatType);
  parkedPoints.name = 'SORA real parked car layer light points';
  parkedPoints.minFilter = parkedPoints.magFilter = THREE.NearestFilter; parkedPoints.generateMipmaps = false;
  parkedPoints.needsUpdate = true;
  // The parked export never merges: its merge samplers read an empty texel (never its own target).
  const noParked = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  noParked.minFilter = noParked.magFilter = THREE.NearestFilter; noParked.generateMipmaps = false; noParked.needsUpdate = true;
  // The hour's values are the race export's own uniforms; the slots' are its own.
  const parkedUniforms: typeof exportUniforms = {
    ...exportUniforms,
    layerPoints: { value: parkedPoints }, layerAlbedo: { value: slotVectors() }, layerBraking: { value: slotVectors() },
    layerPale: { value: slotVectors() }, layerWarm: { value: slotVectors() }, layerDeep: { value: slotVectors() },
    layerCarDepth: { value: slotVectors() }, layerInhabitants: { value: 0 },
    layerToLocal: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Matrix4()) },
    // A van's or a wagon's dark panel between its side windows is body, not a cabin seen through glass.
    layerParked: { value: 0 }, layerCabinGlass: { value: 0 }, layerParkedColour: { value: noParked }, layerParkedRadiance: { value: noParked }, layerParkedDepth: { value: noParked },
  };
  let parkedExportMaterial: THREE.RawShaderMaterial | null = null;
  parkedPass.insertStage({
    name: 'carExport', enabled: true,
    setSize(grid) { parkedOutput.setSize(grid.artWidth, grid.artHeight); },
    render(frame: PixelArtFrame) {
      parkedExportMaterial ??= stageMaterial('SORA real parked car layer export', frame.uniforms, EXPORT_FRAGMENT, parkedUniforms);
      frame.draw(parkedExportMaterial, parkedOutput);
    },
    dispose() { parkedExportMaterial?.dispose(); parkedPoints.dispose(); noParked.dispose(); },
  }, parkedPass.stageNames().at(-1)!);

  // The contact shadows live in the world pass (added to the scene on the first render, placed by hideForWorld).
  const shadows = new CarContactShadows(MAX_MOVERS + PARKED_SLOTS);
  shadows.mesh.visible = false;
  let shadowScene: THREE.Scene | null = null;
  const attachShadows = (scene: THREE.Scene | null) => {
    if (!scene || shadowScene === scene) return;
    shadowScene?.remove(shadows.mesh); scene.add(shadows.mesh); shadowScene = scene;
  };
  let movers: THREE.Object3D[] = [];
  const shadowCars: THREE.Object3D[] = [];
  /**
   * Round 27 (third pass): the parked cars (parked-cars.ts) in the parked pass's slots, slot k the registry's k (`vacant`
   * where it is empty: never visible, never in a scene); re-joined when the registry's version moves.
   */
  const vacant = new THREE.Object3D();
  vacant.visible = false;
  const parkedMovers: THREE.Object3D[] = new Array(PARKED_SLOTS).fill(vacant);
  let parkedVersion = -1;
  function joinParked() {
    parkedVersion = parkedCars.version;
    for (let k = 0; k < PARKED_SLOTS; k++) {
      const object = parkedCars.objects[k];
      parkedMovers[k] = object ?? vacant;
      if (object) slotColour(parkedSlots, k, parkedCars.colours[k] ?? '#808080');
    }
    parkedPass.setMovers(parkedMovers);
    readParts(); readBoxes();
  }
  interface SlotOwner { readonly pass: PixelArtPass; readonly uniforms: typeof exportUniforms; readonly colours: (string | null)[] }
  const raceSlots: SlotOwner = { pass, uniforms: exportUniforms, colours: [] };
  const parkedSlots: SlotOwner = { pass: parkedPass, uniforms: parkedUniforms, colours: [] };
  /** The slot's livery: the car stages' ramp and the export's pale, warm and deep shares (on a change only). */
  function slotColour(owner: SlotOwner, i: number, hex: string) {
    if (owner.colours[i] === hex) return;
    owner.pass.setMoverColour(i, hex); owner.colours[i] = hex;
    const uniforms = owner.uniforms;
    uniforms.layerAlbedo.value[i >> 2]!.setComponent(i & 3, liveryAlbedo(hex));
    uniforms.layerPale.value[i >> 2]!.setComponent(i & 3, paleLivery(hex));
    uniforms.layerWarm.value[i >> 2]!.setComponent(i & 3, warmLivery(hex));
    uniforms.layerDeep.value[i >> 2]!.setComponent(i & 3, deepLivery(hex));
  }
  /** The inhabitants the last plan found (tagged `userData.pixelInhabitant`), drawn in the layer while `inhabitants` is on. */
  let inhabitants: THREE.Object3D[] = [];
  let extras: THREE.Object3D[] = [];
  let plan: THREE.Object3D[] | null = null;
  let lights: THREE.Object3D[] = [];
  // The cars' own scene: its children are borrowed each frame (never re-parented), its matrices the world pass's.
  const own = new THREE.Scene();
  own.name = 'SORA real car layer (own scene)';
  own.matrixWorldAutoUpdate = false;
  const ownSkip = new Set<THREE.Object3D>();
  function fillOwn(scene: THREE.Scene): THREE.Scene {
    const objects = layerObjects();
    own.children.length = 0;
    ownSkip.clear();
    if (options.layerScene > 0) for (const object of objects) { own.children.push(object); ownSkip.add(object); }
    // A light inside a car (its head lamps) comes with the car; a light under a hidden group lights nothing.
    if (options.layerLights > 0) for (const light of lights) if (shownIn(light, scene, ownSkip)) own.children.push(light);
    own.fog = scene.fog; own.environment = scene.environment; own.environmentIntensity = scene.environmentIntensity;
    own.environmentRotation.copy(scene.environmentRotation); own.background = null;
    return own;
  }
  // The parked cars' scene: the shown parked cars and every shown light (a race car's head lamps light them too).
  const ownParked = new THREE.Scene();
  ownParked.name = 'SORA real parked car layer (own scene)';
  ownParked.matrixWorldAutoUpdate = false;
  const noSkip = new Set<THREE.Object3D>();
  function fillParked(scene: THREE.Scene): THREE.Scene {
    ownParked.children.length = 0;
    // Fifth pass: the slots hold stand-ins; what draws the shown cars is the registry's `drawn` (parked-cars.ts).
    for (const object of parkedMovers) if (object.visible) { ownParked.children.push(parkedCars.drawn ?? object); if (parkedCars.drawn) break; }
    if (options.layerLights > 0) for (const light of lights) if (shownIn(light, scene, noSkip)) ownParked.children.push(light);
    ownParked.fog = scene.fog; ownParked.environment = scene.environment; ownParked.environmentIntensity = scene.environmentIntensity;
    ownParked.environmentRotation.copy(scene.environmentRotation); ownParked.background = null;
    return ownParked;
  }
  const planned: PlanKey = { scene: null, children: -1, attachments: -1, inhabitants: -1 };
  // FRAME (third pass): the census walk a plan waits for (-1: none), so a plan read from a walk begun before the change
  // (a streamed chunk's people and lights not in it yet) is made again once a walk begun after it completes.
  let plans = 0, planWait = -1;
  const layerObjects = () => options.inhabitants > 0 ? [...movers, ...inhabitants, ...extras, ...sceneryParked] : movers;
  /**
   * Round 27 (fourth pass): this frame's shown parked cars drawn as the race pass's scenery cells (`parkedPass` 0; they
   * need the inhabitants' export path, so none while `inhabitants` is off).
   */
  const sceneryParked: THREE.Object3D[] = [];
  /**
   * Fifth pass: the shown parked cars whose cells are marked (their stand-ins: parked-cars.ts draws every car through
   * the registry's `drawn`, which `sceneryParked` then holds alone).
   */
  const parkedMarks: THREE.Object3D[] = [];
  function readSceneryParked() {
    sceneryParked.length = 0; parkedMarks.length = 0;
    if (options.parked > 0 && options.parkedPass <= 0 && options.inhabitants > 0 && parkedCars.ladder) {
      for (const mover of parkedMovers) if (mover !== vacant && mover.visible) parkedMarks.push(mover);
      if (parkedMarks.length > 0 && parkedCars.drawn) sceneryParked.push(parkedCars.drawn);
      else for (const mover of parkedMarks) sceneryParked.push(mover);
    }
  }
  /** Fifth pass: the frame's view for the next frame's parked cars (parked-cars.ts shows only those in it), and whether any is wanted. */
  const parkedView = new THREE.Matrix4();
  function noteParkedView(camera: THREE.Camera) {
    parkedView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const e = parkedView.elements, view = parkedCars.view;
    for (let i = 0; i < 16; i++) view[i] = e[i]!;
    parkedCars.viewKnown = true;
    parkedCars.wanted = options.parked > 0 && (options.parkedPass > 0 || options.inhabitants > 0);
  }
  // The movers' meshes that may drop out far away (re-read with the plan: a build's kit changes them).
  let parts: { mesh: THREE.Mesh; mover: THREE.Object3D }[] = [];
  const sphere = new THREE.Sphere(), eye = new THREE.Vector3();
  function readParts() {
    parts = [];
    for (const mover of [...movers, ...parkedMovers]) mover.traverse(object => {
      if ((object as THREE.Mesh).isMesh && !ALWAYS_DRAWN.test(object.name)) parts.push({ mesh: object as THREE.Mesh, mover });
      if ((object as THREE.Mesh).isMesh) singlePassCover(object as THREE.Mesh);
    });
  }
  /** Hide the movers' parts smaller than `cells` art cells (radius) seen by `camera`; pushes them to `hidden`. */
  function dropFarParts(camera: THREE.Camera, cells: number, hidden: THREE.Object3D[]) {
    const source = camera as THREE.PerspectiveCamera;
    if (!source.isPerspectiveCamera || !current) return;
    const perUnit = current.artHeight * source.zoom / (2 * Math.tan(THREE.MathUtils.degToRad(source.fov) / 2));
    eye.setFromMatrixPosition(camera.matrixWorld);
    for (const { mesh, mover } of parts) {
      if (!mesh.visible || !mover.visible) continue;
      const geometry = mesh.geometry;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      sphere.copy(geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld);
      const distance = eye.distanceTo(sphere.center);
      if (distance > sphere.radius && sphere.radius * perUnit < cells * distance) { mesh.visible = false; hidden.push(mesh); }
    }
  }

  const layerCamera = new THREE.PerspectiveCamera();
  layerCamera.matrixAutoUpdate = false;
  layerCamera.matrixWorldAutoUpdate = false;
  const affine = new THREE.Matrix4();
  const anchor = new THREE.Vector3();
  const savedClear = new THREE.Color();
  let lastNight = -1, lastWet = -1, lastRain = -1, lastDaylight = -1;
  const glassHeads: GroundEmitter[] = [];

  // The drawn cells (critique 2 F3): each mover's box in its own frame (read with the plan); LayerTiles keeps the tiles.
  const moverBoxes = new Map<THREE.Object3D, THREE.Box3>();
  const bounds = new THREE.Box2(), viewProjection = new THREE.Matrix4();
  const worldBox = new THREE.Box3(), clipFromLocal = new THREE.Matrix4(), rows = new THREE.Vector4();
  const bodyBoxes = new Map<THREE.Object3D, THREE.Box3>(), bodyRelative = new THREE.Matrix4();
  function readBoxes() {
    moverBoxes.clear(); bodyBoxes.clear();
    for (const mover of [...movers, ...parkedMovers]) {
      if (mover === vacant) continue;
      // The parts' frames from the mover's own (a mover added this frame has not been through a render yet).
      mover.updateWorldMatrix(false, true);
      const box = new THREE.Box3(), inverse = new THREE.Matrix4().copy(mover.matrixWorld).invert();
      mover.traverse(object => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        worldBox.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
        box.union(worldBox);
      });
      // Wheels turn and steer, bodies crumple: a margin round the box read with the plan.
      if (!box.isEmpty()) moverBoxes.set(mover, box.expandByScalar(.35));
      // Round 27: the body's own box (its shown, opaque parts, no margin): where its light level is measured.
      const body = new THREE.Box3();
      mover.traverseVisible(object => {
        const mesh = object as THREE.Mesh, material = mesh.material as THREE.Material | undefined;
        if (!mesh.isMesh || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh || !material || Array.isArray(material) || material.transparent) return;
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        body.union(worldBox.copy(mesh.geometry.boundingBox!).applyMatrix4(bodyRelative.multiplyMatrices(inverse, mesh.matrixWorld)));
      });
      if (!body.isEmpty()) bodyBoxes.set(mover, body);
    }
  }
  /**
   * Codex review 3 #6: each mover slot's view depth (the centre of its box read with the plan, else its origin) for the
   * glass cells whose search finds no opaque cell of their car; 0 for an empty slot.
   */
  const carCentre = new THREE.Vector3(), levelPoint = new THREE.Vector4();
  function feedCarDepths() {
    viewProjection.multiplyMatrices(layerCamera.projectionMatrix, layerCamera.matrixWorldInverse);
    feedDepths(movers, exportUniforms, levelPointData, levelPoints);
  }
  /** `list`'s slots' depths and (round 27) light points on the art grid in cells (its light level is read under them). */
  function feedDepths(list: readonly THREE.Object3D[], uniforms: typeof exportUniforms, pointData: Float32Array, points: THREE.DataTexture) {
    const depths = uniforms.layerCarDepth.value;
    const per = LEVEL_POINTS.length * 2;
    for (let i = 0; i < MAX_MOVERS; i++) {
      const mover = list[i], box = mover?.visible ? bodyBoxes.get(mover) : undefined;
      if (!box || !current) { pointData.fill(-1, i * per, (i + 1) * per); continue; }
      clipFromLocal.multiplyMatrices(viewProjection, mover!.matrixWorld);
      for (let k = 0; k < LEVEL_POINTS.length; k++) {
        const [u, v, w] = LEVEL_POINTS[k]!;
        levelPoint.set(box.min.x + (box.max.x - box.min.x) * u, box.min.y + (box.max.y - box.min.y) * v, box.min.z + (box.max.z - box.min.z) * w, 1)
          .applyMatrix4(clipFromLocal);
        const at = i * per + k * 2, x = (levelPoint.x / levelPoint.w * .5 + .5) * current.artWidth, y = (levelPoint.y / levelPoint.w * .5 + .5) * current.artHeight;
        const inside = levelPoint.w > 0 && x >= 0 && y >= 0 && x < current.artWidth && y < current.artHeight;
        pointData[at] = inside ? x : -1; pointData[at + 1] = inside ? y : -1;
      }
    }
    points.needsUpdate = true;
    for (let i = 0; i < MAX_MOVERS; i++) {
      const mover = list[i];
      let depth = 0;
      if (mover && mover !== vacant) {
        const box = moverBoxes.get(mover);
        if (box) box.getCenter(carCentre); else carCentre.set(0, 0, 0);
        carCentre.applyMatrix4(mover.matrixWorld).applyMatrix4(layerCamera.matrixWorldInverse);
        depth = Math.max(-carCentre.z, layerCamera.near);
      }
      depths[i >> 2]!.setComponent(i & 3, depth);
    }
  }
  /** Marks the tiles under `bounds` (NDC) padded by `pad` cells into `into`; empties `bounds`. True when on the grid. */
  function markBounds(g: CarLayerGrid, pad: number, into = tiles): boolean {
    if (bounds.isEmpty()) return false;
    const x0 = Math.floor((bounds.min.x * .5 + .5) * g.artWidth) - pad, y0 = Math.floor((bounds.min.y * .5 + .5) * g.artHeight) - pad;
    const x1 = Math.ceil((bounds.max.x * .5 + .5) * g.artWidth) + pad, y1 = Math.ceil((bounds.max.y * .5 + .5) * g.artHeight) + pad;
    into.mark(x0, y0, x1, y1);
    bounds.makeEmpty();
    return x1 > Math.max(0, x0) && y1 > Math.max(0, y0) && x0 < g.artWidth && y0 < g.artHeight;
  }
  /** Marks the shown parked cars' tiles into `into`; the count marked on the grid (-1: one could not be bounded). */
  function markParked(g: CarLayerGrid, pad: number, into: LayerTiles): number {
    let marked = 0;
    for (const mover of parkedMovers) {
      if (!mover.visible) continue;
      const box = moverBoxes.get(mover);
      if (!box) return -1;
      addBoxBounds(bounds, box, clipFromLocal.multiplyMatrices(viewProjection, mover.matrixWorld));
      if (markBounds(g, pad, into)) marked++;
    }
    return marked;
  }
  /** Marks this frame's objects' tiles (each object's projected bounds plus `pad` cells); false when one cannot be bounded. */
  function markObjects(g: CarLayerGrid, pad: number): boolean {
    viewProjection.multiplyMatrices(layerCamera.projectionMatrix, layerCamera.matrixWorldInverse);
    bounds.makeEmpty();
    for (const mover of movers) {
      if (!mover.visible) continue;
      const box = moverBoxes.get(mover);
      if (!box) return false;
      addBoxBounds(bounds, box, clipFromLocal.multiplyMatrices(viewProjection, mover.matrixWorld));
      markBounds(g, pad);
    }
    if (options.inhabitants > 0) for (const object of [...inhabitants, ...extras, ...parkedMarks]) {
      if (!object.visible) continue;
      const many = object as THREE.InstancedMesh;
      if (many.isInstancedMesh) {
        // Each figure: a sphere about its instance's origin (INHABITANT_REACH: the street sprites size their quads in the
        // vertex shader, so the geometry's own bounds say nothing), or the geometry's at the instance's scale if larger.
        if (!many.geometry.boundingSphere) many.geometry.computeBoundingSphere();
        const sphere = many.geometry.boundingSphere!, a = many.instanceMatrix.array, c = sphere.center;
        clipFromLocal.multiplyMatrices(viewProjection, many.matrixWorld);
        clipRowLengths(clipFromLocal, rows);
        for (let i = 0, o = 0; i < many.count; i++, o += 16) {
          const scale = Math.sqrt(Math.max(a[o]! * a[o]! + a[o + 1]! * a[o + 1]! + a[o + 2]! * a[o + 2]!,
            a[o + 4]! * a[o + 4]! + a[o + 5]! * a[o + 5]! + a[o + 6]! * a[o + 6]!, a[o + 8]! * a[o + 8]! + a[o + 9]! * a[o + 9]! + a[o + 10]! * a[o + 10]!));
          const own = sphere.radius * scale + Math.hypot(c.x, c.y - INHABITANT_REACH.up, c.z) * scale;
          addSphereBounds(bounds, clipFromLocal, rows, a[o + 4]! * INHABITANT_REACH.up + a[o + 12]!, a[o + 5]! * INHABITANT_REACH.up + a[o + 13]!,
            a[o + 6]! * INHABITANT_REACH.up + a[o + 14]!, Math.max(INHABITANT_REACH.radius * scale, own));
          markBounds(g, pad);
        }
      } else {
        addBoxBounds(bounds, worldBox.setFromObject(object), viewProjection);
        markBounds(g, pad);
      }
    }
    return true;
  }
  /**
   * This frame's drawn cells (`drawsTiles`: the pass reads `tiles`; false, every cell). The objects' tiles are marked
   * with `scissor` 0 too (a whole frame draws them as a tiled one would), so the switch can alternate frame by frame.
   */
  function frameCells(g: CarLayerGrid) {
    tiles.resize(g.artWidth, g.artHeight, options.scissorTile);
    tiles.begin();
    const pad = Math.max(0, Math.round(options.scissorPad));
    // The parked cars' cells too (while their pass draws): the race export merges them there.
    if (!markObjects(g, pad) || (exportUniforms.layerParked.value > 0 && markParked(g, pad, tiles) < 0)) tiles.markAll();
    drawsTiles = tiles.finish(options.scissor > 0);
  }
  /**
   * Draws the parked pass (before the race pass, whose export merges its cells); false when it is idle. It keeps drawing
   * two frames after its cars leave the frame (its tiles keep three frames' marks), so its target holds no car when it
   * stops.
   */
  function drawParked(scene: THREE.Scene, width: number, height: number, time: number): boolean {
    const g = current!;
    let shown = false;
    for (const mover of parkedMovers) if (mover.visible) { shown = true; break; }
    if (!shown && parkedQuiet > 2) return false;
    viewProjection.multiplyMatrices(layerCamera.projectionMatrix, layerCamera.matrixWorldInverse);
    parkedTiles.resize(g.artWidth, g.artHeight, options.scissorTile);
    parkedTiles.begin();
    const marked = markParked(g, Math.max(0, Math.round(options.scissorPad)), parkedTiles);
    if (marked < 0) parkedTiles.markAll();
    parkedQuiet = marked !== 0 ? 0 : parkedQuiet + 1;
    if (parkedQuiet > 2) return false;
    parkedDrawsTiles = parkedTiles.finish(options.scissor > 0);
    feedParked();
    parkedPass.render(fillParked(scene), layerCamera, width, height, time);
    return true;
  }

  function placeCamera(camera: THREE.Camera, width: number, height: number, grid: CarLayerGrid) {
    const source = camera as THREE.PerspectiveCamera;
    layerCamera.matrixWorld.copy(camera.matrixWorld);
    layerCamera.matrixWorldInverse.copy(camera.matrixWorldInverse);
    layerCamera.near = source.near ?? .1; layerCamera.far = source.far ?? 2000;
    layerCamera.layers.mask = camera.layers.mask;
    let shiftX = 0, shiftY = 0;
    const player = movers[carLayerInputs.player];
    if (options.snap > 0 && player && player.visible) {
      anchor.setFromMatrixPosition(player.matrixWorld);
      anchor.y += .6;
      anchor.applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
      if (Math.abs(anchor.x) < 1.5 && Math.abs(anchor.y) < 1.5) {
        const x = (anchor.x + 1) / 2 * width, y = (anchor.y + 1) / 2 * height + (grid.artHeight * grid.cell - height);
        shiftX = snapShift(x, grid.cell); shiftY = snapShift(y, grid.cell);
      }
    }
    const a = gridClipAffine(width, height, grid, shiftX, shiftY);
    affine.set(a.sx, 0, 0, a.tx, 0, a.sy, 0, a.ty, 0, 0, 1, 0, 0, 0, 0, 1);
    layerCamera.projectionMatrix.multiplyMatrices(affine, camera.projectionMatrix);
    layerCamera.projectionMatrixInverse.copy(layerCamera.projectionMatrix).invert();
  }

  const bodyTone = layerBodyTone(1);
  const parkedLast = { night: -1, wet: -1, rain: -1, daylight: -1 };
  function feedInputs() {
    const inputs = carLayerInputs;
    if (inputs.night !== lastNight) { pass.setNight(inputs.night); lastNight = inputs.night; }
    setParkedGlow(options.parked > 0 && options.parkedPass <= 0 ? inputs.night * options.parkedGlow : 0);
    if (inputs.wetness !== lastWet || inputs.rain !== lastRain) { pass.setWetness(inputs.wetness, inputs.rain); lastWet = inputs.wetness; lastRain = inputs.rain; }
    if (inputs.daylight !== lastDaylight) { pass.setDaylight(inputs.daylight); lastDaylight = inputs.daylight; }
    for (let i = 0; i < inputs.colours.length && i < MAX_MOVERS; i++) if (inputs.colours[i]) slotColour(raceSlots, i, inputs.colours[i]!);
    pass.setGroundEmitters(glassHeads, glassLampHeads(realFrame.lamps, realLightState.lamps.lens, glassHeads));
    const braking = exportUniforms.layerBraking.value;
    for (let i = 0; i < MAX_MOVERS; i++) braking[i >> 2]!.setComponent(i & 3, inputs.braking[i] ? 1 : 0);
    const n = THREE.MathUtils.clamp(inputs.night, 0, 1);
    // The same levels the streaks and spray read (lampRadiance): tail and brake at this hour.
    exportUniforms.layerLamp.value.set(lampRadiance(n, 0, options), lampRadiance(n, 1, options), Math.max(0, options.lampBulb), 1);
    exportUniforms.layerLampReflect.value = Math.max(0, options.lampReflect);
    exportUniforms.layerLift.value = carLift(n, options);
    const tone = layerBodyTone(n, options, bodyTone);
    exportUniforms.layerPartLift.value.set(tone.plate, tone.pane, tone.lens);
    exportUniforms.layerPlateTint.value.fromArray(tone.plateTint);
    exportUniforms.layerPaneTint.value.fromArray(tone.paneTint);
    // Round 27: the rear screen's sky by day (the haze is LIGHT's sky-lit air at the horizon, scene-linear).
    const sky = glassSkyShare(n, options), haze = realLightState.haze;
    const hazeLum = .2126 * haze.r + .7152 * haze.g + .0722 * haze.b;
    exportUniforms.layerGlassSky.value.set(hazeLum * GLASS_SKY_TINT[0], hazeLum * GLASS_SKY_TINT[1], hazeLum * GLASS_SKY_TINT[2], sky);
    const day = 1 - n;
    exportUniforms.layerFloor.value.set(Math.max(0, options.bodyFloor), Math.max(1, options.bodyFloorMax), options.bodyFloor > 0 ? day : 0, 0);
    exportUniforms.layerDespeckle.value = options.despeckle > 0 && day > .5 ? 1 : 0;
    exportUniforms.layerLensHold.value = Math.max(0, options.lensHold) * day;
    const line = Math.max(0, options.darkLine) * n;
    exportUniforms.layerDarkLine.value.set(line * DARK_LINE_TINT[0], line * DARK_LINE_TINT[1], line * DARK_LINE_TINT[2], line > 0 ? 1 : 0);
    exportUniforms.layerBody.value.set(tone.body, tone.tint[0], tone.tint[1], tone.tint[2]);
    exportUniforms.layerDeepLift.value = tone.deep;
    exportUniforms.layerLampMirror.value = Math.max(0, options.lampMirror);
    exportUniforms.layerGlassReach.value = Math.max(1, Math.min(64, Math.round(options.glassDepthReach)));
    exportUniforms.layerInhabitants.value = options.inhabitants > 0 ? 1 : 0;
    const [bodyBeads, glassBeads] = layerBeadShares(inputs.rain, n, options);
    exportUniforms.layerBeads.value.set(bodyBeads, glassBeads, Math.max(.005, options.rainBeadSize), Math.max(0, options.bulbLift));
    exportUniforms.layerBeadLevel.value = Math.min(1, Math.max(0, Number.isFinite(options.rainBeadLevel) ? options.rainBeadLevel : 1));
    // The beads' lattice and (round 27) the rear screen's slope by day read each car's own frame.
    feedToLocal(movers, exportUniforms.layerToLocal.value);
  }
  function feedToLocal(list: readonly THREE.Object3D[], toLocal: THREE.Matrix4[]) {
    for (let i = 0; i < MAX_MOVERS; i++) {
      const mover = list[i];
      if (mover) toLocal[i]!.copy(mover.matrixWorld).invert(); else toLocal[i]!.identity();
    }
  }
  /** The parked pass's inputs: the hour and the wet as the race pass's, its own slots' frames, depths and light points. */
  function feedParked() {
    const inputs = carLayerInputs, last = parkedLast;
    if (inputs.night !== last.night) { parkedPass.setNight(inputs.night); last.night = inputs.night; }
    if (inputs.wetness !== last.wet || inputs.rain !== last.rain) { parkedPass.setWetness(inputs.wetness, inputs.rain); last.wet = inputs.wetness; last.rain = inputs.rain; }
    if (inputs.daylight !== last.daylight) { parkedPass.setDaylight(inputs.daylight); last.daylight = inputs.daylight; }
    // The same lamps as the race pass's (feedInputs).
    parkedPass.setGroundEmitters(glassHeads, glassLampHeads(realFrame.lamps, realLightState.lamps.lens, glassHeads));
    feedToLocal(parkedMovers, parkedUniforms.layerToLocal.value);
    feedDepths(parkedMovers, parkedUniforms, parkedPointData, parkedPoints);
  }

  function draw(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, time: number, compile: boolean): Promise<void> | null {
    const grid = carLayerGrid(width, height, options.gridRows, options.supersample);
    if (!current || !sameLayerGrid(current, grid)) current = grid;
    carLayerInputs.outputHeight = height;
    placeCamera(camera, width, height, current);
    feedInputs();
    if (parkedCars.version !== parkedVersion) joinParked();
    const withInhabitants = options.inhabitants > 0 ? 1 : 0;
    const now: PlanKey = { scene, children: scene.children.length, attachments: periodCityAttachments.value, inhabitants: withInhabitants };
    const census = compile ? null : censusOf(scene), stale = !plan || !planCurrent(planned, now);
    if (!plan || stale || (census !== null && planWait >= 0 && census.walks > planWait)) {
      const next = hidePlan(scene, withInhabitants ? [...movers, ...extras] : movers, withInhabitants > 0, census);
      planWait = stale && census !== null ? census.begun : -1;
      plan = next.hide; inhabitants = next.inhabitants; lights = next.lights; plans++;
      readParts(); readBoxes();
      Object.assign(planned, now);
    }
    feedCarDepths();
    const finish = layerToneAndExposure(renderer.toneMappingExposure);
    exportUniforms.layerExposure.value = finish.frame; exportUniforms.layerLevelExposure.value = finish.finish;
    const grade = layerGrade();
    exportUniforms.layerGrade.value.set(grade.contrast, grade.saturation);
    if (finish.tone !== exportUniforms.layerTone.value) {
      exportUniforms.layerTone.value = finish.tone;
      pass.configure({ toneMapping: TONE_NAMES[finish.tone] }); parkedPass.configure({ toneMapping: TONE_NAMES[finish.tone] });
    }
    const samples = Math.max(0, Math.round(Number.isFinite(options.msaa) ? options.msaa : 4));
    if (samples !== msaa) { msaa = samples; pass.configure({ sceneSamples: samples }); parkedPass.configure({ sceneSamples: samples }); }
    const hidden: THREE.Object3D[] = [];
    const background = scene.background;
    const autoShadows = renderer.shadowMap.autoUpdate, shadowsNeeded = renderer.shadowMap.needsUpdate;
    const clearAlpha = renderer.getClearAlpha();
    renderer.getClearColor(savedClear);
    const savedExposure = renderer.toneMappingExposure, savedDetail = DETAIL_VIEW.heightScale;
    const autoMatrices = scene.matrixWorldAutoUpdate;
    let pending: Promise<void> | null = null;
    try {
      // Levels of detail for the art cells (MAX_PIXEL_ERROR .5 sample = .5 / S cells): lodCells cells instead.
      if (options.lodCells > 0) DETAIL_VIEW.heightScale = .5 / (options.lodCells * current.supersample);
      if (options.reuseMatrices > 0 && !compile) scene.matrixWorldAutoUpdate = false;
      const ownScene = options.ownScene > 0 && !compile;
      if (!compile) noteParkedView(camera);
      readSceneryParked();
      if (!ownScene) {
        for (const object of plan) if (object.visible) { object.visible = false; hidden.push(object); }
        scene.background = null;
      }
      if (options.farCells > 0 && !compile) dropFarParts(camera, options.farCells, hidden);
      const target = ownScene ? fillOwn(scene) : scene;
      renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
      renderer.setClearColor(0x000000, 0);
      renderer.toneMappingExposure = finish.finish;
      if (compile) {
        tiles.forget(); drawsTiles = false; parkedTiles.forget(); parkedDrawsTiles = false;
        // The second pass (`parkedPass` 1, a measurement switch since the fourth pass) is compiled only while it is on.
        pending = Promise.all([pass.prepare(scene, layerCamera, width, height, time),
          options.parkedPass > 0 ? parkedPass.prepare(fillParked(scene), layerCamera, width, height, time) : null]).then(() => undefined);
      } else {
        exportUniforms.layerParked.value = options.parked > 0 && options.parkedPass > 0 && parkedCars.ladder && drawParked(scene, width, height, time) ? 1 : 0;
        frameCells(current); pass.render(target, layerCamera, width, height, time);
      }
    } finally {
      DETAIL_VIEW.heightScale = savedDetail;
      scene.matrixWorldAutoUpdate = autoMatrices;
      renderer.toneMappingExposure = savedExposure;
      scene.background = background;
      renderer.shadowMap.autoUpdate = autoShadows; renderer.shadowMap.needsUpdate = shadowsNeeded;
      renderer.setClearColor(savedClear, clearAlpha);
      for (const object of hidden) object.visible = true;
      own.children.length = 0; ownSkip.clear(); own.fog = null; own.environment = null;
      ownParked.children.length = 0; ownParked.fog = null; ownParked.environment = null;
    }
    return pending;
  }

  /** Mark the pass's palette lookup dirty (a weight nudged and restored): it is drawn again before its next use. */
  function repaint() {
    for (const each of [pass, parkedPass]) {
      const weight = each.options().lightnessWeight;
      each.configure({ lightnessWeight: weight + 1e-3 });
      each.configure({ lightnessWeight: weight });
    }
  }
  // A restored WebGL context recreates the targets empty: the palette lookup and the histories are drawn again
  // (Codex review 1 #6: the lookup stayed marked clean, every car cell read an empty palette).
  const canvas = renderer.domElement as HTMLCanvasElement | undefined;
  const restored = () => { repaint(); pass.resetHistory(); tiles.forget(); parkedPass.resetHistory(); parkedTiles.forget(); };
  canvas?.addEventListener?.('webglcontextrestored', restored);

  const layer: CarLayer = {
    pass,
    setMovers(objects) { movers = [...objects]; pass.setMovers(movers); plan = null; },
    setExtras(objects) { extras = [...objects]; plan = null; },
    hideForWorld(reflections) {
      // The contact shadows draw in the world pass only (never in the shadow maps, never in another picture's frame).
      // They join the movers' scene before its first world draw, the warm-up's included (Codex review 1 #12: attached
      // on the first live car render, after preparation, their shader compiled in a race frame).
      attachShadows(sceneOf(movers));
      shadows.setStrength(options.shadow);
      // One owner per receiver: while the pipeline's reflections run they mirror the car itself (a pale body lit by
      // the street is brighter than the night sky it hides), so the darkening stands in for them only when they are off.
      shadows.setMirror(options.mirror * THREE.MathUtils.smoothstep(carLayerInputs.wetness, .3, .85)
        * (1 - THREE.MathUtils.clamp(reflections ?? pipelineValues.ssr ?? 0, 0, 1)));
      shadows.setGloss(options.shadowGloss);
      shadows.mesh.visible = shadowScene !== null && shadows.active;
      if (shadows.mesh.visible) {
        // The race's cars, then (round 27) the parked cars.
        shadowCars.length = 0;
        for (const mover of movers) shadowCars.push(mover);
        if (options.parked > 0 && parkedCars.ladder) for (const mover of parkedMovers) if (mover !== vacant) shadowCars.push(mover);
        shadows.update(shadowCars);
      }
      const hidden: THREE.Object3D[] = [];
      for (const object of layerObjects()) if (object.visible) { object.visible = false; hidden.push(object); }
      // Round 27: a parked car the layer has no slot for is drawn nowhere (never as a smooth car in the world pass).
      for (const object of parkedCars.objects) if (object?.visible) { object.visible = false; hidden.push(object); }
      const drawn = parkedCars.drawn;
      if (drawn?.visible) { drawn.visible = false; hidden.push(drawn); }
      return () => { shadows.mesh.visible = false; for (const object of hidden) object.visible = true; };
    },
    render(scene, camera, width, height, time) {
      const w = Math.max(1, Math.round(width > 0 ? width : 1)), h = Math.max(1, Math.round(height > 0 ? height : 1));
      attachShadows(scene);
      draw(scene, camera, w, h, time, false);
      const grid = current!;
      return { grid, cell: grid.cell, cellsWide: grid.artWidth, cellsHigh: grid.artHeight,
        color: output.textures[0]!, radiance: output.textures[1]!, depth: output.textures[2]!, width: w, height: h };
    },
    async prepare(scene, camera, width, height, time) {
      // The contact shadows join the scene and compile here, with the layer's own preparation (Codex review 1 #12: the
      // pipeline's warm-up compiles each draw's own drawables and skips the movers': attached on the first live render,
      // their shader compiled in a race frame).
      attachShadows(scene);
      const shown = shadows.mesh.visible;
      shadows.mesh.visible = true;
      const compiled = renderer.compileAsync(shadows.mesh, camera, scene);
      shadows.mesh.visible = shown;
      await Promise.all([draw(scene, camera, width, height, time, true), compiled]);
      // The pipeline's warm-up also runs the ordinary render with every draw replaced by a compile, which marks the
      // pass's palette lookup written when it never was: mark it dirty again.
      repaint();
    },
    resetHistory() { pass.resetHistory(); tiles.forget(); parkedPass.resetHistory(); parkedTiles.forget(); },
    dispose() {
      canvas?.removeEventListener?.('webglcontextrestored', restored);
      shadowScene?.remove(shadows.mesh); shadows.dispose(); pass.dispose(); output.dispose(); parkedPass.dispose(); parkedOutput.dispose();
      // Codex review 3 #5: the handle held the disposed layer and its scene plan (the last real scene) after a switch
      // away; a newer layer's handle stays.
      if (page && page.__soraCarLayer === inspection) delete page.__soraCarLayer;
    },
  };
  // Inspection (captures): window.__soraCarLayer.pass.inspectViews([...]), .options.
  const page = typeof window !== 'undefined' ? window as unknown as { __soraCarLayer?: unknown } : null;
  const inspection = { pass, options, layer, output, exportUniforms, parkedPass, parkedOutput, parkedUniforms, parkedMovers, parkedTiles, parkedDraws: () => parkedDrawsTiles, tiles, draws: () => drawsTiles, grid: () => current, plans: () => plans, plan: () => plan,
    cells: () => drawsTiles ? { count: tiles.count, bounds: tiles.bounds.toArray(), quads: Array.from(tiles.quads.subarray(0, tiles.count * 4)) } : null };
  if (page) page.__soraCarLayer = inspection;
  return layer;
}

/** The scene the first of `objects` that hangs in one belongs to. */
function sceneOf(objects: readonly THREE.Object3D[]): THREE.Scene | null {
  for (const object of objects) {
    let root = object;
    while (root.parent) root = root.parent;
    if ((root as THREE.Scene).isScene) return root as THREE.Scene;
  }
  return null;
}

/** Car meshes the far-parts cut never drops: the lamps, the plate, the emblem and flags, the racing number. */
const ALWAYS_DRAWN = /LampCovers|LicensePlate|SORA|Racing number|Primary/;

const clipCorners = Array.from({ length: 8 }, () => new THREE.Vector4()), clipCrossing = new THREE.Vector4();
const ndcBoxPoint = new THREE.Vector2(), sphereBox = new THREE.Box3();
const addClipPoint = (bounds: THREE.Box2, c: THREE.Vector4) => { bounds.expandByPoint(ndcBoxPoint.set(c.x / c.w, c.y / c.w)); };

/**
 * Round 26 (critique 2 F3): adds to `bounds` (NDC) what shows of a box through `clipFromBox` (its frame to clip space):
 * its corners in front of the near plane (z >= -w) and, where it crosses that plane, its edges' crossings (a car or a
 * figure beside the camera reaches off the grid on that side). Nothing for a box wholly behind it.
 */
export function addBoxBounds(bounds: THREE.Box2, box: THREE.Box3, clipFromBox: THREE.Matrix4): void {
  let front = 0;
  for (let i = 0; i < 8; i++) {
    const c = clipCorners[i]!.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z, 1)
      .applyMatrix4(clipFromBox);
    if (c.z + c.w >= 0) { front++; addClipPoint(bounds, c); }
  }
  if (front === 0 || front === 8) return;
  for (let i = 0; i < 8; i++) for (let bit = 1; bit < 8; bit <<= 1) {
    if (i & bit) continue;
    const a = clipCorners[i]!, b = clipCorners[i | bit]!, da = a.z + a.w, db = b.z + b.w;
    if ((da >= 0) !== (db >= 0)) addClipPoint(bounds, clipCrossing.copy(a).lerp(b, da / (da - db)));
  }
}

/** The lengths of a matrix's x, y, z and w rows (first three entries): how far a unit step moves each clip coordinate. */
export function clipRowLengths(m: THREE.Matrix4, out: THREE.Vector4): THREE.Vector4 {
  const e = m.elements;
  return out.set(Math.hypot(e[0]!, e[4]!, e[8]!), Math.hypot(e[1]!, e[5]!, e[9]!), Math.hypot(e[2]!, e[6]!, e[10]!), Math.hypot(e[3]!, e[7]!, e[11]!));
}

/**
 * Round 26 (critique 2 F3): adds to `bounds` (NDC) a sphere (centre x y z, `radius`, in the frame `clipFromLocal` maps
 * to clip space; `rows` its clipRowLengths). Each clip coordinate lies within the radius times its row's length of the
 * centre's, so while the whole sphere is in front of the camera the NDC bounds follow from those intervals; nearer, its
 * box (addBoxBounds, cut at the near plane). Cheap: one per street figure each frame.
 */
export function addSphereBounds(bounds: THREE.Box2, clipFromLocal: THREE.Matrix4, rows: THREE.Vector4, x: number, y: number, z: number, radius: number): void {
  const e = clipFromLocal.elements;
  const cx = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, cy = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
  const cz = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!, cw = e[3]! * x + e[7]! * y + e[11]! * z + e[15]!;
  const rx = radius * rows.x, ry = radius * rows.y, rz = radius * rows.z, rw = radius * rows.w;
  const w0 = cw - rw, w1 = cw + rw;
  // Wholly behind the near plane (z + w < 0 everywhere): nothing shows.
  if (cz + cw + rz + rw < 0) return;
  if (w0 <= 1e-6 || cz + cw - rz - rw < 0) {
    sphereBox.min.set(x - radius, y - radius, z - radius); sphereBox.max.set(x + radius, y + radius, z + radius);
    addBoxBounds(bounds, sphereBox, clipFromLocal);
    return;
  }
  const x0 = cx - rx, x1 = cx + rx, y0 = cy - ry, y1 = cy + ry;
  bounds.expandByPoint(ndcBoxPoint.set(Math.min(x0 / w0, x0 / w1), Math.min(y0 / w0, y0 / w1)));
  bounds.expandByPoint(ndcBoxPoint.set(Math.max(x1 / w0, x1 / w1), Math.max(y1 / w0, y1 / w1)));
}

/**
 * Round 26 (critique 2 F3): the art cells a layer frame draws, in square tiles of `tile` cells. Each object's padded
 * cells mark the tiles they touch; a frame draws the tiles marked in it and in the two frames before (the cells they drew
 * must be drawn empty again, and the pass's image history alternates two targets), as rectangles: runs along a row of
 * tiles, each joined with the same run in the rows above. Until two frames are known (a new grid, a reset, a compile),
 * or when every tile is drawn, a frame draws every cell.
 */
export class LayerTiles implements PixelArtLayerCells {
  cols = 0;
  rows = 0;
  tile = 16;
  private width = 0;
  private height = 0;
  private marks: Uint8Array[] = [];
  private head = 0;
  private known = 0;
  private drawn = new Uint8Array(0);
  private open = new Int32Array(0);
  quads = new Float32Array(0);
  count = 0;
  readonly bounds = new THREE.Vector4();

  /** A grid of width x height cells in tiles of `tile` cells (a new size forgets the history). */
  resize(width: number, height: number, tile = this.tile): void {
    tile = Math.max(1, Math.round(tile));
    if (width === this.width && height === this.height && tile === this.tile) return;
    this.width = width; this.height = height; this.tile = tile;
    this.cols = Math.ceil(width / tile); this.rows = Math.ceil(height / tile);
    const n = this.cols * this.rows;
    this.marks = [new Uint8Array(n), new Uint8Array(n), new Uint8Array(n)];
    this.drawn = new Uint8Array(n); this.open = new Int32Array((this.cols + 2) * 3);
    this.quads = new Float32Array(n * 4);
    this.known = 0;
  }
  /** Forget the frames before (the next two draw every cell). */
  forget(): void { this.known = 0; }
  /** Start a frame's marks. */
  begin(): void { this.head = (this.head + 1) % 3; this.marks[this.head]!.fill(0); }
  /** Marks every tile (this frame's objects could not be bounded). */
  markAll(): void { this.marks[this.head]!.fill(1); }
  /** Marks the tiles under cells [x0, x1) x [y0, y1) (clamped to the grid). */
  mark(x0: number, y0: number, x1: number, y1: number): void {
    const T = this.tile;
    const c0 = Math.max(0, Math.floor(x0 / T)), c1 = Math.min(this.cols, Math.ceil(x1 / T));
    const r0 = Math.max(0, Math.floor(y0 / T)), r1 = Math.min(this.rows, Math.ceil(y1 / T));
    const m = this.marks[this.head]!;
    for (let r = r0; r < r1; r++) m.fill(1, r * this.cols + c0, r * this.cols + Math.max(c0, c1));
  }
  /**
   * Ends the frame: true with `quads`, `count` and `bounds` set when it draws only some cells (`enabled` and two frames
   * known); false for every cell.
   */
  finish(enabled: boolean): boolean {
    const known = this.known;
    this.known = Math.min(2, known + 1);
    if (!enabled || known < 2 || this.cols === 0) return false;
    const [a, b, c] = [this.marks[this.head]!, this.marks[(this.head + 2) % 3]!, this.marks[(this.head + 1) % 3]!];
    const d = this.drawn;
    let all = true;
    for (let i = 0; i < d.length; i++) { d[i] = a[i]! | b[i]! | c[i]!; if (!d[i]) all = false; }
    if (all) return false;
    // Runs along each row of tiles; a run with the same ends as one open from the row below extends it.
    const open = this.open, T = this.tile;
    let opened = 0, count = 0;
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    const close = (k: number, r1: number) => {
      const x0 = open[k * 3]! * T, x1 = Math.min(open[k * 3 + 1]! * T, this.width), y0 = open[k * 3 + 2]! * T, y1 = Math.min(r1 * T, this.height);
      this.quads.set([x0, y0, x1, y1], count * 4); count++;
      bx0 = Math.min(bx0, x0); by0 = Math.min(by0, y0); bx1 = Math.max(bx1, x1); by1 = Math.max(by1, y1);
    };
    for (let r = 0; r <= this.rows; r++) {
      let next = 0;
      const kept = new Uint8Array(opened);
      for (let col = 0; r < this.rows && col < this.cols;) {
        if (!d[r * this.cols + col]) { col++; continue; }
        const start = col;
        while (col < this.cols && d[r * this.cols + col]) col++;
        let k = 0;
        while (k < opened && !(open[k * 3] === start && open[k * 3 + 1] === col)) k++;
        if (k < opened) kept[k] = 1;
        else { open[(opened + next) * 3] = start; open[(opened + next) * 3 + 1] = col; open[(opened + next) * 3 + 2] = r; next++; }
      }
      // Close the runs this row did not continue; keep the rest, then the new ones.
      let w = 0;
      for (let k = 0; k < opened + next; k++) {
        if (k < opened && !kept[k]) { close(k, r); continue; }
        open[w * 3] = open[k * 3]!; open[w * 3 + 1] = open[k * 3 + 1]!; open[w * 3 + 2] = open[k * 3 + 2]!; w++;
      }
      opened = w;
    }
    this.count = count;
    this.bounds.set(bx0, by0, bx1 - bx0, by1 - by0);
    return true;
  }
}

function sameLayerGrid(a: CarLayerGrid, b: CarLayerGrid): boolean {
  return a.artWidth === b.artWidth && a.artHeight === b.artHeight && a.cell === b.cell && a.supersample === b.supersample;
}

/**
 * GLSL (ES 3.00) for the pipeline's composite at output resolution: declare these uniforms (bindCarLayer fills them)
 * and call `carLayerAt(gl_FragCoord.xy, worldViewDepth)` with the world's positive view depth along the camera axis
 * in metres at that pixel (a large number on sky). Returns premultiplied linear HDR rgb and coverage: composite as
 * `world * (1 - a) + rgb`. `carLayerRadianceAt` is the smooth (pre-finish) radiance for reflection rays.
 */
export const CAR_LAYER_GLSL = /* glsl */ `
#define CAR_LAYER_RADIANCE 1
uniform sampler2D carLayerColor;
uniform sampler2D carLayerRadiance;
uniform sampler2D carLayerDepth;
uniform vec4 carLayerGrid; // x cell (output px), y grid lift (grid extent - output height, px), zw art size
ivec2 carLayerCell(vec2 fragCoord) {
  return clamp(ivec2(floor((fragCoord + vec2(0., carLayerGrid.y)) / carLayerGrid.x)), ivec2(0), ivec2(carLayerGrid.zw) - 1);
}
// The one visibility test the composite, bloom, trace and late layer share (Codex review 1 #8): the layer's car or
// inhabitant at view distance carZ (0: none there) shows over the world at worldViewDepth. A small bias: the car's own
// cell depth is the owning surface's; a kerb or rail 2% nearer covers it.
bool carLayerInFront(float carZ, float worldViewDepth) { return carZ > 0. && carZ <= worldViewDepth * 1.02 + .05; }
// The view distance the frame keeps there: the car's where it shows, else the world's.
float carLayerFrontDepth(float carZ, float worldViewDepth) { return carLayerInFront(carZ, worldViewDepth) ? carZ : worldViewDepth; }
vec4 carLayerAt(vec2 fragCoord, float worldViewDepth) {
  ivec2 cell = carLayerCell(fragCoord);
  vec4 colour = texelFetch(carLayerColor, cell, 0);
  if (colour.a <= 0.) return vec4(0.);
  float depth = texelFetch(carLayerDepth, cell, 0).r;
  return depth > 0. && !carLayerInFront(depth, worldViewDepth) ? vec4(0.) : colour;
}
vec4 carLayerRadianceAt(vec2 fragCoord, float worldViewDepth) {
  ivec2 cell = carLayerCell(fragCoord);
  vec4 radiance = texelFetch(carLayerRadiance, cell, 0);
  float depth = texelFetch(carLayerDepth, cell, 0).r;
  return radiance.a > 0. && !(depth > 0. && !carLayerInFront(depth, worldViewDepth)) ? radiance : vec4(0.);
}
/** The car's (or inhabitant's) positive view distance along the camera axis (m) there, 0 where the layer is empty. */
float carLayerDistanceAt(vec2 fragCoord) { return texelFetch(carLayerDepth, carLayerCell(fragCoord), 0).r; }
`;

/** Uniform objects for CAR_LAYER_GLSL. */
export function carLayerUniforms(): Record<string, THREE.IUniform> {
  return {
    carLayerColor: { value: null }, carLayerRadiance: { value: null }, carLayerDepth: { value: null },
    carLayerGrid: { value: new THREE.Vector4(1, 0, 1, 1) },
  };
}

/**
 * Adds (first call) and points CAR_LAYER_GLSL's uniforms at this frame's layer output. The grid's lift is measured
 * against the output the layer was drawn for.
 */
export function bindCarLayer(uniforms: Record<string, THREE.IUniform>, out: CarLayerOutputContract): void {
  if (!uniforms.carLayerGrid) Object.assign(uniforms, carLayerUniforms());
  const layer = out as Partial<CarLayerOutput>;
  uniforms.carLayerColor!.value = out.color;
  uniforms.carLayerRadiance!.value = layer.radiance ?? out.color;
  uniforms.carLayerDepth!.value = out.depth;
  const lift = layer.height !== undefined ? out.cellsHigh * out.cell - layer.height : 0;
  (uniforms.carLayerGrid!.value as THREE.Vector4).set(out.cell, lift, out.cellsWide, out.cellsHigh);
}

/** The module shape the real pipeline loads (car-contract.ts). */
export const carLayerModule: CarLayerModule = { createCarLayer, CAR_LAYER_GLSL, bindCarLayer };
