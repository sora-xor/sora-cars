import { registerShadowIndex } from './fleet-depth';
import * as THREE from 'three';
import { warmSurfaceDraws } from '../shader-warmup';
import { measureCarParts } from '../pixel-art/cars';
import { BODY_SPECS, type ProceduralBody } from '../period-cars/bodies';
import { HACHIROKU_FRAME } from '../period-cars/hachiroku';
import { CAR_WATER_GLSL } from './car-water';
import { BEAM_ALPHA } from '../period-cars/beam-optics';
import { BAND_LENSES, PASSIVE_GLASS_ALPHA, STOP_GLASS_ALPHA } from '../period-cars/tail-lamps';
import { WHEEL_EXPOSURE_GLSL, wheelExposure, type WheelExposure } from './wheel-exposure';
import { CABIN_ALPHA } from './car-cabin';
import { CAR_DETAILS_GLSL } from './car-details';
import { FITTING_ALPHA } from './car-fittings';
import { ENAMEL_ALPHA, GLASS_ALPHA, TRIM_ALPHA, enamelLight, lensLighting, updateEnamelLights } from './car-enamel';
import { drawPlate, plateSerialText } from '../car-plates';
import type { PixelArtGrid } from '../pixel-art/grid';
import { createPixelArtPass, LAYER_MAX_QUADS, type PixelArtLayerCells, type PixelArtOptions, type PixelArtPass } from '../pixel-art/pass';
import { GROUND_EMITTER_NOMINAL, MAX_MOVERS, type GroundEmitter } from '../pixel-art/surfaces';
import { artTarget, stageMaterial, type PixelArtFrame, type PixelArtStage } from '../pixel-art/stages';
import type { CarLayer as CarLayerContract, CarLayerModule, CarLayerOutput as CarLayerOutputContract } from './car-contract';
import { CarContactShadows } from './car-shadows';
import { CarVisibility } from './car-visibility';
import { CarBatches } from './car-batches';
import { realFrame, realLight, type RealEmitter } from './frame';
import { realLight as realLightState } from './light-state';
import { DETAIL_VIEW, detailLevels } from '../detail-levels';
import { realThinWire } from './thin-wires';
import { isRealPicture } from '../graphics';
import { periodCityAttachments } from '../period-city/attachments';
import { censusOf } from './scene-census';
import { realOptions } from './options';
import { REAL_GRADE_GLSL } from './pipeline-glsl';
import { PARKED_SLOTS, parkedCars, setParkedGlow } from './parked-spots';

// Plates and stamped model lettering share one atlas and sampler. Badge
// rows depend on the actual shell, never on the colour or grid position.
const badgeNames = Object.keys(BODY_SPECS) as ProceduralBody[];

// A collision switches breakable surfaces to grouped geometry, all using
// material slot zero. Keep the original optical frame when the scene is
// remeasured, even if some triangles of the cover have broken away.
export function carPartMaterialName(material: THREE.Material | THREE.Material[]) {
  if (Array.isArray(material)) return material.length === 1 ? material[0]?.name : undefined;
  return material?.name;
}

/**
 * Filament positions on one red cover. The coupe's amber corner shares its
 * cover, whereas the five built shells have separate amber and clear pieces.
 * A negative profile denotes smoked glass. Never animate these with the camera.
 */
export function rearLampOptics(kind: 'coupe' | 'band' | 'round' | 'blocks', smoked: boolean) {
  const tint = smoked ? -1 : 1;
  switch (kind) {
    case 'coupe': return new THREE.Vector4(.19, .591, .61, tint);
    case 'band': return new THREE.Vector4(.25, .75, .5, 2 * tint);
    case 'round': {
      // Two circular lenses on a 177 mm pitch (period-cars/shell.ts).
      const spec = BODY_SPECS.raimei.tailLamps;
      const radius = (spec.y[1] - spec.y[0]) * .412;
      const centre = radius / (.177 + 2 * radius);
      return new THREE.Vector4(centre, 1 - centre, .5, 3 * tint);
    }
    case 'blocks': return new THREE.Vector4(.5, .5, .5, 4 * tint);
  }
}

function printedPlates() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 128 * MAX_MOVERS;
  const ink = canvas.getContext('2d');
  if (!ink) return null;
  // Draw the original artwork directly into the 256 x 128 rows. Copying
  // a second canvas per car can leave an empty row after a context loss.
  ink.save();
  for (let slot = 0; slot < MAX_MOVERS; slot++) {
    ink.setTransform(.5, 0, 0, .5, 0, (MAX_MOVERS - slot - 1) * 128);
    drawPlate(ink, '群 55', 'ね', plateSerialText(slot));
  }
  ink.restore();
  ink.fillStyle = '#000';
  ink.fillRect(256, 0, 256, canvas.height);
  ink.font = 'italic 800 48px sans-serif';
  ink.fillStyle = '#fff';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  for (const [row, name] of badgeNames.entries()) {
    ink.fillText(name.toUpperCase(), 384, (MAX_MOVERS - row - .5) * 128, 228);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = 'SORA race plate lettering';
  return texture;
}

/** A vec4 per four mover slots (the export's per-slot arrays). */
const slotVectors = () => Array.from({ length: MAX_MOVERS / 4 }, () => new THREE.Vector4());

/**
 * The real picture's cars and people share a fine illustration layer. Its linework, glass and incandescent
 * lamps are sized for the concept frames, independently of the pixel picture.
 *
 * A private instance of the approved pixel-art pass (pixel-art/pass.ts in its layer mode) draws ONLY this layer's
 * objects: the world is hidden for its scene render (lights stay; the shadow maps the world pass drew are reused, so
 * the cars still sit in the trees' and buildings' shadows), and only the car stages run (resolve, normals, carMask, a
 * neutral grade, carPaint, quantize, carLines with glints). The illustration finish keeps the mask and linework
 * while drawing enamel, glazing, lamps and lettering from the source geometry at the finer output scale.
 *
 * The art grid has square cells of a whole number of output pixels (`carLayerGrid`), anchored at the output's top-left.
 * The finished cells are turned back into scene-linear HDR (the inverse of the one tone map the cells were finished
 * under, divided by its exposure), lamps get real radiance (`lampRadiance`) so bloom halos them and the wet road
 * mirrors them, and the result is handed to the real pipeline at the art grid:
 *
 *   color    RGBA16F: premultiplied linear HDR rgb, coverage a (0 or 1 per cell)
 *   radiance RGBA16F: the cell's lit radiance BEFORE the pixel finish (smooth HDR body and lamps, for reflections), a coverage
 *   depth    RGBA16F: r positive view depth in metres (0 empty), g car slot + 1 (0 inhabitant), b kind, a lamp emission
 *
 * The pipeline composites it at output resolution, smoothing ink between adjacent cells of the same vehicle.
 * A per-pixel depth test against the world (`CAR_LAYER_GLSL`, `bindCarLayer`) lets a guard rail hide part of a cell.
 */

export const CARS_DEFAULTS = {
  // Keep the physical materials in scene light. Set to zero for the illustrated finish.
  linear: 1,
  /** One-pixel ink at 720p through 1080p. Above that, bound the two private passes to roughly 810 rows. */
  gridRows: 810,
  /** The finer cells draw the geometry directly. Coverage still comes from the depth-tested car mask. */
  supersample: 1, msaa: 0,
  /** Draw the concept's lamp optics, coloured glass, trim highlights and fine ink on street figures. */
  illustration: 1,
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
   * sliver of one cell's colour). Also skip hardware hidden behind the tyres or inside an intact car.
   * The rear lamps, plate, emblem, flags and numbers always draw. 0 draws every part.
   */
  farCells: 1.25,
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
  bulbLift: .5, rainBeads: .011, rainBeadsGlass: .016, rainBeadSize: .03, rainBeadLevel: .6,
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
  lampGlow: .031,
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
  shadow: .94, shadowGloss: .96,
  /**
   * Attenuate the street lamp highlights hidden by the car in the soaked film (car-shadows.ts wetMirrorAt).
   * This runs on the ground before the trace adds the car's own reflection.
   */
  mirror: .64,
  /**
   * Lamp reflections on the wet road (tail-streaks.ts realStreakGain): gain, the share of the lamp's radiance the film
   * returns toward the camera, held softly under a peak (scene-linear: about .94 for a tail lamp, under 1.3 braking,
   * so the track stays deep red; .2 without a peak blew it to orange-white, m3b), and PIPELINE's alpha rule (0 off).
   * Critique 2 B3 found the tracks at about half the target's energy: .18 and .9 held a tail lamp at .63 (at 1.6 the
   * brighter dashes leaned orange: red pixels (213, 74, 53) against the target's (182, 49, 41)).
   */
  streaks: 1, streakReflect: .24, streakPeak: 1.3, streakAlpha: 1,
  /**
   * Round 28 (real/lamp-image.ts): 1 images each lens through the wet road's own slopes, 0 the earlier painted column. Then
   * the slopes' gain, a lamp's strength over the radiance its lens is drawn at (a lens on film is far under the lamp's
   * real output), and a head lamp's share of that.
   */
  streakOptics: 1, streakRough: 1, streakSource: 2.4, streakHead: .8,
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
   * track from under the car). Keep the compressed tyres in shade. The first
   * flecks appear below the overhang, strengthening towards the lip.
   */
  streakGap: -.53, streakRise: .28,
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
const pipelineValues = realOptions('pipeline', {}) as Partial<Record<'tone' | 'exposure' | 'ssr' | 'shutter' | 'contrast' | 'saturation', number>>;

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

/**
 * How much of the day's sky light is on the road (0 night .. 1 day), for spray and smoke. The rain clouds' brightness in
 * light-moods.ts falls to almost its night level by dusk (daylight .45), long before the lamps and windows settle into
 * night. Reading the lamps' hour here gave Kyoto's and Aizu's evening spray the light of noon.
 */
export function skyLightShare(daylight: number): number {
  return Math.pow(THREE.MathUtils.clamp(((Number.isFinite(daylight) ? daylight : 0) - .46) / .46, 0, 1), 1.2);
}

/** The real spray's light (linear rgb on the mist) for the hour, into `out`; pure. */
export function realSprayLight(night: number, out: THREE.Color, options: Pick<CarsOptions, 'sprayNight' | 'sprayDay'> = carsOptions): THREE.Color {
  const n = THREE.MathUtils.clamp(Number.isFinite(night) ? night : 0, 0, 1);
  const level = THREE.MathUtils.lerp(Math.max(0, options.sprayDay), Math.max(0, options.sprayNight), n);
  return out.setRGB(level * .95, level, level * 1.08);
}

/** Tail lamps come on as the sun sets. The body and the driver keep their own daylight until
 * much later, so the lit lenses can already reflect in the twilight streets of Kyoto and Aizu. */
export function vehicleLampLevel(daylight: number, dawn = 0): number {
  const dark = 1 - THREE.MathUtils.smoothstep(Number.isFinite(daylight) ? daylight : 1, .22, .8);
  // On the pass the open sky is bright well before light reaches
  // the road. Carry the parking lights through that last bit of dawn.
  return Math.max(dark, .56 * THREE.MathUtils.smoothstep(Number.isFinite(dawn) ? dawn : 0, 0, 1));
}

/** World-side inputs of the layer, written by RaceWorld each frame while the real picture is on. */
export const carLayerInputs = {
  /** 0 day .. 1 night (world.ts: 1 - dusk). */
  night: 1, lampLevel: 1,
  /** Road wetness 0.6 damp .. 1 rain, and the rain 0-1. */
  wetness: 1, rain: 1,
  /** Mood daylight (0 night, .45 dusk, 1 day). */
  daylight: 0,
  /** The player's mover slot (the car the chase camera follows), -1 none. */
  player: 0,
  /** The output height (px) the layer last drew for. */
  outputHeight: 0,
  /** Per mover slot: livery colour (sRGB hex) and the stop lamps' light, 0-1 (brake-lamp.ts). */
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
  /** One bit per region proven empty for the composite and trace footprints. */
  readonly emptyBins?: Uint32Array;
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
  // Fine panel seams and the warm streetlights carried along the polished edges. The club strip stays above
  // the dark-glass remap so the lettering survives the reflection.
  carRimLamp: 1, carRimCabin: 1, carRimKeep: 0, carEdgeBeadKeep: 0, carPanelShade: .075, carEmblemCrisp: 2, carRearGlassDetail: 1,
  carEdgeStart: .1, carEdgeFull: .176, carStreakAmount: .075,
  carLobeKnee: .72, carLobeKeep: .31, carGlintRise: .125,
  carGlassFloor: .065, carGlassKeep: .52, carGlassChroma: .029, carGlassMax: .24,
  // Round 27: plates too small for the full lettering (the chunkier cells) still carry their serial in 3 x 5 figures.
  carPlateSerial: 2,
  // Round 27: the plate box from the rear plate alone (the procedural fleet's front and rear plates spanned the car).
  carRearPlate: 1,
  sceneSamples: CARS_DEFAULTS.msaa,
};

/** Round 27 (CARS): the real picture's tyre shadow draws its geometry's coarsest detail level; the full range after. */
export function coarseTyreShadow(mesh: THREE.Mesh, casing?: THREE.BufferAttribute): void {
  const before = mesh.onBeforeShadow, after = mesh.onAfterShadow;
  let fullIndex: THREE.BufferAttribute | null = null;
  mesh.onBeforeShadow = function (renderer, object, camera, shadowCamera, geometry, material, group) {
    before.call(this, renderer, object, camera, shadowCamera, geometry, material, group);
    const levels = detailLevels(geometry);
    if (!isRealPicture() || !levels || levels.length < 2) return;
    if (casing) {
      fullIndex = geometry.index;
      geometry.setIndex(casing);
      geometry.setDrawRange(0,casing.count);
      return;
    }
    const coarse = levels[levels.length - 1]!;
    geometry.drawRange.start = coarse.start; geometry.drawRange.count = coarse.count;
  };
  mesh.onAfterShadow = function (renderer, object, camera, shadowCamera, geometry, material, group) {
    if (fullIndex) { geometry.setIndex(fullIndex); fullIndex = null; }
    const full = detailLevels(geometry)?.[0];
    if (full && isRealPicture()) { geometry.drawRange.start = full.start; geometry.drawRange.count = full.count; }
    after.call(this, renderer, object, camera, shadowCamera, geometry, material, group);
  };
  // Register exactly the indices used by the live depth callback above.
  const coarse = detailLevels(mesh.geometry)?.at(-1);
  if (coarse && mesh.geometry.index && before === THREE.Object3D.prototype.onBeforeShadow &&
      after === THREE.Object3D.prototype.onAfterShadow) {
    const { start, count } = coarse, source = mesh.geometry.index.array;
    if (casing || start + count <= source.length)
      registerShadowIndex(mesh, casing ?? new THREE.BufferAttribute(source.subarray(start, start + count), 1));
  }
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
uniform vec4 layerBraking[${MAX_MOVERS / 4}];    // per mover slot: the stop lamps' light, 0-1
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
uniform vec3 layerWheelMotion[${MAX_MOVERS}];
uniform vec4 layerWheelHubs[${MAX_MOVERS}];
uniform mat4 layerToLocal[${MAX_MOVERS}];   // per mover slot: world to the car's own frame (the beads' lattice)
uniform sampler2D layerPoints;   // round 27, per mover slot (row): its LEVEL_POINTS on the art grid, two a texel (-1: none)
uniform vec4 layerAlbedo[${MAX_MOVERS / 4}];   // round 27, per mover slot: its livery's linear luminance
uniform vec4 layerFloor;         // round 27 (cars.bodyFloor): x the level held to, y the most it raises, z its share (day)
uniform float layerLevelExposure; // round 27: the exposure the light level is read under (the finish's)
uniform float layerDespeckle;    // round 27: 1 by day (cars.despeckle), 0 at night
uniform float layerLensHold;     // round 27: the lens's red hold by day (cars.lensHold x day)
uniform sampler2D layerPrint;
uniform vec4 layerPlateBox[${MAX_MOVERS}]; // rear plate, local x and y bounds
uniform vec3 layerFinish;        // concept detail, night and running lights
uniform vec4 layerOptic[${MAX_MOVERS}]; // inner and outer filament x, common y, signed profile
uniform float layerWater;
uniform vec4 layerLens[${MAX_MOVERS}]; // rear optics in local metres (inner abs(x), outer abs(x), lower y, upper y)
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
      // A positive id already guarantees a live mask. Read both bytes in
      // one tap. Often the next 40 cells are glass too, and their depth
      // belongs to the street or another car behind the pane.
      ivec2 owner = ivec2(texelFetch(cars, c, 0).rg * 255. + .5);
      if (owner.x != id) break;
      if (owner.y == 2) continue;
      vec4 data = artCarDepthData(c);
      if (data.w < .5 && data.x > 0.) { best = best > 0. ? min(best, data.x) : data.x; break; }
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
uniform vec4 layerStreetLights[4];
uniform vec3 layerStreetColour;
// The clear moulding rolls over at its top edge and wraps round the wing.
// Move an actual streetlamp's catch across it. Broaden the reflection as the
// cover shrinks on screen, preserving its energy across the upper bevel.
vec3 coverReflection(mat4 local, vec3 p, vec3 view, vec2 uv, float wrap, float footprint) {
  float bend = smoothstep(.55,1.,uv.y);
  vec3 normal = normalize(vec3(.27 * uv.x + .69 * wrap,.025 + .62 * bend,-1.));
  vec3 ray = reflect(-view,normal);
  ray.x *= sign(p.x);
  float energy = 0.;
  float blur = .011 + .26 * footprint * footprint;
  for (int i = 0; i < 4; ++i) {
    vec4 head = layerStreetLights[i];
    if (head.w <= 0.) continue;
    vec3 delta = (local * vec4(head.xyz,1.)).xyz - p;
    float d = max(dot(delta,delta),.01);
    float off = max(0.,1. - dot(ray,delta * inversesqrt(d)));
    energy += head.w * 154. / (92. + d) * exp2(-off / blur);
  }
  return mix(vec3(1.,.62,.36),layerStreetColour,.62) * energy * (.009 / blur);
}

${CAR_DETAILS_GLSL}
// The moulded web is only 5 mm wide. Its shadow covers a fraction of a
// cell at chase distance, with light still crossing the acrylic above it.
float lensWeb(float distanceToWeb, float foot) {
  return min(1., .005 / foot) * (1. - smoothstep(.001, .004 + .65 * foot, distanceToWeb));
}

// The unlit lamps have a dark bulb socket behind a fluted window. The
// lower lip of the stamped metal cup sees the sky. Its reflection travels
// behind the fixed bevel and the short ribs as the camera moves.
vec3 passiveLens(vec2 face, vec2 span, vec2 ray, float foot, bool amber) {
  float lip = -roundInset(face,.5 * span,min(.014,.24 * span.y));
  vec2 cup = (face - .031 * ray) * 2. / span;
  float r = length(cup);
  float blur = foot / min(span.x,span.y);
  float socket = 1. - smoothstep(.11,.45 + blur,r);
  float arc = 1. - smoothstep(.06,.26 + blur,abs(r - .65));
  float lower = clamp(.54 - .68 * cup.y - .38 * ray.x * cup.x,0.,1.);
  vec2 pitch = vec2(.021,.033);
  vec2 ribs = cos(face * (6.283 / pitch) - ray * vec2(3.,2.)) * (1. - smoothstep(.28 * pitch,.63 * pitch,vec2(foot)));
  float silver = .36 + .20 * lower - .28 * socket + (.09 + .42 * lower) * arc;
  silver *= 1. + .23 * ribs.x - .14 * ribs.y;
  float bead = lensWeb(abs(lip - .006),foot);
  float rubber = lensWeb(lip,foot);
  vec3 glass = amber ? vec3(.92,.418,.057) : vec3(.572,.603,.66);
  vec3 shine = amber ? vec3(.34,.226,.111) : vec3(.306,.312,.325);
  return (glass * silver + shine * bead * (.84 + .28 * ribs.y)) * (1. - .79 * rubber);
}

${CAR_WATER_GLSL}
// Cover and reflector detail rides on the vehicle. The layer omits the world surface pass, so the lens's
// coordinates come from its measured geometry and the same depth reconstruction as the rain beads.
vec3 layerOptics(ivec2 cell, int id, float depth, vec3 paint, inout float emitting, inout vec3 reflected,
                 inout float passiveCoverage) {
  vec4 lens = layerLens[id - 1];
  vec2 size = lens.yw - lens.xz;
  float pixel = max(artCellWorldSize(depth), .0001);
  if (size.x < 4. * pixel || size.y < 2. * pixel) return paint;
  mat4 local = layerToLocal[id - 1];
  vec3 p = (local * vec4(artWorldPosition(vec2(cell) + .5, depth), 1.)).xyz;
  vec2 uv = (vec2(abs(p.x), p.y) - lens.xz) / size;
  float on = layerFinish.z, brake = layerBrake(id);
  // The pass keeps its running lights on at dawn. Let their luminous
  // area and intensity fall with the actual filament level. A braking
  // car can still heat the whole reflector in direct sunlight.
  float heat = max(brake, .92 * sqrt(clamp(on,0.,1.)));
  float detail = smoothstep(4., 12., size.y / pixel);
  int side = max(artSupersample, 1);
  vec4 panel = texelFetch(sceneColor, cell * side + side / 2, 0);
  vec4 optic = layerOptic[id - 1];
  if (optic.w == 0.) optic = vec4(.19,.59,.61,1.);
  bool coupe = abs(optic.w) == 1.;
  bool twin = abs(optic.w) == 2.;
  bool circular = abs(optic.w) == 3.;
  float night = smoothstep(.12,.72,layerFinish.y) * detail;
  float tint = optic.w < 0. ? .65 : 1.;
  // The parts mask also covers the tailgate. A red livery never emits.
  bool metal = abs(panel.a - ${FITTING_ALPHA}) < .001 || abs(panel.a - ${TRIM_ALPHA}) < .001;
  if (abs(panel.a - ${ENAMEL_ALPHA}) < .001 || metal) {
    emitting = 0.;
    vec3 finish = artLinearToDisplay(panel.rgb * layerLevelExposure);
    // The coupe's separate nickel surround and the overhang above the
    // bumper catch the lamp at a grazing angle. Leave the plate lamps
    // and painted hatch alone even when the parts mask extends over them.
    if (coupe && detail > 0. && uv.x > 0. && uv.x < 1.) {
      float below = lens.z - p.y;
      if (metal) {
        float rim = min(abs(below),abs(p.y - lens.w));
        float strip = 1. - smoothstep(.002,.006 + pixel,abs(rim - .004));
        vec3 shine = mix(vec3(.32,.20,.16),vec3(.39,.40,.44),smoothstep(.48,.95,uv.y));
        finish += shine * strip * detail * (.89 - .54 * uv.x);
      } else if (below > 0. && below < .055) {
        float seal = 1. - smoothstep(.008,.05,below);
        float ends = smoothstep(.0,.07,uv.x) * (1. - smoothstep(.69,.85,uv.x));
        float spill = tint * max(.56 * on,brake);
        finish *= 1. - .66 * seal * detail;
        finish += vec3(.28,.021,.014) * spill * seal * ends * detail;
      }
    }
    return min(finish,vec3(.98));
  }

  // The moulded cover turns away at the wraparound corner. The bulb
  // sits 28 mm behind the cover, ahead of the silvered back of the cup.
  vec3 view = normalize((local * artCameraWorld[3]).xyz - p);
  view.x *= sign(p.x);
  float wrap = coupe ? smoothstep(.79,1.03,uv.x) : 0.;
  vec2 ray = vec2(view.x - .53 * wrap, view.y);
  vec2 glass = uv * size;
  // The coupe shares one atlas across the red, clear and amber
  // chambers. Refract the light on that continuous outer surface.
  vec3 bead = vec3(0.);
  if (coupe && layerWater > 0. && pixel < .009) {
    bead = coatBeads(p.xy,pixel / max(.43,abs(view.z)),.75 * layerWater);
    float drop = bead.z * (1. - smoothstep(.41,1.21,dot(bead.xy,bead.xy)));
    ray += .31 * drop * vec2(sign(p.x),1.) * bead.xy;
  }
  vec2 inner = glass - .028 * ray;
  // Filter each groove against its own projected pitch. The coarser
  // reflector blocks stay resolvable after their flute ridges disappear.
  float foot = pixel / max(.43,abs(view.z));
  vec2 phase = glass * vec2(211.,158.) + ray * vec2(2.6,1.9);
  vec2 ribs = cos(phase) * (1. - smoothstep(vec2(.007),vec2(.015,.02),vec2(foot)));
  float prism = .104 * ribs.x + .093 * ribs.y + .08 * ribs.x * ribs.y;
  // Sky reflected along the rolled upper shoulder. The shoulder turns
  // out towards the wing, so the brightest patch travels with the view.
  float ridge = uv.y - .89 + .18 * ray.y + .07 * wrap + .10 * (uv.x - .32) * (uv.x - .32);
  float shine = uv.x - .39 + 1.3 * ray.x;
  float gleam = exp2(-abs(ridge) * 34.) * detail * (.39 + 1.12 * exp2(-16. * shine * shine));
  vec3 catchLight = mix(vec3(.56,.59,.64),vec3(.395,.32,.25),on) * gleam;
  float lip = min(min(glass.y,size.y - glass.y),min(glass.x,size.x - glass.x));
  if (coupe) {
    // Two nickel returns just inside the rubber. The top sees a strip
    // of sky, the bottom the red throw from the reflector and dark road.
    float line = max(.003,.64 * foot);
    float roll = 1. - smoothstep(.0,line * 1.5,abs(lip - .008));
    vec3 edge = mix(vec3(.116,.088,.08),vec3(.36,.375,.395),uv.y);
    catchLight += edge * min(1.,.004 / line) * roll * detail;
  }
  bool corner = coupe && uv.x > .77;
  // The coupe's reversing glass is a fixed window in the lower red band.
  // Classifying it by colour alone turned it red at dusk or when braking.
  float split = .5 * (optic.x + optic.y);
  vec2 reversePane = (uv - vec2(split,.214)) * size;
  float rim = max(abs(reversePane.x) - .09 * size.x,abs(reversePane.y) - .206 * size.y);
  bool clearInsert = coupe && rim < 0.;
  // Separate full-height windows on the band cluster lie inboard of the
  // measured red glass. Brake spill can turn the palette sample red, so
  // use the model's actual aperture to identify each piece at night.
  float amberX = abs(p.x) - ${BAND_LENSES.amber.x}, clearX = abs(p.x) - ${BAND_LENSES.reverse.x};
  bool bandAmber = twin && abs(amberX) < ${BAND_LENSES.amber.width} * .5;
  bool bandClear = twin && abs(clearX) < ${BAND_LENSES.reverse.width} * .5;
  bool inBand = twin && night > 0. && uv.y > 0. && uv.y < 1. && uv.x < 0. && clearX > -${BAND_LENSES.reverse.width} * .5;
  bool window = inBand && (bandAmber || bandClear);
  if (inBand && !window) {
    emitting = 0.;
    return mix(paint * .74,vec3(.063,.049,.057),night);
  }
  vec2 pane = vec2(bandAmber ? amberX : clearX,glass.y - .5 * size.y);
  vec2 paneSize = vec2(bandAmber ? ${BAND_LENSES.amber.width} : ${BAND_LENSES.reverse.width},size.y);
  if (detail > 0. && on > 0. && (window || (lip > 0. && paint.r >= .22))) {
    vec2 localUv = window ? .5 + pane / paneSize : uv;
    reflected = coverReflection(local,p,view,localUv,wrap,foot / size.y) * (window ? night : detail) * on;
  }
  if (bead.z > 0.) {
    vec3 glint = vec3(.22,.17,.13) + reflected + vec3(.42,.045,.02) * heat;
    reflected = beadLight(reflected,glint,bead,.64);
  }
  if (paint.r < .22 || (!coupe && paint.r < 1.5 * paint.g) || corner || clearInsert || window) {
    emitting = 0.;
    bool shaped = night > 0. && (window || (lip > 0. && (corner || clearInsert)));
    if (paint.r < .22 && !shaped) return paint * .74;
    // The linear composite normally retains the original material on
    // unlit parts. Only replace the known clear and amber apertures. The
    // perimeter of the mask extends into the paint and the metal web.
    if (coupe && (corner || clearInsert)) passiveCoverage = detail * smoothstep(0.,foot,lip);
    // The pale insert and the amber turn signal are passive reflectors.
    // Keep them below the emitter threshold even under full braking.
    bool amber = corner || (!clearInsert && paint.b < .37 * paint.r);
    vec3 reflector = amber ? vec3(.85,.39,.065)
                          : mix(vec3(.65,.68,.72),vec3(.51,.46,.415),on);
    // A shaded return below the amber marker, with its own clear rim.
    float band = .71 + .13 * cos(inner.y * 91.) * detail;
    if (corner) {
      band *= .57 + .43 * smoothstep(.33,.57,uv.y);
      band += .18 * exp2(-abs(uv.y - .63) * 16.) * detail;
      float seam = min(abs(uv.y - .46) * size.y,abs(uv.x - .77) * size.x);
      band *= 1. - .60 * detail * lensWeb(seam, foot);
    }
    if (clearInsert) {
      // Silvered facets behind an uncoloured acrylic lip.
      float facet = cos(132. * (reversePane.x + .6 * reversePane.y) - 3. * ray.x);
      band += (.23 * facet + .19 * smoothstep(.0,.022,-reversePane.y)) * detail;
      band *= 1. - .58 * detail * lensWeb(-rim, foot);
    }
    vec3 insert = reflector * max(.04,band + prism - .18 * wrap);
    insert += vec3(.132,.024,.012) * heat * (1. - smoothstep(.22,.53,uv.y));
    vec3 base = paint.r < .22 ? paint * .74 : tint * insert + catchLight;
    if (shaped) {
      vec2 face = reversePane, span = size * vec2(.18,.412);
      if (window) {
        face = pane;
        span = paneSize;
      } else if (corner) {
        // The wraparound turn signal has a smaller, shaded return beneath it.
        bool top = uv.y > .46;
        face = (uv - vec2(.885,top ? .73 : .23)) * size;
        span = vec2(.23,top ? .54 : .46) * size;
      }
      vec3 silver = passiveLens(face,span,ray,foot,corner || bandAmber);
      if (corner) silver *= (.62 + .38 * smoothstep(.39,.55,uv.y)) * (1. - .33 * wrap);
      base = mix(base,tint * silver + catchLight,night);
    }
    return min(base,vec3(.971));
  }
  emitting = tint;
  // Lamp centres project through the glass as the view changes. Keep
  // recessed dividers and fine silvered returns fixed to the cover.
  vec2 centre = vec2(uv.x < split ? optic.x : optic.y, optic.z);
  vec2 axis = vec2(circular ? 1. : coupe ? .67 : .81,1.);
  vec2 delta = inner - centre * size;
  // The cup is fixed in the housing. Its lower wall picks up the sky,
  // leaving a dark socket and a shadow below the top of the bezel.
  float radius = min(size.y * (coupe ? .255 : .32), size.x * (optic.x == optic.y ? .42 : .17));
  vec2 bowl = (delta - .022 * ray) * axis;
  float radial = length(bowl);
  float arc = 1. - smoothstep(.04 * radius,.22 * radius + foot,abs(radial - .85 * radius));
  float facing = .5 - .5 * clamp((bowl.y + .42 * ray.x * bowl.x) / radius,-1.,1.);
  // The rear silvering is deeper than the flutes on the cover. Its
  // bright facets pass behind them as the camera moves off axis.
  float flute = cos(161. * bowl.x + 86. * bowl.y - 5. * ray.x) * (1. - smoothstep(.007,.02,foot));
  float tip = max(.0,.61 * flute + .39 * ribs.x);
  float silver = arc * (.15 + .85 * facing) * (.73 + .27 * flute) * detail;
  float glint = silver * tip * tip;
  float upper = smoothstep(.21,.52,uv.y);
  float shade = smoothstep(.92,1.44, radial / radius) * upper;
  float socket = (1. - smoothstep(.1,.76,radial / radius)) * detail;
  // Spread light through adjacent flutes as the stop filament heats.
  // Average the core over its footprint before it shrinks below a cell.
  float pool = radius * (.67 + .55 * brake) + .35 * foot;
  vec2 focus = axis * delta;
  float beam = exp2(-1.78 * dot(focus,focus) / (pool * pool));
  vec2 core = radius * (.20 + .11 * brake) * vec2(1.,.78);
  core *= mix(vec2(1.),vec2(1.14,.90),night);
  vec2 width2 = core * core + .32 * foot * foot;
  float filament = exp2(-dot(focus * focus,1. / width2)) * inversesqrt(width2.x * width2.y) * core.x * core.y;
  vec3 garnet = mix(vec3(.285,.024,.049),vec3(.534,.023,.047),upper);
  garnet *= max(.08,.86 - .32 * socket - (.16 * heat + .23 * shade) * detail + .93 * prism) * tint;
  garnet += vec3(.44,.117,.098) * silver * (1. - .67 * heat) * tint;
  // Distinct red running and stop levels, with only the filament tending
  // towards tungsten white. Silvery facets catch a little red in the dark.
  float transmission = mix(.08,1.,heat) * mix(tint,1.,.58 * heat);
  vec3 bulb = vec3(.98,.18,.053) * beam + vec3(.20,.094,.038) * silver;
  vec3 housing = garnet + transmission * bulb * (1. + .32 * brake + 1.08 * prism);
  // Light travels sideways along the ribs of a continuous red cover.
  // The coupé has separate silvered cups. Its divider confines the
  // running light to the small bowl until the stop filament comes on.
  if (!coupe) {
    float wing = exp2(-dot(focus * focus,vec2(.37,2.48)) / (radius * radius + foot * foot));
    float spread = transmission * heat * wing * (.74 + .26 * ribs.y * detail);
    housing += vec3(.154,.007,.004) * spread * (1. + .71 * brake);
  }
  if (night > 0.) {
    // Concentric steps on the rear face of the acrylic spread the hot
    // spot horizontally. Behind them the shoulder of the reflector turns
    // away into shadow, leaving a bright scallop below each filament.
    float shoulder = smoothstep(.68,1.12,radial / radius);
    float stepPitch = .49 * radius;
    float rings = cos(length(focus) * (6.283 / stepPitch)) * (1. - smoothstep(.26,.65,foot / stepPitch));
    float lobes = .63 + .37 * ribs.x;
    float flare = exp2(-dot(focus * focus,vec2(1.28,27.)) / (radius * radius + 5. * foot * foot));
    housing *= 1. - night * (.36 * shoulder + .18 * arc * (1. - facing) - .22 * rings * beam);
    housing += night * transmission * (vec3(.53,.168,.062) * silver * lobes + vec3(.25,.154,.067) * flare);
  }
  // Preserve a gradient across the lit reflector. The actual tungsten
  // filament and front surface highlights can still reach full white.
  float excess = max(0.,housing.r - .73);
  housing.r -= excess * excess / (.25 + excess);
  housing += vec3(.23,.20,.12) * glint * (.68 * tint + .87 * transmission);
  vec3 hot = mix(vec3(1.,.85,.47),vec3(1.,.94,.66),brake);
  housing = mix(housing, hot, min(1.,2. * filament * transmission));
  if (circular) lip = .5 * size.y - length(glass - centre * size);
  float cut = abs(uv.x - split) * size.x;
  if (optic.x == optic.y || circular) cut = 1.;
  if (twin && night > 0.) {
    // Each red cover rolls into the frame independently, stopping 2.5 mm
    // short of the centre web. Keep the light off the exposed corners.
    vec2 halfPane = size * vec2(.25,.5) - vec2(.00125,0.);
    float edge = -roundInset(glass - centre * size,halfPane,.014);
    lip = mix(lip,edge,night);
    float lower = 1. - smoothstep(.06,.44,uv.y);
    float bead = lensWeb(abs(edge - .006),foot);
    housing += night * bead * mix(vec3(.13,.058,.041),vec3(.41,.125,.057),lower) * tint;
  }
  if (coupe) {
    float dividerY = (uv.y - .42) * size.y;
    // Below the bulbs, the retroreflector sits behind a separate red
    // panel. It returns ambient light but cannot emit into the road.
    if (dividerY < 0.) {
      // Rows of corner prisms under the red acrylic. Alternate
      // faces return light as the angle to the camera changes.
      float facets = .67 + .13 * ribs.x - .12 * ribs.y + .16 * ribs.x * ribs.y + .14 * flute;
      vec3 ruby = vec3(.44,.043,.068) * facets * tint;
      ruby += vec3(.26,.044,.022) * transmission * smoothstep(-.065,.0,dividerY) * (.32 + .68 * beam);
      housing = mix(housing,ruby,detail);
      passiveCoverage = detail * smoothstep(0.,foot,lip);
      emitting = 0.;
    }
    cut = min(min(cut,abs(dividerY)),min(abs(rim),abs(uv.x - .77) * size.x));
  }
  housing *= 1. - .59 * detail * lensWeb(cut, foot);
  housing *= mix(1.,.33 + .67 * smoothstep(.001,.009 + pixel,lip),detail);
  float bevel = 1. - smoothstep(.001,.003 + pixel,abs(lip - .009));
  housing += vec3(.274,.092,.051) * bevel * detail * (.35 + .65 * uv.y);
  // Keep headroom below the inverse grade's shoulder. Clipping red
  // there strips the green out of a tungsten core, leaving a flat bar.
  return min(housing + catchLight * (.76 + .24 * beam),vec3(.971,1.,1.));
}

${WHEEL_EXPOSURE_GLSL}
// The left half of the atlas holds one registration per car. Keep the
// bilinear taps of both mip levels inside the correct row and away from
// the black field behind the badges on the right.
float plateSample(int id, vec2 uv, float width, float fallback) {
  float lod = max(0., log2(256. / width) - .5);
  vec2 inset = vec2(.5, 1.) * exp2(ceil(lod)) / 256.;
  uv = clamp(uv, inset, 1. - inset);
  vec2 at = vec2(.5 * uv.x, (float(id - 1) + uv.y) / float(${MAX_MOVERS}));
  float ink = textureLod(layerPrint, at, lod).r;
  // Even the darkest green has red = 46/255. An empty upload reads zero.
  return ink < .15 ? fallback : ink;
}

// Bright lacquer at a change of plane with a fine reflected stripe across the glass. Glass uses the
// world ray so the reflection moves as the vehicle turns. Reserve the marked cells for the club lettering.
vec3 layerIllustration(ivec2 c, int id, int kind, float depth, vec3 paint, vec3 light, bool pane) {
#ifdef SORA_LINEAR_CARS
  vec4 mark = vec4(0.);
#else
  vec4 mark = texelFetch(marks, c, 0);
#endif
  ivec2 up = artClamp(c + ivec2(0, 1)), down = artClamp(c - ivec2(0, 1));
  float night = layerFinish.y;
  if (id == 0) {
    // The fabric sits in open shade. Temper the old palette highlights
    // against the dusk fill, leaving the rail to cover the figure normally.
    float l = layerLum(paint);
    vec3 cloth = mix(vec3(l), paint, .62) * mix(.91,.68,night);
    cloth += vec3(.062,.071,.088) * (1. - smoothstep(.0,.22,l));
    return layerRadiance(cloth);
  }
  int part = artCarFeature(c);
  int side = max(artSupersample, 1);
  vec4 panel = texelFetch(sceneColor, c * side + side / 2, 0);
  // A headlamp is already linear radiance. Quantising and inverting the
  // display curve flattened its glass and drove much of it to peak white.
  if (abs(panel.a - ${BEAM_ALPHA}) < .001) return panel.rgb * (layerLevelExposure / layerExposure);
  mat4 frame = layerToLocal[id - 1];
  vec3 camera = (frame * artCameraWorld[3]).xyz;
  if (camera.z > 2.1 && layerSpan[id - 1].w > 1.5) {
    vec3 p = (frame * vec4(artWorldPosition(vec2(c) + .5, depth), 1.)).xyz;
    // Project onto the flat mount before returning the finish of the ducts
    // behind it. At an oblique angle they would cover part of the lettering.
    float px = max(artCellWorldSize(depth), .001);
    if (p.z > 1.36 && p.y < .67 && px < .016 && layerPlateBox[id - 1].z > layerPlateBox[id - 1].x) {
      vec2 plate = mix(camera.xy, p.xy, (camera.z - 2.094) / max(camera.z - p.z,.001));
      plate.y -= layerSpan[id - 1].z + .332;
      float edge = roundInset(plate,vec2(.165,.079),.009);
      if (edge < .009) {
        vec2 uv = clamp(.5 + plate / vec2(.33,.158),0.,1.);
        float ink = plateSample(id, uv, .33 / px, .96);
        vec3 paper = mix(vec3(.74,.67,.638),vec3(.629,.509,.472),night);
        vec3 plaque = mix(vec3(.066,.106,.115),paper * (.79 + .27 * uv.y),smoothstep(.16,.89,ink));
        return layerRadiance(mix(plaque,vec3(.061,.038,.095),smoothstep(-px,.003,edge)));
      }
    }
  }
#ifdef SORA_LINEAR_CARS
  if (wheelSurface(panel.a)) return max(exposeWheel(c,id,depth,panel),vec3(0.)) * (layerLevelExposure / layerExposure);
  if (part != 2 || abs(panel.a - ${FITTING_ALPHA}) < .001 || abs(panel.a - ${TRIM_ALPHA}) < .001) {
    if (camera.z < -.25 && layerSpan[id - 1].w > 1.5 && (kind == 2 || part == 3 || abs(panel.a - ${GLASS_ALPHA}) < .001))
      return rearWindow(c, id - 1, light, night, layerBrake(id), panel.rgb);
    return light;
  }
#else
  // Keep the physical plate rim, registration seal and lamp glasses clear
  // of the broader lettering mask.
  if (wheelSurface(panel.a))
    return layerRadiance(artLinearToDisplay(exposeWheel(c,id,depth,panel) * layerLevelExposure));
  if (abs(panel.a - ${TRIM_ALPHA}) < .001) return layerRadiance(artLinearToDisplay(panel.rgb * layerLevelExposure));
  if (abs(panel.a - ${FITTING_ALPHA}) < .001 || abs(panel.a - ${CABIN_ALPHA}) < .001)
    return layerRadiance(artLinearToDisplay(panel.rgb * layerLevelExposure));
  // The measured shell has a rendered interior and surface-bound heating grid.
  // The broad cabin mask also covers painted pillars and the club transfer.
  if (abs(panel.a - ${GLASS_ALPHA}) < .001 || (layerSpan[id - 1].w > 1.5 && (pane || part == 3 || kind == 2))) {
    vec3 physical = layerRadiance(artLinearToDisplay(panel.rgb * layerLevelExposure));
    if (layerSpan[id - 1].w < 1.5) return physical;
    return rearWindow(c, id - 1, physical, night, layerBrake(id), panel.rgb);
  }
  // The front view shows the real seated driver through the windscreen. Keep the shaded
  // skin, hair cards, clothing and the lamp prisms out of the rear-window palette.
  if (camera.z > .25) {
    vec3 p = (frame * vec4(artWorldPosition(vec2(c) + .5, depth), 1.)).xyz;
    vec3 surface = artLinearToDisplay(panel.rgb * layerLevelExposure);
    if (pane || part == 3 || kind == 2) {
      vec3 tinted = mix(vec3(.104,.082,.175), vec3(.084,.073,.147), night);
      // Ink the upper seal and two sides of the windscreen. Most of the reflected
      // light comes from the curved glazing in the geometry pass.
      bool seal = artCarId(up) != id || artCarFeature(up) != 3;
      vec3 paneColour = max(tinted, surface);
      if (part == 3 && seal) paneColour *= vec3(.63,.57,.69);
      return layerRadiance(min(vec3(.92), paneColour));
    }
    // Legacy untagged surfaces and loose body parts still use the
    // placement fallback. The fitted cover was resolved above.
    // Kakeru's pop-ups sit aft of the usual headlamp plane. Use the
    // existing model row to keep their hot filaments out of the ink pass.
    bool kakeruPod = layerGarnish[id - 1].w == ${badgeNames.indexOf('kakeru') + 1}.
      && p.z > ${BODY_SPECS.kakeru.head.z} && abs(p.x) > ${BODY_SPECS.kakeru.head.x[0]} && abs(p.x) < ${BODY_SPECS.kakeru.head.x[1]};
    if (p.z > .87 && p.y > .58 && panel.a > .81 && (p.z > 1.62 || abs(p.x) < .31 || kakeruPod))
      return layerRadiance(min(surface, vec3(1.)));
  }
#endif
  if (part == 2) {
    // Low-gloss enamel, dark green lettering and the narrow steel lip. A plate has its own small lamp.
    float lamp = layerFinish.z;
    vec3 face = mix(vec3(.845,.804,.772),vec3(.665,.639,.561),smoothstep(.05,.76,lamp));
    vec4 box = layerPlateBox[id - 1];
    float width = (box.z - box.x) / max(artCellWorldSize(depth), .0001);
    // At race distance the parts stage already holds the car's own
    // compact serial. Crossfade to the filtered lettering as it resolves.
    vec3 compact = face;
    if (mark.r > .5) compact = vec3(.125, .083, .122);
    else if (mark.g > .3) compact = vec3(.13, .19, .19);
#ifndef SORA_LINEAR_CARS
    else if (texelFetch(marks, up, 0).r > .5) compact *= .74;
#endif
    float detail = smoothstep(14., 22., width);
    if (detail > 0. && box.w > box.y) {
      vec3 p = (layerToLocal[id - 1] * vec4(artWorldPosition(vec2(c) + .5, depth), 1.)).xyz;
      vec2 uv = (p.xy - box.xy) / (box.zw - box.xy);
      if (p.z < 0. && all(greaterThan(uv, vec2(0.))) && all(lessThan(uv, vec2(1.)))) {
        float ink = plateSample(id, vec2(1. - uv.x, uv.y), width, mark.g > .3 ? .18 : .96);
        float pool = 1. - smoothstep(.0, .63, length(vec2((uv.x - .5) * 1.4, 1. - uv.y)));
        // The coupe has a lamp on each side of the recess. Their cones
        // fall inwards across the enamel and leave a soft shadow at the top.
        if (layerSpan[id - 1].w > 1.5)
          pool = 1. - smoothstep(.0, .65, length(vec2(.5 - abs(uv.x - .5), uv.y - .56)));
        vec3 paper = face * (.81 + .18 * uv.y) + vec3(.21,.158,.098) * pool * lamp;
        vec3 plaque = mix(vec3(.068, .102, .118), paper, smoothstep(.21, .93, ink));
        // The pair of fasteners lie outside the type, in the top corners of the plate.
        vec2 offset = vec2(abs(uv.x - .5), uv.y - .5) * (box.zw - box.xy) - vec2(.105,.048);
        float pixel = (box.z - box.x) / width;
        float screw = 1. - smoothstep(.007 - .5 * pixel, .007 + .5 * pixel, length(offset));
        plaque = mix(plaque, vec3(.135,.084,.092) + .49 * smoothstep(.001,.006,offset.y), screw);
        return layerRadiance(mix(compact, plaque, detail));
      }
      if (p.z < 0.) {
        // The parts mask extends into the mounting recess. Draw the rolled
        // metal return at its actual width, following the plate's four corners.
        float px = (box.z - box.x) / width;
        vec2 halfSize = .5 * (box.zw - box.xy);
        vec2 centre = p.xy - .5 * (box.zw + box.xy);
        float rim = roundInset(centre, halfSize, .008);
        float edge = coachLine(rim - .003, .003, px);
        float top = smoothstep(-halfSize.y,halfSize.y,centre.y);
        vec3 trim = vec3(.044,.048,.054) + vec3(.108,.099,.093) * (1. - smoothstep(.011,.026,rim));
        trim += mix(vec3(.125,.125,.132), vec3(.41,.366,.316), top) * edge;
        // Outside the rolled edge recover the actual bumper. The broad
        // classification mask must not turn its cornice into black plastic.
        float painted = smoothstep(.018,.03,rim);
        vec3 recess = mix(layerRadiance(trim),min(panel.rgb,vec3(.42)) * .58,painted);
        return mix(layerRadiance(compact), recess, detail);
      }
    }
    return layerRadiance(compact);
  }
#ifdef SORA_LINEAR_CARS
  return light;
#else
  // The lower-resolution cars mark wet glass catches and runs with .6. Blend these
  // through the rear screen, or their tiny cores clip to white at this scale.
  if (part == 3 && abs(mark.g - .6) < .01) {
    vec3 catchLight = min(light, layerRadiance(vec3(.42,.377,.322)));
    return mix(rearWindow(c, id - 1, catchLight, night, layerBrake(id), panel.rgb), catchLight, .16);
  }
  if (pane || part == 3) return rearWindow(c, id - 1, light, night, layerBrake(id), panel.rgb);
  // The parts pass has already fitted the master roundel to the roof and
  // sampled its narrow strokes. Keep those samples out of the night lift.
  if (kind == 1 && part == 0 && abs(mark.g - .6) < .01) {
    vec3 p = (frame * vec4(artWorldPosition(vec2(c) + .5, depth), 1.)).xyz;
    if (p.y - layerSpan[id - 1].z > 1.07 && abs(p.x) < .58) {
      // Transfer and clear coat share the same incident illumination.
      vec3 inkLight = artLinearToDisplay(panel.rgb * layerLevelExposure);
      vec3 ivory = mix(vec3(.88,.859,.834),vec3(.562,.566,.59), layerFinish.z);
      ivory = mix(ivory, clamp(inkLight, .49 * ivory, 1.13 * ivory), .47);
      float white = smoothstep(.17,.76,paint.g);
      return layerRadiance(mix(vec3(.82,.063,.087) * ivory.r,ivory,white));
    }
  }
  // Real paint already carries a filtered specular lobe. A second palette
  // highlight on those same cells turned the silhouette into a bright wire.
  bool enamelPanel = abs(panel.a - ${ENAMEL_ALPHA}) < .001;
  if (kind != 1 || part != 0 || (!enamelPanel && (mark.g > .3 || mark.b > .5))) return light;
  vec3 n = texelFetch(normals, c, 0).xyz;
  bool own = artCarId(down) == id;
  bool cut = own && n.y > .42 && (texelFetch(normals, down, 0).y < .42 || artCarKind(down) == 2);
  vec3 ink = vec3(.056, .062, .076);
  vec3 gloss = vec3(.0);
  if (cut && mark.r < .5) gloss = vec3(.39, .282, .204) * smoothstep(.28, .8, n.y);
  if (artCarId(up) == id && artCarFeature(up) == 1) gloss = vec3(.49, .075, .065) * layerFinish.z;
  // One continuous line where a low rubber bumper catches the sky over the tyre shadows.
  if (own && n.y < .35 && texelFetch(normals, down, 0).y < -.5 && n.y > -.25)
    gloss = max(gloss, vec3(.165, .1, .18));
  vec3 base = max(light, layerRadiance(ink));
  // Keep the model shader's smooth panel shading all the way to the composite. Quantised ink
  // and the separate decal/plate passes retain their fine outlines and type.
  if (enamelPanel) {
    vec3 enamel = artLinearToDisplay(panel.rgb * layerLevelExposure);
    // The detailed coupe has actual folded edges, door gaps and flared
    // arches. The generic shell lines would make a second displaced seam.
    if (layerSpan[id - 1].w > 1.5) return layerRadiance(enamel);
    if (mark.r > .5) enamel = mix(enamel, ink, .086);
    base = layerRadiance(enamel);
    gloss *= .29;
  }
  return bodywork(c, id - 1, depth, base, gloss, n);
#endif
}
void layerMain() {
  ivec2 cell = artCell();
  int id = artCarId(cell);
  vec4 data = artCarDepthData(cell);
  bool inhabitant = id == 0 && data.w < .5 && layerInhabitants > .5;
  if (id == 0 && !inhabitant) { outColour = vec4(0.); outRadiance = vec4(0.); outDepth = vec4(0.); return; }
#ifdef SORA_LINEAR_CARS
  // Keep the material sample and its surface tag together. Only the fitted
  // lamps and stamped details have artwork authored in display space.
  int side = max(artSupersample, 1);
  vec4 panel = texelFetch(sceneColor, cell * side + side / 2, 0);
  vec3 hdr = side == 1 ? panel.rgb : texelFetch(resolvedColor, cell, 0).rgb;
  vec3 radiance = max(hdr, vec3(0.)) * (layerLevelExposure / layerExposure);
  vec3 lit = radiance;
  vec3 display = vec3(0.);
  int kind = id > 0 ? artCarKind(cell) : 0;
#else
  vec3 display = texelFetch(image, cell, 0).rgb;
  vec3 radiance;
  vec3 lit = texelFetch(resolvedColor, cell, 0).rgb;
  int kind = id > 0 ? artCarKind(cell) : 0;
  if (id > 0 && kind == 1 && layerDespeckle > .5 && artCarFeature(cell) == 0 && layerFeature(cell, id, kind, display) == 0) {
    vec4 own = texelFetch(marks, cell, 0);
    if (own.r <= .5 && own.g <= .3 && own.b <= .5) display = layerDespeckled(cell, id, display);
  }
  if (id > 0 && layerLensHold > 0. && artCarFeature(cell) == 1) {
    // Round 27 (cars.lensHold): by day the lens keeps its red where the key washed it toward orange-white; a braking
    // car's lit lens is left (its bulb's warm-white core is the lamp's).
    float r = max(display.r, .01);
    float amber = (1. - smoothstep(.12, .2, display.b / r)) * smoothstep(.42, .5, display.g / r) * (1. - smoothstep(.75, .85, display.g / r));
    float lens = smoothstep(.12, .3, display.r - display.b) * (1. - smoothstep(.9, .97, display.g / r)) * (1. - amber);
    display = mix(display, vec3(display.r, min(display.g, display.r * .2), min(display.b, display.r * .16)),
      lens * layerLensHold * (1. - clamp(layerBrake(id), 0., 1.)));
  }
#endif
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
  float emitting = 1.;
  float passiveCoverage = 0.;
  vec3 reflected = vec3(0.);
  if (layerFinish.x > .5 && id > 0 && id <= ${MAX_MOVERS} && artCarFeature(cell) == 1) {
#ifdef SORA_LINEAR_CARS
    display = artLinearToDisplay(radiance * layerExposure);
#endif
    display = layerOptics(cell, id, depth, display, emitting, reflected, passiveCoverage);
#ifdef SORA_LINEAR_CARS
    if (emitting > 0.) radiance = layerRadiance(display);
    else if (passiveCoverage > 0.) radiance = mix(radiance,layerRadiance(display),passiveCoverage);
  } else if (id > 0 && id <= ${MAX_MOVERS}) {
    radiance = layerIllustration(cell, id, kind, depth, display, radiance, kind == 2);
  }
  lit = radiance;
#else
  }
  float bodyLift = 1.;
  bool behindGlass = false;
  if (id > 0 && kind == 1 && layerLum(display) > .06 && (artCarFeature(cell) == 0 || (layerFinish.x <= .5 && artCarFeature(cell) == 2))) {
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
    }
  }
  radiance = layerRadiance(display);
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
  if (layerFinish.x > .5 && (id == 0 || artCarFeature(cell) != 1))
    radiance = layerIllustration(cell, id, kind, depth, display, radiance, behindGlass);
#endif
  if (layerFinish.x > .5 && id > 0 && kind == 1 && id <= ${MAX_MOVERS} && depth < 22.)
    radiance = rearGarnish(cell, id - 1, depth, radiance);
  float emission = 0., bulbCell = 0.;
  if (id > 0 && artCarFeature(cell) == 1) {
    // A lit rear lens: the finished cell's colour decides what it is (red lens, warm bulb, dark housing, pale insert).
    // The cell keeps the colour the finish drew (deep red under the frame's tone map; a hotter lens turns salmon), lifted
    // a little under braking; the reflections see the lamp as the light it is, as bright as the finish drew the lens
    // (lit tone #ec2427 full, the shade tone #a9141b about a third), bulbs hotter.
    float red = smoothstep(.3, .75, display.r) * smoothstep(1.8, 3.2, display.r / max(max(display.g, display.b), .04));
    // A white reflection in the clear lens emits no light.
    bulbCell = smoothstep(.8, .95, display.r) * smoothstep(.4, .6, display.g) * smoothstep(.055, .24, display.r - display.b);
    float braking = layerBrake(id);
    float level = mix(layerLamp.x, max(layerLamp.x, layerLamp.y), braking) * layerLamp.w * emitting;
    float lens = level * pow(clamp(display.r / .925, 0., 1.2), 3.) * red;
    if (emitting == 0.) bulbCell = 0.;
    float hot = level * layerLamp.z * bulbCell;
    // Store emitted energy independently of the road reflection switch.
    // The display uses it only on lit cells, preserving paint and plate whites.
    emission = max(lens, hot) * max(layerFinish.z, braking);
    if (layerLampReflect <= 0.) lit = radiance * layerLampMirror;
    else {
      radiance *= 1. + .5 * braking * max(red, bulbCell);
      vec3 light = max(vec3(1., .045, .03) * lens, vec3(1., .42, .2) * hot);
      lit = max(max(lit, radiance), light * layerLampReflect);
    }
  }
  if (id > 0 && artCarFeature(cell) == 1 && layerBeads.w > 0.) {
    // Critique 2 D: the bulb cells (the finish's warm centre and cream core) burn hotter than the lens round them.
    radiance *= 1. + layerBeads.w * bulbCell;
  }
  if (id > 0 && artCarFeature(cell) == 1 && layerPartLift.z > 0.) {
    // Critique 3 D (cars.lensDeep, x night): the lens's red cells round the bulbs a little deeper, the bulbs as they are.
    float lensRed = smoothstep(.3, .75, display.r) * smoothstep(1.8, 3.2, display.r / max(max(display.g, display.b), .04));
    radiance *= 1. - layerPartLift.z * lensRed * (1. - bulbCell);
  }
  // The front-surface reflection of a passing streetlamp is already
  // linear. Keep it out of the bulb mask and the inverse tone map.
  radiance += reflected;
#ifndef SORA_LINEAR_CARS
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
    // The close surface shaders already refract the light in their own
    // drops. Keep the single-cell approximation for unresolved surfaces.
    if (share > 0. && id <= ${MAX_MOVERS}) {
      int side = max(artSupersample, 1);
      float alpha = texelFetch(sceneColor, cell * side + side / 2, 0).a;
      if (abs(alpha - ${CABIN_ALPHA}) < .001 || abs(alpha - ${BEAM_ALPHA}) < .001) share = 0.;
      if (abs(alpha - ${ENAMEL_ALPHA}) < .001 || abs(alpha - ${GLASS_ALPHA}) < .001 || abs(alpha - ${TRIM_ALPHA}) < .001)
        share *= smoothstep(.004,.014,artCellWorldSize(depth));
    }
    if (share > 0. && depth > 0. && id <= 8) {
      float size = artCellWorldSize(depth);
      mat4 toLocal = layerToLocal[id - 1];
      vec3 local = (toLocal * vec4(artWorldPosition(vec2(cell) + .5, depth), 1.)).xyz;
      vec3 ray = normalize(mat3(toLocal) * artWorldRay(vec2(cell) + .5));
      bool hit = layerBeadHit(local, ray, size, share, layerBeads.z);
      if (hit) {
        // A drop is subpixel and reflects its surroundings. Do not paint
        // opaque white points over dark glass, especially in a tunnel.
        vec3 glint = layerRadiance(layerBeadLevel * (feature == 3 ? vec3(.61,.65,.72) : vec3(.98,.95,.88)));
        float coverage = .29 * (1. - smoothstep(.009, .025, size));
        radiance += max(vec3(0.), glint - radiance) * coverage;
      }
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
#endif
  // Use the actual UVs and surface depth on each fitted cover.
  // Hand back to the integrated light of the cluster as it recedes.
  if (layerFinish.x > .5 && id > 0 && id <= ${MAX_MOVERS} && layerSpan[id-1].w == 1.) {
    float pixel = artCellWorldSize(depth);
    if (pixel < .009) {
      int scale = max(artSupersample,1);
      vec4 cover = texelFetch(sceneColor,cell * scale + scale / 2,0);
      bool stop = abs(cover.a - ${STOP_GLASS_ALPHA}) < .001;
      if (stop || abs(cover.a - ${PASSIVE_GLASS_ALPHA}) < .001) {
        float close = 1. - smoothstep(.003,.009,pixel);
        vec3 glass = cover.rgb * (layerLevelExposure / layerExposure) + reflected;
        radiance = mix(radiance,glass,close);
        float heat = stop ? max(layerFinish.z,layerBrake(id)) : 0.;
        float power = clamp((cover.r - max(cover.g,cover.b))*layerLevelExposure,.0,1.);
        float level = mix(layerLamp.x,max(layerLamp.x,layerLamp.y),layerBrake(id));
        float light = heat * power * level * layerLamp.w;
        emission = mix(emission,light,close);
        vec3 mirror = layerLampReflect > 0. ? max(glass,vec3(1.,.045,.03)*light*layerLampReflect)
                                          : glass * layerLampMirror;
        lit = mix(lit,mirror,close);
      }
    }
  }
  // Put the cars and the pedestrians in the same air as the street.
  // Match the extinctions in the finish, including reflected vehicles.
  if (layerFinish.x > .5) {
    float night = layerFinish.y;
    // The fitted lens returns a display colour. Put the radiance from
    // its lit area back above diffuse white before the scene's bloom.
    // Use the masked beam after the close-up handoff, so neither a
    // reverse light nor red body paint can become an emitter.
    if (emission > 0.) {
      float beam = emission / (7. + emission);
      // The dim web between bulbs already attenuates the image.
      // Amplify the transmitted spectrum so that the web and the
      // different colours of light from the silvered bowl survive.
      float hot = smoothstep(.11,.26,radiance.g * layerExposure);
      radiance += max(radiance,vec3(0.)) * vec3(2.93,1.24*hot,.48*hot) * (1. + .38*night) * beam;
    }
    vec3 air = mix(vec3(.246,.217,.211),vec3(.020,.028,.047),night) / layerExposure;
    float depthShare = 1. - exp2(-.011 * max(depth - 5., 0.));
    float haze = depthShare * mix(.28,.39,night);
    radiance = mix(radiance, air, haze);
    lit = mix(lit, air, haze);
  }
  outColour = vec4(radiance, 1.);
  outRadiance = vec4(lit, 1.);
  outDepth = vec4(depth, float(id), float(kind), emission);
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
  const emptyBins = new Uint32Array(32);
  let drawsTiles = false;
  const gridFor = (width: number, height: number) => {
    const next = carLayerGrid(width, height, options.gridRows, options.supersample);
    return current && sameLayerGrid(current, next) ? current : (current = next);
  };
  const linear = () => options.linear > 0 && options.illustration > .5;
  let primeFleet = false;
  const pass = createPixelArtPass(renderer, {
    grid: gridFor, cells: () => drawsTiles ? tiles : null,
    linearExport: () => linear() ? exportStage : null,
    beforeClear(scene, camera) {
      if (!primeFleet) return;
      primeFleet = false;
      warmSurfaceDraws(renderer, scene, camera, movers);
    },
  });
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
    ...lensLighting,
    layerWater: { value: 0 },
    layerExposure: { value: 1 }, layerGrade: { value: new THREE.Vector2(1, 1) }, layerTone: { value: 0 }, layerLampReflect: { value: 1 },
    layerLift: { value: 1 }, layerLampMirror: { value: .25 }, layerPartLift: { value: new THREE.Vector3(1, 1, 0) },
    layerPlateTint: { value: new THREE.Vector3(1, 1, 1) }, layerPaneTint: { value: new THREE.Vector3(1, 1, 1) },
    layerGlassSky: { value: new THREE.Vector4() },
    layerFinish: { value: new THREE.Vector3() },
    layerPrint: { value: printedPlates() },
    layerWheelMotion: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector3()) },
    layerWheelHubs: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerWheels: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerSeams: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerGarnish: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerHatch: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerSpan: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerPlateBox: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerOptic: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerLens: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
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
  let linearMaterial: THREE.RawShaderMaterial | null = null;
  const exportStage: PixelArtStage = {
    name: 'carExport', enabled: true,
    setSize(grid) { output.setSize(grid.artWidth, grid.artHeight); },
    render(frame: PixelArtFrame) {
      if (linear()) {
        linearMaterial ??= stageMaterial('SORA linear car layer', frame.uniforms,
          '#define SORA_LINEAR_CARS\n' + EXPORT_FRAGMENT, exportUniforms);
        frame.draw(linearMaterial, output);
        return;
      }
      // Round 27: each car's light level on its own cells first (cars.bodyFloor), then the export reads it.
      exportMaterial ??= stageMaterial('SORA real car layer export', frame.uniforms, EXPORT_FRAGMENT, exportUniforms);
      frame.draw(exportMaterial, output);
    },
    dispose() { linearMaterial?.dispose(); exportMaterial?.dispose(); levelPoints.dispose(); exportUniforms.layerPrint.value?.dispose(); },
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
    layerWheelMotion: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector3()) },
    layerWheelHubs: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerWheels: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerSeams: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerGarnish: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerHatch: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerSpan: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerPlateBox: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerOptic: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
    layerLens: { value: Array.from({ length: MAX_MOVERS }, () => new THREE.Vector4()) },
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
  let batches = new CarBatches(movers);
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
    fleetChanged = true;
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
  own.onAfterRender = () => batches.restore();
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
  // Local part lists and bounds follow the fleet, independently of the
  // hide plan. A streaming city can attach dozens of chunks or finish a
  // light census without moving a single panel within its car.
  let fleetChanged = true;
  let parts: { mesh: THREE.Mesh; mover: THREE.Object3D }[] = [];
  let visibility: CarVisibility[] = [];
  const sphere = new THREE.Sphere(), eye = new THREE.Vector3();
  function readParts() {
    parts = [];
    visibility = movers.map(mover => new CarVisibility(mover));
    for (const mover of [...movers, ...parkedMovers]) mover.traverse(object => {
      if ((object as THREE.Mesh).isMesh && !(object as THREE.SkinnedMesh).isSkinnedMesh
        && !(object.parent as THREE.LOD | null)?.isLOD && !ALWAYS_DRAWN.test(object.name)) parts.push({ mesh: object as THREE.Mesh, mover });
      if ((object as THREE.Mesh).isMesh) singlePassCover(object as THREE.Mesh);
    });
  }
  /** Hide the movers' parts smaller than `cells` art cells (radius) seen by `camera`; pushes them to `hidden`. */
  function dropFarParts(camera: THREE.Camera, cells: number, hidden: THREE.Object3D[]) {
    const source = camera as THREE.PerspectiveCamera;
    if (!source.isPerspectiveCamera || !current) return;
    const perUnit = current.artHeight * source.zoom / (2 * Math.tan(THREE.MathUtils.degToRad(source.fov) / 2));
    for (const car of visibility) car.hide(source, perUnit, cells, hidden);
    eye.setFromMatrixPosition(camera.matrixWorld);
    for (const { mesh, mover } of parts) {
      if (!mesh.visible || !mover.visible) continue;
      const geometry = mesh.geometry;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      sphere.copy(geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld);
      const distance2 = eye.distanceToSquared(sphere.center);
      if (distance2 > sphere.radius ** 2 && (sphere.radius * perUnit) ** 2 < cells * cells * distance2) { mesh.visible = false; hidden.push(mesh); }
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
  const panels = new WeakMap<THREE.Object3D, { motion: WheelExposure | undefined; wheels: THREE.Vector4; seams: THREE.Vector4; garnish: THREE.Vector4; optic: THREE.Vector4; offset: number; coupe: boolean; sleeve: boolean }>();
  const rearWindows = new WeakMap<THREE.Object3D, ReturnType<typeof measureCarParts>['glass']>();
  const plateBoxes = new Map<THREE.Object3D, THREE.Vector4>(), lensBoxes = new Map<THREE.Object3D, THREE.Vector4>();
  const lensPoint = new THREE.Vector3(), lensUV = new THREE.Vector2();
  function readBoxes() {
    moverBoxes.clear(); bodyBoxes.clear(); lensBoxes.clear(); plateBoxes.clear();
    for (const mover of [...movers, ...parkedMovers]) {
      if (mover === vacant) continue;
      // The parts' frames from the mover's own (a mover added this frame has not been through a render yet).
      mover.updateWorldMatrix(false, true);
      const box = new THREE.Box3(), inverse = new THREE.Matrix4().copy(mover.matrixWorld).invert();
      const lens = new THREE.Box2(), plate = new THREE.Box2(), windows = new THREE.Box3();
      let hasShelfLamp = false;
      mover.traverse(object => {
        if (object.userData.asset && !panels.has(mover)) {
          const coupe = object.userData.asset === 'Toyota AE86 Sprinter Trueno Zenki';
          const body = BODY_SPECS[object.userData.build?.body as ProceduralBody];
          if (coupe || body) {
            const wheels = coupe ? HACHIROKU_FRAME.wheels : body.wheels;
            const door = coupe ? HACHIROKU_FRAME.doors[0]! : body.panels.doors[0]!;
            const offset = object.getObjectByName('Body')?.position.y ?? 0;
            const garnish = new THREE.Vector4(0,0,0,0);
            if (body) {
              const [bottom, top] = body.tailLamps.y;
              const row = badgeNames.indexOf(body.id) + 1;
              garnish.set(body.tail, (bottom + top) / 2 + offset, top - bottom, body.tailLamps.kind === 'blocks' ? -row : row);
            }
            panels.set(mover, {
              motion: wheelExposure(object),
              garnish, optic: rearLampOptics(coupe ? 'coupe' : body.tailLamps.kind, object.userData.build?.tails === 'smoked'),
              offset, coupe, sleeve: !!object.getObjectByName('Exhaust sleeve'), wheels: new THREE.Vector4(wheels.rear, wheels.front, wheels.radius, wheels.arch),
              seams: new THREE.Vector4(door[0], door[1], coupe ? -1.847 : body.tail + .091, coupe ? .51 : body.bumpers.rear[1]),
            });
          }
        }
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        worldBox.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
        box.union(worldBox);
        // Both rear covers can be batched together. Fold their vertices into one side in the vehicle's frame.
        const part = carPartMaterialName(mesh.material);
        if (part === 'Shelf speakers and stop lamp') hasShelfLamp = true;
        if (part === 'Windows') windows.union(worldBox.copy(mesh.geometry.boundingBox!).applyMatrix4(bodyRelative.multiplyMatrices(inverse, mesh.matrixWorld)));
        if (part === 'LampCovers' || part === 'LicensePlate') {
          const points = mesh.geometry.getAttribute('position');
          bodyRelative.multiplyMatrices(inverse, mesh.matrixWorld);
          for (let j = 0; j < points.count; j++) {
            lensPoint.fromBufferAttribute(points, j).applyMatrix4(bodyRelative);
            if (lensPoint.z >= 0) continue;
            if (part === 'LicensePlate') plate.expandByPoint(lensUV.set(lensPoint.x, lensPoint.y));
            else lens.expandByPoint(lensUV.set(Math.abs(lensPoint.x), lensPoint.y));
          }
        }
      });
      // A fitted shelf already emits through the actual rear pane. Only
      // project the fallback lamp when that optional mesh is absent.
      if (hasShelfLamp) rearWindows.delete(mover);
      else if (!windows.isEmpty() && movers.includes(mover) && !rearWindows.has(mover))
        rearWindows.set(mover, measureCarParts(mover, null, windows).glass);
      if (movers.includes(mover) && lens.max.x - lens.min.x > .05 && lens.max.y - lens.min.y > .02)
        lensBoxes.set(mover, new THREE.Vector4(lens.min.x, lens.max.x, lens.min.y, lens.max.y));
      if (!plate.isEmpty() && exportUniforms.layerPrint.value && movers.includes(mover))
        plateBoxes.set(mover, new THREE.Vector4(plate.min.x, plate.min.y, plate.max.x, plate.max.y));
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
    if (uniforms !== exportUniforms || !linear()) {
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
    }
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
        // The sprite shader collapses cards replaced by a posed figure.
        const covered = many.geometry.getAttribute('spriteCovered'), portrait = many.geometry.getAttribute('portrait');
        for (let i = 0, o = 0; i < many.count; i++, o += 16) {
          if (covered && portrait && (covered.getX(i) > .5 || portrait.getX(i) >= 0)) continue;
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
    // Mesh simplification and the parts mask read the lens metadata.
    // Copying only the projection left both using Three's default 50°.
    layerCamera.fov = source.fov ?? 50;
    layerCamera.zoom = source.zoom ?? 1;
    layerCamera.aspect = source.aspect ?? width / height;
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
    for (let i = 0; i < MAX_MOVERS; i++) braking[i >> 2]!.setComponent(i & 3, inputs.braking[i] ?? 0);
    const n = THREE.MathUtils.clamp(inputs.night, 0, 1);
    // The same levels the streaks and spray read (lampRadiance): tail and brake at this hour.
    exportUniforms.layerLamp.value.set(lampRadiance(inputs.lampLevel, 0, options), lampRadiance(inputs.lampLevel, 1, options), Math.max(0, options.lampBulb), 1);
    exportUniforms.layerLampReflect.value = Math.max(0, options.lampReflect);
    exportUniforms.layerLift.value = carLift(n, options);
    exportUniforms.layerFinish.value.set(options.illustration, n, inputs.lampLevel);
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
    exportUniforms.layerWater.value = inputs.rain;
    exportUniforms.layerBeads.value.set(bodyBeads, glassBeads, Math.max(.005, options.rainBeadSize), Math.max(0, options.bulbLift));
    exportUniforms.layerBeadLevel.value = Math.min(1, Math.max(0, Number.isFinite(options.rainBeadLevel) ? options.rainBeadLevel : 1));
    // The beads' lattice and (round 27) the rear screen's slope by day read each car's own frame.
    feedToLocal(movers, exportUniforms);
  }
  function feedToLocal(list: readonly THREE.Object3D[], uniforms: typeof exportUniforms) {
    const toLocal = uniforms.layerToLocal.value, lenses = uniforms.layerLens.value;
    for (let i = 0; i < MAX_MOVERS; i++) {
      const mover = list[i];
      if (mover) toLocal[i]!.copy(mover.matrixWorld).invert(); else toLocal[i]!.identity();
      const pane = mover && rearWindows.get(mover), hatch = uniforms.layerHatch.value[i]!, span = uniforms.layerSpan.value[i]!;
      const shape = mover && panels.get(mover);
      const garnish = uniforms.layerGarnish.value[i]!;
      const optic = uniforms.layerOptic.value[i]!;
      if (shape) optic.copy(shape.optic); else optic.set(0,0,0,0);
      const motion = uniforms.layerWheelMotion.value[i]!;
      if (shape?.motion) shape.motion.feed(motion, uniforms.layerWheelHubs.value[i]!, realFrame.reset ? 0 : pipelineValues.shutter ?? 1 / 210);
      else motion.set(0,0,0);
      if (shape) garnish.copy(shape.garnish); else garnish.set(0,0,0,0);
      if (pane) hatch.set(pane.top.y, pane.top.z, pane.top.y + pane.slope.y * pane.length, pane.top.z + pane.slope.z * pane.length);
      span.set(pane?.halfTop ?? 0, pane?.halfBottom ?? 0, shape?.offset ?? 0, shape?.sleeve ? 3 : shape?.coupe ? 2 : shape ? 1 : 0);
      if (shape) {
        uniforms.layerSeams.value[i]!.copy(shape.seams);
        uniforms.layerWheels.value[i]!.copy(shape.wheels);
      }
      const plate = mover && plateBoxes.get(mover), bounds = uniforms.layerPlateBox.value[i]!;
      if (plate) bounds.copy(plate); else bounds.set(0, 0, 0, 0);
      const lens = mover && lensBoxes.get(mover);
      if (lens) lenses[i]!.copy(lens); else lenses[i]!.set(0, 0, 0, 0);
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
    feedToLocal(parkedMovers, parkedUniforms);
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
      Object.assign(planned, now);
    }
    if (fleetChanged) {
      readParts(); readBoxes();
      fleetChanged = false;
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
    const samples = Math.max(0, Math.round(Number.isFinite(options.msaa) ? options.msaa : CARS_DEFAULTS.msaa));
    if (samples !== msaa) { msaa = samples; pass.configure({ sceneSamples: samples }); parkedPass.configure({ sceneSamples: samples }); }
    const hidden: THREE.Object3D[] = [];
    const background = scene.background;
    const autoShadows = renderer.shadowMap.autoUpdate, shadowsNeeded = renderer.shadowMap.needsUpdate;
    const clearAlpha = renderer.getClearAlpha();
    renderer.getClearColor(savedClear);
    const savedExposure = renderer.toneMappingExposure, savedDetail = DETAIL_VIEW.heightScale;
    const savedHeight = realThinWire.height.value;
    const autoMatrices = scene.matrixWorldAutoUpdate;
    const oldExposure = enamelLight.value.x, oldNight = enamelLight.value.y;
    let pending: Promise<void> | null = null;
    try {
      // Driver and pedestrian hair share the world's strand-width uniform.
      // The car layer rasterizes both at its own sample count before resolve.
      realThinWire.height.value = current.sceneHeight;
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
      updateEnamelLights(realFrame, carLayerInputs.braking, carLayerInputs.colours);
      enamelLight.value.set(options.illustration > .5 ? finish.finish : 0, exportUniforms.layerFinish.value.y);
      if (compile) {
        tiles.forget(); drawsTiles = false; parkedTiles.forget(); parkedDrawsTiles = false;
        // The second pass (`parkedPass` 1, a measurement switch since the fourth pass) is compiled only while it is on.
        const start = scene.children.length;
        const extra = options.ownScene > 0 && linear() ? batches.warmup(scene) : 0;
        try {
          pending = Promise.all([pass.prepare(scene, layerCamera, width, height, time),
            options.parkedPass > 0 ? parkedPass.prepare(fillParked(scene), layerCamera, width, height, time) : null]).then(() => undefined);
        } finally {
          if (extra) scene.children.splice(start,extra);
        }
      } else {
        exportUniforms.layerParked.value = options.parked > 0 && options.parkedPass > 0 && parkedCars.ladder && drawParked(scene, width, height, time) ? 1 : 0;
        frameCells(current);
        if (ownScene && options.layerScene > 0 && linear()) {
          batches.fill(target,layerCamera,current.sceneHeight * DETAIL_VIEW.heightScale);
        }
        pass.render(target, layerCamera, width, height, time);
      }
    } finally {
      realThinWire.height.value = savedHeight;
      DETAIL_VIEW.heightScale = savedDetail;
      scene.matrixWorldAutoUpdate = autoMatrices;
      renderer.toneMappingExposure = savedExposure;
      enamelLight.value.set(oldExposure, oldNight);
      scene.background = background;
      renderer.shadowMap.autoUpdate = autoShadows; renderer.shadowMap.needsUpdate = shadowsNeeded;
      renderer.setClearColor(savedClear, clearAlpha);
      batches.restore();
      for (const car of visibility) car.restore();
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
    setMovers(objects) {
      movers = [...objects];
      batches.dispose();
      batches = new CarBatches(movers,renderer.extensions?.has('WEBGL_multi_draw'));
      pass.setMovers(movers); plan = null; fleetChanged = true;
    },
    setExtras(objects) { extras = [...objects]; plan = null; },
    hideForWorld(reflections) {
      // The contact shadows draw in the world pass only (never in the shadow maps, never in another picture's frame).
      // They join the movers' scene before its first world draw, the warm-up's included (Codex review 1 #12: attached
      // on the first live car render, after preparation, their shader compiled in a race frame).
      attachShadows(sceneOf(movers));
      shadows.setStrength(options.shadow);
      // The wet road draws the long lamp glints itself. Mask them behind the car even with the
      // trace on. That trace still owns the reflected body, added later over the shaded ground.
      const traced = THREE.MathUtils.clamp(reflections ?? pipelineValues.ssr ?? 0, 0, 1);
      shadows.setMirror(options.mirror * THREE.MathUtils.smoothstep(carLayerInputs.wetness, .3, .85)
        * THREE.MathUtils.lerp(1, 1.18, traced * THREE.MathUtils.smoothstep(carLayerInputs.wetness, .65, .95)));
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
      carLayerEmptyBins(grid, drawsTiles && linear() ? tiles : null, emptyBins);
      return { grid, cell: grid.cell, cellsWide: grid.artWidth, cellsHigh: grid.artHeight, emptyBins,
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
      primeFleet = linear();
      // The pipeline's warm-up also runs the ordinary render with every draw replaced by a compile, which marks the
      // pass's palette lookup written when it never was: mark it dirty again.
      repaint();
    },
    resetHistory() { pass.resetHistory(); tiles.forget(); parkedPass.resetHistory(); parkedTiles.forget(); },
    dispose() {
      canvas?.removeEventListener?.('webglcontextrestored', restored);
      batches.dispose();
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
  private kept = new Uint8Array(0);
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
    this.kept = new Uint8Array(this.cols + 2);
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
      const offset = count++ * 4;
      this.quads[offset] = x0; this.quads[offset + 1] = y0;
      this.quads[offset + 2] = x1; this.quads[offset + 3] = y1;
      bx0 = Math.min(bx0, x0); by0 = Math.min(by0, y0); bx1 = Math.max(bx1, x1); by1 = Math.max(by1, y1);
    };
    for (let r = 0; r <= this.rows; r++) {
      let next = 0;
      const kept = this.kept.fill(0, 0, opened);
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
 * Only skip reads outside the actual export rectangles, including parked cars
 * and both frames of history. Each row covers 32 bins of 64 x 64 art cells.
 * Expand before rounding to bins. The trace visits at most 8 output pixels
 * from its first sample per axis, the shutter at most 2 * 8 / 5 from centre.
 * Each art cell spans at least one output pixel. Zero bits always mean read.
 */
export function carLayerEmptyBins(grid: CarLayerGrid, tiles: PixelArtLayerCells | null, out: Uint32Array): void {
  if (!tiles || tiles.count > LAYER_MAX_QUADS || grid.artWidth > 2048 || grid.artHeight > 2048) {
    out.fill(0);
    return;
  }
  out.fill(0xffffffff);
  const q = tiles.quads;
  for (let i = 0; i < tiles.count * 4; i += 4) {
    const x0 = Math.max(0, q[i]! - 8) >> 6, x1 = Math.min(2047, q[i + 2]! - 1 + 8) >> 6;
    const y0 = Math.max(0, q[i + 1]! - 8) >> 6, y1 = Math.min(2047, q[i + 3]! - 1 + 8) >> 6;
    const occupied = (0xffffffff << x0) & (0xffffffff >>> (31 - x1));
    for (let y = y0; y <= y1; y++) out[y] &= ~occupied;
  }
}

const readAllBins = new Uint32Array(32);

/**
 * GLSL (ES 3.00) for the pipeline's composite at output resolution: declare these uniforms (bindCarLayer fills them)
 * and call `carLayerAt(gl_FragCoord.xy, worldViewDepth)` with the world's positive view depth along the camera axis
 * in metres at that pixel (a large number on sky). Returns premultiplied linear HDR rgb and coverage: composite as
 * `world * (1 - a) + rgb`. `carLayerRadianceAt` is the smooth (pre-finish) radiance for reflection rays.
 */
export const CAR_LAYER_GLSL = /* glsl */ `
#define CAR_LAYER_RADIANCE 1
#define CAR_LAYER_EMISSION 1
#define CAR_LAYER_SCENERY 1
#define CAR_LAYER_EMPTY_BINS 1
uniform highp uvec4 carLayerEmpty[8];
uniform sampler2D carLayerColor;
uniform sampler2D carLayerRadiance;
uniform sampler2D carLayerDepth;
uniform vec4 carLayerGrid; // x cell (output px), y grid lift (grid extent - output height, px), zw art size
ivec2 carLayerCell(vec2 fragCoord) {
  return clamp(ivec2(floor((fragCoord + vec2(0., carLayerGrid.y)) / carLayerGrid.x)), ivec2(0), ivec2(carLayerGrid.zw) - 1);
}
bool carLayerNearby(vec2 fragCoord) {
  // Larger grids bind all zeros. Keep indexing in bounds for them too.
  ivec2 bin = (carLayerCell(fragCoord) >> 6) & 31;
  uint row = carLayerEmpty[bin.y >> 2][bin.y & 3];
  return (row & (1u << uint(bin.x))) == 0u;
}
// The one visibility test the composite, bloom, trace and late layer share (Codex review 1 #8): the layer's car or
// inhabitant at view distance carZ (0: none there) shows over the world at worldViewDepth. A small bias: the car's own
// cell depth is the owning surface's; a kerb or rail 2% nearer covers it.
bool carLayerInFront(float carZ, float worldViewDepth) { return carZ > 0. && carZ <= worldViewDepth * 1.02 + .05; }
// The view distance the frame keeps there: the car's where it shows, else the world's.
float carLayerFrontDepth(float carZ, float worldViewDepth) { return carLayerInFront(carZ, worldViewDepth) ? carZ : worldViewDepth; }
// The shared pass exports people and parked cars as ID zero. The separate
// parked pass numbers them after the race slots. Empty cells have no depth.
bool carLayerScenery(vec2 hit) {
  return hit.x > 0. && (hit.y <= 0. || hit.y > ${MAX_MOVERS}.);
}
bool carLayerSceneryAt(vec2 fragCoord) {
  return carLayerScenery(texelFetch(carLayerDepth, carLayerCell(fragCoord), 0).rg);
}
// Smooth the ink in approximate display space. A coloured lens or a bright glint should not
// flood a neighbouring dark stroke. Each tap stays on the same vehicle and in front of the world.
vec4 carLayerInk(ivec2 cell, vec2 fragCoord, vec4 colour, vec2 vehicle, float worldDepthHere) {
  const ivec2 steps[4] = ivec2[4](ivec2(1,0),ivec2(-1,0),ivec2(0,1),ivec2(0,-1));
  // On a high-DPI output, favour the neighbour nearest this display pixel within
  // the art cell. At native resolution the phase is zero at every pixel centre.
  vec2 phase = fract((fragCoord + vec2(0., carLayerGrid.y)) / carLayerGrid.x) - .5;
  vec3 centre = sqrt(max(colour.rgb, vec3(0.))), sum = vec3(0.);
  float count = 0., across = 0.;
  vec4 recess = vec4(0.);
  for (int i = 0; i < 4; i++) {
    ivec2 tap = clamp(cell + steps[i], ivec2(0), ivec2(carLayerGrid.zw) - 1);
    vec2 hit = texelFetch(carLayerDepth, tap, 0).rg;
    if (hit.g != vehicle.y || !carLayerInFront(hit.r, worldDepthHere)) continue;
    vec3 pigment = sqrt(max(texelFetch(carLayerColor, tap, 0).rgb, vec3(0.)));
    recess[i] = vehicle.x - hit.r;
    sum += clamp(pigment - centre, vec3(-.66), vec3(.44)) * (1. + 2. * dot(phase, vec2(steps[i])));
    count += 1.;
    if (i < 2) across += 1.;
  }
  // Resolve fine type and chrome on near panels. Keep the full filter on their
  // silhouette, in the distance and whenever a cell covers multiple pixels.
  float fine = count == 4. && carLayerGrid.x == 1. ? 1. - smoothstep(10.,20.,vehicle.x) : 0.;
  vec3 soft = centre + sum * mix(.129,.062,fine);
  // Reuse the existing four same-car depth samples. Opposite slopes
  // cancel on flat metal. Only short changes in relief can close off
  // the sky, leaving an unrelated wheel, window or road edge alone.
  if (fine > 0. && vehicle.x > .72 && vehicle.x < 8.) {
    float tolerance = max(.0008,.00115 * vehicle.x);
    vec2 gap = max(abs(recess.xz),abs(recess.yw));
    vec2 horizon = smoothstep(vec2(tolerance),vec2(tolerance*4. + .002),recess.xz + recess.yw);
    horizon *= 1. - smoothstep(vec2(.029),vec2(.098),gap);
    float shadow = min(1.,horizon.x + horizon.y);
    shadow *= smoothstep(.72,1.,vehicle.x) * (1. - smoothstep(4.,8.,vehicle.x));
    float peak = max(colour.r,max(colour.g,colour.b));
    soft *= 1. - .126 * shadow * (1. - smoothstep(.07,.54,peak));
  }
  // A corner of the silhouette covers less of its square than a straight edge. Thin threads,
  // like an aerial or a wiper, keep their full coverage.
  float cover = count == 2. && across == 1. ? .63 : (count == 3. ? .86 : 1.);
  return vec4(max(soft, vec3(0.)) * max(soft, vec3(0.)) * cover, cover);
}
vec4 carLayerAt(vec2 fragCoord, float worldViewDepth) {
  ivec2 cell = carLayerCell(fragCoord);
  vec4 colour = texelFetch(carLayerColor, cell, 0);
  if (colour.a <= 0.) return vec4(0.);
  vec2 vehicle = texelFetch(carLayerDepth, cell, 0).rg;
  float depth = vehicle.r;
  if (depth > 0. && !carLayerInFront(depth, worldViewDepth)) return vec4(0.);
  if (vehicle.y > 0.) colour = carLayerInk(cell, fragCoord, colour, vehicle, worldViewDepth);
  return colour;
}
vec4 carLayerRadianceAt(vec2 fragCoord, float worldViewDepth) {
  ivec2 cell = carLayerCell(fragCoord);
  vec4 radiance = texelFetch(carLayerRadiance, cell, 0);
  float depth = texelFetch(carLayerDepth, cell, 0).r;
  return radiance.a > 0. && !(depth > 0. && !carLayerInFront(depth, worldViewDepth)) ? radiance : vec4(0.);
}
/** The car's (or inhabitant's) positive view distance along the camera axis (m) there, 0 where the layer is empty. */
float carLayerDistanceAt(vec2 fragCoord) { return texelFetch(carLayerDepth, carLayerCell(fragCoord), 0).r; }
float carLayerEmissionAt(vec2 fragCoord) { return texelFetch(carLayerDepth, carLayerCell(fragCoord), 0).a; }
`;

/** Uniform objects for CAR_LAYER_GLSL. */
export function carLayerUniforms(): Record<string, THREE.IUniform> {
  return {
    carLayerColor: { value: null }, carLayerRadiance: { value: null }, carLayerDepth: { value: null },
    carLayerGrid: { value: new THREE.Vector4(1, 0, 1, 1) },
    carLayerEmpty: { value: readAllBins },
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
  uniforms.carLayerEmpty!.value = layer.emptyBins ?? readAllBins;
  const lift = layer.height !== undefined ? out.cellsHigh * out.cell - layer.height : 0;
  (uniforms.carLayerGrid!.value as THREE.Vector4).set(out.cell, lift, out.cellsWide, out.cellsHigh);
}

/** The module shape the real pipeline loads (car-contract.ts). */
export const carLayerModule: CarLayerModule = { createCarLayer, CAR_LAYER_GLSL, bindCarLayer };
