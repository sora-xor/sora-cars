import * as THREE from 'three';
import { workingYard } from './port-yard';
import { parkedBody } from './parked-body';
import { type CityMeshBuilder, type CityMaterialKey, type RealWallPaint, type Vec3, type WallSpill, HALL_PLAIN, REAL_CLOTH_PATTERN, WALL_PATTERN, wallSpillReach, WINDOW_KIND } from './geometry';
import { hashInts, seeded, type PeriodDistrict, type PeriodLot, type PeriodTypology } from './layout';
import { civicEntrance, pillarBox, yardLevel, type GroundSampler } from './forecourts';
import { gionGallery, gionInn } from './gion-gallery';
import { innRailing } from './cedar-eaves';
import { supperGallery, supperHouse } from './yumoto-supper';
import { aviationLight, besideNobori, hangingBanner, neonBlade, neonFor, nobori, noboriFor, rooftopNeon, verticalNeon, vneonFor, windowNeon } from './nightlife';
import { boxIndex, COMMON_VERTICAL_SIGNS, fasciaTitle, lanternIndex, NEON_COUNTS, neonIndex, neonPrint, pickSign, signIndex, signPrint, printSlice, SIGN_COUNTS, SIGN_REGIONS, SORA_BOARDS, SORA_NOBORI, SORA_VNEON,
  verticalIndex, verticalWord, verticalWordSlice, vneonIndex, type PrintRect, type SignPools } from './signs';
import { boardSize, kerbSigns, kerbWord, shortWord, tenantWords } from './kerb-signs';
import { hallBoard, hallFlags, pachinkoEntrance } from './hall-front';
import { boardTrim } from './board-trim';
import { downpipeDrain, meterBoard, rollerDoor } from './shop-maintenance';
import { poolBays, poolKerb, poolRuns, shopPool, shopPools, tradeHue, type PoolRoad } from './shop-light';
import { SHOP_ROOM_KINDS } from './shop-rooms';
import { isRealPicture } from '../graphics';
import { clubPylon, forecourt, pumpBase, serviceRoom } from './forecourt';
import { nikkoPumps } from './nikko-pumps';
import { REAL_FLOODLIGHTS, REAL_FLOODLIT_SIGN, REAL_PINK_SIGN, REAL_VENDING_FRONTS, realCity, realTilePrint } from '../real/city';
import { LATE_FLOOR, lateFloorKey, lateRoomRank, lateRoomSeed, lateShare, suiteRuns, suiteSeed, windowSuites } from './window-suites';
import { FLORA_KIND } from './flora';
import { innGateLight, mountainShop, paintedBay } from './mountain-shops';
import { overlooksYumoto, yumotoGallery } from './yumoto-inn';
import { paintedSide } from './painted-shops';
import { hangNoren } from './noren';
import { houseEnd, type HouseSign } from './house-end';
import { nikkoEntry, nikkoFence, nikkoSiding } from './nikko-houses';
import { clubBoard, kandaLights, tokyoDirectory } from './tokyo-signs';
import { bankStreet, kannaiEnd, kannaiTransom, officeFront } from './office-fronts';
import { atticVent, balconyFront, dockBrackets, galleryJoinery, officeBays, shopCoping, tenantBands, warehousePiers } from './building-fronts';
import { concreteEnd, liftHead, upperRooms } from './upper-storeys';
import { dispatchOffice } from './port-dispatch';
import { kandaWindow } from './kanda-window';
import { merchantOx } from './aizu-trades';
import { dressWindow, innThreshold } from './ajiro';
import { fitBargeboard } from './hashira';
import { gateLantern, innShades } from './kairo';
import { hangingLights, LOBBY_DEPTH } from './tategu';
import { fitCourt, fitShelf, fitShoin, teaDisplays } from './kumiko';
import { railGarden } from './tsutsuji';
import { lanternBank, tradeBox } from './yoimachi';
import { innCanopy, merchantRoof } from './hibara';
import { crossGable, galleryEnd, gardenGate, innBlade, innGallery, lacquerWindow, latticeScreen, merchantFront, timberGable, townCrest, townEaves } from './town-eaves';
import { amado, kanbanFront, kanbanStyle, mushikoRim, snowStops, sunshades, wingWalls } from './street-elevations';
import { tentFrame } from './horomaku';
import { AWNING_VALANCE, awningFor, awningPrint, NOREN_HEIGHT, norenFor, norenIndex, norenPrint, norenWidth } from './awnings';
import { LOBBY_LEVEL, LOBBY_WARMTH, SHOP_TILES, shedSignAbove, shopArt, shopBays, shopTileIndex, type ShopTileSet } from './shop-tiles';

/** Round 22's painted additions (shop-tiles.ts shopArt 2): landmark lobbies, flanks, car parks, warehouse doors. */
const art22 = () => shopArt.value >= 2;

export { wallSpillReach } from './geometry';

/**
 * A shop light the race can assign to one of its spot lights (world space). Round 27 (CITY): `hue`, the trade's own light
 * colour (shop-light.ts POOL_HUES index, as the front's pool on the pavement takes it; 0 or none the common warm light):
 * shop-light.ts tradeLightColour turns it into the light's colour at the common colour's luminance. Data only: nothing in
 * the city reads it (world.ts's shop spots may, at integration).
 */
export interface CityFixture { readonly position: THREE.Vector3; readonly target: THREE.Vector3; hue?: number }
type Random = () => number;
interface Facade { wall: THREE.Color; reveal: THREE.Color; trim: THREE.Color; flank: THREE.Color; frame: THREE.Color; glass: THREE.Color; kind: number; weathered?: boolean }
interface Context {
  readonly b: CityMeshBuilder; readonly lot: PeriodLot; readonly random: Random;
  /** A second stream for the street life (neon, nobori, banners), so adding it leaves each building as it was. */
  readonly extra: Random;
  /** 2 frontage (full detail), 1 second row, 0 distant rows (flush panes, simple roofs). */
  readonly detail: 0 | 1 | 2;
  /** The local X direction that faces drivers approaching along the route. */
  readonly toward: -1 | 1;
  /** Depth occupied by fire stairs along the approaching face, if fitted. */
  stair?: readonly [number, number];
  /** Enamel advertisements to leave clear when fitting a house's side windows. */
  houseSigns?: HouseSign[];
  /** Outer rail where a canvas awning meets its scalloped valance. */
  awningRail?: { x0: number; x1: number; y: number; z: number };
  awningTop?: number;
  readonly fixtures: CityFixture[];
  /** The attached Suisen theatre supplies the central lobby and lights. */
  readonly cinema?: boolean;
  /** Round 21: a shop opening waiting for its painted front (shopfront leaves it; paintShop hangs the tiles once the fascia's trade is known). */
  shop: { readonly x0: number; readonly x1: number; readonly top: number; readonly open: boolean; readonly fixture?: CityFixture } | null;
  /** Round 21: the painted front's first tile (shop-tiles.ts), or -1: the lanterns at its door carry that trade's word. */
  tile: number;
  /** Round 25: the stretch of the frontage (local X) the pavement furniture took, or null (kerbBoards stands clear of it). */
  pavement: readonly [number, number] | null;
  /** Round 25: the title on the painted shop's fascia ('' none): its kerb boards carry its word where the painting's trade has none. */
  fascia: string;
  /** GFX-CITY-2: the course's drawn road, where the builder has it: the light pools follow its kerb (shop-light.ts). */
  readonly road: PoolRoad | null;
  readonly terrain?: GroundSampler;
  /** GFX-CITY-2: the last painted front's bays (shopTiles), their local X spans and tiles: its pools are laid bay by bay. */
  bays: readonly { readonly x0: number; readonly x1: number; readonly tile: number }[];
  /** Round 27 (fourth pass): every shop opening the lot built (shopfront), for the real picture's roller shutters. */
  openings: { readonly x0: number; readonly x1: number; readonly top: number; fitted?: boolean }[];
}

// Period palettes (sRGB). Kanda's mortar and small tiles, Marunouchi's
// beige and brown cladding, copper kanban fronts, pastel 1980s mansions.
const MORTAR = ['#cfc4ae', '#d8cdb5', '#bfb6a4', '#c9b79a', '#b9b2a6', '#d6c9a8', '#c2b8a8'];
const TILE_WARM = ['#8a6a55', '#9b7a5e', '#b39373', '#c4a684', '#7a5446', '#a5826a', '#c9b190', '#6e4a3e'];
const TILE_LIGHT = ['#e4dccb', '#ddd3bf', '#e9e2d3', '#d4cbb7', '#efe7d6', '#d9d2c4'];
const CONCRETE = ['#a7a59f', '#9c9a95', '#b3b0a8', '#8f8e8a', '#aaa49a'];
const COPPER = ['#5e8f7d', '#6f9a86', '#4f7f6e', '#7d6a4f', '#5a7f84'];
const SHEET = ['#3f6f78', '#7a4038', '#4a5f7a', '#5d6b4a', '#8a8a82', '#9a5a3a'];
const PASTEL = ['#e8dccc', '#e3d8cb', '#d9cbb7', '#e6dccf', '#d7cdbd', '#e4d8cc', '#dcd6c4', '#ddd3c4'];
const STATELY = ['#9a968c', '#b4aa94', '#a39b88', '#8c8a84', '#b9ae98', '#a0927e'];
const FRAMES = ['#b9bcbc', '#b9bcbc', '#4b3f36', '#e2e0da', '#2a2a2e'];
const GLASS = ['#3c4a5e', '#4a4038', '#2f3a40', '#465868', '#3a3f52'];
// Deep enough that an awning's stripes stand out from its cream under a street lamp (refine round 4).
const AWNINGS = ['#b8352f', '#2f6a4f', '#2f4f8a', '#b8502a', '#7a4a3a', '#a07a26', '#2f6a6a', '#8a2f4a'];
/** Noren cloth: indigo most of all, then maroon, plum, dark green and brown. */
const NOREN = ['#26346a', '#26346a', '#2a2f5e', '#6a2226', '#4a2c5e', '#2c4a36', '#6a4428'];
const BODY = ['#c23a30', '#2f5fa8', '#e9e6dc', '#e7b53a', '#2f7a52'];
const LAUNDRY = ['#e8e0f0', '#f0c8c8', '#c8d8f0', '#f4ecd0', '#5a7ab0', '#c8504a', '#e8c86a', '#6a9a7a', '#f0f0e8'];

const colour = (random: Random, list: readonly string[]) => new THREE.Color(list[Math.floor(random() * list.length)]!);
/** Small hue/value drift so neighbours from one palette never match exactly. */
/** A timber's shadowed side: its colour at about two thirds. */
const dark = (c: THREE.Color) => shade(c, .62);
function drift(c: THREE.Color, random: Random, amount = .04): THREE.Color {
  const hsl = { h: 0, s: 0, l: 0 }; c.getHSL(hsl);
  return c.setHSL(hsl.h + (random() - .5) * amount * .5, THREE.MathUtils.clamp(hsl.s + (random() - .5) * amount, 0, 1),
    THREE.MathUtils.clamp(hsl.l + (random() - .5) * amount * 1.5, 0, 1));
}
const shade = (c: THREE.Color, k: number) => c.clone().multiplyScalar(k);
function facade(random: Random, wall: THREE.Color, kind: number): Facade {
  // Party walls are plain concrete or mortar whatever the street face is clad in.
  const flank = wall.clone().lerp(new THREE.Color(colour(random, CONCRETE)), .6).multiplyScalar(.9);
  return { wall, reveal: shade(wall, .72), trim: shade(wall, .86), flank, frame: colour(random, FRAMES), glass: drift(colour(random, GLASS), random), kind };
}

/**
 * A window opening: reveals, a recessed pane, mullions and a sill. `seed` decides when it is lit. With a `room` (round
 * 23) it also builds the facade round itself: the room's rectangle less the opening, in up to eight faces whose corners
 * carry their place in the window's spill (the builder's `spill`), so the wall shader lights them from the opening's
 * edge out to its reach. The faces lie in the facade plane, in its colour and finish: one layer, as the strips they replace.
 */
function opening(x: Context, f: Facade, x0: number, x1: number, y0: number, y1: number, mullions = 1, kind = f.kind, seed = x.random(),
  room?: SpillRoom): void {
  const { b, detail } = x, recess = detail ? .16 : .02;
  // Round 23: the reveals and the sill glow with the pane, and so does the wall round it where the caller left it room.
  const spill = detail && b.windowSpill && kind !== WINDOW_KIND.dark ? wallSpill(seed, kind, x0, x1, y0, y1, room) : null;
  if (room) {
    const xs = [room.x0, x0, x1, room.x1], ys = [room.y0, y0, y1, room.y1];
    b.colour.copy(f.wall); b.spill = spill;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      if (i === 1 && j === 1 || xs[i + 1]! - xs[i]! <= 1e-6 || ys[j + 1]! - ys[j]! <= 1e-6) continue;
      // Beside the opening a ribbon window's metal frame stands in the wall's place.
      if (j === 1 && (i === 0 ? room.leftFrame : room.rightFrame)) continue;
      b.front('wall', xs[i]!, xs[i + 1]!, ys[j]!, ys[j + 1]!, 0);
    }
    b.spill = null;
  }
  if (detail) {
    b.colour.copy(f.reveal); b.spill = spill;
    b.side('wall', x0, 0, recess, y0, y1, 1); b.side('wall', x1, 0, recess, y0, y1, -1);
    b.flat('wall', x0, x1, 0, recess, y1, -1); b.flat('wall', x0, x1, 0, recess, y0, 1);
    b.spill = null;
  }
  b.window = [seed, kind]; b.colour.copy(f.glass);
  b.flush = !detail && realFlush();
  b.front('glass', x0, x1, y0, y1, recess);
  b.flush = false;
  if (!detail) return;
  b.colour.copy(f.frame);
  for (let i = 1; i <= mullions; i++) {
    const m = x0 + (x1 - x0) * i / (mullions + 1);
    b.box('metal', m - .025, m + .025, y0, y1, recess - .05, recess - .005, 'bkt');
  }
  if (detail === 2) b.box('metal', x0, x1, y1 - .05, y1, recess - .05, recess - .005, 'bk');
  b.colour.copy(f.trim); b.spill = spill;
  // Round 26, the real picture: the sill stands out a hand's breadth (a deep shadow line under it by day).
  const deep = realSills();
  b.box('wall', x0 - (deep ? .08 : .05), x1 + (deep ? .08 : .05), y0 - (deep ? .08 : .06), y0, deep ? -.11 : -.05, 0, 'bk');
  b.spill = null;
  // A little rain hood (霧除け) over the windows of a third of the homes, as the cutscenes' houses have them (refine
  // round 4); chosen by the lot, so no draw from its streams.
  if (detail === 2 && kind === WINDOW_KIND.home && x.lot.seed % 3 === 0) {
    b.colour.copy(f.frame).multiplyScalar(.8);
    b.box('metal', x0 - .1, x1 + .1, y1 + .04, y1 + .1, -.32, 0, 'k');
    b.box('metal', x0 - .1, x1 + .1, y1 - .02, y1 + .04, -.33, -.3, 'kt');
  }
}

/** The wall a window may light round itself (round 23): the facade rectangle that is its own, half way to its neighbours. */
interface SpillRoom { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number;
  /** A ribbon window's metal frame fills the gap on that side of the opening (no wall is built there). */
  readonly leftFrame?: boolean; readonly rightFrame?: boolean }
/** A window's spill (geometry.ts WallSpill): out to wallSpillReach on each side, or to the edge of its room if nearer. */
export function wallSpill(seed: number, kind: number, x0: number, x1: number, y0: number, y1: number, room?: SpillRoom): WallSpill {
  // (Round 26, the real picture: realCity.spillReach x the reach, so a lit room lights more of the tile round it.)
  const reach = Math.max(0, wallSpillReach.value) * (isRealPicture() ? realCity.spillReach : 1), side = (space: number) => room ? Math.max(0, Math.min(reach, space)) : reach;
  return { seed, kind, x0, x1, y0, y1, left: side(room ? x0 - room.x0 : 0), right: side(room ? room.x1 - x1 : 0),
    down: side(room ? y0 - room.y0 : 0), up: side(room ? room.y1 - y1 : 0) };
}

/** The block's late share (window-suites.ts lateShare) for a facade of homes or offices in a city that works late, else -1. */
function lateRoomsOf(x: Context, f: Facade): number {
  // The shipping companies in Kannai work into the night. Keep each
  // tenant's shift continuous from the seaward wall around the corner.
  // The ticket offices on the station block keep their own hours.
  if (isRealPicture() && x.lot.character === 'kannai' && x.lot.p >= 224 && f.kind === WINDOW_KIND.office)
    return lateShare([.44, .78], x.lot.seed);
  // Round 27: the start's glass-walled offices (realBlocks) work late floor upon floor, as the target's do.
  if (x.lot.style && f.kind === WINDOW_KIND.office && (x.b.lateRooms || x.b.signs === SIGN_REGIONS.kyoto))
    return x.lot.style === 'glass-boutique' ? .94 : .82;
  return x.b.lateRooms && (f.kind === WINDOW_KIND.home || f.kind === WINDOW_KIND.office) ? lateShare(x.b.lateRooms, x.lot.seed) : -1;
}

/**
 * Storeys of punched or banded windows on the facade plane (z = 0), wall
 * strips left between the openings. `columns` are window centres and widths;
 * gaps narrower than 0.2 m become metal frames (ribbon windows).
 *
 * Round 23: with the windows' spill on (wallSpillReach), the frontage's and the second row's wall is divided among the
 * windows instead, each building its own room (the cell of a grid whose lines run half way between neighbouring
 * openings; `opening`), so the wall carries each window's spill in its own corners. The rooms tile exactly what the
 * strips covered, and the same draws are taken in the same order.
 */
function windowRows(x: Context, f: Facade, x0: number, x1: number, floors: readonly number[],
  columns: readonly (readonly [number, number])[], sill: number, head: number, mullions = 1,
  skip?: (floor: number, column: number) => boolean): void {
  const { b, random } = x, top = floors.length - 2;
  const rooms = x.detail > 0 && b.windowSpill && columns.length > 0;
  const sillAt = (floor: number) => floors[floor]! + sill, headAt = (floor: number) => Math.min(floors[floor + 1]! - .2, floors[floor]! + head);
  const left = (column: number) => columns[column]![0] - columns[column]![1] / 2, right = (column: number) => columns[column]![0] + columns[column]![1] / 2;
  // The grid's lines: the facade's own edges, and half way between one opening and the next.
  const xEdge = (column: number) => column <= 0 ? x0 : column >= columns.length ? x1 : (right(column - 1) + left(column)) / 2;
  const yEdge = (floor: number) => floor <= 0 ? floors[0]! : floor > top ? floors[top + 1]! : (headAt(floor - 1) + sillAt(floor)) / 2;
  // Round 26, the real picture: each building keeps its own hours (realCity.litSpread): its rooms' seeds scaled by a factor
  // of the lot (0.52-1.32 at 0.8), so one block is lit floor upon floor and the next has a third of its rooms dark (the
  // target's far towers); most stay lit, as Tokyo's offices worked late.
  const hours = isRealPicture() && realCity.litSpread > 0
    ? 1 + realCity.litSpread * ((hashInts(x.lot.seed, 26, 41) >>> 0) / 4294967296 - .6) : 1;
  // A city that works late (b.lateRooms, the real picture's Tokyo): its upper rooms lit by floors and runs (LATE_FLOOR).
  const late = lateRoomsOf(x, f);
  for (let floor = 0; floor < floors.length - 1; floor++) {
    const y0 = floors[floor]!, y1 = floors[floor + 1]!, ws = sillAt(floor), wh = headAt(floor);
    // Offices work late floor by floor: their panes share most of a floor's seed. GFX-CITY-2: and rooms light suite by suite
    // (window-suites.ts), from hashes of the lot (no draw from its streams), keyed by the floor's height: a house builds each
    // storey in its own call (Codex review: keyed by the row, both storeys shared one suite).
    const floorSeed = random(), shared = f.kind === WINDOW_KIND.office ? .78 : .25, office = f.kind === WINDOW_KIND.office;
    const storey = Math.round(floors[floor]! * 10);
    const suites = windowSuites.value > 0 ? suiteRuns(x.lot.seed, 401, storey, columns.length, office) : null;
    b.colour.copy(f.wall);
    if (!rooms) { b.front('wall', x0, x1, y0, ws, 0); b.front('wall', x0, x1, wh, y1, 0); }
    let edge = x0;
    columns.forEach((_, column) => {
      const a = left(column), c = right(column);
      if (a > edge + .001) {
        if (a - edge < .2) { b.colour.copy(f.frame); b.front('metal', edge, a, ws, wh, -.01); }
        else if (!rooms) { b.colour.copy(f.wall); b.front('wall', edge, a, ws, wh, 0); }
      }
      const framed = a > edge + .001 && a - edge < .2, next = column + 1 < columns.length ? left(column + 1) : Infinity;
      const room: SpillRoom | undefined = rooms ? { x0: xEdge(column), x1: xEdge(column + 1), y0: yEdge(floor), y1: yEdge(floor + 1),
        leftFrame: framed, rightFrame: next > c + .001 && next - c < .2 } : undefined;
      if (skip?.(floor, column)) {
        b.colour.copy(f.wall);
        if (room) b.front('wall', room.x0, room.x1, room.y0, room.y1, 0); else b.front('wall', a, c, ws, wh, 0);
      } else {
        const own = random();
        const seed = suites ? suiteSeed(x.lot.seed, 401, storey, suites[column]!, floorSeed, own, office) : floorSeed * shared + own * (1 - shared);
        const lit = hours === 1 ? seed : Math.min(.999, seed * hours);
        opening(x, f, a, c, ws, wh, mullions, f.kind, late >= 0 && ws >= LATE_FLOOR.groundSill
          ? lateRoomSeed(lit, lateRoomRank(x.lot.seed, 0, lateFloorKey(ws, wh), column, columns.length), late) : lit, room);
        // Adjacent desks share a blind style. Keep the glass, its lighting and
        // the shadows inside the reveal when the fittings fall out of range.
        if (b.frontage && office && x.detail === 2 && !x.lot.style && mullions <= 1 && ws > 3 && wh < 15 &&
            (hashInts(x.lot.seed, storey, suites?.[column] ?? (column >> 1), 731) >>> 0) % 10 < 4)
          b.frontage.blind((a + c) / 2, ws, c - a, wh - ws);
        // An air conditioner under some upper windows of the frontage, as the cutscenes hang them under nearly every
        // flat's window (refine round 4); chosen by a hash of the lot, floor and window, so no draw from its streams.
        // (Round 27, second pass, the real picture's realCity.wallKit: on the second row too, under two in five flats'
        // windows and one in six offices'.)
        const kit = realWallKit();
        if ((kit ? x.detail > 0 : x.detail === 2) && floor > 0 && c - a > 1
          && (hashInts(x.lot.seed, floor, column, 61) >>> 0) % 100 < (f.kind === WINDOW_KIND.office ? kit ? 17 : 8 : kit ? 40 : 22))
          acUnit(x, (a + c) / 2 + ((hashInts(x.lot.seed, floor, column, 67) >>> 0) % 2 ? .25 : -.25), ws - .68, -.02);
        if (x.detail && f.weathered && random() < .4) {
          // Rain streaks run down 1980s concrete and tile below the sills.
          const half = (c - a) * (.12 + random() * .18), mid = (a + c) / 2;
          b.colour.copy(f.wall).multiplyScalar(.8);
          // (Round 26: the real picture's wall draws its own streaks under the sills, soft-edged: b.spillBelow.)
          b.mute = b.spillBelow;
          b.front('wall', mid - half, mid + half, Math.max(y0 + .1, ws - 1 - random() * 1.4), ws - .07, -.02);
          b.mute = false;
        }
      }
      edge = c;
    });
    if (!rooms && x1 > edge + .001) { b.colour.copy(f.wall); b.front('wall', edge, x1, ws, wh, 0); }
  }
}
/** Round 26, the real picture: punched office and zakkyo floors glazed as long bands (realCity.windowBands; build time). */
const realBands = () => isRealPicture() && realCity.windowBands > 0;
/** Round 26, the real picture: deeper window sills (realCity.deepSills; build time). */
const realSills = () => isRealPicture() && realCity.deepSills > 0;
/** Round 27 (second pass), the real picture: flush panes marked for the real glass, which draws their reveals
 * (realCity.reveals; build time). */
const realFlush = () => isRealPicture() && realCity.reveals > 0;
/** Round 27 (second pass), the real picture: an inn's rooms behind paper screens (realCity.shoji; build time). */
const realShoji = () => isRealPicture() && realCity.shoji > 0;
/** Round 27 (fourth pass), the real picture: a paper-screened house's mood at dusk (REAL_HOUSE_MOOD), by its own hash:
 * most lit, a quarter dark, one in seven with a figure on a screen. (Fifth pass: a dark house is a dwelling's: an inn's
 * guests are in, its rooms lit; machiya() lights an eatery's or a teahouse's too, EVENING_TILES.) */
export function realShojiMood(lot: PeriodLot): number {
  if (!realShoji()) return 0;
  const roll = (hashInts(lot.seed, 27, 421) >>> 0) % 100;
  return roll < 24 ? (lot.typology === 'ryokan' ? 0 : 1) : roll < 38 ? 2 : 0;
}
/** The painted townhouse fronts whose trade keeps the evening (eateries, inns, teahouses): never a dark house above. */
export const EVENING_TILES: ReadonlySet<string> = new Set(['yakitori', 'ramen', 'kissaten', 'sake', 'soba', 'ryotei', 'inn', 'tonkatsu', 'sushi', 'chinese', 'snack', 'ochaya', 'tea']);
/** Round 27 (second pass), the real picture: more of the period's wall kit (air conditioners; realCity.wallKit; build time). */
const realWallKit = () => isRealPicture() && realCity.wallKit > 0;
/** Round 27 (third pass), the real picture: the street's kit on more of the city: fire stairs, roof kit, laundry and
 * futons, signs (realCity.streetKit; build time). Every piece from the lot's own hashes: its streams are as before. */
const realStreetKit = () => isRealPicture() && realCity.streetKit > 0;
const ordinaryUpper = (x: Context) => x.detail > 0 && realStreetKit() && !x.cinema && !x.lot.roadFront &&
  !x.lot.style && !x.lot.realSign && !x.lot.warehouseFlankName && !overlooksYumoto(x.lot);
const ordinaryFront = (x: Context) => x.detail === 2 && ordinaryUpper(x);
/** Keep new returns off the named sites, masonry party walls and shutters
 * downstairs. A second row has no ground-level enamel signs to work around. */
function dwellingEnd(x: Context, bottom: number, top: number, timber: boolean, rise: number): void {
  const { b, lot } = x;
  if (!ordinaryUpper(x) || !realFlush() || !lot.realFlankGap) return;
  if (lot.row === 1 && (bottom < 5.6 || traditionalFront(x))) return;
  b.kit(() => {
    if (lot.row === 2) atticVent(b, lot, top, rise, lot.typology === 'shophouse' ? .3 : 0);
    if (lot.typology !== 'ryokan' && lot.storeys > 1)
      upperRooms(b, lot, bottom, top, timber && realShoji());
  });
}
/** Work in the building's live frame. The kit receives the actual roof
 * dimensions, including the results of its builder's pitch and height draws. */
function roofCraft(x: Context, h: number, rise = 0, overhang = 0): void {
  const { b, lot } = x;
  if (!b.roofCraft || !ordinaryFront(x)) return;
  b.roofCraft(lot, h, rise, overhang);
}
/** Round 27 (third pass), the real picture: a doorway's noren marked as cloth (geometry.ts REAL_CLOTH_PATTERN), to glow with
 * the shop's light through it toward night (real/city.ts, realCity.eaveWash); else the finish as before. */
const norenCloth = (pattern: number) => realStreetKit() ? REAL_CLOTH_PATTERN : pattern;

/**
 * Round 27 (CITY, third pass), the real picture: a 1986 street's palette. Each block of flats, offices, tenant buildings,
 * shop-houses and houses takes a paint by its lot's hash (none of its draws): sprayed stucco in cream, ochre, pale green
 * or faded pink, small square tile in brown or olive, cream 二丁掛け tile, exposed concrete with its form-tie holes, or the
 * grey-white it was built in. The paint takes a pale, greyish wall's colour (its reveals, sills and trims in step, each
 * at its own brightness) and its finish over stucco, tile or concrete; the flanks (the faces a street seen along it
 * shows most of a block) most of its colour. Coloured cladding, brick, timber, metal, signs and shopfronts keep their own.
 */
const REAL_PAINTS: readonly { readonly share: number; readonly colour: string | null; readonly pattern: number }[] = [
  { share: 8, colour: null, pattern: WALL_PATTERN.plain },
  { share: 14, colour: '#dbbf98', pattern: WALL_PATTERN.plain },
  { share: 13, colour: '#c98d5e', pattern: WALL_PATTERN.plain },
  { share: 12, colour: '#7a5646', pattern: WALL_PATTERN.mosaic },
  { share: 8, colour: '#8c8963', pattern: WALL_PATTERN.mosaic },
  { share: 9, colour: '#d4b894', pattern: WALL_PATTERN.tile },
  { share: 9, colour: '#a3b896', pattern: WALL_PATTERN.plain },
  { share: 12, colour: '#d6a08f', pattern: WALL_PATTERN.plain },
  { share: 10, colour: '#a39f95', pattern: WALL_PATTERN.panels },
  { share: 5, colour: '#a8b6bc', pattern: WALL_PATTERN.plain },
];
/** The linear luminance of a pale wall (TILE_LIGHT's #e4dccb): a wall this bright takes the paint's own colour. */
const REAL_PAINT_WHITE = .7;
/** A paint's colour this much further from its grey (linear): under the day's blue sky light the paints as picked read
 * as greys a shade warmer than before (the 1986 street's cream, ochre and pink read at about their swatches with it). */
const REAL_PAINT_CHROMA = 1.3;
const PAINTED_TYPOLOGIES: ReadonlySet<PeriodTypology> = new Set(['shophouse', 'zakkyo', 'office', 'mansion', 'house', 'hotel']);
class RealPaint implements RealWallPaint {
  private readonly r: number; private readonly g: number; private readonly b: number;
  constructor(colour: THREE.Color, private readonly pattern: number, private readonly strength: number) {
    const y = .2126 * colour.r + .7152 * colour.g + .0722 * colour.b, more = (c: number) => Math.max(0, y + (c - y) * REAL_PAINT_CHROMA);
    this.r = more(colour.r); this.g = more(colour.g); this.b = more(colour.b);
  }
  wall(r: number, g: number, b: number, pattern: number, front: boolean, out: number[]): number {
    const y = .2126 * r + .7152 * g + .0722 * b, hi = Math.max(r, g, b), lo = Math.min(r, g, b);
    if (y < .2 || hi <= 0 || (hi - lo) / hi > .3) { out[0] = r; out[1] = g; out[2] = b; return pattern; }
    const k = front ? this.strength : this.strength * .75, scale = y / REAL_PAINT_WHITE;
    out[0] = Math.min(1, r + (this.r * scale - r) * k); out[1] = Math.min(1, g + (this.g * scale - g) * k); out[2] = Math.min(1, b + (this.b * scale - b) * k);
    return REPAINTED_FINISHES.has(pattern) ? this.pattern : pattern;
  }
}
/** The finishes a paint replaces with its own (stucco, tile, mosaic, concrete); brick, boards and metal keep theirs. */
const REPAINTED_FINISHES: ReadonlySet<number> = new Set([WALL_PATTERN.plain, WALL_PATTERN.tile, WALL_PATTERN.mosaic, WALL_PATTERN.panels]);
/** Round 27 (third pass): the lot's paint in the real picture (realCity.palette; build time), or null (as built). */
export function realPaint(lot: PeriodLot): RealWallPaint | null {
  if (!isRealPicture() || realCity.palette <= 0 || lot.style || !PAINTED_TYPOLOGIES.has(lot.typology)) return null;
  // Leave the office districts' stone and ceramic facings in their own colours.
  if (lot.typology === 'office' && (lot.character === 'marunouchi' || lot.character === 'kannai' || lot.character === 'civic')) return null;
  let pick = (hashInts(lot.seed, 27, 307) >>> 0) % 100;
  for (const paint of REAL_PAINTS) {
    if (pick < paint.share) return paint.colour ? new RealPaint(new THREE.Color(paint.colour), paint.pattern, Math.min(1, realCity.palette)) : null;
    pick -= paint.share;
  }
  return null;
}

const FIRE_STAIRS: ReadonlySet<PeriodTypology> = new Set(['mansion', 'zakkyo', 'office', 'hotel']);
const STAIR_STEEL = ['#5d6a62', '#7b4334', '#c9c4b4', '#4f5a66', '#8a8e86'];
/**
 * Round 27 (third pass), the real picture: a steel fire stair (外階段) down the flank toward oncoming traffic of nearly
 * half the flats, tenant buildings and offices of the first three rows: a landing at every floor with its rail and posts,
 * a flight between them (stringer and handrail), zigzagging down to the ground.
 */
function realFireStair(x: Context, w: number, d: number, h: number): void {
  const { b, lot, toward } = x;
  if (!realStreetKit() || lot.row > 3 || h < 9 || d < 7 || !FIRE_STAIRS.has(lot.typology) || (hashInts(lot.seed, 27, 313) >>> 0) % 100 >= 45) return;
  // (Round 27, fourth pass: on the flank toward oncoming traffic, else the other, where the next lot stands 1.45 m off or
  // more: never through the neighbour; none where both stand closer.)
  const clear = (side: number) => !lot.realFlankGap || lot.realFlankGap[side < 0 ? 0 : 1] >= 1.45;
  const s = clear(toward) ? toward : clear(-toward) ? -toward : 0;
  if (!s) return;
  const own = seeded(hashInts(lot.seed, 27, 317)), px = s * w / 2, against = s > 0 ? 'l' : 'r';
  const storeys = Math.max(2, lot.storeys), floor = h / storeys, zc = Math.min(d - 1.7, d * (.45 + own() * .25)), z0 = zc - 1.4, z1 = zc + 1.4;
  if (s === toward) x.stair = [z0, z1];
  const at = (k: number) => px + s * k, lo = (a: number, c: number) => Math.min(at(a), at(c)), hi = (a: number, c: number) => Math.max(at(a), at(c));
  const paint = b.paint; b.paint = null;
  b.colour.set(STAIR_STEEL[Math.floor(own() * STAIR_STEEL.length)]!);
  for (let k = 1; k < storeys; k++) {
    const y = k * floor;
    b.box('metal', lo(0, 1.3), hi(0, 1.3), y - .1, y, z0, z1, against);
    b.box('metal', lo(1.25, 1.3), hi(1.25, 1.3), y + .95, y + 1, z0, z1, against);
    for (const z of [z0, z1]) b.box('metal', lo(1.24, 1.3), hi(1.24, 1.3), y, y + .95, z - .03, z + .03, against);
    // The flight up to this landing from the one below, its outer stringer and handrail.
    const za = k % 2 ? z0 + .25 : z1 - .25, zb = k % 2 ? z1 - .25 : z0 + .25, xs = at(1.31), y0 = y - floor;
    for (const [lift, depth] of [[0, .3], [.9, .05]] as const)
      b.face('metal', [[xs, y0 + lift, za], [xs, y0 + lift + depth, za], [xs, y + lift + depth, zb], [xs, y + lift, zb]], [s, 0, 0]);
  }
  b.paint = paint;
}

/**
 * Round 27 (third pass), the real picture: the far rows' roofs take aerials too, and a third of the commercial roofs
 * with no billboard a steel sign frame (屋上看板) with its board toward the street.
 */
const SIGN_FRAMES: ReadonlySet<PeriodTypology> = new Set(['zakkyo', 'office', 'hotel', 'shophouse', 'mansion']);
function realRoofKit(x: Context, w: number, d: number, h: number, billboard: boolean): void {
  const { b, lot, detail } = x;
  if (!realStreetKit()) return;
  const own = seeded(hashInts(lot.seed, 27, 331));
  b.colour.set('#2e2e32');
  if (!detail && own() < .7) for (let i = 0, n = 1 + Math.floor(own() * 2); i < n; i++) {
    const ax = (own() - .5) * (w - 1), az = d * (.3 + own() * .6), tall = 2 + own() * 2.5;
    b.box('metal', ax - .04, ax + .04, h, h + tall, az - .04, az + .04);
    for (let k = 0; k < 2; k++) b.box('metal', ax - .55 + k * .15, ax + .55 - k * .15, h + tall - .3 - k * .4, h + tall - .25 - k * .4, az - .03, az + .03);
  }
  if (billboard || !SIGN_FRAMES.has(lot.typology) || h < 8 || w < 5 || lot.row > 3 || own() >= .35) return;
  const bw = Math.min(w * .7, 8), bh = Math.max(1.3, bw / 2.8), lift = .9 + own() * .6, z = Math.min(1.6, d * .2);
  for (const px of [-bw / 2 + .3, 0, bw / 2 - .3]) b.box('metal', px - .06, px + .06, h, h + lift + bh, z + .05, z + .17);
  b.box('metal', -bw / 2, bw / 2, h + lift - .1, h + lift, z + .03, z + .19);
  b.box('metal', -bw / 2 + .3, bw / 2 - .3, h + .5, h + .56, z + .08, z + .14);
  b.print = signPrint('board', pickSign(b.signs, 'board', own)); b.colour.set('#ffffff');
  b.front('sign', -bw / 2 + .05, bw / 2 - .05, h + lift, h + lift + bh, z);
  // Round 27 (fourth pass, realCity.signage): a ring of bulbs round the board, chasing.
  if (realSignage()) realBulbRing(b, -bw / 2, bw / 2, h + lift, h + lift + bh, z - .04);
}

const FUTONS = ['#f2ece0', '#e8c8c0', '#c8d4e8', '#f0e0b0', '#d8e8d0', '#e0a890'];
/** Round 27 (third pass), the real picture: a flat's balcony airing a futon over its front, or its wash on a pole. */
function realBalcony(x: Context, ux0: number, ux1: number, dx: number, y0: number, depth: number, floor: number, unit: number): void {
  if (!realStreetKit()) return;
  const { b, lot, detail } = x, hash = (hashInts(lot.seed, floor, unit, 347) >>> 0) % 100;
  const paint = b.paint; b.paint = null;
  if (hash < (detail ? 16 : 10)) {
    b.colour.set(FUTONS[(hash * 7 + unit) % FUTONS.length]!);
    const fx = dx + .2 + (hash % 3) * .3;
    b.box('metal', fx, Math.min(fx + 1.5, ux1 - .2), y0 + .42, y0 + 1.12, -depth - .1, -depth - .02, 'k');
  } else if (detail && hash < 50) {
    b.colour.set('#b8b8b4'); b.box('metal', ux0 + .3, ux1 - .3, y0 + 2, y0 + 2.03, -depth * .55 - .015, -depth * .55 + .015);
    const n = 3 + hash % 4;
    for (let i = 0; i < n; i++) {
      const cx = ux0 + .5 + (ux1 - ux0 - 1) * (i + .5) / n, cw = .28 + ((hash >> i) % 3) * .1, ch = .45 + ((hash + i) % 3) * .15;
      b.colour.set(LAUNDRY[(hash + i * 3) % LAUNDRY.length]!); b.front('metal', cx - cw / 2, cx + cw / 2, y0 + 2 - ch, y0 + 1.98, -depth * .55);
    }
  }
  b.paint = paint;
}

// ---------------------------------------------------------------------------------------------------------------
// Round 27 (CITY, fourth pass), the real picture: a 1986 street's signage and clutter (realCity.signage, clutter; build
// time). Every piece from the lot's own hashes (seeded streams of their own), after its building: the building, its
// draws and its kit stand as before. Nothing reaches the road: a sign stands out at most half a metre short of the kerb.
// Signs are emissive faces (the sign, neon and lamp materials), never new lights; their light reaches the wet road as
// PIPELINE's screen-space reflection of those faces, as every lit front's does.
const raceSign = () => isRealPicture() && realCity.raceSigns > 0;
const tradeSign = () => isRealPicture() && realCity.tradeSigns > 0;
const realSignage = () => isRealPicture() && realCity.signage > 0;
function tokyoShop(x: Context): boolean {
  const road = x.road;
  if (!road || !('key' in road)) return false;
  const track = road.key;
  return !!track && typeof track === 'object' && 'id' in track && track.id === 'tokyo-1986';
}
const realClutter = () => isRealPicture() && realCity.clutter > 0;
/** How thick a district's signs hang (1 Kanda's); the old towns' own streets (a street with its own sign pool) half. */
const SIGN_DENSITY: Partial<Record<PeriodDistrict, number>> = { kanda: 1, town: .75, residential: .5, office: .8, government: .3, onsen: .7,
  nikko: .45, harbour: .6, moat: .35, quay: .35 };
const SIGNED: ReadonlySet<PeriodTypology> = new Set(['shophouse', 'zakkyo', 'office', 'mansion', 'hotel', 'pachinko', 'parking']);
const TRADITIONAL: ReadonlySet<PeriodTypology> = new Set(['machiya', 'ryokan']);
const EATING: ReadonlySet<PeriodDistrict> = new Set(['kanda', 'town', 'onsen', 'nikko', 'harbour', 'residential']);
const ROOF_NEON: ReadonlySet<PeriodTypology> = new Set(['mansion', 'shophouse']);
/** A lot's facade height, under the builders' own (their floors are 2.9 m or more): signs end below the parapet. */
function realFrontHeight(lot: PeriodLot): number {
  const storeys = Math.max(1, lot.storeys);
  return lot.style ? (lot.style === 'glass-boutique' ? 5.4 : 4.6) + 3.75 * (storeys - 1) : 3.2 + 2.85 * (storeys - 1);
}
/** A ring of bulbs (lamp boxes 40 cm apart, chasing) round a board's rectangle at depth z. */
function realBulbRing(b: CityMeshBuilder, x0: number, x1: number, y0: number, y1: number, z: number): void {
  b.colour.set('#ffd9a0');
  const along = Math.max(2, Math.round((x1 - x0) / .4)), up = Math.max(1, Math.round((y1 - y0) / .4));
  let k = 0;
  const bulb = (px: number, py: number) => { b.animation = [(k++ % 3) / 3, 1]; b.box('lamp', px - .05, px + .05, py - .05, py + .05, z - .05, z + .02, 'k'); };
  for (let i = 0; i <= along; i++) { const px = x0 + (x1 - x0) * i / along; bulb(px, y0 - .08); bulb(px, y1 + .08); }
  for (let i = 1; i < up; i++) { const py = y0 + (y1 - y0) * i / up; bulb(x0 - .08, py); bulb(x1 + .08, py); }
  b.animation = [0, 0];
}
/**
 * A neon sleeve sign standing out from the facade on its brackets, lit both sides: a tall vertical neon spelling a trade
 * (`height` > 0, nightlife.ts verticalNeon's print) or a neon blade (`height` 0: nightlife.ts neonBlade's), most burning
 * steady (the nightlife kit's spell themselves out and go dark more often than not: a still frame caught them dark).
 * (Fifth pass: none spelled out, a still caught one dark at the start; one in ten blinks, none where `steady`.)
 */
function realNeonSleeve(b: CityMeshBuilder, own: Random, px: number, y0: number, height: number, out: number, district: PeriodDistrict, steady = false): void {
  const tall = height > 0, size = tall ? height : out / 2, reach = tall ? height / 4 : out, z0 = -.3, z1 = z0 - reach;
  b.colour.set('#1a161c');
  b.box('metal', px - .09, px + .09, y0 - .07, y0 + size + .07, z1 - .05, z0, 'b');
  for (const y of tall ? [y0 + .3, y0 + size / 2, y0 + size - .3] : [y0 + .12, y0 + size - .12]) b.box('metal', px - .03, px + .03, y - .03, y + .03, z0, 0, 'b');
  b.print = tall ? neonPrint('vneon', vneonFor(district, own)) : neonPrint('neon', neonFor(district, own));
  const roll = own();
  b.colour.setRGB(own(), !steady && roll < .1 ? 1 : 0, 0);
  b.side('neon', px - .1, z1, z0, y0, y0 + size, -1);
  b.side('neon', px + .1, z1, z0, y0, y0 + size, 1);
}
/** A string of red paper lanterns (提灯) under the eaves from x0 to x1 at height y, on its wire. */
function realLanternString(b: CityMeshBuilder, own: Random, x0: number, x1: number, y: number, z: number, trade?: string): void {
  const words = ['やきとり', '酒', 'おでん', '居酒屋', 'ラーメン', '焼肉'];
  const original = lanternIndex(words[Math.floor(own() * words.length)]!), print = neonPrint('lantern', original);
  const stencil = trade === 'soba' ? 8 : trade ? lanternIndex(trade) : original;
  b.colour.set('#1c1a1c'); b.box('metal', x0, x1, y - .015, y + .015, z - .015, z + .015);
  const n = Math.max(2, Math.floor((x1 - x0) / .62)), radius = .15, height = .38, sides = 6;
  for (let k = 0; k < n; k++) {
    const px = x0 + (x1 - x0) * (k + .5) / n, y1 = y - .06, y0 = y1 - height;
    if (b.frontage?.lantern(px, y - .405 * .596, z, stencil, .596)) {
      // Keep the layout of the remaining signs identical to the painted pass.
      for (let i = 0; i < sides; i++) own();
      continue;
    }
    b.colour.set('#1c1a1c'); b.box('metal', px - .01, px + .01, y1, y, z - .01, z + .01, 'b');
    for (let i = 0; i < sides; i++) {
      const a0 = Math.PI + (i - 1.5) * Math.PI * 2 / sides, a1 = a0 + Math.PI * 2 / sides, m = (a0 + a1) / 2;
      const u0 = i < 3 ? i / 3 : .02, u1 = i < 3 ? (i + 1) / 3 : .08, v0 = i < 3 ? 0 : .4, v1 = i < 3 ? 1 : .5;
      b.print = [print[0] + (print[2] - print[0]) * u0, print[1] + (print[3] - print[1]) * v0, print[0] + (print[2] - print[0]) * u1, print[1] + (print[3] - print[1]) * v1];
      b.colour.setRGB(own(), 4, 0);
      b.face('neon', [[px + Math.sin(a0) * radius, y0, z + Math.cos(a0) * radius], [px + Math.sin(a1) * radius, y0, z + Math.cos(a1) * radius],
        [px + Math.sin(a1) * radius, y1, z + Math.cos(a1) * radius], [px + Math.sin(a0) * radius, y1, z + Math.cos(a0) * radius]], [Math.sin(m), 0, Math.cos(m)]);
    }
  }
}
/** A lit standing sign (置き看板) on the pavement at (px, z): a box on its foot, printed on both faces along the street. */
function realStandSign(b: CityMeshBuilder, own: Random, px: number, z: number): void {
  const design = Math.floor(own() * NEON_COUNTS.box), wide = .3, deep = .2;
  b.colour.set('#2a2826'); b.box('metal', px - .16, px + .16, 0, .06, z - .2, z + .2); b.box('metal', px - .02, px + .02, .06, .32, z - .02, z + .02, 'b');
  b.colour.set('#1c1a1c'); b.box('metal', px - wide / 2 - .02, px + wide / 2 + .02, .32, 1.04, z - deep / 2, z + deep / 2, '');
  b.print = neonPrint('box', design); b.colour.setRGB(own(), 4, 0);
  b.side('neon', px - wide / 2 - .025, z - deep / 2, z + deep / 2, .36, 1.0, -1);
  b.side('neon', px + wide / 2 + .025, z - deep / 2, z + deep / 2, .36, 1.0, 1);
  b.front('neon', px - wide / 2, px + wide / 2, .36, 1.0, z - deep / 2 - .005);
}
/** A sake brewery's cedar ball (杉玉) under the eaves at (px, y), z out from the wall: green in its first months, then brown. */
function realSugidama(b: CityMeshBuilder, own: Random, px: number, y: number, z: number): void {
  b.colour.set('#2a2622'); b.box('metal', px - .015, px + .015, y - .12, y, z - .015, z + .015, 'b');
  b.colour.set(own() < .3 ? '#4f6b34' : '#7a6236');
  for (const [lift, r, t] of [[.12, .17, .07], [.19, .27, .08], [.27, .32, .1], [.37, .32, .1], [.47, .27, .08], [.55, .17, .07]] as const)
    b.cylinder('ground', px, y - lift - t, z, r, t, 8);
}

/**
 * Round 27 (fifth pass), the real picture: the start's glass blocks' signs where the grid's camera sees them. A sleeve on
 * every pier and at both corners, from 3.5 m to about 9 m (down among the street trees, not over their crowns), a lightbox
 * stacked with tenants' names or a tall vertical neon burning steady, so they recede in a row down both sides as the
 * mock-up's street; and a lit fascia board over each of the boutique's bays (the shops' bays have their name boards).
 */
function realHeroSigns(x: Context, own: Random, h: number, reach: number): void {
  const { b, lot, toward } = x, w = lot.width, bays = Math.max(3, Math.round(w / 4.8)), top = Math.min(9, h - .7);
  if (tokyoShop(x) && x.road) {
    clubBoard(b, lot);
    kandaLights(b, lot, x.road);
  }
  // The target's hotel sign on the third pier from the far end, over that pier's sleeve: high on the right of the grid's
  // view (the camera stands about the block's near end), over the street trees' crowns.
  if (lot.realSign === 'hotel') realHotelSign(x, h, -w / 2 + w * (toward > 0 ? 3 : bays - 3) / bays, 9.6);
  for (let i = 0; i <= bays; i++) {
    const px = i === 0 ? -w / 2 + .45 : i === bays ? w / 2 - .45 : -w / 2 + w * i / bays;
    const y0 = 3.5 + own() * .6, y1 = top - own() * 1.2, length = y1 - y0;
    if (length < 2.5) continue;
    if (own() < .55) verticalSign({ ...x, random: own }, px, y0, y1, Math.min(.95, reach / 1.35), Math.min(4, Math.max(2, Math.floor(length / 1.4))));
    else realNeonSleeve(b, own, px, y0, Math.min(length, 4 * (reach - .3)), Math.min(1.5, reach - .3), lot.district, true);
  }
  if (lot.style === 'glass-boutique' && x.detail === 2) {
    // (glassOffice's boutique: a 5.4 m street floor under a 1.1 m fascia.)
    const ground = 5.4, fascia = ground - 1.1;
    for (let i = 0; i < bays; i++) {
      const g0 = -w / 2 + w * i / bays + .35, g1 = -w / 2 + w * (i + 1) / bays - .35;
      b.print = signPrint('fascia', pickSign(b.signs, 'fascia', own)); b.colour.set('#ffffff');
      b.front('sign', g0, g1, fascia + .1, ground - .1, -.07);
    }
  }
}
/**
 * Round 27 (fifth pass), the real picture: the owner's target's pink hotel sign (PeriodLot.realSign 'hotel'): a projecting
 * magenta lightbox high on the frontage (at px, from `lowest` up; the corner toward the start, 8 m up, unless given), both
 * faces printed ホテル 湯の花, ♨ 天然温泉, on its steel box and brackets, as far out as the pavement allows short of the kerb.
 */
function realHotelSign(x: Context, h: number, px = x.toward * (x.lot.width / 2 - .5), lowest = 8): void {
  const { b, lot } = x, out = Math.max(1.6, Math.min(3.2, lot.clearance - .6)), tall = out / 2;
  const y0 = Math.min(h - tall - .8, lowest), z0 = -.25, z1 = z0 - out;
  if (y0 < 4.5) return;
  b.colour.set('#1c1a1e');
  b.box('metal', px - .14, px + .14, y0 - .1, y0 + tall + .1, z1 - .06, z0, 'b');
  for (const y of [y0 + .2, y0 + tall - .2]) b.box('metal', px - .04, px + .04, y - .04, y + .04, z0, 0, 'b');
  b.print = signPrint('board', signIndex('board', 'ホテル 湯の花')); b.colour.setRGB(...REAL_PINK_SIGN);
  b.side('sign', px - .15, z1, z0, y0, y0 + tall, -1);
  b.side('sign', px + .15, z1, z0, y0, y0 + tall, 1);
}
/**
 * Round 27 (fifth pass), the real picture: a big rooftop board (屋上広告, PeriodLot.realSign 'roof-board') standing across
 * the roof at the corner toward the start, facing the approaching drivers (in view from the grid down the straight), on
 * steel legs before its frame, ringed with chasing bulbs.
 */
function realRoofBoard(x: Context, h: number): void {
  // (From its front edge back: the frontage nearer the start hides the rest from the grid.)
  // (Over the tallest roof its builder draws: a zakkyo's floors are up to 3.35 m on a 4 m street floor, realFrontHeight's
  // 2.85 m under them; the legs from realFrontHeight's roof up, inside the building where it stands taller.)
  const { b, lot, toward } = x, width = Math.min(9, lot.depth * .7), tall = width / 2;
  const y0 = Math.max(h, 4 + 3.35 * (Math.max(3, lot.storeys) - 1)) + 1.6, y1 = y0 + tall;
  const px = toward * (lot.width / 2 - 1.2), z0 = .4, z1 = z0 + width, back = px - toward * .3;
  b.colour.set('#2a282c');
  b.box('metal', Math.min(px, back), Math.max(px, back), y0 - .12, y1 + .12, z0 - .12, z1 + .12, 'b');
  for (const z of [z0 + .5, (z0 + z1) / 2, z1 - .5]) b.box('metal', back - .09, back + .09, h - .5, y0, z - .09, z + .09, 'b');
  b.box('metal', Math.min(px, back) - .4 * toward, Math.max(px, back) + .4 * toward, y0 - .3, y0 - .18, z0, z1, '');
  b.print = signPrint('board', signIndex('board', '旭光石油')); b.colour.set('#ffffff');
  b.side('sign', px + toward * .02, z0, z1, y0, y1, toward);
  b.colour.set('#ffd9a0');
  // (Bulbs 16 cm, half a metre apart: they read as a chasing rim from the grid, 60 m off.)
  const along = Math.round(width / .5), up = Math.round(tall / .5), bx = px + toward * .1;
  let k = 0;
  const bulb = (pz: number, py: number) => { b.animation = [(k++ % 3) / 3, 1]; b.box('lamp', bx - .08, bx + .08, py - .08, py + .08, pz - .08, pz + .08, 'b'); };
  for (let i = 0; i <= along; i++) { const pz = z0 + width * i / along; bulb(pz, y0 - .16); bulb(pz, y1 + .16); }
  for (let i = 1; i < up; i++) { const py = y0 + tall * i / up; bulb(z0 - .16, py); bulb(z1 + .16, py); }
  b.animation = [0, 0];
}

/** Round 27 (fourth pass), the real picture: a lot's signs, by its district's density (the old towns' own streets in their
 * own register: lanterns, boards, cedar balls, printed noren). */
function realStreetSigns(x: Context): void {
  const { b, lot, toward } = x;
  if (!realSignage() || lot.row > 2) return;
  const own = seeded(hashInts(lot.seed, 27, 401)), density = (SIGN_DENSITY[lot.district] ?? 0) * (b.signs ? .55 : 1) * Math.min(2, realCity.signage);
  if (density <= 0) return;
  const paint = b.paint; b.paint = null;
  const w = lot.width, h = realFrontHeight(lot), reach = Math.min(1.3, lot.clearance - .5);
  if (TRADITIONAL.has(lot.typology)) {
    // The old towns: a pair of red lanterns at a few eateries' doors, a cedar ball at a few brewers'.
    if (x.detail === 2 && own() < .3 * density && w > 4) lanterns({ ...x, extra: own }, (own() - .5) * (w - 2.4), 2.45, .75, ['やきとり', '酒', 'おでん', '居酒屋'][Math.floor(own() * 4)]);
    if (lot.typology === 'machiya' && own() < .18 && reach > .9) realSugidama(b, own, -toward * (w / 2 - .7), 2.75, -.5);
    b.paint = paint; return;
  }
  if (!SIGNED.has(lot.typology) || reach < .6 || w < 4) { b.paint = paint; return; }
  // (Fifth pass: the planned street's own signs, PeriodStreetPlan.realSigns.)
  if (lot.realSign === 'hotel' && !lot.style) realHotelSign(x, h);
  if (lot.realSign === 'roof-board' && x.detail) realRoofBoard(x, h);
  // (The start's two glass blocks three times as thick as Kanda's frontage, the target's and the mock-up's street.)
  const scale = lot.style ? 3 : 1;
  // Sleeve signs (袖看板) at mixed heights, clear of both corners (the builders' own signs) and of each other:
  // lightboxes printed with tenants' names, tall vertical neon spelling a trade, neon blades. (Fifth pass: the start's glass
  // blocks hang theirs pier by pier, realHeroSigns; Kanda's shops and the town's one more at the corner away from the
  // start, over the shop's box sign, on a stream of its own.)
  if (lot.style && b.signs !== SIGN_REGIONS.kyoto) realHeroSigns(x, own, h, reach);
  if (tokyoShop(x)) tokyoDirectory(b, lot, h);
  const corner = !lot.style && density >= .75 && h >= 8 && seeded(hashInts(lot.seed, 27, 433))() < .7 ? 1 : 0;
  const n = h < 5.6 || lot.style ? 0 : Math.min(Math.floor(w / 3), Math.floor(density * scale * (1.2 + own() * 2.3))), slots: number[] = corner ? [-toward * (w / 2 - .45)] : [];
  for (let tries = 0; slots.length < n + corner && tries < 14; tries++) {
    const px = (own() - .5) * (w - 1.6);
    if (Math.abs(px - toward * (w / 2 - .5)) < 1.4 || Math.abs(px + toward * (w / 2 - .4)) < 1.1 || slots.some(other => Math.abs(other - px) < 2.3)) continue;
    slots.push(px);
  }
  for (const px of slots) {
    // (The old towns' own streets mostly hang boards lit from within; a tall neon here and there.)
    const kind = own() * (b.signs ? .55 : 1), y0 = 3 + own() * Math.max(0, Math.min(3, h - 9)), length = Math.min(h - .7 - y0, 2.2 + own() * 4.8);
    if (length < 1.6 || (x.cinema && Math.abs(px) < 10.1)) continue;
    // Upstairs tenants mount their brackets above the canvas and its frame.
    // Keep the original panel count and draws, even on a short second floor.
    const base = x.awningTop === undefined ? y0 : Math.max(y0, Math.min(h - 1.84, x.awningTop + .51));
    const span = Math.min(length, h - .24 - base);
    if (kind < .42) verticalSign({ ...x, random: own }, px, base, base + span, Math.min(.95, reach / 1.35), length > 3.6 ? Math.min(4, Math.floor(length / 1.5)) : 1);
    else realNeonSleeve(b, own, px, base, kind < .8 ? Math.min(span, 4 * (reach - .3)) : 0, Math.min(1.5, reach - .3), lot.district);
  }
  // A rooftop neon on its stand, chasing bulbs on its catwalk: the start's shop block, a few flats and shop-houses (none
  // where the street kit's sign frame stands).
  const framed = seeded(hashInts(lot.seed, 27, 331))() < .35;
  if (!framed && x.detail && (lot.style === 'glass-shops' || (h >= 10 && ROOF_NEON.has(lot.typology) && own() < .25 * density)))
    rooftopNeon(b, w, lot.depth, h + (lot.style ? 0 : .3), neonFor(lot.district, own), own, toward);
  if (x.detail === 2) {
    // Lantern strings under the eaves of the eating streets' shops, lit standing signs on the pavement.
    if (EATING.has(lot.district) && (lot.typology === 'shophouse' || lot.typology === 'zakkyo') && own() < .3 * density) {
      // Bring the wire out past the valance on two short steel arms. Keep
      // its original span so the number of lamps and random draws agree.
      const rail = x.awningRail;
      const z = rail ? rail.z - .182 : -.34;
      if (rail) {
        b.colour.set('#1c1a1c');
        for (const px of [rail.x0 + .25, rail.x1 - .25])
          b.box('metal', px - .016, px + .016, rail.y - .017, rail.y + .017, z, rail.z + .035);
      }
      realLanternString(b, own, -w / 2 + .5, w / 2 - .5, rail?.y ?? 2.95, z,
        x.tile < 0 ? undefined : SHOP_TILES[x.tile]!.id === 'soba' ? 'soba' : SHOP_TILES[x.tile]!.lantern);
    }
    if (own() < .5 * density * scale && lot.clearance >= 2.2) {
      const px = (own() - .5) * (w - 1.6), taken = x.pavement;
      if (!taken || px < taken[0] - .4 || px > taken[1] + .4) realStandSign(b, own, px, -Math.min(1.1, lot.clearance - 1));
    }
  }
  b.paint = paint;
}

const MOPEDS = ['#c8302a', '#e8e2d2', '#2f5f9a', '#d8a838', '#3a6a4a'];
/** A 50 cc moped (原付) parked along the facade at px, its wheels in the plane z. */
function realMoped(b: CityMeshBuilder, own: Random, px: number, z: number): void {
  const r = .2, hub = .22, back = px - .5, front = px + .48;
  b.colour.set('#1a1a1e');
  for (const cx of [back, front]) for (let i = 0; i < 8; i++) {
    const a0 = i / 8 * Math.PI * 2, a1 = (i + 1) / 8 * Math.PI * 2;
    for (const dz of [-.05, .05]) b.face('metal', [[cx + Math.cos(a0) * r, hub + Math.sin(a0) * r, z + dz], [cx + Math.cos(a1) * r, hub + Math.sin(a1) * r, z + dz], [cx, hub, z + dz]], [0, 0, Math.sign(dz)]);
  }
  b.colour.set(MOPEDS[Math.floor(own() * MOPEDS.length)]!);
  b.box('metal', back - .12, back + .42, .3, .62, z - .17, z + .17, 'b');
  b.box('metal', front - .16, front - .02, .2, .9, z - .12, z + .12, 'b');
  b.colour.set('#2a2a2e'); b.box('metal', back - .02, back + .4, .62, .7, z - .14, z + .14, 'b');
  b.box('metal', front - .12, front - .06, .9, .96, z - .3, z + .3, 'b');
  b.colour.set('#9a9c9e'); b.box('metal', front - .1, front + .12, .98, 1.08, z - .1, z + .1, 'b');
}
/** Round 27 (fourth pass), the real picture: a shop front's clutter (bicycles, mopeds, beer cases, crates, potted plants),
 * a flank's gas meters and pipes, and a closing shop's roller shutter half down; all on the lot's own stream. */
function realStreetClutter(x: Context): void {
  const { b, lot, toward } = x;
  if (!realClutter() || x.detail !== 2 || lot.clearance < 2) return;
  if (!SIGNED.has(lot.typology) && !TRADITIONAL.has(lot.typology) && lot.typology !== 'house') return;
  const own = seeded(hashInts(lot.seed, 27, 409)), w = lot.width, paint = b.paint; b.paint = null;
  const taken = x.pavement, used: number[] = [];
  const free = (px: number, half: number) => !b.frontage?.obstructed(px, -.46, half) &&
    Math.abs(px) < w / 2 - half - .1 && !(taken && px + half > taken[0] - .2 && px - half < taken[1] + .2) && used.every(u => Math.abs(u - px) > half + .9);
  for (let i = 0, n = 1 + Math.floor(own() * (lot.district === 'kanda' ? 4 : 3)); i < n; i++) {
    const roll = own(), px = (own() - .5) * (w - 1.2);
    if (roll < .34) { if (!free(px, .86)) continue; used.push(px); bicycle(b, px, -.42 - own() * .25, colour(own, ['#c8c8cc', '#a8323a', '#2f4f8a', '#2a2a2e', '#d8c070'])); }
    else if (roll < .46) { if (!free(px, .72)) continue; used.push(px); realMoped(b, own, px, -.55); }
    else if (roll < .62) {
      if (!free(px, .3)) continue; used.push(px);
      const tint = colour(own, ['#e8b830', '#c03028', '#d86828', '#3a6a3a']), stack = 2 + Math.floor(own() * 3);
      if (b.frontage?.cases(px, -.45, tint, stack)) continue;
      for (let k = 0; k < stack; k++) {
        b.colour.copy(tint).multiplyScalar(1 - k * .04); b.box('metal', px - .23, px + .23, k * .29, k * .29 + .28, -.62, -.28, k ? 'b' : '');
        b.colour.copy(tint).multiplyScalar(.45); b.front('metal', px - .17, px + .17, k * .29 + .07, k * .29 + .2, -.625);
      }
    } else if (roll < .8) {
      if (!free(px, .5)) continue; used.push(px);
      for (const dx of [-.32, .32]) {
        const clay = own(), leaves = own(), height = .62 + own() * .35;
        if (b.frontage?.shrub(px + dx, 0, -.4, height, Math.round(clay * 97))) continue;
        b.colour.set(clay < .5 ? '#8a4a32' : '#6a6a66'); b.cylinder('metal', px + dx, 0, -.4, .16, .32, 8);
        b.colour.set(leaves < .5 ? '#3a5a2e' : '#2e4a28'); b.box('ground', px + dx - .2, px + dx + .2, .32, height, -.58, -.22);
      }
    } else if (roll < .9) {
      if (!free(px, .35)) continue; used.push(px);
      b.colour.set('#8a6a44'); b.box('metal', px - .3, px + .3, 0, .38, -.66, -.22); b.box('metal', px - .25, px + .2, .38, .72, -.6, -.26);
    }
  }
  // A flank's gas meters, their pipes, and the stain the pipes' drips leave on the wall below them.
  const s: -1 | 1 = toward > 0 ? -1 : 1;
  if (own() < .55 && lot.depth > 4 && (lot.realFlankGap?.[s < 0 ? 0 : 1] ?? .2) >= .2) {
    const z0 = .7 + own() * Math.min(3, lot.depth - 3);
    if (lot.typology !== 'parking') meterBoard(b, lot, s, z0);
  }
  // A closing shop: its roller shutter (シャッター) part way down from its box over the opening.
  for (const opening of x.openings) {
    if (own() >= .28 || opening.x1 - opening.x0 < 1.6) continue;
    const drop = opening.top * (.25 + own() * .4);
    // Keep the draw above so later openings keep their shutters. A fitted shop
    // has its own head rail and stock that projects past the old curtain.
    if (opening.fitted) continue;
    rollerDoor(b, opening, drop, hashInts(lot.seed, 516, Math.round(opening.x0 * 100)));
  }
  b.paint = paint;
}

/** Round 27 (third pass), the real picture: a town house's period signs: a lit box sign (行灯) by the door and a board
 * standing on the pent roof (屋根看板), from the street's own fascia names. */
function realTownSigns(x: Context, w: number, ground: number): void {
  if (!realStreetKit() || !x.detail) return;
  const own = seeded(hashInts(x.lot.seed, 27, 353)), { b, toward } = x;
  if (own() < .55) boxSign({ ...x, extra: own }, toward * (w / 2 - .45), ground - 1.6);
  if (own() < .5 && w > 4) {
    const bw = Math.min(w * .55, 2.6), y0 = ground + .02, y1 = ground + .52, z = -.56;
    b.colour.set('#3a2a1e'); b.box('metal', -bw / 2 - .06, bw / 2 + .06, y0 - .05, y1 + .05, z, z + .08, 'k');
    b.print = signPrint('fascia', pickSign(b.signs, 'fascia', own)); b.colour.set('#ffffff');
    b.front('sign', -bw / 2, bw / 2, y0, y1, z - .01);
  }
}
/**
 * Round 27 (second pass), the real picture: a flank window's sill, a hand's breadth out from the wall under it (its shadow
 * line by day), on the frontage's and the second row's flanks (realCity.reveals; build time). `px` is the flank's plane.
 */
function flankSill(x: Context, f: Facade, px: number, z0: number, z1: number, y: number, top?: number): void {
  if (!x.detail || !realFlush()) return;
  const out = Math.sign(px) * .09;
  x.b.colour.copy(f.trim);
  x.b.box('wall', Math.min(px, px + out), Math.max(px, px + out), y - .07, y, z0 - .06, z1 + .06, px > 0 ? 'l' : 'r');
  if (top !== undefined && px * x.toward > 0 && realWallKit())
    x.b.kit(() => flankFittings(x, px, z0, z1, y, top));
}

/** The end walls that face the driver. A dark sliding sash divides the sunlit glass. A folded metal
 * rain hood casts a real shadow, and selected flats carry a condenser under the sill nearest the street.
 * All fittings join the chunk's metal mesh. The fixtures use no draws from the lot's layout streams. */
function flankFittings(x: Context, px: number, z0: number, z1: number, y: number, top: number): void {
  const { b, lot, toward: s } = x, gap = lot.realFlankGap?.[s < 0 ? 0 : 1] ?? 0;
  if (gap < .2) return;
  const middle = (z0 + z1) * .5, face = px + s * .055;
  b.colour.set('#39363b');
  for (const z of [z0, middle, z1]) b.side('metal', face, z - .034, z + .034, y, top, s);
  b.side('metal', face, z0, z1, y, y + .055, s);
  b.side('metal', face, z0, z1, top - .055, top, s);
  if (gap < .5 || y > 16 || (x.stair && z1 + .1 > x.stair[0] && z0 - .1 < x.stair[1])) return;
  const box = (depth: number, a: number, c: number, low: number, high: number) =>
    b.box('metal', Math.min(px, px + s * depth), Math.max(px, px + s * depth), low, high, a, c, s > 0 ? 'l' : 'r');
  if (lot.typology !== 'office' && lot.seed % 3 !== 0) {
    b.colour.set(lot.seed % 2 ? '#51555a' : '#714738');
    box(.28, z0 - .1, z1 + .1, top + .045, top + .12);
  }
  // Only the first column, above the shop signs.
  if (middle > 4 || y < 4 || (hashInts(lot.seed, Math.round(y * 10), 821) >>> 0) % 3 === 0) return;
  b.frontage?.condenser(px, y - .74, middle, s);
  b.colour.set('#c8c4b7');
  box(.31, middle - .44, middle + .44, y - .74, y - .18);
  box(.1, middle + .44, middle + .51, y - .58, y - .08);
  b.colour.set('#383937');
  b.side('metal', px + s * .32, middle - .36, middle + .12, y - .68, y - .24, s);
  b.colour.set('#9c998a');
  for (let i = 1; i < 4; i++) {
    const h = y - .68 + .11 * i;
    b.side('metal', px + s * .33, middle - .36, middle + .12, h, h + .025, s);
  }
}
const evenColumns = (x0: number, x1: number, count: number, width: number) =>
  Array.from({ length: count }, (_, i) => [x0 + (x1 - x0) * (i + .5) / count, width] as const);
const levels = (ground: number, storey: number, storeys: number) => Array.from({ length: storeys + 1 }, (_, i) => i === 0 ? 0 : ground + (i - 1) * storey);

/** Side, back and roof faces of the main volume; small flush windows on long flanks. */
function shell(x: Context, f: Facade, w: number, d: number, h: number, roof = true, flankWindows = true): void {
  const { b, random, detail, toward } = x;
  const square = isRealPicture() && overlooksYumoto(x.lot);
  b.colour.copy(f.flank);
  if (!square) b.side('wall', -w / 2, 0, d, 0, h, -1);
  b.side('wall', w / 2, 0, d, 0, h, 1);
  b.colour.copy(shade(f.flank, .92)); b.front('wall', -w / 2, w / 2, 0, h, d, 1);
  if (roof) { b.colour.set('#77736c'); b.flat('wall', -w / 2, w / 2, 0, d, h); }
  // A rain downpipe down one front corner from the gutter, as every cutscene facade has (refine round 4), with its
  // brackets; on the frontage, chosen by the lot (no draw from its streams).
  if (detail === 2 && h > 4 && x.lot.seed % 5 < 3) {
    const px = (x.lot.seed % 2 ? 1 : -1) * (w / 2 - .12);
    b.colour.set(x.lot.seed % 7 < 3 ? '#4a4c4e' : '#8a8478');
    b.box('metal', px - .045, px + .045, .1, h - .1, -.14, -.05, 'b');
    b.box('metal', px - .045, px + .045, h - .25, h - .1, -.14, 0, 'b');
    for (let y = 1.6; y < h - .5; y += 2.4) b.box('metal', px - .07, px + .07, y, y + .05, -.16, 0, 'b');
    if (realClutter() && x.lot.clearance >= 2)
      b.kit(() => downpipeDrain(b, px, x.lot.rise, x.lot.seed));
  }
  if (square) {
    yumotoGallery(b, x.lot, h, x.fixtures);
    return;
  }
  if (detail === 2) tinSigns(x, w, d, h);
  if (detail === 2 && shopArt.value > 0) flankReturn(x, w, d, h);
  x.b.kit(() => realFireStair(x, w, d, h));
  if (!flankWindows || h < 7) return;
  // A low block's flanks take a grid of their own, floor by floor (lowFlankGrid), in place of the stair and toilet windows.
  const low = h < 10 && LOW_FLANK_GRID.has(x.lot.typology);
  if (detail === 0) { flankGrid(x, f, w, d, h, null, 1); if (low) lowFlankGrid(x, f, w, d, h, 1); return; }
  let advertised: FlankBoard | null = null;
  if (h > 11 && d > 9 && random() < .3) {
    // A painted advertisement on the flank that faces oncoming traffic.
    const aw = Math.min(d * .75, 11), ah = aw / (x.lot.warehouseFlankName ? 4 : 2);
    const y = h - ah - 1 - random() * Math.max(0, h - ah - 6);
    const board = wallAdvert(x.lot, pickSign(x.b.signs, 'board', random));
    b.print = x.lot.warehouseFlankName ? signPrint('fascia', signIndex('fascia', '三栄倉庫')) : signPrint('board', board);
    b.colour.copy(ENAMEL_SIGN);
    if (isRealPicture()) b.colour.setRGB(...REAL_FLOODLIT_SIGN); // Real picture: lit by its own floodlights.
    b.side('sign', toward * (w / 2 + .03), d / 2 - aw / 2, d / 2 + aw / 2, y, y + ah, toward);
    advertised = { side: toward, z0: d / 2 - aw / 2, z1: d / 2 + aw / 2, y0: y, y1: y + ah };
    if (isRealPicture()) {
      const { z0, z1, y0, y1 } = advertised, gap = x.lot.realFlankGap?.[toward < 0 ? 0 : 1];
      realFloodlights(b, toward * (w / 2 + .03), z0, z1, y1, ah, toward, gap);
      if (realSignage()) b.kit(() => boardTrim(b, toward * w / 2, z0, z1, y0, y1, gap, x.stair));
    }
  }
  // Japanese flanks are mostly blank; a few stair and toilet windows. A low block draws its own grid instead: these keep
  // their draws, so the rest of the building is unchanged.
  for (const s of [-1, 1] as const) {
    const count = Math.floor(random() * 3);
    for (let i = 0; i < count; i++) {
      const z = d * (.2 + random() * .6), y = 3 + random() * (h - 5), seed = random();
      if (low) continue;
      b.window = [seed, f.kind]; b.colour.copy(f.glass);
      b.flush = realFlush(); b.side('glass', s * (w / 2 + .02), z - .4, z + .4, y, y + 1.1, s); b.flush = false;
      flankSill(x, f, s * w / 2, z - .4, z + .4, y);
    }
  }
  flankGrid(x, f, w, d, h, advertised, detail === 1 ? 1 : .7);
  if (low) lowFlankGrid(x, f, w, d, h, 1);
}

/** Blocks of rooms whose low flanks carry windows (lowFlankGrid): apartment blocks, tenant buildings and offices. */
const LOW_FLANK_GRID: ReadonlySet<PeriodTypology> = new Set(['mansion', 'zakkyo', 'office']);
/**
 * A low block's flanks (two or three storeys, under the 10 m where flankGrid's rows begin: most of a town's blocks):
 * windows floor by floor above the ground floor, aligned to its storeys, about 1.3 m wide every 3 m along the flank,
 * `keep` of them (all: dropped at random, a flank read as a gap-toothed wall). Blank but for a stray stair window, a
 * three-storey apartment block's end wall stood as a cream slab
 * half the height of the frame at Sanjō, where its true-light repaint lights two rows of rooms on it (finish pass,
 * round sixteen). Corner flats have windows on their end walls. From a stream of the lot's own, so the building and its
 * street life are unchanged.
 */
function lowFlankGrid(x: Context, f: Facade, w: number, d: number, h: number, keep: number): void {
  const { b, lot } = x, storeys = Math.max(1, lot.storeys), floor = h / storeys, columns = Math.floor((d - 1.6) / 3);
  if (h < 6 || storeys < 2 || columns < 1) return;
  const draw = seeded(hashInts(lot.seed, 1986, 983)), shared = f.kind === WINDOW_KIND.office ? .78 : .3, late = lateRoomsOf(x, f);
  for (const s of [-1, 1] as const) for (let k = 1; k < storeys; k++) {
    const y = k * floor + Math.min(.9, floor * .3), top = Math.min(y + 1.4, (k + 1) * floor - .45, h - .45);
    const floorSeed = draw(), office = f.kind === WINDOW_KIND.office;
    const suites = windowSuites.value > 0 ? suiteRuns(lot.seed, 403 + s, k, columns, office) : null;
    for (let i = 0; i < columns; i++) {
      const z = .8 + (d - 1.6) * (i + .5) / columns, own = draw();
      const seed = suites ? suiteSeed(lot.seed, 403 + s, k, suites[i]!, floorSeed, own, office) : floorSeed * shared + own * (1 - shared);
      if ((keep < 1 && draw() > keep) || top - y < .9) continue;
      b.window = [late >= 0 ? lateRoomSeed(seed, lateRoomRank(lot.seed, 403 + s, lateFloorKey(y, top), i, columns), late) : seed, f.kind];
      b.colour.copy(f.glass);
      b.flush = realFlush(); b.side('glass', s * (w / 2 + .035), z - .65, z + .65, y, top, s); b.flush = false;
      flankSill(x, f, s * w / 2, z - .65, z + .65, y, top);
    }
  }
}

/** Book some of the existing painted walls for the race. Keep the billboard's
 * original draw so the windows, service stairs and roof stay put. Only the
 * warehouses get the shipping company's copy from this sponsorship. */
function wallAdvert(lot: PeriodLot, drawn: number): number {
  if (!raceSign()) return drawn;
  const slot = hashInts(lot.seed, 1986, 810);
  if (lot.row !== 1 || slot % 100 >= 46 || SORA_BOARDS.includes(drawn)) return drawn;
  return lot.typology === 'warehouse' ? signIndex('board', '海運 KAIUN')
    : SORA_BOARDS[slot & 1]!;
}
/**
 * Real picture: the floodlights over a painted flank board (real/city.ts REAL_FLOODLIGHTS, whose light the board's shader
 * draws): steel arms out from the wall over its top edge, a lamp head on each. No draws of the lot's streams.
 */
function realFloodlights(b: CityMeshBuilder, face: number, z0: number, z1: number, top: number, height: number, toward: -1 | 1, room = Infinity): void {
  // (Round 27, fourth pass: their arms stop short of the next lot (PeriodLot.realFlankGap); none with under half a metre.)
  if (room < .5) return;
  const keep = b.colour.clone(), n = Math.round((z1 - z0) / height) * REAL_FLOODLIGHTS.perHeight;
  const out = toward * Math.min(REAL_FLOODLIGHTS.out * height, room - .2), y = top + REAL_FLOODLIGHTS.lift * height;
  for (let i = 0; i < n; i++) {
    const z = z0 + (z1 - z0) * (i + .5) / n;
    b.colour.set('#2c2c30');
    b.box('metal', Math.min(face, face + out), Math.max(face, face + out), y + .06, y + .1, z - .025, z + .025, 'b');
    b.box('metal', Math.min(face, face + out * .3), Math.max(face, face + out * .3), top - .05, y + .1, z - .02, z + .02, 'b');
    b.colour.set('#ffd9a0');
    b.box('lamp', face + out - .11, face + out + .11, y - .08, y + .06, z - .13, z + .13, 't'); // its lens faces down
  }
  b.colour.copy(keep);
}
/** The vertex colour that marks a sign face as enamel or paint on a wall, not a lit box (materials.ts: it keeps little light of its own). */
const ENAMEL_SIGN = new THREE.Color(0, 0, 1);
/** Enamel strips on low buildings and sheds, with a larger board on deeper flanks. */
function tinSigns(x: Context, w: number, d: number, h: number): void {
  const { b, lot, toward } = x;
  // Round 22: where the flank becomes a painted side wall (flankWall, under the same conditions), the strips are the
  // painting's own; their draws are still taken, so the board above them is where it was.
  const painted = art22() && SIDE_WALLS.has(lot.typology) && Math.min(d - .6, 10.4) - .4 >= 3.4;
  if (h < 3.4 || h > 10.5 || d < 5) return;
  const pick = seeded(hashInts(lot.seed, 1986, 733)), face = toward * (w / 2 + .035);
  if (pick() < .42) return;
  const hang = (left: number, right: number, bottom: number, top: number) => {
    b.side('sign', face, left, right, bottom, top, toward);
    if (lot.typology === 'house' && realStreetKit()) (x.houseSigns ??= []).push([left, right, bottom, top]);
  };
  const strips = 1 + Math.floor(pick() * 2.4);
  let z = .9 + pick() * 1.2;
  for (let i = 0; i < strips && z + .5 < d - .6; i++) {
    const tall = 1.5 + pick() * .3, y = 1.25 + pick() * .5;
    b.print = signPrint('vertical', pickSign(b.signs, 'vertical', pick)); b.colour.copy(ENAMEL_SIGN);
    if (!painted) hang(z, z + tall / 4, y, y + tall);
    z += tall / 4 + .25 + pick() * .9;
  }
  if (d > 7.5 && h > 5 && pick() < .5) {
    const wide = 2 + pick() * .8, y = Math.min(h - wide / 2 - .5, 3.3 + pick() * .8), from = Math.min(d - wide - .6, z + .4 + pick() * 1.5);
    if (from > z) {
      const board = pick() < .34 ? SORA_BOARDS[Math.floor(pick() * SORA_BOARDS.length)]! : pickSign(b.signs, 'board', pick);
      b.print = signPrint('board', wallAdvert(lot, board)); b.colour.copy(ENAMEL_SIGN);
      hang(from, from + wide, y, y + wide / 2);
    }
  }
}

/** A painted advertisement on a flank (shell): its side (-1 or 1) and its rectangle along the flank (z) and up it (y). */
interface FlankBoard { readonly side: -1 | 1; readonly z0: number; readonly z1: number; readonly y0: number; readonly y1: number }
/**
 * Down a straight street the flanks that rise above their neighbours are what the camera sees of the far city.
 * Blank, they read as dark slabs where the user's rain-night concept paints layers of lit windows, so they carry
 * windows floor by floor, lit at night like the fronts (offices whole floors at a time): every grid position on the
 * back rows, `keep` of them on the frontage, whose flanks stay mostly blank. Their own stream (extra), so the building
 * is unchanged.
 * `board`: an advertisement painted on one flank. That flank carried no windows at all, so where a curving road turned
 * it to the camera it stood as a dark wall two thirds of the frame high under its board (Kanda at night; finish pass,
 * round fourteen). It takes its windows now around the board, from a stream of the lot's own, so the street life drawn
 * after it from `extra` is unchanged.
 */
function flankGrid(x: Context, f: Facade, w: number, d: number, h: number, board: FlankBoard | null, keep: number): void {
  const { b, extra } = x, columns = Math.floor((d - 1.6) / 3.4), shared = f.kind === WINDOW_KIND.office ? .78 : .3, late = lateRoomsOf(x, f);
  if (h < 10 || columns < 1) return;
  for (const s of [-1, 1] as const) {
    const own = s === board?.side, draw = own ? seeded(hashInts(x.lot.seed, 1986, 977)) : extra;
    // The street-facing tier in Kannai has wide office windows in place
    // of the small service windows. Keep the piers between them clear.
    const exposed = late >= 0 && !own && s === x.toward && x.lot.character === 'kannai'
      && (x.lot.realFlankGap?.[s < 0 ? 0 : 1] ?? 0) > 1.1;
    const wide = exposed && x.lot.row === 1;
    const half = wide ? Math.min(1.36, (d - 1.6) / columns * .365) : .7;
    const height = wide ? 2.12 : 1.4;
    const waterfront = exposed && x.lot.p >= 300 && x.lot.p < 340;
    if (waterfront) b.kit(() => kannaiEnd(b, x.lot, h, columns));
    for (let y = 3.2, floor = 0; y + 1.4 < h - 1; y += 3.2, floor++) {
      const floorSeed = draw(), office = f.kind === WINDOW_KIND.office;
      const suites = windowSuites.value > 0 ? suiteRuns(x.lot.seed, 407 + s, floor, columns, office) : null;
      for (let i = 0; i < columns; i++) {
        const z = .8 + (d - 1.6) * (i + .5) / columns, mine = draw();
        const seed = suites ? suiteSeed(x.lot.seed, 407 + s, floor, suites[i]!, floorSeed, mine, office) : floorSeed * shared + mine * (1 - shared);
        if (keep < 1 && draw() > keep) continue;
        if (own && z + .7 > board!.z0 - .4 && z - .7 < board!.z1 + .4 && y + 1.4 > board!.y0 - .5 && y < board!.y1 + .5) continue;
        b.window = [late >= 0 ? lateRoomSeed(seed, lateRoomRank(x.lot.seed, 407 + s, lateFloorKey(y, y + 1.4), i, columns), late) : seed, f.kind];
        b.colour.copy(f.glass);
        b.flush = realFlush(); b.side('glass', s * (w / 2 + .035), z - half, z + half, y, y + height, s); b.flush = false;
        flankSill(x, f, s * w / 2, z - half, z + half, y, y + height);
        if (waterfront) b.kit(() => kannaiTransom(b, x.lot, z, y, b.window[0], half, height));
      }
    }
  }
}
function parapet(x: Context, colour: THREE.Color, w: number, d: number, h: number, height = .9, thickness = .2): void {
  const { b } = x;
  b.colour.copy(colour);
  b.box('wall', -w / 2, w / 2, h, h + height, -.04, thickness, 'b');
  b.box('wall', -w / 2, w / 2, h, h + height, d - thickness, d, 'bf');
  b.box('wall', -w / 2, -w / 2 + thickness, h, h + height, thickness, d - thickness, 'bfk');
  b.box('wall', w / 2 - thickness, w / 2, h, h + height, thickness, d - thickness, 'bfk');
  if (ordinaryUpper(x) && (!x.stair || x.stair[1] <= d - 1.29) &&
      (FIRE_STAIRS.has(x.lot.typology) || x.lot.typology === 'warehouse'))
    b.kit(() => concreteEnd(b, x.lot, h, height));
  // Round 26, the real picture: a steel pipe railing over most flat roofs' street edge (realCity.roofRails; the target's
  // roof lines), by the lot's hash.
  if (x.detail && isRealPicture() && realCity.roofRails > 0 && (hashInts(x.lot.seed, 26, 51) >>> 0) % 10 < 6) {
    const top = h + height, posts = Math.max(2, Math.round(w / 1.8));
    b.colour.set('#8e908c');
    b.box('metal', -w / 2 + .08, w / 2 - .08, top + 1.02, top + 1.07, .03, .08, 'b');
    b.box('metal', -w / 2 + .08, w / 2 - .08, top + .52, top + .55, .04, .07, 'b');
    for (let i = 0; i <= posts; i++) { const px = -w / 2 + .1 + (w - .2) * i / posts; b.box('metal', px - .025, px + .025, top, top + 1.02, .03, .08, 'b'); }
  }
}

/** Rooftop plant: elevator room, water tank on its stand, cooling tower, antennas, a billboard. */
function rooftop(x: Context, w: number, d: number, h: number, options: { billboard?: number; tank?: boolean; tower?: boolean } = {}): void {
  const { b, random, detail, toward } = x;
  if (x.lot.typology !== 'ministry' && x.lot.typology !== 'pachinko') roofCraft(x, h);
  if (w > 6 && d > 7) {
    const pw = Math.min(4.2, w * .35), pd = Math.min(4, d * .3), px = (random() - .5) * (w - pw - 1), pz = d * (.45 + random() * .3);
    b.colour.copy(drift(new THREE.Color(colour(random, CONCRETE)), random));
    b.box('wall', px - pw / 2, px + pw / 2, h, h + 2.7, pz - pd / 2, pz + pd / 2);
    b.colour.set('#5a5650'); b.box('metal', px - pw / 2 - .1, px + pw / 2 + .1, h + 2.7, h + 2.85, pz - pd / 2 - .1, pz + pd / 2 + .1, 'b');
    if (ordinaryUpper(x) && FIRE_STAIRS.has(x.lot.typology)) b.kit(() => liftHead(b, x.lot, px, h + 2.85, pz, pw, pd));
  }
  if (options.tank ?? random() < .65) {
    const tx = (random() - .5) * (w - 3), tz = d * (.2 + random() * .5), stand = 1.2 + random() * 2.2;
    b.colour.set('#4a4c50');
    for (const [lx, lz] of [[-.8, -.6], [.8, -.6], [-.8, .6], [.8, .6]] as const) b.box('metal', tx + lx - .06, tx + lx + .06, h, h + stand, tz + lz - .06, tz + lz + .06, 'bt');
    b.box('metal', tx - 1, tx + 1, h + stand, h + stand + .12, tz - .8, tz + .8, 'b');
    if (random() < .5) { b.colour.set(random() < .5 ? '#c9c7bf' : '#9fb3bd'); b.box('metal', tx - .9, tx + .9, h + stand + .12, h + stand + 1.5, tz - .7, tz + .7, 'b'); }
    else { b.colour.set('#b8babc'); b.cylinder('metal', tx, h + stand + .12, tz, .75, 1.6, detail ? 12 : 8); }
  }
  if (options.tower) {
    const cx = (random() - .5) * (w - 6), cz = d * .7;
    if (!ordinaryFront(x) || !b.roofEquipment?.('cooler', x.lot, cx, h, cz, 3.1)) {
      b.colour.set('#8a8e8c'); b.box('metal', cx - 1.8, cx + 1.8, h, h + 2.6, cz - 1.8, cz + 1.8);
      b.colour.set('#3a3c3e'); b.cylinder('metal', cx, h + 2.6, cz, 1.2, .5, 12);
    }
  }
  if (detail) for (let i = 0, n = 1 + Math.floor(random() * 3); i < n; i++) {
    const ax = (random() - .5) * (w - 1), az = d * (.3 + random() * .6), tall = 2 + random() * 2.5;
    b.colour.set('#2e2e32');
    if (!i && ordinaryFront(x) && b.roofEquipment?.('yagi', x.lot, ax, h, az, tall)) continue;
    b.box('metal', ax - .03, ax + .03, h, h + tall, az - .03, az + .03, 'b');
    for (let k = 0; k < 3; k++) b.box('metal', ax - .5 + k * .1, ax + .5 - k * .1, h + tall - .3 - k * .35, h + tall - .26 - k * .35, az - .02, az + .02, 'b');
  }
  if (options.billboard !== undefined) billboard(x, w, d, h, options.billboard, toward);
  x.b.kit(() => realRoofKit(x, w, d, h, options.billboard !== undefined));
}

/** A lit rooftop billboard on a steel stand, turned to face approaching drivers or the street. */
function billboard(x: Context, w: number, d: number, h: number, index: number, toward: -1 | 1): void {
  const { b, random } = x;
  const along = random() < .6, bw = Math.min(along ? d * .8 : w * .85, 9), bh = bw / 2, lift = 1.4 + random();
  const print = signPrint('board', index), key: CityMaterialKey = 'sign';
  b.colour.set('#2c2c30');
  if (along) {
    const px = toward * (w / 2 - .6), z0 = d / 2 - bw / 2, z1 = d / 2 + bw / 2;
    for (const z of [z0 + .4, z1 - .4]) b.box('metal', px - .08, px + .08, h, h + lift + bh, z - .08, z + .08, 'b');
    b.box('metal', px - .12 - (toward > 0 ? .05 : 0), px + .12, h + lift - .15, h + lift + bh + .1, z0, z1, 'b');
    b.print = print; b.colour.set('#ffffff'); b.side(key, px + toward * .13, z0 + .05, z1 - .05, h + lift, h + lift + bh, toward);
    b.colour.set('#ffd9a0');
    for (let i = 0; i < 4; i++) b.box('lamp', px + toward * .5 - .06, px + toward * .5 + .06, h + lift - .25, h + lift - .15, z0 + bw * (i + .5) / 4 - .15, z0 + bw * (i + .5) / 4 + .15);
  } else {
    const z = Math.min(2.5, d * .25), x0 = -bw / 2, x1 = bw / 2;
    for (const px of [x0 + .4, x1 - .4]) b.box('metal', px - .08, px + .08, h, h + lift + bh, z - .08, z + .08, 'b');
    b.box('metal', x0, x1, h + lift - .15, h + lift + bh + .1, z - .1, z + .12, 'b');
    b.print = print; b.colour.set('#ffffff'); b.front(key, x0 + .05, x1 - .05, h + lift, h + lift + bh, z - .12);
  }
}

/** The original SORA disc in the 512 × 256 Motor Club board, centred at
 * (256,86). Retain five white texels around it, clear of the red rule and
 * the lettering. The atlas already insets the cell by half a texel. */
const SORA_DISC: PrintRect = (() => {
  const [u0, v0, u1, v1] = signPrint('board', SORA_BOARDS[0]!);
  const du = (u1 - u0) / 511, dv = (v1 - v0) / 255;
  return [u0 + 185 * du, v1 - 156 * dv, u1 - 185 * du, v1 - 15 * dv];
})();

/** A protruding vertical sign (袖看板): prints on both flanks, lit from within. */
function verticalSign(x: Context, px: number, y0: number, y1: number, reach: number, panels: number, word?: string): void {
  // A third deeper than life (refine round 4): the concept paints its signs big, so their lettering reads far down
  // the street; at true size it fell under a few art cells.
  const { b, random } = x, t = .26, out = reach * 1.35, z0 = -out, z1 = -.18;
  b.colour.set('#2f2d30');
  b.box('metal', px - t / 2, px + t / 2, y0 - .06, y1 + .06, z0 - .04, z1, 'b');
  for (const y of [y0 + .4, y1 - .4]) b.box('metal', px - .04, px + .04, y - .04, y + .04, z1, 0, 'b');
  // Fit a square lightbox at the foot of a tall case. The same sign reads
  // from either approach. Leave named inns and short directories intact.
  const size = z1 - z0, spare = y1 - y0 - size - .05;
  const sponsor = raceSign() && !word && x.detail === 2 && size > .65 && spare >= panels * (panels > 1 ? 1.2 : 1.7)
    && hashInts(x.lot.seed, 1986, 811, Math.round(px * 100)) % 100 < 58;
  if (sponsor) {
    b.print = SORA_DISC; b.colour.set('#ffffff');
    b.side('sign', px - t / 2 - .01, z0, z1, y0, y0 + size, -1);
    b.side('sign', px + t / 2 + .01, z0, z1, y0, y0 + size, 1);
  }
  const start = sponsor ? y0 + size + .05 : y0;
  // Independent draws for the upstairs tenants break up the repeated
  // seven-cell atlas stride across the street. Use a private stream so
  // changing a directory cannot change the building, even at a LOD seam.
  const urban = !b.signs && (x.lot.district === 'kanda' || x.lot.district === 'office' || x.lot.district === 'town');
  const common = !word && tradeSign() && urban;
  const drawn = word ? signIndex('vertical', word) : common
    ? COMMON_VERTICAL_SIGNS[Math.floor(random() * COMMON_VERTICAL_SIGNS.length)]! : pickSign(b.signs, 'vertical', random);
  const own = !word && panels === 1 && x.lot.typology === 'shophouse' ? shopAtEnd(x, px, bladeWords) : undefined;
  const base = own ? verticalIndex(own) : drawn;
  const step = (y1 - start) / panels;
  const pool = word ? null : b.signs?.vertical, at = pool ? pool.indexOf(base) : -1;
  const directory = tradeSign() && !word && panels > 1 && tenantWords.value > 0
    ? (pool ?? COMMON_VERTICAL_SIGNS).filter(index => verticalWord(index).length <= 2) : [];
  const tenantDraw = seeded(hashInts(x.lot.seed, Math.round(px * 100), base, 819));
  for (let i = 0; i < panels; i++) {
    // A stacked sign gives each floor's tenant its own panel.
    let tenant = pool && at >= 0 ? pool[(at + i * 7) % pool.length]! : base + i * 7;
    let print = panels === 1 ? signPrint('vertical', base) : printSlice(signPrint('vertical', tenant), .3 + random() * .1, .7 + random() * .1);
    if (panels > 1 && !word && tenantWords.value > 0) {
      // Round 25 (kerb-signs.ts): each tenant's whole name, at most two characters (a panel's aspect holds no more), centred;
      // the draws above are spent as before, so the building is unchanged. A street without its own pool (Tokyo) names its
      // tenants from the common shop words, never a place name (review of round 25).
      if (directory.length) tenant = directory.splice(Math.floor(tenantDraw() * directory.length), 1)[0]!;
      else tenant = pool && at >= 0 ? shortWord(pool, (at + i * 7) % pool.length, verticalWord) : shortWord(COMMON_VERTICAL_SIGNS, (base + i * 7) % COMMON_VERTICAL_SIGNS.length, verticalWord);
      print = printSlice(signPrint('vertical', tenant), ...verticalWordSlice(tenant, 14, .4));
    }
    const a = start + step * i + (panels > 1 ? .08 : 0), c = start + step * (i + 1) - (panels > 1 ? .08 : 0);
    b.print = print; b.colour.set('#ffffff');
    b.side('sign', px - t / 2 - .01, z0, z1, a, c, -1);
    b.side('sign', px + t / 2 + .01, z0, z1, a, c, 1);
  }
  // Round 26, the real picture: the lightbox's tubes light the wall either side of it (its faces look along the facade),
  // a cool white point every 3.5 m of its height (realCity.wallLamps; geometry.ts wallLamp).
  if (isRealPicture() && realCity.streetLights > 0) {
    const lamps = Math.max(1, Math.round((y1 - y0) / 3.5));
    for (let i = 0; i < lamps; i++) b.wallLamp(px, y0 + (y1 - y0) * (i + .5) / lamps, (z0 + z1) / 2, -.9, x.lot.p);
  }
}
/** A shop fascia board above the opening. */
function fascia(x: Context, x0: number, x1: number, y0: number, y1: number, print: PrintRect): void {
  const { b } = x;
  b.colour.set('#2f2d30'); b.box('metal', x0, x1, y0, y1, -.24, 0, 'bk');
  // The sponsor and the shop share one casing, separated by a dark rail.
  // Keep the shop's complete print, with room for at least six characters.
  const size = y1 - y0 - .08;
  if (raceSign() && x.detail === 2 && size > .38 && x1 - x0 > size * 7 + .12 && hashInts(x.lot.seed, 1986, 812) % 100 < 47) {
    const left = x.toward < 0 ? x0 + .04 : x1 - .04 - size;
    b.print = SORA_DISC; b.colour.set('#ffffff');
    b.front('sign', left, left + size, y0 + .04, y1 - .04, -.25);
    if (x.toward < 0) x0 += size + .04;
    else x1 -= size + .04;
  }
  b.print = print; b.colour.set('#ffffff'); b.front('sign', x0 + .04, x1 - .04, y0 + .04, y1 - .04, -.25);
}
const windowWords: Readonly<Partial<Record<string, string>>> = {
  kissaten: 'COFFEE', snack: 'スナック', arcade: 'GAME', ramen: 'ラーメン', hotel: 'HOTEL',
};

/**
 * A canvas shop awning (テント) mounted where the fascia would be: steep, as
 * 1980s shop awnings are (so the pixel-art ground stage never takes its slope
 * for wet road), striped in its colour over cream with the shop's trade
 * printed across it and a scalloped valance (awnings.ts), its underside in
 * shadow. Its outer edge stays above head height. `design` is an awning design.
 */
function awning(x: Context, x0: number, x1: number, y: number, depth: number, tint: THREE.Color, design = 0): void {
  const { b } = x, d = depth * .7, lip = .26;
  // A full shade on its hook drops 44 cm. Leave standing clearance
  // beneath the small lamps and keep the door pair visible under the hem.
  const dining = b.frontage && x.detail === 2 && EATING.has(x.lot.district) &&
    (x.lot.typology === 'shophouse' || x.lot.typology === 'zakkyo');
  const drop = Math.min(d * 1.3, y - 2.05, dining ? Math.max(.42, y - 2.66) : Infinity);
  if (dining) x.awningRail = { x0, x1, y: y - drop, z: -d };
  if (x.detail === 2 && isRealPicture() && x.bays.length) {
    x.awningTop = y;
    // A change of tenancy usually leaves an independent frame. Align
    // the hems for the shared lamp rail, leaving daylight at each join.
    if (x.bays.length > 1 && x.bays.every(bay => bay.x0 >= x0 - .25 && bay.x1 <= x1 + .25)) {
      x.bays.forEach((bay, i) => {
        const trade = SHOP_TILES[bay.tile]!.id;
        const a = Math.max(x0, bay.x0 + .042), c = Math.min(x1, bay.x1 - .042);
        const code = hashInts(x.lot.seed, bay.tile, i);
        const dye = i === 0 ? tint : new THREE.Color(AWNINGS[code % AWNINGS.length]!);
        const word = i === 0 ? design : awningFor(tenantCanvas[trade] ?? '');
        canvasPanel(x, a, c, y, d, drop, lip, dye, word);
      });
      return;
    }
  }
  canvasPanel(x, x0, x1, y, d, drop, lip, tint, design);
}

function canvasPanel(x: Context, x0: number, x1: number, y: number, d: number, drop: number, lip: number, tint: THREE.Color, design: number) {
  const b = x.b, n = Math.hypot(d, drop);
  const print = awningPrint(design), plain = awningPrint(0);
  if (x.detail === 2 && (x.lot.seed & 3) !== 0) b.frontage?.light((x0 + x1) * .5, y, x1 - x0, d, drop);
  b.colour.copy(tint);
  // The curved frame replaces the shop's flat awning and wall backing.
  // Keep the same frontage when the removable street fittings are toggled.
  if (x.detail === 2 && isRealPicture() && tentFrame(b, x.lot.seed, x0, x1, y, d, drop, tint, design)) return;
  // The slope: the print's top at the wall, read left to right from the street.
  b.print = printSlice(print, AWNING_VALANCE, 1);
  b.face('awning', [[x1, y - drop, -d], [x0, y - drop, -d], [x0, y, 0], [x1, y, 0]], [0, d / n, -drop / n]);
  b.print = printSlice(print, 0, AWNING_VALANCE);
  b.front('awning', x0, x1, y - drop - lip, y - drop, -d);
  // Side flaps in the plain stripes.
  b.print = printSlice(plain, AWNING_VALANCE, 1);
  b.face('awning', [[x0, y - drop - lip, -d], [x0, y - drop, -d], [x0, y, 0]], [-1, 0, 0]);
  b.face('awning', [[x1, y - drop - lip, -d], [x1, y - drop, -d], [x1, y, 0]], [1, 0, 0]);
  const pattern = b.pattern;
  b.pattern = WALL_PATTERN.plain;
  b.colour.copy(shade(tint, .4));
  b.face('wall', [[x0, y - .03, 0], [x1, y - .03, 0], [x1, y - drop - .03, -d], [x0, y - drop - .03, -d]], [0, -d / n, drop / n]);
  b.pattern = pattern;
}
/**
 * Red paper lanterns (赤提灯) either side of a door, printed with the shop's word (signs.ts lanterns) on the faces
 * toward the street and lit from within, steady (the neon material's lamp mode); `word` picks the print, by default
 * from the street-life stream.
 */
function lanterns(x: Context, cx: number, y: number, spacing: number, word?: string): void {
  const { b, extra } = x, sides = 8, radius = .22, height = .6, z = -.38;
  let design = word ? lanternIndex(word) : Math.floor(extra() * NEON_COUNTS.lantern), dim = 0;
  if (!word && x.tile >= 0) {
    // Round 21: at a painted shop's door the lanterns carry its own trade's word (a marquetry shop hung おでん lanterns);
    // the trades that hang none of their own take SORA's, the race's festival lanterns along its course.
    design = lanternIndex(SHOP_TILES[x.tile]!.lantern ?? 'SORA');
    if (!SHOP_TILES[x.tile]!.lantern) dim = SORA_LANTERN_DIM;
  }
  const print = neonPrint('lantern', design);
  for (const s of [-1, 1]) {
    const px = cx + s * spacing, y0 = y - .1 - height;
    const stencil = !word && x.tile >= 0 && SHOP_TILES[x.tile]!.id === 'soba' ? 8 : design;
    if (b.frontage?.lantern(px, y0 + height / 2, z, stencil, 1, true)) {
      b.beacon(px, y0 + height / 2, z, 2.6, .5, .2, .45);
      continue;
    }
    for (let i = 0; i < sides; i++) {
      // Faces round the lantern; the four toward the street (-Z) carry the print across them, the rest glow plain.
      const a0 = Math.PI + (i - 2) * Math.PI * 2 / sides, a1 = a0 + Math.PI * 2 / sides, m = (a0 + a1) / 2;
      const p0: Vec3 = [px + Math.sin(a0) * radius, 0, z + Math.cos(a0) * radius], p1: Vec3 = [px + Math.sin(a1) * radius, 0, z + Math.cos(a1) * radius];
      // Faces 0-3 run from +X to -X, the street viewer's left to right: the print's u runs the same way.
      const u0 = i < 4 ? i / 4 : .02, u1 = i < 4 ? (i + 1) / 4 : .08, v0 = i < 4 ? 0 : .4, v1 = i < 4 ? 1 : .5;
      b.print = [print[0] + (print[2] - print[0]) * u0, print[1] + (print[3] - print[1]) * v0, print[0] + (print[2] - print[0]) * u1, print[1] + (print[3] - print[1]) * v1];
      b.colour.setRGB(.5, 4, dim);
      b.face('neon', [[p0[0], y0, p0[2]], [p1[0], y0, p1[2]], [p1[0], y0 + height, p1[2]], [p0[0], y0 + height, p0[2]]], [Math.sin(m), 0, Math.cos(m)]);
    }
    b.colour.set('#1c1a1c'); b.cylinder('metal', px, y0 + height, z, .14, .05, 8); b.cylinder('metal', px, y0 - .05, z, .14, .05, 8);
    b.box('metal', px - .01, px + .01, y0 + height + .05, y + .1, z - .01, z + .01, 'b');
    b.beacon(px, y0 + height / 2, z, 2.6, .5, .2, .45);
  }
}

/**
 * A noren (暖簾) in the shop's doorway, hung from its rod just inside the facade, before the lit room (the
 * cutscene-style repaint of a race frame hangs one in its eatery's doorway): `design` from awnings.ts, centred at cx.
 */
function noren(x: Context, cx: number, top: number, design: number, tint: THREE.Color): void {
  // Round 21: a painted shop front hangs its own trade's noren (shop-tiles.ts); a second, drawn at random from the
  // street's words, hung おでん over a marquetry shop. The caller's draws are already taken.
  if (shopArt.value > 0) return;
  const { b } = x, w = norenWidth(design), y1 = top - .03, y0 = y1 - NOREN_HEIGHT, z = .14;
  b.colour.set('#2a2622'); b.box('metal', cx - w / 2 - .06, cx + w / 2 + .06, y1, y1 + .04, z - .02, z + .02, 'b');
  b.print = norenPrint(design); b.colour.copy(tint);
  if (realStreetKit()) hangNoren(b, cx, w, y0, y1, z - .024, x.lot.seed, design);
  else b.front('awning', cx - w / 2, cx + w / 2, y0, y1, z);
}

/**
 * An eatery hangs its noren in its doorway; on the shopping and nightlife streets other open shops often do too:
 * `shop` the fascia sign (its title picks the trade), across the shop front x0..x1 under its top. Only where no
 * awning hangs (it would hide the doorway). The street-life stream, so the building is unchanged.
 */
function shopNoren(x: Context, shop: number, x0: number, x1: number, top: number): void {
  const own = norenFor(fasciaTitle(shop)), street = SHOPPING.has(x.lot.district) || NIGHTLIFE.has(x.lot.district);
  const design = own >= 0 ? own : street && x.extra() < .4 ? norenIndex(['酒', 'めし', 'おでん', 'やきとり', 'そば'][Math.floor(x.extra() * 5)]!) : -1;
  const span = x1 - x0 - .2, cloth = design >= 0 ? norenWidth(design) : 0;
  if (design >= 0 && cloth <= span) noren(x, (x0 + x1) / 2 + (x.extra() - .5) * (span - cloth), top, design, colour(x.extra, NOREN));
}

// Pick the tenant at the end where the bracket is actually mounted. Keep
// drawing the original index so a change of trade cannot move later props.
const bladeWords: Readonly<Partial<Record<string, string>>> = {
  pickles: '漬物', brushes: '筆', tofu: '豆腐', bench: '茶屋', wagashi: '甘味', sweets: '甘味',
  fans: '扇子', buns: '饅頭', tea: '茶舗', brewery: '酒蔵', souvenirs: 'みやげ',
  sushi: '寿司', pharmacy: '薬局', kissaten: '喫茶', snack: 'スナック', bookshop: '書店', soba: 'そば',
  tobacco: 'たばこ', barber: '理容', cameras: 'カメラ', records: 'レコード', yakitori: 'やきとり',
  ramen: 'ラーメン', chinese: '中華', dentist: '歯科', estate: '不動産', clocks: '時計', photo: '写真',
};
const tenantCanvas: Readonly<Partial<Record<string, string>>> = {
  ...bladeWords, bakery: 'パン', tonkatsu: 'とんかつ', lacquer: '会津塗',
  inn: '旅館', bench: '甘味', buns: '甘味', crackers: '甘味',
};

const boxWords: typeof bladeWords = {
  tea: '茶', bench: '茶', brewery: '酒', liquor: '酒', sake: '酒', pharmacy: '薬', kissaten: '喫茶',
  snack: 'スナック', sushi: '寿司', yakitori: '焼鳥', ramen: '麺', soba: '麺', bookshop: '本',
  barber: '理容', cameras: '写真', photo: '写真', bathhouse: '湯',
};
function shopAtEnd(x: Context, px: number, names: typeof bladeWords) {
  if (!tradeSign() || x.detail !== 2 || !x.bays.length) return;
  // shopTiles writes the bays from +X to -X.
  const bay = x.bays[px > 0 ? 0 : x.bays.length - 1]!;
  return names[SHOP_TILES[bay.tile]!.id];
}

/** A small lit box sign (行灯看板) on a bracket beside the shop, both faces toward the street's two directions. */
function boxSign(x: Context, px: number, y: number, word?: string): void {
  const { b, extra } = x, size = .62, z0 = -.32, z1 = z0 - size;
  const drawn = word ? boxIndex(word) : Math.floor(extra() * NEON_COUNTS.box);
  const own = word ? undefined : shopAtEnd(x, px, boxWords);
  const design = own ? boxIndex(own) : raceSign() && !word && x.detail === 2 && hashInts(x.lot.seed, 1986, 813) % 100 < 38 ? boxIndex('SORA') : drawn;
  b.colour.set('#1c1a1c');
  b.box('metal', px - .1, px + .1, y - .04, y + size + .04, z1 - .04, z0, 'b');
  b.box('metal', px - .03, px + .03, y + size * .5 - .03, y + size * .5 + .03, z0, 0, 'b');
  b.print = neonPrint('box', design); b.colour.setRGB(extra(), 4, 0);
  b.side('neon', px - .11, z1, z0, y, y + size, -1);
  b.side('neon', px + .11, z1, z0, y, y + size, 1);
  b.beacon(px, y + size / 2, (z0 + z1) / 2, 1.9, 1.55, 1.05, size);
}
/** The sample shelf faces the street. A row shares one light pool. Leave
 * the other brands alongside it and behind the first line of shops. */
function ramune({b, lot}: Context, px: number, paint: THREE.Color, single: boolean): boolean {
  if (b.mute || !b.drinkCabinet || lot.row !== 1) return false;
  b.drinkCabinet(px, '#' + paint.getHexString());
  b.tint('#302a2b').flat('metal', px - .51, px + .51, -.806, -.02, .008);
  if (single) {
    b.beacon(px, 1.34, -.79, 1.55, 1.42, 1.21, .54);
    b.wallLamp(px, 1.34, -.8, -.42, lot.p);
  }
  return true;
}

/** A glowing period vending machine against the facade. */
function vending(x: Context, px: number, facing = -1): void {
  const { b, random } = x;
  const paint = colour(random, BODY);
  if (facing === -1 && (x.lot.seed & 3) !== 1 && ramune(x, px, paint, true)) return;
  b.colour.copy(paint); b.box('metal', px - .5, px + .5, 0, 1.83, -.75 * -facing - .02, -.02, 'b');
  if (isRealPicture()) {
    // Round 26, the real picture: the machine's front is a photographed 1986 drink machine (real/city.ts), lit as a side wall.
    const front = REAL_VENDING_FRONTS[(hashInts(x.lot.seed, Math.round(px * 10), 26) >>> 0) % REAL_VENDING_FRONTS.length]!, body = b.colour.clone();
    b.print = realTilePrint('vending-row', ...front); b.colour.setRGB(2, 1, 0);
    b.front('shop', px - .49, px + .49, .02, 1.81, -.78);
    realMachineFoot(b, px, px, -.77, body);
    return;
  }
  b.colour.set('#e9f1ff'); b.front('lamp', px - .42, px + .42, .95, 1.7, -.78);
  b.colour.set('#ff9a6a'); b.front('lamp', px - .42, px + .42, .78, .88, -.78);
}
/**
 * Round 26, the real picture: the small warm sources the target's pavement is never without (realCity.streetLights; build
 * time). `realMachines`: a row of photographed drink machines against the frontage at px, lit as side walls, their glow
 * on the pavement and as a far light; by the lot's hash (no draw from its streams).
 */
function realMachines(x: Context, px: number, count: number): void {
  const { b, lot } = x;
  for (let i = 0; i < count; i++) {
    const cx = px + (i - (count - 1) / 2) * 1.02, hash = hashInts(lot.seed, Math.round(cx * 10), 27) >>> 0;
    const paint = new THREE.Color(BODY[hash % BODY.length]!);
    if (i === (lot.side === 1 ? 0 : count - 1) && ramune(x, cx, paint, false)) continue;
    b.colour.copy(paint); b.box('metal', cx - .5, cx + .5, 0, 1.83, -.77, -.02, 'b');
    b.print = realTilePrint('vending-row', ...REAL_VENDING_FRONTS[(hash >>> 8) % REAL_VENDING_FRONTS.length]!); b.colour.setRGB(2, 1, 0);
    b.front('shop', cx - .49, cx + .49, .02, 1.81, -.78);
    realMachineFoot(b, cx, cx, -.77, paint);
  }
  b.beacon(px, 1.1, -.8, 1.5, 1.6, 1.7, .8 * count);
  b.wallLamp(px, 1.1, -.85, -.5 * count, lot.p);
  frontPool(x, px - count * .51 - .3, px + count * .51 + .3, .55);
}
/**
 * Round 27 (fifth pass), the real picture: what a drink machine's painted steel body lacked against the photographed
 * front (its only lit face): the lid, a step proud of the cabinet and darker, and its contact shadow on the pavement,
 * two dark flats a hand's breadth and half that round its foot (the pipeline's occlusion is soft at this size). x0..x1:
 * the run of machines' centres; z0 the cabinet's front.
 */
function realMachineFoot(b: CityMeshBuilder, x0: number, x1: number, z0: number, body: THREE.Color): void {
  b.colour.copy(body).multiplyScalar(.55); b.box('metal', x0 - .51, x1 + .51, 1.83, 1.87, z0 - .02, -.02, 'b');
  b.colour.set('#4a4642'); b.flat('metal', x0 - .58, x1 + .58, z0 - .08, -.02, .005);
  b.colour.set('#242220'); b.flat('metal', x0 - .53, x1 + .53, z0 - .035, -.02, .008);
}
/** Round 26, the real picture: a bracket lamp (門灯) on the wall at px, y metres up, z its wall's plane; a far light. */
function realDoorLamp(x: Context, px: number, y: number, z = 0): void {
  const { b } = x;
  b.colour.set('#2a2826'); b.box('metal', px - .025, px + .025, y + .1, y + .15, z - .3, z, 'b');
  b.colour.set('#ffd49a'); b.box('lamp', px - .08, px + .08, y - .13, y + .1, z - .4, z - .22);
  b.beacon(px, y, z - .31, 2.2, 1.6, .9, .22);
  b.wallLamp(px, y, z - .31, .6, x.lot.p);
}
const realStreetLights = () => isRealPicture() && realCity.streetLights > 0;

function acUnit(x: Context, px: number, y: number, z: number): void {
  const { b } = x;
  b.frontage?.condenser(px, y, z, 0);
  b.colour.set('#d9d4c6'); b.box('metal', px - .4, px + .4, y, y + .55, z - .28, z, 'bk');
  b.colour.set('#3a3a3e'); b.front('metal', px - .3, px + .1, y + .08, y + .47, z - .285);
  // Its covered refrigerant pipe up the wall into the building, and the drain hose down it (refine round 4: the
  // cutscenes' facades are laced with pipes).
  b.colour.set('#c9c3b2'); b.box('metal', px + .4, px + .48, y + .2, y + 1.15, z - .12, z - .02, 'b');
  b.colour.set('#5a5c60'); b.box('metal', px - .36, px - .33, Math.max(.05, y - 1.8), y, z - .1, z - .07, 'b');
}

/**
 * Shop-front clutter (refine round 4: the cutscenes' shop fronts are crowded): a mamachari parked against the
 * facade, stacked beer crates, a blue bin, an A-board with the shop's word. A few of these by the shop's corners,
 * clear of its doorway; from the street-life stream, so the building is unchanged.
 */
function shopClutter(x: Context, w: number): void {
  const { b, extra } = x;
  for (const s of [-1, 1] as const) {
    const roll = extra(), px = s * (w / 2 - .55 - extra() * .5);
    if (roll < .32) bicycle(b, px, -.42, colour(extra, ['#c8c8cc', '#a8323a', '#2f4f8a', '#2a2a2e', '#d8c070']));
    else if (roll < .52) {
      // Beer crates (P箱), stacked two to four high.
      const tint = colour(extra, ['#e8b830', '#c03028', '#d86828', '#3a6a3a']), stack = 2 + Math.floor(extra() * 3);
      if (b.frontage?.obstructed(px, -.45, .29)) continue;
      if (b.frontage?.cases(px, -.45, tint, stack)) continue;
      for (let i = 0; i < stack; i++) {
        b.colour.copy(tint).multiplyScalar(1 - i * .04); b.box('metal', px - .23, px + .23, i * .29, i * .29 + .28, -.62, -.28, i ? 'b' : '');
        b.colour.copy(tint).multiplyScalar(.45); b.front('metal', px - .17, px + .17, i * .29 + .07, i * .29 + .2, -.625);
      }
    } else if (roll < .64) {
      if (b.frontage?.obstructed(px, -.45, .24)) continue;
      b.colour.set('#2f6aa8'); b.cylinder('metal', px, 0, -.45, .22, .62, 8);
      b.colour.set('#244e80'); b.cylinder('metal', px, .62, -.45, .24, .05, 8);
    } else if (roll < .8) {
      // An A-board (立て看板) with a vertical print, leaning out from the shop front.
      const z = -.55, board = boardWord(x, pickSign(b.signs, 'vertical', extra));
      if (board < 0 || b.frontage?.obstructed(px, z, .3)) continue;
      b.colour.set('#3a3632'); b.box('metal', px - .3, px + .3, 0, .08, z - .2, z + .2);
      b.print = printSlice(signPrint('vertical', board), .2, .8); b.colour.set('#f0ece2');
      if (isRealPicture()) b.colour.copy(ENAMEL_SIGN); // A painted board: lit by the street, not from within.
      b.face('sign', [[px - .27, .08, z - .12], [px + .27, .08, z - .12], [px + .27, 1.05, z + .02], [px - .27, 1.05, z + .02]], [0, .14, -.99]);
    }
  }
}

/**
 * A mamachari (ママチャリ) parked along the facade at px, its wheels in the plane z facing the street: flat octagonal
 * wheels, a step-through frame, saddle, handlebar and front basket, drawn as thin quads (a pixel-art bicycle).
 */
function bicycle(b: CityMeshBuilder, px: number, z: number, tint: THREE.Color): void {
  if (b.frontage?.bicycle(px, z, tint)) return;
  const r = .32, rim = .05, back = px - .52, front = px + .52, hub = .34;
  const strut = (ax: number, ay: number, bx: number, by: number, t: number) => {
    const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = -dy / l * t / 2, ny = dx / l * t / 2;
    b.face('metal', [[ax - nx, ay - ny, z], [bx - nx, by - ny, z], [bx + nx, by + ny, z], [ax + nx, ay + ny, z]], [0, 0, -1]);
  };
  b.colour.set('#1a1a1e');
  for (const cx of [back, front]) for (let i = 0; i < 8; i++) {
    const a0 = i / 8 * Math.PI * 2, a1 = (i + 1) / 8 * Math.PI * 2;
    b.face('metal', [[cx + Math.cos(a0) * r, hub + Math.sin(a0) * r, z], [cx + Math.cos(a1) * r, hub + Math.sin(a1) * r, z],
      [cx + Math.cos(a1) * (r - rim), hub + Math.sin(a1) * (r - rim), z], [cx + Math.cos(a0) * (r - rim), hub + Math.sin(a0) * (r - rim), z]], [0, 0, -1]);
  }
  b.colour.copy(tint);
  strut(back, hub, px - .05, hub + .05, .05); strut(px - .05, hub + .05, front - .12, hub + .58, .05);
  strut(back, hub, px - .18, hub + .5, .045); strut(px - .05, hub + .05, px - .2, hub + .52, .05);
  strut(front, hub, front - .12, hub + .58, .04);
  b.colour.set('#2a2a2e'); strut(px - .3, hub + .56, px - .08, hub + .56, .07);
  strut(front - .22, hub + .66, front - .02, hub + .66, .035);
  b.colour.set('#7a7c80'); b.box('metal', front - .12, front + .2, hub + .36, hub + .6, z - .14, z + .14, 'b');
}

/** The share of its light a white SORA lantern at a painted shop's door withholds (materials.ts, the neon material's lanterns): at a red
 * lantern's level its white paper burnt out to a blank square. */
const SORA_LANTERN_DIM = .6;
/** The word a painted shop's own standing board carries, by its tile (the vertical signs the atlas prints). */
export const SHOP_BOARD_WORDS: Readonly<Record<string, string>> = { yakitori: 'やきとり', ramen: 'ラーメン', kissaten: '喫茶', tobacco: 'たばこ', bookshop: '書店', pharmacy: '薬局',
  records: 'レコード', barber: '理容', soba: 'そば', souvenirs: 'みやげ', inn: '旅館', buns: '饅頭', sushi: '寿司', clocks: '時計', dentist: '歯科', estate: '不動産',
  cameras: 'カメラ', chinese: '中華', snack: 'スナック', photo: '写真' };
/**
 * The vertical sign on a shop's standing board (round 22): before a painted front, its own trade's word (a そば board
 * stood before a tea shop), or -1 for no board where the atlas prints no word for the trade; otherwise `drawn`, the
 * street's word the caller drew, as before.
 */
function boardWord(x: Context, drawn: number): number {
  if (!art22() || x.tile < 0) return drawn;
  const word = SHOP_BOARD_WORDS[SHOP_TILES[x.tile]!.id];
  return word ? signIndex('vertical', word) : -1;
}
/** Whether the lot's painted front (round 22) draws clutter of its own at the pavement line. */
const paintedClutter = (x: Context) => art22() && x.tile >= 0 && !!SHOP_TILES[x.tile]!.clutter;
/** How far behind the facade plane a painted shop front hangs (m): inside the frame, before the old room. */
const SHOP_ART_Z = .12;
/**
 * Painted shop-front tiles (shop-tiles.ts, round 21) across x0..x1 from the pavement up to `top`, at depth z: one tile
 * or several side by side, the first (at the viewer's left) the trade the fascia `title` names, or `first` if given;
 * `seed` decides when the front is lit, as a shop window's does. A taller opening closes above the tiles with a dark
 * transom panel. Returns the first tile. Everything is chosen by the lot's seed: no draw from its streams.
 */
function shopTiles(x: Context, x0: number, x1: number, top: number, z: number, title: string, set: ShopTileSet, seed: number, lattice = 1, salt = 0, first = -1,
  transom = true, more: { readonly least?: number; readonly base?: number } = {}): number {
  const { b, lot } = x, { bays, tall } = shopBays(title, set, hashInts(lot.seed, 2021, salt), x1 - x0, top, lattice, first, { ...more, spread: art22() }), base = more.base ?? 0;
  bays.forEach((bay, i) => {
    // A shop is lit whenever the street's shops are; a house's or teahouse's lattice front by its own seed. The viewer's
    // left is the opening's +X end.
    // An office hall's pale stone and ceiling panels glow at half a shop's level: at a shop's they stood as white slabs.
    const about = SHOP_TILES[bay.tile]!, level = (.88 + (hashInts(lot.seed, 2021, 11, salt, i) % 100) / 100 * .24) * (SET_LEVEL[about.set] ?? 1);
    b.print = bay.print; b.colour.setRGB((about.lattice ? seed : Math.min(seed, .2)) + (about.set === 'side' ? SIDE_WALL : 0), level, about.set === 'lobby' ? LOBBY_WARMTH : 0);
    // A fitted room keeps this precise bay's rise, width, sign and pool.
    // Leave the older painted fittings off the open doorway.
    // Electronics counters occupy a tall commercial bay. The CRT stacks are
    // human height, with the maker's lightbox and vented transom overhead.
    const electric = about.id === 'electronics' && tall > 3.34;
    const shopTop = electric ? 2.68 : tall;
    if (base === 0 && (set === 'trad' || set === 'showa' || set === 'lobby') &&
        b.frontage?.room(lot, about.id, x1 - bay.to, x1 - bay.from, shopTop, z)) {
      if (electric) {
        const a = x1 - bay.to, c = x1 - bay.from, mid = (a + c) * .5, cap = Math.min(tall - .035, shopTop + 1.03);
        const half = Math.min((cap - shopTop) * 1.67, (c - a) * .48);
        b.tint('#252d31').box('metal', a, c, shopTop, tall, -.02, .21, 'k');
        b.tint('#6a706f');
        for (let y = shopTop + .06; y < tall - .04; y += .086) b.box('metal', a, c, y, y + .018, -.072, -.018, 'k');
        b.tint('#b6aa90').box('metal', mid - half, mid + half, shopTop + .014, cap, -.18, -.07, 'k');
        b.print = signPrint('board', signIndex('board', '東雲電気'));
        b.tint('#ffffff').front('sign', mid - half + .043, mid + half - .043, shopTop + .057, cap - .043, -.184);
      }
      const opening = x.openings.find(o => o.x0 === x0 && o.x1 === x1);
      if (opening) opening.fitted = true;
      return;
    }
    b.front('shop', x1 - bay.to, x1 - bay.from, base, base + tall, z);
    if (base === 0 && lot.district === 'kanda' && lot.row === 1 && realStreetKit() && tokyoShop(x))
      b.kit(() => kandaWindow(b, lot, about.id, x1 - bay.to, x1 - bay.from, tall, z));
    if (traditionalFront(x) && resortFront(x) && (set === 'trad' || set === 'showa') && about.id !== 'shutter') b.kit(() => {
      const pick = hashInts(lot.seed, i, salt, 841) >>> 0;
      const views = lot.district === 'onsen' ? ['dining', 'tea', 'banquet', 'counter', 'shoji'] as const : ['counter', 'shoji', 'library', 'corner', 'tea'] as const;
      const store = ['pharmacy', 'cameras', 'bookshop', 'clocks', 'records', 'flowers', 'stationery'].includes(about.id);
      const bayView = paintedBay(b, store ? 'counter' : views[pick % views.length]!, x1 - bay.to, x1 - bay.from, base, base + tall, z - .069, pick % 2 === 0);
      if (bayView && (lot.typology === 'machiya' || lot.typology === 'shophouse')) {
        const { left, right, sill, sash } = bayView;
        if (teaDisplays.has(about.id) && fitShelf(b, lot, left, right, sill, sash, z - .358)) return;
        dressWindow(b, lot, left, right, sill, sash, z - .069, pick, !store && pick % 3 !== 1);
      }
    });
  });
  x.bays = bays.map(bay => ({ x0: x1 - bay.to, x1: x1 - bay.from, tile: bay.tile }));
  if (transom && top > tall + .01) { b.colour.set('#2b2826'); b.front('metal', x0, x1, base + tall, base + top, z); }
  return bays[0]!.tile;
}
/** Each set's light against a shop's: a hall's pale stone lower, a shed's sodium-lit bay a little lower (a side wall's is the material's, live). */
const SET_LEVEL: Partial<Record<ShopTileSet, number>> = { lobby: LOBBY_LEVEL, dock: .8 };
/** Added to a face's seed (the vertex colour's red) to mark a painted side wall for the material (materials.ts shopWallLight). */
const SIDE_WALL = 2;
/** Districts whose street fronts are shops from end to end (round 21): the shopping and harbour streets and the towns. */
const ARCADES: ReadonlySet<PeriodDistrict> = new Set(['kanda', 'onsen', 'nikko', 'harbour', 'town']);
/**
 * Round 21: on a shopping street, a tall block's flank that faces approaching drivers carries a painted shop front
 * (shop-tiles.ts) along its first metres from the street corner, under a steel lintel: the corner shop's side window,
 * or a kiosk in the alley. Bare, such a flank stood beside the pavement as a black wall many metres long (Kanda's
 * right-hand side). Low blocks keep their tin signs there (tinSigns). Where a neighbour stands against the flank it is
 * hidden. Chosen by the lot's seed: no draw from its streams.
 */
function flankReturn(x: Context, w: number, d: number, h: number): void {
  const { b, lot, toward } = x, long = Math.min(d - .8, 5.2), block = lot.typology === 'zakkyo' || lot.typology === 'mansion' || lot.typology === 'office';
  const face = toward * (w / 2 + .05);
  let from = .4;
  if (h > 10.5 && long >= 3.2 && ARCADES.has(lot.district) && block) {
    const tall = 2.6, { bays } = shopBays('', 'showa', hashInts(lot.seed, 2021, 29), long, tall);
    // A little under a street front's level: it faces down the road, and its whole light lies mirrored on the wet road before it.
    b.print = bays[0]!.print; b.colour.setRGB(.1, .75, 0);
    b.side('shop', face, .4, .4 + long, 0, tall, toward);
    b.colour.set('#2b2826');
    b.box('metal', Math.min(face, face + toward * .14), Math.max(face, face + toward * .14), tall, tall + .14, .3, .5 + long, '');
    from = .4 + long + .3;
  }
  if (art22()) flankWall(x, w, d, from);
}
/** The lowest a corrugated shed's name board may hang when it sits above the dock canopy (whose top is at 5.45 m). */
const SHED_CANOPY_TOP = 5.6;
/** Buildings whose flank toward approaching drivers is dressed as a lived-in side wall (round 22). */
const SIDE_WALLS: ReadonlySet<PeriodTypology> = new Set(['shophouse', 'zakkyo', 'mansion', 'office', 'machiya', 'ryokan', 'warehouse', 'pachinko']);
/**
 * Round 22: the rest of a flank that faces approaching drivers is a lived-in side wall at street level (shop-tiles.ts
 * `side` tiles: a service door under its bulb, vending machines, a kitchen's back window, potted plants, a jizo niche),
 * up to ten metres of it from `from` (m from the street corner), under a thin ledge. Bare, the flanks of low blocks
 * stood beside the pavement as dark walls with a tin sign or two (Yokohama's right-hand side). Timber and plaster
 * buildings take the walls that suit them. Hidden where a neighbour stands against the flank; chosen by the lot's seed.
 */
function flankWall(x: Context, w: number, d: number, from: number): void {
  const { b, lot, toward } = x, long = Math.min(d - .6, 10.4) - from;
  if (!SIDE_WALLS.has(lot.typology) || long < 3.4) return;
  const tall = 2.5, face = toward * (w / 2 + .05), wood = lot.typology === 'machiya' || lot.typology === 'ryokan';
  const { bays } = shopBays('', 'side', hashInts(lot.seed, 2022, 3), long, tall, 1, -1, { wood, spread: true });
  bays.forEach((bay, i) => {
    // The viewer's left of a flank facing +X is its far end; of one facing -X, its street end.
    const z0 = toward > 0 ? from + long - bay.to : from + bay.from, z1 = toward > 0 ? from + long - bay.from : from + bay.to;
    b.print = bay.print; b.colour.setRGB(.1 + SIDE_WALL, .88 + (hashInts(lot.seed, 2022, 5, i) % 100) / 100 * .24, 0);
    b.side('shop', face, z0, z1, 0, tall, toward);
  });
  b.colour.set('#2b2826');
  b.box('metal', Math.min(face, face + toward * .08), Math.max(face, face + toward * .08), tall, tall + .07, from - .05, from + long + .05, '');
}
/**
 * The painted front of the shop opening shopfront left (round 21), now that its fascia's `title` is known: an open shop
 * shows its trade; a closed one on a shopping or nightlife street is mostly open after all (every repaint's street is
 * one lit shop after another), or stands shuttered beside its lit vending machines, with any neighbour bay still open.
 */
function paintShop(x: Context, title: string, set: ShopTileSet = 'showa'): void {
  const bay = x.shop;
  if (!bay) return;
  x.shop = null; x.fascia = title;
  const { lot } = x, street = SHOPPING.has(lot.district) || NIGHTLIFE.has(lot.district);
  const shut = !bay.open && !(street && hashInts(lot.seed, 2021, 13) % 100 < 70);
  // Kyoto's, Nara's, Aizu's and the post towns' shop-houses are often timber fronts.
  const timber = set === 'showa' && x.b.signs !== null && hashInts(lot.seed, 2021, 19) % 100 < 45 ? 'trad' : set;
  x.tile = shopTiles(x, bay.x0, bay.x1, bay.top, SHOP_ART_Z, title, shut ? 'showa' : timber, (lot.seed % 997) / 997 * .2, 1, 0, shut ? shopTileIndex('shutter') : -1);
  // Round 27: the front's light takes its trade's colour (the first tile's, as its pool does).
  if (bay.fixture) bay.fixture.hue = tradeHue(SHOP_TILES[x.tile]!.id);
  // Round 25: every lit painted front lays its pool, a closed bay lit as a trade front included (review of round 25).
  // GFX-CITY-2 (poolBays): bay by bay, none before a shutter tile, the open bays beside it lit (merged-round review).
  if (poolBays.value > 0) bayPools(x, tile => SHUT_TILES.has(SHOP_TILES[tile]!.id) ? 0 : 1);
  else if (!shut) frontPool(x, bay.x0, bay.x1, 1);
}
/** The painted tiles that show a closed front: no light on the pavement before them. */
const SHUT_TILES: ReadonlySet<string> = new Set(['shutter', 'shed-doors', 'garage-shutter']);

/** The street-level shop: lit interior with shelf silhouettes, or a closed shutter. */
function shopfront(x: Context, x0: number, x1: number, top: number, open: boolean): void {
  const { b, random, lot, fixtures } = x;
  const recess = .5, frame = new THREE.Color(colour(random, ['#b9bcbc', '#4b3f36', '#2a2a2e']));
  if (shopArt.value > 0) {
    // Round 21: a painted front (shop-tiles.ts) hangs just inside the facade in place of the room behind bare mullions,
    // or of the shutter; paintShop hangs it once the caller has drawn the shop's fascia. The same draws as below.
    if (!open) colour(random, ['#6a6e70', '#5e6264', '#4f5a55', '#6e6a62']);
    b.colour.set('#3a3632');
    // Round 23: an open shop's reveals glow with it (a shop stays lit: a low seed, as the glass front below).
    if (open && b.windowSpill) b.spill = wallSpill((lot.seed % 997) / 997 * .2, WINDOW_KIND.shop, x0, x1, 0, top);
    b.side('wall', x0, 0, SHOP_ART_Z, 0, top, 1); b.side('wall', x1, 0, SHOP_ART_Z, 0, top, -1); b.flat('wall', x0, x1, 0, SHOP_ART_Z, top, -1);
    b.spill = null;
    const fixture: CityFixture | undefined = open
      ? { position: x.b.world(new THREE.Vector3((x0 + x1) / 2, top - .3, -.6)), target: x.b.world(new THREE.Vector3((x0 + x1) / 2, .2, -2.4)), hue: 0 } : undefined;
    x.shop = fixture ? { x0, x1, top, open, fixture } : { x0, x1, top, open };
    x.openings.push({ x0, x1, top });
    if (fixture) fixtures.push(fixture);
    return;
  }
  b.colour.set('#3a3632');
  b.side('wall', x0, 0, recess, 0, top, 1); b.side('wall', x1, 0, recess, 0, top, -1); b.flat('wall', x0, x1, 0, recess, top, -1);
  if (open) {
    // Shops stay lit (a low seed); the seed also picks the room seen inside (materials.ts), per lot without using the lot's streams.
    b.window = [(lot.seed % 997) / 997 * .2, WINDOW_KIND.shop]; b.colour.set('#6a5a48');
    b.front('glass', x0, x1, .12, top, recess);
    // The room itself is the glass's: an eatery or a shop from the interiors atlas (materials.ts), lit from within;
    // the earlier tubes and shelves of glowing boxes before it read as one cream band (refine round 4).
    b.colour.copy(frame);
    for (let i = 0, n = Math.max(2, Math.round((x1 - x0) / 1.1)); i <= n; i++) {
      const m = x0 + (x1 - x0) * i / n;
      b.box('metal', m - .03, m + .03, 0, top, recess - .06, recess - .01, 'bkt');
    }
    b.box('metal', x0, x1, top - .08, top, recess - .06, recess - .01, 'bk');
    const centre = new THREE.Vector3((x0 + x1) / 2, top - .3, -.6), aim = new THREE.Vector3((x0 + x1) / 2, .2, -2.4);
    fixtures.push({ position: x.b.world(centre), target: x.b.world(aim) });
    frontPool(x, x0, x1, 1);
  } else {
    // Roll-down shutter: ribbed steel in its box.
    // Darker steel than before: under a street lamp a pale shutter blazed as a blank board (refine round 4).
    b.colour.copy(colour(random, ['#6a6e70', '#5e6264', '#4f5a55', '#6e6a62']));
    b.front('metal', x0, x1, 0, top, .06);
    b.colour.multiplyScalar(.7);
    for (let y = .3; y < top - .1; y += .32) b.box('metal', x0, x1, y, y + .05, .02, .06, 'bkt');
  }
}


/**
 * Pavement life before a street-front shop: a lit phone booth, a red post
 * box, a lit standing sign (電飾看板), potted plants, or, in Kanda, a
 * bookseller's cart of spines as along Jimbocho's Yasukuni-dori.
 */
function streetFurniture(x: Context, w: number, books: boolean): void {
  const { b, lot, random } = x;
  if (lot.row !== 1 || x.detail !== 2 || lot.clearance < 2.6) return;
  const apron = -(lot.clearance - 2.15), px = (random() - .5) * Math.max(0, w - 2.4), roll = random();
  // Round 25: what it takes of the frontage (the widest piece: the bookcart and its sign, a pair of planters).
  const reach = books ? [-.85, 1.3] : roll < .12 ? [-.48, .48] : roll < .22 ? [-.28, .28] : roll < .55 ? [-.3, .3] : roll < .75 ? [-.7, .7] : null;
  if (reach) x.pavement = [px + reach[0]!, px + reach[1]!];
  if (books) {
    const z = Math.max(apron + .2, -1.4);
    b.colour.set('#6a4a30'); b.box('wall', px - .85, px + .85, 0, .75, z, z + .6);
    for (let i = 0; i < 14; i++) {
      const bx = px - .8 + i * .115;
      b.colour.copy(colour(random, ['#7a2a2a', '#2e4f7a', '#c8b07a', '#3e6a4a', '#e8e0d0', '#5a3a6a']));
      b.box('wall', bx, bx + .1, .75, .97 + random() * .08, z + .05, z + .55, 'b');
    }
    b.print = printSlice(signPrint('vertical', signIndex('vertical', '古書')), .3, .7); b.colour.set('#ffffff');
    b.front('sign', px + .9, px + 1.3, .2, .9, z - .02);
    return;
  }
  if (roll < .12) {
    // A lit public phone booth under its green roof.
    const z = apron + .1;
    b.colour.set('#8a8e8a'); b.box('metal', px - .45, px + .45, 0, .12, z, z + .9);
    if (isRealPicture()) { realPhoneBooth(x, px, z); return; }
    b.colour.set('#cfe6da');
    b.front('lamp', px - .42, px + .42, .15, 2.1, z, -1);
    b.side('lamp', px - .45, z + .03, z + .87, .15, 2.1, -1); b.side('lamp', px + .45, z + .03, z + .87, .15, 2.1, 1);
    b.colour.set('#3e7a5a'); b.box('metal', px - .48, px + .48, 2.1, 2.35, z - .03, z + .93);
  } else if (roll < .22) {
    if (isRealPicture()) return pillarBox(b, px, yardLevel(lot, x.terrain, px, apron + .35), apron + .35);
    b.colour.set('#c42a24'); b.cylinder('metal', px, 0, apron + .35, .24, 1.15, 10);
    b.colour.set('#2a2224'); b.cylinder('metal', px, 1.15, apron + .35, .28, .1, 10);
  } else if (roll < .55) {
    const z = apron + .2, board = boardWord(x, pickSign(x.b.signs, 'vertical', random));
    if (board < 0) return;
    b.colour.set('#3a3a3c'); b.box('metal', px - .3, px + .3, 0, .95, z, z + .06, 'b');
    b.print = printSlice(signPrint('vertical', board), .25, .75); b.colour.set('#ffffff');
    b.front('sign', px - .26, px + .26, .1, .9, z - .01);
  } else if (roll < .75) {
    const first = random(), second = random();
    if (b.frontage?.garden(px, 0, apron + .4, first < .5, lot.seed, 1.15, 1.04 + second * .19)) return;
    for (const dx of [-.4, .4]) {
      b.colour.set('#8a4a32'); b.box('stone', px + dx - .22, px + dx + .22, 0, .42, apron + .2, apron + .6);
      b.colour.set('#3e5a32'); b.box('ground', px + dx - .3, px + dx + .3, .42, .95 + (dx < 0 ? first : second) * .3, apron + .14, apron + .66);
    }
  }
}

/**
 * Round 27 (fifth pass), the real picture: the lit phone booth (電話ボックス) as a booth. The pixel picture's booth is
 * three lamp faces under the roof, which in the photograph read as a plain glowing white block at dawn and at night, the
 * first thing the eye found on the moat-road frontage. Here: an aluminium frame with a kick panel and rails, clear glass
 * (not drawn: the street shows through), the green card phone and its directory on a shelf against the back pane, a
 * ceiling tube, and the green roof. Only the tube and the back pane are lamp faces (they burn when the street's lamps
 * do, the pane at a tenth of the tube); no draw from the lot's streams. z: the booth's front (toward the street).
 */
export function realPhoneBooth(x: Context, px: number, z: number): void {
  const { b } = x, x0 = px - .45, x1 = px + .45, z1 = z + .9, top = 2.1, post = .05;
  if (b.frontage?.phone(px, z)) return;
  b.colour.set('#b4b8b6');
  for (const fx of [x0, x1 - post]) for (const fz of [z, z1 - post]) b.box('metal', fx, fx + post, .12, top, fz, fz + post, 'b');
  // The kick panel round all four sides, a rail at the waist on the sides and back, the head rail all round.
  b.box('metal', x0, x1, .12, .32, z + .01, z1 - .01, 'b');
  b.box('metal', x0 + .01, x1 - .01, 1.0, 1.04, z + post, z1 - post, 'b');
  b.box('metal', x0, x1, top - .08, top, z, z1, 'b');
  // The back pane, lit by the tube (frosted, a little green: the booth's light), and the tube under the roof.
  b.colour.setRGB(.12, .155, .13); b.front('lamp', x0 + post, x1 - post, .32, top - .08, z1 - .03);
  b.colour.setRGB(1.5, 1.65, 1.55); b.box('lamp', px - .3, px + .3, top - .13, top - .09, z + .4, z + .48, 't');
  // The shelf, the green phone on it and the directory hanging under it.
  b.colour.set('#8e9290'); b.box('metal', px - .3, px + .3, .96, 1.0, z1 - .3, z1 - .03, 'b');
  b.colour.set('#3c7e4c'); b.box('metal', px - .12, px + .12, 1.0, 1.32, z1 - .2, z1 - .03, 'b');
  b.colour.set('#2a2c2c'); b.front('metal', px - .08, px + .08, 1.2, 1.27, z1 - .205);
  b.colour.set('#22242a'); b.box('metal', px - .14, px + .14, .62, .94, z1 - .1, z1 - .04, 'b');
  // The roof: green, as the pixel picture's.
  b.colour.set('#3e7a5a'); b.box('metal', px - .48, px + .48, top, top + .25, z - .03, z1 + .03);
}

/** Where the bars are: neon is thickest in Kanda, the onsen town, the harbour and the backstreets. */
const NIGHTLIFE: ReadonlySet<PeriodDistrict> = new Set(['kanda', 'onsen', 'harbour', 'residential']);
const SHOPPING: ReadonlySet<PeriodDistrict> = new Set(['kanda', 'onsen', 'nikko']);
/** Nobori before a street-front shop and, in some lit windows, a neon sign. */
function shopLife(x: Context, w: number, shopTop: number | null, eave = Infinity): void {
  const { b, lot, extra, toward } = x;
  if (lot.row !== 1 || x.detail !== 2) return;
  // A small lit box sign at the shop's outer edge, clear of its awning (the concept's 酒 box).
  if ((SHOPPING.has(lot.district) || NIGHTLIFE.has(lot.district)) && extra() < .5) boxSign(x, -toward * (w / 2 - .12), 1.7);
  // Round 22: before a front whose painting has its own bicycle, crates or vending machines, the modelled clutter stays
  // away (the same draws, no geometry).
  if (w > 3.2) { b.mute = paintedClutter(x); shopClutter(x, w); b.mute = false; }
  if (shopTop !== null && shopTop > 2.2 && extra() < .3) {
    const px = (extra() - .5) * Math.max(0, w - 2), drawn = neonFor(lot.district, extra, .1);
    const bay = tradeSign() && x.bays.find(item => px >= item.x0 && px <= item.x1);
    const word = bay && windowWords[SHOP_TILES[bay.tile]!.id];
    // Consume the two animation draws even when this trade has no neon.
    const muted = b.mute;
    if (bay && (!word || bay.x1 - bay.x0 < 1.5)) b.mute = true;
    const cx = bay ? Math.max(bay.x0 + .7, Math.min(bay.x1 - .7, px)) : px;
    windowNeon(b, cx, shopTop - .95, word ? neonIndex(word) : drawn, extra, .35);
    b.mute = muted;
  }
  let flags = 0;
  if (lot.clearance >= 2.6 && extra() < (SHOPPING.has(lot.district) ? .65 : .3)) {
    const apron = -(lot.clearance - 2.15) + .15;
    flags = 1 + Math.floor(extra() * 2);
    let last: number | undefined;
    for (let i = 0; i < flags; i++) {
      // The lamp posts carry the club's cloth. Beside one, a shop's own copy read as the same banner twice.
      const drawn = noboriFor(lot.district, extra, isRealPicture() ? 0 : undefined), cloth = isRealPicture() ? besideNobori(lot.district, drawn, last) : drawn;
      nobori(b, w / 2 - .4 - i * .8, apron, cloth, extra, toward);
      last = cloth;
    }
  }
  if (kerbSigns.value > 0) kerbBoards(x, w, eave, flags > 0);
}

/**
 * Round 25 (shop-light.ts): a lit front's warm pool on the pavement before it, out to the kerb, on the frontage only
 * (not on a plinth or a slope, whose pavement tilts away under a flat pool). `level`: 1 a shop's light.
 */
/**
 * Round 27 (CITY): a front's bays' pools, run by run (poolRuns); in the real picture each run one trade's light colour
 * (shop-light.ts tradeHue), so a pharmacy's cool white, an izakaya's red and a greengrocer's green-white each lie on the
 * pavement before their own bays. Elsewhere exactly the runs as before.
 */
function bayPools(x: Context, levelOf: (tile: number) => number): void {
  if (!isRealPicture()) { for (const run of poolRuns(x.bays.map(item => ({ ...item, level: levelOf(item.tile) })))) frontPool(x, run.x0, run.x1, run.level); return; }
  const hues = new Map<number, { x0: number; x1: number; level: number }[]>();
  for (const item of x.bays) {
    const hue = tradeHue(SHOP_TILES[item.tile]?.id ?? ''), list = hues.get(hue) ?? [];
    list.push({ x0: item.x0, x1: item.x1, level: levelOf(item.tile) }); hues.set(hue, list);
  }
  for (const [hue, spans] of hues) for (const run of poolRuns(spans)) frontPool(x, run.x0, run.x1, run.level, hue);
}
function frontPool(x: Context, x0: number, x1: number, level: number, hue = 0): void {
  const { lot } = x;
  if (shopPools.value <= 0 || lot.row !== 1 || x.detail !== 2 || lot.clearance < 2 || lot.rise > .08) return;
  // The lot's frame stands 0.1 m over its highest grade (lot.base + lot.rise; the urban ground), which lies 0.08 m below
  // the road (urban-ground.ts HEIGHT_OFFSET): the road at the lot's uphill end is 0.02 m below the frame. The pool is laid
  // for that end, so on a gentle grade its strips float at most `rise` over the walk at the downhill end rather than sink
  // under it at the uphill end (review of round 25: laid for the downhill end, a third of the lots buried their walk light).
  // GFX-CITY-2 (level 2): laid on the drawn kerb where the builder knows the road (shop-light.ts poolKerb).
  const road = x.road;
  shopPool(x.b, x0, x1, lot.clearance, -.02, level, road && shopPools.value > 1 ? poolKerb(road, lot) : undefined, hue);
}
/** A painted traditional front's pool: a shop's light, a lit lattice's (a teahouse, a home) softer, none before a shutter. */
function paintedPool(x: Context, x0: number, x1: number): void {
  const level = (tile: number) => SHOP_TILES[tile]!.id === 'shutter' ? 0 : SHOP_ROOM_KINDS[tile] === 1 ? 1 : SHOP_TILES[tile]!.lattice ? .4 : 0;
  // GFX-CITY-2 (poolBays): bay by bay, each run of lit bays at its brightest bay's light; before, the first tile's for the whole front.
  if (poolBays.value > 0) { bayPools(x, level); return; }
  if (x.tile < 0 || SHOP_TILES[x.tile]!.id === 'shutter') return;
  frontPool(x, x0, x1, level(x.tile));
}

/**
 * Round 25 (kerb-signs.ts): the shop's own word at the eye line and on the pavement, both turned to the street's two
 * directions, so the chase camera reads them front on where it sees the fascia and the painted front at a slant: a
 * board hung from a bracket above the heads (吊り看板), up to `eave`, at the shop's edge toward approaching drivers (at
 * its far edge its own awning hid it), and a standing A-board (立て看板) on the pavement at its far edge, under the
 * awning's line. Only before an open painted shop; nobori at that edge and pavement furniture keep the pavement. The
 * lot's own stream, so the rest of the street is as it was.
 */
function kerbBoards(x: Context, w: number, eave: number, flags: boolean): void {
  const { b, lot, toward } = x;
  if (x.tile < 0 || SHOP_ROOM_KINDS[x.tile] !== 1 || w < 3.6) return;
  const own = seeded(hashInts(lot.seed, 2512, 5)), tile = SHOP_TILES[x.tile]!, named = SHOP_BOARD_WORDS[tile.id];
  // The shop's own trade (its painting's, else its fascia's), or an upstairs tenant's over a Shōwa front; never a place name
  // or another shop's trade.
  const word = kerbWord(tile.id, named ? signIndex('vertical', named) : -1, x.fascia, tile.set === 'showa', b.signs?.vertical ?? null,
    SIGN_COUNTS.vertical, verticalIndex, own());
  if (word < 0) return;
  const slice = verticalWordSlice(word, 16, .3), print = printSlice(signPrint('vertical', word), slice[0], slice[1]);
  // Kyoto's, Nara's and Aizu's boards hang in timber, Tokyo's in black steel.
  const timber = b.signs === SIGN_REGIONS.kyoto || b.signs === SIGN_REGIONS.nara || b.signs === SIGN_REGIONS.aizu;
  const hang = own() < .8, stand = own() < .65, edge = -toward;
  // The board at the far end belongs to a different tenant. Use its
  // lettering if present, otherwise leave that window unobstructed.
  function endBoard(side: number) {
    if (!tradeSign() || x.bays.length < 2 || side > 0) return { print, slice, label: verticalWord(word) };
    const label = shopAtEnd(x, side, bladeWords);
    if (!label) return;
    const index = verticalIndex(label), crop = verticalWordSlice(index, 16, .3);
    return { print: printSlice(signPrint('vertical', index), crop[0], crop[1]), slice: crop, label };
  }
  const nearBoard = endBoard(toward), farBoard = endBoard(edge);
  if (hang && nearBoard) {
    const px = toward * (w / 2 - .1), y0 = Math.max(1.85, Math.min(2.05, eave - .95)), size = boardSize(nearBoard.slice, .62, Math.min(1.45, eave - .15 - y0));
    if (size.height >= .5 && !tradeBox(b, lot, nearBoard.label, px, y0, size.width, size.height)) {
      const z0 = -.2, z1 = z0 - size.width, y1 = y0 + size.height;
      b.colour.set(timber ? '#3b2a20' : '#1f1d20');
      // The bracket arm out from the pier, two rods down to the board, and the board's edge round its print.
      b.box('metal', px - .025, px + .025, y1 + .1, y1 + .15, z1 - .08, 0, 'b');
      for (const z of [z0 - .06, z1 + .06]) b.box('metal', px - .012, px + .012, y1 + .03, y1 + .1, z - .012, z + .012, 'b');
      b.box('metal', px - .035, px + .035, y0 - .03, y1 + .03, z1 - .03, z0 + .03, 'b');
      b.print = nearBoard.print; b.colour.set('#ffffff');
      b.side('sign', px - .036, z1, z0, y0, y1, -1); b.side('sign', px + .036, z1, z0, y0, y1, 1);
    }
  }
  const bx = edge * (w / 2 - .45), clear = !x.pavement || bx + .2 < x.pavement[0] || bx - .2 > x.pavement[1];
  if (stand && farBoard && clear && !(flags && edge > 0)) {
    // An A-frame of two boards leaning together, one face toward each direction of the street.
    const size = boardSize(farBoard.slice, .55, 1.02), zIn = -.85, zOut = zIn - size.width, top = .1 + size.height;
    for (const s of [-1, 1] as const) {
      const foot = bx + s * .17, head = bx + s * .03, a = s > 0 ? zIn : zOut, c = s > 0 ? zOut : zIn;
      b.colour.set(timber ? '#4a3626' : '#2e2b2a');
      for (const z of [zIn - .03, zOut + .03]) b.box('metal', foot - .02, foot + .02, 0, .12, z - .02, z + .02, 'b');
      b.print = farBoard.print; b.colour.set('#ffffff');
      b.face('sign', [[foot, .1, a], [foot, .1, c], [head, top, c], [head, top, a]], [s * .99, .14, 0]);
    }
    b.colour.set(timber ? '#4a3626' : '#2e2b2a'); b.box('metal', bx - .04, bx + .04, top - .02, top + .03, zOut, zIn, 'b');
  }
}

function shophouse(x: Context): void {
  // Aizu's merchant streets mix shop-kura and Taishō brick shops among their shophouses.
  const aizu = x.b.signs === SIGN_REGIONS.aizu && x.lot.storeys <= 3, pick = (hashInts(x.lot.seed, 1986, 17) >>> 0) % 100;
  // Nanokamachi still had working plaster storehouses. Its coordinated retro shopfronts came later.
  const merchant = x.lot.character === 'nanokamachi';
  if (aizu && pick < (merchant ? 35 : 12)) { kura(x); return; }
  if (aizu && pick < (merchant ? 50 : 22)) { brickShop(x); return; }
  const { b, lot, random, detail, toward } = x, w = lot.width, d = lot.depth;
  const style = random(), ground = 3.1 + random() * .35, storey = 2.6 + random() * .3;
  const wall = drift(style < .4 ? colour(random, MORTAR) : style < .6 ? colour(random, COPPER) : style < .82 ? colour(random, TILE_WARM) : colour(random, SHEET), random);
  b.pattern = style < .4 ? WALL_PATTERN.plain : style < .82 && style >= .6 ? WALL_PATTERN.tile : style < .6 ? WALL_PATTERN.seams : WALL_PATTERN.sheet;
  const f = facade(random, wall, WINDOW_KIND.home), h = ground + storey * (lot.storeys - 1), front = h + .5 + random() * .7;
  // Kanban-kenchiku: a flat false front over a pitched roof. Behind a copper front the flanks and back are painted
  // iron sheet, as such shops' sides were (finish pass, round ten: they stood as clean grey ribbed slabs).
  const front0 = b.pattern;
  if (front0 === WALL_PATTERN.seams) b.pattern = WALL_PATTERN.sheet;
  shell(x, f, w, d, h, false, false);
  b.pattern = front0;
  b.colour.copy(wall); b.box('wall', -w / 2, w / 2, h, front, 0, .15, 'b');
  b.colour.copy(f.trim); b.box('wall', -w / 2 - .05, w / 2 + .05, front - .18, front, -.12, 0, 'bk');
  if (style >= .4 && style < .6 && detail) for (let k = 1; k < 4; k++) b.box('wall', -w / 2, w / 2, h + k * (front - h) / 4, h + k * (front - h) / 4 + .05, -.05, 0, 'bk');
  b.colour.copy(colour(random, ['#4f5357', '#6a4038', '#3f4f5a', '#5a5850']));
  const rise = 1.1 + random() * .6;
  roofCraft(x, h, rise, .3);
  b.gableRoof('roof', -w / 2 + .05, w / 2 - .05, .3, d, h, rise, .3);
  b.colour.copy(shade(wall, .9)); b.gableEnds('wall', -w / 2, w / 2, .3, d, h, isRealPicture() ? rise : 1.1);
  dwellingEnd(x, h - storey, h, false, rise);
  if (traditionalFront(x)) b.kit(() => timberGable(b, lot, h, rise, .3, .3, -.05));
  // Most shops on the shopping streets are still open after dark (the concept's street is one lit shop after another).
  const open = random() < (SHOPPING.has(lot.district) ? .9 : .72), fasciaTop = ground - .05, shopTop = ground - .75;
  b.colour.copy(wall); b.front('wall', -w / 2, w / 2, shopTop, ground, 0);
  b.front('wall', -w / 2, -w / 2 + .25, 0, shopTop, 0); b.front('wall', w / 2 - .25, w / 2, 0, shopTop, 0);
  shopfront(x, -w / 2 + .25, w / 2 - .25, shopTop, open);
  // The shop's name on its fascia, or printed across a canvas awning mounted there instead; the same draws in the
  // same order as before, and the shopping streets' other open shops take an awning from their own stream.
  const shop = pickSign(x.b.signs, 'fascia', random), own = random() < .55;
  paintShop(x, fasciaTitle(shop));
  // An eatery on the shopping street hangs its noren rather than taking the street's extra awning (a steep awning
  // hides the doorway, and the noren with it).
  const eatery = open && detail === 2 && norenFor(fasciaTitle(shop)) >= 0;
  const cloth = own ? { depth: .9 + random() * .5, tint: colour(random, AWNINGS) }
    : open && SHOPPING.has(lot.district) && !eatery && x.extra() < .5 ? { depth: .9 + x.extra() * .5, tint: colour(x.extra, AWNINGS) } : null;
  if (cloth) awning(x, -w / 2 + .3, w / 2 - .3, fasciaTop, cloth.depth, cloth.tint, awningFor(fasciaTitle(shop)));
  else fascia(x, -w / 2 + .2, w / 2 - .2, shopTop + .1, fasciaTop, signPrint('fascia', shop));
  if (open && detail === 2 && !cloth) shopNoren(x, shop, -w / 2 + .25, w / 2 - .25, shopTop);
  const windows = Math.max(1, Math.round(w / 2.6));
  const kanban = ordinaryUpper(x) ? kanbanStyle(lot, AUTUMN_TOWNS.has(b.signs) || resortFront(x)) : undefined;
  windowRows(x, f, -w / 2, w / 2, levels(ground, storey, lot.storeys).slice(1).map(v => v), evenColumns(-w / 2, w / 2, windows, Math.min(1.7, w / windows - .6)), .8, 2.15);
  if (detail === 2 && random() < .5) {
    // Balcony rail and a laundry pole across the first floor.
    b.colour.set('#3a3a3c');
    b.box('metal', -w / 2 + .3, w / 2 - .3, ground + .95, ground + 1.0, -.6, -.55, 'bk');
    for (let px = -w / 2 + .3; px <= w / 2 - .3; px += .12) b.box('metal', px - .01, px + .01, ground + .1, ground + .95, -.6, -.58, 'bkt');
    b.box('metal', -w / 2 + .3, w / 2 - .3, ground + .05, ground + .12, -.62, 0, 'k');
    // Potted plants along one end of it (the Tokyo moat repaint fills such balconies), from the lot's own hash stream so the
    // street life after it is unchanged.
    const pots = seeded(hashInts(lot.seed, 1986, 19));
    if (pots() < .55) balconyPlants({ ...x, extra: pots }, -w / 2 + .3, Math.min(w / 2 - .3, -w / 2 + 2.7), ground + .12, .62);
    if (random() < .5) {
      // Washing hung over the rail: shirts and towels, now and then a futon, each its own colour (refine round 4: one
      // big sheet under the street lamp read as a blank board). Its own stream keeps the building as it was.
      const first = colour(random, LAUNDRY), { extra } = x, pattern = b.pattern;
      b.pattern = WALL_PATTERN.plain;
      for (let px = -w / 2 + .5, n = 0; n < 8; n++) {
        const futon = extra() < .12, width = futon ? 1.1 + extra() * .4 : .32 + extra() * .3, drop = futon ? .9 : .42 + extra() * .4;
        if (px + width > w / 2 - .4) break;
        b.colour.copy(n === 0 ? first : colour(extra, LAUNDRY));
        b.front('wall', px, px + width, ground + 1.55 - drop, ground + 1.55, -.66);
        px += width + .1 + extra() * .3;
      }
      b.pattern = pattern;
    }
  }
  else if (!kanban && lot.storeys > 1 && !traditionalFront(x) && (lot.seed >>> 4) % 3 !== 0) {
    // Keep the ends of this bay clear for projecting blades and condensers.
    b.frontage?.upper(lot, 'sash', ground + .025, storey - .1, w - 2.4);
  }
  if (random() < .5) verticalSign(x, toward * (w / 2 - .45), ground + .4, Math.min(front - .1, ground + .4 + 2 + random() * 2.5), .95, 1);
  if (detail === 2) {
    // The shopping and nightlife streets hang lanterns at more doors, rows of red lights down the street as in the
    // user's rain-night concept (their own stream, so the building is unchanged).
    if (random() < .3 || (SHOPPING.has(lot.district) || NIGHTLIFE.has(lot.district)) && x.extra() < .8) lanterns(x, 0, shopTop - .05, Math.min(1.2, w / 3));
    if (random() < .3) { b.mute = paintedClutter(x); vending(x, toward * (w / 2 - .7)); b.mute = false; }
    if (random() < .5) acUnit(x, -toward * (w / 2 - .7), ground + .3, 0);
  }
  if (random() < .6) rooftopAntenna(x, w, d, h + 1.2, h + rise, (d + .3) / 2);
  streetFurniture(x, w, lot.district === 'kanda' && random() < .25);
  shopLife(x, w, open ? shopTop : null, ground + .45);
  if (traditionalFront(x)) b.kit(() => {
    merchantFront(b, lot, ground, storey, front, windows, !!kanban);
    if (!resortFront(x)) galleryEnd(b, lot, h);
  });
  else if (!kanban && ordinaryFront(x)) b.kit(() => shopCoping(b, lot, front, front0 === WALL_PATTERN.seams));
  if (kanban) b.kit(() => kanbanFront(b, lot, ground, storey, front, windows, kanban, front0 === WALL_PATTERN.seams));
}
function rooftopAntenna(x: Context, w: number, d: number, h: number, peak: number, ridge: number): void {
  const { b, random, detail } = x;
  if (!detail) return;
  const ax = (random() - .5) * w * .6, az = d * (.4 + random() * .3);
  b.colour.set('#2e2e32');
  if (ordinaryFront(x) && b.roofEquipment?.('yagi', x.lot, ax, peak, ridge, 2.08 + az / d)) return;
  b.box('metal', ax - .03, ax + .03, h - .8, h + 1.8, az - .03, az + .03, 'b');
  for (let k = 0; k < 3; k++) b.box('metal', ax - .55, ax + .55, h + 1.6 - k * .3, h + 1.64 - k * .3, az - .02, az + .02, 'b');
}

/** A plaster wall over x0..x1, y0..y1 on the facade plane, open where `holes` are (each x0, x1, y0, y1, within the wall). */
function wallAround(b: CityMeshBuilder, x0: number, x1: number, y0: number, y1: number, holes: readonly (readonly [number, number, number, number])[]): void {
  const bottom = Math.min(...holes.map(h => h[2])), top = Math.max(...holes.map(h => h[3]));
  b.front('wall', x0, x1, y0, bottom, 0); b.front('wall', x0, x1, top, y1, 0);
  let edge = x0;
  for (const [h0, h1, hy0, hy1] of [...holes].sort((p, q) => p[0] - q[0])) {
    if (h0 > edge) b.front('wall', edge, h0, bottom, top, 0);
    if (hy0 > bottom) b.front('wall', h0, h1, bottom, hy0, 0);
    if (hy1 < top) b.front('wall', h0, h1, hy1, top, 0);
    edge = h1;
  }
  if (x1 > edge) b.front('wall', edge, x1, bottom, top, 0);
}
/** The four reveal faces of a rectangular opening, `depth` deep into the wall. */
function reveals(b: CityMeshBuilder, x0: number, x1: number, y0: number, y1: number, depth: number): void {
  b.side('wall', x0, 0, depth, y0, y1, 1); b.side('wall', x1, 0, depth, y0, y1, -1);
  b.flat('wall', x0, x1, 0, depth, y1, -1); b.flat('wall', x0, x1, 0, depth, y0, 1);
}
/**
 * Inuyarai (犬矢来): the curved bamboo fence that sweeps out from a machiya's base, a quarter-ellipse 0.9 m high and half
 * a metre out at the ground, its slats drawn by the wall finish's vertical seams.
 */
function inuyarai(b: CityMeshBuilder, x0: number, x1: number, tint: THREE.Color): void {
  if (x1 - x0 < .4) return;
  b.pattern = WALL_PATTERN.seams; b.colour.copy(tint);
  const steps = 4, point = (i: number) => { const a = i / steps * Math.PI / 2; return { y: .9 * Math.sin(a), z: -.5 * Math.cos(a) - .02 }; };
  for (let i = 0; i < steps; i++) {
    const p = point(i), q = point(i + 1), m = (i + .5) / steps * Math.PI / 2;
    b.face('wall', [[x0, p.y, p.z], [x1, p.y, p.z], [x1, q.y, q.z], [x0, q.y, q.z]], [0, Math.sin(m) * .5, -Math.cos(m) * .9]);
  }
  b.pattern = WALL_PATTERN.plain;
}

/**
 * Namako-kabe (海鼠壁): black square tiles set diagonally, their joints raised in white plaster, over x0..x1, y0..y1 on
 * the facade plane: the dark field, then the white joints as thin strips along both diagonals, clipped to the panel.
 */
function namako(b: CityMeshBuilder, x0: number, x1: number, y0: number, y1: number, z = -.03): void {
  b.colour.set('#2b2c30'); b.front('wall', x0, x1, y0, y1, z);
  b.colour.set('#e8e4da');
  const pitch = .3, half = .018;
  for (const slope of [1, -1]) {
    // Lines y - slope * x = c across the panel, each clipped to the rectangle and drawn as a thin parallelogram.
    const cs = [y0 - slope * x1, y0 - slope * x0, y1 - slope * x0, y1 - slope * x1];
    for (let c = Math.ceil(Math.min(...cs) / pitch) * pitch; c <= Math.max(...cs); c += pitch) {
      const ends: [number, number][] = [];
      for (const px of [x0, x1]) { const py = slope * px + c; if (py >= y0 && py <= y1) ends.push([px, py]); }
      for (const py of [y0, y1]) { const px = (py - c) / slope; if (px > x0 && px < x1) ends.push([px, py]); }
      if (ends.length < 2) continue;
      const [[ax, ay], [bx, by]] = ends as [[number, number], [number, number]], nx = -slope * half, ny = half;
      b.face('wall', [[ax - nx, ay - ny, z - .01], [bx - nx, by - ny, z - .01], [bx + nx, by + ny, z - .01], [ax + nx, ay + ny, z - .01]], [0, 0, -1]);
    }
  }
}

/**
 * A shop-kura (店蔵) of Aizu-Wakamatsu's Nanokamachi (and Kitakata nearby): a merchant's fireproof storehouse front,
 * thick earthen walls finished in white shikkui, a heavy black-tiled roof with a tall ridge and its end tiles, the white
 * moulded bands under the eaves, small iron-shuttered windows (観音開き) standing open, namako-kabe on the piers and the
 * plinth, and on the street floor the lit shop behind its timber front, its name on a board over the door.
 */
function kura(x: Context): void {
  const { b, lot, random, detail } = x, w = lot.width, d = lot.depth, ground = 3.1, h = 6.6;
  const own = seeded(hashInts(lot.seed, 1986, 11)), plaster = drift(new THREE.Color(own() < .75 ? '#ece8df' : '#2e2c2c'), own, .03);
  const tile = new THREE.Color('#25272b'), timber = drift(new THREE.Color('#3d2f26'), own, .05);
  const f = facade(random, plaster, WINDOW_KIND.home);
  f.flank.copy(shade(plaster, .93));
  shell(x, f, w, d, h, false, false);
  // Street floor: the shop behind a timber front, piers in namako-kabe either side.
  const pier = Math.min(.9, w * .14), shopTop = ground - .55;
  b.colour.copy(timber); b.front('wall', -w / 2 + pier, w / 2 - pier, shopTop, ground, 0);
  if (detail) { namako(b, -w / 2, -w / 2 + pier, 0, ground); namako(b, w / 2 - pier, w / 2, 0, ground); }
  else { b.colour.set('#2b2c30'); b.front('wall', -w / 2, -w / 2 + pier, 0, ground, 0); b.front('wall', w / 2 - pier, w / 2, 0, ground, 0); }
  // Round 21: the shop is a painted timber front (shop-tiles.ts) showing its board's trade; the same draws either way.
  const painted = shopArt.value > 0, shopSeed = random() * .3;
  if (!painted) {
    b.window = [shopSeed, WINDOW_KIND.shop]; b.colour.set('#8a6a48');
    b.front('glass', -w / 2 + pier, w / 2 - pier, 0, shopTop, .6);
  }
  b.colour.copy(shade(timber, .8)); reveals(b, -w / 2 + pier, w / 2 - pier, 0, shopTop, painted ? SHOP_ART_Z : .6);
  if (detail) {
    b.colour.copy(timber);
    if (!painted) for (let px = -w / 2 + pier + .9; px < w / 2 - pier - .3; px += .9) b.box('metal', px - .05, px + .05, 0, shopTop, -.04, .06, 'bkt');
    // The shop's name on a black board over the door (看板), gold lettering.
    const shop = pickSign(x.b.signs, 'fascia', x.extra);
    fascia(x, -w / 2 + pier + .15, w / 2 - pier - .15, shopTop + .05, ground - .08, signPrint('fascia', shop));
    if (painted) {
      x.fascia = fasciaTitle(shop); x.tile = shopTiles(x, -w / 2 + pier, w / 2 - pier, shopTop, SHOP_ART_Z, x.fascia, 'trad', shopSeed, 1.2);
      paintedPool(x, -w / 2 + pier, w / 2 - pier);
    }
    if (detail === 2) shopNoren(x, shop, -w / 2 + pier, w / 2 - pier, shopTop);
  } else if (painted) shopTiles(x, -w / 2 + pier, w / 2 - pier, shopTop, SHOP_ART_Z, '', 'trad', shopSeed, 1.2);
  // A small tiled pent roof (下屋) over the shop front.
  b.colour.copy(tile);
  b.face('roof', [[-w / 2 - .05, ground + .3, 0], [w / 2 + .05, ground + .3, 0], [w / 2 + .05, ground - .05, -.8], [-w / 2 - .05, ground - .05, -.8]], [0, .92, -.39]);
  if (detail) { b.colour.copy(tile).multiplyScalar(.75); b.box('roof', -w / 2 - .07, w / 2 + .07, ground - .15, ground - .03, -.86, -.76, 'bk'); }
  // The upper storey: thick white plaster, small windows with their iron shutters standing open.
  b.colour.copy(plaster);
  const windows = w < 7 ? [0] : [-w / 4 + .2, w / 4 - .2], ww = .95, wy0 = ground + 1.15, wy1 = wy0 + .95;
  wallAround(b, -w / 2, w / 2, ground + .3, h - .55, windows.map(c => [c - ww / 2, c + ww / 2, wy0, wy1] as const));
  const floorSeed = random();
  windows.forEach(c => {
    b.colour.copy(shade(plaster, .82)); reveals(b, c - ww / 2, c + ww / 2, wy0, wy1, .4);
    b.window = [floorSeed * .3 + own() * .7, WINDOW_KIND.home]; b.colour.copy(f.glass);
    b.front('glass', c - ww / 2, c + ww / 2, wy0, wy1, .4);
    if (!detail) return;
    // The thick moulded surround, and the two heavy leaves open flat against the wall either side (観音開き).
    b.colour.copy(plaster).multiplyScalar(.96);
    b.box('wall', c - ww / 2 - .18, c + ww / 2 + .18, wy0 - .14, wy0, -.16, 0, 'bk'); b.box('wall', c - ww / 2 - .18, c + ww / 2 + .18, wy1, wy1 + .16, -.16, 0, 'bk');
    b.box('wall', c - ww / 2 - .18, c - ww / 2, wy0, wy1, -.16, 0, 'bk'); b.box('wall', c + ww / 2, c + ww / 2 + .18, wy0, wy1, -.16, 0, 'bk');
    b.colour.set('#2a2a2e');
    b.box('wall', c - ww - .2, c - ww / 2 - .2, wy0 + .02, wy1 - .02, -.22, -.12, 'bk'); b.box('wall', c + ww / 2 + .2, c + ww + .2, wy0 + .02, wy1 - .02, -.22, -.12, 'bk');
  });
  // The moulded bands (鉢巻) under the eaves, two steps out.
  if (detail) {
    b.colour.copy(plaster); b.box('wall', -w / 2 - .12, w / 2 + .12, h - .55, h - .3, -.18, 0, 'bk');
    b.colour.copy(plaster).multiplyScalar(.95); b.box('wall', -w / 2 - .25, w / 2 + .25, h - .3, h - .08, -.32, 0, 'bk');
    // The plinth in namako-kabe below the shop front's piers is drawn with them; a low one runs under the flank too.
  }
  // The heavy black-tiled roof, short eaves, its tall ridge with end tiles (鬼瓦).
  const rise = 2.3, overhang = .5;
  b.frontage?.eaves(lot, w + .8, h - rise * overhang / (d / 2 + overhang), overhang, rise, d / 2 + overhang);
  b.colour.copy(tile); b.gableRoof('roof', -w / 2 - .1, w / 2 + .1, 0, d, h, rise, overhang);
  b.colour.copy(plaster); b.gableEnds('wall', -w / 2, w / 2, 0, d, h, rise);
  if (traditionalFront(x)) b.kit(() => timberGable(b, lot, h, rise, overhang, 0, .1));
  if (detail) {
    b.colour.copy(tile).multiplyScalar(.85);
    b.box('roof', -w / 2 - .5, w / 2 + .5, h + rise - .1, h + rise + .45, d / 2 - .22, d / 2 + .22, 'b');
    for (const s of [-1, 1]) b.box('roof', s * (w / 2 + .3) - .32, s * (w / 2 + .3) + .32, h + rise - .1, h + rise + .85, d / 2 - .26, d / 2 + .26, 'b');
  }
  streetFurniture(x, w, false);
  shopLife(x, w, shopTop, 2.85);
  if (traditionalFront(x)) b.kit(() => {
    townEaves(b, lot, 1);
    if (lot.clearance > 1.55) crossGable(b, 0, h - .26, -1.17, Math.min(3.85, w * .39), 3.2);
    if (!resortFront(x)) galleryEnd(b, lot, h);
  });
}

/**
 * A Taishō shop of brick or stucco (大正の洋風商家), as Aizu's Nanokamachi street keeps them among its kura, and as the
 * Nanokamachi repaint paints one beside the road where a kura's blank gable stood: two or three storeys of red-brown
 * brick or cream stucco between quoins, tall sash windows under stone lintels, a string course at each floor, a moulded
 * cornice under a parapet with its name panel, and a lit shop at the street behind a canvas awning or a fascia board,
 * with a bracket lamp either side. Its party walls are plain render. Its own stream picks the cladding, so the lot's
 * other draws come in the same order as a shophouse's.
 */
function brickShop(x: Context): void {
  const { b, lot, random, detail } = x, w = lot.width, d = lot.depth, pattern = b.pattern;
  const own = seeded(hashInts(lot.seed, 1986, 23)), storeys = THREE.MathUtils.clamp(lot.storeys, 2, 3);
  const ground = 3.4, storey = 3.1, h = ground + storey * (storeys - 1), stucco = own() < .3;
  const wall = drift(colour(own, stucco ? ['#d8c6a2', '#cfb58e', '#c9bfa6'] : ['#8c3f2c', '#9a4a32', '#7e3a2a', '#a4553a']), own, .03);
  const stone = drift(new THREE.Color('#d6ccb6'), own, .03), quoin = stucco ? shade(wall, .9) : stone;
  const f = facade(random, wall, WINDOW_KIND.home);
  f.flank.copy(drift(new THREE.Color('#c9bb9c'), own, .04));
  b.pattern = WALL_PATTERN.plain;
  shell(x, f, w, d, h, true, false);
  // Upper floors: tall sash windows, two or three to a floor, in brick (or stucco) between the quoins.
  b.pattern = stucco ? WALL_PATTERN.plain : WALL_PATTERN.brick;
  const count = Math.max(2, Math.round((w - 1) / 2.3)), width = Math.min(1.15, (w - 1.2) / count - .5);
  const columns = evenColumns(-w / 2 + .5, w / 2 - .5, count, width), floors = levels(ground, storey, storeys).slice(1);
  windowRows(x, f, -w / 2, w / 2, floors, columns, .85, 2.35, 1);
  b.pattern = WALL_PATTERN.plain;
  if (detail) for (let i = 0; i + 1 < floors.length; i++) {
    const ws = floors[i]! + .85, wh = Math.min(floors[i + 1]! - .2, floors[i]! + 2.35);
    for (const [c, span] of columns) {
      // A stone lintel with its keystone over each window, a sill under it.
      b.colour.copy(stone);
      b.box('wall', c - span / 2 - .14, c + span / 2 + .14, wh, wh + .24, -.12, 0, 'bk');
      b.box('wall', c - span / 2 - .1, c + span / 2 + .1, ws - .14, ws - .04, -.14, 0, 'bk');
      if (detail === 2) b.box('wall', c - .13, c + .13, wh - .04, wh + .32, -.16, 0, 'bk');
    }
  }
  // Quoins up both corners, long and short in turn; a string course over the shop and at each floor.
  b.colour.copy(quoin);
  for (const s of [-1, 1]) for (let k = 0, y = ground; y < h - .05; k++, y += .46) {
    const reach = k % 2 ? .3 : .46, x0 = s < 0 ? -w / 2 - .02 : w / 2 - reach, x1 = s < 0 ? -w / 2 + reach : w / 2 + .02;
    b.box('wall', x0, x1, y, Math.min(h, y + .4), -.1, 0, 'bk');
  }
  b.colour.copy(stone);
  for (const y of floors.slice(0, -1)) b.box('wall', -w / 2 - .03, w / 2 + .03, y - .08, y + .1, -.13, 0, 'bk');
  // The moulded cornice with dentils, the parapet over it with its coping and the shop's name panel at its middle.
  b.box('wall', -w / 2 - .12, w / 2 + .12, h - .06, h + .26, -.42, 0, 'bk');
  if (detail === 2) for (let px = -w / 2 + .15; px < w / 2 - .1; px += .3) b.box('wall', px, px + .14, h - .22, h - .06, -.2, 0, 'bk');
  b.pattern = stucco ? WALL_PATTERN.plain : WALL_PATTERN.brick;
  parapet(x, wall, w, d, h + .26, .82, .2);
  b.pattern = WALL_PATTERN.plain;
  b.colour.copy(stone);
  b.box('wall', -w / 2 - .06, w / 2 + .06, h + 1.08, h + 1.2, -.16, .22, 'bk');
  if (detail) {
    b.box('wall', -Math.min(1.3, w / 4), Math.min(1.3, w / 4), h + .38, h + .98, -.12, 0, 'bk');
    b.box('wall', -.7, .7, h + 1.2, h + 1.46, -.12, .22, 'b');
  }
  // The street floor: the shop between brick piers, under an awning or a fascia board.
  const open = random() < .85, shopTop = ground - .7, pier = .42;
  b.pattern = stucco ? WALL_PATTERN.plain : WALL_PATTERN.brick;
  b.colour.copy(wall);
  b.front('wall', -w / 2, w / 2, shopTop, ground, 0);
  b.front('wall', -w / 2, -w / 2 + pier, 0, shopTop, 0); b.front('wall', w / 2 - pier, w / 2, 0, shopTop, 0);
  b.pattern = WALL_PATTERN.plain;
  shopfront(x, -w / 2 + pier, w / 2 - pier, shopTop, open);
  const shop = pickSign(x.b.signs, 'fascia', random);
  paintShop(x, fasciaTitle(shop));
  if (random() < .6) awning(x, -w / 2 + pier + .05, w / 2 - pier - .05, ground - .12, .95 + random() * .4, colour(random, AWNINGS), awningFor(fasciaTitle(shop)));
  else fascia(x, -w / 2 + pier + .1, w / 2 - pier - .1, shopTop + .1, ground - .12, signPrint('fascia', shop));
  if (detail === 2 && open) {
    // Bracket lamps either side of the shop, lit through the evening.
    for (const s of [-1, 1]) {
      const px = s * (w / 2 - pier / 2);
      b.colour.set('#2e2a28'); b.box('metal', px - .03, px + .03, ground - .05, ground + .02, -.42, 0, 'b');
      b.colour.set('#ffd08a'); b.box('lamp', px - .1, px + .1, ground - .42, ground - .05, -.5, -.3, 'b');
      b.beacon(px, ground - .24, -.4, 1.4, .95, .5, .35);
    }
  }
  b.pattern = pattern;
  streetFurniture(x, w, false);
  shopLife(x, w, open ? shopTop : null, ground - .5);
}

/**
 * Kyō-machiya (京町家), and their kin in Nara-machi and Aizu: a narrow two-storey timber townhouse with its eaves to the
 * street. The ground floor is a lit room behind a fine timber lattice (千本格子) with a curved bamboo inuyarai at its
 * foot and a noren in its doorway; a tiled pent roof (一文字瓦の庇) runs across under the upper floor; the upper floor is
 * slatted plaster (虫籠窓), a lit wooden lattice band with bamboo blinds, or glazed windows behind a railing; and the
 * main roof carries a ridge cap. The Gion and Nara-machi repaints line whole streets with them.
 */
function machiya(x: Context): void {
  // Aizu's merchant streets (its own sign pools) line up shop-kura where other towns have machiya.
  // Aizu's merchant streets line up shop-kura, and here and there a Taishō brick shop, where other towns have machiya.
  const aizu = (hashInts(x.lot.seed, 1986, 13) >>> 0) % 100;
  if (x.b.signs === SIGN_REGIONS.aizu && aizu < 45) { kura(x); return; }
  if (x.b.signs === SIGN_REGIONS.aizu && aizu < 65) { brickShop(x); return; }
  const { b, lot, random, detail } = x, w = lot.width, d = lot.depth, ground = 3;
  const gallery = lot.character === 'gion' && traditionalFront(x);
  const supper = traditionalFront(x) && supperHouse(lot);
  const h = supper ? 8.32 : ground + (gallery ? 3.35 + (lot.seed % 4) * .12 : 2.5);
  const wood = drift(new THREE.Color('#4a3a30'), random, .06), plaster = drift(colour(random, ['#d9cfbd', '#cfc5b1', '#3a3430']), random);
  const f = facade(random, plaster, WINDOW_KIND.home);
  shell(x, f, w, d, h, false, false);
  // The new detail draws from the lot's own hash, so the building's streams (and everything after it) stay as they were.
  const own = seeded(hashInts(lot.seed, 1986, 7)), upperStyle = own(), blinds = own() < .55, tile = new THREE.Color('#3c3f45');
  // Kyoto's teahouses and many of its townhouses wear bengara (紅殻): red-ochre lattices and timber, and on some a red
  // plaster wall, as the Gion cutscenes paint Hanamikoji's ochaya.
  if (x.b.signs === SIGN_REGIONS.kyoto && own() < (lot.character === 'gion' ? .72 : .45)) {
    wood.set('#5e231b').multiplyScalar(.9 + own() * .2);
    if (plaster.r > .3) plaster.set(own() < .5 ? '#9a3b2b' : '#e2d6c2');
  }
  // Ground floor: a lit shoji room behind a timber lattice (格子), in a timber frame.
  b.colour.copy(wood);
  b.front('wall', -w / 2, -w / 2 + .5, 0, ground, 0); b.front('wall', w / 2 - .5, w / 2, 0, ground, 0);
  b.front('wall', -w / 2 + .5, w / 2 - .5, ground - .35, ground, 0);
  // Round 21: a painted townhouse front (shop-tiles.ts) in the timber frame, a teahouse's or a home's glowing lattice
  // more often than a shop off the shopping streets, in place of the one lit pane behind modelled bars (which stood as
  // cream stripes at the street's distances). The same draws either way.
  const painted = shopArt.value > 0, groundSeed = random() * .6;
  if (painted) { x.tile = shopTiles(x, -w / 2 + .5, w / 2 - .5, ground - .35, .02, '', 'trad', groundSeed, SHOPPING.has(lot.district) ? 1.2 : 3); paintedPool(x, -w / 2 + .5, w / 2 - .5); }
  else {
    b.front('wall', -w / 2 + .5, w / 2 - .5, 0, .15, 0);
    b.window = [groundSeed, WINDOW_KIND.home]; b.colour.set('#8a7a5c');
    b.front('glass', -w / 2 + .5, w / 2 - .5, .15, ground - .35, .35);
    b.colour.copy(shade(wood, .8));
    b.side('wall', -w / 2 + .5, 0, .35, .15, ground - .35, 1); b.side('wall', w / 2 - .5, 0, .35, .15, ground - .35, -1);
    b.flat('wall', -w / 2 + .5, w / 2 - .5, 0, .35, ground - .35, -1); b.flat('wall', -w / 2 + .5, w / 2 - .5, 0, .35, .15, 1);
    if (detail) {
      for (let px = -w / 2 + .55; px < w / 2 - .5; px += .11) b.box('metal', px, px + .045, .15, ground - .35, .02, .07, 'bkt');
      // The lattice's head and middle rails.
      b.colour.copy(shade(wood, .9));
      b.box('metal', -w / 2 + .5, w / 2 - .5, ground - .5, ground - .42, -.02, .07, 'bk');
      b.box('metal', -w / 2 + .5, w / 2 - .5, 1.25, 1.31, -.02, .07, 'bk');
    }
  }
  // Round 27 (fifth pass), the real picture: an eatery's or a teahouse's rooms over the street are never a dark house's.
  // (Final sweep: after the plain front's block, never between `if (painted)` and its `else`: there the `else` became this
  // line's, and every painted front built the plain one behind it as well, in the pixel and clean pictures too.)
  if (b.shojiMood === 1 && painted && x.tile >= 0 && EVENING_TILES.has(SHOP_TILES[x.tile]!.id)) b.shojiMood = 0;
  // The bamboo inuyarai either side of the central doorway.
  if (detail === 2) {
    const bamboo = drift(new THREE.Color('#5a4630'), own, .08);
    if (!painted) { inuyarai(b, -w / 2 + .55, -.85, bamboo); inuyarai(b, .85, w / 2 - .55, bamboo); }
  }
  // The pent roof between the storeys: a tiled slope, its tile edge and the dark soffit under it.
  b.colour.copy(tile);
  b.face('roof', [[-w / 2 - .1, ground + .25, 0], [w / 2 + .1, ground + .25, 0], [w / 2 + .1, ground - .15, -.9], [-w / 2 - .1, ground - .15, -.9]], [0, .91, -.41]);
  // The deeper town canopy supplies its own tile edge over the pavement.
  if (gallery || !traditionalFront(x) || lot.clearance < 1.8)
    b.frontage?.eaves(lot, w + .2, ground - .15, .9, .4, .9);
  if (detail) {
    b.colour.copy(tile).multiplyScalar(.7);
    b.box('roof', -w / 2 - .12, w / 2 + .12, ground - .27, ground - .13, -.96, -.86, 'bk');
    b.box('roof', -w / 2 - .1, w / 2 + .1, ground + .2, ground + .32, -.06, .04, 'b');
    b.colour.copy(dark(wood)); b.flat('wall', -w / 2 - .1, w / 2 + .1, -.88, 0, ground - .15, -1);
  }
  // The main roof, eaves to the street, with its ridge cap and the street eave's tile edge and soffit.
  const rise = 2.1, overhang = .75, run = d / 2 + overhang, drop = rise * overhang / run;
  roofCraft(x, h, rise, overhang);
  b.frontage?.eaves(lot, w + .9, h - drop, overhang, rise, run);
  b.colour.copy(tile); b.gableRoof('roof', -w / 2, w / 2, 0, d, h, rise, overhang);
  b.colour.copy(plaster); b.gableEnds('wall', -w / 2, w / 2, 0, d, h, rise);
  if (traditionalFront(x)) b.kit(() => {
    timberGable(b, lot, h, rise, overhang);
  });
  dwellingEnd(x, ground, h, true, rise);
  if (detail) {
    b.colour.copy(tile).multiplyScalar(.72);
    b.box('roof', -w / 2 - .5, w / 2 + .5, h + rise - .06, h + rise + .2, d / 2 - .17, d / 2 + .17, 'b');
    b.box('roof', -w / 2 - .45, w / 2 + .45, h - drop - .16, h - drop, -overhang - .06, -overhang + .06, 'bk');
    b.colour.copy(dark(wood)); b.flat('wall', -w / 2 - .45, w / 2 + .45, -overhang, 0, h - drop, -1);
  }
  // The upper floor, consuming the building stream's three draws as its window seeds.
  const floorSeed = random(), seeds = [floorSeed * .25 + random() * .75, floorSeed * .25 + random() * .75];
  const y0 = ground + .25, y1 = h;
  const plastered = ordinaryFront(x) && !gallery && !supper && !resortFront(x) && w >= 4.4 && lot.character !== 'nanokamachi';
  const oval = plastered && upperStyle < .4 && hashInts(lot.seed, 2903) % 4 !== 0;
  if (!gallery && !supper && !oval && upperStyle < .8 && (lot.seed >>> 3) % 3 !== 1)
    b.frontage?.upper(lot, 'koshi', y0 + .055, h - y0 - .28, w - .65);
  if (plastered && hashInts(lot.seed, 2907) % 3 !== 0) b.kit(() => wingWalls(b, lot, plaster, h - drop));
  if (gallery) {
    b.kit(() => gionGallery(b, lot, h));
  } else if (supper) {
    b.kit(() => {
      supperGallery(b, lot, 1, 3.2, 2);
      supperGallery(b, lot, 2, 5.76, 2);
    });
  } else if (upperStyle < .4) {
    // Mushiko-mado: plaster slats over a dim room, one wide opening or two.
    const width = w < 7 ? Math.min(2, w - 2.2) : 1.5, centres = w < 7 ? [0] : [-w / 4 + .1, w / 4 - .1];
    const holes = centres.map(c => [c - width / 2, c + width / 2, 3.85, 4.5] as const);
    b.colour.copy(plaster); wallAround(b, -w / 2, w / 2, y0, y1, holes);
    holes.forEach(([h0, h1, hy0, hy1], i) => {
      if (detail) { b.colour.copy(shade(plaster, .78)); reveals(b, h0, h1, hy0, hy1, .14); }
      b.window = [seeds[i]!, WINDOW_KIND.home]; b.colour.set('#6a5a44');
      b.front('glass', h0, h1, hy0, hy1, .14);
      if (detail) { b.colour.copy(plaster); for (let px = h0 + .05; px < h1 - .05; px += .14) b.box('wall', px, px + .065, hy0, hy1, -.01, .1, 'bkt'); }
      if (oval) b.kit(() => mushikoRim(b, h0, h1, hy0, hy1, plaster));
    });
  } else if (upperStyle < .8) {
    // A lit wooden lattice band across the frontage (二階格子), bamboo blinds (簾) half down over half of them.
    const h0 = -w / 2 + .35, h1 = w / 2 - .35, hy0 = 3.5, hy1 = 4.95;
    b.colour.copy(plaster); wallAround(b, -w / 2, w / 2, y0, y1, [[h0, h1, hy0, hy1]]);
    if (detail) { b.colour.copy(shade(wood, .85)); reveals(b, h0, h1, hy0, hy1, .3); }
    b.window = [seeds[0]!, WINDOW_KIND.home]; b.colour.set('#7a6a52');
    b.shoji = realShoji(); b.front('glass', h0, h1, hy0, hy1, .3); b.shoji = false;
    if (detail) {
      b.colour.copy(wood);
      for (let px = h0 + .06; px < h1 - .04; px += .095) b.box('metal', px, px + .035, hy0, hy1, -.02, .04, 'bkt');
      b.box('metal', h0, h1, hy0, hy0 + .1, -.06, .04, 'bk'); b.box('metal', h0, h1, hy1 - .08, hy1, -.06, .04, 'bk');
      if (blinds) {
        b.pattern = WALL_PATTERN.siding; b.colour.set('#a88a58');
        b.front('wall', h0 + .05, h1 - .05, hy1 - .62, hy1 - .08, -.07);
        b.pattern = WALL_PATTERN.plain;
      }
    }
  } else {
    // Glazed windows behind a timber railing (手摺).
    const width = Math.min(1.6, w / 2 - .5), holes = [[-w / 4 - width / 2, -w / 4 + width / 2, 3.45, 4.9], [w / 4 - width / 2, w / 4 + width / 2, 3.45, 4.9]] as const;
    b.colour.copy(plaster); wallAround(b, -w / 2, w / 2, y0, y1, holes);
    holes.forEach(([h0, h1, hy0, hy1], i) => {
      if (detail) { b.colour.copy(shade(plaster, .78)); reveals(b, h0, h1, hy0, hy1, .16); }
      b.window = [seeds[i]!, WINDOW_KIND.home]; b.colour.copy(f.glass);
      b.shoji = realShoji(); b.front('glass', h0, h1, hy0, hy1, .16); b.shoji = false;
      if (detail) { b.colour.copy(f.frame); b.box('metal', (h0 + h1) / 2 - .025, (h0 + h1) / 2 + .025, hy0, hy1, .1, .14, 'bkt'); }
    });
    if (detail) {
      b.colour.copy(wood);
      b.box('metal', -w / 2 + .25, w / 2 - .25, 4.02, 4.1, -.42, -.34, 'b');
      b.box('metal', -w / 2 + .25, w / 2 - .25, 3.6, 3.66, -.42, -.36, 'b');
      for (let px = -w / 2 + .3; px < w / 2 - .2; px += .62) b.box('metal', px, px + .06, 3.3, 4.1, -.42, -.36, 'b');
    }
  }
  // A noren split in three panels across the doorway, and the lantern beside it (the painted front hangs its own).
  if (random() < .45 && !painted) {
    b.colour.set('#2e3d5c'); const pattern = b.pattern; b.pattern = norenCloth(pattern);
    for (const [p0, p1] of [[-.7, -.25], [-.23, .23], [.25, .7]] as const) b.front('wall', p0, p1, ground - 1.25, ground - .35, -.05);
    b.pattern = pattern;
    // Round 27 (fourth pass, realCity.signage): its trade printed across it (the atlas's noren, by the lot's hash).
    if (realSignage()) b.kit(() => {
      b.print = norenPrint((hashInts(lot.seed, 27, 419) >>> 0) % 12); b.colour.set('#ffffff');
      b.front('awning', -.7, .7, ground - 1.25, ground - .35, -.06);
    });
    b.box('metal', -.78, .78, ground - .37, ground - .33, -.08, -.04, 'b');
  }
  if (detail === 2 && random() < .5 && !gallery) {
    b.colour.copy(dark(wood)); b.box('metal', w / 2 - .62, w / 2 - .58, ground - .5, ground - .38, -.34, -.26, 'b');
    b.colour.set('#ffcf7a'); b.cylinder('lamp', w / 2 - .6, ground - .95, -.3, .17, .45, 8);
    // Round 26, the real picture: the lantern lights the pavement before the door.
    if (realStreetLights()) { frontPool(x, w / 2 - 1.8, w / 2 - .05, .3); b.wallLamp(w / 2 - .6, ground - .73, -.3, .45, x.lot.p); }
  }
  if (!gallery) b.kit(() => realTownSigns(x, w, ground));
  if (traditionalFront(x) && !gallery) b.kit(() => {
    townEaves(b, lot, 2);
    const sign = b.spaRoof?.(lot.seed, lot.side * (w / 2 - 1.24), h);
    const dormer = resortFront(x) && merchantRoof(b, lot, h - drop, !!sign);
    if (!dormer && lot.clearance > 1.55 && (b.signs === SIGN_REGIONS.aizu || lot.seed % 4 === 0))
      crossGable(b, 0, h - .14, -1.26, Math.min(3.5, w * .39), 2.75);
    if (!resortFront(x)) galleryEnd(b, lot, h);
  });
  streetFurniture(x, w, false);
  if (!gallery) shopLife(x, w, null, ground - .2);
}

function zakkyo(x: Context): void {
  const { b, lot, random, detail, toward } = x, w = lot.width, d = lot.depth, storeys = Math.max(3, lot.storeys);
  const ground = 3.5 + random() * .5, storey = 3 + random() * .35, h = ground + storey * (storeys - 1);
  const pick = random(), wall = drift(pick < .45 ? colour(random, TILE_WARM) : pick < .8 ? colour(random, TILE_LIGHT) : colour(random, CONCRETE), random);
  b.pattern = pick < .45 ? WALL_PATTERN.tile : pick < .8 ? WALL_PATTERN.mosaic : WALL_PATTERN.panels;
  const f = facade(random, wall, random() < .5 ? WINDOW_KIND.office : WINDOW_KIND.home);
  f.weathered = true;
  shell(x, f, w, d, h);
  parapet(x, f.trim, w, d, h, .8 + random() * .4);
  const band = random() < .5, floors = levels(ground, storey, storeys).slice(1);
  const panes = band ? Math.max(2, Math.round((w - 1.2) / 1.6)) : Math.max(1, Math.round(w / 3.2));
  // Round 26, the real picture: the punched floors take long window bands too (the target's tiled blocks: rows of
  // rooms behind wide glass, narrow tiled piers between), the same openings and draws, only wider and taller.
  const wide = !band && realBands();
  const columns = band
    ? Array.from({ length: panes }, (_, i) => [-w / 2 + .6 + (w - 1.2) * (i + .5) / panes, (w - 1.2) / panes - .08] as const)
    : evenColumns(-w / 2, w / 2, panes, wide ? w / panes - .3 : Math.min(1.9, w / panes - .9));
  const head = band ? 2.4 : wide ? 2.65 : 2.3;
  windowRows(x, f, -w / 2, w / 2, floors, columns, band ? .85 : wide ? .75 : .9, head, band ? 0 : wide ? 2 : 1);
  if (ordinaryFront(x)) b.kit(() => {
    tenantBands(b, lot, floors, panes, head);
    sunshades(b, lot, floors, head, false);
  });
  // Ground: a lit shop beside a narrow lit lobby with its mailboxes.
  const split = w > 7.5 ? -w / 2 + 1.6 : null, shopTop = ground - .7;
  b.colour.copy(wall); b.front('wall', -w / 2, w / 2, shopTop, ground, 0);
  b.front('wall', w / 2 - .25, w / 2, 0, shopTop, 0); b.front('wall', -w / 2, -w / 2 + .25, 0, shopTop, 0);
  // The shop's open draw is the one shopfront took before, in the same order.
  let open: boolean;
  if (split !== null) {
    open = random() < .8;
    shopfront(x, split + .15, w / 2 - .25, shopTop, open);
    b.colour.copy(wall); b.front('wall', split - .05, split + .15, 0, shopTop, 0);
    b.window = [random() * .5, WINDOW_KIND.lobby]; b.colour.set('#5a5048'); b.front('glass', -w / 2 + .25, split - .05, 0, shopTop - .3, .8);
    b.frontage?.vestibule(lot, split - .7, shopTop);
    b.colour.set('#3a3632'); b.side('wall', -w / 2 + .25, 0, .8, 0, shopTop, 1); b.side('wall', split - .05, 0, .8, 0, shopTop, -1);
    b.flat('wall', -w / 2 + .25, split - .05, 0, .8, shopTop, -1); b.front('wall', -w / 2 + .25, split - .05, shopTop - .3, shopTop, .8);
    // Round 26, the real picture: a bracket lamp over the lobby's door (a warm point at the street every few lots).
    if (detail === 2 && realStreetLights()) { realDoorLamp(x, (-w / 2 + split) / 2, shopTop + .32); frontPool(x, -w / 2 + .25, split - .05, .35); }
  } else { open = random() < .8; shopfront(x, -w / 2 + .25, w / 2 - .25, shopTop, open); }
  const shop = pickSign(x.b.signs, 'fascia', random), own = random() < .35;
  paintShop(x, fasciaTitle(shop));
  const eatery = open && detail === 2 && norenFor(fasciaTitle(shop)) >= 0;
  const cloth = own ? { depth: 1 + random() * .4, tint: colour(random, AWNINGS) }
    : SHOPPING.has(lot.district) && !eatery && x.extra() < .4 ? { depth: 1 + x.extra() * .4, tint: colour(x.extra, AWNINGS) } : null;
  if (cloth) awning(x, (split ?? -w / 2) + .3, w / 2 - .3, ground - .06, cloth.depth, cloth.tint, awningFor(fasciaTitle(shop)));
  else fascia(x, (split ?? -w / 2) + .2, w / 2 - .2, shopTop + .08, ground - .06, signPrint('fascia', shop));
  if (open && detail === 2 && !cloth) shopNoren(x, shop, (split ?? -w / 2) + .25, w / 2 - .25, shopTop);
  // The tenant tower: one lit panel per upper floor.
  if (random() < .78) verticalSign(x, toward * (w / 2 - .5), ground + .3, h - .3, 1.05 + random() * .3, Math.max(1, storeys - 1));
  // Tenant names on some upper windows.
  if (detail) for (let floor = 0; floor < storeys - 1; floor++) if (random() < .3) {
    const y = ground + floor * storey + 1.35;
    b.print = printSlice(signPrint('fascia', pickSign(x.b.signs, 'fascia', random)), .45, 1); b.colour.set('#d8d8d8');
    b.front('sign', -w / 2 + .9, Math.min(w / 2 - .9, -w / 2 + 4.4), y, y + .5, -.02);
  }
  if (detail && random() < .4) for (let floor = 1; floor < storeys - 1; floor++) if (random() < .45) acUnit(x, -toward * (w / 2 - .7), ground + floor * storey - .1, 0);
  if (detail === 2 && random() < .25) { b.mute = paintedClutter(x); vending(x, -toward * (w / 2 - .7)); b.mute = false; }
  if (detail === 2 && (random() < .2 || (NIGHTLIFE.has(lot.district) || SHOPPING.has(lot.district)) && x.extra() < .8)) lanterns(x, (split ?? -w / 2) / 2 + w / 4, shopTop - .05, 1);
  const board = random() < .5 ? (random() < .4 ? SORA_BOARDS[Math.floor(random() * SORA_BOARDS.length)]! : pickSign(x.b.signs, 'board', random)) : undefined;
  rooftop(x, w, d, h, { billboard: board });
  streetFurniture(x, w, false);
  // Bars and clubs hang neon at the corner: a tall vertical sign, or blades floor above floor; a rooftop neon where no billboard stands.
  const { extra } = x, night = NIGHTLIFE.has(lot.district) ? .5 : .16;
  if (detail && storeys >= 3 && extra() < night * .7)
    verticalNeon(b, -toward * (w / 2 - .25), ground + .5, Math.min(h - ground - .8, 4.4), vneonFor(lot.district, extra), extra);
  else if (detail) for (let floor = 0; floor < storeys - 1; floor++) if (extra() < night)
    neonBlade(b, -toward * (w / 2 - .2), floors[floor]! + (band ? 2.5 : 2.4), 1.7, neonFor(lot.district, extra), extra);
  if (board === undefined && extra() < night + .15) rooftopNeon(b, w, d, h, neonFor(lot.district, extra, .3), extra, toward);
  shopLife(x, w, null, ground - .1);
  if (detail === 2 && random() < .25) {
    // An exposed escape stair down the flank.
    const sx = -toward * (w / 2 + .6);
    b.colour.set('#4a4a4e');
    for (let floor = 1; floor < storeys; floor++) {
      const y = ground + (floor - 1) * storey;
      b.box('metal', sx - .55, sx + .55, y - .08, y, d * .45, d * .45 + 1.4, 'b');
      b.box('metal', sx - .55, sx + .55, y + .9, y + .95, d * .45, d * .45 + 1.4, 'b');
    }
    b.box('metal', sx - .05, sx + .05, 0, h, d * .45 - .05, d * .45 + .05, 'b');
  }
}

/** Round 27: the boutique's photographed hall (shop-tiles.ts 'mannequins'; the real shop shader traces its mannequins). */
const BOUTIQUE_TILE = shopTileIndex('mannequins');
/**
 * Round 27 (CITY; the real picture only, PeriodStreetPlan.realBlocks: the owner's decision): the Tokyo start's glass-walled
 * offices of the target photograph. Dark glazed tile on narrow piers and spandrels, each floor a row of tall panes into a lit
 * open-plan office (the glass's interior mapping), over a boutique's plate glass bay after bay with the office's entrance
 * and its lamp at the end nearest approaching drivers ('glass-boutique'), or over a row of shop fronts with a pair of
 * drink machines ('glass-shops'). A planter, a bicycle and a meter cabinet at the pavement line. These lots never stand
 * in the other pictures, so their draws are their own.
 */
function glassOffice(x: Context): void {
  const { b, lot, random, extra, toward } = x, w = lot.width, d = lot.depth, storeys = lot.storeys, boutique = lot.style === 'glass-boutique';
  const ground = boutique ? 5.4 : 4.6, storey = 3.75, h = ground + storey * (storeys - 1);
  const wall = new THREE.Color(boutique ? '#4a4744' : '#6a5a50');
  b.pattern = boutique ? WALL_PATTERN.tile : WALL_PATTERN.mosaic;
  const f = facade(random, wall, WINDOW_KIND.office);
  f.frame.set(boutique ? '#2e2d2f' : '#9a9ea2'); f.glass.set('#283038'); f.weathered = !boutique;
  shell(x, f, w, d, h);
  parapet(x, shade(wall, .82), w, d, h, 1.1, .3);
  // The floors: panes about 2.8 m wide between 0.45 m piers, from half a metre over the floor to 0.45 m under the next.
  const n = Math.max(3, Math.round(w / 3.25));
  windowRows(x, f, -w / 2, w / 2, levels(ground, storey, storeys).slice(1), evenColumns(-w / 2, w / 2, n, w / n - .45), .5, storey - .45, 1);
  if (b.signs === SIGN_REGIONS.kyoto) {
    // The Horikawa office windows are long bands of light. Project each
    // sill over the lower row and tuck a narrow blind under each lintel.
    for (let level = 1; level < storeys; level++) {
      const y = ground + (level - 1) * storey;
      b.tint('#23283b').box('metal', -w / 2, w / 2, y + .17, y + .47, -.36, .01, 'k');
      b.tint('#867064').front('metal', -w / 2, w / 2, y + .41, y + .48, -.38);
      for (let i = 0; i < n; i++) {
        const a = -w / 2 + i * w / n + .225, end = a + w / n - .45;
        const drop = hashInts(lot.seed, level, Math.floor(i / 3)) % 5;
        const head = y + storey - .47 - .081 * drop;
        if (drop) b.tint('#a69986').front('wall', a, end, head, y + storey - .445, -.08);
        b.colour.setRGB(.85, .49, .19);
        b.front('lamp', a + .13, end - .13, head - .078, head, -.087);
      }
    }
  }
  // A cornice of the same tile over the top floor.
  b.colour.copy(shade(wall, .9)); b.box('wall', -w / 2 - .15, w / 2 + .15, h - .35, h, -.3, 0, 'bk');
  // The ground floor: polished granite piers and plinth under a dark fascia; bays of plate glass between them.
  const fascia = ground - 1.1, bays = Math.max(3, Math.round(w / 4.8)), lit = (lot.seed % 997) / 997 * .2;
  b.colour.set('#2c2928'); b.front('stone', -w / 2, w / 2, fascia, ground, -.04);
  b.colour.set('#3b3634');
  for (let i = 0; i <= bays; i++) { const px = -w / 2 + w * i / bays; b.box('stone', px - .3, px + .3, 0, fascia, -.14, .4, 'bk'); }
  b.box('stone', -w / 2, w / 2, 0, .24, -.12, .4, 'k');
  const near = toward > 0 ? bays - 1 : 0;
  for (let i = 0; i < bays; i++) {
    const g0 = -w / 2 + w * i / bays + .3, g1 = -w / 2 + w * (i + 1) / bays - .3, mid = (g0 + g1) / 2;
    if (boutique && i === near) {
      // The office's entrance: a lift hall behind glass doors set a metre back, a canopy and a bracket lamp on the pier.
      b.colour.set('#2a2726');
      b.side('wall', g0, 0, 1.1, .24, fascia, 1); b.side('wall', g1, 0, 1.1, .24, fascia, -1); b.flat('wall', g0, g1, 0, 1.1, fascia, -1);
      shopTiles(x, g0, g1, fascia, 1.1, '', 'lobby', lit, 1, 80, shopTileIndex('lifts'), true);
      b.colour.set('#2a2a2c'); b.box('metal', g0 - .2, g1 + .2, fascia - .32, fascia - .14, -1.5, 0, 'k');
      b.colour.set('#ffe2b0'); b.soffit(g0, g1, -1.4, -.1, fascia - .33);
      realDoorLamp(x, toward > 0 ? g1 + .3 : g0 - .3, 2.4, -.14);
      frontPool(x, g0, g1, .6);
    } else {
      shopTiles(x, g0, g1, fascia, .4, '', boutique ? 'lobby' : 'showa', lit, 1, 60 + i, boutique ? BOUTIQUE_TILE : -1, true);
      if (boutique && b.signs === SIGN_REGIONS.kyoto) {
        // Brass-edged display canopy over each section of plate glass.
        b.tint('#242031').box('metal', g0 - .29, g1 + .29, fascia - .05, fascia + .22, -.85, .01, 'k');
        b.tint('#bf995f').front('metal', g0 - .29, g1 + .29, fascia + .12, fascia + .18, -.86);
        b.tint('#ffe2ac').soffit(g0 + .16, g1 - .16, -.76, -.26, fascia - .06);
        b.tint('#534232').box('metal', mid - .039, mid + .039, .24, fascia, -.075, .37, 'bkt');
      }
      if (boutique) for (const bay of x.bays) frontPool(x, bay.x0, bay.x1, 1, tradeHue('mannequins'));
      else bayPools(x, tile => SHUT_TILES.has(SHOP_TILES[tile]!.id) ? 0 : 1);
      // A small lit name board over each shop.
      if (!boutique && x.detail === 2) {
        const word = boardWord(x, pickSign(b.signs, 'vertical', extra));
        if (word >= 0) {
          b.print = printSlice(signPrint('vertical', word), .2, .8); b.colour.set('#ffffff');
          b.front('sign', mid - .9, mid + .9, fascia + .2, fascia + .85, -.06);
        }
      }
    }
    x.fixtures.push({ position: b.world(new THREE.Vector3(mid, fascia - .3, -.6)), target: b.world(new THREE.Vector3(mid, .2, -2.4)),
      hue: boutique && i === near ? 0 : tradeHue(SHOP_TILES[x.bays[0]?.tile ?? -1]?.id ?? '') });
  }
  if (x.detail === 2 && lot.clearance >= 2.6) {
    // The pavement line: a planter of clipped shrubs before a pier, a bicycle by the entrance, a grey meter cabinet.
    const apron = -.75, pier = (k: number) => -w / 2 + w * k / bays;
    for (const k of boutique ? [1, bays - 2] : [2]) {
      if (k <= 0 || k >= bays) continue;
      const height = .95 + random() * .2;
      if (b.frontage?.garden(pier(k), 0, apron, !!(lot.seed & 2), lot.seed + k, 1.23, height * 1.1)) continue;
      b.colour.set('#5a5550'); b.box('stone', pier(k) - .7, pier(k) + .7, 0, .45, apron - .25, apron + .25);
      b.colour.set('#2e4a2a'); b.box('ground', pier(k) - .66, pier(k) + .66, .45, height, apron - .22, apron + .22);
    }
    const end = toward > 0 ? w / 2 : -w / 2;
    if (boutique) {
      bicycle(b, end - toward * 2.2, -.45, new THREE.Color('#2a2a2e'));
      b.colour.set('#8a8c88'); b.box('metal', end - toward * 3.4 - .3, end - toward * 3.4 + .3, 0, 1.25, -.4, -.05, 'b');
    } else realMachines(x, end - toward * 7.4, 2);
  }
  // The company's name across the top, the roof's plant and tank, and red aviation lights on the corners.
  b.print = printSlice(signPrint('board', pickSign(b.signs, 'board', random)), .45, 1); b.colour.set('#ffffff');
  b.front('sign', -Math.min(w * .5, 10) / 2, Math.min(w * .5, 10) / 2, h - 1.35, h - .45, -.32);
  rooftop(x, w, d, h, { tank: true, tower: !boutique });
  if (h > 28) for (const s of [-1, 1]) aviationLight(b, s * (w / 2 - .4), h + 1.3, .4, extra());
}

function office(x: Context): void {
  if (x.lot.style) { glassOffice(x); return; }
  const { b, lot, random, detail } = x, w = lot.width, d = lot.depth, storeys = lot.storeys;
  // A continuous parapet near 31 m around Marunouchi, with varied floor heights beneath it.
  // Kannai's bank street favours stone piers and punched windows over glass curtain walls.
  const cornice = lot.character === 'marunouchi' && lot.row === 1 && storeys > 1;
  const ground = 4.6 + random() * .8, floor = 3.5 + random() * .3;
  const storey = cornice ? (29.9 - ground) / (storeys - 1) : floor, h = ground + storey * (storeys - 1);
  const draw = random(), style = lot.character === 'kannai' ? .35 + .48 * draw : cornice ? .85 * draw : draw;
  const floors = levels(ground, storey, storeys).slice(1);
  const wall = drift(style < .3 ? colour(random, TILE_WARM) : style < .6 ? colour(random, STATELY) : style < .85 ? colour(random, TILE_LIGHT) : new THREE.Color('#5a5650'), random);
  b.pattern = style < .3 ? WALL_PATTERN.tile : style >= .6 && style < .85 ? WALL_PATTERN.mosaic : WALL_PATTERN.panels;
  const f = facade(random, wall, WINDOW_KIND.office);
  f.weathered = style < .85;
  shell(x, f, w, d, h);
  parapet(x, f.trim, w, d, h, .9 + random() * .5, .3);
  let columns: number;
  if (style < .55) {
    // Ribbon windows: horizontal bands between spandrels.
    const module = 1.6 + random() * .4, n = Math.max(3, Math.round((w - 1) / module));
    columns = n;
    windowRows(x, f, -w / 2, w / 2, floors, Array.from({ length: n }, (_, i) => [-w / 2 + .5 + (w - 1) * (i + .5) / n, (w - 1) / n - .1] as const), 1, 2.65, 1);
  } else if (style < .85) {
    // Punched windows in stone or tile, a cornice above (round 26, the real picture: wide openings between narrow piers,
    // the target's rows of lit office floors; the same draws).
    const n = Math.max(3, Math.round(w / 2.6)), wide = realBands();
    columns = n;
    windowRows(x, f, -w / 2, w / 2, floors, evenColumns(-w / 2, w / 2, n, wide ? w / n - .4 : Math.min(1.7, w / n - .8)), wide ? .8 : .95, wide ? 2.85 : 2.55, 1);
    b.colour.copy(f.trim); b.box('wall', -w / 2 - .2, w / 2 + .2, h - .2, h + .25, -.35, 0, 'bk');
  } else {
    // Dark curtain wall on a thin aluminium grid.
    const n = Math.max(4, Math.round(w / 1.8));
    columns = n;
    f.glass.set('#2a3240'); f.frame.set('#9aa0a4');
    windowRows(x, f, -w / 2, w / 2, floors, Array.from({ length: n }, (_, i) => [-w / 2 + w * (i + .5) / n, w / n - .07] as const), .1, storey - .15, 0);
  }
  const fins = detail > 0 && style >= .55 && style < .85 && random() < .5;
  if (fins) {
    // Vertical fins of the 1960s.
    b.colour.copy(f.trim);
    // (Round 26, the real picture: one on every pier between the wide openings, none across the glass.)
    for (let i = 0, n = realBands() ? Math.max(3, Math.round(w / 2.6)) : Math.round(w / 3.2); i <= n; i++) { const px = -w / 2 + w * i / n; b.box('wall', px - .12, px + .12, ground, h, -.55, 0, 'bk'); }
  }
  if (ordinaryFront(x)) b.kit(() => {
    officeBays(b, lot, floors, columns, style < .55, style >= .85, fins);
    if (!fins && style < .85) sunshades(b, lot, floors, style < .55 ? 2.65 : realBands() ? 2.85 : 2.55, true);
  });
  // Lobby: granite piers, a tall lit glass hall and an entrance canopy.
  b.colour.set(random() < .5 ? '#5a4e4a' : '#7a7470');
  b.front('stone', -w / 2, w / 2, ground - .9, ground, -.02);
  const piers = Math.max(3, Math.round(w / 6));
  for (let i = 0; i <= piers; i++) { const px = -w / 2 + w * i / piers; b.box('stone', px - .35, px + .35, 0, ground - .9, -.1, .3, 'bk'); }
  const fitted = new Set<number>();
  if (x.cinema) x.pavement = [-9.65, 9.65];
  b.colour.set('#4a4a50');
  for (let i = 0; i < piers; i++) {
    b.window = [random(), WINDOW_KIND.lobby];
    // Keep the lobby seed draw so both end shops and the rooftop have
    // the same tenants before and after the theatre arrives.
    const g0 = -w / 2 + w * i / piers + .35, g1 = -w / 2 + w * (i + 1) / piers - .35;
    if (x.cinema && i > 0 && i < piers - 1) {
      fitted.add(i);
      // On the tight bend an unbroken 19 m pool would exceed the kerb's
      // depth limit. Cast each of the three tungsten pools separately.
      frontPool(x, g0, g1, .96, 2);
      continue;
    }
    // Round 21: each bay a painted ground floor (shop-tiles.ts lobby tiles: a bank, a reception, a lift hall, a
    // showroom) at its true scale behind the piers, in place of one office room stretched four metres tall in every
    // bay. By the lot's seed, bay by bay; the same draw either way.
    if (shopArt.value > 0 && g1 - g0 >= 2.4) {
      const rooms = b.frontage?.fittedRooms;
      shopTiles(x, g0, g1, ground - .9, .3, '', 'lobby', .05, 1, 50 + i, -1, true, art22() ? { least: .3 } : {});
      if (rooms !== b.frontage?.fittedRooms) fitted.add(i);
      b.colour.set('#4a4a50');
    }
    else b.front('glass', g0, g1, 0, ground - .9, .6);
    // Round 25: a lobby's lit hall lays a softer pool than a shop's (its stone and tubes at half a shop's level).
    frontPool(x, g0, g1, .55);
  }
  b.colour.set('#3a3632'); b.flat('wall', -w / 2, w / 2, 0, .6, ground - .9, -1);
  if (!x.cinema) {
    b.colour.set('#3a3a3c'); b.box('metal', -2.6, 2.6, ground - 1.4, ground - 1.15, -2.4, 0, 'k');
    b.colour.set('#ffe6b8'); b.soffit(-2.4, 2.4, -2.2, -.2, ground - 1.41);
    x.fixtures.push({ position: b.world(new THREE.Vector3(0, ground - 1.5, -1.2)), target: b.world(new THREE.Vector3(0, 0, -3)) });
  }
  if (detail === 2 && realStreetKit()) b.kit(() => officeFront(b, w, ground, piers, floors, style < .55, (lot.seed & 1) === 0, fitted, !x.cinema));
  if (detail === 2 && lot.character === 'kannai' && realStreetKit() && realSignage())
    b.kit(() => bankStreet(b, lot, ground, h, !!x.cinema));
  // The company name across the top.
  if (random() < .7) {
    const nw = Math.min(w * .6, 12);
    b.print = printSlice(signPrint('board', pickSign(x.b.signs, 'board', random)), .45, 1); b.colour.set('#ffffff');
    b.front('sign', -nw / 2, nw / 2, h - 1.3, h - .3, -.38);
  }
  const tower = random() < .6, tank = random() < .5, board = random() < .3 ? pickSign(x.b.signs, 'board', random) : undefined, { extra, toward } = x;
  rooftop(x, w, d, h, { tower, tank, billboard: cornice ? undefined : board !== undefined && extra() < .35 ? SORA_BOARDS[Math.floor(extra() * SORA_BOARDS.length)]! : board });
  // Round 27 (third pass), the real picture: off the office district most tenant offices hang a stacked sign (袖看板) up
  // their front, a panel to a floor's tenant.
  if (realStreetKit() && lot.district !== 'office' && storeys >= 3 && (hashInts(lot.seed, 27, 337) >>> 0) % 100 < 45) b.kit(() =>
    verticalSign({ ...x, random: seeded(hashInts(lot.seed, 27, 341)) }, toward * (w / 2 - .5), ground + .3, Math.min(h - .4, ground + .3 + storey * Math.min(4, storeys - 1)), 1.05, Math.min(4, storeys - 1)));
  // A SORA banner hung down the front; red lights blinking on the tall roofs.
  if (detail && h > 15 && extra() < .2) hangingBanner(b, -toward * (w / 2 - 1.4), h - .5, 1.5, SORA_NOBORI[Math.floor(extra() * SORA_NOBORI.length)]!, extra);
  if (h > 28) for (const s of [-1, 1]) aviationLight(b, s * (w / 2 - .4), h + 1.5, .4, extra());
}

/** Potted plants set out along a balcony between x0 and x1 at floor y, the rail `depth` out (refine round 4: the Tokyo
 * repaints put them on most balconies). Drawn from the detail stream, so the lot's own draws stay put. */
function balconyPlants(x: Context, x0: number, x1: number, y: number, depth: number): void {
  const { b, extra } = x, pots = 1 + Math.floor(extra() * 3);
  for (let k = 0; k < pots; k++) {
    const px = x0 + .3 + extra() * Math.max(x1 - x0 - .6, 0), size = .28 + extra() * .16, z = -depth + .18;
    const pot = colour(extra, ['#8a4a30', '#7a5a48', '#5a5a58', '#a05a38']);
    const leaves = colour(extra, ['#2f5a2c', '#3c6a30', '#28502e', '#4a6a2a', '#56783a']);
    const r = .3 + extra() * .25, top = y + size * 1.1, crown = 1.15 + extra() * .5;
    if (b.frontage?.shrub(px, y, z + size * .5, crown * .91, Math.floor(r * 113))) continue;
    b.colour.copy(pot);
    b.box('wall', px - size / 2, px + size / 2, y, y + size * 1.1, z, z + size, 'bk');
    b.colour.copy(leaves);
    b.box('ground', px - r, px + r, Math.max(top, y + crown - 2 * r), y + crown, z - r * .3, z + size + r * .3, 'bk');
  }
}

function mansion(x: Context): number {
  const { b, lot, random, detail, extra } = x, w = lot.width, d = lot.depth, storeys = lot.storeys;
  const ground = 3.3 + random() * .3, storey = 2.85 + random() * .15, h = ground + storey * (storeys - 1);
  const pastel = random() < .65, wall = drift(pastel ? colour(random, PASTEL) : colour(random, TILE_LIGHT), random);
  b.pattern = !pastel || lot.seed % 2 ? WALL_PATTERN.mosaic : WALL_PATTERN.plain;
  const f = facade(random, wall, WINDOW_KIND.home);
  f.weathered = true;
  shell(x, f, w, d, h);
  parapet(x, f.trim, w, d, h, 1, .25);
  const units = Math.max(2, Math.round(w / 6.2)), unit = w / units, solid = random() < .55, depth = 1.15;
  const rail = new THREE.Color(colour(random, ['#3a3a3c', '#e2e0da', '#6a5a4a']));
  // Upper floors: sliding doors behind balconies, a partition between units.
  for (let floor = 1; floor < storeys; floor++) {
    const y0 = ground + (floor - 1) * storey, y1 = y0 + storey;
    b.colour.copy(f.wall); b.front('wall', -w / 2, w / 2, y1 - .45, y1, 0);
    for (let u = 0; u < units; u++) {
      const ux0 = -w / 2 + u * unit, ux1 = ux0 + unit, door = Math.min(3.2, unit - 1.4), dx = ux0 + .5;
      b.colour.copy(f.wall);
      b.front('wall', ux0, dx, y0, y1 - .45, 0);
      opening(x, f, dx, dx + door, y0 + .05, y1 - .45, 1);
      b.colour.copy(f.wall); b.front('wall', dx, dx + door, y0, y0 + .05, 0);
      if (unit - door > 2.4) {
        // A second, smaller window: the wall closes around it.
        const wx0 = dx + door + .6, wx1 = ux1 - .4;
        b.front('wall', dx + door, wx0, y0, y1 - .45, 0); b.front('wall', wx1, ux1, y0, y1 - .45, 0);
        b.front('wall', wx0, wx1, y0, y0 + 1, 0); b.front('wall', wx0, wx1, y1 - .7, y1 - .45, 0);
        opening(x, f, wx0, wx1, y0 + 1, y1 - .7, 1);
      } else b.front('wall', dx + door, ux1, y0, y1 - .45, 0);
      if (detail && random() < .55) acUnit(x, ux1 - .7, y0 + .12, -.1);
      if (detail && extra() < .6) balconyPlants(x, ux0 + .2, ux1 - 1.2, y0, depth);
      if (detail === 2 && random() < .18) { b.colour.copy(colour(random, ['#f4f0e8', '#f0c8d8', '#c8dcf4', '#f4e4b0'])); b.front('wall', dx + .3, dx + 1.6, y0 + .55, y0 + 1.15, -depth - .08); }
      b.kit(() => realBalcony(x, ux0, ux1, dx, y0, depth, floor, u));
    }
    // The slab and its front: solid parapet or railing.
    b.colour.copy(f.trim); b.box('wall', -w / 2, w / 2, y0 - .18, y0, -depth, 0, 'k');
    if (solid) { b.colour.copy(f.wall); b.box('wall', -w / 2, w / 2, y0, y0 + 1.05, -depth, -depth + .12, 'k'); }
    else {
      b.colour.copy(rail); b.box('metal', -w / 2, w / 2, y0 + 1, y0 + 1.06, -depth, -depth + .05, 'k');
      if (detail) for (let px = -w / 2 + .1; px < w / 2; px += detail === 2 ? .14 : .3) b.box('metal', px, px + .025, y0, y0 + 1, -depth + .01, -depth + .035, 'bkt');
      else { b.colour.copy(shade(rail, .8)); b.front('metal', -w / 2, w / 2, y0, y0 + 1, -depth); }
    }
    b.colour.copy(f.wall);
    for (let u = 0; u <= units; u++) { const px = -w / 2 + u * unit; b.box('wall', px - .09, px + .09, y0, y1 - .45, -depth, 0, 'bk'); }
    if (ordinaryFront(x)) b.kit(() => balconyFront(b, lot, units, y0, depth, solid, y1));
  }
  // Ground: a lit entrance hall, shops or open parking under the slab.
  b.colour.copy(f.wall); b.front('wall', -w / 2, w / 2, ground - .5, ground, 0);
  const hall = (random() - .5) * (w - 4);
  b.window = [random() * .4, WINDOW_KIND.lobby]; b.colour.set('#5a5048'); b.front('glass', hall - 1.3, hall + 1.3, 0, ground - .5, .6);
  b.colour.set('#3a3632'); b.side('wall', hall - 1.3, 0, .6, 0, ground - .5, 1); b.side('wall', hall + 1.3, 0, .6, 0, ground - .5, -1); b.flat('wall', hall - 1.3, hall + 1.3, 0, .6, ground - .5, -1);
  // Round 26, the real picture: the entrance's lamps either side of the hall and their light on the pavement.
  if (detail === 2 && realStreetLights()) { realDoorLamp(x, hall - 1.55, 2.35); realDoorLamp(x, hall + 1.55, 2.35); frontPool(x, hall - 1.6, hall + 1.6, .5); }
  // Round 21: on a shopping street the flats stand over shops (下駄履きマンション): painted fronts (shop-tiles.ts) between
  // piers either side of the hall, most under a canvas awning, where a blank wall ran the length of the block at the
  // pavement. By the lot's seed: the building's draws are as before.
  const arcade = shopArt.value > 0 && lot.typology === 'mansion' && lot.row === 1 && ARCADES.has(lot.district) && hashInts(lot.seed, 2021, 23) % 100 < 85;
  const own = seeded(hashInts(lot.seed, 2021, 31));
  for (const s of [-1, 1]) {
    const a = s < 0 ? -w / 2 : hall + 1.3, c = s < 0 ? hall - 1.3 : w / 2, top = ground - .5, shops = arcade && c - a >= 3.2;
    b.colour.copy(f.wall);
    if (shops) {
      const tall = Math.min(top, 2.75);
      b.front('wall', a, a + .3, 0, top, 0); b.front('wall', c - .3, c, 0, top, 0);
      if (top > tall + .01) b.front('wall', a + .3, c - .3, tall, top, 0);
      shopTiles(x, a + .3, c - .3, tall, 0, '', 'showa', .1, 1, s < 0 ? 41 : 43);
      if (detail === 2 && own() < .75) awning(x, a + .34, c - .34, top - .02, .85 + own() * .4, colour(own, AWNINGS), 0);
    } else b.front('wall', a, c, 0, top, 0);
    if (random() < .5) {
      const sx = s < 0 ? (-w / 2 + hall - 1.3) / 2 : (w / 2 + hall + 1.3) / 2, seed = random();
      if (!shops) { b.window = [seed, WINDOW_KIND.home]; b.colour.copy(f.glass); b.front('glass', sx - 1, sx + 1, .9, ground - 1, -.02); }
    }
  }
  b.print = printSlice(signPrint('fascia', pickSign(x.b.signs, 'fascia', random)), .4, 1); b.colour.set('#ffffff');
  b.front('sign', hall - 1.1, hall + 1.1, ground - .48, ground - .1, -.03);
  x.fixtures.push({ position: b.world(new THREE.Vector3(hall, ground - .7, -.8)), target: b.world(new THREE.Vector3(hall, 0, -2.5)) });
  rooftop(x, w, d, h, { tank: random() < .75 });
  return h;
}

/** Real gives the forecourt to the frontage. The older pictures also draw
 * second-row yards where there is no reserved site between house and street. */
function hasForecourt({ lot, detail }: Context): boolean {
  return lot.clearance > 4 && !lot.blockedForecourt && (isRealPicture() ? lot.row === 1 : detail > 0);
}

function ministry(x: Context): void {
  const { b, lot, random } = x, w = lot.width, d = lot.depth, storeys = lot.storeys;
  const brick = random() < .14, ground = 4.4, storey = 3.7, h = ground + storey * (storeys - 1);
  const wall = drift(brick ? new THREE.Color('#9a4a38') : colour(random, STATELY), random, .03);
  b.pattern = brick ? WALL_PATTERN.brick : WALL_PATTERN.panels;
  const f = facade(random, wall, WINDOW_KIND.office);
  shell(x, f, w, d, h);
  if (brick) {
    // Meiji red brick: a steep slate roof with a stone string course.
    b.colour.set('#3e4448'); b.gableRoof('roof', -w / 2, w / 2, 0, d, h, 4.5, .5);
    b.colour.copy(wall); b.gableEnds('wall', -w / 2, w / 2, 0, d, h, 4.5);
  } else parapet(x, f.trim, w, d, h, 1.1, .35);
  const n = Math.max(6, Math.round(w / 2.9)), floors = levels(ground, storey, storeys).slice(1);
  windowRows(x, f, -w / 2, w / 2, floors, evenColumns(-w / 2, w / 2, n, 1.45), .95, 2.6, 1);
  b.colour.copy(brick ? new THREE.Color('#d8cdb5') : shade(wall, .78));
  b.front('stone', -w / 2, w / 2, 0, ground, -.05);
  for (const y of [ground, h - storey + .4]) b.box('stone', -w / 2 - .15, w / 2 + .15, y - .25, y, -.35, 0, 'bk');
  for (let i = 0; i < n; i++) {
    const px = -w / 2 + w * (i + .5) / n;
    if (Math.abs(px) < 4) continue;
    b.window = [random(), WINDOW_KIND.office]; b.colour.copy(f.glass); b.front('glass', px - .6, px + .6, .9, ground - .8, -.07);
  }
  // A portico of square columns at the centre entrance.
  b.window = [random(), WINDOW_KIND.lobby]; b.colour.set('#4a4a50'); b.front('glass', -3.5, 3.5, 0, ground - .5, -.08);
  b.colour.copy(shade(wall, .9));
  for (let i = 0; i < 5; i++) b.box('stone', -3.8 + i * 1.9 - .3, -3.8 + i * 1.9 + .3, 0, ground + storey, -2.4, -1.8, 'b');
  b.box('stone', -4.4, 4.4, ground + storey, ground + storey + .6, -2.6, 0, 'b');
  x.fixtures.push({ position: b.world(new THREE.Vector3(0, ground - .3, -1)), target: b.world(new THREE.Vector3(0, 0, -4)) });
  if (hasForecourt(x) && isRealPicture()) civicEntrance(b, lot, x.road, x.terrain);
  else if (hasForecourt(x)) {
    // The forecourt: a low stone wall with gate posts behind the sidewalk.
    const front = -(lot.clearance - 2);
    b.colour.set('#8e8a80');
    b.box('stone', -w / 2, -3, -.3, .9, front - .3, front, 'bk'); b.box('stone', 3, w / 2, -.3, .9, front - .3, front, 'bk');
    for (const s of [-1, 1]) b.box('stone', s * 3 - .35, s * 3 + .35, -.3, 1.9, front - .4, front + .1, 'b');
  }
  rooftop(x, w, d, h, { tank: false, tower: !brick && random() < .5 });
}

function pachinko(x: Context): void {
  const { b, lot, random, detail, toward } = x, w = lot.width, d = lot.depth, storeys = lot.storeys;
  const ground = 4.2, storey = 3.4, h = ground + storey * (storeys - 1);
  const wall = drift(colour(random, ['#e9e4da', '#d8d0c0', '#c9c2b2']), random);
  const f = facade(random, wall, WINDOW_KIND.dark);
  shell(x, f, w, d, h + 2.2);
  // A great sign face over the whole upper front, bulbs around it.
  b.colour.copy(wall); b.front('wall', -w / 2, w / 2, ground, h + 2.2, 0);
  const drawn = pickSign(x.b.signs, 'board', random);
  const fitted = isRealPicture() && pachinkoEntrance(lot);
  const panel = fitted ? hallBoard(b, lot, ground, h + 2.2, detail === 2) : null;
  b.print = signPrint('board', fitted && lot.seed % 3 === 0 ? SORA_BOARDS[0]! : drawn);
  if (panel) {
    b.colour.copy(ENAMEL_SIGN);
    b.front('sign', -panel.half, panel.half, panel.sill, panel.top, -.295);
  } else {
    b.colour.set('#ffffff');
    b.front('sign', -w / 2 + .6, w / 2 - .6, ground + .5, h + 1.9, -.2);
  }
  const bulbs = new THREE.Color(colour(random, ['#ffd27a', '#ff6a5a', '#fff2d8']));
  b.colour.copy(bulbs);
  const step = detail === 2 ? .45 : .9;
  // The bulbs chase round the sign.
  const edge = panel ? panel.half + .15 : w / 2 - .3;
  const bottom = panel ? panel.sill - .145 : ground + .25;
  const top = panel ? panel.top + .122 : h + 2.05;
  const face = panel ? -.448 : -.32;
  let bulb = 0;
  for (let px = -edge; px < edge + .1; px += step) for (const y of [bottom, top]) {
    b.animation = [(bulb++ % 3) / 3, 1]; b.box('lamp', px - .07, px + .07, y - .07, y + .07, face, panel ? -.276 : -.2, 'bk');
  }
  for (let y = bottom + (panel ? step : 0); y < top - .05; y += step) for (const s of [-1, 1]) {
    b.animation = [(bulb++ % 3) / 3, 1]; b.box('lamp', s * edge - .07, s * edge + .07, y - .07, y + .07, face, panel ? -.276 : -.2, 'bk');
  }
  b.animation = [0, 0];
  // An open, blazing hall.
  b.colour.set('#3a3632'); b.front('wall', -w / 2, w / 2, ground - .6, ground, 0);
  b.front('wall', -w / 2, -w / 2 + .3, 0, ground - .6, 0); b.front('wall', w / 2 - .3, w / 2, 0, ground - .6, 0);
  b.side('wall', -w / 2 + .3, 0, .7, 0, ground - .6, 1); b.side('wall', w / 2 - .3, 0, .7, 0, ground - .6, -1);
  b.flat('wall', -w / 2 + .3, w / 2 - .3, 0, .7, ground - .6, -1);
  b.window = [0, WINDOW_KIND.hall]; b.colour.set('#7a6a5a'); b.front('glass', -w / 2 + .3, w / 2 - .3, 0, ground - .6, .7);
  b.colour.set('#fff0c8'); b.soffit(-w / 2 + .3, w / 2 - .3, -.8, 0, ground - .61);
  x.fixtures.push({ position: b.world(new THREE.Vector3(0, ground - .7, -.8)), target: b.world(new THREE.Vector3(0, 0, -2.6)) });
  verticalSign(x, toward * (w / 2 - .6), 1.2, h + 1.6, 1.3, 1);
  rooftop(x, w, d, h + 2.2, { tank: false });
  const { extra } = x;
  if (extra() < .6) rooftopNeon(b, w, d, h + 2.2, extra() < .3 ? neonFor(lot.district, extra, 1) : extra() < .7 ? neonIndex('パチンコ') : neonIndex('GAME'), extra, toward);
  // A tall パチンコ neon spelling itself down the far corner.
  if (detail && extra() < .7) verticalNeon(b, -toward * (w / 2 - .9), 1.4, Math.min(h + .6, 6), extra() < .25 ? SORA_VNEON : vneonIndex('パチンコ'), extra);
  if (detail === 2 && lot.clearance >= 2.6) {
    // A row of grand-reopening banners (新装開店) along the pavement.
    const apron = -(lot.clearance - 2.15) + .15, n = Math.max(3, Math.floor((w - 1) / 1.2));
    if (fitted) {
      for (const [i, px] of hallFlags(w).entries())
        nobori(b, px, apron, i === 0 ? SORA_NOBORI[0]! : noboriFor('pachinko', extra, .25), extra, toward);
    } else {
      for (let i = 0; i < n; i++) nobori(b, w / 2 - .5 - i * (w - 1) / n, apron, noboriFor('pachinko', extra, .3), extra, toward);
    }
  }
}

function station(x: Context): void {
  const { b, lot, random, detail, toward } = x, w = lot.width, d = lot.depth;
  const brand = new THREE.Color(colour(random, ['#c8312b', '#1e6a4c', '#2f5fa8', '#e7782c'])), canopyY = 5;
  const fitted = isRealPicture() && lot.row === 1;
  let pumps = 0, bay = 0;
  // The canopy: columns, a lit soffit and a brand-coloured fascia.
  if (fitted) forecourt(b, lot, brand);
  else {
    b.colour.set('#d8d6d0');
    for (const px of [-w * .25, w * .25]) for (const pz of [d * .25, d * .55]) b.box('metal', px - .25, px + .25, 0, canopyY, pz - .25, pz + .25, 'bt');
    b.colour.copy(brand); b.box('metal', -w * .42, w * .42, canopyY, canopyY + .8, d * .05, d * .75, 'b');
    b.colour.set('#fff6e0'); b.soffit(-w * .4, w * .4, d * .07, d * .73, canopyY - .01);
  }
  for (const px of [-w * .25, w * .25]) for (const pz of [d * .25, d * .55]) {
    // Pump islands.
    if (fitted) pumpBase(b, px, pz, brand);
    else b.tint('#bfbcb4').box('stone', px - 1.4, px + 1.4, 0, .2, pz - .5, pz + .5);
    const bit = 1 << bay++;
    if (fitted && b.dispenser?.(px + .8, pz, brand)) pumps |= bit;
    else {
      b.colour.copy(brand); b.box('metal', px + .55, px + 1.05, .2, 2.05, pz - .3, pz + .3);
      b.colour.set('#f2ead8'); b.side('lamp', px + .54, pz - .25, pz + .25, 1.2, 1.8, -1);
    }
  }
  x.fixtures.push({ position: b.world(new THREE.Vector3(0, canopyY - .2, d * .4)), target: b.world(new THREE.Vector3(0, 0, d * .2)) });
  if (fitted) nikkoPumps(b, lot, brand, pumps);
  // The kiosk at the back.
  const f = facade(random, new THREE.Color('#e4e0d6'), WINDOW_KIND.shop);
  b.colour.copy(f.wall); b.box('wall', -w * .35, w * .1, 0, 3.4, d * .8, d, 'b');
  // The kiosk's glass front: mullions, ceiling tubes and shelves of oil cans and snacks.
  const kz = d * .8 - .02, k0 = -w * .33, k1 = w * .08;
  if (fitted) serviceRoom(b, lot, brand);
  else {
    b.window = [0, HALL_PLAIN]; b.colour.set('#5a5048'); b.front('glass', k0, k1, .2, 2.6, kz);
    b.colour.set('#fff4dc'); b.box('lamp', k0 + .3, k1 - .3, 2.4, 2.46, kz - .3, kz - .24);
    b.colour.set('#3a3c40');
    for (let mx = k0; mx <= k1 + .01; mx += (k1 - k0) / Math.max(2, Math.round((k1 - k0) / 1.3))) b.box('metal', mx - .03, mx + .03, .2, 2.6, kz - .06, kz - .01, 'bkt');
  }
  for (const y of [.7, 1.4]) for (let gx = k0 + .3; gx < k1 - .4; gx += .3 + random() * .2) {
    // Consume the same draws so the downstream shop and banner choices stay put.
    const can = random();
    if (fitted) continue;
    b.colour.set(['#c23a30', '#2f5fa8', '#e7b53a', '#2f7a52'][Math.floor(can * 4)]!).multiplyScalar(.3);
    b.box('lamp', gx, gx + .18, y, y + .25, kz - .3, kz - .1, 'bk');
  }
  // The brand sign on its pole, facing approaching drivers.
  const px = toward * (w / 2 - 1);
  b.colour.set('#6a6a6e'); b.box('metal', px - .14, px + .14, 0, 6.2, -1, -.72, 'b');
  b.colour.copy(brand); b.box('metal', px - .3, px + .3, 6.2, 8.4, -2.1, .4, 'b');
  if (fitted) clubPylon(b, px);
  else {
    b.print = signPrint('board', 6); b.colour.set('#ffffff');
    b.side('sign', px - .31, -2.05, .35, 6.3, 8.3, -1); b.side('sign', px + .31, -2.05, .35, 6.3, 8.3, 1);
  }
  if (detail === 2) for (let i = 0, extra = x.extra, n = 2 + Math.floor(extra() * 3); i < n; i++)
    nobori(b, -toward * (w / 2 - .6) + toward * i * 1.3, -.5, noboriFor('station', extra, .6), extra, toward);
}

function parking(x: Context): void {
  const { b, lot, random, detail, toward } = x, w = lot.width, d = lot.depth;
  // A monthly car park (月極駐車場): painted bays, a chain, the board, a few cars.
  const bays = Math.max(2, Math.floor(w / 2.5)), level = lot.rise < .25;
  b.colour.set('#d8d2c2');
  if (level) for (let i = 0; i <= bays; i++) { const px = -w / 2 + w * i / bays; b.flat('wall', px - .06, px + .06, 1.2, d - .5, lot.rise + .03); }
  // No monthly rental signs, fences or shops at the ropeway's public parking apron.
  if (lot.character === 'akechidaira') return;
  b.colour.set('#4a4a4e');
  for (const px of [-w / 2 + .2, w / 2 - .2]) b.box('metal', px - .05, px + .05, -.1, .7, .1, .2);
  b.box('metal', -w / 2 + .2, w / 2 - .2, .55, .58, .14, .16, 'b');
  b.print = signPrint('fascia', pickSign(x.b.signs, 'fascia', random)); b.colour.set('#e8e8e8');
  b.box('metal', toward * (w / 2 - .4) - .04, toward * (w / 2 - .4) + .04, -.1, 2.2, .15, .25);
  b.front('sign', toward * (w / 2 - .4) - .8, toward * (w / 2 - .4) + .8, 1.5, 1.9, .1);
  if (art22() && detail === 2 && level && d > 6) {
    // Round 22: the car park's back wall is the backs of the buildings behind it, lived-in at street level (shop-tiles.ts
    // `side` tiles): a service door under its bulb, vending machines, an attendant's hut. Open to the dark, a car park
    // was a gap of black in a lit street. By the lot's seed.
    b.colour.set('#57534d'); b.box('wall', -w / 2, w / 2, lot.rise, lot.rise + 2.62, d - .3, d - .1, 'b');
    shopTiles(x, -w / 2, w / 2, 2.5, d - .32, '', 'side', .1, 1, 61, -1, false, { base: lot.rise });
  }
  // Round 26, the real picture: a pair of drink machines at the car park's street corner (the 1980s' commonest light on a
  // dark frontage), clear of the board and the chain posts.
  if (detail === 2 && realStreetLights() && w >= 6) realMachines(x, -toward * (w / 2 - 1.35), 2);
  if (!detail || !level) return;
  for (let i = 0; i < bays; i++) {
    if (random() < .45) continue;
    // A period saloon in its bay.
    const cx = -w / 2 + w * (i + .5) / bays, z0 = d * .35, body = colour(random, ['#e8e4da', '#3a4a6a', '#7a2a2a', '#b8b4aa', '#2a2a2e', '#c8b07a']);
    // Round 26: the real picture draws no box-built saloons (they read as placeholders beside its photographic street;
    // the race's cars are its only cars). The same draws either way.
    if (!isRealPicture()) parkedCar(b, cx, z0, body);
  }
}


const HOUSE_WALLS = ['#d8cfbd', '#e2dccd', '#c9c2b4', '#bfae94', '#e6e1d6', '#b8b2a6', '#d1c3a8'];
/** The old towns' houses (Kyoto, Nara, Aizu): weathered siding in cool greys and greige, as the Iimoriyama repaint
 * paints its hillside houses; the bright new-build palette lit them warmer and brighter (right side warm .34 against
 * .15). Seven entries, so the lot's draws are unchanged. */
const TOWN_HOUSE_WALLS = ['#a9a5a0', '#b4ada3', '#9c9893', '#a39a8c', '#b9b4ab', '#928e8a', '#aaa093'];
/** 1970s-80s glazed roof tiles: blue-black, cobalt, brown and plain grey kawara. */
const ROOF_TILES = ['#3e4552', '#2f4f7a', '#7a4a32', '#5a5d63', '#8a3a2a', '#465a4a'];
const SHEETS = ['#7c8a90', '#c9c2ae', '#5e7a6a', '#7a3a32', '#9aa4a8', '#4f6a86'];
const CONTAINERS = ['#7a2e2a', '#2e4f7a', '#3e6a4a', '#8a8a86', '#b8662e', '#5a3a6a', '#c8b07a', '#2e6a72', '#9a2a2a'];

/** An onsen ryokan: timber and plaster storeys behind verandas, lit shoji, deep tiled eaves. */
function ryokan(x: Context): void {
  const { b, lot, random, detail, toward } = x, w = lot.width, d = lot.depth;
  const supper = traditionalFront(x) && supperHouse(lot);
  const storeys = Math.max(supper ? 3 : 2, Math.min(4, lot.storeys));
  const ground = 3.2, storey = 2.9, h = ground + storey * (storeys - 1);
  const timber = drift(new THREE.Color('#4a3a2e'), random, .05), plaster = drift(colour(random, ['#e6dfcf', '#ddd4c0', '#d8cbb2']), random);
  const f = facade(random, plaster, WINDOW_KIND.home);
  // A timber inn: board walls and flanks a weathered brown, the plaster kept for the gable ends.
  const boards = shade(timber, 1.35);
  f.flank.copy(shade(boards, .85)); f.glass.set('#8a7a5c'); f.frame.copy(timber);
  shell(x, f, w, d, h, false, false);
  // The flanks carry the inn's side rooms: on each upper floor a row of glazed windows between posts, a beam at every
  // floor, lit like the front. Blank, the flanks of the inns standing behind Gion's lower machiya read as dark grey
  // blocks where the Shijō–Gion repaint paints lit timber inns. Their own stream, so the building is unchanged.
  const rooms = Math.max(2, Math.floor((d - 1.2) / 3.2)), sideStream = seeded(hashInts(lot.seed, 1986, 29));
  for (const s of [-1, 1] as const) for (let floor = 1; floor < storeys; floor++) {
    const y0 = ground + (floor - 1) * storey, sill = y0 + .7, head = y0 + storey - .5, floorSeed = sideStream(), px = s * (w / 2 + .03);
    for (let i = 0; i < rooms; i++) {
      const z = .6 + (d - 1.2) * (i + .5) / rooms, half = Math.min(1.1, (d - 1.2) / rooms / 2 - .35);
      b.window = [floorSeed * .25 + sideStream() * .75, WINDOW_KIND.home]; b.colour.copy(f.glass);
      b.shoji = realShoji(); b.side('glass', px, z - half, z + half, sill, head, s); b.shoji = false;
    }
    if (!detail) continue;
    b.colour.copy(timber);
    const outer = s < 0 ? [-w / 2 - .09, -w / 2] : [w / 2, w / 2 + .09];
    b.box('wall', outer[0]!, outer[1]!, y0 - .1, y0 + .08, 0, d, 'b');
    for (let i = 0; i <= rooms; i++) { const z = .6 + (d - 1.2) * i / rooms; b.box('wall', outer[0]!, outer[1]!, y0, y0 + storey, z - .1, z + .1, 'b'); }
  }
  const bays = Math.max(3, Math.round(w / 2.6)), tile = new THREE.Color('#3e4248'), deep = 1.15;
  for (let floor = 1; floor < storeys; floor++) {
    const y0 = ground + (floor - 1) * storey, y1 = y0 + storey, sill = y0 + .12, head = y1 - .45;
    // The building stream's draws for this floor (as windowRows took them): its seed, then one per bay.
    // The additional dining floor takes its seed from the side rooms so
    // that the inn's original entrance, lighting and signs stay in place.
    const draw = supper && floor >= lot.storeys ? sideStream : random;
    const floorSeed = draw(), seeds = Array.from({ length: bays }, () => floorSeed * .25 + draw() * .75);
    // Board walls above and below the glazing.
    b.pattern = WALL_PATTERN.siding; b.colour.copy(boards);
    b.front('wall', -w / 2, w / 2, y0, sill, 0); b.front('wall', -w / 2, w / 2, head, y1, 0);
    b.pattern = WALL_PATTERN.plain;
    // Each bay a pair of glazed sliding doors (ガラス戸) across its whole width, the room lit behind.
    for (let i = 0; i < bays; i++) {
      const g0 = -w / 2 + w * i / bays + .11, g1 = -w / 2 + w * (i + 1) / bays - .11;
      if (detail) { b.colour.copy(shade(timber, .8)); reveals(b, g0, g1, sill, head, .28); }
      b.window = [seeds[i]!, WINDOW_KIND.home]; b.colour.copy(f.glass);
      b.shoji = realShoji(); b.front('glass', g0, g1, sill, head, .28); b.shoji = false;
      if (detail) {
        b.colour.copy(timber);
        for (const m of [1 / 3, 1 / 2, 2 / 3]) { const mx = g0 + (g1 - g0) * m; b.box('metal', mx - .03, mx + .03, sill, head, .2, .26, 'bkt'); }
        b.box('metal', g0, g1, head - .58, head - .52, .2, .26, 'bk');
      }
    }
    b.colour.copy(timber);
    for (let i = 0; i <= bays; i++) { const px = -w / 2 + w * i / bays; b.box('wall', px - .11, px + .11, y0, y1, -.1, 0, 'bk'); }
    if (detail) {
      if (traditionalFront(x)) b.kit(() => {
        if (supper) supperGallery(b, lot, floor, y0, bays);
        else innGallery(b, lot, floor, y0, bays);
        b.colour.copy(timber);
      });
      // The balcony (縁側): a deep floor on brackets, a rail on close balusters, and the tiled pent roof over it.
      b.box('wall', -w / 2, w / 2, y0 - .14, y0, -deep, 0, 'k');
      b.colour.copy(shade(timber, 1.15));
      b.box('wall', -w / 2, w / 2, y0 + .86, y0 + .95, -deep, -deep + .1, 'k');
      b.box('wall', -w / 2, w / 2, y0 + .08, y0 + .14, -deep + .02, -deep + .08, 'k');
      b.colour.copy(timber);
      if (traditionalFront(x) && resortFront(x)) innRailing(b, lot, floor, y0, bays, deep, supper);
      else for (let px = -w / 2 + .05; px <= w / 2; px += detail === 2 ? .2 : .6)
        b.box('wall', px - .025, px + .025, y0, y0 + .86, -deep + .03, -deep + .07, 'bkt');
      if (!supper && ordinaryFront(x)) b.kit(() => galleryJoinery(b, lot, y0, bays, deep));
      b.colour.copy(tile);
      b.face('roof', [[-w / 2 - .1, y1 - .05, 0], [w / 2 + .1, y1 - .05, 0], [w / 2 + .1, y1 - .48, -deep - .25], [-w / 2 - .1, y1 - .48, -deep - .25]], [0, .94, -.34]);
      b.colour.copy(tile).multiplyScalar(.7);
      b.box('roof', -w / 2 - .12, w / 2 + .12, y1 - .58, y1 - .46, -deep - .3, -deep - .2, 'bk');
      b.colour.copy(dark(timber)); b.flat('wall', -w / 2 - .1, w / 2 + .1, -deep - .22, 0, y1 - .48, -1);
    }
  }
  // Street floor: a lattice front, the entrance with its noren and lanterns.
  const door = (random() - .5) * (w - 5);
  b.colour.copy(timber);
  b.front('wall', -w / 2, w / 2, ground - .5, ground, 0);
  // Either side of the entrance, lit shoji behind the timber lattice (refine round 4: the cutscene-style repaint of a
  // Hakone race frame lights every inn's street floor; a timber wall here read as a long dark front).
  for (const [x0, x1] of [[-w / 2, door - 1.4], [door + 1.4, w / 2]] as const) {
    if (x1 - x0 < .4) continue;
    if (shopArt.value > 0 && x1 - x0 >= 2.4) {
      // Round 21: painted lattice fronts (shop-tiles.ts) between timber posts, nearly all an inn's or a teahouse's
      // glowing lattice, in place of the flat lit paper behind modelled bars (cream stripes down the street).
      b.colour.copy(timber);
      b.front('wall', x0, x0 + .14, 0, ground - .5, 0); b.front('wall', x1 - .14, x1, 0, ground - .5, 0);
      shopTiles(x, x0 + .14, x1 - .14, ground - .5, 0, '', 'trad', .05, 40, x0 < door ? 31 : 37);
      if (traditionalFront(x)) b.kit(() => {
        const span = Math.min(3.4, (x1 - x0) * .54);
        const left = x0 < door ? x0 + .15 : x1 - .15 - span;
        const art = x0 < door ? 'dining' : 'tea';
        latticeScreen(b, left, left + span, resortFront(x) ? art : undefined);
        if (resortFront(x)) dressWindow(b, lot, left, left + span, .54, 2.48, -.13, lot.seed, x1 - x0 > w * .4);
      });
      continue;
    }
    b.colour.copy(timber);
    b.front('wall', x0, x1, 0, .3, 0); b.front('wall', x0, x1, ground - .7, ground - .5, 0);
    // The shoji glow itself, warm paper lit from within (a lamp face, so it burns with the street's lights).
    b.colour.setRGB(1.05, .72, .36); b.front('lamp', x0, x1, .3, ground - .7, .22);
    // Bars 24 cm apart, with a rail across: finer, they fell about a cell apart at the street's distances and beat.
    if (detail) {
      b.colour.copy(shade(timber, .7));
      for (let px = x0 + .1; px < x1 - .06; px += .24) b.box('metal', px, px + .07, .3, ground - .7, -.06, -.01, 'bkt');
      b.box('metal', x0, x1, 1.45, 1.52, -.06, -.01, 'bk');
    }
  }
  // Leave the original glass in place at a distant or unfitted inn.
  // On a fitted entrance it closes the far end, behind the tatami.
  let recess = .5;
  if (traditionalFront(x) && resortFront(x)) b.kit(() => {
    if (innThreshold(b, lot, door, x.terrain)) recess = LOBBY_DEPTH + .031;
  });
  b.window = [random() * .3, WINDOW_KIND.shop]; b.colour.set('#8a6a48');
  b.front('glass', door - 1.4, door + 1.4, 0, ground - .5, recess);
  b.colour.copy(shade(timber, .8));
  b.side('wall', door - 1.4, 0, recess, 0, ground - .5, 1);
  b.side('wall', door + 1.4, 0, recess, 0, ground - .5, -1);
  b.flat('wall', door - 1.4, door + 1.4, 0, recess, ground - .5, -1);
  const gion = lot.character === 'gion' && traditionalFront(x) && lot.clearance >= 3.2;
  if (realStreetKit() && x.detail === 2) {
    const crest = traditionalFront(x) && (resortFront(x) || gion);
    b.kit(() => {
      b.tint('#462f20').box('metal', door - 1.42, door + 1.42, ground - .55, ground - .515, -.065, -.026, 'k');
      b.tint('#2e3d5c');
      hangNoren(b, door, 2.6, ground - 1.3, ground - .55, -.068, lot.seed, crest ? 'inn' : 'plain');
    });
  } else {
    const pattern = b.pattern;
    b.pattern = norenCloth(pattern);
    b.tint('#2e3d5c').front('wall', door - 1.3, door + 1.3, ground - 1.3, ground - .55, -.04);
    b.pattern = pattern;
  }
  lanterns(x, door, ground - .55, 1.75);
  if (traditionalFront(x)) b.kit(() => {
    townEaves(b, lot, storeys);
    if (resortFront(x)) {
      innCanopy(b, lot, door);
      lanternBank(b, lot, door);
      innShades(b, lot, door);
      hangingLights(b, lot, bays, ground + 2.265);
      for (let floor = 1; floor < storeys; floor++)
        railGarden(b, lot, floor, ground + (floor - 1) * storey, bays, deep, door, supper);
    }
    if (!resortFront(x)) galleryEnd(b, lot, h);
    if (storeys > 2 && resortFront(x)) innBlade(b, lot, h);
    if (gion) gionInn(b, lot, door);
  });
  const rise = 2.4 + random() * .6;
  roofCraft(x, h, rise, 1.1);
  b.colour.set('#3e4248'); b.gableRoof('roof', -w / 2, w / 2, 0, d, h, rise, 1.1);
  b.frontage?.eaves(lot, w + 1.32, h - 1.1 * rise / (d / 2 + 1.1), 1.1, rise, d / 2 + 1.1);
  b.colour.copy(plaster); b.gableEnds('wall', -w / 2, w / 2, 0, d, h, isRealPicture() ? rise : 2.4);
  dwellingEnd(x, ground, h, true, rise);
  if (traditionalFront(x)) b.kit(() => {
    timberGable(b, lot, h, rise, 1.1);
    b.spaRoof?.(lot.seed, lot.side * (w / 2 - 1.24), h);
  });
  const word = random() < .7 ? '旅館' : random() < .5 ? '民宿' : '♨';
  if (!gion) verticalSign(x, toward * (w / 2 - .5), 1.2, Math.min(h - .3, 1.2 + 3.6), .9, 1, word);
  x.fixtures.push({ position: b.world(new THREE.Vector3(door, ground - .6, -.9)), target: b.world(new THREE.Vector3(door, 0, -3)) });
  if (detail === 2) {
    // Stone lanterns either side of the gate.
    b.colour.set('#9b968a');
    for (const s of [-1, 1]) { const lx = door + s * 2.4; b.box('stone', lx - .3, lx + .3, 0, 1.1, -1.6, -1.0); b.box('stone', lx - .42, lx + .42, 1.1, 1.25, -1.72, -.88); }
    if (gion || (traditionalFront(x) && resortFront(x) && lot.clearance > 2)) b.kit(() => {
      for (const x of [door - 2.4, door + 2.4]) if (!gateLantern(b, lot, x)) innGateLight(b, x);
    });
    const { extra } = x;
    if (extra() < .6) for (const s of [-1, 1]) if (Math.abs(door + s * 3.2) < w / 2 - .3) nobori(b, door + s * 3.2, -1.3, noboriFor('ryokan', extra, isRealPicture() ? 0 : .25), extra, toward);
  }
}

/** A 1970s concrete onsen hotel with its rooftop neon. */
function hotel(x: Context): void {
  const { lot, random, toward } = x, h = mansion(x);
  // The low inns behind Miyanoshita's shops keep their vertical signs. A row of
  // identical rooftop ads here would rise above the Naraya and Fujiya grounds.
  if (lot.character !== 'miyanoshita' || lot.row === 1)
    billboard(x, lot.width, lot.depth, h, random() < .8 ? signIndex('board', 'ホテル 湯の花') : SORA_BOARDS[0]!, toward);
  verticalSign(x, toward * (lot.width / 2 - .5), 3.6, Math.min(h - .5, 3.6 + 2.4 * 4), 1.1, 4, 'ホテル');
}

/** A 1980s detached house: glazed tile roof, aluminium sash, a balcony of laundry, a block wall and gate. */
function house(x: Context): void {
  const { b, lot, random, detail } = x, w = lot.width, d = lot.depth, storeys = Math.max(1, Math.min(2, lot.storeys));
  const ground = 2.9, storey = 2.7, h = ground + storey * (storeys - 1);
  // The station houses already have the resort's galleries. Keep the old
  // houses and the newer plaster dwellings distinct on the upper road.
  const hillside = detail === 2 && realStreetKit() && x.road && 'key' in x.road && x.road.key === 2 && !resortFront(x);
  const walls = hillside ? nikkoSiding : AUTUMN_TOWNS.has(x.b.signs) ? TOWN_HOUSE_WALLS : HOUSE_WALLS;
  const wall = drift(colour(random, walls), random), f = facade(random, wall, WINDOW_KIND.home);
  b.pattern = WALL_PATTERN.siding;
  f.flank.copy(shade(wall, .92));
  shell(x, f, w, d, h, false, false);
  windowRows(x, f, -w / 2, w / 2, [0, ground], [[-w * .18, 2.3], [w * .27, 1.1]], .35, 2.2, 1);
  if (lot.character === 'hamlet' && lot.width > 7.5)
    b.frontage?.upper(lot, 'koshi', .16, 2.25, w * .525, -w * .18);
  const upper = evenColumns(-w / 2, w / 2, 2, Math.min(1.7, w / 2 - 1.2));
  if (storeys > 1) {
    windowRows(x, f, -w / 2, w / 2, [ground, h], upper, .85, 2.05, 1);
    if (detail && random() < .6) {
      b.colour.copy(f.trim); b.box('wall', -w * .45, w * .05, ground - .12, ground, -.85, 0, 'k');
      b.colour.set('#3a3a3c'); b.box('metal', -w * .45, w * .05, ground + .9, ground + .95, -.85, -.8, 'k');
      if (random() < .6) { b.colour.copy(colour(random, ['#f4f0e8', '#f0c8d8', '#c8dcf4', '#f4e4b0', '#e8f0c8'])); b.front('wall', -w * .4, -w * .1, ground + .3, ground + 1.3, -.82); }
    }
  }
  // The same two draws as before, in the same order: the tile colour, then the pitch.
  const roofTone = colour(random, ROOF_TILES), rise = 1.5 + random() * .7, overhang = .6;
  roofCraft(x, h, rise, overhang);
  b.frontage?.eaves(lot, w + .72, h - rise * overhang / (d / 2 + overhang), overhang, rise, d / 2 + overhang);
  const shoin = traditionalFront(x) && fitShoin(b, lot);
  if (shoin) x.pavement = [-w * .18 - 1.29, w * .42];
  else if (!hillside && !x.houseSigns) b.frontage?.entry(lot, w * .27, x.terrain);
  b.colour.copy(roofTone);
  b.gableRoof('roof', -w / 2, w / 2, 0, d, h, rise, overhang);
  // Gable ends as tall as the roof (they stopped at 1.5 m, leaving a gap under a steeper roof).
  b.colour.copy(wall); b.gableEnds('wall', -w / 2, w / 2, 0, d, h, rise);
  dwellingEnd(x, ground, h, false, rise);
  // On the edges of Aizu's lanes and car parks the house's gable is
  // the first face in view. Keep the screens off shared walls.
  const gallery = traditionalFront(x) && b.signs === SIGN_REGIONS.aizu && d > 4.6 &&
    (lot.realFlankGap?.[lot.side < 0 ? 0 : 1] ?? 0) >= .95;
  if (gallery) b.kit(() => {
    timberGable(b, lot, h, rise, overhang);
    if (x.houseSigns) return; // Fit individual sashes between the plates instead.
    const s = lot.side, face = s * (w / 2 + .065), pitch = (d - .7) / 3;
    for (let i = 0; i < 3; i++) {
      const z = .35 + i * pitch;
      paintedSide(b, i === 1 ? 'curtain' : 'shoji', face, z, z + pitch, .72, 2.27, s, .78);
      b.tint('#543025').box('metal', face - .08, face + .08, .1, 2.77, z - .064, z + .064, 'bt');
    }
    b.box('metal', face - .08, face + .08, .1, 2.77, d - .414, d - .286, 'bt');
    for (const y of [.59, 2.26]) b.box('metal', face - .11, face + .11, y, y + .14, .22, d - .22);
    b.tint('#3f3b4d').box('roof', face - .26, face + .26, 2.4, 2.53, .14, d - .14);
    if (storeys > 1) galleryEnd(b, lot, h);
  });
  if (detail === 2 && realStreetKit()) b.kit(() => {
    if (hillside) nikkoEntry(b, lot, h, rise, overhang, !!x.houseSigns);
    if (ordinaryFront(x) && lot.character === 'hamlet') snowStops(b, lot, h, rise, overhang);
    const fitted = resortFront(x) && fitBargeboard(b, lot, h, rise, overhang);
    if (!gallery && !fitted && !hillside && ordinaryFront(x)) atticVent(b, lot, h, rise);
    // The station house has full-height gallery screens. Leave the
    // concrete plinth and downpipe, with no kitchen shutter through them.
    houseEnd(b, lot, ground, h, (gallery || fitted) && !x.houseSigns, x.houseSigns);
  });
  if (detail) {
    // The ridge cap with its end tiles, and the street eave's tile edge over a dark soffit.
    const drop = rise * overhang / (d / 2 + overhang);
    b.colour.copy(roofTone).multiplyScalar(.72);
    b.box('roof', -w / 2 - .4, w / 2 + .4, h + rise - .05, h + rise + .16, d / 2 - .15, d / 2 + .15, 'b');
    for (const s of [-1, 1]) b.box('roof', s * (w / 2 + .3) - .2, s * (w / 2 + .3) + .2, h + rise - .05, h + rise + .42, d / 2 - .18, d / 2 + .18, 'b');
    b.box('roof', -w / 2 - .4, w / 2 + .4, h - drop - .13, h - drop, -overhang - .05, -overhang + .05, 'bk');
    b.colour.copy(shade(wall, .45)); b.flat('wall', -w / 2 - .36, w / 2 + .36, -overhang, 0, h - drop, -1);
  }
  // Porch light by the door.
  b.colour.set('#ffcf8a'); b.box('lamp', w * .27 - .1, w * .27 + .1, 2.3, 2.5, -.12, -.02);
  houseDetail(x, f, w, ground, storeys > 1 ? upper : []);
  if (hasForecourt(x)) {
    // The concrete-block wall (ブロック塀) at the lot line, a gate gap by the door.
    const z = -(lot.clearance - 2.1), gate = w * .27;
    const floor = lot.base + lot.rise + .1;
    if (isRealPicture()) b.frame(lot.x, floor + yardLevel(lot, x.terrain, gate, z), lot.z, lot.yaw);
    b.colour.copy(colour(random, ['#a8a59c', '#b4aea2', '#9a9890']));
    b.box('wall', -w / 2 - .4, gate - .7, -.3, 1.2, z - .15, z, 'b'); b.box('wall', gate + .7, w / 2 + .4, -.3, 1.2, z - .15, z, 'b');
    if (hillside) {
      const summer = !!(x.road && 'storySummer' in x.road && x.road.storySummer);
      b.kit(() => nikkoFence(b, lot, gate, z, summer));
    }
    if (traditionalFront(x) && w >= 5.2) b.kit(() => {
      if (!fitCourt(b, lot, gate, z)) gardenGate(b, gate, z);
    });
    if (random() < .4) {
      // Keep the open bicycle court clear of the steel carport.
      if (!shoin) {
        b.colour.set('#6a6a70'); b.box('metal', -w / 2, -w / 2 + .1, 0, 2.3, z + .4, z + .5, 'b'); b.box('metal', -w / 2 + 3, -w / 2 + 3.1, 0, 2.3, z + .4, z + .5, 'b');
        b.box('metal', -w / 2 - .1, -w / 2 + 3.2, 2.3, 2.38, z + .3, -.1);
      }
      const body = colour(random, ['#e8e4da', '#3a4a6a', '#7a2a2a', '#b8b4aa']);
      // Round 26, the real picture: no box-built saloon; the family's bicycles stand under the roof instead (by the lot).
      if (!isRealPicture()) parkedCar(b, -w / 2 + 1.55, z + .75, body);
      else for (let i = 0; i < 1 + hashInts(lot.seed, 26, 7) % 2; i++)
        bicycle(b, -w / 2 + .9 + i * .75, z + 1.1 + i * .5, new THREE.Color(['#c8c8cc', '#a8323a', '#2f4f8a', '#d8c070'][hashInts(lot.seed, 26, 8 + i) % 4]!));
    }
    if (isRealPicture()) b.frame(lot.x, floor, lot.z, lot.yaw);
  } else if (lot.blockedForecourt && !isRealPicture()) {
    // Keep the antenna in place by consuming the wall colour, carport and paint draws.
    random();
    if (random() < .4) random();
  }
  rooftopAntenna(x, w, d, h + 1, h + rise, d / 2);
}

/**
 * A parked 1980s saloon, a Corona or a Bluebird, about 4.4 m long, its rear at `z0` and its length along +Z: a body on
 * four wheels between black bumpers, a glasshouse of raked windscreens and side glass leaning in to a pillared roof,
 * tail lamps, headlamps and a grille. Two plain boxes read as white blocks from the road (a carport, or Nara's Sanjō car
 * park). About 150 triangles.
 */
export function parkedCar(b: CityMeshBuilder, cx: number, z0: number, body: THREE.Color, variant = hashInts(Math.round(cx * 100), Math.round(z0 * 100), body.getHex()) >>> 0): void {
  if (isRealPicture()) {
    parkedBody(b, cx, z0, body, variant);
    for (const s of [-1, 1] as const) for (const wz of [.9, 3.5]) wheel(b, cx + s * .76, z0 + wz, .297, s);
    return;
  }
  const at = (x: number, y: number, z: number): Vec3 => [cx + x, y, z0 + z], glass = new THREE.Color('#1e2430');
  b.colour.copy(body); b.box('metal', cx - .83, cx + .83, .3, .78, z0 + .05, z0 + 4.35, 'b');
  b.colour.copy(glass);
  b.face('metal', [at(-.8, .78, 3.3), at(.8, .78, 3.3), at(.68, 1.36, 2.75), at(-.68, 1.36, 2.75)], [0, .69, .73]);
  b.face('metal', [at(-.8, .78, 1), at(.8, .78, 1), at(.68, 1.36, 1.5), at(-.68, 1.36, 1.5)], [0, .65, -.76]);
  for (const s of [-1, 1]) b.face('metal', [at(s * .8, .78, 1), at(s * .8, .78, 3.3), at(s * .68, 1.36, 2.75), at(s * .68, 1.36, 1.5)], [s * .98, .2, 0]);
  b.colour.copy(body);
  b.flat('metal', cx - .68, cx + .68, z0 + 1.5, z0 + 2.75, 1.36);
  for (const s of [-1, 1]) b.box('metal', cx + s * .75 - .05, cx + s * .75 + .05, .78, 1.34, z0 + 2.05, z0 + 2.17, 'b');
  b.colour.set('#2e2e30');
  b.box('metal', cx - .86, cx + .86, .3, .46, z0 - .04, z0 + .1, 'b'); b.box('metal', cx - .86, cx + .86, .3, .46, z0 + 4.3, z0 + 4.44, 'b');
  b.colour.set('#7a1414'); for (const s of [-1, 1]) b.box('metal', cx + s * .64 - .15, cx + s * .64 + .15, .52, .7, z0 + .01, z0 + .06, 'b');
  b.colour.set('#d6d2c6'); for (const s of [-1, 1]) b.box('metal', cx + s * .6 - .17, cx + s * .6 + .17, .52, .66, z0 + 4.34, z0 + 4.39, 'b');
  b.colour.set('#1a1a1c'); b.box('metal', cx - .42, cx + .42, .5, .68, z0 + 4.35, z0 + 4.38, 'b');
  for (const s of [-1, 1] as const) for (const wz of [.9, 3.5]) wheel(b, cx + s * .76, z0 + wz, .29, s);
}
/** A car wheel: an octagonal tyre about the X axis, `radius` tall at the hub, and a grey hubcap on its outer face. */
function wheel(b: CityMeshBuilder, x: number, z: number, radius: number, side: -1 | 1): void {
  const ring = (r: number) => Array.from({ length: 8 }, (_, i) => { const a = (i + .5) / 8 * Math.PI * 2; return [Math.cos(a) * r, radius + Math.sin(a) * r] as const; });
  const tyre = ring(radius), cap = ring(radius * .55), outer = x + side * .1, inner = x - side * .1;
  b.colour.set('#141416');
  tyre.forEach(([z1, y1], i) => {
    const [z2, y2] = tyre[(i + 1) % 8]!, mz = (z1 + z2) / 2, my = (y1 + y2) / 2 - radius, l = Math.hypot(mz, my) || 1;
    b.face('metal', [[inner, y1, z + z1], [outer, y1, z + z1], [outer, y2, z + z2], [inner, y2, z + z2]], [0, my / l, mz / l]);
    b.face('metal', [[outer, radius, z], [outer, y1, z + z1], [outer, y2, z + z2]], [side, 0, 0]);
  });
  b.colour.set('#8a8c8e');
  cap.forEach(([z1, y1], i) => { const [z2, y2] = cap[(i + 1) % 8]!; b.face('metal', [[outer + side * .01, radius, z], [outer + side * .01, y1, z + z1], [outer + side * .01, y2, z + z2]], [side, 0, 0]); });
}
/** Garden trees behind a house's block wall: mostly dark evergreens, or a maple turned crimson (linear tints). */
const GARDEN_TINTS = [[.06, .13, .06], [.08, .16, .07], [.05, .11, .06], [.95, .052, .04], [.55, .04, .03]] as const;
/**
 * A house's lived-in detail, as the Iimoriyama repaint draws the houses on its hill (from the lot's own hash, so the
 * house and the street are unchanged):
 * - the entrance (玄関): a concrete step under the door and a small canopy (庇) over it, its porch lamp glowing at night;
 * - storm-shutter cases (戸袋) in bronze or dark-stained wood beside the upper windows, with the shutters' rails over
 *   and under them, as 1980s houses close their windows with amado at night;
 * - on the autumn towns' frontage, a garden tree behind the block wall: a dark evergreen, or a crimson maple. Beige
 *   cases and gold maples lit the Iimoriyama house brighter and warmer than the repaint's (right side .25 to .28).
 */
function houseDetail(x: Context, f: Facade, w: number, ground: number, upper: readonly (readonly [number, number])[]): void {
  const { b, lot, detail } = x, own = seeded(hashInts(lot.seed, 1986, 31)), door = w * .27;
  b.beacon(door, 2.4, -.08, 1.5, .95, .45, .28);
  if (!detail) return;
  b.colour.set('#9c988e'); b.box('stone', door - .8, door + .8, 0, .18, -.6, 0, 'b');
  b.colour.copy(f.frame).multiplyScalar(.85);
  b.box('metal', door - .9, door + .9, 2.62, 2.7, -.8, 0, 'b');
  b.box('metal', door - .9, door + .9, 2.56, 2.62, -.82, -.76, 'bk');
  const shutterCase = new THREE.Color(own() < .5 ? '#5a4a3c' : '#4a3f36');
  for (const [c, span] of upper) {
    const y0 = ground + .85, y1 = ground + 2.05, x0 = c + span / 2 + .04, x1 = x0 + .48;
    if (x1 > w / 2 - .12) continue;
    b.colour.copy(shutterCase); b.box('metal', x0, x1, y0 - .05, y1 + .05, -.2, 0, 'bk');
    b.colour.copy(shutterCase).multiplyScalar(.8);
    for (const y of [y0 - .06, y1]) b.box('metal', c - span / 2 - .05, x0, y, y + .06, -.14, 0, 'bk');
    if (ordinaryFront(x)) b.kit(() => amado(b, lot, c, span, x0, y0, y1));
  }
  if (detail !== 2 || lot.clearance <= 4 || !AUTUMN_TOWNS.has(x.b.signs)) return;
  const z = -(lot.clearance - 2.1) + 1.1 + own() * .4, side = own() < .5 ? -.32 : .02;
  const tint: readonly [number, number, number] = GARDEN_TINTS[Math.floor(own() * GARDEN_TINTS.length)]!;
  b.plant(FLORA_KIND.maple, w * side - .6, 0, z, own() * Math.PI * 2, .28 + own() * .12, ...tint, Math.floor(own() * 1000));
}
/** The autumn routes' town sign pools, whose houses keep garden maples. */
const AUTUMN_TOWNS: ReadonlySet<SignPools | null> = new Set([SIGN_REGIONS.kyoto, SIGN_REGIONS.nara, SIGN_REGIONS.aizu]);

const resortFront = (x: Context) => (x.lot.district === 'onsen' || x.lot.district === 'nikko') && x.lot.character !== 'gion';
const traditionalFront = (x: Context) => x.detail === 2 && (AUTUMN_TOWNS.has(x.b.signs) || resortFront(x)) && realStreetKit();

/** Harbour warehouses: Meiji red brick, corrugated sheds or concrete stores, the operator's name on the face. */
/**
 * Bulkhead lamps along a warehouse front at height y (refine round 4: the Yokohama repaint lights its warehouse fronts,
 * whose pools and reflections carry the harbour road): warm lamp boxes about every 8 m, each a far light and a shop
 * fixture, so the race's shop lights and the wet road's reflection columns find them.
 */
function harbourLamps(x: Context, w: number, y: number): void {
  const { b } = x, count = Math.max(2, Math.round(w / 8));
  for (let i = 0; i < count; i++) {
    const cx = -w / 2 + w * (i + .5) / count;
    b.colour.set('#3a3a3e'); b.box('metal', cx - .04, cx + .04, y - .05, y + .25, -.42, -.02, 'b');
    b.colour.setRGB(1.7, 1.15, .55); b.box('lamp', cx - .2, cx + .2, y - .25, y - .05, -.44, -.18);
    b.beacon(cx, y - .15, -.48, 2.2, 1.35, .55, .4);
    x.fixtures.push({ position: b.world(new THREE.Vector3(cx, y - .3, -.6)), target: b.world(new THREE.Vector3(cx, 0, -3)) });
  }
}

function warehouse(x: Context): void {
  const { b, lot, random, detail } = x, w = lot.width, d = lot.depth, kind = random();
  if (kind < .25) {
    // Red brick (赤レンガ): iron-shuttered windows in rows, stone bands, a slate roof.
    // Refine round 4: the windows light like offices (some floors working late), as the Yokohama repaint lights them;
    // they were always dark.
    const h = 9 + random() * 3, wall = drift(new THREE.Color('#87493c'), random, .04), f = facade(random, wall, WINDOW_KIND.office);
    b.pattern = WALL_PATTERN.brick;
    f.flank.copy(shade(wall, .9)); f.glass.set('#2a2624');
    shell(x, f, w, d, h, false, false);
    const columns = Math.max(3, Math.round(w / 3.4));
    windowRows(x, f, -w / 2, w / 2, [0, h / 2, h], evenColumns(-w / 2, w / 2, columns, 1.3), .9, h / 2 - .9, 0);
    if (ordinaryFront(x)) b.kit(() => warehousePiers(b, lot, h, columns, true));
    harbourLamps(x, w, h / 2 - .5);
    b.colour.set('#d8cdb5'); for (const y of [h / 2, h - .4]) b.box('stone', -w / 2 - .1, w / 2 + .1, y - .2, y, -.2, 0, 'bk');
    b.colour.set('#3e4448'); b.gableRoof('roof', -w / 2, w / 2, 0, d, h, 3, .4);
    roofCraft(x, h, 3, .4);
    b.colour.copy(wall); b.gableEnds('wall', -w / 2, w / 2, 0, d, h, 3);
  } else if (kind < .75) {
    // Corrugated shed: sliding doors, a dock canopy and the painted name.
    const h = 7 + random() * 3, sheet = drift(colour(random, SHEETS), random), f = facade(random, sheet, WINDOW_KIND.dark);
    b.pattern = WALL_PATTERN.sheet;
    f.flank.copy(shade(sheet, .9));
    shell(x, f, w, d, h, false, false);
    b.colour.copy(sheet); b.front('wall', -w / 2, w / 2, 0, h, 0);
    if (detail) { b.colour.copy(shade(sheet, .8)); for (let px = -w / 2 + .3; px < w / 2; px += .6) b.box('wall', px, px + .08, 0, h, -.06, 0, 'bkt'); }
    const doors = Math.max(1, Math.floor(w / 9));
    for (let i = 0; i < doors; i++) {
      const cx = -w / 2 + w * (i + .5) / doors;
      b.colour.set(random() < .5 ? '#5a5e60' : '#6a5040'); b.front('metal', cx - 2.2, cx + 2.2, 0, 4.4, -.08);
      // Round 22: two doors in three stand open on a lit, working bay (shop-tiles.ts `dock` tiles): a forklift among
      // crates, sacks on pallets, a lorry's nose; the third is a painted pair of shut doors under its caged lamp. Every
      // door a plain grey panel, a shed's front was one blank ribbed wall.
      if (art22() && detail) shopTiles(x, cx - 2.2, cx + 2.2, 4.4, -.1, '', 'dock', .1, 1, 70 + i, hashInts(lot.seed, 2022, 7, i) % 3 < 2 ? -1 : shopTileIndex('shed-doors'), false, { least: .3 });
      // The dock lamp over the door, warm and bright enough to glow (refine round 4; it was a dim cream box).
      b.colour.setRGB(1.7, 1.15, .55); b.box('lamp', cx - .2, cx + .2, 4.8, 5, -.4, -.08);
      b.beacon(cx, 4.9, -.45, 2.2, 1.35, .55, .4);
      x.fixtures.push({ position: b.world(new THREE.Vector3(cx, 4.7, -.6)), target: b.world(new THREE.Vector3(cx, 0, -3)) });
    }
    b.colour.set('#4a4c50'); b.box('metal', -w / 2, w / 2, 5.2, 5.45, -2.4, 0, 'k');
    if (ordinaryFront(x)) b.kit(() => dockBrackets(b, lot, doors));
    b.print = signPrint('board', random() < .3 ? signIndex('board', '海運 KAIUN') : signIndex('board', random() < .5 ? '三栄海運' : '北辰物産'));
    // The operator's name was painted across the shed's front, doors and all. Over painted doors (round 22, in the same
    // plane) it fought them for every pixel, so there it sits above the canopy, as large as the wall up to the eave
    // allows at its own proportions (review of round 22). `shedSignAbove` 0 keeps it across the doors.
    const across = Math.min(w * .35, 7), above = Math.min(across, h - .3 - SHED_CANOPY_TOP);
    b.colour.set('#d8d2c8');
    if (isRealPicture()) b.colour.copy(ENAMEL_SIGN); // Paint on the shed: lit by the street, not from within.
    if (art22() && detail && shedSignAbove.value > 0 && above > .6) b.front('sign', -above, above, h - .3 - above, h - .3, -.1);
    else b.front('sign', -across, across, h - .4 - across, h - .4, -.1);
    b.colour.copy(shade(sheet, .85)); b.gableRoof('roof', -w / 2, w / 2, 0, d, h, 1.6, .3);
    roofCraft(x, h, 1.6, .3);
    b.colour.copy(sheet); b.gableEnds('wall', -w / 2, w / 2, 0, d, h, 1.6);
  } else {
    // A concrete store: few windows, a freight door on every floor.
    const storeys = Math.max(3, lot.storeys + 1), h = 4.4 * storeys, wall = drift(colour(random, CONCRETE), random), f = facade(random, wall, WINDOW_KIND.office);
    b.pattern = WALL_PATTERN.panels;
    shell(x, f, w, d, h);
    parapet(x, f.trim, w, d, h, .8, .25);
    const columns = Math.max(2, Math.round(w / 7));
    windowRows(x, f, -w / 2, w / 2, levels(4.4, 4.4, storeys).slice(1), evenColumns(-w / 2, w / 2, columns, 1.2), 2.4, 3.4, 0);
    if (ordinaryFront(x)) b.kit(() => warehousePiers(b, lot, h, columns, false));
    b.colour.copy(f.wall); b.front('wall', -w / 2, w / 2, 0, 4.4, 0);
    b.colour.set('#4a4a4e'); b.front('metal', -2.6, 2.6, 0, 3.6, -.06);
    if (art22() && detail) {
      // Round 22: the freight door, and a loading bay about every ten metres of the street floor either side of it, are
      // lit working bays (shop-tiles.ts `dock` tiles); the store's street floor was blank concrete from end to end.
      const bays = Math.max(1, Math.floor(w / 10));
      let centred = false;
      for (let k = 0; k < bays; k++) {
        let cx = -w / 2 + w * (k + .5) / bays;
        // The bay nearest the middle is the freight door itself.
        if (Math.abs(cx) < 5.6) { if (centred) continue; cx = 0; centred = true; }
        shopTiles(x, cx - 2.6, cx + 2.6, 3.6, -.08, '', 'dock', .1, 1, 70 + k, cx !== 0 && hashInts(lot.seed, 2022, 9, k) % 3 === 0 ? shopTileIndex('shed-doors') : -1, false,
          { least: .3 });
      }
      if (!centred) shopTiles(x, -2.6, 2.6, 3.6, -.08, '', 'dock', .1, 1, 69, -1, false, { least: .3 });
    }
    harbourLamps(x, w, 4);
    b.print = signPrint('fascia', signIndex('fascia', '三栄倉庫')); b.colour.set('#e8e8e8');
    b.front('sign', -Math.min(w * .3, 6), Math.min(w * .3, 6), h - 2.2, h - .6, -.06);
    rooftop(x, w, d, h, { tank: true });
  }
  if (detail === 2) {
    // Crates and drums on the apron, as on the harbour cutscene's quay.
    for (let i = 0, n = 2 + Math.floor(random() * 4); i < n; i++) {
      const cx = (random() - .5) * (w - 3), cz = -1.2 - random() * Math.max(.5, lot.clearance - 4);
      if (random() < .5) { b.colour.copy(colour(random, ['#7a5a3a', '#8a6a44', '#6a4a30'])); b.box('wall', cx - .6, cx + .6, 0, 1.1, cz - .6, cz + .6); }
      else { b.colour.copy(colour(random, ['#2e4f7a', '#7a2e2a', '#3e6a4a'])); b.cylinder('metal', cx, 0, cz, .3, .9, 8); }
    }
  }
}

// Dispatch and freight offices beside the sheds: a plain rendered box, small windows and a steel door under a canopy.
function portOffice(x: Context): void {
  if (isRealPicture() && x.lot.row === 1) {
    const deck = dispatchOffice(x.b, x.lot);
    roofCraft(x, deck);
    return;
  }
  const { b, lot, random } = x, w = lot.width, d = lot.depth, h = lot.storeys * 3.1;
  const f = facade(random, colour(random, CONCRETE), WINDOW_KIND.dark);
  shell(x, f, w, d, h, false, false);
  b.colour.copy(f.wall); b.front('wall', -w / 2, w / 2, 0, h, 0);
  windowRows(x, f, -w / 2, w / 2, levels(3.1, 3.1, lot.storeys), evenColumns(-w / 2, w / 2 - 2.5, 4, 1.2), 1, 2.2, 0);
  b.colour.set('#515956'); b.front('metal', w / 2 - 2.1, w / 2 - .9, 0, 2.15, -.04);
  b.colour.set('#6d726c'); b.box('metal', w / 2 - 2.6, w / 2 - .4, 2.4, 2.52, -.8, 0, 'k');
  parapet(x, f.trim, w, d, h, .25, .16);
}

/** A container yard: stacked boxes in rows, a fence and a floodlight mast. */
function containers(x: Context): void {
  if (x.lot.workingYard && isRealPicture()) return workingYard(x.b, x.lot, x.fixtures);
  const { b, lot, random, detail } = x, w = lot.width, d = lot.depth;
  const columns = Math.max(1, Math.floor((w - 2) / 6.4)), rows = Math.max(1, Math.floor((d - 2) / 2.75));
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const height = Math.floor(random() * (lot.storeys + 1));
    const x0 = -w / 2 + 1 + c * 6.4, z0 = 1 + r * 2.75;
    for (let level = 0; level < height; level++) {
      const tint = drift(colour(random, CONTAINERS), random, .06);
      // The open frontage takes a row of corrugated dry boxes in harbour.ts.
      // Draw the entire seed sequence so the piles behind it keep their shape.
      if (lot.cargoStack && !r && isRealPicture()) continue;
      b.colour.copy(tint); b.box('metal', x0, x0 + 6.06, level * 2.6, level * 2.6 + 2.59, z0, z0 + 2.44);
      if (detail) { b.colour.copy(shade(tint, .7)); b.side('metal', x0 - .01, z0 + .1, z0 + 2.34, level * 2.6 + .1, level * 2.6 + 2.5, -1); }
    }
  }
  b.colour.set('#5a5c60');
  if (detail) for (let px = -w / 2; px <= w / 2; px += 2.5) b.box('metal', px - .03, px + .03, -.2, 2.1, -.3, -.24, 'b');
  b.box('metal', -w / 2, w / 2, 1.95, 2.0, -.3, -.24, 'b');
  // The floodlight mast lights the yard and the street.
  const mast = (random() - .5) * w * .6;
  b.box('metal', mast - .15, mast + .15, 0, 18, d * .5 - .15, d * .5 + .15, 'b');
  b.colour.set('#fff0d0'); b.box('lamp', mast - 1.2, mast + 1.2, 18, 18.6, d * .5 - .5, d * .5 + .1);
  x.fixtures.push({ position: b.world(new THREE.Vector3(mast, 17.8, d * .4)), target: b.world(new THREE.Vector3(mast, 0, -2)) });
}

const BUILDERS: Readonly<Record<PeriodLot['typology'], (x: Context) => void>> = {
  shophouse, machiya, zakkyo, office, mansion, ministry, pachinko, station, parking, ryokan, hotel, house, warehouse, containers, 'port-office': portOffice,
};

/** Write one lot's building into the chunk builder; shop lights go to `fixtures`. `road`: the course, whose drawn kerb the light
 * pools follow (without it they are laid as if the kerb ran straight and parallel to the facade). */
export function buildLot(b: CityMeshBuilder, lot: PeriodLot, fixtures: CityFixture[], road: PoolRoad | null = null, terrain?: GroundSampler, cinema = false): void {
  const random = seeded(lot.seed ^ 0x9e3779b9), lift = lot.typology === 'parking' ? 0 : lot.rise + .1;
  // A shop orders one set of stamped shades. Keep the same print on both
  // approaches, independently of chunk origin, detail level and build order.
  b.frame(lot.x, lot.base + lift, lot.z, lot.yaw, isRealPicture() ? hashInts(lot.seed, 806) & 255 : 0);
  if (lift > 0) {
    // The plinth closes the slope under the ground floor.
    b.colour.set('#8f8a80'); b.box('stone', -lot.width / 2, lot.width / 2, -lift - .4, 0, 0, lot.depth, 'bt');
  }
  const x: Context = { b, lot, random, extra: seeded(lot.seed ^ 0x2f6b1d3c), detail: lot.row === 1 ? 2 : lot.row === 2 ? 1 : 0,
    toward: lot.side < 0 ? -1 : 1, fixtures, shop: null, tile: -1, pavement: null, fascia: '', road, terrain, cinema, bays: [], openings: [] };
  b.pattern = WALL_PATTERN.plain;
  b.paint = realPaint(lot);
  b.shojiMood = realShojiMood(lot);
  if (traditionalFront(x) && resortFront(x) && lot.typology === 'ryokan') b.shojiMood = 2;
  try { BUILDERS[lot.typology](x); } finally { b.paint = null; b.shojiMood = 0; }
  b.pattern = WALL_PATTERN.plain;
  b.kit(() => {
    realStreetSigns(x);
    realStreetClutter(x);
    if (traditionalFront(x)) {
      // The lamps already fly the club colours. A second low banner across
      // Nara's narrow shop fronts hides the display when approaching on a bend.
      const clearShop = b.signs === SIGN_REGIONS.nara && (lot.typology === 'machiya' || lot.typology === 'shophouse');
      if (lot.character !== 'gion' && !clearShop && !(b.signs === SIGN_REGIONS.aizu && merchantOx(b, lot))) townCrest(b, lot);
      if (resortFront(x) && !(lot.typology === 'machiya' && supperHouse(lot))) mountainShop(b, lot, SHOP_TILES[x.tile]?.id ?? '', x.pavement, terrain);
      if (b.signs === SIGN_REGIONS.aizu && ['lacquer', 'souvenirs', 'pottery', 'brushes', 'townhouse'].includes(SHOP_TILES[x.tile]?.id ?? ''))
        lacquerWindow(b, lot);
    }
  });
  b.pattern = WALL_PATTERN.plain;
}
