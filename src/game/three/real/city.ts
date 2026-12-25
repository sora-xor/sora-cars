import { receiveStreetLight } from './street-light';
import * as THREE from 'three';
import { ManagedTextureLoader } from '../asset-texture-loader';
import { scannedSurface } from '../surfaces';
import { wearAsphalt } from './worn-asphalt';
import { layPloughedSnow } from './ploughed-snow';
import { dressGranite } from './dressed-granite';
import { PAINTED_GRANITE } from '../period-city/river-art';
import { ageTimber } from './aged-timber';
import { photoCourse } from './photo-course';
import { bindRelief, prepareRelief, CUT_CEDAR_GLSL, RELIEF_GLSL, WALL_RELIEF_GLSL } from './keshou';
import { shareWorldGiUniforms, worldGi, WORLD_GI_GLSL } from '../world-gi';
import { SHOP_ROOM_DECLARATIONS, SHOP_ROOM_TRACE, SHOP_ROOM_KINDS } from '../period-city/shop-rooms';
import { SHOP_TILE_GRID, SHOP_TILES, shopTileIndex } from '../period-city/shop-tiles';
import { SIGN_COUNTS, signPrint, STREET_PRINT_SCALE } from '../period-city/signs';
import { NOREN_ATLAS } from '../period-city/awnings';
import { CEDAR_BIAS, REAL_FLUSH_PANE, REAL_HOUSE_MOOD, REAL_SHOJI_PANE, REAL_SHUTTER_PATTERN, type CityMaterialKey } from '../period-city/geometry';
import { decorateRealGloss } from './gloss';
import { facadeShadows } from './facade-shadows';
import { realInnMaterial } from './city-inn';
import { RC_QUAY_GLSL } from './city-quay';
import { realLight } from './light-state';
import { realFrame } from './frame';
import { streetPortraits } from './street-portraits';
import { loadShopStock, SHOP_STOCK_GLSL } from './shop-stock';
import { realOptions } from './options';
import { RC_COMMON_GLSL, RC_FACADE_GLSL, RC_JOINERY_GLSL, RC_PLATE_GLSL, RC_ROOM_GLSL } from './city-glsl';
import { ROOF_GLSL, ROOF_VERTEX, STONE_GLSL } from './masonry';
import { LATE_FLOOR } from '../period-city/window-suites';
import { REAL_POOL_WET } from '../period-city/shop-light';
import { MIRROR_ANCHOR_BIAS, MIRROR_HEIGHT_BIAS } from '../period-city/curve-mirror';

/**
 * The real picture's city (round 26, CITY; docs/real-picture/city.md): the period city's shared materials rebuilt as
 * photographic ones, for the real picture only. The geometry, its streams and attributes are the pixel picture's; only
 * the materials the chunks are drawn with change, chosen once when the city's materials are made (`isRealPicture()`
 * holds for the page's life), so the `pixel` and `clean` pictures are untouched.
 *
 * - wall: real finishes (glazed small tile, brick, cladding panels with tie holes, mosaic, corrugated iron, lapped
 *   boards, stucco) at their real sizes with box-filtered joints and a bump from them, a scanned plaster under all of
 *   it, grime at the foot, rain streaks, wetness (darker porous surfaces, glossier glaze), the street lamps' and shops'
 *   analytic light with a specular lobe, the lit windows' spill.
 * - glass: a room behind every pane (interior mapping), lit by suite as the city decides it, behind dielectric glass.
 * - shop: the photographic shop interiors (public/assets/r26/city), traced as rooms behind plate glass in a frame.
 * - sign: lightbox faces with uneven tube light; painted and enamel boards emit nothing of their own.
 * - metal: painted steel.
 * Every material writes `1 - gloss` into the HDR target's alpha (the pipeline's reflection contract).
 */

/** Live switches: `window.__soraReal.configure('city', {...})`. */
export const realCity = realOptions('city', {
  /** The lit rooms' light (times the city's window gain, 2 at night), scene-linear. */
  roomGain: .36,
  /** The shops' interiors' light (times the photo's own radiance and the window gain). */
  shopGain: 1.07,
  /** A lightbox sign face's light (times the night's sign level). */
  signGain: 2.04,
  /** The upper rooms' lit share against LIGHT's (`windowsUpper`; suites stay whole): all rooms, then homes and offices. */
  litShare: 1,
  /** Homes lit against LIGHT's share (the near blocks' upper floors: flats over the shops, lit in the evening). */
  homeLit: 1.15,
  /** Offices lit against LIGHT's share (a few suites dark: some tenants have gone home). */
  officeLit: 1.1,
  /** The share of the environment's diffuse light the facades keep at full night (the stand-in dusk sky lit them grey;
   * LIGHT's real night environment may want 1). */
  nightIndirect: 1,
  /** The boutique's recess (m): the 'mannequins' hall, its mannequins standing at three depths in it. */
  boutiqueDepth: 3.2,
  /** Bare neon tubes against the board's painted glow (emission hierarchy: printed ink 0 < lit panel < bare tube): the
   * print's tube cores times this, its painted halo dimmed (the pipeline's bloom draws the glow). */
  neonGain: 3.5,
  /** The far towers' lit floors and aviation lights through the haze (times their pixel-picture level). */
  skylineLights: .55,
  /** How far a printed or enamel board keeps a glow of its own (0: none, lit by the street only). */
  printGlow: 0,
  /** A flood-lit painted board's light (its four or eight lamps on arms over the top edge; times the night's sign level):
   * the board's mean, scene-linear, against a lightbox's signGain. */
  floodGain: .22,
  /** 1: false colours for finding a surface in a frame (glass by room kind, bright when lit; signs by kind; shops; the
   * walls dark). Never on in play. */
  debug: 0,
  /** 1: rooms under a few pixels and dark rooms at night take the flat path, facades their finish's mean once a tile is
   * under a pixel; 0: everything at full detail (A/B of the cost). */
  lod: 1,
  /** Cost probes for the paired frame-time harness (0 in play): 1 no shop room trace, 2 isotropic shop photographs. */
  perfProbe: 0,
  /** Glass gloss written for the pipeline's reflections (0-1). */
  glassGloss: .85,
  /** Wet glazed tile's gloss (0-1). */
  tileGloss: .45,
  /** The facades' wetness under rain (times the road's). */
  wallWet: 1,
  /** The street lamps' old facade wash (cityLampHeads), against LIGHT's analytic lamps. */
  lampWash: 1,
  /** The world's night fill on the facades (world-gi soraGiFill). */
  wallFill: 1,
  /** The analytic lamps' and shops' light on the facades (world-gi emitters), diffuse and specular. */
  wallEmitters: 1,
  /** A room's daytime brightness as seen from the street (its albedo's share of the facade's light). */
  roomDay: .3,
  /** 1 writes the gloss into the alpha; 0 leaves the alpha at 1 (A/B). */
  glossOut: 1,
  /** Streaming (period-city/index.ts): milliseconds of chunk building per frame, a lot or one material's geometry at a
   * time, while the chunk is still far ahead; 0 builds a whole chunk in the frame it is wanted, as before round 26. */
  streamMs: 1,
  /** Streaming: megabytes of a new chunk's geometry shown (so uploaded) per frame; 0 shows a chunk whole once built. */
  streamMB: 1.5,
  /** 1: the far towers' walls take the real picture's air (its fog, by their placed distance) in every mood; 0 unfogged. */
  skylineAir: 1,
  /** The soaked foot of the walls in the rain (the pavement's splash, about the bottom metre and a half): its sheen. */
  wallSplash: 1,
  /** Each glazed tile's and panel's lean off the wall's plane (the lamps and the sky glow break tile by tile): 0 flat. */
  tileTilt: 1,
  /** 1: punched office and zakkyo floors glazed as long window bands between narrow piers (buildings.ts; build time: the
   * city rebuilds to show a change); 0 the pixel picture's punched windows. */
  windowBands: 1,
  /** 1: small warm sources at street level on the frontages that light none of their own (a car park's drink machines, a
   * mansion's entrance lamps, a bracket lamp over a zakkyo's lobby door, a townhouse lantern's light on the pavement;
   * buildings.ts; build time); 0 none. */
  streetLights: 1,
  /** How far apart buildings keep their hours (buildings.ts windowRows; build time): each building's rooms' seeds times
   * 1 + litSpread x (its hash - 0.6), so at LIGHT's night share of 0.9 one block is lit throughout and another has about
   * a third of its rooms dark (most stay lit: v10 at 1.1 and 0.3 left the 0:0.62 office half dark); 0 every building alike. */
  litSpread: .8,
  /** A window's reflecting faces: 2 adds the inner face's reflection (the pair reflects 2R / (1 + R): 7.7 % head on, the
   * sky and the street over the dark rooms by day); 1 one face. */
  glassFaces: 2,
  /** 1: a pipe railing over most flat roofs' street edge (buildings.ts parapet; build time); 0 none. */
  roofRails: 1,
  /** 1: grime streaks run down from every sill (the wall faces under the windows, period-city geometry's spillBelow;
   * build time); 0 the pixel picture's darker strips under some sills. */
  sillStreaks: 1,
  /** 1: window sills stand out 11 cm, 8 cm thick (build time); 0 the pixel picture's 5 cm. */
  deepSills: 1,
  /** The lit windows' light reaches this many times wallSpillReach over the wall round them (build time); 1 as the
   * pixel picture. */
  spillReach: 1.6,
  /** 1: plain stucco and concrete walls take a storey-scale wash and the sprayed finish's relief; 0 round 25's. */
  stucco: 1,
  /** The small lamps at the street (an entrance lamp, a lantern, a pair of drink machines, a projecting lightbox's tubes)
   * light the wall round them, the eight ahead of the car (period-city index.ts placeWallLamps, `realWallLamps`); 0 none.
   * Live. */
  wallLamps: 1,
  /** The night fill (world-gi soraGiFill) as a hemisphere's light through the wall's own normals: brighter on faces turned
   * up (the lit cloud deck) and to the street, darker in the joints, under the sills and on faces turned down or along
   * the street; a wall facing the street keeps the flat fill's mean (far walls no brighter). 0 the flat fill. Live. */
  fillShape: 1,
  /** A lit room's soft light on the wall round its window (the piers beside it, the sill and the spandrel under it, about
   * three times round 23's there), through the tile's normals, in place of round 23's spill (which ended at every room's
   * edge, a dark line in each pier between two lit windows); 0 round 23's spill. Live. */
  roomSpill: 1,
  /** Wet glazed tile at night mirrors, tile by tile, the cloud deck's glow (LIGHT's haze) and the lit street (the fill),
   * where single tiles show (the pipeline's reflections take the facade as a whole); from LIGHT's night .5 on, so never by
   * day; 0 none. Live. */
  tileSheen: 1,
  /** A city that works late (its street plan's lateRooms: Tokyo; period-city window-suites.ts LATE_FLOOR): each block
   * lights its share of upper rooms (drawn from the plan's range) times this, by whole floors and long runs, the rest of
   * its floors dark; its lit rooms burn at an even level (none at the ladder's dim rung, x 0.9-1.3 in place of
   * 0.35-1.35), with fewer blinds and curtains drawn shut, so the rooms show; LIGHT's dawn puts out whole floors.
   * 0 today's lit hours (every room by its own seed under LIGHT's share). Live; other courses build no late rooms. */
  lateRooms: 1,
  /** Round 27: the pavements' crowd against a rainy 1986 evening's (period-city/people.ts realCrowdShare: Kanda keeps about a
   * quarter of the other pictures' crowd at night, more by day, fewer in the rain); 4 or more keeps everyone. Live. */
  crowd: 1,
  /** Round 27: an office floor's furniture behind the glass (desks' rows as boxes, chairs, a row of tall cabinets, a potted
   * plant by the glass, a column behind the pier, a schedule board; real/city-glsl.ts rcFurnish); 0 round 26's rooms. Live. */
  furnish: 1,
  /** Round 27: the share of a lit window's light the night's wet air gives back as forward-scattered glow (the far
   * offices' lit floors through the rain; 0 = the fog's plain mix, round 26). Live. */
  windowGlow: .7,
  /** Round 27 (second pass): rooms by day. A room behind glass takes the daylight falling in from its window, bright for
   * the first metres and fading toward the back (its albedo's share of the facade's light times this, by its depth), an
   * office's fittings burn as the working day's do, and an open shop's lamps light its goods in proportion to the sky's
   * light at its front (more under cloud). 0 round 26's day rooms (a flat share of the albedo, shops dark). Live. */
  dayRooms: 1,
  /** Round 27 (second pass): an open shop's own lamps by day, against the sky's light falling on its front. Live. */
  dayShops: 1.6,
  /** Round 27 (second pass): the window glass's share for the pipeline's traced reflections by day (glassGloss at night);
   * the rest of its reflection is its own environment's. Live (with dayRooms on). */
  dayGlassGloss: .2,
  /** Round 27 (second pass): the openings' depth. Panes built flush (a flank's grid, a distant row's windows) are marked
   * (geometry.ts REAL_FLUSH_PANE) and draw their reveals to `revealDepth` (soffit, jambs and sill as rendered faces); every
   * pane takes its opening's shade by day (the sun past the lintel and jambs) and mirrors the soffit, not the sky, where
   * its reflection meets it; the frontage's and second row's flank windows get sills. Build time (the marks, the sills)
   * and live (the drawing); 0 round 26's flat panes. */
  reveals: 1,
  /** Round 27 (second pass): how deep a flush pane's drawn opening is (m). Live. */
  revealDepth: .14,
  /** Edge seals, dust and small differences in the way panes bend a reflection. */
  plateGlass: 1,
  /** Directional grain, exposed fasteners, glaze wear and water marks on facades and tiled roofs. */
  facadeWear: 1,
  /** Separation between the glass, the sheer curtain and the heavier cloth behind it. */
  curtainDepth: 1,
  /** The light on each shop's stock from its ceiling fittings and daylight through the window. */
  displayLight: 1,
  /** Cabinets stocked with the high resolution photographs. Zero restores the full original shop. */
  stockDetail: 1,
  /** Round 27 (second pass): a late block's offices (the start's, Tokyo's towers) lit warm as the target's floors: most a
   * deep warm white behind amber-tinted blinds, a few cool; 0 round 26's tube colours. Live. */
  warmFloors: 1,
  /** Round 27 (second pass): the wall's foot where it meets the pavement, darker in its last 30 cm (the contact shade
   * ambient occlusion's half metre leaves faint by day). 0 off. Live. */
  wallFoot: 1,
  /** Round 27 (second pass, cost): an office's furniture (furnish) only behind panes whose shorter side spans this many
   * pixels or more; a smaller pane shows its room's walls, ceiling and fittings alone (the furniture is under a few pixels
   * there). 0 everywhere. Live. */
  furnishPx: 12,
  /** Round 27 (second pass): the period's wall kit on more of the city: an air conditioner (its pipe up into the wall, its
   * drain hose) under two in five flats' upper windows and one in six offices', on the second row as on the frontage
   * (round 26: one in five and one in twelve, the frontage only). Build time. */
  wallKit: 1,
  /** Round 27 (second pass): the far towers' lit floors by day, a share of their twilight level (1 as before): lost in the
   * glass's reflection of the sky, not orange stamps on the walls. Live. */
  skylineDay: .2,
  /** Round 27 (second pass): an inn's rooms (ryokan, Kyoto's, Nara's and the onsen towns') and a town house's upper rooms
   * behind its lattice or glazed windows (machiya) behind paper screens (障子):
   * panels of paper on a timber lattice inside the glass, glowing warm with the room's lamp, one in four slid aside; pale
   * paper by day. Build time (the panes' mark) and live (the drawing). */
  shoji: 1,
  /** Round 27 (third pass): a 1986 street's palette: each block of flats, offices, tenant buildings and shop-houses takes
   * its own paint and finish by its lot (buildings.ts realPaint: stucco in cream, ochre, pale green, faded pink; brown or
   * olive small tile; cream tile; exposed concrete; or its grey-white), its flanks a little of it. 0 as built. Build time. */
  palette: 1,
  /** Round 27 (third pass): the street's kit: steel fire stairs down flanks, aerials and sign frames on roofs, futons and
   * wash on balconies, stacked signs on tenant offices, a town house's box sign and roof board. Build time. */
  streetKit: 1,
  /** Round 27 (fourth pass): a 1986 street's signs: sleeve signs (lightboxes, vertical neon, neon blades) at mixed heights,
   * rooftop neon and roof boards ringed with bulbs, lantern strings and lit standing signs, by district (Kanda's densest,
   * the old towns' own streets in their register: lanterns, cedar balls, printed noren). 0 none. Build time. */
  signage: 1,
  /** Build time. Independent of the extra lightboxes and neon. Leave existing casings
   * to local businesses when staging the street before the race. */
  raceSigns: 1,
  /** Build time. Match window neon, brackets and directories to their tenants. */
  tradeSigns: 1,
  /** Round 27 (fourth pass): a street's clutter: bicycles, mopeds, beer cases, crates, potted plants at the shop fronts,
   * gas meters and pipes on flanks, a closing shop's roller shutter part way down. Build time. */
  clutter: 1,
  /** Round 27 (fourth pass, LIGHT's dusk): before the sky is dark (LIGHT's night under 1, the windows on) the paper screens'
   * lamplight is drawn at this x the night's over the exposure the dusk frame takes (it reads amber, not the cream of a
   * screen blown past white), deeper in hue, the glass over it dull; each house its mood (dark, lit, a figure). 0 as before.
   * Live (the moods build time). */
  duskPaper: 1.2,
  /** Round 27 (fourth pass): the share of homes' and offices' rooms lit at dusk, x LIGHT's (1 as before); full night as before. Live. */
  duskRooms: 1.4,
  /** Round 27 (fifth pass): the share of an inn's and a townhouse's paper-screened rooms lit at dusk (the mock-ups' upper
   * floors, nearly every screen amber; .8 at full night as before). 0: .8 at dusk too. Live. */
  duskInns: .94,
  /** Round 27 (fifth pass): at dusk a home's rooms (and an inn's behind its screens) burn this much brighter and warmer
   * (amber lamps against a sky not yet dark; a television's blue stays). 1 or 0: as before. Live. */
  duskGlow: 1.5,
  /** Round 27 (fifth pass): neon tubes are off by day, grey-white glass on their dark boxes, and come on with LIGHT's street
   * lamps (their glow at the lens, realLight.lamps.lens, across REAL_NEON_ON_CD); lanterns and box signs burn at the night's
   * level once the lamps are on. 0 as before (the tubes' painted colour by day). Live. */
  neonDay: 1,
  /** Round 27 (third pass): toward night the lamps under the eaves, the lanterns and the lit rooms wash a timber front
   * warm (brightest at the street floor), in proportion to LIGHT's street lights: grain and lattice read where the boards
   * stood black. 0 off. Live. */
  eaveWash: 1.5,
  /** Round 27 (third pass): toward night a lattice front's room (an inn's, a teahouse's street floor) burns this much
   * brighter, its paper lit through the bars as the dusk towns' mock-ups paint it (1: as the other shops). Live. */
  latticeGlow: 2,
  /** Round 27 (third pass): the share of a street's shops open toward night (at least; LIGHT's own share where higher):
   * a dusk town glows with every shop lit. Live. */
  shopsOpen: .92,
  /** Round 27 (third pass): by day a curtain or blind at the glass takes this share of the facade's light (0.55 before):
   * a sunlit curtain behind the pane, not a dark rectangle. Live. */
  dayCurtains: .8,
  /** Round 27 (third pass): how much of a shop's pavement pool soaked flags take away (ROAD's wetness), leaving the wet
   * flags' mirror of the shop and a faint remainder in its trade's colour; dry pavements keep the pools. 0 off. Live. */
  poolWet: .85,
});
/** LIGHT's share of upper rooms lit on a city night (light-moods.ts NIGHT_KEYS.city.windowsUpper): a late block's rooms are
 * all lit there and go out in proportion as the share falls (dawn). */
export const LATE_ROOMS_NIGHT = .9;

/** Round 26: the small wall lamps the real walls are lit from (x, y, z in the world, level: > 0 warm, < 0 a machine's
 * cool white, 0 an empty slot), filled every frame by the period city (index.ts placeWallLamps). */
// Nearby neon sleeves as short vertical line lights (centre & half-span, gas colour & power).
export const realTubeLights = { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) };
export const realWallLamps = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) };

/** Wetness of the facades and rain falling in the picture: LIGHT's frame (real/light-state.ts), read at every upload. */
const weatherValue = new THREE.Vector2();
const weather = {
  get value(): THREE.Vector2 {
    return weatherValue.set(THREE.MathUtils.clamp(realLight.wet, 0, 1), THREE.MathUtils.clamp(realLight.rain, 0, 1));
  },
};

/** Harbor Run's night shift. All courses share these materials, so the
 * window glass, room spill and shop displays read the same live frame. */
export const harbourNight = { get value(): number {
  return realFrame.courseStyle === 1 ? THREE.MathUtils.smoothstep(realLight.night, .44, .94) : 0;
} };

/**
 * The far towers in the real picture (period-city/skyline.ts calls it each frame after its own colours): a few kilometres
 * of wet night air between them and the street, so their walls take the haze's colour (LIGHT's `realLight.haze`) a
 * little darker than the sky behind, not the cutscenes' violet; their lit floors and aviation lights through it at
 * `skylineLights` of their pixel-picture level (the lamps they are drawn with stay steady: no bloom-sized dots).
 */
export function realSkyline(walls: THREE.Color, lights: THREE.Color, daylight: number): void {
  const night = 1 - THREE.MathUtils.smoothstep(daylight, .2, .9);
  const haze = realLight.haze;
  walls.setRGB(THREE.MathUtils.lerp(walls.r, haze.r * .8 + .004, night), THREE.MathUtils.lerp(walls.g, haze.g * .8 + .005, night),
    THREE.MathUtils.lerp(walls.b, haze.b * .8 + .007, night));
  // (Round 27, second pass, realCity.skylineDay: by day a far tower's lit floors are lost in its glass's reflection of the
  // sky; at the pixel picture's day level they stood as orange stamps on its walls.)
  lights.multiplyScalar(realCity.skylineLights * THREE.MathUtils.lerp(1, realCity.skylineDay, THREE.MathUtils.smoothstep(daylight, .45, 1)));
}

/**
 * The far towers' and ridges' walls in the real picture's air (LIGHT's fog, real/light-fog.ts: haze and ground mist by
 * their placed distance, 400-520 m) in every mood: by day they stand pale in the haze instead of as black cut-outs, at
 * night they sink into it under their lit floors. The skyline calls this every frame; the other pictures keep the walls
 * unfogged, as before (their material never changes there).
 */
export function realSkylineAir(walls: THREE.MeshBasicMaterial, real: boolean): void {
  const fog = real && realCity.skylineAir > 0;
  if (walls.fog !== fog) { walls.fog = fog; walls.needsUpdate = true; }
}

/** The uniforms the period city shares with its materials (materials.ts hands them over). */
export interface CityUniformSet {
  readonly windows: { value: THREE.Vector4 };
  readonly cityNight: { value: number };
  readonly windowLook: { value: THREE.Vector3 };
  readonly upperGain: { value: number };
  readonly lobbyShare: { value: number };
  readonly lampHeads: { value: THREE.Vector4[] };
  readonly lampWash: { value: number };
  readonly groundLights: { value: number };
  readonly wallGi: { value: THREE.Vector4 };
  readonly windowLitGlsl: string;
  readonly shopLight: { value: THREE.Vector4 };
  readonly shopRoom: { value: THREE.Vector4 };
  readonly shopRoomFit: { value: THREE.Vector3 };
  readonly shopRoomDay: { value: number };
  readonly signs: { value: number };
}

/** Asset paths of the real picture's city (new files only; the pixel picture's are never changed). */
export const REAL_CITY_ASSETS = {
  shops: 'assets/r26/city/shops-v2.webp',
  rooms: 'assets/r26/city/rooms-v1.webp',
  mannequins: 'assets/r26/city/mannequins-v1.webp',
} as const;

/** The part of three's program a material's onBeforeCompile edits. */
export interface RealShader { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }

const options = { value: new THREE.Vector4() };
const options2 = { value: new THREE.Vector4() };
const options3 = { value: new THREE.Vector4() };
const options4 = { value: new THREE.Vector4() };
const options5 = { value: new THREE.Vector4() };
const options6 = { value: new THREE.Vector4() };
const options7 = { value: new THREE.Vector4() };
const options8 = { value: new THREE.Vector4() };
/** (w: LIGHT's cloud, 0 clear .. 1 overcast, read at upload: the day's shop lamps show more under cloud.) */
const options9Value = new THREE.Vector4();
const options9 = { get value(): THREE.Vector4 { options9Value.w = THREE.MathUtils.clamp(realLight.cloud, 0, 1); return options9Value; } };
const options10 = { value: new THREE.Vector4() };
const options11 = { value: new THREE.Vector4() };
const options12 = { value: new THREE.Vector4() };
const facade = { value: new THREE.Vector3() };
/** duskPaper, duskRooms, LIGHT's exposure and the capital's office district.
 * Read the frame at upload because all the routes share these materials. */
const options13Value = new THREE.Vector4();
const options13 = { get value(): THREE.Vector4 {
  options13Value.z = Math.max(realLight.exposure, 1e-3);
  options13Value.w = realFrame.route === 'tokyo-1986' ? 1 : 0;
  return options13Value;
} };
/**
 * The lamps' glow at the lens (cd) over which the neon comes on, off at the first and full at the second (round 27 fifth
 * pass: LIGHT gives 0 by day, about 100 through a golden afternoon, 365 at the old towns' dusk and 410 to 420 at night).
 */
export const REAL_NEON_ON_CD = [100, 300] as const;
/** The street lamps' state for the neon, 0 off .. 1 on, from LIGHT's lens glow (cd). */
export function realNeonOn(lens: number): number {
  const t = THREE.MathUtils.clamp((lens - REAL_NEON_ON_CD[0]) / (REAL_NEON_ON_CD[1] - REAL_NEON_ON_CD[0]), 0, 1);
  return t * t * (3 - 2 * t);
}
/** (Round 27, fifth pass: duskInns, duskGlow, neonDay, and in w the street lamps' state from LIGHT's lens glow, read at upload.) */
const options14Value = new THREE.Vector4();
const options14 = { get value(): THREE.Vector4 { options14Value.w = realNeonOn(realLight.lamps.lens); return options14Value; } };
/** What wet glaze mirrors above the rooflines at night: LIGHT's haze (the lit cloud deck and the air) and, in w, how far
 * into the night it is (LIGHT's night, 0 day .. 1 night); read at upload. */
const skyValue = new THREE.Vector4();
const sky = { get value(): THREE.Vector4 {
  return skyValue.set(realLight.haze.r, realLight.haze.g, realLight.haze.b, THREE.MathUtils.clamp(realLight.night, 0, 1));
} };
function syncOptions(): void {
  options.value.set(realCity.roomGain, realCity.shopGain, realCity.signGain, realCity.printGlow);
  options2.value.set(realCity.glassGloss, realCity.tileGloss, realCity.wallWet, realCity.lampWash);
  options3.value.set(realCity.wallFill, realCity.wallEmitters, realCity.roomDay, realCity.glossOut);
  options4.value.set(realCity.litShare, realCity.nightIndirect, realCity.boutiqueDepth, realCity.neonGain);
  options5.value.set(realCity.debug, realCity.floodGain, realCity.lod, realCity.perfProbe);
  options6.value.set(realCity.homeLit, realCity.officeLit, realCity.wallSplash, realCity.tileTilt);
  options7.value.set(realCity.glassFaces, realCity.stucco, realCity.wallLamps, realCity.furnish);
  options8.value.set(realCity.fillShape, realCity.roomSpill, realCity.tileSheen, realCity.lateRooms);
  options9Value.set(realCity.windowGlow, realCity.dayRooms, realCity.dayShops, THREE.MathUtils.clamp(realLight.cloud, 0, 1));
  options10.value.set(realCity.dayGlassGloss, realCity.reveals, realCity.revealDepth, THREE.MathUtils.clamp(realCity.plateGlass, 0, 1));
  facade.value.set(realCity.facadeWear, realCity.curtainDepth, realCity.displayLight).clampScalar(0, 1);
  options11.value.set(realCity.wallFoot, realCity.warmFloors, realCity.furnishPx, realCity.shoji);
  options12.value.set(realCity.eaveWash, realCity.shopsOpen, realCity.dayCurtains, realCity.latticeGlow);
  options13Value.set(realCity.duskPaper, realCity.duskRooms, Math.max(realLight.exposure, 1e-3), 0);
  options14Value.set(realCity.duskInns, realCity.duskGlow, realCity.neonDay, realNeonOn(realLight.lamps.lens));
  REAL_POOL_WET.value = realCity.poolWet;
}
syncOptions();
realOptions('city', {}, syncOptions);

/** Each real city material's gloss for the pipeline (PIPELINE's decorateRealGloss; `rcGlossOut` set in its main). */
export const REAL_CITY_GLOSS = 'rcOpt3.w > .5 ? rcGlossOut : 0.';

const UNIFORMS_GLSL = 'uniform float rcPhoto; uniform vec4 rcOpt; uniform vec4 rcOpt2; uniform vec4 rcOpt3; uniform vec4 rcOpt4; uniform vec4 rcOpt5; uniform vec4 rcOpt6; uniform vec4 rcOpt7; uniform vec4 rcOpt8; uniform vec4 rcOpt9; uniform vec4 rcOpt10; uniform vec4 rcOpt11; uniform vec4 rcOpt12; uniform vec4 rcOpt13; uniform vec4 rcOpt14; uniform vec3 rcFacade; uniform vec2 rcWeather; uniform vec4 rcSky; uniform float rcHarbourNight;\n';
function shareOptions(shader: RealShader): void {
  shader.uniforms.rcOpt = options; shader.uniforms.rcOpt2 = options2; shader.uniforms.rcOpt3 = options3; shader.uniforms.rcOpt4 = options4; shader.uniforms.rcOpt5 = options5; shader.uniforms.rcOpt6 = options6; shader.uniforms.rcOpt7 = options7; shader.uniforms.rcOpt8 = options8; shader.uniforms.rcOpt9 = options9; shader.uniforms.rcOpt10 = options10; shader.uniforms.rcOpt11 = options11; shader.uniforms.rcOpt12 = options12; shader.uniforms.rcOpt13 = options13; shader.uniforms.rcOpt14 = options14; shader.uniforms.rcWeather = weather;
  shader.uniforms.rcSky = sky; shader.uniforms.rcFacade = facade; shader.uniforms.rcPhoto = photoCourse;
  shader.uniforms.rcHarbourNight = harbourNight;
}

/**
 * Whether the real picture lights a room (one decision for a room's glass and for its spill on the wall round it): homes
 * and offices by their suite's seed against the share LIGHT asks for (cityWindows.x) times litShare and homeLit or
 * officeLit; shops, lobbies and halls as the city decides them (cityWindowLit).
 */
const RC_UPPER_LIT_GLSL = /* glsl */ `
// A late block's room (period-city window-suites.ts lateRoomSeed) carries its seed as -(1 + 2 step + u): step its rank over
// its block's share in LATE_FLOOR.steps, u the seed it had (for its look and today's rule).
float rcRoomSeed(float seed) { float v = -seed - 1.; return seed < 0. ? v - 2. * floor(v * .5) : seed; }
float rcRoomLate(float seed) { return seed < 0. && rcOpt8.w > 0. ? 1. : 0.; }
// The shipping offices switch off groups of desks from the ends of a
// tenancy. Neighbours share most of the seed. Include the carried rank
// because blocks with short hours can have a whole run clamped to .999.
// The remaining desks carry the light (mean transmission near one).
float rcDeskLight(float seed) {
  float rank = floor((-seed - 1.) * .5);
  float suite = fract(2.6 * rcRoomSeed(seed) + .033 * rank + .11);
  return 1.285 * smoothstep(.045, .168, abs(suite - .5));
}
float rcRoomLit(float seed, float kind) {
  if (kind > 1.5) return cityWindowLit(seed, kind);
  // Round 26 (rcOpt8.w, realCity.lateRooms): lit while its rank (over its block's share) lies under lateRooms times
  // LIGHT's share against a city night's.
  if (rcRoomLate(seed) > .5) {
    // Keep whole runs of desks lit around the canal. The same ranked
    // decision lights the sills outside each occupied suite.
    float shift = 1. + .2 * rcHarbourNight * step(.5, kind);
    return cityWindows.y > 0. && floor((-seed - 1.) * .5) < rcOpt8.w * cityWindows.x * rcOpt4.x * ${(LATE_FLOOR.steps / LATE_ROOMS_NIGHT).toFixed(4)} * shift
      ? mix(1., rcDeskLight(seed), rcHarbourNight * step(.5, kind)) : 0.;
  }
  // (Round 27, fourth pass, rcOpt13.y: realCity.duskRooms: more of them lit before the sky is dark; full night as before.)
  float dusk = mix(1., max(rcOpt13.y, 0.), clamp(cityNight, 0., 1.) * (1. - clamp(rcSky.w, 0., 1.)));
  return cityWindows.y > 0. && rcRoomSeed(seed) < cityWindows.x * rcOpt4.x * (kind > .5 ? rcOpt6.y : rcOpt6.x) * dusk ? 1. : 0.;
}`;

/** Bump from a height field's screen derivatives (Mikkelsen), with the surface's own metres per pixel. */
const BUMP_GLSL = /* glsl */ `
vec3 rcBump(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm), r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}`;

/**
 * The analytic emitters' light (world-gi.ts: the lit shops and the street lamps LIGHT places) on a facade point, diffuse
 * and a specular lobe for wet glaze. Adds to the three.js reflected light.
 */
const EMITTER_GLSL = /* glsl */ `
void rcEmitters(vec3 world, vec3 n, vec3 v, float rough, float f0, vec3 albedo, inout vec3 diffuse, inout vec3 specular) {
  if (soraGiLevel.x <= 0. && soraGiLevel.w <= 0.) return;
  if (soraGiOutside(world,soraShopExtent) && soraGiOutside(world,soraLampExtent)) return;
  float a = max(rough * rough, .02), a2 = a * a;
  for (int i = 0; i < ${8 + 4}; i++) {
    float level = i < 8 ? soraGiLevel.x : soraGiLevel.w;
    if (level <= 0.) continue;
    vec4 at = texelFetch(soraGiEmitters, ivec2(i, 0), 0);
    vec3 to = at.xyz - world;
    float d2 = dot(to, to), r2 = at.w * at.w;
    if (d2 >= r2) continue;
    vec3 l = to * inversesqrt(max(d2, 1e-4));
    float fall = 1. - d2 / r2; fall = fall * fall / (1. + d2 * .22);
    float nl = max(dot(n, l), 0.);
    if (nl <= 0.) continue;
    vec4 aim = texelFetch(soraGiEmitters, ivec2(i, 2), 0);
    float side = mix(1., smoothstep(-.3, .45, -dot(l, aim.xyz)), aim.w);
    if (side == 0.) continue;
    vec3 c = texelFetch(soraGiEmitters, ivec2(i, 1), 0).rgb * (fall * side * level);
    vec3 h = normalize(l + v);
    float nh = max(dot(n, h), 0.), dd = nh * nh * (a2 - 1.) + 1.;
    float ggx = a2 / (3.14159 * dd * dd);
    float fr = rcFresnel(f0, max(dot(v, h), 0.));
    diffuse += c * albedo * nl;
    specular += c * (ggx * fr * .25 * nl);
  }
}`;

/** The facades. */
/** realWall's program edits (pure: tests run them on three's own shader source). */
export function realWallShader(shader: RealShader, u: CityUniformSet, scans: { cedar: ReturnType<typeof scannedSurface>; plaster: ReturnType<typeof scannedSurface> } | null): void {
  bindRelief(shader);
  shareOptions(shader); shareWorldGiUniforms(shader); shader.uniforms.soraGiEmitters = worldGi.emitters;
  shader.uniforms.cityNight = u.cityNight; shader.uniforms.cityWindows = u.windows; shader.uniforms.cityLobbyShare = u.lobbyShare;
  shader.uniforms.cityWindowLook = u.windowLook; shader.uniforms.cityUpperGain = u.upperGain; shader.uniforms.cityWallGi = u.wallGi;
  shader.uniforms.cityLampHeads = u.lampHeads; shader.uniforms.cityLampWash = u.lampWash; shader.uniforms.cityGroundLights = u.groundLights;
  shader.uniforms.rcCedar = { value: scans?.cedar.map ?? null };
  shader.uniforms.rcCedarNormal = { value: scans?.cedar.normalMap ?? null };
  shader.uniforms.rcCedarArm = { value: scans?.cedar.roughnessMap ?? null };
  shader.uniforms.rcPlasterArm = { value: scans?.plaster.roughnessMap ?? null };
  shader.uniforms.rcWallLamps = realWallLamps;
  shader.uniforms.rcTubeLights = realTubeLights;
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'attribute float cityPattern; attribute vec4 citySpill; varying float vRcPattern; varying vec4 vRcSpill; varying vec3 vRcWorld; varying vec3 vRcWorldNormal; varying vec2 vRcUv;\nvoid main() {')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRcPattern = cityPattern; vRcSpill = citySpill; vRcUv = uv;\nvRcWorld = (modelMatrix * vec4(transformed, 1.)).xyz; vRcWorldNormal = normalize(mat3(modelMatrix) * objectNormal);');
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', UNIFORMS_GLSL
      + 'uniform float cityNight; uniform vec4 cityWindows; uniform float cityLobbyShare; uniform vec3 cityWindowLook; uniform float cityUpperGain; uniform vec4 cityWallGi;\n'
      + 'uniform vec4 cityLampHeads[6]; uniform float cityLampWash; uniform float cityGroundLights; uniform sampler2D rcCedar, rcCedarNormal, rcCedarArm, rcPlasterArm; uniform vec4 rcWallLamps[8], rcTubeLights[8];\n'
      + 'varying float vRcPattern; varying vec4 vRcSpill; varying vec3 vRcWorld; varying vec3 vRcWorldNormal; varying vec2 vRcUv;\n'
      + WORLD_GI_GLSL + u.windowLitGlsl + RC_COMMON_GLSL + RC_FACADE_GLSL + BUMP_GLSL + EMITTER_GLSL + RC_UPPER_LIT_GLSL + RELIEF_GLSL
      + '\nvoid main() {\n  float rcGlossOut = 0.; float rcHeight = 0.; float rcRough = .9; float rcF0 = .04; vec3 rcPigment = vec3(0.);')
    .replace('#include <map_fragment>', /* glsl */ `
vec2 rcM = vRcUv * 3.;
vec2 rcFw = max(fwidth(rcM), vec2(1e-5));
float rcUpright = 1. - abs(normalize(vRcWorldNormal).y);
float rcPat = floor(vRcPattern + .5);
bool rcSheet = vRcPattern - rcPat > .12;
bool rcTimber = rcPat > 5.5;
bool rcCloth = vRcPattern - rcPat < -.12;
// Use one coordinate frame for pigment, tangent-space relief and packed
// occlusion/roughness. Sheet metal, awnings and glazing retain their own finish.
// A number of handmade buildings have plain posts and lintels in the
// same dark stain as their siding. Reject paint, cloth and warm render.
bool rcPost = rcPat == 0. && !rcCloth && rcUpright > .5 && rcFacade.x > 0.
  && vColor.r > .025 && vColor.r < .18 && vColor.r > vColor.g * 1.35
  && vColor.g > vColor.b * 1.22 && vColor.r < vColor.g * 2.42;
bool rcWood = (rcTimber && rcUpright > .5) || rcPost;
// Plane offset and lot datum are constant across a wall, including
// disjoint returns above door heads. Stagger the scan between buildings
// without a branch or a per-tile discontinuity in its texture gradients.
vec2 rcDatum = vec2(dot(vRcWorldNormal.xz, vRcWorld.xz), rcUpright > .5 ? vRcWorld.y - rcM.y : 0.);
vec2 rcPhase = vec2(.133 * rcDatum.x + .37 * rcDatum.y, .18 * rcDatum.y - .071 * rcDatum.x);
vec2 rcRender = vRcUv + rcFacade.x * (rcPhase + vRcWorld.xz * vec2(.025, .031));
// The source scan contains fourteen vertical boards. Turn it through
// 90 degrees on 210 mm weatherboards, including its tangent slopes.
vec2 rcBoard = rcTimber ? vec2(rcM.y / 2.94, -rcM.x / 4.2) : rcM * vec2(.38, .23);
vec2 rcGrain = mix(rcM * vec2(.45,.12), rcBoard + vec2(0., rcPhase.y), rcFacade.x);
float rcPorosity = rcWood ? 1. : (rcPat < .5 || rcPat == 2. ? .83 : .22);
if (rcSheet || rcCloth) rcPorosity = .04;
vec2 rcArm = vec2(1.,.72);
#ifdef USE_MAP
{
  vec3 scan;
  if (rcWood) {
    float grain = dot(texture2D(rcCedar, rcGrain).rgb, vec3(.3, .55, .15)) / .19;
    scan = vec3(grain);
    rcArm = texture2D(rcCedarArm, rcGrain).rg;
  } else {
    scan = texture2D(map, rcRender).rgb / vec3(.32243,.24739,.16370);
    rcArm = texture2D(rcPlasterArm, rcRender).rg;
  }
  diffuseColor.rgb *= clamp(mix(vec3(1.), scan, .22 + .54 * rcPorosity), .19, 1.84);
}
#endif`)
    .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
float rcWet = rcWeather.x * rcOpt2.z;
RcFinish rcFin = rcUnmarked(.85);
if (abs(vRcPattern - ${REAL_SHUTTER_PATTERN}) < .025) {
  // The slats hinge along the width of the shop, unlike the upright
  // corrugated panels on sheds. Rust collects under the folded seam.
  float lip = rcJoint(rcM.y, .079, .009, rcFw.y);
  float detail = 1. - smoothstep(.015,.05,rcFw.y);
  float curl = sin(6.283185*rcM.y/.079);
  float oxide = .0;
  if (detail > 0.) {
    float aged = rcNoise(vec2(rcM.x*1.84,floor(rcM.y/.079)) + rcPhase);
    oxide = smoothstep(.64,.92,aged) * (.22+.78*lip) * rcFacade.x;
  }
  rcFin.tone = 1. - .47*lip + .081*curl*detail;
  rcFin.height = (.0024*curl-.003*lip)*detail;
  rcFin.glazed = -oxide*detail;
  rcFin.rough = .45 + .35*oxide*detail;
  rcFin.gloss = .16 - .11*lip;
} else if (rcUpright > .5) rcFin = rcFinish(rcM, rcFw, rcPat, rcSheet, vRcWorld, rcPhase, rcWet);
// Sheets of 50 mm mosaic read as a single colour at driving distance.
// Resolve the deeper sealant between sheets in the side light at night.
if (rcHarbourNight > 0. && rcUpright > .5 && rcPat == 5.) {
  float sx = rcJoint(rcM.x, .9, .019, rcFw.x);
  float sy = rcJoint(rcM.y, .6, .017, rcFw.y);
  float seam = clamp(sx + sy - sx * sy, 0., 1.) * rcHarbourNight * rcFacade.x;
  rcFin.height -= seam * .006;
  rcFin.tone *= 1. - .5 * seam;
  rcFin.joint = mix(rcFin.joint, 1., seam);
  rcFin.glazed *= 1. - seam;
}
diffuseColor.rgb *= rcFin.tone * rcFin.tint;
${WALL_RELIEF_GLSL}
// Blue shade under the skyline. Retain the sun and the lamp pools but give
// the rendered piers a cooler base against the warm rooms behind them.
if (rcOpt13.w > .5 && rcUpright > .5 && !rcTimber && !rcCloth) {
  vec3 shade = mix(vec3(.58,.69,.81), vec3(.88,.94,1.06), rcSky.w);
  diffuseColor.rgb *= shade * (1. - .38 * rcFin.joint);
}
if (rcFin.glazed < 0.) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24, .1, .04), -rcFin.glazed * .7);
rcHeight = rcFin.height;
float rcStreak = 0.;
if (rcUpright > .5) {
  // Grime along the foot (splash, a ragged top), and rain run-off streaks down from the ledges and sills.
  float foot = rcM.y >= .95 ? 0. : 1. - smoothstep(.2 + .35 * rcNoise(vec2(rcM.x * 2.7, 1.)), .95, rcM.y);
  float n1 = rcNoise(vec2(rcM.x * 5.1, rcM.y * .22 + vRcWorld.x * .013)), n2 = rcNoise(vec2(rcM.x * 13.7, rcM.y * .5));
  rcStreak = smoothstep(.58, .86, n1 * .7 + n2 * .3) * smoothstep(.8, 3., rcM.y);
  // Under a sill (the face directly below its opening: along 0, its place negated, period-city spillBelow): dirt washed
  // off the sill runs down the wall in uneven drips, each its own length, all gone within the spill's reach (the face may
  // end there, at its room's edge).
  float rcSillGrime = 0.;
  if (vRcSpill.z > .5 && vRcSpill.y < 0. && abs(vRcSpill.x) < .02) {
    float below = -vRcSpill.y, drip = rcNoise(vec2(rcM.x * 11. + vRcSpill.w * 40., 2.)) * .6 + rcNoise(vec2(rcM.x * 31., 5.)) * .4;
    float run = .25 + .75 * rcNoise(vec2(rcM.x * 6.3 + vRcSpill.w * 17., 7.));
    rcSillGrime = max(smoothstep(.45, .8, drip) * (1. - smoothstep(run * .45, run, below)), (1. - smoothstep(.05, .3, below)) * .55);
    rcStreak = max(rcStreak, rcSillGrime);
  }
  diffuseColor.rgb *= 1. - .3 * foot - .16 * rcStreak * (1. - rcFin.glazed * .5);
  // Rain darkens porous material first at its foot and in channels below
  // the sills. Deposits and fading persist between showers. Use the same
  // wall-scale field on adjoining triangles and filter it before minification.
  if (rcFacade.x > 0. && !rcSheet && !rcCloth) {
    float grains = 1. - smoothstep(.05, .26, rcFw.x);
    vec2 surface = rcM + rcPhase * .71;
    float runoff = mix(n1, .58 * n1 + .42 * n2, grains);
    float exposure = rcNoise(surface * vec2(.42, .19)) * .68 + .32 * runoff;
    float deposit = clamp(.77 * foot + rcSillGrime + rcStreak * .53, 0., 1.);
    float damp = clamp(deposit * (.28 + .97 * exposure) * (1. + .32 * rcWet), 0., 1.);
    vec3 pigment = rcWood ? mix(vec3(.65, .69, .72), vec3(1.21, 1.18, 1.12), exposure)
                          : mix(vec3(.76, .74, .68), vec3(1.16, 1.16, 1.19), exposure);
    // The porous grout at the bottom of a cladding panel traps road dust.
    // Splash runs down the vertical joins in patches, leaving a dark edge
    // and a narrow clean channel. Use the same pitches as the relief.
    if (rcHarbourNight > 0. && (rcPat == 4. || rcPat == 5.)) {
      vec2 pitch = rcPat == 4. ? vec2(1.8,1.2) : vec2(.9,.6);
      vec2 band = rcM / pitch;
      float mask = rcHarbourNight * (1. - smoothstep(.075,.27,max(rcFw.x,rcFw.y)));
      float edge = abs(fract(band.x+.5)-.5)*pitch.x;
      float seam = 1. - smoothstep(.016,.11+rcFw.x,edge);
      float lip = 1. - smoothstep(.008,.086+rcFw.y,fract(band.y)*pitch.y);
      float mottling = smoothstep(.27,.87,exposure*.63 + runoff*.37);
      float weather = (.55 * lip + .68 * seam) * (.3 + .7 * mottling);
      float trace = rcSillGrime * (.41 + .59 * runoff) + .55 * rcStreak;
      pigment *= 1. + mask * ((mottling-.5)*.39 - vec3(.46,.57,.62)*min(1.,weather+.64*trace));
      rcFin.rough -= mask * rcWet * .13 * (1. - rcFin.joint) * mottling;
    }
    pigment *= mix(vec3(1.), vec3(.63, .71, .55), damp);
    float chalk = smoothstep(.53, .88, exposure) * (1. - damp);
    float strength = rcFacade.x * rcPorosity;
    diffuseColor.rgb *= mix(vec3(1.), pigment, strength);
    if (rcWood) diffuseColor.rgb += vec3(.024, .025, .023) * strength * chalk;
    rcFin.rough += strength * (.13 * chalk - .14 * damp);

    // The edges of old water marks survive a dry day. On brick and
    // facing tiles the mortar wicks moisture up from the paving first.
    // Follow the scan and the same channels that receive the sill dirt.
    float nearWear = rcFacade.x * (1. - smoothstep(.045, .20, max(rcFw.x, rcFw.y)));
    if (nearWear > 0.) {
      float wick = max(rcFin.joint, 1. - rcArm.r);
      float wetLine = .15 + .42 * exposure + .21 * runoff + .084 * wick;
      float edge = rcM.y - wetLine;
      float reach = max(1. - smoothstep(-.16, .09, edge), rcSillGrime);
      float tide = 1. - smoothstep(.0, .075 + rcFw.y, abs(edge));
      float absorption = nearWear * mix(rcPorosity, 1., wick);
      float soak = reach * absorption;
      diffuseColor.rgb *= 1. - vec3(.30, .23, .29) * soak;
      if (!rcWood) {
        float salt = tide * absorption * (.18 + .82 * runoff) * (1. - .82 * rcWet);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.45,.405,.342), .19 * salt);
      }
      rcFin.rough += .17 * wick * soak - .14 * rcWet * soak;
    }
  }
  // Round 27 (second pass, rcOpt11.x: realCity.wallFoot): the contact shade where the wall meets the ground.
  diffuseColor.rgb *= 1. - .32 * rcOpt11.x * (1. - smoothstep(0., .3, rcM.y)) * (1. - smoothstep(.05, .2, rcFw.y));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .6, .58), rcSillGrime * (1. - rcFin.glazed * .4));
}
// Wet: porous surfaces darken; everything gains a film, more in the streaks and on flat ledges, and most at the foot of
// the wall, where the splash off the pavement keeps the bottom metre or so soaked (a sheen that mirrors the street).
float rcPorous = 1. - max(rcFin.glazed, 0.);
float rcSplash = rcWet * rcUpright * (rcWet == 0. || rcM.y >= 1.6 ? 0. :
  1. - smoothstep(.35 + .5 * rcNoise(vec2(rcM.x * 1.9, 4.)), 1.6, rcM.y)) * rcOpt6.z;
diffuseColor.rgb *= 1. - rcWet * .32 * rcPorous - rcSplash * .14 * rcPorous;
float rcGloss = rcFin.gloss + rcWet * (rcFin.glazed > 0. ? rcOpt2.y * rcFin.glazed : .1 + .2 * rcStreak + (1. - rcUpright) * .25)
  + rcSplash * .45;
// Water gathers first in pores and recesses. Keep raised grain rough
// enough to spread the lights even on a rainy night.
float rcPore = rcPorosity * (1. - rcArm.r);
float rcDry = clamp(rcFin.rough + (rcArm.g - .72) * rcPorosity * .56, .17, .99);
rcRough = mix(rcDry, .095, clamp(rcGloss * 1.4 + rcWet * .4 * rcPore, 0., .9));
rcGlossOut = rcGloss;
rcF0 = rcFin.glazed > 0. ? .05 : .035;
rcPigment = diffuseColor.rgb;`)
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  roughnessFactor = rcRough;')
    .replace('#include <normal_fragment_maps>', /* glsl */ `vec3 rcGeoV = normal;
#ifdef USE_NORMALMAP_TANGENTSPACE
  vec3 rcSlope = (rcWood ? texture2D(rcCedarNormal, rcGrain) : texture2D(normalMap, rcRender)).xyz * 2. - 1.;
  if (rcWood && rcTimber) rcSlope.xy = mix(rcSlope.xy, vec2(-rcSlope.y, rcSlope.x), rcFacade.x);
  rcSlope.xy *= normalScale * (.13 + 1.38 * rcPorosity);
  normal = normalize(tbn * rcSlope);
#endif
// Separate broad scan normals from the local joints and bevels for indirect fill.
normal = ksNormal(normal, -vViewPosition, ksUv, ksWall.slope * (ksClay ? .91 : 1.17));
vec3 rcScanV = normal - rcGeoV;
normal = rcBump(-vViewPosition, normal, vec2(dFdx(rcHeight), dFdy(rcHeight)), faceDirection);
if (rcUpright > .5 && rcOpt6.w > 0.) {
  // Each tile's own lean (rcFinish), about the facade's up and along directions in view space.
  vec3 rcUpV = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
  vec3 rcAlongV = normalize(cross(rcUpV, normal));
  normal = normalize(normal + (rcAlongV * rcFin.tilt.x + rcUpV * rcFin.tilt.y) * rcOpt6.w);
}`)
    .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
{
  reflectedLight.indirectDiffuse *= (1. - .84 * rcPore) * mix(1., rcOpt4.y, clamp(cityNight, 0., 1.));
  vec3 rcWorldN = normalize((vec4(normal, 0.) * viewMatrix).xyz);
  vec3 rcV = normalize(cameraPosition - vRcWorld);
  if (rcOpt3.y > 0.) {
    vec3 dif = vec3(0.), spe = vec3(0.);
    rcEmitters(vRcWorld, rcWorldN, rcV, rcRough, rcF0, diffuseColor.rgb, dif, spe);
    reflectedLight.directDiffuse += dif * rcOpt3.y * ((1. + .85 * rcHarbourNight) / 3.14159);
    reflectedLight.directSpecular += spe * rcOpt3.y * (1. + rcHarbourNight * rcWet);
  }
  // The old lamp wash (cityLampHeads), now a share against the analytic lamps.
  if (cityGroundLights > 0. && rcOpt2.w > 0.) {
    float wash = 0.;
    for (int i = 0; i < 6; i++) {
      vec4 head = cityLampHeads[i];
      if (head.w <= 0.) continue;
      vec3 to = head.xyz - vRcWorld;
      float d2 = dot(to, to);
      if (d2 >= 81.) continue;
      float d = sqrt(d2);
      wash += max(dot(rcWorldN, to / max(d, 1e-3)), 0.) * pow(max(1. - d / 9., 0.), 2.) * clamp(1. - (vRcWorld.y - head.y + .5) / 3.5, 0., 1.);
    }
    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1., .7, .42) * min(wash, 1.) * cityLampWash * cityGroundLights * rcOpt2.w;
  }
  // Round 26: the small lamps at the street on the wall round them (an entrance lamp, a lantern, the machines' fronts,
  // a projecting lightbox's tubes), through the tiles' own normals, so their relief and joints answer the lamp; gone
  // within 5 m.
  if (cityGroundLights > 0. && rcOpt7.z > 0.) {
    vec3 small = vec3(0.);
    for (int i = 0; i < 8; i++) {
      vec4 lamp = rcWallLamps[i];
      if (lamp.w == 0.) continue;
      vec3 to = lamp.xyz - vRcWorld;
      float d2 = dot(to, to);
      if (d2 >= 25.) continue;
      float d = sqrt(d2);
      float k = max(dot(rcWorldN, to / max(d, 1e-3)), 0.) * pow(max(1. - d / 5., 0.), 2.) / (.25 + d * d);
      small += (lamp.w > 0. ? vec3(1., .66, .36) : vec3(.72, .84, 1.)) * abs(lamp.w) * k;
    }
    // A projecting sign tints the brick or boards alongside its brackets.
    // Each pair of faces shares a light. Project onto the luminous span
    // so long stacks of kana wash the wall along their whole height.
    for (int j = 0; j < 4; j++) {
      vec4 gas = rcTubeLights[2*j+1];
      if (gas.w == 0.) break;
      vec4 source = rcTubeLights[2*j];
      vec3 delta = source.xyz - vRcWorld;
      delta.y -= clamp(delta.y, -source.w, source.w);
      float d2 = dot(delta, delta);
      if (d2 >= 10.) continue;
      float cosine = max(0., dot(rcWorldN, delta) * inversesqrt(max(.01, d2)));
      small += gas.rgb * (gas.w * cosine * (1. - smoothstep(.25, 10., d2)) / (.8 + d2));
    }
    reflectedLight.directDiffuse += diffuseColor.rgb * small * cityGroundLights * rcOpt7.z;
  }
  // Round 27 (third pass, rcOpt12.x: realCity.eaveWash): toward night a timber front (lapped boards, dark brown timber)
  // takes the warm wash of the lamps under its eaves, its lanterns and lit rooms, brightest at the street floor, as LIGHT's
  // street lights come on. (Compressed: the near-black boards take nearly as much as the pale ones, the grain kept.)
  if (rcOpt12.x > 0. && rcUpright > .5 && cityGroundLights > 0.) {
    float rcLumC = dot(vColor.rgb, vec3(.2126, .7152, .0722));
    float rcWood = rcTimber ? 1. : step(rcLumC, .12) * step(vColor.b * 1.3, vColor.r) * step(.008, rcLumC);
    float rcBand = mix(.45, 1., 1. - smoothstep(3.2, 7.5, rcM.y));
    // The broad pools follow the building's own frame. At shallow
    // angles the varnished boards reflect more of the indoor light.
    float rcBays = rcNoise(rcM * vec2(.67, .53) + rcPhase);
    float rcReturn = 1. - smoothstep(.27, .93, abs(dot(vRcWorldNormal, rcV)));
    rcBand *= (.47 + 1.42 * rcBays * rcBays) * (.86 + .85 * rcReturn)
            * (.72 + .28 * rcArm.r);
    if (rcPhoto < .5) totalEmissiveRadiance += sqrt(diffuseColor.rgb * .1) * vec3(1., .58, .3) * (rcOpt12.x * rcWood * rcBand * cityGroundLights * clamp(cityNight * 1.4 - .2, 0., 1.));
    // Weathered boards return the lamp's light in proportion to their own grey, not a fixed amber.
    else totalEmissiveRadiance += diffuseColor.rgb * vec3(1.55, 1.05, .66) * (rcOpt12.x * rcWood * rcBand * cityGroundLights * clamp(cityNight * 1.4 - .2, 0., 1.));
  }
  // (A doorway's noren, the same switch: the shop's light through the indigo cloth, deep blue, the lamp's warm light
  // through its splits every 45 cm.)
  if (rcCloth && rcOpt12.x > 0.) {
    float rcSplit = 1. - smoothstep(0., rcFw.x * 1.5, abs(fract(rcM.x / .45) - .5) * .45 - .015);
    totalEmissiveRadiance += mix(diffuseColor.rgb * 1.7 + vec3(.02, .012, .004), vec3(.5, .31, .14), rcSplit)
      * (rcOpt12.x * .8 * cityGroundLights * clamp(cityNight * 1.4 - .2, 0., 1.));
  }
  // The world's night fill, and each lit window's spill on the reveals and the wall round it (round 23's attribute).
  vec3 rcN0 = normalize(vRcWorldNormal);
  // The tiles' own relief (the joints' bump and each tile's lean) without most of the scanned plaster's broad waves, which
  // under a light from everywhere read as stripes of light across the wall.
  vec3 rcFillN = normalize((vec4(normalize(normal - rcScanV * .85), 0.) * viewMatrix).xyz);
  float rcFillK = 1.;
  if (rcOpt8.x > 0. && soraGiLevel.y > 0.) {
    // Round 26 (rcOpt8.x, realCity.fillShape): the fill is the light of a hemisphere, not a flat lift: the lit cloud deck
    // over the rooflines (cosine-weighted) and the lit street below and in front of the wall (wrapped), so faces turned up
    // (ledges, the joints' lower lips, tiles leaning back) take more and faces turned down or along the street (soffits,
    // reveals, flanks) less; the joints and the wall just under a sill see less of either. A wall facing the street takes
    // the flat fill's mean: the hemisphere is normalised to it, the joints' shade to their share of the face (jointMean).
    // The street lies across the camera's line of travel (the camera is on the road): horizontal, toward that line.
    vec2 rcAlong = vec2(viewMatrix[0][2], viewMatrix[2][2]);
    rcAlong = dot(rcAlong, rcAlong) > .0025 ? normalize(rcAlong) : vec2(0., 1.);
    vec2 rcAcross = cameraPosition.xz - vRcWorld.xz; rcAcross -= dot(rcAcross, rcAlong) * rcAlong;
    float rcSpan = length(rcAcross);
    vec3 rcStreet = rcSpan > .3 ? vec3(rcAcross.x, 0., rcAcross.y) / rcSpan : normalize(vec3(rcN0.x, 0., rcN0.z) + vec3(1e-4, 0., 0.));
    vec3 rcToStreet = normalize(rcStreet - vec3(0., .6, 0.));
    float rcHemi = (1.5 * (.5 + .5 * rcFillN.y) + .5 * (.5 + .5 * dot(rcFillN, rcToStreet))) * (1. / 1.2144);
    float rcOcc = (1. - .45 * rcFin.joint) / (1. - .45 * rcFin.jointMean);
    if (vRcSpill.z > .5 && vRcSpill.y < 0. && abs(vRcSpill.x) < .02) rcOcc *= mix(.55, 1., smoothstep(0., .3, -vRcSpill.y));
    rcFillK = mix(1., rcHemi * rcOcc, rcOpt8.x);
  }
  totalEmissiveRadiance += diffuseColor.rgb * soraGiFill * soraGiLevel.y * rcOpt3.x * rcFillK;
  if (rcWood && soraGiLevel.y > 0. && rcOpt3.x > 0.) {
    // The open sky appears in the lacquer between the posts. The
    // upward slope of a board catches a cooler reflection, while the
    // underside receives light from the wet pavement. Sample the actual
    // profile of each joint, including its absorption and local relief.
    float incidence = clamp(dot(rcWorldN,rcV),0.,1.);
    float reflectionY = 2.*incidence*rcWorldN.y - rcV.y;
    float open = smoothstep(-.18,.58,reflectionY);
    float edge = 1. - incidence;
    float coat = (.13 + .87*edge*edge) * (.28 + .72*rcWet);
    vec3 sky = vec3(.047,.067,.169) * open * (.61 + .39*rcArm.r);
    vec3 ground = vec3(.087,.044,.017) * (1. - open)
      * (1.-smoothstep(1.6,9.,rcM.y)) * cityGroundLights;
    float visible = rcFillK * (1. - .85*rcFin.joint) * (.46 + .54*rcArm.r);
    totalEmissiveRadiance += (sky+ground) * (coat*visible*soraGiLevel.y*rcOpt3.x);
  }
  if (rcHarbourNight > 0. && rcUpright > .5 && !rcWood && !rcSheet && !rcCloth) {
    // The cloud deck above the canal and the warm pavement below it
    // reach different faces of the stone. Mortar stays in shadow and
    // water running down from the sills catches the sky at a slant.
    float skyFace = clamp(.56 + 1.65 * rcWorldN.y, 0., 1.);
    float surfaceLight = rcFillK * (1. - .63 * rcFin.joint) * (.51 + .49 * rcArm.r);
    float grazing = 1. - abs(dot(rcWorldN, rcV));
    float film = rcWet * (.26 + .74 * rcStreak) * grazing * (1. - smoothstep(.08, .32, rcFw.x));
    vec3 deck = vec3(.052,.083,.143) * skyFace * (1. + 1.4 * film);
    vec3 apron = vec3(.062,.038,.019) * (1. - skyFace) * (1. - smoothstep(1.8, 8., rcM.y));
    totalEmissiveRadiance += sqrt(max(diffuseColor.rgb, vec3(0.))) * (deck + apron)
      * (rcHarbourNight * surfaceLight * soraGiLevel.y * rcOpt3.x);
  }
  if (vRcSpill.z > .5 && soraGiLevel.z > 0.) {
    float kind = vRcSpill.z - 1., rcD = length(vRcSpill.xy), reach = max(1. - rcD, 0.);
    float rcSpillK = reach * reach * .2;
    if (rcOpt8.y > 0.) {
      // Round 26 (rcOpt8.y, realCity.roomSpill): a lit room lights the wall round its window softly (a broad shoulder,
      // (1 - d^2)^2 of the reach), the sill and the spandrel under it most (its corners carry their place negated,
      // period-city spillBelow), through the tile's own normals: under the opening the light falls from above, so the
      // joints' lower lips and tiles leaning back catch it. It replaces round 23's (reach^2, gone at its room's edge, so
      // every pier between two lit windows showed a dark line): along the wall it falls only to .64 at the room's edge
      // (the pier's middle: the next window of a suite lights the other half alike), and dies away up and down the
      // spandrels, where its room ends between the floors.
      float rcSoftD = length(vec2(vRcSpill.x * .45, vRcSpill.y));
      float rcSoft = max(1. - rcSoftD * rcSoftD, 0.); rcSoft *= rcSoft;
      vec3 rcFrom = normalize(rcN0 + vec3(0., vRcSpill.y < -.02 ? 1. : 0., 0.));
      float rcFacing = max(dot(rcFillN, rcFrom), 0.) / max(dot(rcN0, rcFrom), .2);
      rcSpillK = rcOpt8.y * .6 * rcSoft * (vRcSpill.y < -.02 ? 1.25 : .75) * rcFacing;
      if (kind > .5 && kind < 1.5) rcSpillK *= 1. + .25 * rcHarbourNight;
    }
    // The glass's own decision (rcRoomLit): a dark room lights nothing round it. The light leaves the window at a
    // grazing angle, so the tile and panel joints' recesses stay in shade between lit faces.
    totalEmissiveRadiance += diffuseColor.rgb * cityWindowSpill(rcRoomSeed(vRcSpill.w), kind) * (rcRoomLit(vRcSpill.w, kind)
      * rcSpillK * soraGiLevel.z * (kind > 1.5 && kind < 2.5 ? cityWallGi.z : cityWallGi.y) * cityWindows.y * (1. - .7 * rcFin.joint));
  }
  float rcSheenNight = clamp(rcSky.w * 2. - 1., 0., 1.);
  if (rcOpt8.z > 0. && rcFin.glazed > 0. && rcSheenNight > 0.) {
    // Round 26 (rcOpt8.z, realCity.tileSheen): wet glaze at night mirrors the lit cloud deck over the rooflines (LIGHT's
    // haze) and the lit street under them (the fill), each tile by its own lean, in a lobe as broad as its roughness
    // (Karis' fit of the environment BRDF); where single tiles show (the pipeline's reflections take the facade whole);
    // from LIGHT's night .5 on (none by day or at sunrise).
    vec3 rcR = reflect(-rcV, rcWorldN);
    vec3 rcSeen = mix(soraGiFill * (soraGiLevel.y * .5), rcSky.rgb, smoothstep(-.1, .3, rcR.y));
    vec4 rcC = rcRough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04);
    float rcA = min(rcC.x * rcC.x, exp2(-9.28 * max(dot(rcWorldN, rcV), 0.))) * rcC.x + rcC.y;
    vec2 rcAB = vec2(-1.04, 1.04) * rcA + rcC.zw;
    reflectedLight.directSpecular += rcSeen * ((rcF0 * rcAB.x + rcAB.y) * rcFin.glazed * rcFin.resolved * (.5 + .5 * rcWet)
      * rcSheenNight * rcOpt8.z * 2.);
  }
  if (rcOpt5.x > .5) { reflectedLight.directDiffuse *= .15; reflectedLight.indirectDiffuse *= .15; reflectedLight.directSpecular *= .15; totalEmissiveRadiance *= .15; }
}`);
}

function realWall(u: CityUniformSet): THREE.MeshStandardMaterial {
  const plaster = scannedSurface('grey_plaster_03');
  const cedar = scannedSurface('japanese_cedar_planks');
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: plaster.map, normalMap: plaster.normalMap,
    normalScale: new THREE.Vector2(.55, .55), roughness: .9, metalness: 0 });
  material.name = 'real-city-wall';
  material.userData.warmTextures = [cedar.map, cedar.normalMap, cedar.roughnessMap, plaster.roughnessMap];
  material.onBeforeCompile = shader => realWallShader(shader, u, { cedar, plaster });
  material.customProgramCacheKey = () => 'real-city-wall-v8';
  return material;
}

/** The window glass: a room behind every pane. */
/** realGlass's program edits (pure: tests run them on three's own shader source). */
export function realGlassShader(shader: RealShader, u: CityUniformSet, rooms: { texture: THREE.Texture | null; ready: { value: number } }): void {
  shareOptions(shader);
  shader.uniforms.rcGlassTubes = realTubeLights;
  shader.uniforms.cityWindows = u.windows; shader.uniforms.cityNight = u.cityNight; shader.uniforms.cityLobbyShare = u.lobbyShare;
  shader.uniforms.cityWindowLook = u.windowLook; shader.uniforms.cityUpperGain = u.upperGain;
  shader.uniforms.rcRooms = { value: rooms.texture }; shader.uniforms.rcRoomsReady = rooms.ready;
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'attribute vec2 cityWindow; varying vec2 vRcWindow; varying vec2 vRcPane;\nvoid main() {')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRcWindow = cityWindow; vRcPane = uv;');
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', UNIFORMS_GLSL
      + 'uniform vec4 cityWindows; uniform float cityNight; uniform float cityLobbyShare; uniform vec3 cityWindowLook; uniform float cityUpperGain;\n'
      + 'uniform sampler2D rcRooms; uniform float rcRoomsReady; uniform vec4 rcGlassTubes[8];\nvarying vec2 vRcWindow; varying vec2 vRcPane;\n'
      + u.windowLitGlsl + RC_COMMON_GLSL + RC_PLATE_GLSL + RC_JOINERY_GLSL + RC_ROOM_GLSL + RC_UPPER_LIT_GLSL
      + '\nvoid main() {\n  float rcGlossOut = 0.; vec3 rcGlow = vec3(0.); vec3 rcDayLamp = vec3(0.); float rcReveal = 0., rcSunIn = 1., rcSkyIn = 1.;')
    .replace('#include <fog_fragment>', /* glsl */ `#include <fog_fragment>
#ifdef USE_FOG
// Round 27 (CITY, realCity.windowGlow): a lit window seen through the wet air loses little of its light: rain and mist
// scatter it forward, into a glow round the window, not away (the haze's own phase leans that way); the fog's mix took it
// all, so far offices stood as grey slabs in the rain. The share of the room's light the air took, given back.
gl_FragColor.rgb += rcGlow * fogFactor * rcOpt9.x;
#endif`)
    .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
// The pane's frame from screen derivatives: metres per pane along (T) and up (B), the inward normal.
vec3 rcP = -vViewPosition, rcPx = dFdx(rcP), rcPy = dFdy(rcP);
vec2 rcUx = dFdx(vRcPane), rcUy = dFdy(vRcPane);
float rcDet = rcUx.x * rcUy.y - rcUx.y * rcUy.x;
float rcSafe = abs(rcDet) > 1e-12 ? rcDet : 1.;
vec3 rcT = (rcPx * rcUy.y - rcPy * rcUx.y) / rcSafe, rcB = (rcPy * rcUx.x - rcPx * rcUy.x) / rcSafe;
vec2 rcDims = max(vec2(length(rcT), length(rcB)), vec2(.05));
vec3 rcTn = rcT / rcDims.x, rcBn = rcB / rcDims.y, rcN = normalize(cross(rcTn, rcBn));
rcN *= dot(rcN, rcP) > 0. ? 1. : -1.;
float rcMpp = max(length(rcPx), length(rcPy));
// (Round 27, second pass: a pane's kind carries REAL_SHOJI_PANE and REAL_FLUSH_PANE, geometry.ts.)
// (Round 27, fourth pass: and over them a paper-screened house's mood, REAL_HOUSE_MOOD.)
float rcMood = floor(vRcWindow.y / ${REAL_HOUSE_MOOD}.), rcKindMood = vRcWindow.y - ${REAL_HOUSE_MOOD}. * rcMood;
float rcShoji = step(${REAL_SHOJI_PANE - .5}, rcKindMood), rcKindFlush = rcKindMood - ${REAL_SHOJI_PANE}. * rcShoji;
float rcFlush = step(${REAL_FLUSH_PANE - .5}, rcKindFlush);
float rcSeed = rcRoomSeed(vRcWindow.x), rcKind = rcKindFlush - ${REAL_FLUSH_PANE}. * rcFlush, rcLate = rcRoomLate(vRcWindow.x);
// Old float glass: each pane a hair off true, so the street's reflection breaks from pane to pane.
{
  float w1 = fract(rcSeed * 71.3 + .2) - .5, w2 = fract(rcSeed * 37.9 + .7) - .5;
  normal = normalize(normal + (rcTn * w1 + rcBn * w2) * .018);
}`)
    .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
// The pane's inner face reflects too (glassFaces 2): R + (1 - R)^2 R / (1 - R^2) = 2R / (1 + R) of the light, the sky and
// the street over the rooms by day; the sash (metal) as it was.
if (rcOpt7.x > 1.5) {
  float rcFaces = 2. / (1. + rcFresnel(.04, abs(dot(normalize(normal), normalize(vViewPosition)))));
  reflectedLight.indirectSpecular *= mix(1., rcFaces, rcGlassPart); reflectedLight.directSpecular *= mix(1., rcFaces, rcGlassPart);
}
// Round 27 (second pass, realCity.reveals): the opening's own shade. By day the sun reaches the glass (and a drawn reveal)
// only past the lintel and the jambs; the glass mirrors the sky only where its reflected ray leaves the opening, the
// soffit or a jamb (darker than the sky) where it does not.
reflectedLight.directDiffuse *= rcSunIn; reflectedLight.directSpecular *= rcSunIn;
reflectedLight.indirectSpecular *= mix(.3, 1., rcSkyIn);
#if defined( RE_IndirectDiffuse )
// Round 27 (second pass, rcOpt9.y): by day an office's fittings (and a lobby's) burn against the sky's light on the pane.
reflectedLight.indirectDiffuse += rcDayLamp * (irradiance + iblIrradiance) * RECIPROCAL_PI;
#endif`)
    .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
float rcGlassPart = 0.;
{
  float hall = step(4.5, rcKind), lobby = step(3.5, rcKind) * (1. - hall), dark = step(2.5, rcKind) * step(rcKind, 3.5);
  float kindRoom = hall > .5 ? 4. : rcKind;
  vec2 pane = vRcPane;
  // Use the face's first derivatives. Both the inset coordinates and the
  // pane dimensions below already depend on derivatives of the projection.
  vec2 fwM = max((abs(rcUx) + abs(rcUy)) * rcDims, vec2(.0001));
  vec3 d = normalize(rcP);
  vec3 dir = vec3(dot(d, rcTn), dot(d, rcBn), max(dot(d, rcN), .03));
  // Round 27 (second pass, rcOpt10.y: realCity.reveals): the opening's depth. A flush pane (a flank's grid, a distant
  // row's windows) draws its reveals itself: the eye's ray from the wall's plane meets the glass rcOpt10.z deeper, or a
  // reveal on the way (the soffit, a jamb, the sill), a plain rendered face lit by the scene's own lights. Every pane then
  // takes its opening's shade (rcSunIn, rcSkyIn: its depth, built or drawn, 16 cm where built).
  vec3 rcRevealAt = vec3(0.), rcRevealN = vec3(0.);
  if (rcOpt10.y > 0.) {
    float depthM = rcFlush > .5 ? rcOpt10.z : .16;
    vec2 at0 = clamp(pane, 0., 1.) * rcDims;
    vec2 glassAt = at0;
    if (rcFlush > .5) {
      float tg = depthM / dir.z;
      float tx = dir.x > 1e-4 ? (rcDims.x - at0.x) / dir.x : dir.x < -1e-4 ? -at0.x / dir.x : 1e9;
      float ty = dir.y > 1e-4 ? (rcDims.y - at0.y) / dir.y : dir.y < -1e-4 ? -at0.y / dir.y : 1e9;
      float th = min(tx, ty);
      if (th < tg) {
        rcReveal = 1.;
        rcRevealN = tx < ty ? (dir.x > 0. ? -rcTn : rcTn) : (dir.y > 0. ? -rcBn : rcBn);
        rcRevealAt = vec3(at0 + dir.xy * th, dir.z * th);
      } else { glassAt = at0 + dir.xy * tg; pane = glassAt / rcDims; }
    }
    vec2 soft = max(fwM * 1.5, vec2(.01));
    // The reflected ray leaves the opening (the eye's ray mirrored in the glass: across by the same run again).
    vec2 exitAt = glassAt + dir.xy * (depthM / dir.z);
    vec2 sky2 = smoothstep(-soft, soft, exitAt) * smoothstep(-soft, soft, rcDims - exitAt);
    rcSkyIn = rcReveal > .5 ? 1. : sky2.x * sky2.y;
#if NUM_DIR_LIGHTS > 0
    // The key light (the sun by day; none of this at night, when it is the moon and the spots light the fronts).
    vec3 toKey = directionalLights[0].direction;
    vec3 kp = vec3(dot(toKey, rcTn), dot(toKey, rcBn), -dot(toKey, rcN));
    vec3 lit = rcReveal > .5 ? rcRevealAt : vec3(glassAt, depthM);
    vec2 sunAt = lit.xy + kp.xy * (lit.z / max(kp.z, .02));
    vec2 sun2 = smoothstep(-vec2(.02), vec2(.02), sunAt) * smoothstep(-vec2(.02), vec2(.02), rcDims - sunAt);
    rcSunIn = mix(1., kp.z > .02 ? sun2.x * sun2.y : 1., 1. - clamp(cityNight, 0., 1.));
#endif
  }
  vec3 o = vec3(clamp(pane, 0., 1.) * rcDims, 0.);
  float paneShare = rcOpt10.w * (1. - rcShoji) * (1. - rcReveal);
  float sheetM = (rcKind < .5 ? .003 : .006) * paneShare * (1. - smoothstep(.014,.058,rcMpp));
  if (sheetM > 0.) o.xy += rcPlateOffset(dir.xy,dir.z,sheetM);
  float dist = length(rcP);
  // The room's light: lit by suite (cityWindowLit, window-suites.ts), at the ladder's level, in a real lamp colour.
  // The real picture's share of upper rooms (suites stay whole: the seed decides), the same decision as their spill.
  float lit = dark > .5 ? 0. : rcRoomLit(vRcWindow.x, rcKind);
  float officeNight = rcKind > .5 && rcKind < 1.5 ? rcHarbourNight * rcLate : 0.;
  // Give otherwise identical rooms in a clamped run different furniture
  // and shades. The lighting decision above still uses the carried seed.
  if (officeNight > 0. && rcSeed > .998)
    rcSeed = fract(rcSeed + .217 * floor((-vRcWindow.x - 1.) * .5));
  float rcDusk = clamp(cityNight, 0., 1.) * (1. - clamp(rcSky.w, 0., 1.));
  // (Round 27, second pass, realCity.shoji: an inn's guests are in by dusk: four rooms in five lit toward night; fifth
  // pass, rcOpt14.x: realCity.duskInns: nearly every screen at dusk, the mock-ups' upper floors.)
  float rcInnShare = mix(.8, rcOpt14.x > 0. ? rcOpt14.x : .8, rcDusk);
  if (rcShoji > .5 && rcOpt11.w > 0.) lit = max(lit, step(fract(rcSeed * 71.3 + .19), rcInnShare * clamp(cityNight * 1.5, 0., 1.)));
  // (Photographed: a third of the guests are at the bath or asleep, whatever the block's own hours.)
  if (rcPhoto > .5 && rcShoji > .5 && rcOpt11.w > 0.) lit *= step(fract(rcSeed * 217.9 + .63), .72);
  // (Round 27, fourth pass, rcOpt13.x: realCity.duskPaper: a dark house keeps a lamp in one room in six.)
  if (rcShoji > .5 && rcOpt11.w > 0. && rcOpt13.x > 0. && rcMood > .5 && rcMood < 1.5) lit = step(fract(rcSeed * 53.1 + .7), .17) * step(.5, lit);
  float level = 1.;
  float h = fract(rcSeed * 911.71 + .57), tv = fract(rcSeed * 13.71 + .11);
  vec3 colour;
  // Offices: warm rooms first (the target's rows of amber floors: warm-white tubes, tungsten desk lamps), then tubes of
  // every age and make (neutral, cool daylight, a few gone green).
  if (rcKind > .5 && rcKind < 1.5) colour = h < .4 ? vec3(1., .78, .52) : h < .62 ? vec3(1., .88, .7) : h < .74 ? vec3(1., .68, .4) : h < .86 ? vec3(.96, .96, .9) : h < .95 ? vec3(.86, .93, 1.) : vec3(.86, 1., .84);
  else if (rcKind < .5) colour = tv < cityWindows.z * .5 ? vec3(.42, .55, 1.) * .6 : h < .3 ? vec3(.95, .96, 1.) : vec3(1., .68, .4);
  else colour = vec3(1., .84, .62);
  // Round 27 (second pass, rcOpt11.y: realCity.warmFloors): a late block's offices (the start's and Tokyo's towers) burn
  // as the target's floors do: most a deep warm white (old tubes behind amber-tinted blinds), a few cooler, the rest a
  // pale warm; floors share a hue more often than not (the floor's seed carries most of a pane's).
  bool rcWarm = rcOpt11.y > 0. && rcLate > .5 && rcKind > .5 && rcKind < 1.5;
  if (rcWarm) colour = h < .62 ? vec3(1., .54, .24) : h < .82 ? vec3(1., .68, .4) : h < .93 ? vec3(.92, .94, .96) : vec3(.8, .9, 1.);
  if (officeNight > 0. && rcWarm) {
    // Tenants buy tubes by the box. Keep a common tint along a row,
    // broken here and there by a single cooler replacement.
    float tube = fract(3.13 * rcSeed + .18);
    vec3 tint = tube < .57 ? vec3(1.,.55,.25) : tube < .81 ? vec3(1.,.75,.52) : vec3(.83,.96,.93);
    colour = mix(colour, tint, .7 * officeNight);
  }
  // (realCity.shoji: an inn's lamps behind paper, warm.)
  if (rcShoji > .5 && rcOpt11.w > 0.) colour = h < .8 ? vec3(1., .66, .36) : vec3(1., .78, .52);
  if (lobby < .5 && hall < .5 && rcKind < 1.5) level = cityWindowLadder(rcSeed, rcKind, colour).w;
  if (hall > .5) level = 1.4;
  // A late block's rooms burn evenly (realCity.lateRooms): none at the ladder's dim rung, a narrower spread.
  level = rcLate > .5 ? max(level, .75) * (.9 + .4 * fract(rcSeed * 1371.3 + .41)) : level * (.35 + fract(rcSeed * 1371.3 + .41));
  // (realCity.shoji: an inn's rooms lit alike, a lamp behind each screen.)
  // (Round 27, fifth pass, realCity.duskGlow: at dusk room by room, some lamps low, some bright.)
  if (rcShoji > .5 && rcOpt11.w > 0.) level = mix(.85 + .3 * fract(rcSeed * 1371.3 + .41), .55 + .8 * fract(rcSeed * 1371.3 + .41), rcOpt14.y > 0. ? rcDusk : 0.);
  // Exposed for the street, a row of paper screens at one level clips to the same cream. Most rooms burn one low lamp, a
  // few the lot; two in three are tungsten, the rest the ring tubes of the time, warm or cool.
  if (rcPhoto > .5 && rcShoji > .5 && rcOpt11.w > 0.) {
    level = .045 + .52 * pow(fract(rcSeed * 1371.3 + .41), 2.3);
    colour = h < .66 ? vec3(1., .56, .25) : h < .86 ? vec3(1., .74, .47) : vec3(.86, .95, .84);
  }
  vec3 light = colour * level * lit * cityWindows.y * rcOpt.x * (lobby < .5 && rcKind < 1.5 ? cityUpperGain : 1.);
  // Office tubes behind the heavy tinted glass and light from the
  // reception desks. Apply this before blinds, furniture and Fresnel.
  if (rcKind > .5 && rcKind < 1.5)
    light *= mix(vec3(1.), vec3(2.65, 2.52, 2.29), rcHarbourNight);
  else if (lobby > .5) light *= 1. + .61 * rcHarbourNight;
  // Warm-white lamps above desks, behind the dark sashes. The tubes are
  // brightest on the night run. Keep the lit floors distinct at sunrise by
  // balancing their emission against the same exposure as the street.
  if (rcOpt13.w > .5 && rcWarm) {
    float morning = (1. - clamp(cityNight, 0., 1.)) * rcOpt9.y;
    light *= vec3(3.24, 3.16, 2.75) * (1. + .56 * morning) / max(1., rcOpt13.z);
    // Most night shifts go home together, but bands of office lamps
    // stay on at dawn. Follow each suite's own opening order.
    float early = 1. - smoothstep(.58, .98, floor((-vRcWindow.x - 1.) * .5) / ${LATE_FLOOR.steps}.);
    light += colour * (early * morning * (1. - lit) * cityWindows.y * rcOpt.x * rcOpt4.x * 1.9);
    light *= mix(vec3(1.), vec3(1.,.79,.46), morning);
  }
  // Round 27 (fifth pass, rcOpt14.y: realCity.duskGlow): at dusk a home's lamps burn brighter and warmer against the sky not
  // yet dark (the mock-ups' amber upper floors); a television's blue stays, and an inn's screens take it through duskPaper.
  if (rcOpt14.y > 0. && rcKind < .5 && rcShoji < .5)
    light *= mix(vec3(1.), vec3(1.1, .8, .52) * rcOpt14.y, rcDusk * step(cityWindows.z * .5, tv));
  // A room under a few pixels (its pane's shorter side) is a flat glow with its ceiling lamp's gradient, the traced room's
  // mean; a dark room at night shows nothing of itself either way. Between 5 and 9 pixels the two cross-fade.
  float near = rcOpt5.z > .5 ? smoothstep(5., 9., min(rcDims.x, rcDims.y) / max(rcMpp, 1e-5)) : 1.;
  if (rcOpt5.z > .5 && lit < .5 && cityNight > .5) near *= officeNight * smoothstep(.04, .5, lit);
  vec3 alb = vec3(.34, .32, .29) * mix(.8, 1.15, pane.y);
  vec3 room = light * alb;
  if (near > 0.) {
    vec3 albRoom;
    vec3 traced = rcRoom(o, dir, rcDims, rcSeed, kindRoom, light, rcMpp, dist, officeNight, albRoom);
    room = mix(room, traced, near); alb = mix(alb, albRoom, near);
  }
  // The cloth tracks follow the same displaced ray as the furniture.
  // Put the sash, seal and water back on the outside surface below.
  vec2 outerPane = pane;
  pane = o.xy / rcDims;
  float treat = fract(rcSeed * 331.7 + .29), cloth = fract(rcSeed * 613.1 + .71);
  // A late block's rooms show (realCity.lateRooms): an office's blinds lowered half or a third in .3 of its rooms and shut
  // in .02 (not .15); a home's curtains drawn shut in .08 (not .2), the rest drawn back to the sides.
  if (rcLate > .5 && (rcKind > .5 ? treat >= .32 && treat < .45 : treat >= .08 && treat < .2)) treat = rcKind > .5 ? .5 : .26 + (treat - .08) * 4.3;
  float clothK = rcFacade.y * (1. - smoothstep(.085, .28, max(fwM.x, fwM.y)));
  vec2 drape = rcClothAt(pane, rcDims, dir, .13 + .075 * cloth, clothK);
  if (rcShoji > .5 && rcOpt11.w > 0.) treat = .9;
  // Round 27 (second pass): the share of the pixel that is a treatment hanging at the glass (blinds, curtains, frosted
  // glass), lit by day straight through the pane, not by the light that reaches the room's depth.
  float atGlass = 0.;
  // Round 27 (furnish): more offices' blinds part drawn, each lowered its own way (a tenth to two thirds of the pane).
  bool rcBlinds = rcOpt7.w > 0. ? treat < .58 && !(rcLate > .5 && treat >= .5) : treat < .45;
  if (rcKind > .5 && rcKind < 1.5 && rcBlinds) {
    float lowered = rcOpt7.w > 0. ? (treat < .03 ? 0. : .35 + .55 * fract(treat * 17.3)) : treat < .15 ? .45 : treat < .3 ? .7 : 0.;
    // One blind on each side of a wide bay, recessed behind the frame.
    // The neighbouring desk can leave its blind almost fully open.
    float shade = rcOpt7.w > 0. ? officeNight * clothK : 0.;
    vec2 slats = rcClothAt(pane, rcDims, dir, .105, shade);
    float panel = rcDims.x > 1.85 ? step(.5, slats.x) : 0.;
    float drop = lowered + panel * (.68 * cloth - .34) - .115;
    lowered = mix(lowered, clamp(drop,.03,.94), shade);
    float hem = (slats.y - lowered) * rcDims.y;
    float cover = mix(step(0., hem), smoothstep(-.5 * fwM.y, .5 * fwM.y, hem), shade);
    if (cover > 0.) {
      float gap = rcJoint(slats.y * rcDims.y, .025, .007 + shade * (.009 * cloth - .004), fwM.y * 1.3);
      vec3 slat = rcWarm && h < .8 ? vec3(.7, .55, .36) : vec3(.62, .62, .6);
      vec3 blind = slat * (light * .3 * mix(.75, 1.1, pane.y) + .02);
      if (rcOpt7.w > 0.) {
        // Round 27 (furnish): the slats glow with the room behind them (light passes and bounces between them), a pale
        // striped panel over the room, its bottom rail a dark line at the lowered edge.
        float rail = 1. - smoothstep(.0, max(fwM.y * 1.5, .01), hem - .035);
        blind = slat * light * (.5 + .25 * pane.y) * (1. - .55 * rail) + .01;
        // A pair of ladder tapes per panel. Average their narrow shadows
        // over the horizontal footprint independently of the slat pitch.
        if (shade > 0.) {
          float pitch = rcDims.x * (rcDims.x > 1.85 ? .5 : 1.);
          float tape = rcJoint(slats.x * rcDims.x + .25 * pitch, .5 * pitch, .021, fwM.x);
          blind *= 1. - shade * (.46 * tape + .33 * (1. - smoothstep(.0, .24, hem)));
        }
      }
      atGlass = cover * (1. - gap);
      room = mix(room, blind, cover * (1. - gap * .8)); alb = mix(alb, slat * .5, atGlass);
    }
  } else if (rcKind < .5 && treat >= .26 && treat < .78) {
    // Most homes: curtains drawn back to the sides, backlit where they hang, the room between them.
    vec3 fabric = cloth < .4 ? vec3(.9, .78, .58) : cloth < .7 ? vec3(.8, .55, .45) : cloth < .85 ? vec3(.62, .7, .55) : vec3(.92, .9, .86);
    float wL = .12 + .16 * fract(cloth * 7.3), wR = .12 + .16 * fract(cloth * 3.1 + .4);
    float folds = .8 + .2 * sin(pane.x * rcDims.x * 30. + rcSeed * 40.) * (1. - smoothstep(.02, .06, fwM.x));
    folds = mix(folds, rcPleat(drape * rcDims, fwM.x, cloth), clothK);
    float tie = 1. - clothK * .33 * sin(3.14159 * drape.y);
    float margin = fwM.x / rcDims.x;
    float hang = max(1. - smoothstep(wL * tie - margin, wL * tie, drape.x),
      smoothstep(1. - wR * tie, 1. - wR * tie + margin, drape.x));
    room = mix(room, fabric * light * .28 * folds * mix(.7, 1.1, pane.y) + room * .06, hang);
    alb = mix(alb, fabric * .5 * mix(1., folds, clothK), hang); atGlass = hang;
  } else if (rcKind < .5 && treat < .26) {
    if (treat < .2) {
      vec3 fabric = cloth < .5 ? vec3(.95, .82, .62) : cloth < .8 ? vec3(.86, .6, .5) : vec3(.72, .78, .6);
      float folds = .82 + .18 * sin(pane.x * rcDims.x * 26. + rcSeed * 40.) * (1. - smoothstep(.02, .06, fwM.x));
      folds = mix(folds, rcPleat(drape * rcDims, fwM.x, cloth), clothK);
      float open = 1. - smoothstep(.0, max(.05, fwM.x / rcDims.x), abs(drape.x - .35 - cloth * .3) - .06);
      // Backlit cloth: the lamp's glow through it brighter toward the top, the room's shapes faintly behind.
      room = mix(fabric * light * .3 * folds * mix(.7, 1.1, pane.y) + room * .08, room, open * .7);
      alb = mix(fabric * .5 * mix(1., folds, clothK), alb, open * .7); atGlass = 1. - open * .7;
    } else {
      // Frosted glass: the room's light diffused, a soft bright patch where the lamp hangs.
      vec2 lampAt = vec2(.5 + (cloth - .5) * .4, .8);
      room = light * (.18 + .3 * exp(-6. * dot(pane - lampAt, pane - lampAt))) + room * .05; alb = vec3(.5); atGlass = 1.;
    }
  }
  // Round 27 (second pass, rcOpt11.w: realCity.shoji): an inn's room behind paper screens: sliding panels of paper on a
  // timber lattice (kumiko, 28 x 22 cm) a hand inside the glass, glowing with the room's lamp (the paper diffuses it
  // whole), one panel in four slid aside; by day pale paper in the daylight.
  if (rcShoji > .5 && rcOpt11.w > 0.) {
    // Project the screen onto a separate track inside the outer glazing.
    // Fit whole lights into each leaf. The meeting stiles are wider than
    // the kumiko and the paper takes their diffuse shadow on either side.
    vec2 m = rcClothAt(pane, rcDims, dir, .083, clothK) * rcDims;
    float leaves = max(2., floor(rcDims.x / 1.02 + .5));
    float leafW = rcDims.x / leaves;
    float panel = clamp(floor(m.x / leafW), 0., leaves - 1.);
    float slid = step(fract(rcSeed * 41.7 + panel * .37), .25);
    vec2 leaf = vec2(leafW, rcDims.y);
    vec2 pitch = leaf / max(vec2(1.), floor(leaf / vec2(.28,.22) + .5));
    vec2 travel = dir.xy * (.009 * clothK / max(dir.z,.16));
    vec2 post = rcBars(m.x, pitch.x, .014, travel.x, fwM.x);
    vec2 rail = rcBars(m.y, pitch.y, .013, travel.y, fwM.y);
    float stile = rcJoint(m.x, leafW, .046, fwM.x);
    float vertical = max(post.x + post.y, stile);
    float bar = clamp(1. - (1. - vertical) * (1. - rail.x - rail.y), 0., 1.);
    float shade = rcJoint(m.x, pitch.x, .045, fwM.x) + rcJoint(m.y, pitch.y, .043, fwM.y);
    vec3 paper = vec3(.9, .76, .52), glow = paper * light * 1.6 * mix(.85, 1.05, pane.y);
    // A soft pool from a ceiling pendant. The whole front sees the same
    // lamp, even across sliding leaves. The paper thins in irregular patches.
    vec2 toLamp = m - rcDims * vec2(.25 + .5 * cloth,.74);
    float pool = 1. / (1. + dot(toLamp, toLamp) * .94);
    float fleck = (rcNoise(m * vec2(8.,17.) + rcSeed) - .5) * (1. - smoothstep(.018,.077,max(fwM.x,fwM.y)));
    paper *= 1. + .124 * fleck - .115 * shade;
    glow *= (.69 + .78 * pool + .18 * fleck) * (1. - .16 * shade);
    if (rcOpt13.x > 0.) {
      // Round 27 (fourth pass, rcOpt13.x: realCity.duskPaper): before the sky is dark the lamplight on the paper is drawn
      // over the dusk frame's exposure (rcOpt13.z) as the night draws it, a deeper amber; and a house of mood 2 shows a
      // seated figure's shadow (head and shoulders) on a screen in three.
      glow *= mix(vec3(1.), (rcOpt14.y > 0. ? vec3(1.2, .7, .34) : vec3(1.1, .8, .5)) * rcOpt13.x / max(rcOpt13.z, 1.), rcDusk);
      if (rcMood > 1.5 && fract(rcSeed * 29.7 + .3) < .34) {
        vec2 fig = vec2(rcDims.x * (.3 + .4 * fract(rcSeed * 7.1)), 0.);
        float head = length((m - fig - vec2(0., .78)) / vec2(.1, .12)), body = length((m - fig - vec2(0., .28)) / vec2(.26, .42));
        glow *= 1. - .78 * (1. - smoothstep(.85, 1.15, min(head, body)));
      }
    }
    room = mix(glow * (1. - .965 * bar), room, slid);
    alb = mix(mix(alb, paper * .5, 1. - slid), vec3(.1, .07, .045), bar * (1. - slid));
    atGlass = 1. - slid;
  }
  // Round 27 (second pass, dayRooms): by day most flats keep a lace curtain (レースカーテン) drawn across the glass between
  // their curtains, a pale sheer that hides the room and catches the daylight; drawn back toward evening. (Round 27, third
  // pass, rcOpt12.z: realCity.dayCurtains: nearly every flat's, a denser sheer: a sunlit curtain, not a dark pane.)
  if (rcOpt9.y > 0. && rcKind < .5 && rcShoji < .5 && treat >= .26 && fract(rcSeed * 97.3 + .41) < (rcOpt12.z > 0. ? .9 : .7)) {
    float sheer = (rcOpt12.z > 0. ? .66 : .36) * (1. - clamp(cityNight, 0., 1.)) * (1. - atGlass);
    float weave = 1. - .1 * (1. - smoothstep(.01, .03, fwM.x)) * step(.5, fract(pane.x * rcDims.x * 9.));
    // Keep the sheer in front of the gathered curtains. A gap near the
    // meeting edge gives a sight line to the shaded interior as the car passes.
    vec2 lace = rcClothAt(pane, rcDims, dir, .061, clothK);
    float seam = abs(lace.x - .39 - .19 * cloth) * rcDims.x;
    float gap = smoothstep(.0, .035 + fwM.x, seam - .075 * fract(cloth * 4.));
    float gather = rcPleat(lace * rcDims, fwM.x, cloth + .31);
    sheer *= mix(1., (.48 + .47 * fract(rcSeed * 29.7)) * (.19 + .81 * gap), clothK);
    weave *= mix(1., gather, clothK);
    alb = mix(alb, (rcOpt12.z > 0. ? vec3(.8, .75, .66) : vec3(.62, .62, .6)) * weave, sheer); atGlass += sheer;
  }
  if (lit < .5) room += alb * vec3(.006, .007, .01);
  // Round 27 (second pass, rcOpt9.y: realCity.dayRooms): by day the room is lit through its window, bright for the first
  // metres (the floor, the desks and the sill by the glass) and fading toward the back; an untraced (small) room its mean.
  // Most offices' and lobbies' fittings are on through the working day.
  float dayIn = 1.;
  if (rcOpt9.y > 0.) {
    float traced = near > 0. ? mix(.45, 1.6, exp(-rcHitZ / 2.3)) : .95;
    dayIn = rcOpt9.y * mix(.95, traced, near);
    if ((rcKind > .5 && rcKind < 1.5 || lobby > .5) && fract(rcSeed * 57.31 + .23) < .82)
      rcDayLamp = colour * rcHitLamp * near * .45 * rcOpt9.y * (1. + rcOpt9.w);
  }
  pane = outerPane;
  // The pane's sash: an aluminium band round the glass (5 cm), its depth in its shade.
  vec2 fromEdge = min(pane, 1. - pane) * rcDims;
  float sashW = .045;
  vec2 border = clamp((fromEdge - sashW) / fwM + .5, 0., 1.);
  float sash = 1. - border.x * border.y;
  // Look past the anodised lip to glass 24 mm back from the sash.
  // Only the jamb on the far side of the sight line exposes its return.
  float profile = paneShare * (1. - smoothstep(.037,.14,max(fwM.x,fwM.y)));
  vec2 rear = pane * rcDims + (.024 * profile) * dir.xy / max(dir.z,.16);
  vec2 clearEdge = min(fromEdge, min(rear, rcDims - rear));
  vec2 clearArea = clamp((clearEdge - sashW) / fwM + .5, 0., 1.);
  float side = 1. - clearArea.x * clearArea.y;
  float jamb = max(0., side - sash);
  sash = max(sash, side);
  // A horizontal transom interrupts tall office panes. Fade it into the
  // lamp colour when the band is too small for the line to resolve.
  if (rcWarm && rcDims.y > 1.8 && (rcOpt13.w > .5 || rcHarbourNight > 0.)) {
    float rail = abs(fromEdge.y - .48);
    float transom = rcStrip(rail,.046,fwM.y);
    sash = max(sash, transom * smoothstep(.5, .6, pane.y) * (1. - smoothstep(.024, .14, fwM.y)) * max(rcOpt13.w, rcHarbourNight));
  }
  float nv = abs(dot(normalize(normal), normalize(vViewPosition)));
  float fres = rcFresnel(.04, nv);
  vec3 tint = mix(vec3(1.), clamp(vColor.rgb * 2.2, 0., 1.), .25);
  if (rcOpt13.w > .5 && rcWarm) {
    // A narrow dark frame under the sill and lintel, softened by the
    // footprint of a pixel on the receding bands.
    float edge = min(fromEdge.x, fromEdge.y);
    tint *= .62 + .38 * smoothstep(.03, .15 + max(fwM.x, fwM.y), edge);
  }
  RcPlate sheet = RcPlate(vec3(1.), vec2(0.), roughnessFactor);
  if (paneShare > 0.) {
    sheet = rcPlate(pane * rcDims, rcDims, fwM, clearEdge - sashW, fract(rcSeed * 53.71), fres);
    rcPaneRain(sheet, pane * rcDims, rcDims, fwM, rcSeed);
  }
  rcGlassPart = (1. - sash) * (1. - rcReveal);
  vec3 transmission = mix(vec3(1.), sheet.through, paneShare);
  normal = normalize(normal + (rcTn * sheet.slope.x + rcBn * sheet.slope.y) * paneShare * (1. - sash));
  roughnessFactor = mix(roughnessFactor, sheet.rough, paneShare);
  if (rcGlassTubes[1].w > 0. && profile * rcGlassPart > 0.) {
    vec3 world = cameraPosition + (vec4(rcP,0.) * viewMatrix).xyz;
    vec3 ray = transformDirectionByInverseViewMatrix(reflect(d,normal), viewMatrix);
    vec3 tubes = rcTubeImage(world, ray, rcMpp, rcGlassTubes);
    totalEmissiveRadiance += tubes * (4. * fres * rcSkyIn * rcGlassPart * profile * (1. - sheet.rough));
  }
  // The shallow part of a room falls into shade near jambs, soffit and
  // sill. The same contact shadow falls over sheer curtains and slats.
  float opening = smoothstep(.02, .24 + fwM.x, fromEdge.x)
    * smoothstep(.02, .32 + fwM.y, fromEdge.y);
  transmission *= 1. - .37 * (1. - opening) * clothK * paneShare;
  tint *= transmission;
  totalEmissiveRadiance += room * tint * (1. - fres) * (1. - sash);
  rcGlow = room * tint * (1. - fres) * (1. - sash) * clamp(cityNight, 0., 1.);
  rcDayLamp *= tint * (1. - fres) * (1. - sash) * (1. - clamp(cityNight, 0., 1.));
  // By day the room is the pane's albedo, lit by the facade's own light, darker than the street; (round 27, dayRooms) a
  // blind or a curtain at the glass takes half the facade's light.
  vec3 dayAlb = rcOpt9.y > 0. ? mix(alb * rcOpt3.z * dayIn, alb * (rcOpt12.z > 0. ? rcOpt12.z : .55) * rcOpt9.y, clamp(atGlass, 0., 1.)) : alb * rcOpt3.z;
  vec3 sashColour = rcFrameColour(pane * rcDims, fromEdge, fwM, rcShoji, fract(rcSeed * 9.73));
  // Soft reflections along the rounded inside arris. The bottom rail
  // catches sky and room light, the top rail is shaded under the lintel.
  float lip = rcStrip(fromEdge.y - sashW + .005, .008, fwM.y) * border.x * profile;
  float sill = 1. - step(.5,pane.y);
  sashColour *= (1. - .61 * jamb) * (1. + lip * mix(-.36,.64,sill));
  diffuseColor.rgb = mix(dayAlb * transmission * (1. - clamp(cityNight, 0., 1.)) * (1. - fres), sashColour, sash);
  metalnessFactor = .84 * sash * (1. - rcShoji);
  roughnessFactor = mix(roughnessFactor, mix(.37,.68,rcShoji), sash);
  totalEmissiveRadiance += sashColour * light * (.054 * sash);
  totalEmissiveRadiance += light * sashColour * (.16 * lip * sill + .065 * jamb);
  // Round 27 (second pass, realCity.dayGlassGloss): by day the pane mirrors the sky and the street through its own
  // environment (the real sky, the canyon's frontage where the reflected ray meets it: LIGHT's sky view, both faces of the
  // glass), not the pipeline's trace: its fallback for the rays that leave the screen upward (most of a facade's) is
  // darker than the sky they meet, so by day every upper window stood as a dark stamp. At night as before.
  rcGlossOut = mix(mix(rcOpt2.x, rcOpt9.y > 0. ? rcOpt10.x : rcOpt2.x, 1. - clamp(cityNight, 0., 1.)), .15, sash);
  rcGlossOut *= 1. - .72 * jamb;
  // (Round 27, fourth pass, realCity.duskPaper: at dusk the old glass over paper screens dull: the screens, not the sky.)
  if (rcShoji > .5 && rcOpt11.w > 0. && rcOpt13.x > 0.) { rcGlossOut *= 1. - .7 * rcDusk; roughnessFactor = mix(roughnessFactor, .5, rcDusk * (1. - sash)); }
  if (rcReveal > .5) {
    // A drawn reveal: rendered plaster in the scene's light, the room's own light on it when lit.
    vec3 plaster = vec3(.44, .43, .41) * (rcRevealN == rcBn ? 1.08 : 1.);
    diffuseColor.rgb = plaster; metalnessFactor = 0.; roughnessFactor = .85; rcGlossOut = 0.;
    normal = rcRevealN;
    totalEmissiveRadiance = plaster * light * .35; rcGlow = vec3(0.); rcDayLamp = vec3(0.);
  }
  if (rcOpt5.x > .5) {
    vec3 dbg = rcKind < .5 ? vec3(1., .1, .1) : rcKind < 1.5 ? vec3(.1, 1., .1) : rcKind < 2.5 ? vec3(.2, .3, 1.) : rcKind < 3.5 ? vec3(.3) : rcKind < 4.5 ? vec3(1., 1., .1) : vec3(1., .1, 1.);
    totalEmissiveRadiance = dbg * (lit > .5 ? 1. : .1); diffuseColor.rgb = vec3(0.);
  }
}`);
}

function realGlass(u: CityUniformSet, rooms: { texture: THREE.Texture; ready: { value: number } }): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .05, metalness: 0, envMapIntensity: 1 });
  material.name = 'real-city-glass';
  material.userData.warmTextures = [rooms.texture];
  material.onBeforeCompile = shader => realGlassShader(shader, u, rooms);
  material.customProgramCacheKey = () => 'real-city-glass-v9';
  return material;
}

/** A rectangle of the shop tile `id` (tile coordinates 0-1 from its lower left) as a print of the atlas (u0, v0, u1, v1). */
export function realTilePrint(id: string, x0: number, y0: number, x1: number, y1: number): [number, number, number, number] {
  const { columns, rows, width, height, pad } = SHOP_TILE_GRID, cellW = width + pad * 2, cellH = height + pad * 2, W = columns * cellW, H = rows * cellH;
  const i = shopTileIndex(id), x = i % columns * cellW + pad, y = Math.floor(i / columns) * cellH + pad;
  return [(x + x0 * width) / W, 1 - (y + (1 - y0) * height) / H, (x + x1 * width) / W, 1 - (y + (1 - y1) * height) / H];
}
/** The three drink machines photographed on the `vending-row` side wall (tile coordinates): a machine's front in the real picture. */
export const REAL_VENDING_FRONTS: readonly (readonly [number, number, number, number])[] = [[.17, .01, .39, .79], [.42, .01, .64, .79], [.66, .01, .85, .79]];

/** Tiles whose painting is a room in the real atlas (lattice fronts too: the lattice is drawn over the room). */
const CLOSED = new Set(['shutter', 'shed-doors', 'garage-shutter']);
export const REAL_SHOP_KINDS: readonly number[] = SHOP_TILES.map(tile => tile.set === 'side' || CLOSED.has(tile.id) ? 0
  : tile.set === 'lobby' || tile.set === 'dock' ? 2 : tile.lattice ? 3 : 1);
if (SHOP_ROOM_KINDS.length !== REAL_SHOP_KINDS.length) throw new Error('Real shop kinds must match the atlas');
/**
 * The photograph is the display at the back of the bay. Continue it with
 * a floor, ceiling and returns in the shop's own metre coordinates. A
 * photograph extended around a corner repeats the stock in reverse.
 */
const RS_ROOM_GLSL = /* glsl */ `
vec3 rsRoomColour(sampler2D tex, float face, vec3 at, vec2 back, vec2 backDx, vec2 backDy, vec2 cell, vec2 dims, float depth,
    float aa, float timber, float seed, vec3 ray, float shop, float stock) {
  float finish = rcFacade.z * shop;
  if (face < .5) {
    // Leave all lettering intact. Include the pendant shades at the top
    // of the stock photograph and preserve the shelf edges at a slant.
    vec2 scale = vec2(1., 1. + .086 * finish);
    vec2 photo = back + vec2(0., (at.y / dims.y - .24) * (scale.y - 1.)) * SR_SIZE / (SR_GRID * SR_CELL);
    vec2 span = scale * (1. - .17 * finish * (1. - smoothstep(.018, .09, aa)));
    vec3 original;
    if (rcOpt5.w > 1.5) {
      vec2 size = vec2(textureSize(tex, 0));
      original = textureLod(tex, photo, log2(max(max(length(backDx * size), length(backDy * size)), 1.))).rgb;
    } else original = textureGrad(tex, photo, backDx * span, backDy * span).rgb;
    return stock < 0. ? original : rsCabinets(original, stock, at.xy, dims, depth, ray, seed, aa, backDx, backDy);
  }
  float z = -at.z, s = clamp(z / max(depth, .01), 0., 1.);
  // Keep the hall and dock treatment, including the boutique's own
  // fittings. The same path is the live off setting for display finishes.
  vec3 edge = vec3(0.);
  if (finish < 1.) {
    vec2 local = at.xy / dims;
    if (face < 1.5) local.x = ray.x > 0. ? SR_WIN.z - (1. - s) * .16 : SR_WIN.x + (1. - s) * .16;
    else if (face < 2.5) local.y = SR_WIN.w - (1. - s) * .07;
    else local.y = SR_WIN.y + (1. - s) * .09;
    float lod = log2(max(aa * SR_SIZE.x / max(dims.x, .5), 1.));
    edge = textureLod(tex, srAtlas(cell, clamp(local, SR_WIN.xy, SR_WIN.zw)), lod).rgb;
    edge *= face < 1.5 ? mix(.6, .95, s) : face < 2.5 ? mix(.7, 1., s) : mix(.45, .8, s);
    if (finish <= 0.) return edge;
  }
  float y = at.y - dims.y * SR_WIN.y, h = dims.y * (SR_WIN.w - SR_WIN.y);
  float closeUp = 1. - smoothstep(.03, .16, aa);
  vec3 oak = mix(vec3(.19,.087,.045), vec3(.29,.15,.07), seed);
  vec3 plaster = mix(vec3(.31,.25,.19), vec3(.48,.43,.36), seed);
  // Broad colour of this particular display, seen in the bounced light.
  vec3 bounce = textureLod(tex, srAtlas(cell, vec2(.5,.5)), 5.).rgb;
  if (stock >= 0.) bounce = mix(bounce, rsStockBounce(stock, vec2(.5), .12), .61);
  vec3 lining;
  if (face < 1.5) {
    // Stained vertical boards or plaster over a timber dado, a skirting
    // at the floor and a rail just above the counter.
    float rail = .79 + .21 * seed;
    float boards = max(timber, 1. - smoothstep(rail - aa, rail + aa, y));
    float seam = rcJoint(z, .137, .006, aa);
    float grain = rcNoise(vec2(z * 34., y * 1.43) + seed * 53.);
    float board = srHash(vec2(floor(z / .137), seed * 17.));
    vec3 panelling = oak * (1. - .62 * seam + (.31 * (grain - .5) + .28 * (board - .5)) * closeUp);
    lining = mix(plaster, panelling, boards);
    float trim = max(1. - smoothstep(.085, .085 + aa, y), 1. - smoothstep(.027, .027 + aa, abs(y - rail)));
    lining = mix(lining, oak * .54, trim);
    // Dark returns, where the street and the display behind it can
    // light only a narrow angle. Add the shadow of the front jamb.
    float corner = min(min(z, depth - z), min(y, h - y));
    float shade = (.32 + .68 * smoothstep(.01, .26, corner)) * (.57 + .43 * smoothstep(.03, .42, z));
    lining *= vec3(.58,.68,.76) * (.58 + .33 * s) * shade;
    // Some shops hang a mounted print. Both images are details in
    // the existing atlas, the inn's landscape and the travel poster.
    float art = fract(seed * 17.81 + (ray.x > 0. ? .38 : 0.));
    if (art > .48 && closeUp > 0. && depth > .56) {
      bool scroll = art < .8 && timber > .5;
      vec2 sizeM = scroll ? vec2(.39,.52) : vec2(.54,.34);
      vec2 atM = vec2((z - depth * .52) * (ray.x > 0. ? -1. : 1.), y - h * .67);
      vec2 margin = .5 * sizeM - abs(atM);
      float d = min(margin.x, margin.y);
      if (d > -.14) {
        float amount = closeUp * smoothstep(.56,.89,depth);
        vec4 crop = scroll ? vec4(${realTilePrint('ryotei', .371, .39, .546, .796).join(', ')})
                           : vec4(${realTilePrint('travel', .216, .39, .55, .659).join(', ')});
        vec2 uv = mix(crop.xy, crop.zw, clamp(.5 + atM / sizeM, 0., 1.));
        vec3 printColour = textureLod(tex, uv, log2(max(1., aa * 164.))).rgb;
        vec3 mount = mix(oak * .21, vec3(.18,.15,.10), smoothstep(-.034 - aa, -.034, d));
        float shadow = smoothstep(-.118, -.046, d);
        lining *= 1. - .39 * amount * shadow;
        lining = mix(lining, mix(mount, printColour * .57, smoothstep(-aa, aa, d)),
          amount * smoothstep(-.058 - aa, -.058, d));
      }
    }
  } else if (face < 2.5) {
    // The underside of the lintel occludes the near strip. A timber
    // ceiling has small recessed downlights, a plaster soffit long tubes.
    float dx = (fract(at.x / 1.68 + seed) - .5) * 1.68, dz = z - depth * .59;
    float d = length(vec2(max(abs(dx) - mix(.44, 0., timber), 0.), dz));
    float trim = 1. - smoothstep(.071, .071 + aa, d);
    float lamp = 1. - smoothstep(.039, .039 + aa, d);
    lining = mix(plaster, oak, timber) * (.28 + .32 * s) * (1. - .73 * trim * closeUp);
    lining += vec3(.98,.86,.64) * lamp * closeUp;
  } else {
    // Glazed square tile or narrow boards, with a dim, rough reflection
    // of the stock. Reflect the eye ray at the floor to find its shelf hit.
    float joint = max(rcJoint(at.x, mix(.32,.15,timber), .004, aa), rcJoint(z, mix(.32,1.4,timber), .004, aa));
    vec2 mirror = (at.xy + vec2(ray.x, -ray.y) * ((depth - z) / max(.02, -ray.z))) / dims;
    vec3 sheen = textureLod(tex, srAtlas(cell, clamp(mirror, SR_WIN.xy, SR_WIN.zw)), 2.4 + 1.7 * s).rgb;
    if (stock >= 0.) sheen = mix(sheen, rsStockBounce(stock, mirror, .075), .5);
    lining = mix(plaster * .59, oak, timber) * (.53 + .34 * s) + sheen * (.34 - .19 * s);
    lining *= (1. - .49 * joint) * (.44 + .34 * smoothstep(.0, .22, z));
  }
  return mix(edge, lining * (.83 + min(vec3(.49), bounce * 1.7)), finish);
}`;

/** The boutique's mannequins (scripts/build-r26-city.ts MANNEQUINS): cells in one row, each figure's height on its base (m). */
export const REAL_MANNEQUINS = { cells: 4, width: 192, height: 512, heightM: 1.86 } as const;
/** The one boutique: the office halls' 'mannequins' tile, a deep recess with dressed mannequins at three depths, a rail of
 * clothes along its side walls, track spots on its ceiling and narrow mullions (no geometry: all of it traced in the bay). */
const BOUTIQUE_TILE = shopTileIndex('mannequins');
/** Tiles that photograph something shut (no room behind): drawn as an opaque surface with almost none of the light. */
const SHUT_TILES = ['shutter', 'shed-doors', 'garage-shutter'].map(shopTileIndex);
const RS_BOUTIQUE_GLSL = /* glsl */ `
const float RM_ASPECT = ${(REAL_MANNEQUINS.width / REAL_MANNEQUINS.height).toFixed(4)};
vec3 rsBoutique(sampler2D tex, vec3 room, float face, vec3 at, vec3 pos, vec3 dir, float inward, vec2 dims, float depth, vec2 cell, float side, float aa,
    float seed, float mpp, float l0, float ready) {
  vec2 lo = SR_WIN.xy * dims, hi = SR_WIN.zw * dims;
  // The photograph's own mannequins stand about .6 of its window high: the room keeps the photograph's scale (a tall
  // hall's back wall would dwarf true-size figures in front of it), so the cut-outs and the floor's squares take it too.
  float scale = clamp(.6 * (hi.y - lo.y) / ${REAL_MANNEQUINS.heightM.toFixed(2)}, 1., 1.6);
  vec2 figureM = vec2(RM_ASPECT, 1.) * ${REAL_MANNEQUINS.heightM.toFixed(2)} * scale;
  float z = -at.z, y = (at.y - lo.y) / scale, detail = 1. - smoothstep(.02, .05, aa);
  vec2 track = vec2(mix(lo.x, hi.x, .3), mix(lo.x, hi.x, .7));
  if (face > .5 && face < 1.5) {
    // A rail of clothes along the side wall: garments 7.5 cm apart in the season's colours, hems at their own lengths.
    float run = step(.45, z) * step(z, depth - .25), slot = floor(z / .075), inSlot = fract(z / .075);
    float h = srHash(vec2(slot, cell.x * 7. + side)), h2 = srHash(vec2(slot * 1.3 + 4., cell.y + side));
    vec3 cloth = h < .2 ? vec3(.5, .07, .05) : h < .38 ? vec3(.7, .6, .43) : h < .55 ? vec3(.07, .08, .17) : h < .7 ? vec3(.33, .32, .31)
      : h < .85 ? vec3(.82, .79, .72) : vec3(.04);
    float hem = .72 + .42 * h2;
    float hang = run * step(hem, y) * step(y, 1.56);
    float folds = mix(.8, (.5 + .5 * sin(inSlot * 3.14159)) * smoothstep(0., .1, inSlot) * (1. - smoothstep(.9, 1., inSlot)) + .15, detail);
    room = mix(room, mix(vec3(.38, .32, .27), cloth, detail) * folds * (.75 + .35 * smoothstep(hem, 1.5, y)), hang);
    room = mix(room, vec3(.95, .92, .88), run * (1. - smoothstep(.012, .012 + aa, abs(y - 1.6))));
  } else if (face > 1.5 && face < 2.5) {
    // Two tracks of spots down the ceiling, a head every 90 cm.
    float tx = min(abs(at.x - track.x), abs(at.x - track.y)), along = (fract(z / .9) - .5) * .9;
    room = mix(room, vec3(.1), (1. - smoothstep(.015, .015 + aa, tx)) * step(.3, z));
    room = mix(room, vec3(2.4, 2.05, 1.6), (1. - smoothstep(.05, .05 + aa, length(vec2(tx, along)))) * step(.3, z));
  } else if (face > 2.5) {
    // Polished stone in 60 cm squares (the photograph's floor colour), pools of light under the spots.
    float tx = min(abs(at.x - track.x), abs(at.x - track.y)), along = (fract(z / .9) - .5) * .9;
    vec3 stone = textureLod(tex, srAtlas(cell, vec2(.5, SR_WIN.y + .04)), 6.).rgb * .75;
    vec2 g = abs(fract(vec2(at.x, z) / (.6 * scale)) - .5) * .6;
    float joint = (1. - smoothstep(.004, .004 + aa, min(.3 - g.x, .3 - g.y))) * detail;
    room = stone * mix(1., .72, joint) * (.8 + .7 * (1. - smoothstep(.12, .55, length(vec2(tx, along)))));
  }
  if (ready < .5) return room;
  // Three dressed mannequins at three depths, far to near (each hides what stands behind it); the far wall's own stand behind.
  float flip = step(.5, seed), tRoom = length(at - pos);
  for (int k = 2; k >= 0; k--) {
    float fk = float(k), tc = depth * (.22 + .22 * fk) / inward;
    if (tc >= tRoom) continue;
    vec3 q = pos + dir * tc;
    float fx = k == 0 ? .16 : k == 1 ? .82 : .5;
    float cx = mix(lo.x + .45 * scale, hi.x - .45 * scale, mix(fx, 1. - fx, flip));
    vec2 inCell = vec2((q.x - cx) / figureM.x + .5, (q.y - lo.y) / figureM.y);
    if (any(lessThan(inCell, vec2(0.))) || any(greaterThan(inCell, vec2(1.)))) continue;
    float figure = mod(floor(seed * 4.) + fk, ${REAL_MANNEQUINS.cells}.);
    float lod = log2(max(mpp * (l0 + tc) / l0 * ${REAL_MANNEQUINS.height}. / figureM.y, 1.));
    vec4 texel = textureLod(rsMannequins, vec2((figure + inCell.x) / ${REAL_MANNEQUINS.cells}., inCell.y), lod);
    room = mix(room, texel.rgb * (.7 + .42 * inCell.y), smoothstep(.3, .7, texel.a));
  }
  return room;
}`;

const kinds = `const float RS_KIND[${REAL_SHOP_KINDS.length}] = float[${REAL_SHOP_KINDS.length}](${REAL_SHOP_KINDS.map(k => `${k}.`).join(', ')});`;

// Use the same figures as the pavement, selected by the existing room
// seed. Keep cheering and walking poses outside the shops. The customer's
// feet sit at the sill and the room ray meets their card before the stock.
const RS_CUSTOMER_GLSL = /* glsl */ `
if (cityShopPeopleReady > 1.5) {
  // One or two shoppers in roughly half the open bays. Darken the
  // floor on both sides of their feet before discarding the nearer rays.
  if (pick > (k == 0 ? .47 : .18) * cityShopRoom.z) continue;
  if (srFace > 2.5) {
    vec2 feet = (srAt.xz - vec2(cx, -cardZ)) * vec2(2.23, 2.82);
    rsFootShade *= .24 + .76 * smoothstep(.05, 1. + srAa, dot(feet, feet));
  }
  if (tc >= t) continue;
  float variant = fract(seed * 57.1 + fk * .37);
  float figure = fract(seed * 17.7 + fk * .53) < .75 ? 18. + floor(6. * variant) : floor(12. * variant);
  float personH = min(1.51 + .27 * fract(seed * 11.3 + fk * .62), (hi.y - lo.y) * .96);
  float cellH = max(.05, personH / .9);
  vec2 coord = vec2(.5 + (q.x - cx) * 1.5 / cellH, .95 - (q.y - lo.y) / cellH);
  if (any(lessThan(coord, vec2(0.))) || any(greaterThan(coord, vec2(1.)))) continue;
  // Explicit mip level inside the conditional. Inset the footprint at
  // cell boundaries to keep neighbouring people out of a narrow bay.
  float texels = srMpp * (srL0 + tc) / srL0 * 384. / cellH;
  float lod = clamp(log2(max(1., texels)), 0., 4.);
  vec2 edge = exp2(ceil(lod)) * .5 / vec2(256., 384.);
  vec2 tile = vec2(mod(figure, 8.), floor(figure * .125));
  vec4 customer = textureLod(cityShopPeople, (tile + clamp(coord, edge, 1. - edge)) * .125, lod);
  customer.a *= 1. - smoothstep(13., 34., texels);
  if (customer.a > .02) {
    // Straight alpha in linear colour. A little warm light at shoulder
    // height, while the legs stand in the shadow of the counter.
    float light = .25 + .51 * (1. - smoothstep(.17, .91, coord.y));
    vec3 tint = mix(vec3(.86, .79, .72), vec3(1., .76, .53), fract(seed * 71.74 + fk * .883));
    float white = dot(customer.rgb, vec3(.2126, .7152, .0722));
    customer.rgb = customer.rgb * tint * (light / (1. + white * 1.52)) + vec3(.008, .006, .005);
    srPerson = customer;
    rsPersonHit = q.xy;
    t = tc;
  }
  continue;
}
`;

/** The shop fronts: photographic interiors traced as rooms behind plate glass. */
/** realShop's program edits (pure: tests run them on three's own shader source). */
export function realShopShader(shader: RealShader, u: CityUniformSet, peopleTexture: THREE.Texture | null, peopleReady: { value: number },
  mannequins: { texture: THREE.Texture | null; ready: { value: number } } = { texture: null, ready: { value: 0 } },
  missing: { value: number } = { value: 0 }, portraits?: ReturnType<typeof streetPortraits>,
  stock?: ReturnType<typeof loadShopStock>): void {
  shareOptions(shader);
  shader.uniforms.rsAtlasMissing = missing;
  shader.uniforms.rsStock = { get value() { return stock?.loaded.value ? stock.map : null; } };
  shader.uniforms.rsStockReady = { get value() { return stock?.loaded.value && realCity.stockDetail > .5 ? 1 : 0; } };
  shader.uniforms.cityShopRoom = u.shopRoom; shader.uniforms.cityShopRoomFit = u.shopRoomFit; shader.uniforms.cityShopRoomDay = u.shopRoomDay;
  // Reuse the same sampler. 0 means absent, 1 the old row, 2 the shared
  // atlas. A failed or disposed atlas leaves the original cut-outs usable.
  shader.uniforms.cityShopPeople = { get value() { return portraits?.loaded.value ? portraits.map : peopleTexture; } };
  shader.uniforms.cityShopPeopleReady = { get value() { return portraits?.loaded.value ? 2 : peopleReady.value; } };
  shader.uniforms.cityWindows = u.windows; shader.uniforms.cityNight = u.cityNight; shader.uniforms.cityShopLight = u.shopLight;
  // The trace reads the room kinds from the real atlas's table: lattice fronts are rooms here (3, drawn behind a lattice).
  shader.uniforms.rsMannequins = { value: mannequins.texture }; shader.uniforms.rsMannequinsReady = mannequins.ready;
  const trace = SHOP_ROOM_TRACE
    // Keep the camera's room fit and the outside frame in air. The
    // merchandise, customers and back wall share a single ray offset.
    .replace('vec2 srBackLocal =', `
      float rsPlateM = .008 * rcOpt10.w * (1. - smoothstep(.019,.074,srMpp));
      if (rsPlateM > 0. && srDepthM > 0.)
        srPos.xy += rcPlateOffset(srD.xy,srIn,rsPlateM);
      vec2 srBackLocal =`)
    .replace('if (tc >= t) continue;', 'if (cityShopPeopleReady < 1.5 && tc >= t) continue;')
    .replace('vec2 cellM = vec2(', RS_CUSTOMER_GLSL + 'vec2 cellM = vec2(')
    .replace('float srKind = SHOP_ROOM_KIND[srTile];', `float srKind = RS_KIND[srTile]; float rsLattice = step(2.5, srKind); srKind = min(srKind, 2.); float rsShowpiece = srTile == ${BOUTIQUE_TILE} ? 1. : 0.;`)
    // The boutique is deeper than a hall, and keeps more of its depth at a slant.
    .replace('srKind > 1.5 ? cityShopRoom.y :', 'srKind > 1.5 ? (rsShowpiece > .5 ? rcOpt4.z : cityShopRoom.y) :')
    .replace('(srKind > 1.5 ? cityShopRoomFit.y : cityShopRoomFit.x)', '(rsShowpiece > .5 ? .6 : srKind > 1.5 ? cityShopRoomFit.y : cityShopRoomFit.x)')
    .replace('bool srInside = srDepthM > 0. &&', 'bool srInside = srDepthM > 0. && abs(rcOpt5.w - 1.) > .5 &&');
  if (!trace.includes(RS_CUSTOMER_GLSL) || !trace.includes('srPos.xy += rcPlateOffset') ||
    !trace.includes('cityShopPeopleReady < 1.5 && tc >= t') || !trace.includes('rsShowpiece > .5 ? rcOpt4.z') ||
    !trace.includes('rsShowpiece > .5 ? .6') || !trace.includes('abs(rcOpt5.w - 1.)')) throw new Error('realShopShader: the room trace changed');
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `${UNIFORMS_GLSL}uniform vec4 cityWindows; uniform float cityNight; uniform vec4 cityShopLight;\n${SHOP_ROOM_DECLARATIONS}\nuniform sampler2D rsMannequins; uniform float rsMannequinsReady; uniform float rsAtlasMissing;\n${kinds}\n${RC_COMMON_GLSL}\n${RC_PLATE_GLSL}\n${RC_JOINERY_GLSL}\n${SHOP_STOCK_GLSL}\n${RS_ROOM_GLSL}\n${RS_BOUTIQUE_GLSL}\nvoid main() {\n  float rcGlossOut = 0.;`)
    .replace('#include <map_fragment>', '')
    .replace('#include <color_fragment>', /* glsl */ `float rsFootShade = 1.;
vec2 rsPersonHit = vec2(0.);
${trace}
vec3 rsRoom;
float rsTimber = srTile >= 12 && srTile < 24 || srTile >= 36 && srTile < 48 ? 1. : 0.;
float rsBay = srHash(srCellId * 1.7 + vec2(floor(vColor.r * 4099.), floor(vColor.g * 523.)));
float rsStockCell = srInside ? rsStockIndex(srTile) : -1.;
if (srInside) rsRoom = rsRoomColour(map, srFace, srAt, srBackUv, srBackDx, srBackDy, srCellId, srDims, srDepthM,
  srAa, rsTimber, rsBay, srD, srKind < 1.5 ? 1. : 0., rsStockCell);
// Outside a traced room (with the trace's own gradients: srInside differs between neighbours): a flat tile (a side wall,
// a shutter) shows its whole photograph; a room's front its window's edge, under the frame.
else if (rcOpt5.w > 1.5) { vec2 size = vec2(textureSize(map, 0)); rsRoom = textureLod(map, srKind < .5 ? vMapUv : srAtlas(srCellId, clamp(srLocal, SR_WIN.xy, SR_WIN.zw)),
  log2(max(max(length(srLx / srScale * size), length(srLy / srScale * size)), 1.))).rgb; }
else rsRoom = textureGrad(map, srKind < .5 ? vMapUv : srAtlas(srCellId, clamp(srLocal, SR_WIN.xy, SR_WIN.zw)), srLx / srScale, srLy / srScale).rgb;
// Without the photographs (the atlas failed to load): plain lit rooms and grey flat fronts, still in their frames.
if (rsAtlasMissing > .5) rsRoom = srKind < .5 ? vec3(.3, .29, .27) : srFace < .5 ? vec3(.46, .38, .27) : vec3(.36, .3, .23);
// Flat tiles are opaque surfaces, not rooms behind glass: a shutter's or a wall's paint, lit by the street (their lamps
// and machines keep a share of the photograph's light); no glass Fresnel, no plate-glass gloss.
float rsFlat = srKind < .5 ? 1. : 0.;
float rsShut = srTile == ${SHUT_TILES[0]} || srTile == ${SHUT_TILES[1]} || srTile == ${SHUT_TILES[2]} ? 1. : 0.;
if (srInside && rsShowpiece > .5) rsRoom = rsBoutique(map, rsRoom, srFace, srAt, srPos, srD, srIn, srDims, srDepthM, srCellId, srSide, srAa,
  rsBay, srMpp, srL0, rsMannequinsReady);
// Blend the cut-out before the room lighting, plate and mullions.
rsRoom *= rsFootShade;
if (srPerson.a > 0.) {
  float luma = dot(srPerson.rgb, vec3(.2126, .7152, .0722));
  vec3 customer = srPerson.rgb * min(1., .5 / max(luma, 1e-3));
  if (cityShopPeopleReady < 1.5) customer = mix(vec3(luma), customer, .64);
  rsRoom = mix(rsRoom, customer, srPerson.a);
}
float rsWall = step(1.5, vColor.r);
// (Round 27, third pass, rcOpt12.y: realCity.shopsOpen: at least that share of shops lit.)
float rsLit = cityWindows.y > 0. && vColor.r - 2. * rsWall < max(cityWindows.w, rcOpt12.y) ? 1. : 0.;
// Evaluate the ceiling pool at the room hit, not on the glass. The same
// section of merchandise stays lit while the driver passes the shop.
if (srInside && rsFlat < .5 && rsWall < .5 && rcFacade.z > 0.) {
  float bulb = fract(vColor.r * 73.13 + .31);
  float width = .76 + .53 * fract(vColor.r * 21.73);
  // A shopper is lit at the figure's own depth. Looking past them
  // onto a darker side wall shouldn't move a shadow across their shirt.
  float occupied = cityShopPeopleReady > 1.5 ? srPerson.a : 0.;
  vec2 pointM = srAt.xy - srMid;
  pointM = mix(pointM, rsPersonHit - srMid, occupied);
  float across = abs(fract(pointM.x / (2.4 * width) + bulb) - .5) * 2.4;
  float below = max(0., srDims.y * SR_WIN.w - (pointM.y + srMid.y) - .46);
  float pool = 1. / (1. + 1.34 * across * across + .34 * below * below);
  float corner = min(min(srAt.x - srDims.x * SR_WIN.x, srDims.x * SR_WIN.z - srAt.x),
    min(srAt.y - srDims.y * SR_WIN.y, srDims.y * SR_WIN.w - srAt.y));
  float contact = srFace < .5 ? smoothstep(.015, .34, corner) : smoothstep(.015, .27, srAt.z + srDepthM);
  contact = mix(contact, .8, occupied);
  // Warm display spots and cooler overhead tubes. Retain the low light
  // of the photographed stock and keep reflected sky outside this term.
  vec3 lamp = mix(vec3(.82, .96, 1.19), vec3(1.16, .93, .74), bulb);
  vec3 exposure = lamp * (.51 + .62 * pool) * (.68 + .32 * contact);
  // Preserve tonal steps on pale packets and on glossy dark lacquer.
  // The direct image of a bare bulb can still reach the bloom threshold.
  float peak = max(rsRoom.r, max(rsRoom.g, rsRoom.b));
  float hot = smoothstep(.27, .95, peak) * (1. - .75 * smoothstep(.88, 1., peak));
  exposure *= (1. - .28 * hot) * (.87 + .16 * rsBay);
  rsRoom *= mix(vec3(1.), exposure, rcFacade.z * (1. - smoothstep(.12, .42, srAa)));
}
// The frame: posts, lintel and kick plate where the old paintings drew them, and a mullion in the middle of a wide bay;
// aluminium on the shopping streets, dark timber on a townhouse front, with a timber lattice over a lattice front.
vec2 rsFw = max((abs(srLx) + abs(srLy)) * srDims, vec2(1e-4));
vec2 rsM = srLocal * srDims;
// Never narrower than the photograph's own margin round its window (a stretched edge texel would show there).
vec2 rsEdge0 = SR_WIN.xy * srDims, rsEdge1 = (1. - SR_WIN.zw) * srDims;
vec2 rsOpening = min(rsM - max(vec2(.06, .2), rsEdge0), srDims - rsM - max(vec2(.06, .14), rsEdge1));
vec2 rsApron = clamp(.5 - rsOpening / rsFw, 0., 1.);
float rsStile = rsM.x - srDims.x * .5;
float rsMid = rcStrip(rsStile,.05,rsFw.x) * step(3.2, srDims.x);
float rsTransom = rcStrip(rsM.y - 2.05,.04,rsFw.y) * step(2.4, srDims.y) * (1. - rsTimber);
// The boutique's plate glass between narrow mullions, 1.2 m apart.
float rsMullions = rsShowpiece * rcJoint(rsM.x - .6, 1.2, .032, rsFw.x);
// The wooden screens stand in front of the glass. Turn the fine
// vertical bars into a continuous kickboard below the bottom rail.
vec2 rsBars = vec2(0.);
if (rsLattice > .5 && rsWall < .5) {
  rsBars = rcBars(rsM.x - .035, .07, .028, .018 * srD.x / srIn, rsFw.x);
  float foot = clamp(.5 - (rsM.y - .2 * srDims.y) / rsFw.y,0.,1.);
  rsBars = mix(rsBars, vec2(1.,0.), foot);
}
float rsVertical = max(rsApron.x, max(rsMid, rsMullions));
float rsHorizontal = max(rsApron.y, rsTransom);
float rsClearSpan = (1. - rsVertical) * (1. - rsHorizontal);
float rsFrame = (1. - rsWall) * (1. - rsFlat) *
  clamp(1. - rsClearSpan * (1. - rsBars.x - rsBars.y), 0., 1.);
// Sliding door stiles overlap. The inside stile and its gasket are
// 45 mm behind the glass. Keep this parallax off lattices and halls.
float rsJoinery = (srInside && srKind < 1.5 && rsLattice < .5 ? 1. : 0.) * rcFacade.z
  * (1. - smoothstep(.035, .125, max(rsFw.x, rsFw.y)));
float rsRebate = rsStile + clamp(.045 * srD.x / srIn, -.17, .17);
float rsRail = rsM.y - max(.2, rsEdge0.y);
float rsOverlap = rcStrip(rsRebate,.038,rsFw.x) * step(3.2, srDims.x);
float rsTrack = 1. - smoothstep(.031, .031 + rsFw.y, rsRail);
float rsGrip = 0.;
if (rsJoinery > .0) {
  // A dark bronze pull with brass end fittings on the centre doors.
  float x = abs(rsStile) - .082;
  float y = abs(rsM.y - 1.02);
  float shaft = 1. - smoothstep(.011, .011 + rsFw.x, abs(x));
  float endCap = (1. - smoothstep(.016, .016 + rsFw.y, abs(y - .16)))
    * (1. - smoothstep(.032, .032 + rsFw.x, abs(x)));
  rsGrip = max(shaft * (1. - smoothstep(.16, .16 + rsFw.y, y)), endCap)
    * rsJoinery * step(3.2, srDims.x) * step(.31, rsBay);
  rsFrame = max(rsFrame, max(rsGrip, max(rsOverlap, rsTrack) * rsJoinery));
}
// Roll-up shutters carry shallow interlocking slats. Suppress their
// glints as the pitch approaches a pixel.
float rsRoll = rsShut * rcFacade.z * (1. - smoothstep(.018, .048, rsFw.y));
float rsSlat = fract(rsM.y / .079);
if (rsRoll > .0) {
  float recess = rcJoint(rsM.y, .079, .009, rsFw.y);
  rsRoom *= 1. + rsRoll * (.14 * (rsSlat - .5) - .38 * recess);
}
vec2 rsClear = rsOpening;
if (srDims.x >= 3.2) rsClear.x = min(rsClear.x, abs(rsStile) - .025);
if (srDims.y >= 2.4 && rsTimber < .5) rsClear.y = min(rsClear.y, abs(rsM.y - 2.05) - .02);
vec3 rsFrameColour = vec3(0.);
if (rsFrame > 0.) {
  vec2 profile = abs(rsClear);
  if (rsShowpiece > .5) profile.x = min(profile.x, abs(mod(rsM.x, 1.2) - .6));
  if (rsLattice > .5) profile.x = min(profile.x, abs(mod(rsM.x, .07) - .035));
  rsFrameColour = rcFrameColour(rsM, profile, rsFw, max(rsTimber,rsLattice), rsBay);
  // The unlit end grain behind the arris, with a narrow warm return from inside.
  rsFrameColour *= 1. - .48 * rsBars.y * rsClearSpan;
}
// A narrow line of reflected shop light along the upper lip of the
// sill, the anodised extrusion and the rounded faces of the handles.
float rsEdge = 1. - smoothstep(.004, .004 + rsFw.y, abs(rsRail - .027));
float rsBead = (1. - smoothstep(.004, .004 + rsFw.x, abs(rsStile + .019))) * step(3.2, srDims.x);
float rsGlint = max(rsJoinery * max(rsEdge, rsBead), rsGrip * (.75 + .25 * cos(rsM.y * 20.)));
rsFrameColour = mix(rsFrameColour, vec3(.36, .26, .15), rsGrip);
diffuseColor.rgb = rsFlat > .5 ? rsRoom * .55 : rsFrameColour * rsFrame;
float rsDay = 1. - clamp(cityNight, 0., 1.);
// The room's own light (the photograph's radiance), dim when the shop is shut; by day a share of its albedo.
// A flat side wall's own lamps (door lamps, a lit window, vending machines, a phone box: the photograph's brightest
// parts) burn at a lit shop's level and the wall round them keeps a little of the photograph's light.
float rsKey = smoothstep(.3, .75, dot(rsRoom, vec3(.2126, .7152, .0722)));
// A flat front's lamps at the night's window gain alone (never 0/0 with the windows out on a night street: Codex review
// #10); a room behind glass keeps a daylight share.
// (Round 27, third pass, rcOpt12.w: realCity.latticeGlow: a lattice front's room brighter toward night.)
vec3 rsRadiance = pow(rsRoom, vec3(1.5)) * mix(.03, 1., rsLit) * rcOpt.y * mix(1., max(rcOpt12.w, 0.), rsLattice * clamp(cityNight, 0., 1.))
  * (rsFlat > .5 ? (rsShut > .5 ? .06 : .25 + 1.1 * rsKey) * cityWindows.y : max(cityWindows.y, rsDay * .35));
float rsNv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
float rsFres = rsFlat > .5 ? 0. : rcFresnel(.04, rsNv);
// Only the display glass is transparent. Keep the timber, sash and
// painted side panels intact, including the opaque fallback textures.
float rsGlass = rcOpt10.w * (1. - rsFlat) * (1. - rsFrame) * (1. - rsWall);
RcPlate rsPlate = rcPlate(rsM, srDims, rsFw, rsClear, fract(vColor.r * 19.61), rsFres);
if (rsGlass > 0.) rcPaneRain(rsPlate, rsM, srDims, rsFw, rsBay);
vec3 rsThrough = mix(vec3(1.), rsPlate.through, rsGlass);
// Compress the hottest shelf lamps before bloom spreads into the
// darker stock. The painted shutters keep the atlas lighting.
rsRadiance *= rsThrough / (1. + rsGlass * (.13 + .59 * rsKey));
// The open displays illuminate the shelves behind the glass. Limit
// the gain at the lamp cores to retain detail in opal shades and signs.
float rsDisplay = rcHarbourNight * rsLit * (1. - rsWall) * (1. - rsFlat);
rsRadiance *= 1. + vec3(1.54, 1.22, .91) * rsDisplay * (1. - .69 * rsKey);
rsRoom *= rsThrough;
// Round 27 (second pass, rcOpt9.y/z: realCity.dayRooms, dayShops): by day an open shop keeps its lamps on (a shop's seed,
// not the night's share), its goods lit against the sky's light on its front (more under cloud, rcOpt9.w); a side wall's
// lamps and machines likewise at their own share; a shutter stays shut.
vec3 rsDayLamp = vec3(0.);
if (rcOpt9.y > 0. && rsDay > 0. && rsShut < .5 && vColor.r - 2. * rsWall < .19)
  // (The photograph as albedo, not its night radiance's curve: a dark trade's shelves and counter show by day.)
  rsDayLamp = (rsFlat > .5 ? pow(rsRoom, vec3(1.5)) * (.25 + 1.1 * rsKey) : rsRoom * (1. - rsFrame) * (1. - rsFres)) * rcOpt9.z * (1. + rcOpt9.w) * rsDay;
rcGlossOut = rsFlat > .5 ? .06 + .25 * rcWeather.x * rcOpt2.z : mix(rcOpt2.x, rsTimber > .5 ? .05 : .2, rsFrame);
diffuseColor.rgb += rsRoom * rcOpt3.z * rsDay * (1. - rsFrame) * (1. - rsFres) * (1. - rsFlat);`)
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  roughnessFactor = rsFlat > .5 ? mix(.6, .3, rcWeather.x * rcOpt2.z) : mix(.04, rsTimber > .5 ? .7 : .38, rsFrame);'
      + ' metalnessFactor = rsFlat > .5 ? 0. : mix(0., rsTimber > .5 ? 0. : .9, rsFrame);'
      + ' normal = normalize(normal + (srTn * rsPlate.slope.x + srBn * rsPlate.slope.y) * rsGlass);'
      + ' roughnessFactor = mix(roughnessFactor, rsPlate.rough, rsGlass);'
      + ' if (rsRoll > .0) normal = normalize(normal + srBn * (rsRoll * .19 * sin(6.283185 * rsSlat)));')
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if defined( RE_IndirectDiffuse )\n'
      + 'reflectedLight.indirectDiffuse += rsDayLamp * (irradiance + iblIrradiance) * RECIPROCAL_PI;\n#endif')
    .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
totalEmissiveRadiance += rsRadiance * (1. - rsFrame) * (1. - rsFres);
totalEmissiveRadiance += vec3(.041, .027, .015) * rsGlint * rsFrame * rsLit * rcOpt.y * cityWindows.y;
// Return light from the merchandise and ceiling tubes on the meeting
// stiles and inside faces of the grille. The painted back walls stay opaque.
float rsBounce = (.078 * rsFrame + .19 * rsBars.y * rsClearSpan) * rsLit * rcOpt.y * cityWindows.y;
totalEmissiveRadiance += sqrt(max(vec3(0.),rsFrameColour * rsRoom)) * rsBounce;
if (rcOpt5.x > .5) { totalEmissiveRadiance = rsFlat > .5 ? vec3(.5, .3, 0.) : vec3(.6, .2, 1.) * .6; diffuseColor.rgb = vec3(0.); }`);
}

function realShop(u: CityUniformSet, root: string, peopleUrl: string | undefined): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .05, metalness: 0 });
  material.name = 'real-city-shop-fronts'; material.visible = false;
  let settle!: () => void;
  const portraits = streetPortraits(), stock = loadShopStock(root);
  const shopReady = new Promise<void>(resolve => { settle = resolve; });
  material.userData.ready = Promise.all([shopReady, portraits.ready, stock.ready]).then(() => undefined);
  const missing = { value: 0 };
  const texture = new ManagedTextureLoader().load(root + REAL_CITY_ASSETS.shops, () => { material.visible = true; settle(); }, undefined, () => {
    // Without the photographs the fronts stay, as plain lit rooms in their frames (never the pixel paintings, never gone).
    missing.value = 1; material.visible = true; settle();
  });
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; texture.name = 'SORA real shop interiors';
  material.map = texture;
  // The original customer row is a fallback for a missing portrait atlas.
  const peopleReady = { value: 0 };
  let peopleTexture: THREE.Texture | null = null;
  if (peopleUrl) {
    peopleTexture = new THREE.TextureLoader().load(peopleUrl, () => { peopleReady.value = 1; }, undefined, () => undefined);
    peopleTexture.colorSpace = THREE.SRGBColorSpace; peopleTexture.name = 'SORA shop customers';
  }
  // The boutique's mannequins (photographic cut-outs: they are goods on display, not the street's people).
  const mannequins = { texture: new ManagedTextureLoader().load(root + REAL_CITY_ASSETS.mannequins, () => { mannequins.ready.value = 1; }, undefined, () => undefined), ready: { value: 0 } };
  mannequins.texture.colorSpace = THREE.SRGBColorSpace; mannequins.texture.name = 'SORA real boutique mannequins';
  material.userData.warmTextures = [mannequins.texture, portraits.map, stock.map, ...(peopleTexture ? [peopleTexture] : [])];
  material.onBeforeCompile = shader => realShopShader(shader, u, peopleTexture, peopleReady, mannequins, missing, portraits, stock);
  material.customProgramCacheKey = () => 'real-city-shop-v12';
  return material;
}

/**
 * The vertex colour that marks a painted flank board as flood-lit in the real picture (buildings.ts: its lamps on arms
 * over the board's top edge, `realFloodlights`); enamel and painted boards are (0, 0, 1), lightboxes white.
 */
export const REAL_FLOODLIT_SIGN = [0, .5, 1] as const;
/** The office directories keep their backlight as the first daylight reaches the street. */
export const REAL_DIRECTORY = [0, .33, 1] as const;
/** Round 27 (fifth pass): the colour code (sign material) of a magenta acrylic lightbox (realSignShader recolours its print). */
export const REAL_PINK_SIGN = [0, .62, 1] as const;
/** Cream stencils on the blue siding of the bonded shed at Yokohama. */
export const REAL_QUAY_SIGN = [0, .78, 1] as const;
/** Two fluorescent fixtures washing each blue guide panel on the bridge. */
export const REAL_BRIDGE_GUIDE = [0, .91, 1] as const;
export const REAL_ROAD_GUIDE = [0, .19, 1] as const;
const guide0 = signPrint('guide', 0), guide1 = signPrint('guide', 1), guide4 = signPrint('guide', 4);
/** The lamps over a flood-lit board: two per board height of width, each .3 board heights out and .12 above its top edge. */
export const REAL_FLOODLIGHTS = { perHeight: 2, out: .3, lift: .12, aim: .35 } as const;
// A board's own coordinates from the sign atlas: the board cells' columns and rows (uv), the fascias' (both fascia sets
// keep the same row phase), and the v range of the boards.
const board0 = signPrint('board', 0), board1 = signPrint('board', 1), board4 = signPrint('board', 4), board8 = signPrint('board', 8);
const fascia0 = signPrint('fascia', 0), fascia4 = signPrint('fascia', 4);
const sleeve0 = signPrint('vertical', 0), sleeve1 = signPrint('vertical', 1);
const sleeve16 = signPrint('vertical', 16), sleeveLocal = signPrint('vertical', SIGN_COUNTS.vertical);
const sleeveEnd = signPrint('vertical', SIGN_COUNTS.vertical - 1);
const glslFloat = (n: number) => n.toPrecision(9);
const RC_FLOOD_GLSL = /* glsl */ `
// A painted board under its floodlights (REAL_FLOODLIGHTS): each lamp on an arm over the top edge aimed at the board's
// lower part; inverse square, the board's incidence and a wide beam, normalised to a mean of 1 over the board.
// c: the board's own coordinates (0-1, v up), aspect its width over its height.
float rcFlood(vec2 c, float aspect) {
  vec3 p = vec3(c.x * aspect, c.y, 0.);
  vec3 aim = normalize(vec3(0., ${REAL_FLOODLIGHTS.aim} - 1. - ${REAL_FLOODLIGHTS.lift}, -${REAL_FLOODLIGHTS.out}));
  float n = aspect * ${REAL_FLOODLIGHTS.perHeight}., e = 0.;
  for (int i = 0; i < 8; i++) {
    if (float(i) >= n) break;
    vec3 l = vec3((float(i) + .5) / n * aspect, 1. + ${REAL_FLOODLIGHTS.lift}, ${REAL_FLOODLIGHTS.out}) - p;
    float r2 = dot(l, l), r = sqrt(r2);
    float beam = pow(max(dot(-l / r, aim), 0.), 3.);
    e += beam * (${REAL_FLOODLIGHTS.out} / r) / r2;
  }
  return e * (aspect < 3. ? .6653 : .6299);
}
// The board's own coordinates of an atlas uv: x across, y up (0-1); z its aspect (2 a board, 4 a fascia).
vec3 rcBoardCell(vec2 uv) {
  bool board = uv.y >= ${glslFloat(board8[1])} && uv.y <= ${glslFloat(board0[3])};
  float u0 = board ? ${glslFloat(board0[0])} : ${glslFloat(fascia0[0])}, du = ${glslFloat(board1[0] - board0[0])}; // both 512 texels
  float v0 = board ? ${glslFloat(board0[3])} : ${glslFloat(fascia0[3])}, dv = board ? ${glslFloat(board0[3] - board4[3])} : ${glslFloat(fascia0[3] - fascia4[3])};
  return vec3(fract((uv.x - u0) / du), 1. - fract((v0 - uv.y) / dv), board ? 2. : 4.);
}`;

/** Signs: lightboxes glow with uneven tube light under a glossy acrylic face; enamel and painted boards are paint. */
/** realSign's program edits (pure: tests run them on three's own shader source). */
export function realSignShader(shader: RealShader, u: CityUniformSet): void {
  shareOptions(shader);
  bindRelief(shader);
  shader.uniforms.rcSigns = u.signs;
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'varying vec3 vRcWorld; varying vec3 vRcWorldNormal;\nvoid main() {')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRcWorld = (modelMatrix * vec4(transformed, 1.)).xyz; vRcWorldNormal = normalize(mat3(modelMatrix) * objectNormal);');
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `${UNIFORMS_GLSL}uniform float rcSigns; varying vec3 vRcWorld; varying vec3 vRcWorldNormal;\n${RC_COMMON_GLSL}\n${RC_FLOOD_GLSL}\n${RC_QUAY_GLSL}\n${RELIEF_GLSL}\nvoid main() {\n  float rcGlossOut = .3;`)
    .replace('#include <color_fragment>', '')
    .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
{
  bool printed = vColor.b > .99 && vColor.r + vColor.g < .01;
  bool flood = vColor.b > .99 && vColor.r < .01 && abs(vColor.g - ${REAL_FLOODLIT_SIGN[1]}) < .02;
  // Round 27 (fifth pass, REAL_PINK_SIGN): a magenta acrylic lightbox (the owner's target's hotel sign): the
  // board's dark ground magenta, its lettering white-pink, by day and lit.
  bool pink = vColor.b > .99 && vColor.r < .01 && abs(vColor.g - ${REAL_PINK_SIGN[1]}) < .02;
  if (pink) {
    float ink = smoothstep(.12, .5, emissiveColor.g);
    vec3 acrylic = mix(vec3(.82, .05, .36), vec3(1., .86, .94), ink);
    diffuseColor.rgb = acrylic * .8; totalEmissiveRadiance = emissive * acrylic;
  }
  bool quay = vColor.b > .99 && vColor.r < .01 && abs(vColor.g - ${REAL_QUAY_SIGN[1]}) < .02;
  vec3 n = normalize(vRcWorldNormal);
  vec3 along = normalize(abs(n.y) > .9 ? vec3(1., 0., 0.) : cross(vec3(0., 1., 0.), n));
  float a = dot(vRcWorld, along), y = vRcWorld.y;
  // Fluorescent tubes behind the acrylic, about 30 cm apart: brighter over each tube, a slow flicker of age in a few.
  float band = cos(a * 3.14159 / .3);
  float tubes = .8 + .2 * band * band + .06 * (rcNoise(vec2(a * 1.3, y * .7)) - .5);
  // The tubes merge into their mean light as the car recedes. Avoid striping at grazing angles.
  tubes = mix(tubes, .9, smoothstep(.065, .17, fwidth(a)));
  float level = printed ? rcOpt.w : rcOpt.z * tubes;
  // A flood-lit painted board: its paint lit by its own lamps (one fixture, one radiance: the reflections read this).
  #ifdef USE_MAP
  // A little of the backlight is lost behind each metal side channel. Use the
  // original vertical cells' width so that shorter printed crops still fit.
  // Atlas regions are defined in the original street page. Invert the
  // texture's Y offset and scale before recovering a physical panel.
  vec2 printUv = vec2(vMapUv.x, 1. - (1. - vMapUv.y) / ${glslFloat(STREET_PRINT_SCALE)});
  bool upright = printUv.y >= ${glslFloat(sleeveEnd[1])} ||
    (printUv.y >= ${glslFloat(sleeveLocal[1])} && printUv.y <= ${glslFloat(sleeveLocal[3])});
  bool fascia = (printUv.y <= ${glslFloat(fascia0[3])} && printUv.y > ${glslFloat(board0[3])})
    || (printUv.y >= 0. && printUv.y < ${glslFloat(sleeveLocal[1])});
  vec2 signCells = upright ? vec2(${glslFloat(1/(sleeve1[0]-sleeve0[0]))},${glslFloat(1/(sleeve0[1]-sleeve16[1]))})
    : vec2(${glslFloat(1/(board1[0]-board0[0]))},${glslFloat(1/(fascia0[1]-fascia4[1]))});
  vec2 box = vec2(printUv.x,1.-printUv.y)*signCells;
  vec2 pitch = fwidth(box);
  if (!printed && !flood && !quay && (upright || fascia)) {
    // The sheet is held under the folded lip on all four sides. Ends of
    // the fluorescent tubes cool beneath each socket. Give each sealed
    // fitting its own output and tint from the age of its phosphor.
    vec2 edge = abs(fract(box + .5) - .5);
    if (!upright) { edge = edge.yx; pitch = pitch.yx; }
    vec2 shade = (1.-smoothstep(vec2(.006,.001),vec2(.14,.071),edge))
      * (1.-smoothstep(vec2(.05,.028),vec2(.22,.11),pitch));
    float old = rcHash(floor(box));
    float grazing = 1.-abs(dot(normal,normalize(vViewPosition)));
    float outputGain = (.96-.22*old)*(1.-.34*grazing*grazing);
    float milk = smoothstep(.4,.92,min(emissiveColor.r,emissiveColor.g));
    float rim = (1.-.72*shade.x)*(1.-.63*shade.y);
    // Keep the darkest silk-screen ink opaque, even over a bright tube.
    level *= rim*outputGain*(1.-.25*milk);
    totalEmissiveRadiance *= mix(vec3(.95,1.,1.06),vec3(1.05,.95,.71),old);
    diffuseColor.rgb *= (.59+.35*rim)*(1.-.34*milk);
  }
  if (flood) { vec3 cell = rcBoardCell(printUv); level = rcOpt5.y * rcFlood(cell.xy, cell.z); }
  if (vColor.b > .99 && vColor.r < .01 && abs(vColor.g - ${REAL_BRIDGE_GUIDE[1]}) < .02) {
    // Find the nearer batten using the local UV of a half-cell. The
    // reflective lettering stays legible below the reach of the lamps.
    float across = fract((vMapUv.x - ${glslFloat(guide0[0])}) / ${glslFloat(guide1[0] - guide0[0])});
    float down = fract(2. * (${glslFloat(guide0[3])} - printUv.y) / ${glslFloat(guide0[3] - guide4[3])});
    float offset = max(0., abs(abs(across-.5) - .234) - .123);
    float batten = .7 / (.57 + 1.8*down*down + 82.*offset*offset);
    level = rcOpt.z * (.124 + .38*batten + .058*smoothstep(.27,.75,emissiveColor.r));
    roughnessFactor = .36;
    rcGlossOut = .19;
  }
  if (vColor.b > .99 && vColor.r < .01 && abs(vColor.g - ${REAL_ROAD_GUIDE[1]}) < .02) {
    // Two 1.16 m fluorescent tubes shine down the full enamel face.
    // The painted strokes return more light than the cobalt ground.
    float u = fract((printUv.x - ${glslFloat(guide0[0])}) / ${glslFloat(guide1[0] - guide0[0])});
    float down = fract((${glslFloat(guide0[3])} - printUv.y) / ${glslFloat(guide0[3] - guide4[3])});
    float dx = max(0., abs(abs(u-.5) - .236) - .122);
    float pool = .59 / (.58 + 1.45*down*down + 70.*dx*dx);
    float pearl = smoothstep(.15,.85,emissiveColor.g);
    float edge = smoothstep(.0,.052,min(min(u,1.-u), min(down,1.-down)*.5));
    level = rcOpt.z * (.096 + .48*pool + .078*pearl) * (.84 + .16*edge);
    roughnessFactor = .39;
    rcGlossOut = .16;
  }
  if (quay) {
    float stencil = smoothstep(.16, .86, emissiveColor.g);
    float wet = clamp(rcWeather.x * rcOpt2.z, 0., 1.);
    vec3 paint = rcQuayPaint(rcBoardCell(printUv).xy, stencil, wet, level, roughnessFactor);
    diffuseColor.rgb = paint;
    // Roof lamps light the paint. The flanks of each rib are shaded by
    // the fold itself, even where no shadow map covers the billboard.
    totalEmissiveRadiance = paint * mix(.53, 1., smoothstep(.69, 1., max(abs(n.x), abs(n.z))));
    rcGlossOut = .075 + .13 * wet;
  }
  #endif
  bool directory = vColor.b > .99 && vColor.r < .01 && abs(vColor.g - ${REAL_DIRECTORY[1]}) < .02;
  totalEmissiveRadiance *= level * (directory ? .35 + .57 * rcSigns : rcSigns);
  if (printed || flood) { roughnessFactor = .55; rcGlossOut = .1; }
  // Exposed enamel and acrylic hold different amounts of rain. Leave
  // the light source and the ink on the face of the box independent.
  vec2 ksSignUv = vec2(a,y)/.69;
  KsFinish ksSign = ksRead(3.,ksSignUv,rcFacade.x*(quay ? 0. : 1.));
  float enamel = printed || flood ? 1. : .37;
  float ksSignWet = rcWeather.x * rcOpt2.z * ksSign.weight;
  float channel = smoothstep(.52,.88,rcNoise(vec2(a*16.,y*.91)));
  float ksSkin = ksSign.gain-1.;
  if ((printed || flood) && ksSign.weight > .0) {
    // Chalky sun-exposed pigment loses saturation. Rain washes the
    // powder from narrow channels, leaving darker ink in sheltered pits.
    float exposure = rcNoise(vec2(a*1.19,y*.81)) * .58 + .42*channel;
    float dry = 1. - .78*ksSignWet;
    float bleach = smoothstep(.31,.82,exposure+.26*ksSkin) * ksSign.weight * dry;
    vec3 faded = vec3(.67,.57,.43) * (.14 * bleach);
    diffuseColor.rgb = diffuseColor.rgb * (1. - .19 * bleach) + faded;
    totalEmissiveRadiance = totalEmissiveRadiance * (1. - .19 * bleach) + faded * level * rcSigns;
    roughnessFactor += .22 * bleach;
  }
  diffuseColor.rgb *= 1. + ksSkin*enamel;
  totalEmissiveRadiance *= 1. + min(.1,ksSkin)*(.17+.32*enamel);
  roughnessFactor = clamp(roughnessFactor + (.36*enamel*ksSign.weight)*(ksSign.rough-.39)
    - ksSignWet*(.065+.064*channel),.095,.91);
  rcGlossOut += ksSignWet*(.12+.16*channel);
  normal = ksNormal(normal,-vViewPosition,ksSignUv,ksSign.slope*enamel);
  if (rcOpt5.x > .5) { totalEmissiveRadiance = (printed ? vec3(1., .5, 0.) : flood ? vec3(1., 0., 1.) : vec3(0., 1., 1.)) * .8; diffuseColor.rgb = vec3(0.); }
}`);
}

function realSign(u: CityUniformSet, base: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map: base.map, emissiveMap: base.map, emissive: '#ffffff', emissiveIntensity: 1, roughness: .18, metalness: 0, vertexColors: true });
  material.name = 'real-city-signs';
  material.onBeforeCompile = shader => realSignShader(shader, u);
  material.customProgramCacheKey = () => 'real-city-signs-v9';
  return material;
}

/**
 * Neon tube signs (the pixel picture's neon material, kept): the tube cores burn brightest of anything on a sign, the
 * print's painted halo dims (bloom glows them instead), lit box signs and paper lanterns (mode 4) stay panels; the print
 * is sampled at its natural mip (the pixel picture's sharper mip crawls in a photograph).
 */
export function realNeonShader(shader: RealShader): void {
  shareOptions(shader);
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `${UNIFORMS_GLSL}\nvoid main() {\n  float rcGlossOut = .15;`)
    .replace('texture2D( map, vMapUv, -1. )', 'texture2D( map, vMapUv )')
    .replace('texture2D( emissiveMap, vEmissiveMapUv, -1. )', 'texture2D( emissiveMap, vEmissiveMapUv )')
    .replace('totalEmissiveRadiance *= flicker * mix(1., dropout, .75) * lit;', /* glsl */ `totalEmissiveRadiance *= flicker * mix(1., dropout, .75) * lit;
        if (vNeon.y < 3.5) {
          totalEmissiveRadiance *= mix(.35, rcOpt4.w, smoothstep(.5, .95, max(emissiveColor.r, max(emissiveColor.g, emissiveColor.b))));
          // Round 27 (fifth pass, rcOpt14.z: realCity.neonDay): the tubes come on with the street lamps (rcOpt14.w); off,
          // they are glass, grey-white with a breath of their gas's colour, on their dark painted box, and catch the sky.
          if (rcOpt14.z > 0.) {
            // (The print's white cores are the tubes, its coloured halo the glass's edge: a grey-white stroke shading off.)
            float rcTube = smoothstep(.4, .95, max(emissiveColor.r, max(emissiveColor.g, emissiveColor.b)));
            vec3 rcGlass = mix(vec3(.62, .63, .62), emissiveColor.rgb, .12) * (.72 + .28 * smoothstep(.55, .95, min(emissiveColor.r, min(emissiveColor.g, emissiveColor.b))));
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.05, .05, .055), rcGlass, rcTube), 1. - rcOpt14.w);
            totalEmissiveRadiance *= rcOpt14.w;
            rcGlossOut = mix(.15, mix(.08, .45, rcTube), 1. - rcOpt14.w);
          }
        } else if (rcOpt14.z > 0.) {
          // Lanterns and box signs at the night's level once the lamps are on (cityNight is short of it through dusk).
          totalEmissiveRadiance *= 1. + .45 * rcOpt14.w * (1. - clamp(rcSky.w, 0., 1.));
        }
        if (rcOpt5.x > .5) { totalEmissiveRadiance = vec3(1.) * (vNeon.y < 3.5 ? 1. : .5); diffuseColor.rgb = vec3(0.); }`);
}

/** Painted steel and aluminium (frames, pipes, machines, rails), wet in the rain. */
/** realMetal's program edits (pure: tests run them on three's own shader source). */
export function realMetalShader(shader: RealShader): void {
  shareOptions(shader); shareWorldGiUniforms(shader);
  bindRelief(shader);
  shader.uniforms.soraGiEmitters = worldGi.emitters;
  // Curve mirrors share this draw. Recover a continuous spherical normal
  // from the centre packed into each silver face by buildCurveMirror.
  const clearance = 'varying float vRcMirrorClearance; varying vec2 vFrameM; flat varying vec3 vRcCut;\n';
  shader.vertexShader = clearance + shader.vertexShader.replace('#include <beginnormal_vertex>', /* glsl */ `
    #include <beginnormal_vertex>
    vRcMirrorClearance = 1.;
    vFrameM = 1.5 * uv;
    vRcCut = vec3(0.);
    if (uv.x < -${CEDAR_BIAS - .5} && uv.x > -${CEDAR_BIAS + 255.5}) {
      float serial = floor(-uv.x + .5);
      vFrameM = vec2(uv.x + serial, uv.y);
      vRcCut = vec3(abs(vFrameM), (serial - ${CEDAR_BIAS}. + .5) / 256.);
    }
    // On the outside of a hairpin the chase camera can swing right through
    // the pole. Fade the entire fitting together, leaving the aerial view alone.
    if (uv.x > ${MIRROR_ANCHOR_BIAS / 2}. && abs(viewMatrix[1].z) < .65) {
      vec3 pole = (modelMatrix * vec4(uv.x - ${MIRROR_ANCHOR_BIAS}., 0., uv.y, 1.)).xyz;
      vRcMirrorClearance = smoothstep(2.7, 4.3, distance(cameraPosition.xz, pole.xz));
    }
    if (color.g < -1024.) {
      vec3 rcCentre = vec3(color.r, -${MIRROR_HEIGHT_BIAS}. - color.g, color.b);
      objectNormal = normalize(position - rcCentre);
    }`);
  shader.fragmentShader = clearance + shader.fragmentShader
    .replace('void main() {', UNIFORMS_GLSL + WORLD_GI_GLSL + RC_COMMON_GLSL + EMITTER_GLSL + RELIEF_GLSL + CUT_CEDAR_GLSL
      + '\nvoid main() {\n  float rcGlossOut = .12 + .3 * rcWeather.x * rcOpt2.z;')
    .replace('#include <clipping_planes_fragment>', /* glsl */ `
      #include <clipping_planes_fragment>
      if (vRcMirrorClearance < 1. && fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))) >= vRcMirrorClearance) discard;`)
    .replace('#include <normal_fragment_begin>', /* glsl */ `
      #include <normal_fragment_begin>
      roughnessFactor = mix(.45, .18, rcWeather.x * rcOpt2.z);
      vec2 fx = dFdx(vFrameM), fy = dFdy(vFrameM), frameFw = abs(fx) + abs(fy);
      float frameSpan = frameFw.x;
      float ksStain = smoothstep(.005, .045, vColor.r - max(vColor.g, vColor.b) * 1.35)
        * (1. - smoothstep(.32, .56, vColor.r));
      bool measured = vRcCut.z > 0.;
      if (measured) ksStain = 1.;
      vec2 ksFrame = ksStain > .5 ? vFrameM.yx/vec2(.91,.42) + vec2(.731,1.837)*vRcCut.z : vFrameM/.69;
      KsFinish ksCoat = ksRead(ksStain > .5 ? 4. : 3., ksFrame, vColor.g < -1024. ? 0. : rcFacade.x);
      if (measured && rcFacade.x > 0.) {
        ksCut(ksCoat,vFrameM,fx,fy,vRcCut.x * 2.,vRcCut.z);
        // A planed 5 mm arris, filtered separately along and across
        // the beam. The same bevel wears through fastest at the ends.
        vec2 edge = vRcCut.xy - abs(vFrameM);
        vec2 chamfer = clamp((.005 + .5*frameFw - edge)/max(frameFw,.0001),0.,1.);
        chamfer *= min(vec2(1.),.005/max(frameFw,.0001)) * rcFacade.x;
        ksCoat.slope += .49*sign(vFrameM.yx)*chamfer.yx;
        float rub = max(chamfer.x,chamfer.y)*smoothstep(.41,1.52,ksCoat.gain);
        float wick = 1. - smoothstep(.002,.059+frameFw.y,edge.y);
        float oil = 1. - smoothstep(.16,.61,vRcCut.z);
        diffuseColor.rgb *= mix(vec3(1.06,1.47,1.71),vec3(1.08,.92,.75),oil);
        diffuseColor.rgb *= 1. - (.52 + .16*rcWeather.x)*wick*(1.-smoothstep(.02,.094,frameFw.y));
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.239,.121,.055),.54*rub);
        ksCoat.rough += .12 * (1.-oil) - .16*oil + .15*rub;
      }
      normal = ksNormal(normal,-vViewPosition,ksFrame,ksCoat.slope*1.18);
      if (vColor.g < -1024.) {
        // The sky cube supplies the reflected light. A broken line of
        // autumn crowns obscures its bare horizon below the open sky.
        vec3 ray = transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition), normal), viewMatrix);
        float crowns = .11 + .042 * sin(dot(ray.xz, vec2(16., 22.))) + .019 * sin(dot(ray.xz, vec2(51., -37.)));
        float woods = smoothstep(-.18, -.09, ray.y) * (1. - smoothstep(crowns - .027, crowns + .027, ray.y));
        diffuseColor.rgb = mix(vec3(.83, .89, .94), vec3(.19, .068, .039), woods);
        metalnessFactor = .96;
        roughnessFactor = .085;
        // Keep the whole environment reflection. The screen trace uses
        // depth derivatives, which would reflect each flat facet separately.
        rcGlossOut = 0.;
      } else {
        // The rail batch includes varnished mullions and aged paintwork.
        // The warm joinery is dielectric. Keep a harder highlight on
        // bare steel and let water collect in the absorbent grain first.
        float stain = ksStain;
        float grain = rcNoise(vFrameM * vec2(6.4, .67) + vRcCut.z*37.);
        float film = clamp(rcWeather.x * rcOpt2.z, 0., 1.);
        grain = mix(grain, .5, smoothstep(.056, .14, frameSpan));
        diffuseColor.rgb *= mix(1., .55 + .78 * grain, stain);
        metalnessFactor *= 1. - .94 * stain;
        roughnessFactor += stain * (.12 + .19 * grain) * (1. - .58 * film);
        rcGlossOut *= 1. - .55 * stain;
        float wear = smoothstep(.19,.52,1.-ksCoat.gain)*(1.-stain);
        float porosity = max(wear, stain);
        diffuseColor.rgb *= ksCoat.gain * (1.-.12*film*porosity);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.18,.086,.048),wear*.43);
        roughnessFactor = clamp(roughnessFactor + .58*ksCoat.weight*(ksCoat.rough-mix(.39,.55,stain)),.12,.93);
        rcGlossOut *= 1.-.75*wear;
      }`)
    .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
      // Beams across a shop window sample the same lights as the walls on
      // both sides, using the beam's actual facing and varnish.
      if (vColor.g >= -1024. && rcOpt3.y > 0. && dot(vViewPosition, vViewPosition) < 6400.) {
        vec3 at = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz;
        vec3 n = normalize((vec4(normal, 0.) * viewMatrix).xyz);
        vec3 dif = vec3(0.), spe = vec3(0.);
        float nearLight = 1. - smoothstep(48., 80., length(vViewPosition));
        rcEmitters(at, n, normalize(cameraPosition - at), max(.27, roughnessFactor), .04, diffuseColor.rgb, dif, spe);
        reflectedLight.directDiffuse += dif * (rcOpt3.y * nearLight * .44 / 3.14159);
        reflectedLight.directSpecular += spe * (rcOpt3.y * nearLight * .76);
        // The wood lining of an upper sash sees both sides of the
        // street. Hold a cool sheen on the top lip and a narrow, warm
        // return where the recessed edge is facing into the room.
        if (ksStain > .0 && soraGiLevel.y > 0.) {
          vec3 view = normalize(cameraPosition-at);
          float facing = clamp(dot(n,view),0.,1.);
          float elevation = 2.*facing*n.y-view.y;
          float upper = smoothstep(-.14,.45,elevation);
          float rim = 1.-facing;
          vec3 sheen = mix(vec3(.038,.017,.005),vec3(.039,.055,.142),upper);
          reflectedLight.indirectSpecular += sheen * (ksStain * nearLight * soraGiLevel.y *
            rcOpt3.x * (.046 + .52*rim*rim) * (1.-.58*roughnessFactor));
        }
      }`);
}

function realMetal(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .25 });
  material.name = 'real-city-metal';
  material.onBeforeCompile = shader => realMetalShader(shader);
  material.customProgramCacheKey = () => 'real-city-metal-v6';
  return material;
}

/**
 * Chains a real-picture edit after a material's own program edits (the base materials the real picture keeps: awnings,
 * roofs, stone), keeping its cache key as a prefix.
 */
function decorate(material: THREE.Material, key: string, edit: (shader: RealShader) => void): void {
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const baseKey = previousKey === THREE.Material.prototype.customProgramCacheKey ? () => previous.toString() : () => previousKey.call(material);
  material.onBeforeCompile = (shader, renderer) => { previous.call(material, shader, renderer); edit(shader); };
  material.customProgramCacheKey = () => `${baseKey()}:${key}`;
}

/** Canvas awnings: a woven cloth, darker and glossier when wet, glowing with the shop light under it rather than evenly. */
export function realAwningShader(shader: RealShader): void {
  shareOptions(shader);
  bindRelief(shader);
  const { columns, rows, first } = NOREN_ATLAS;
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'varying vec3 vRcWorld;\nvoid main() {')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRcWorld = (modelMatrix * vec4(transformed, 1.)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    // The weave's footprint is taken first, before the scalloped edge's alpha test can discard a neighbour.
    .replace('void main() {', `${UNIFORMS_GLSL}varying vec3 vRcWorld;
${RC_COMMON_GLSL}
${RELIEF_GLSL}
void main() {
  float rcGlossOut = .05;
  vec3 rcWeaveFw = fwidth(vRcWorld);
  vec2 rcSheet = vec2(vMapUv.x * ${columns}., (1. - vMapUv.y) * ${rows}.);
  bool rcNoren = floor(rcSheet.y) * ${columns}. + floor(rcSheet.x) >= ${first}.;
  // Cloth follows the direction of the crossbar. The canvas slope
  // and the scalloped valance each have a separate fold at their hem.
  vec2 ksFold = fract(rcSheet);
  float ksDown = rcNoren ? ksFold.y : (ksFold.y < .75 ? ksFold.y/.75 : (ksFold.y-.75)*4.);
  vec2 ksSize = vec2(rcNoren ? 1.6 : 5.4,rcNoren ? .72 : 1.16);
  vec2 ksClothUv = rcSheet * ksSize / vec2(.138,.162);
  KsFinish ksCanvas = ksRead(7.,ksClothUv,rcFacade.x);
  float ksWidth = max(fwidth(rcSheet.x),1.e-5);
  float ksBleach = rcNoise(vec2(rcSheet.x*11.,rcSheet.y*1.8)+vRcWorld.xz*.43);
  float ksDrip = rcNoise(vec2(rcSheet.x*96.,rcSheet.y*1.9)+vRcWorld.xz*.81);
  float ksRain = clamp(rcWeather.x*rcOpt2.z,0.,1.);
  float ksEdge = smoothstep(.44,1.,ksDown) * (.31+.69*ksDrip);
  float ksFade = rcFacade.x * (1.-smoothstep(.05,.18,length(rcWeaveFw)));
  float ksWet = ksRain*ksFade*(.22+.78*ksEdge);
  // Piping either side of each join. Use the pre-wrap footprint.
  float ksRoll = rcNoren ? 0. : rcJoint(rcSheet.x,1./7.,.0026,ksWidth);
  float ksSeam = ksRoll*(1.-smoothstep(.006,.029,ksWidth));
  float ksRipple = sin(rcSheet.x*43.9823 + .19*ksBleach);
  float ksTension = ksFade*(1.-smoothstep(.012,.045,ksWidth))*(rcNoren ? .25 : 1.);`)
    // Keep the shared atlas. In a dyed curtain the cream lettering is a
    // resist, so leave the sign painter's dark outline to the awnings.
    .replace('diffuseColor.a = m.a;', /* glsl */ `
        diffuseColor.a = m.a;
        // Faded dye, especially the exposed crown of the awning. The ink
        // sits above the warp. Leave the lettering opaque.
        float ksInk = smoothstep(.12,.77,m.g);
        float faded = ksFade*(1.-ksInk)*(1.-.82*ksRain)*(.12+.29*ksBleach);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.63,.56,.438),faded*(rcNoren ? .14 : .48));
        if (rcNoren) {
          float farInk = smoothstep(.012, .06, length(rcWeaveFw));
          float paste = smoothstep(.60 - .41 * farInk, .91 - .23 * farInk, m.g);
          diffuseColor.rgb = mix(cloth, vec3(.83,.75,.59), paste);
        }`)
    .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
      vec2 ksSlope = ksCanvas.slope*.56 + vec2(.085*ksRipple*ksTension,0.);
      normal = ksNormal(normal,-vViewPosition,ksClothUv,ksSlope);
      roughnessFactor = clamp(mix(.85,ksCanvas.rough,ksCanvas.weight)-ksWet*.47,.25,.95);
      diffuseColor.rgb *= ksCanvas.gain*(1. + ksFade*(.22*(ksBleach-.5)-.28*ksEdge-.31*ksSeam)
         + .057*ksTension*ksRipple - .22*ksWet);`)
    .replace('totalEmissiveRadiance += diffuseColor.rgb * clamp(cityNight, 0., 1.) * .25;', /* glsl */ `
  {
    // The weave (fades with distance), soiling along the valance, rain soaking the cloth.
    vec2 w = vRcWorld.xz * 380. + vRcWorld.y * 380.;
    float fine = 1. - smoothstep(.002, .006, length(rcWeaveFw));
    diffuseColor.rgb *= 1. + fine * .08 * (rcNoise(w) - .5) - .12 * rcNoise(vRcWorld.xz * 1.7 + vRcWorld.y * 3.);
    float wet = rcWeather.x * rcOpt2.z;
    diffuseColor.rgb *= 1. - .3 * wet;
    rcGlossOut = .05 + .17 * wet + .16 * ksWet;
    // Lit from the shop below and behind: the underside and the cloth's lower edge glow, the top less.
    float under = gl_FrontFacing ? .35 : 1.;
    totalEmissiveRadiance += diffuseColor.rgb * clamp(cityNight, 0., 1.) * .3 * under;
    if (rcNoren) {
      // Light through the cloth crosses the dye once. The rod shades
      // the heading, the doubled hem blocks some of the shop's light.
      float down = fract(rcSheet.y);
      float edge = smoothstep(.015, .19, down) * (1. - .43 * smoothstep(.94, .96, down));
      float face = abs(dot(normalize(vNormal), normalize(vViewPosition)));
      float pool = (.37 + .63 * edge) * (.45 + .55 * face * face);
      float through = mix(.035, .44, clamp(cityNight, 0., 1.)) * pool;
      totalEmissiveRadiance += through * sqrt(max(diffuseColor.rgb, vec3(0.))) * vec3(1.08, .90, .79);
    }
  }`);
}

/** The two scanned surfaces use their packed roughness and occlusion maps.
 * Apply the finish after the scan's normal and before the lights. */
export function realWetShader(shader: RealShader, surface: 'roof' | 'stone'): void {
  shareOptions(shader);
  const roof = surface === 'roof';
  const varying = roof ? 'varying vec3 vTile; varying vec2 vRoofSight;\n' : '';
  if (roof) {
    shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + ROOF_VERTEX);
    // The base scan shows staggered rectangular slate. Keep its fine marks
    // and mean pigment but leave the courses to the curved clay profile.
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      vec3 roofTint = diffuseColor.rgb;
      #include <map_fragment>
      #ifdef USE_MAP
        diffuseColor.rgb = mix(diffuseColor.rgb, roofTint * vec3(.192,.199,.196), .83 * vTile.z * rcFacade.x);
      #endif`);
  } else {
    // Eight courses per repeat. Keep all channels in registration and leave
    // the scan shared with Pixel and Clean untouched.
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      vMapUv *= 2. / 3.55;
      vNormalMapUv = vMapUv;
      vRoughnessMapUv = vMapUv;
      vAoMapUv = vMapUv;`);
  }
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', UNIFORMS_GLSL + varying + RC_COMMON_GLSL + (roof ? BUMP_GLSL : '') + `
void main() {
  float rcGlossOut = 0.;
  float wet = clamp(rcWeather.x * rcOpt2.z, 0., 1.);`)
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{\n' + (roof ? ROOF_GLSL : STONE_GLSL) + '\n}');
}

function roomsTexture(url: string): { texture: THREE.Texture; ready: { value: number } } {
  const ready = { value: 0 };
  const texture = new ManagedTextureLoader().load(url, () => { ready.value = 1; }, undefined, () => undefined);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; texture.name = 'SORA real window rooms';
  return { texture, ready };
}

/**
 * The real picture's replacements for the city's shared materials (materials.ts calls this once, in the real picture
 * only). `base` is the pixel picture's set, whose sign atlas and shop people it reuses.
 */
export function realCityMaterials(base: Readonly<Record<CityMaterialKey, THREE.Material>>, u: CityUniformSet, shopPeopleUrl?: string,
  root = import.meta.env.BASE_URL): Partial<Record<CityMaterialKey, THREE.Material>> {
  const rooms = roomsTexture(`${root}${REAL_CITY_ASSETS.rooms}`);
  // The kept materials take their real-picture edits in place (this set is the real picture's own).
  decorate(base.awning, 'real-awning-v3', realAwningShader);
  decorate(base.roof, 'real-roof-v4', shader => realWetShader(shader, 'roof'));
  // Replace the legacy grid. A second set of lines would cut through the
  // blocks already visible in the stone scan.
  base.stone.onBeforeCompile = shader => realWetShader(shader, 'stone');
  base.stone.customProgramCacheKey = () => 'real-stone-v2';
  decorate(base.neon, 'real-neon-v2', realNeonShader);
  // Forecourts and drives are painted in the soil material; on the photographed courses they are worn asphalt, wet in rain.
  decorate(base.ground, 'real-ground', shader => {
    shareOptions(shader);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${UNIFORMS_GLSL}\nvoid main() {`);
  });
  wearAsphalt(base.ground, 'rcWeather.x * rcOpt2.z');
  layPloughedSnow(base.ground, 'rcWeather.x * rcOpt2.z');
  decorate(base.granite, 'real-granite', shader => {
    shareOptions(shader);
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${UNIFORMS_GLSL}\nvoid main() {`);
  });
  dressGranite(base.granite, { ...PAINTED_GRANITE, uniforms: { graniteNight: u.cityNight } }, 'rcWeather.x * rcOpt2.z');
  const real = {
    wall: realWall(u),
    glass: realGlass(u, rooms),
    shop: realShop(u, root, shopPeopleUrl),
    sign: realSign(u, base.sign as THREE.MeshStandardMaterial),
    metal: receiveStreetLight(realMetal()),
  };
  real.shop.userData.ready = Promise.all([real.shop.userData.ready, prepareRelief(root, real.wall)]).then(() => undefined);
  for (const surface of [real.wall, real.shop, base.roof, base.awning]) facadeShadows(surface);
  // Old wood on every batch that carries joinery (aged-timber.ts), after the grain and before the lights.
  for (const surface of [real.wall, real.metal]) ageTimber(surface);
  // Last, after every other decorator: the pipeline's reflections read each material's gloss from the alpha.
  for (const material of [...Object.values(real), base.awning, base.roof, base.stone, base.neon]) decorateRealGloss(material, REAL_CITY_GLOSS);
  const painted = realInnMaterial(u.cityNight, rooms, root);
  ageTimber(painted);
  return { ...real, painted: receiveStreetLight(painted) };
}
