import * as THREE from 'three';
import { ManagedTextureLoader } from '../asset-texture-loader';
import { scannedSurface } from '../surfaces';
import { shareWorldGiUniforms, worldGi, WORLD_GI_GLSL } from '../world-gi';
import { SHOP_ROOM_DECLARATIONS, SHOP_ROOM_TRACE, SHOP_ROOM_KINDS } from '../period-city/shop-rooms';
import { SHOP_TILE_GRID, SHOP_TILES, shopTileIndex } from '../period-city/shop-tiles';
import { signPrint } from '../period-city/signs';
import { REAL_FLUSH_PANE, REAL_HOUSE_MOOD, REAL_SHOJI_PANE, type CityMaterialKey } from '../period-city/geometry';
import { decorateRealGloss } from './gloss';
import { realLight } from './light-state';
import { realOptions } from './options';
import { RC_COMMON_GLSL, RC_FACADE_GLSL, RC_ROOM_GLSL } from './city-glsl';
import { LATE_FLOOR } from '../period-city/window-suites';
import { REAL_POOL_WET } from '../period-city/shop-light';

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
  roomGain: .22,
  /** The shops' interiors' light (times the photo's own radiance and the window gain). */
  shopGain: .9,
  /** A lightbox sign face's light (times the night's sign level). */
  signGain: 2.2,
  /** The upper rooms' lit share against LIGHT's (`windowsUpper`; suites stay whole): all rooms, then homes and offices. */
  litShare: 1,
  /** Homes lit against LIGHT's share (the near blocks' upper floors: flats over the shops, lit in the evening). */
  homeLit: 1.15,
  /** Offices lit against LIGHT's share (a few suites dark: some tenants have gone home). */
  officeLit: 1,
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
export const realWallLamps = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) };

/** Wetness of the facades and rain falling in the picture: LIGHT's frame (real/light-state.ts), read at every upload. */
const weatherValue = new THREE.Vector2();
const weather = {
  get value(): THREE.Vector2 {
    return weatherValue.set(THREE.MathUtils.clamp(realLight.wet, 0, 1), THREE.MathUtils.clamp(realLight.rain, 0, 1));
  },
};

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
/** (Round 27, fourth pass: duskPaper, duskRooms, and in z LIGHT's exposure read at upload.) */
const options13Value = new THREE.Vector4();
const options13 = { get value(): THREE.Vector4 { options13Value.z = Math.max(realLight.exposure, 1e-3); return options13Value; } };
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
  options10.value.set(realCity.dayGlassGloss, realCity.reveals, realCity.revealDepth, 0);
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

const UNIFORMS_GLSL = 'uniform vec4 rcOpt; uniform vec4 rcOpt2; uniform vec4 rcOpt3; uniform vec4 rcOpt4; uniform vec4 rcOpt5; uniform vec4 rcOpt6; uniform vec4 rcOpt7; uniform vec4 rcOpt8; uniform vec4 rcOpt9; uniform vec4 rcOpt10; uniform vec4 rcOpt11; uniform vec4 rcOpt12; uniform vec4 rcOpt13; uniform vec4 rcOpt14; uniform vec2 rcWeather; uniform vec4 rcSky;\n';
function shareOptions(shader: RealShader): void {
  shader.uniforms.rcOpt = options; shader.uniforms.rcOpt2 = options2; shader.uniforms.rcOpt3 = options3; shader.uniforms.rcOpt4 = options4; shader.uniforms.rcOpt5 = options5; shader.uniforms.rcOpt6 = options6; shader.uniforms.rcOpt7 = options7; shader.uniforms.rcOpt8 = options8; shader.uniforms.rcOpt9 = options9; shader.uniforms.rcOpt10 = options10; shader.uniforms.rcOpt11 = options11; shader.uniforms.rcOpt12 = options12; shader.uniforms.rcOpt13 = options13; shader.uniforms.rcOpt14 = options14; shader.uniforms.rcWeather = weather;
  shader.uniforms.rcSky = sky;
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
float rcRoomLit(float seed, float kind) {
  if (kind > 1.5) return cityWindowLit(seed, kind);
  // Round 26 (rcOpt8.w, realCity.lateRooms): lit while its rank (over its block's share) lies under lateRooms times
  // LIGHT's share against a city night's.
  if (rcRoomLate(seed) > .5)
    return cityWindows.y > 0. && floor((-seed - 1.) * .5) < rcOpt8.w * cityWindows.x * rcOpt4.x * ${(LATE_FLOOR.steps / LATE_ROOMS_NIGHT).toFixed(4)} ? 1. : 0.;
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
export function realWallShader(shader: RealShader, u: CityUniformSet, cedar: THREE.Texture | null): void {
  shareOptions(shader); shareWorldGiUniforms(shader); shader.uniforms.soraGiEmitters = worldGi.emitters;
  shader.uniforms.cityNight = u.cityNight; shader.uniforms.cityWindows = u.windows; shader.uniforms.cityLobbyShare = u.lobbyShare;
  shader.uniforms.cityWindowLook = u.windowLook; shader.uniforms.cityUpperGain = u.upperGain; shader.uniforms.cityWallGi = u.wallGi;
  shader.uniforms.cityLampHeads = u.lampHeads; shader.uniforms.cityLampWash = u.lampWash; shader.uniforms.cityGroundLights = u.groundLights;
  shader.uniforms.rcCedar = { value: cedar }; shader.uniforms.rcWallLamps = realWallLamps;
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'attribute float cityPattern; attribute vec4 citySpill; varying float vRcPattern; varying vec4 vRcSpill; varying vec3 vRcWorld; varying vec3 vRcWorldNormal; varying vec2 vRcUv;\nvoid main() {')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRcPattern = cityPattern; vRcSpill = citySpill; vRcUv = uv;\nvRcWorld = (modelMatrix * vec4(transformed, 1.)).xyz; vRcWorldNormal = normalize(mat3(modelMatrix) * objectNormal);');
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', UNIFORMS_GLSL
      + 'uniform float cityNight; uniform vec4 cityWindows; uniform float cityLobbyShare; uniform vec3 cityWindowLook; uniform float cityUpperGain; uniform vec4 cityWallGi;\n'
      + 'uniform vec4 cityLampHeads[6]; uniform float cityLampWash; uniform float cityGroundLights; uniform sampler2D rcCedar; uniform vec4 rcWallLamps[8];\n'
      + 'varying float vRcPattern; varying vec4 vRcSpill; varying vec3 vRcWorld; varying vec3 vRcWorldNormal; varying vec2 vRcUv;\n'
      + WORLD_GI_GLSL + u.windowLitGlsl + RC_COMMON_GLSL + RC_FACADE_GLSL + BUMP_GLSL + EMITTER_GLSL + RC_UPPER_LIT_GLSL
      + '\nvoid main() {\n  float rcGlossOut = 0.; float rcHeight = 0.; float rcRough = .9; float rcF0 = .04; vec3 rcPigment = vec3(0.);')
    .replace('#include <map_fragment>', /* glsl */ `
vec2 rcM = vRcUv * 3.;
vec2 rcFw = max(fwidth(rcM), vec2(1e-5));
float rcUpright = 1. - abs(normalize(vRcWorldNormal).y);
float rcPat = floor(vRcPattern + .5);
bool rcSheet = vRcPattern - rcPat > .12;
bool rcTimber = rcPat > 5.5;
bool rcCloth = vRcPattern - rcPat < -.12;
#ifdef USE_MAP
{
  // The scan roughens the pigment a little (its own mean divided out); lapped timber takes the cedar's grain instead.
  vec3 scan = texture2D(map, vMapUv).rgb / vec3(0.32243, 0.24739, 0.16370);
  if (rcTimber && rcUpright > .5) {
    float grain = dot(texture2D(rcCedar, vec2(rcM.x * .45, rcM.y * .12)).rgb, vec3(.3, .55, .15)) / .19;
    scan = vec3(grain);
  }
  diffuseColor.rgb *= clamp(mix(vec3(1.), scan, rcTimber ? .55 : .3), 0., 1.7);
}
#endif`)
    .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
float rcWet = rcWeather.x * rcOpt2.z;
RcFinish rcFin = RcFinish(1., 0., .85, .04, 0., 0., vec2(0.), 0., 1.);
if (rcUpright > .5) rcFin = rcFinish(rcM, rcFw, rcPat, rcSheet, vRcWorld, rcWet);
diffuseColor.rgb *= rcFin.tone;
if (rcFin.glazed < 0.) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24, .1, .04), -rcFin.glazed * .7);
rcHeight = rcFin.height;
float rcStreak = 0.;
if (rcUpright > .5) {
  // Grime along the foot (splash, a ragged top), and rain run-off streaks down from the ledges and sills.
  float foot = 1. - smoothstep(.2 + .35 * rcNoise(vec2(rcM.x * 2.7, 1.)), .95, rcM.y);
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
  // Round 27 (second pass, rcOpt11.x: realCity.wallFoot): the contact shade where the wall meets the ground.
  diffuseColor.rgb *= 1. - .32 * rcOpt11.x * (1. - smoothstep(0., .3, rcM.y)) * (1. - smoothstep(.05, .2, rcFw.y));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .6, .58), rcSillGrime * (1. - rcFin.glazed * .4));
}
// Wet: porous surfaces darken; everything gains a film, more in the streaks and on flat ledges, and most at the foot of
// the wall, where the splash off the pavement keeps the bottom metre or so soaked (a sheen that mirrors the street).
float rcPorous = 1. - max(rcFin.glazed, 0.);
float rcSplash = rcWet * rcUpright * (1. - smoothstep(.35 + .5 * rcNoise(vec2(rcM.x * 1.9, 4.)), 1.6, rcM.y)) * rcOpt6.z;
diffuseColor.rgb *= 1. - rcWet * .32 * rcPorous - rcSplash * .14 * rcPorous;
float rcGloss = rcFin.gloss + rcWet * (rcFin.glazed > 0. ? rcOpt2.y * rcFin.glazed : .1 + .2 * rcStreak + (1. - rcUpright) * .25)
  + rcSplash * .45;
rcRough = mix(rcFin.rough, .08, clamp(rcGloss * 1.4, 0., .9));
rcGlossOut = rcGloss;
rcF0 = rcFin.glazed > 0. ? .05 : .035;
rcPigment = diffuseColor.rgb;`)
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  roughnessFactor = rcRough;')
    .replace('#include <normal_fragment_maps>', /* glsl */ `vec3 rcGeoV = normal;
#include <normal_fragment_maps>
// The scanned plaster's own normal (its broad waves): the night fill and the rooms' spill take little of it (rcFillN).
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
  reflectedLight.indirectDiffuse *= mix(1., rcOpt4.y, clamp(cityNight, 0., 1.));
  vec3 rcWorldN = normalize((vec4(normal, 0.) * viewMatrix).xyz);
  vec3 rcV = normalize(cameraPosition - vRcWorld);
  if (rcOpt3.y > 0.) {
    vec3 dif = vec3(0.), spe = vec3(0.);
    rcEmitters(vRcWorld, rcWorldN, rcV, rcRough, rcF0, diffuseColor.rgb, dif, spe);
    reflectedLight.directDiffuse += dif * rcOpt3.y * (1. / 3.14159);
    reflectedLight.directSpecular += spe * rcOpt3.y;
  }
  // The old lamp wash (cityLampHeads), now a share against the analytic lamps.
  if (cityGroundLights > 0. && rcOpt2.w > 0.) {
    float wash = 0.;
    for (int i = 0; i < 6; i++) {
      vec4 head = cityLampHeads[i];
      if (head.w <= 0.) continue;
      vec3 to = head.xyz - vRcWorld; float d = length(to);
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
      vec3 to = lamp.xyz - vRcWorld; float d = length(to);
      float k = max(dot(rcWorldN, to / max(d, 1e-3)), 0.) * pow(max(1. - d / 5., 0.), 2.) / (.25 + d * d);
      small += (lamp.w > 0. ? vec3(1., .66, .36) : vec3(.72, .84, 1.)) * abs(lamp.w) * k;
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
    totalEmissiveRadiance += sqrt(diffuseColor.rgb * .1) * vec3(1., .58, .3) * (rcOpt12.x * rcWood * rcBand * cityGroundLights * clamp(cityNight * 1.4 - .2, 0., 1.));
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
  material.userData.warmTextures = [cedar.map];
  material.onBeforeCompile = shader => realWallShader(shader, u, cedar.map);
  material.customProgramCacheKey = () => 'real-city-wall-v1';
  return material;
}

/** The window glass: a room behind every pane. */
/** realGlass's program edits (pure: tests run them on three's own shader source). */
export function realGlassShader(shader: RealShader, u: CityUniformSet, rooms: { texture: THREE.Texture | null; ready: { value: number } }): void {
  shareOptions(shader);
  shader.uniforms.cityWindows = u.windows; shader.uniforms.cityNight = u.cityNight; shader.uniforms.cityLobbyShare = u.lobbyShare;
  shader.uniforms.cityWindowLook = u.windowLook; shader.uniforms.cityUpperGain = u.upperGain;
  shader.uniforms.rcRooms = { value: rooms.texture }; shader.uniforms.rcRoomsReady = rooms.ready;
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'attribute vec2 cityWindow; varying vec2 vRcWindow; varying vec2 vRcPane;\nvoid main() {')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRcWindow = cityWindow; vRcPane = uv;');
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', UNIFORMS_GLSL
      + 'uniform vec4 cityWindows; uniform float cityNight; uniform float cityLobbyShare; uniform vec3 cityWindowLook; uniform float cityUpperGain;\n'
      + 'uniform sampler2D rcRooms; uniform float rcRoomsReady;\nvarying vec2 vRcWindow; varying vec2 vRcPane;\n'
      + u.windowLitGlsl + RC_COMMON_GLSL + RC_ROOM_GLSL + RC_UPPER_LIT_GLSL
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
  vec2 rcEdge = min(vRcPane, 1. - vRcPane) * rcDims;
  float rcFaces = 2. / (1. + rcFresnel(.04, abs(dot(normalize(normal), normalize(vViewPosition)))));
  float rcGlassPart = step(.045, min(rcEdge.x, rcEdge.y)) * (1. - rcReveal);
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
{
  float hall = step(4.5, rcKind), lobby = step(3.5, rcKind) * (1. - hall), dark = step(2.5, rcKind) * step(rcKind, 3.5);
  float kindRoom = hall > .5 ? 4. : rcKind;
  vec2 pane = vRcPane;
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
    vec2 soft = max(fwidth(at0) * 1.5, vec2(.01));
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
  float dist = length(rcP);
  // The room's light: lit by suite (cityWindowLit, window-suites.ts), at the ladder's level, in a real lamp colour.
  // The real picture's share of upper rooms (suites stay whole: the seed decides), the same decision as their spill.
  float lit = dark > .5 ? 0. : rcRoomLit(vRcWindow.x, rcKind);
  float rcDusk = clamp(cityNight, 0., 1.) * (1. - clamp(rcSky.w, 0., 1.));
  // (Round 27, second pass, realCity.shoji: an inn's guests are in by dusk: four rooms in five lit toward night; fifth
  // pass, rcOpt14.x: realCity.duskInns: nearly every screen at dusk, the mock-ups' upper floors.)
  float rcInnShare = mix(.8, rcOpt14.x > 0. ? rcOpt14.x : .8, rcDusk);
  if (rcShoji > .5 && rcOpt11.w > 0.) lit = max(lit, step(fract(rcSeed * 71.3 + .19), rcInnShare * clamp(cityNight * 1.5, 0., 1.)));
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
  // (realCity.shoji: an inn's lamps behind paper, warm.)
  if (rcShoji > .5 && rcOpt11.w > 0.) colour = h < .8 ? vec3(1., .66, .36) : vec3(1., .78, .52);
  if (lobby < .5 && hall < .5 && rcKind < 1.5) level = cityWindowLadder(rcSeed, rcKind, colour).w;
  if (hall > .5) level = 1.4;
  // A late block's rooms burn evenly (realCity.lateRooms): none at the ladder's dim rung, a narrower spread.
  level = rcLate > .5 ? max(level, .75) * (.9 + .4 * fract(rcSeed * 1371.3 + .41)) : level * (.35 + fract(rcSeed * 1371.3 + .41));
  // (realCity.shoji: an inn's rooms lit alike, a lamp behind each screen.)
  // (Round 27, fifth pass, realCity.duskGlow: at dusk room by room, some lamps low, some bright.)
  if (rcShoji > .5 && rcOpt11.w > 0.) level = mix(.85 + .3 * fract(rcSeed * 1371.3 + .41), .55 + .8 * fract(rcSeed * 1371.3 + .41), rcOpt14.y > 0. ? rcDusk : 0.);
  vec3 light = colour * level * lit * cityWindows.y * rcOpt.x * (lobby < .5 && rcKind < 1.5 ? cityUpperGain : 1.);
  // Round 27 (fifth pass, rcOpt14.y: realCity.duskGlow): at dusk a home's lamps burn brighter and warmer against the sky not
  // yet dark (the mock-ups' amber upper floors); a television's blue stays, and an inn's screens take it through duskPaper.
  if (rcOpt14.y > 0. && rcKind < .5 && rcShoji < .5)
    light *= mix(vec3(1.), vec3(1.1, .8, .52) * rcOpt14.y, rcDusk * step(cityWindows.z * .5, tv));
  // A room under a few pixels (its pane's shorter side) is a flat glow with its ceiling lamp's gradient, the traced room's
  // mean; a dark room at night shows nothing of itself either way. Between 5 and 9 pixels the two cross-fade.
  float near = rcOpt5.z > .5 ? smoothstep(5., 9., min(rcDims.x, rcDims.y) / max(rcMpp, 1e-5)) : 1.;
  if (rcOpt5.z > .5 && lit < .5 && cityNight > .5) near = 0.;
  vec3 alb = vec3(.34, .32, .29) * mix(.8, 1.15, pane.y);
  vec3 room = light * alb;
  if (near > 0.) {
    vec3 albRoom;
    vec3 traced = rcRoom(o, dir, rcDims, rcSeed, kindRoom, light, rcMpp, dist, albRoom);
    room = mix(room, traced, near); alb = mix(alb, albRoom, near);
  }
  // Treatments in the glass's plane: venetian blinds (offices), curtains or frosted glass (homes).
  float treat = fract(rcSeed * 331.7 + .29), cloth = fract(rcSeed * 613.1 + .71);
  // A late block's rooms show (realCity.lateRooms): an office's blinds lowered half or a third in .3 of its rooms and shut
  // in .02 (not .15); a home's curtains drawn shut in .08 (not .2), the rest drawn back to the sides.
  if (rcLate > .5 && (rcKind > .5 ? treat >= .32 && treat < .45 : treat >= .08 && treat < .2)) treat = rcKind > .5 ? .5 : .26 + (treat - .08) * 4.3;
  vec2 fwM = fwidth(pane) * rcDims;
  if (rcShoji > .5 && rcOpt11.w > 0.) treat = .9;
  // Round 27 (second pass): the share of the pixel that is a treatment hanging at the glass (blinds, curtains, frosted
  // glass), lit by day straight through the pane, not by the light that reaches the room's depth.
  float atGlass = 0.;
  // Round 27 (furnish): more offices' blinds part drawn, each lowered its own way (a tenth to two thirds of the pane).
  bool rcBlinds = rcOpt7.w > 0. ? treat < .58 && !(rcLate > .5 && treat >= .5) : treat < .45;
  if (rcKind > .5 && rcKind < 1.5 && rcBlinds) {
    float lowered = rcOpt7.w > 0. ? (treat < .03 ? 0. : .35 + .55 * fract(treat * 17.3)) : treat < .15 ? .45 : treat < .3 ? .7 : 0.;
    if (pane.y > lowered) {
      float gap = rcJoint(pane.y * rcDims.y, .025, .007, fwM.y * 1.3);
      vec3 slat = rcWarm && h < .8 ? vec3(.7, .55, .36) : vec3(.62, .62, .6);
      vec3 blind = slat * (light * .3 * mix(.75, 1.1, pane.y) + .02);
      if (rcOpt7.w > 0.) {
        // Round 27 (furnish): the slats glow with the room behind them (light passes and bounces between them), a pale
        // striped panel over the room, its bottom rail a dark line at the lowered edge.
        float rail = 1. - smoothstep(.0, max(fwM.y * 1.5, .01), pane.y * rcDims.y - lowered * rcDims.y - .035);
        blind = slat * light * (.5 + .25 * pane.y) * (1. - .55 * rail) + .01;
      }
      room = mix(blind, room, gap * .8); alb = mix(slat * .5, alb, gap); atGlass = 1. - gap;
    }
  } else if (rcKind < .5 && treat >= .26 && treat < .78) {
    // Most homes: curtains drawn back to the sides, backlit where they hang, the room between them.
    vec3 fabric = cloth < .4 ? vec3(.9, .78, .58) : cloth < .7 ? vec3(.8, .55, .45) : cloth < .85 ? vec3(.62, .7, .55) : vec3(.92, .9, .86);
    float wL = .12 + .16 * fract(cloth * 7.3), wR = .12 + .16 * fract(cloth * 3.1 + .4);
    float folds = .8 + .2 * sin(pane.x * rcDims.x * 30. + rcSeed * 40.) * (1. - smoothstep(.02, .06, fwM.x));
    float hang = max(1. - smoothstep(wL - fwidth(pane.x), wL, pane.x), smoothstep(1. - wR, 1. - wR + fwidth(pane.x), pane.x));
    room = mix(room, fabric * light * .28 * folds * mix(.7, 1.1, pane.y) + room * .06, hang);
    alb = mix(alb, fabric * .5, hang); atGlass = hang;
  } else if (rcKind < .5 && treat < .26) {
    if (treat < .2) {
      vec3 fabric = cloth < .5 ? vec3(.95, .82, .62) : cloth < .8 ? vec3(.86, .6, .5) : vec3(.72, .78, .6);
      float folds = .82 + .18 * sin(pane.x * rcDims.x * 26. + rcSeed * 40.) * (1. - smoothstep(.02, .06, fwM.x));
      float open = 1. - smoothstep(.0, .05, abs(pane.x - .35 - cloth * .3) - .06);
      // Backlit cloth: the lamp's glow through it brighter toward the top, the room's shapes faintly behind.
      room = mix(fabric * light * .3 * folds * mix(.7, 1.1, pane.y) + room * .08, room, open * .7);
      alb = mix(fabric * .5, alb, open * .7); atGlass = 1. - open * .7;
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
    float panel = floor(pane.x * 2.), slid = step(fract(rcSeed * 41.7 + panel * .37), .25);
    vec2 cellM = vec2(.28, .22), fromBar = abs(fract(pane * rcDims / cellM) - .5) * cellM;
    float bar = max(1. - smoothstep(.008, .008 + max(fwM.x, 1e-4), fromBar.x), 1. - smoothstep(.008, .008 + max(fwM.y, 1e-4), fromBar.y));
    bar = mix(bar, .28, smoothstep(.02, .06, max(fwM.x, fwM.y)));
    float paperShare = (1. - slid) * (1. - bar);
    vec3 paper = vec3(.9, .76, .52), glow = paper * light * 1.6 * mix(.85, 1.05, pane.y);
    if (rcOpt13.x > 0.) {
      // Round 27 (fourth pass, rcOpt13.x: realCity.duskPaper): before the sky is dark the lamplight on the paper is drawn
      // over the dusk frame's exposure (rcOpt13.z) as the night draws it, a deeper amber; and a house of mood 2 shows a
      // seated figure's shadow (head and shoulders) on a screen in three.
      glow *= mix(vec3(1.), (rcOpt14.y > 0. ? vec3(1.2, .7, .34) : vec3(1.1, .8, .5)) * rcOpt13.x / max(rcOpt13.z, 1.), rcDusk);
      if (rcMood > 1.5 && fract(rcSeed * 29.7 + .3) < .34) {
        vec2 m = pane * rcDims, fig = vec2(rcDims.x * (.3 + .4 * fract(rcSeed * 7.1)), 0.);
        float head = length((m - fig - vec2(0., .78)) / vec2(.1, .12)), body = length((m - fig - vec2(0., .28)) / vec2(.26, .42));
        glow *= 1. - .78 * (1. - smoothstep(.85, 1.15, min(head, body)));
      }
    }
    room = mix(room, glow, paperShare) * (1. - bar * (1. - slid) * .9);
    alb = mix(mix(alb, paper * .5, 1. - slid), vec3(.1, .07, .045), bar * (1. - slid));
    atGlass = 1. - slid;
  }
  // Round 27 (second pass, dayRooms): by day most flats keep a lace curtain (レースカーテン) drawn across the glass between
  // their curtains, a pale sheer that hides the room and catches the daylight; drawn back toward evening. (Round 27, third
  // pass, rcOpt12.z: realCity.dayCurtains: nearly every flat's, a denser sheer: a sunlit curtain, not a dark pane.)
  if (rcOpt9.y > 0. && rcKind < .5 && rcShoji < .5 && treat >= .26 && fract(rcSeed * 97.3 + .41) < (rcOpt12.z > 0. ? .9 : .7)) {
    float sheer = (rcOpt12.z > 0. ? .66 : .36) * (1. - clamp(cityNight, 0., 1.)) * (1. - atGlass);
    float weave = 1. - .1 * (1. - smoothstep(.01, .03, fwM.x)) * step(.5, fract(pane.x * rcDims.x * 9.));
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
  // The pane's sash: an aluminium band round the glass (5 cm), its depth in its shade.
  vec2 fromEdge = min(pane, 1. - pane) * rcDims;
  float sashW = .045;
  float sash = 1. - min(clamp((min(fromEdge.x, fromEdge.y) - sashW) / max(max(fwM.x, fwM.y), 1e-4) + .5, 0., 1.), 1.);
  float nv = abs(dot(normalize(normal), normalize(vViewPosition)));
  float fres = rcFresnel(.04, nv);
  vec3 tint = mix(vec3(1.), clamp(vColor.rgb * 2.2, 0., 1.), .25);
  totalEmissiveRadiance += room * tint * (1. - fres) * (1. - sash);
  rcGlow = room * tint * (1. - fres) * (1. - sash) * clamp(cityNight, 0., 1.);
  rcDayLamp *= tint * (1. - fres) * (1. - sash) * (1. - clamp(cityNight, 0., 1.));
  // By day the room is the pane's albedo, lit by the facade's own light, darker than the street; (round 27, dayRooms) a
  // blind or a curtain at the glass takes half the facade's light.
  vec3 dayAlb = rcOpt9.y > 0. ? mix(alb * rcOpt3.z * dayIn, alb * (rcOpt12.z > 0. ? rcOpt12.z : .55) * rcOpt9.y, clamp(atGlass, 0., 1.)) : alb * rcOpt3.z;
  diffuseColor.rgb = mix(dayAlb * (1. - clamp(cityNight, 0., 1.)) * (1. - fres), vec3(.5, .51, .52), sash);
  metalnessFactor = mix(0., .9, sash);
  roughnessFactor = mix(roughnessFactor, .45, sash);
  // Round 27 (second pass, realCity.dayGlassGloss): by day the pane mirrors the sky and the street through its own
  // environment (the real sky, the canyon's frontage where the reflected ray meets it: LIGHT's sky view, both faces of the
  // glass), not the pipeline's trace: its fallback for the rays that leave the screen upward (most of a facade's) is
  // darker than the sky they meet, so by day every upper window stood as a dark stamp. At night as before.
  rcGlossOut = mix(mix(rcOpt2.x, rcOpt9.y > 0. ? rcOpt10.x : rcOpt2.x, 1. - clamp(cityNight, 0., 1.)), .15, sash);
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
  material.customProgramCacheKey = () => 'real-city-glass-v1';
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
 * A photographed shop's room (the real atlas): the back wall is the photograph; the side walls, ceiling and floor continue
 * its own edges into the depth (its last strip of shelves, its ceiling and floor stretched toward the glass), darker
 * toward the street, so the room stays photographic where round 25's drew procedural shelving for the paintings.
 */
const RS_ROOM_GLSL = /* glsl */ `
vec3 rsRoomColour(sampler2D tex, float face, vec3 at, vec2 back, vec2 backDx, vec2 backDy, vec2 cell, vec2 dims, float depth, float side, float aa) {
  if (face < .5) {
    if (rcOpt5.w > 1.5) { vec2 size = vec2(textureSize(tex, 0)); return textureLod(tex, back, log2(max(max(length(backDx * size), length(backDy * size)), 1.))).rgb; }
    return textureGrad(tex, back, backDx, backDy).rgb;
  }
  float s = clamp(-at.z / max(depth, .01), 0., 1.);
  vec2 local = at.xy / dims;
  if (face < 1.5) local.x = (side > 0. ? SR_WIN.z : SR_WIN.x) - side * (1. - s) * .16;
  else if (face < 2.5) local.y = SR_WIN.w - (1. - s) * .07;
  else local.y = SR_WIN.y + (1. - s) * .09;
  local = clamp(local, SR_WIN.xy, SR_WIN.zw);
  float lod = log2(max(aa * SR_SIZE.x / max(dims.x, .5), 1.));
  vec3 c = textureLod(tex, srAtlas(cell, local), lod).rgb;
  return c * (face < 1.5 ? mix(.6, .95, s) : face < 2.5 ? mix(.7, 1., s) : mix(.45, .8, s));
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

/** The shop fronts: photographic interiors traced as rooms behind plate glass. */
/** realShop's program edits (pure: tests run them on three's own shader source). */
export function realShopShader(shader: RealShader, u: CityUniformSet, peopleTexture: THREE.Texture | null, peopleReady: { value: number },
  mannequins: { texture: THREE.Texture | null; ready: { value: number } } = { texture: null, ready: { value: 0 } },
  missing: { value: number } = { value: 0 }): void {
  shareOptions(shader);
  shader.uniforms.rsAtlasMissing = missing;
  shader.uniforms.cityShopRoom = u.shopRoom; shader.uniforms.cityShopRoomFit = u.shopRoomFit; shader.uniforms.cityShopRoomDay = u.shopRoomDay;
  shader.uniforms.cityShopPeople = { value: peopleTexture }; shader.uniforms.cityShopPeopleReady = peopleReady;
  shader.uniforms.cityWindows = u.windows; shader.uniforms.cityNight = u.cityNight; shader.uniforms.cityShopLight = u.shopLight;
  // The trace reads the room kinds from the real atlas's table: lattice fronts are rooms here (3, drawn behind a lattice).
  shader.uniforms.rsMannequins = { value: mannequins.texture }; shader.uniforms.rsMannequinsReady = mannequins.ready;
  const trace = SHOP_ROOM_TRACE
    .replace('float srKind = SHOP_ROOM_KIND[srTile];', `float srKind = RS_KIND[srTile]; float rsLattice = step(2.5, srKind); srKind = min(srKind, 2.); float rsShowpiece = srTile == ${BOUTIQUE_TILE} ? 1. : 0.;`)
    // The boutique is deeper than a hall, and keeps more of its depth at a slant.
    .replace('srKind > 1.5 ? cityShopRoom.y :', 'srKind > 1.5 ? (rsShowpiece > .5 ? rcOpt4.z : cityShopRoom.y) :')
    .replace('(srKind > 1.5 ? cityShopRoomFit.y : cityShopRoomFit.x)', '(rsShowpiece > .5 ? .6 : srKind > 1.5 ? cityShopRoomFit.y : cityShopRoomFit.x)')
    .replace('bool srInside = srDepthM > 0. &&', 'bool srInside = srDepthM > 0. && abs(rcOpt5.w - 1.) > .5 &&');
  if (!trace.includes('rsShowpiece > .5 ? rcOpt4.z') || !trace.includes('rsShowpiece > .5 ? .6') || !trace.includes('abs(rcOpt5.w - 1.)')) throw new Error('realShopShader: the room trace changed');
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `${UNIFORMS_GLSL}uniform vec4 cityWindows; uniform float cityNight; uniform vec4 cityShopLight;\n${SHOP_ROOM_DECLARATIONS}\nuniform sampler2D rsMannequins; uniform float rsMannequinsReady; uniform float rsAtlasMissing;\n${kinds}\n${RC_COMMON_GLSL}\n${RS_ROOM_GLSL}\n${RS_BOUTIQUE_GLSL}\nvoid main() {\n  float rcGlossOut = 0.;`)
    .replace('#include <map_fragment>', '')
    .replace('#include <color_fragment>', /* glsl */ `${trace}
vec3 rsRoom;
vec2 rsLocal = clamp(srLocal, 0., 1.);
if (srInside) rsRoom = rsRoomColour(map, srFace, srAt, srBackUv, srBackDx, srBackDy, srCellId, srDims, srDepthM, srSide, srAa);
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
  srHash(srCellId * 1.7 + vec2(floor(vColor.r * 4099.), floor(vColor.g * 523.))), srMpp, srL0, rsMannequinsReady);
// The customers stay pixel art (the world is real, its people are not).
if (srPerson.a > 0.) rsRoom = srPerson.rgb * min(1., .5 / max(dot(srPerson.rgb, vec3(.2126, .7152, .0722)), 1e-3));
float rsWall = step(1.5, vColor.r);
// (Round 27, third pass, rcOpt12.y: realCity.shopsOpen: at least that share of shops lit.)
float rsLit = cityWindows.y > 0. && vColor.r - 2. * rsWall < max(cityWindows.w, rcOpt12.y) ? 1. : 0.;
// The frame: posts, lintel and kick plate where the old paintings drew them, and a mullion in the middle of a wide bay;
// aluminium on the shopping streets, dark timber on a townhouse front, with a timber lattice over a lattice front.
vec2 rsFw = max(fwidth(srLocal) * srDims, vec2(1e-4));
vec2 rsM = srLocal * srDims;
float rsTimber = srTile >= 12 && srTile < 24 || srTile >= 36 && srTile < 48 ? 1. : 0.;
// Never narrower than the photograph's own margin round its window (a stretched edge texel would show there).
vec2 rsEdge0 = SR_WIN.xy * srDims, rsEdge1 = (1. - SR_WIN.zw) * srDims;
float rsPost = max(1. - smoothstep(0., rsFw.x, rsM.x - max(.06, rsEdge0.x)), 1. - smoothstep(0., rsFw.x, srDims.x - rsM.x - max(.06, rsEdge1.x)));
float rsLintel = 1. - smoothstep(0., rsFw.y, srDims.y - rsM.y - max(.14, rsEdge1.y));
float rsKick = 1. - smoothstep(0., rsFw.y, rsM.y - max(.2, rsEdge0.y));
float rsMid = (1. - smoothstep(0., rsFw.x, abs(rsM.x - srDims.x * .5) - .025)) * step(3.2, srDims.x);
float rsTransom = (1. - smoothstep(0., rsFw.y, abs(rsM.y - 2.05) - .02)) * step(2.4, srDims.y) * (1. - rsTimber);
// The boutique's plate glass between narrow mullions, 1.2 m apart.
float rsMullions = rsShowpiece * (1. - smoothstep(0., rsFw.x, abs(fract(rsM.x / 1.2) - .5) * 1.2 - .016));
float rsLattice2 = rsLattice * step(.2, srLocal.y) * (1. - smoothstep(0., rsFw.x, abs(fract(rsM.x / .07) - .5) * .07 - .014));
float rsFrame = srKind < .5 && srDepthM <= 0. ? 0. : clamp(max(max(max(rsPost, rsLintel), max(rsKick, max(rsMid, rsMullions))), max(rsTransom, rsLattice2)), 0., 1.);
if (rsWall > .5) rsFrame = 0.;
vec3 rsFrameColour = rsTimber > .5 || rsLattice > .5 ? vec3(.11, .07, .045) : vec3(.5, .5, .5);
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
      + ' metalnessFactor = rsFlat > .5 ? 0. : mix(0., rsTimber > .5 ? 0. : .9, rsFrame);')
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if defined( RE_IndirectDiffuse )\n'
      + 'reflectedLight.indirectDiffuse += rsDayLamp * (irradiance + iblIrradiance) * RECIPROCAL_PI;\n#endif')
    .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
totalEmissiveRadiance += rsRadiance * (1. - rsFrame) * (1. - rsFres);
if (rcOpt5.x > .5) { totalEmissiveRadiance = rsFlat > .5 ? vec3(.5, .3, 0.) : vec3(.6, .2, 1.) * .6; diffuseColor.rgb = vec3(0.); }`);
}

function realShop(u: CityUniformSet, url: string, peopleUrl: string | undefined, mannequinsUrl: string): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .05, metalness: 0 });
  material.name = 'real-city-shop-fronts'; material.visible = false;
  let settle!: () => void;
  material.userData.ready = new Promise<void>(resolve => { settle = resolve; });
  const missing = { value: 0 };
  const texture = new ManagedTextureLoader().load(url, () => { material.visible = true; settle(); }, undefined, () => {
    // Without the photographs the fronts stay, as plain lit rooms in their frames (never the pixel paintings, never gone).
    missing.value = 1; material.visible = true; settle();
  });
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; texture.name = 'SORA real shop interiors';
  material.map = texture;
  // The customers inside (round 25's pixel-art cut-outs: the city's inhabitants stay pixel art).
  const peopleReady = { value: 0 };
  let peopleTexture: THREE.Texture | null = null;
  if (peopleUrl) {
    peopleTexture = new THREE.TextureLoader().load(peopleUrl, () => { peopleReady.value = 1; }, undefined, () => undefined);
    peopleTexture.colorSpace = THREE.SRGBColorSpace; peopleTexture.name = 'SORA shop customers';
  }
  // The boutique's mannequins (photographic cut-outs: they are goods on display, not the street's people).
  const mannequins = { texture: new ManagedTextureLoader().load(mannequinsUrl, () => { mannequins.ready.value = 1; }, undefined, () => undefined), ready: { value: 0 } };
  mannequins.texture.colorSpace = THREE.SRGBColorSpace; mannequins.texture.name = 'SORA real boutique mannequins';
  material.userData.warmTextures = [mannequins.texture, ...(peopleTexture ? [peopleTexture] : [])];
  material.onBeforeCompile = shader => realShopShader(shader, u, peopleTexture, peopleReady, mannequins, missing);
  material.customProgramCacheKey = () => 'real-city-shop-v2';
  return material;
}

/**
 * The vertex colour that marks a painted flank board as flood-lit in the real picture (buildings.ts: its lamps on arms
 * over the board's top edge, `realFloodlights`); enamel and painted boards are (0, 0, 1), lightboxes white.
 */
export const REAL_FLOODLIT_SIGN = [0, .5, 1] as const;
/** Round 27 (fifth pass): the colour code (sign material) of a magenta acrylic lightbox (realSignShader recolours its print). */
export const REAL_PINK_SIGN = [0, .62, 1] as const;
/** The lamps over a flood-lit board: two per board height of width, each .3 board heights out and .12 above its top edge. */
export const REAL_FLOODLIGHTS = { perHeight: 2, out: .3, lift: .12, aim: .35 } as const;
// A board's own coordinates from the sign atlas: the board cells' columns and rows (uv), the fascias' (both fascia sets
// keep the same row phase), and the v range of the boards.
const board0 = signPrint('board', 0), board1 = signPrint('board', 1), board4 = signPrint('board', 4), board8 = signPrint('board', 8);
const fascia0 = signPrint('fascia', 0), fascia4 = signPrint('fascia', 4);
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
  shader.uniforms.rcSigns = u.signs;
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'varying vec3 vRcWorld; varying vec3 vRcWorldNormal;\nvoid main() {')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRcWorld = (modelMatrix * vec4(transformed, 1.)).xyz; vRcWorldNormal = normalize(mat3(modelMatrix) * objectNormal);');
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `${UNIFORMS_GLSL}uniform float rcSigns; varying vec3 vRcWorld; varying vec3 vRcWorldNormal;\n${RC_COMMON_GLSL}\n${RC_FLOOD_GLSL}\nvoid main() {\n  float rcGlossOut = .3;`)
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
  vec3 n = normalize(vRcWorldNormal);
  vec3 along = normalize(abs(n.y) > .9 ? vec3(1., 0., 0.) : cross(vec3(0., 1., 0.), n));
  float a = dot(vRcWorld, along), y = vRcWorld.y;
  // Fluorescent tubes behind the acrylic, about 30 cm apart: brighter over each tube, a slow flicker of age in a few.
  float band = cos(a * 3.14159 / .3);
  float tubes = .8 + .2 * band * band + .06 * (rcNoise(vec2(a * 1.3, y * .7)) - .5);
  float level = printed ? rcOpt.w : rcOpt.z * tubes;
  // A flood-lit painted board: its paint lit by its own lamps (one fixture, one radiance: the reflections read this).
  #ifdef USE_MAP
  if (flood) { vec3 cell = rcBoardCell(vMapUv); level = rcOpt5.y * rcFlood(cell.xy, cell.z); }
  #endif
  totalEmissiveRadiance *= level * rcSigns;
  if (printed || flood) { roughnessFactor = .55; rcGlossOut = .1; }
  if (rcOpt5.x > .5) { totalEmissiveRadiance = (printed ? vec3(1., .5, 0.) : flood ? vec3(1., 0., 1.) : vec3(0., 1., 1.)) * .8; diffuseColor.rgb = vec3(0.); }
}`);
}

function realSign(u: CityUniformSet, base: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ map: base.map, emissiveMap: base.map, emissive: '#ffffff', emissiveIntensity: 1, roughness: .18, metalness: 0, vertexColors: true });
  material.name = 'real-city-signs';
  material.onBeforeCompile = shader => realSignShader(shader, u);
  material.customProgramCacheKey = () => 'real-city-signs-v2';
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
  shareOptions(shader);
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `${UNIFORMS_GLSL}\nvoid main() {\n  float rcGlossOut = .12 + .3 * rcWeather.x * rcOpt2.z;`)
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  roughnessFactor = mix(.45, .18, rcWeather.x * rcOpt2.z);');
}

function realMetal(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .25 });
  material.name = 'real-city-metal';
  material.onBeforeCompile = shader => realMetalShader(shader);
  material.customProgramCacheKey = () => 'real-city-metal-v1';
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
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', 'varying vec3 vRcWorld;\nvoid main() {')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRcWorld = (modelMatrix * vec4(transformed, 1.)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    // The weave's footprint is taken first, before the scalloped edge's alpha test can discard a neighbour.
    .replace('void main() {', `${UNIFORMS_GLSL}varying vec3 vRcWorld;\n${RC_COMMON_GLSL}\nvoid main() {\n  float rcGlossOut = .05; vec3 rcWeaveFw = fwidth(vRcWorld);`)
    .replace('totalEmissiveRadiance += diffuseColor.rgb * clamp(cityNight, 0., 1.) * .25;', /* glsl */ `
  {
    // The weave (fades with distance), soiling along the valance, rain soaking the cloth.
    vec2 w = vRcWorld.xz * 380. + vRcWorld.y * 380.;
    float fine = 1. - smoothstep(.002, .006, length(rcWeaveFw));
    diffuseColor.rgb *= 1. + fine * .08 * (rcNoise(w) - .5) - .12 * rcNoise(vRcWorld.xz * 1.7 + vRcWorld.y * 3.);
    float wet = rcWeather.x * rcOpt2.z;
    diffuseColor.rgb *= 1. - .3 * wet;
    rcGlossOut = .05 + .25 * wet;
    // Lit from the shop below and behind: the underside and the cloth's lower edge glow, the top less.
    float under = gl_FrontFacing ? .35 : 1.;
    totalEmissiveRadiance += diffuseColor.rgb * clamp(cityNight, 0., 1.) * .3 * under;
  }`);
}

/** Roof tiles and stone: wet in the rain (gloss into the alpha), otherwise as they were. */
export function realWetShader(shader: RealShader, dry: number, wet: number): void {
  shareOptions(shader);
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `${UNIFORMS_GLSL}\nvoid main() {\n  float rcGlossOut = ${dry.toFixed(3)} + ${wet.toFixed(3)} * rcWeather.x * rcOpt2.z;`);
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
  decorate(base.awning, 'real-awning-v1', realAwningShader);
  decorate(base.roof, 'real-wet-v1', shader => realWetShader(shader, .04, .35));
  decorate(base.stone, 'real-wet-v1', shader => realWetShader(shader, .02, .25));
  decorate(base.neon, 'real-neon-v2', realNeonShader);
  const real = {
    wall: realWall(u),
    glass: realGlass(u, rooms),
    shop: realShop(u, `${root}${REAL_CITY_ASSETS.shops}`, shopPeopleUrl, `${root}${REAL_CITY_ASSETS.mannequins}`),
    sign: realSign(u, base.sign as THREE.MeshStandardMaterial),
    metal: realMetal(),
  };
  // Last, after every other decorator: the pipeline's reflections read each material's gloss from the alpha.
  for (const material of [...Object.values(real), base.awning, base.roof, base.stone, base.neon]) decorateRealGloss(material, REAL_CITY_GLOSS);
  return real;
}
