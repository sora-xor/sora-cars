/**
 * 1986 Tokyo lot layout for the street route. Presentation placement only:
 * route geometry, hazards, collision arithmetic and car state stay native.
 *
 * Every lot is a distinct building: its typology, size, storeys and seed come
 * from the district it stands in and a stable hash of its position, so the
 * same course always yields the same city, and no two buildings share a
 * template. Districts follow the route's authored sectors (Kanda's dense
 * mixed blocks, the palace moat, Kasumigaseki's ministries, Marunouchi's
 * 31 m office line); routes without a district table get Kanda.
 */
import { assignFronts, roadRegion, type Front } from './roads-plan';
import { AKECHI_TUNNEL, CASCADE, INCLINE, UMAGAESHI } from './iroha-sites';
import { BELL, DAIBUTSU_BEND, KASUGA_GATE, NANENDO } from './nara-sites';
import { CHION } from './kyoto-sites';
import { reserveTonosawa, TAMANOO, TAMANOO_HALF, tonosawaReaches } from './tonosawa-plan';
import { TOKIWA, TOKIWA_HALF } from './tokiwa-plan';
import { FUJIYA_GATE, FUJIYA_EXIT } from './fujiya-plan';
import { reserveSennindai } from './ohiradai-upper-plan';
import { NARAYA } from './naraya-plan';
import { NIKKO_BASHI, NIKKO_HALF } from './daiya-plan';
import { NISHI_SANDO } from './nishi-sando-plan';
import { NIKKO_BLOSSOM, YASUKAWA_OPENINGS } from './yasukawa-plan';
import { CARVER, KIYOTAKI_SHRINE, PUMP_DRIVE, SHIROGAKE, SHRINE_WALK } from './kiyotaki-sites';
import { KANAYA } from './kanaya-plan';
import { MIYA, MIYA_FORK } from './miyanoshita-plan';
import { reserveDeyamaShelf } from './deyama-shelf-plan';
import { CURVE_DRIVE, CURVE_HALF, reserveOhiradaiCurve } from './ohiradai-curve-plan';
import { DEYAMA, DEYAMA_DRIVE } from './deyama-plan';
import { yumotoBank } from './yumoto-plan';
import { originalHarborStation, SHINKO_1986, shinkoStation, type ArcadeRoadRevision } from '../../arcade-geography';
import type { PeriodLandmarkKind } from './landmarks';

export type PeriodSide = -1 | 1;
export type PeriodDistrict = 'kanda' | 'residential' | 'town' | 'office' | 'government' | 'moat' | 'park' | 'shrine' | 'temple' | 'pond'
  | 'onsen' | 'rural' | 'nikko' | 'harbour' | 'freight-yard' | 'forest' | 'quay' | 'ravine';
/** People and animals found on one route only (street-scenes.ts): Gion's maiko, Nara's deer, the Irohazaka monkeys. */
export type PeriodLocal = 'maiko' | 'deer' | 'monkeys';
/** Locals at a place: who, and how thick (maiko: their share of the walkers; deer and monkeys: a herd's or troop's chance per 6 m station). */
export interface PeriodLocals { readonly kind: PeriodLocal; readonly density: number }
export type PeriodTypology = 'shophouse' | 'machiya' | 'zakkyo' | 'office' | 'mansion' | 'ministry'
  | 'pachinko' | 'station' | 'parking' | 'ryokan' | 'hotel' | 'house' | 'warehouse' | 'containers' | 'port-office';
export interface PeriodCityPose { readonly p: number; readonly x: number; readonly y: number; readonly z: number; readonly heading: number; readonly width: number }
export interface PeriodCityCourse { readonly storySummer?: boolean; readonly length: number; readonly circuit: boolean; readonly poses: readonly PeriodCityPose[] }
/** An oriented rectangle: local +X is (cos yaw, -sin yaw), local +Z (the depth, away from the road) is (sin yaw, cos yaw). */
export interface PeriodFootprint { readonly x: number; readonly z: number; readonly yaw: number; readonly halfX: number; readonly halfZ: number }
export interface PeriodLot {
  readonly roadFront?: Front;
  readonly id: string;
  readonly seed: number;
  readonly typology: PeriodTypology;
  readonly district: PeriodDistrict;
  /** Local building tradition, independent of the district's people and street furniture. */
  readonly character?: BuildingCharacter;
  /** This warehouse repeats its operator’s fascia on its approach-facing side. */
  readonly warehouseFlankName?: boolean;
  /** Pumps and fittings used on the reconstructed Route 120. */
  readonly nikkoPumps?: true;
  /** Equipment at a loading gate on the reconstructed harbour road. */
  readonly workingYard?: 'carrier' | 'truck';
  /** Bonded storage with its front stack facing the street. */
  readonly cargoStack?: true;
  /** A named site's reserved plot separates this rear facade from the kerb. */
  readonly blockedForecourt?: true;
  /** 1 is the street frontage; 2-4 stand progressively farther back. */
  readonly row: 1 | 2 | 3 | 4;
  readonly side: PeriodSide;
  readonly p: number;
  /** Front-centre of the facade at the lot's lowest grade; the facade faces -Z (the road). */
  readonly x: number; readonly z: number; readonly yaw: number;
  /** Metres from the road edge to the facade. */
  readonly clearance: number;
  readonly width: number; readonly depth: number; readonly storeys: number;
  readonly base: number;
  /** Grade difference under the footprint, closed by a plinth. */
  readonly rise: number;
  readonly footprint: PeriodFootprint;
  /** Round 27, the real picture: a block built to a plan of its own (PeriodStreetPlan.realBlocks), not from its typology's draws. */
  readonly style?: PeriodBlockStyle;
  /** Round 27 (CITY, fourth pass), the real picture's layouts only: how far its -X and +X flanks stand clear of the
   * neighbouring lots and canals (metres, tested at .2, .5 and 1.45; 0 under .2), for the flank kit (fire stairs, meters). */
  readonly realFlankGap?: readonly [number, number];
  /** Round 27 (CITY, fifth pass), the real picture's layouts only: the one sign a planned street hangs on this lot
   * (PeriodStreetPlan.realSigns). */
  readonly realSign?: PeriodRealSign;
}
/** Round 27 (CITY, fifth pass), the real picture: a planned street's own signs: the owner's target's pink hotel sign (a
 * projecting lightbox high on a frontage) and a big rooftop board ringed with chasing bulbs, in view from the start. */
export type PeriodRealSign = 'hotel' | 'roof-board';
/** Round 27, the real picture: the blocks built to a plan (buildings.ts): a glass-walled office over a boutique, or over shops. */
export type PeriodBlockStyle = 'glass-boutique' | 'glass-shops';
/** Round 27, the real picture: a block standing on the frontage in place of the lots drawn there (PeriodStreetPlan.realBlocks). */
export interface PeriodRealTowers {
  readonly clusters: number;
  readonly perCluster: readonly [number, number];
  /** Every tower at least `near` metres from the road; cluster centres up to `far`. */
  readonly near: number;
  readonly far: number;
  readonly storeys: readonly [number, number];
}
export interface PeriodRealRise {
  readonly row: 1 | 2 | 3 | 4;
  readonly typologies: readonly PeriodTypology[];
  readonly storeys: readonly [number, number];
  readonly share: number;
  /** Only between these course positions, on this side (both or neither). */
  readonly from?: number;
  readonly to?: number;
  readonly side?: PeriodSide;
  /** Built as this typology instead (an office tower in a tenant block's place). */
  readonly as?: PeriodTypology;
}
export interface PeriodRealBlock {
  /** The frontage's stretch (progress, m): every frontage lot whose middle lies in it gives way to the block. */
  readonly from: number; readonly to: number; readonly side: PeriodSide;
  readonly typology: PeriodTypology; readonly style: PeriodBlockStyle;
  readonly storeys: number; readonly depth: number;
}
/** A river crossing the route square at progress `p`, `span` metres each way: under the Shuto
 * Expressway (Manaita Bridge) or beside Nikko's vermilion Shinkyo. */
export interface PeriodCrossing {
  readonly p: number; readonly span: number;
  /** The Nihonbashi River under the expressway (default), Nikko's Shinkyo gorge, or a plain river such as the Kamo. */
  readonly kind?: 'expressway' | 'shinkyo' | 'river' | 'gorge' | 'tamanoo' | 'tokiwa';
  /** Outer parapets on a road bridge, beyond the kerb walk. */
  readonly rail?: 'steel' | 'concrete' | 'giboshi';
  /** Number of steel spans on an Irohazaka crossing. The deck follows the road grade. */
  readonly mountainSpans?: 1 | 3;
  /** Width in the bridge inventory, interpreted as the asphalt between flush drains. */
  readonly asphaltWidth?: number;
  /** Half the channel width along the road, or half the measured deck length on mountain bridges. */
  readonly half?: number;
}

/** A narrow parapet plinth replaces the footway over the ravine. Start the
 * taper one road sample before the deck so the abutments sit within that
 * section even when their stations fall between samples. */
export function deckOrTaper(bridges: readonly PeriodCrossing[], p: number) {
  for (const site of bridges) {
    if ((site.mountainSpans || site.rail === 'giboshi') && site.half && Math.abs(p - site.p) < site.half + 15) return site;
  }
  return undefined;
}

export function mountainDeckSection(bridges: readonly PeriodCrossing[], p: number, halfWidth: number) {
  const site = deckOrTaper(bridges, p);
  if (!site) return { asphalt: halfWidth, kerb: 1.67 };
  const beyond = Math.abs(p - site.p) - site.half!;
  const t = clamp((beyond - 5) / 10, 0, 1);
  // Nikkō-bashi has 11 m between kerbs, with a 2.5 m footway on
  // either side. The 50 cm shoulders lie beyond the racing surface.
  if (site.rail === 'giboshi') {
    const add = (5.5 - halfWidth) * (1 - t);
    return { asphalt: halfWidth + add, kerb: (8 - halfWidth) * (1 - t) + 1.67 * t };
  }
  const inset = site.asphaltWidth ? Math.max(0, halfWidth - site.asphaltWidth / 2) : 0;
  return { asphalt: halfWidth - inset * (1 - t), kerb: .67 + t };
}
/**
 * A canal beside and under the road along its real course, such as Kyoto's Biwa canal (琵琶湖疏水, 1890) at Okazaki,
 * which runs beside Niōmon-dōri and under Keiryū-bashi before the great torii: a channel `width` metres wide between
 * dressed-stone walls, its water `depth` metres below the road beside it, through `points` in the route's own metres
 * (x west, z north, by the track compiler's projection).
 */
export interface PeriodCanal {
  readonly points: readonly (readonly [number, number])[];
  readonly width: number; readonly depth: number;
}
/** The road and its kerb walkway stand over a canal this far beyond the road edge (m): the bridge deck. */
export const CANAL_DECK = 1.7;
/** A canal's stone coping and railing beyond each wall (m). */
export const CANAL_COPING = .5;
/** How far (x, z) lies from the nearest canal's wall (m; negative inside its channel), or Infinity without canals. */
export function canalDistance(canals: readonly PeriodCanal[], x: number, z: number): number {
  let best = Infinity;
  for (const canal of canals) for (let i = 1; i < canal.points.length; i++) {
    const [ax, az] = canal.points[i - 1]!, [bx, bz] = canal.points[i]!, dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - canal.width / 2);
  }
  return best;
}
/** A canal's channel and coping, segment by segment (local X along the segment), for lots and planting to keep off. */
export function canalFootprints(canal: PeriodCanal): PeriodFootprint[] {
  const out: PeriodFootprint[] = [];
  for (let i = 1; i < canal.points.length; i++) {
    const [ax, az] = canal.points[i - 1]!, [bx, bz] = canal.points[i]!, dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
    if (length < 1e-6) continue;
    out.push({ x: (ax + bx) / 2, z: (az + bz) / 2, yaw: Math.atan2(-dz / length, dx / length), halfX: length / 2 + .5,
      halfZ: canal.width / 2 + CANAL_COPING + .1 });
  }
  return out;
}
/** A single landmark beside the road, its footprint reserved before lots are placed. */
export interface PeriodLandmark {
  readonly p: number; readonly side: PeriodSide;
  readonly kind: 'marine-tower' | 'liner' | 'sakurada-gate' | 'hanzo-gate' | 'nijubashi' | 'ohiradai' | 'ajisai-bridge' | 'yumoto-bus' | PeriodLandmarkKind;
  /** Metres from the road edge to the near face, and the footprint along and across the road. */
  readonly clearance: number; readonly length: number; readonly depth: number;
  /** Width of the paved approach across a landscaped forecourt, in metres. */
  readonly approach?: number;
  /** Side entrance measured along the street from the centre of the site. */
  readonly approachOffset?: number;
  /** A warehouse approached at its short end, with its long side extending away from the road. */
  readonly gableToRoad?: boolean;
  /** The street is laid out as if the site were empty, then loses the lots the site covers: no other lot moves. */
  readonly replaces?: true;
  /** Where the site stood when the street was laid out, for one moved since. The street is still laid out round that
   * ground, then the site takes its own as with `replaces`: no other lot moves. */
  readonly laidOutAt?: number;
}
/** Route furniture placed by hand: footbridges (歩道橋) and blue guide signs (`guide` atlas index), by progress. */
export interface PeriodStreetPlan {
  /** Broadcast airship's station above an open stretch, in metres from a road pose. */
  readonly airship?: { readonly p: number; readonly forward: number; readonly left: number; readonly height: number;
    /** Turn from broadside in radians as the ship crosses the street. */
    readonly yaw?: number };
  readonly riverside?: 'hakone' | 'nikko';
  /** Route 119 has two station forecourts before the climb to the Daiya. */
  readonly nikkoStations?: true;
  /** The two pre-redevelopment stations and the Hayakawa on the reconstructed pass. */
  readonly hakone1986?: true;
  /** Paved junctions without their own landmark lot. */
  readonly approaches?: readonly PeriodApproach[];
  /** Street-specific building stock, in metres along the route. Open districts always stay open. */
  readonly buildings?: readonly { from: number; to: number; character?: BuildingCharacter;
    /** First plot in each row of an established block, independent of the previous street's lot widths. */
    rowStarts?: { left: readonly number[]; right: readonly number[] };
  }[];
  /** Club meets have supporters by the start line. Working streets keep their regular pedestrians. */
  readonly raceCrowds?: boolean;
  /** Raised sections of the starting quay where spectators can stand behind the rail. */
  readonly quaySpectators?: readonly { from: number; to: number; side: PeriodSide }[];
  /** The old rest house beyond the Irohazaka finish, in course metres. */
  readonly akechidaira?: { readonly x: number; readonly z: number };
  readonly akechidairaSummit?: { readonly x: number; readonly z: number };
  /** JNR station entrance in world coordinates, beyond the start of Ōmachi-dōri. */
  readonly aizuStation?: { readonly x: number; readonly z: number };
  /** Outside of the right-hand bend at 黒髪平. */
  readonly kurokamidaira?: LookoutSite;
  /** Position of a street-facing warehouse with its name painted on its flank. */
  readonly namedWarehouse?: { readonly p: number; readonly side: PeriodSide };
  readonly footbridges: readonly number[]; readonly guides: readonly { readonly p: number; readonly sign: number }[];
  /** Great structures that straddle the road: Heian Jingū's torii over Jingū-michi, a concrete tied-arch bridge of
   * `span` metres (Hakone's Asahi-bashi and Chitose-bashi), a railway's girder crossing overhead (Deyama), or a toll
   * gate's canopy (Shin-Wakakusayama). */
  readonly arches?: readonly { readonly p: number; readonly kind: 'heian-torii' | 'tied-arch' | 'rail-girder' | 'level-crossing' | 'toll-canopy'; readonly span?: number;
    /** A level crossing's tracks, their gauge in metres, how far the line runs beyond the kerb to the right and left,
     * and whether a station's staggered platforms stand either side of the road (Keihan's Shijo). */
    readonly tracks?: number; readonly gauge?: number; readonly reach?: readonly [number, number]; readonly station?: boolean;
    /** Track direction in radians from the road normal toward increasing chainage. */
    readonly skew?: number;
    /** A second bridge beside a tied arch on this side: Shin-Asahi-bashi's steel box girder (1967), the downhill lane. */
    readonly beside?: PeriodSide }[];
  /** Progress of a shrine front's great torii (absent: near the start of its precinct). Yasukuni's first torii. */
  readonly torii?: number;
  /** A park on `side` that ends at a sea wall `edge` metres beyond the road edge, with the harbour beyond it
   * (Yamashita Park, Hikawa Maru moored at its wall). */
  readonly seaPark?: { readonly from: number; readonly to: number; readonly side: PeriodSide; readonly edge: number };
  /** Progress ranges where flowering cherries stand along an Arcade road (absent: wherever it is wooded). Nikkō's
   * main street has no cherry avenue; they stand by the Daiya, round the Tamozawa villa and wild on the hillsides. */
  readonly blossom?: readonly (readonly [number, number])[];
  /** Structures that run along the road (road-structures.ts): a rock shed over it, open to `side` (Kanrei-dōmon); a
   * railway viaduct beside it on `side`, `clearance` metres beyond the road edge (the Yamashita Rinkō line); or a
   * street tramway's double track down the middle of it under its trolley wires (the Keishin line on Sanjō-dōri). */
  readonly galleries?: readonly { readonly from: number; readonly to: number; readonly kind: 'rock-shed' | 'viaduct' | 'tram-track' | 'freight-sidings' | 'keage-incline'; readonly side: PeriodSide; readonly clearance?: number }[];
  /** Small roadside boards, such as Irohazaka's numbered kana at each curve. */
  readonly markers?: readonly { readonly p: number; readonly side: PeriodSide; readonly text: string }[];
  /** Progress ranges (metres, start and end) carpeted with fallen maple leaves, their open verges thick with autumn
   * shrubs: the routes' autumn stretches. */
  readonly litter?: readonly (readonly [number, number])[];
  /** Progress ranges where Japanese cedars (杉) stand dark among the trees behind the verge, as on Nikko's mountain roads. */
  readonly cedars?: readonly (readonly [number, number])[];
  readonly mountainWoods?: 'irohazaka';
  /** Late autumn: the broadleaf woods along the route turn crimson, orange and gold (autumn-foliage.ts). */
  readonly autumn?: boolean;
  /** Round 26, the real picture: a city that works late (window-suites.ts LATE_FLOOR): each block lights this share of its
   * upper rooms (drawn from the range, low and high) by whole floors and long runs. Absent: the rooms' own lit hours. */
  readonly lateRooms?: readonly [number, number];
  /** Round 27 (CITY), the real picture only (PeriodCityOptions.real): blocks built whole on the frontage in place of the lots
   * drawn there (the Tokyo start's glass-walled offices and boutique, the owner's decision); every other lot is drawn and
   * placed as before. */
  readonly realBlocks?: readonly PeriodRealBlock[];
  /** Round 27 (CITY, fifth pass), the real picture only: a sign hung on the frontage lot (a planned block's included)
   * standing at `at` on `side` (none if no row-one lot stands there); every lot stands as before. */
  readonly realSigns?: readonly { readonly at: number; readonly side: PeriodSide; readonly sign: PeriodRealSign }[];
  /** The Real picture can raise inns along a frontage or towers in the back rows.
   * A stable share of matching lots gains storeys on its existing footprint. */
  readonly realRise?: readonly PeriodRealRise[];
  /** Round 27 (CITY), the real picture only: clusters of far office towers round the circuit's outside (skyline.ts
   * realCityTowers), the target's lit towers receding into the rain at the end of a long street. */
  readonly realTowers?: PeriodRealTowers;
  /** The share of fallen leaves that are gold (0 by default), and extra leaves a metre in each kerb drift, up to `until`
   * (progress, m; the route's end by default): the afternoon routes' repaints strew gold among the crimson and pile the
   * kerbs thick, where under the dusk routes' lamp pools gold leaves read as a gold speckle. */
  readonly afternoonLeaves?: { readonly gold: number; readonly drifts: number; readonly until?: number };
  /** The route's forest districts rise as forest banks (terrain.ts `createTerrain`), not a shared hillside: their verge is
   * paved up to the bank (periodCityGroundCut) and holds only its understory, the race's own forest standing on the bank. */
  readonly forestBanks?: boolean;
  /** Canals along their real courses (PeriodCanal): the ground opens over them, lots keep off and trees stand on their banks. */
  readonly canals?: readonly PeriodCanal[];
}
/** Where a district asks for open ground (moat, park, shrine precinct) instead of lots. */
export interface PeriodOpenRun { readonly district: PeriodDistrict; readonly side: PeriodSide; readonly start: number; readonly end: number }
export type PeriodApproach = Pick<PeriodLandmark, 'p' | 'side' | 'approach' | 'approachOffset'>;

/** The oblique JNR crossing cuts each pavement at a different station. Include
 * the gap to the raised gates so the kerb ramps and rail ends clear the ballast. */
type RailApproach = PeriodApproach & { approach: number; deckY: number };
export const CROSSING_DECK_HEIGHT = .036;
function railApproaches(course: PeriodCityCourse, street?: PeriodStreetPlan): RailApproach[] {
  const result: RailApproach[] = [];
  for (const arch of street?.arches ?? []) {
    if (arch.kind !== 'level-crossing' || !arch.skew) continue;
    const at = poseAt(course, arch.p), margin = (at.width + 1.05) * Math.tan(arch.skew);
    const half = ((arch.tracks ?? 2) - 1) * 1.9 + 3.4;
    for (const side of [-1, 1] as const) {
      result.push({ side, p: arch.p + side * margin, approach: 2 * half / Math.cos(arch.skew), deckY: at.y + CROSSING_DECK_HEIGHT });
    }
  }
  return result;
}

export interface PeriodCityLayout {
  readonly railApproaches: readonly RailApproach[];
  readonly course: PeriodCityCourse;
  readonly lots: readonly PeriodLot[];
  readonly open: readonly PeriodOpenRun[];
  readonly crossings: readonly PeriodCrossing[];
  readonly landmarks: readonly PeriodLandmark[];
  /** The district on each side, as the layout was built. */
  readonly districtAt: (p: number, side: PeriodSide) => PeriodDistrict;
  /** The route's own locals at a progress, if any. */
  readonly localsAt: (p: number) => PeriodLocals | null;
  readonly street: PeriodStreetPlan;
  /** The ground's height used for lots and roadside structures. */
  readonly groundHeightAt: (x: number, z: number) => number | null;
  /** Vegetation can stand on a wooded hillside without admitting buildings onto that ground. */
  readonly vegetationGroundHeightAt: (x: number, z: number) => number | null;
  readonly chunkLength: number;
  readonly chunks: ReadonlyMap<number, readonly PeriodLot[]>;
  readonly stats: { readonly attempts: number; readonly placed: number; readonly road: number; readonly occupied: number; readonly grade: number };
}
export interface PeriodCityOptions {
  /** The district on one side of the road at a progress. */
  readonly districtAt?: (p: number, side: PeriodSide) => PeriodDistrict;
  readonly localsAt?: (p: number) => PeriodLocals | null;
  /** Open runs already computed for the ground cut (periodCityOpenRuns). */
  readonly open?: readonly PeriodOpenRun[];
  readonly crossings?: readonly PeriodCrossing[];
  readonly landmarks?: readonly PeriodLandmark[];
  readonly street?: PeriodStreetPlan;
  /** The clipped urban ground; a missing hit rejects the lot. */
  readonly groundHeightAt: (x: number, z: number) => number | null;
  /** Optional ground for vegetation only; defaults to the lot sampler. */
  readonly vegetationGroundHeightAt?: (x: number, z: number) => number | null;
  readonly chunkLength?: number;
  /** Round 27: the layout is for the real picture (its street plan's realBlocks stand; the other pictures never see them). */
  readonly real?: boolean;
}

/**
 * The Tokyo route's sectors (route data, `sector` per sample), right and left of
 * the driver. The loop runs counter-clockwise around the palace, so its moats
 * and parks are on the left. Plausible period character, not a survey.
 */
export const TOKYO_1986_DISTRICTS: readonly { readonly right: PeriodDistrict; readonly left: PeriodDistrict }[] = [
  { right: 'kanda', left: 'kanda' },            // 0 Manaita Bridge to Kudanshita
  { right: 'shrine', left: 'park' },            // 1 Yasukuni-dori, the shrine front and Kitanomaru
  { right: 'residential', left: 'moat' },       // 2 Chidorigafuchi; Ichibancho's mansions and embassies
  { right: 'office', left: 'moat' },            // 3 Hanzomon to Miyakezaka
  { right: 'government', left: 'government' },  // 4 the Diet front
  { right: 'government', left: 'moat' },        // 5 Kasumigaseki to Sakuradamon
  { right: 'office', left: 'moat' },            // 6 the Hibiya turn
  { right: 'office', left: 'moat' },            // 7 Wadakura to Takebashi, Marunouchi and Otemachi
  { right: 'kanda', left: 'kanda' },            // 8 back into Kanda
];
/** The Shuto Expressway rides above the Nihonbashi River, which the route crosses at Manaita Bridge. */
export const TOKYO_1986_CROSSINGS: readonly PeriodCrossing[] = [{ p: 4, span: 300 }];
/** The river channel and the expressway deck, metres from the crossing's centre line and above the road. */
export const RIVER = { half: 11, level: -4.6, deck: 11.5, deckHalf: 8.5 } as const;
/**
 * The Arcade courses in the real world of 1986. Each is three laps drawn end to end, and that whole length follows
 * one real road at true scale (src/game/arcade-geography.ts carries its heights). The stretches below name the
 * places along it in order, each up to `to` metres along the course, with the district on either side of a driver.
 * Sources, real distances and what is unconfirmed are in world/research/arcade/README.md.
 *
 * - Midnight Circuit: National Route 1 from Hakone-Yumoto station up the Haya-kawa gorge through Tōnosawa and
 *   Ōhiradai to Miyanoshita and the Fujiya Hotel, 95 m to 415 m.
 * - Harbor Run: from Sakuragichō station along Honchō-dōri and over Bankoku-bashi onto Shinkō Pier, past its
 *   red-brick warehouses and back over Shinkō-bashi to Kaigan-dōri and Yamashita Park, under the 1984 expressway at
 *   Yamashita-bashi, below the Yamate bluff, sharp left at Kominato and out along Honmoku Pier to the Symbol Tower
 *   (July 1986). Past Bankoku-bashi the sea is on the left.
 * - Sakura Pass: from the JNR Nikkō station up the main street to Shinkyō, then Route 120 along the Daiya past
 *   Tamozawa to the rise before Kiyotaki, 532 m to 707 m.
 */
export interface ArcadeStretch {
  readonly to: number; readonly place: string; readonly right: PeriodDistrict; readonly left: PeriodDistrict;
  /** How the land stands beside the road, right then left, as a factor on the bank beyond the 18 m strip
   * (terrain.ts): 1 the plain 22 m bank, more a steeper hillside, negative a slope falling to a valley or river. */
  readonly banks: readonly [number, number];
}
const stretch = (to: number, place: string, banks: readonly [number, number], right: PeriodDistrict, left: PeriodDistrict = right): ArcadeStretch =>
  ({ to, place, right, left, banks });
export const ARCADE_1986_STRETCHES: readonly (readonly ArcadeStretch[])[] = [[
  // The station stands under its hill on the right, the Haya-kawa runs below on the left.
  stretch(470, '箱根湯本 駅前商店街', [1.3, -.4], 'onsen'),
  // Over Asahi-bashi to the south bank: Yusaka-yama's cliff on the left, the river on the right, and back over Chitose-bashi.
  stretch(990, '旭橋・函嶺洞門・千歳橋', [-.7, 1.9], 'forest'),
  stretch(1350, '塔ノ沢温泉 福住楼・環翠楼・一の湯', [1.4, -.4], 'onsen'),
  // The climb: Sengen-yama's flank on the left, the gorge falling away on the right toward Myōjōgatake.
  stretch(4080, '出山・常盤橋 早川渓谷', [-1, 1.8], 'forest'),
  stretch(4280, '大平台 ヘアピン', [-.6, 1.4], 'rural', 'forest'),
  stretch(4620, '大平台温泉', [-.5, 1.2], 'onsen'),
  stretch(5700, '大平台 → 宮ノ下', [-1, 1.8], 'forest'),
  stretch(6000, '宮ノ下 東', [-.7, 1.4], 'onsen', 'rural'),
  stretch(Infinity, '宮ノ下温泉 奈良屋・富士屋ホテル', [-.7, 1.4], 'onsen'),
], [
  // From Sakuragichō station along Honchō-dōri, the old bank street, over Benten-bashi and up to Bankoku-bashi.
  stretch(110, '桜木町駅前', [0, 0], 'kanda', 'office'),
  stretch(650, '本町通り 弁天橋・馬車道', [0, 0], 'office'),
  stretch(940, '万国橋通り', [0, 0], 'harbour', 'office'),
  stretch(1560, '新港埠頭 上屋と赤レンガ倉庫', [0, 0], 'harbour'),
  stretch(1640, '新港橋', [0, 0], 'harbour'),
  // South to Kaigan-dōri: the Customs stands back across the block on the right, Zō-no-hana's quay on the left.
  stretch(1890, '海岸通り 象の鼻・横浜税関', [0, 0], 'office', 'quay'),
  stretch(2050, '神奈川県庁', [0, 0], 'office', 'quay'),
  stretch(2190, '大さん橋入口 シルクセンター', [0, 0], 'office', 'quay'),
  stretch(3030, '山下公園通り', [0, 0], 'office', 'park'),
  stretch(3140, '山下埠頭入口・山下橋', [0, 0], 'harbour'),
  // The Yamate bluff stands some 40 m over Shin-Yamashita, Harbor View Park on its edge; the timber basin on the left.
  stretch(3290, '新山下 バンドホテル', [1.2, 0], 'town', 'quay'),
  stretch(3760, '新山下 山手の崖下', [1.9, 0], 'town', 'quay'),
  stretch(4160, '新山下 貯木場', [1.4, 0], 'town', 'quay'),
  stretch(4500, '小港', [.8, 0], 'town', 'harbour'),
  // A sharp left at Kominato onto the pier road, past the cleared ground of the old US Navy housing.
  stretch(4760, '小港 本牧ふ頭入口', [.5, 0], 'town', 'harbour'),
  stretch(5300, '本牧 接収解除地', [.3, 0], 'park', 'harbour'),
  stretch(5800, '本牧ふ頭入口', [0, 0], 'harbour'),
  stretch(6100, '本牧ふ頭 A突堤', [0, 0], 'harbour', 'quay'),
  stretch(6450, '本牧ふ頭 B・C突堤', [0, 0], 'harbour'),
  stretch(6950, '本牧ふ頭 D突堤 コンテナヤード', [0, 0], 'harbour'),
  stretch(7350, '本牧ふ頭 D突堤 岸壁', [0, 0], 'harbour', 'quay'),
  stretch(Infinity, '横浜港シンボルタワー', [0, 0], 'harbour'),
], [
  // The main street lies on the valley floor; City Hall's stone wall and the Kanaya's bluff stand on the left.
  stretch(120, '国鉄日光駅前', [.3, .3], 'nikko'),
  stretch(1740, '日光街道 松原町・石屋町・御幸町・鉢石', [.4, .7], 'nikko'),
  stretch(1920, '神橋・日光橋', [1.2, 1], 'forest'),
  // Route 120 under the Sannai hill, the Daiya below on the left.
  stretch(2440, '山内 大谷川沿い', [1.5, -.6], 'forest'),
  stretch(2640, '西参道', [1, -.3], 'nikko'),
  stretch(2950, '安川町・本町', [.8, -.3], 'nikko', 'town'),
  stretch(3180, '田母沢御用邸', [.8, -.4], 'town', 'park'),
  stretch(3250, '田母沢橋', [.8, -.4], 'forest'),
  stretch(3552, '花石町 東', [.8, -.4], 'town', 'residential'),
  stretch(4060, '花石町・久次良町', [.9, -.4], 'town', 'rural'),
  stretch(4500, '久次良町 西', [1.3, -.8], 'rural', 'forest'),
  stretch(5420, '荒沢・白崖', [1.6, -1], 'forest'),
  stretch(Infinity, '清滝', [.8, .4], 'town'),
]];
/**
 * Tokyo's 1986 landmarks at their places on the loop (route progress; side 1 is the palace side, -1 the outer
 * side), placed by projecting each building's real position onto the route (world/research/routes/tokyo-1986.md).
 * The route's own line strays 40-220 m from the real streets in places, so positions hold to a few tens of metres.
 * In route order: Hotel Grand Palace 200 m behind Kudanshita, Kudan Kaikan, the Budokan deep in Kitanomaru Park, the
 * stone lighthouse opposite the shrine, the British Embassy, Hanzomon, the National Theatre and the Supreme Court
 * behind their forecourts, the Diet and its front garden's clock tower, Police headquarters on the left and the
 * Ministry of Justice on the right of Sakurada-dori, the gate and Nijubashi across the water, then Hibiya-dori's
 * frontage (Dai-ichi Seimei, the Kokusai Building and Imperial Theatre, Tokyo Kaikan, Meiji Seimei Kan, the Yusen Building, Tokyo
 * Kaijo past Wadakura), the Palace Hotel and Mitsui & Co. facing the moats, and the Palace Side Building at Takebashi.
 */
export const TOKYO_1986_LANDMARKS: readonly PeriodLandmark[] = [
  { p: 257, side: -1, kind: 'grand-palace', clearance: 190, length: 48, depth: 34 },
  { p: 232, side: 1, kind: 'kudan-kaikan', clearance: 6, length: 70, depth: 28 },
  // The Budokan stands about 200 m into Kitanomaru Park; from Kudanzaka its roof shows over the trees.
  { p: 376, side: 1, kind: 'budokan', clearance: 120, length: 100, depth: 122 },
  { p: 409, side: 1, kind: 'kudan-lighthouse', clearance: 10, length: 9, depth: 9 },
  // Centre the drive between the lamps and beyond the kerb pole at 1,520 m.
  { p: 1528, side: -1, kind: 'british-embassy', clearance: 5.6, length: 182, depth: 56 },
  { p: 1812, side: 1, kind: 'hanzo-gate', clearance: 4, length: 14, depth: 60 },
  // FM Center on the south side of the Hanzōmon junction. The approach side
  // of the site includes a setback before the chamfered corner on Uchibori.
  { p: 1842, side: -1, kind: 'fm-center', clearance: 4.5, length: 40, depth: 44 },
  { p: 2045, side: -1, kind: 'national-theatre', clearance: 40, length: 110, depth: 50, approach: 14 },
  { p: 2160, side: -1, kind: 'supreme-court', clearance: 40, length: 100, depth: 50, approach: 22 },
  // The Parliamentary Museum at the north end of the Diet's front garden, behind its trees.
  { p: 2474, side: 1, kind: 'parliamentary-museum', clearance: 23, length: 115, depth: 60, replaces: true },
  { p: 2592, side: 1, kind: 'clock-tower', clearance: 60, length: 14, depth: 16 },
  { p: 2724, side: -1, kind: 'diet', clearance: 4, length: 220, depth: 150 },
  // The Foreign Ministry inside the turn from Kokkai-dōri into Sakurada-dōri, and the Finance Ministry across from it.
  // Each lot takes in the ground before its building, up to the pavement.
  { p: 3116, side: 1, kind: 'foreign-ministry', clearance: 3.4, length: 126, depth: 58, replaces: true },
  { p: 3153, side: -1, kind: 'finance-ministry', clearance: 3.4, length: 125, depth: 152, replaces: true },
  { p: 3287, side: 1, kind: 'foreign-ministry-court', clearance: 3.4, length: 96, depth: 145, replaces: true },
  { p: 3602, side: 1, kind: 'police', clearance: 8, length: 50, depth: 40 },
  { p: 3633, side: -1, kind: 'justice', clearance: 40, length: 96, depth: 36 },
  { p: 3772, side: 1, kind: 'sakurada-gate', clearance: 4, length: 20, depth: 70 },
  { p: 4060, side: 1, kind: 'nijubashi', clearance: 4, length: 70, depth: 70 },
  { p: 4445, side: -1, kind: 'daiichi', clearance: 7, length: 74, depth: 40 },
  { p: 4530, side: -1, kind: 'kokusai', clearance: 7, length: 84, depth: 40 },
  { p: 4642, side: -1, kind: 'tokyo-kaikan', clearance: 7, length: 68, depth: 51, approach: 8.6, approachOffset: -29.6 },
  { p: 4790, side: -1, kind: 'meiji-seimei', clearance: 7, length: 71, depth: 40 },
  { p: 5070, side: -1, kind: 'yusen', clearance: 7, length: 46, depth: 40 },
  { p: 5240, side: -1, kind: 'kaijo', clearance: 8, length: 50, depth: 40 },
  { p: 5410, side: -1, kind: 'palace-hotel', clearance: 8, length: 100, depth: 40 },
  { p: 5620, side: -1, kind: 'mitsui-bussan', clearance: 12, length: 68, depth: 46 },
  // Ōtemachi 1-3-4, the weather bureau and its forecourt facing the moat.
  { p: 6010, side: -1, kind: 'otemachi-weather', clearance: 5, length: 110, depth: 85 },
  { p: 6170, side: -1, kind: 'palace-side', clearance: 8, length: 104, depth: 30 },
];
/**
 * Where Tokyo's ground differs from its sector's district (OpenStreetMap's moats, parks and buildings sampled every
 * 20 m along the loop): the National Theatre's forecourt and the Supreme Court's grounds open on the outer side of
 * Hayabusacho; the Diet's front garden lies across the road from the Diet; Sakurada-dori runs between Kasumigaseki's
 * ministries, with no moat beside it until the Sakuradamon crossing; and Hibiya Park faces the moat from
 * Iwaida-bashi to the Hibiya crossing.
 */
export const TOKYO_1986_OVERRIDES: readonly { readonly from: number; readonly to: number; readonly side: PeriodSide; readonly district: PeriodDistrict }[] = [
  { from: 1990, to: 2215, side: -1, district: 'park' },
  { from: 2408, to: 2960, side: 1, district: 'park' },
  { from: 3199, to: 3745, side: 1, district: 'government' },
  { from: 3990, to: 4335, side: -1, district: 'park' },
];
/** Tokyo's district on one side at a lap position, its sector's unless an override covers it. */
export function tokyoDistrictAt(sector: number, p: number, side: PeriodSide): PeriodDistrict {
  const override = TOKYO_1986_OVERRIDES.find(item => item.side === side && p >= item.from && p < item.to);
  if (override) return override.district;
  const row = TOKYO_1986_DISTRICTS[sector] ?? TOKYO_1986_DISTRICTS[0]!;
  return side < 0 ? row.right : row.left;
}
/** Tokyo's footbridges and the guide signs before Kudanshita, Hanzomon, Kasumigaseki and Otemachi. */
export const TOKYO_1986_STREET: PeriodStreetPlan = { footbridges: [118, 2530, 5650, 6730], torii: 491,
  // The blocks past the Diet's garden keep the plots they had before the garden was carried back to 2,408 m.
  buildings: [{ from: 2960, to: 2960, rowStarts: { left: [2964.679770095784, 2961.0378839454615, 2961.068860608591], right: [] } },
    { from: 4335, to: 5485, character: 'marunouchi' }],
  guides: [{ p: 60, sign: 0 }, { p: 1690, sign: 1 }, { p: 3090, sign: 2 }, { p: 5090, sign: 3 }, { p: 6560, sign: 7 }],
  // Kanda's zakkyo floors open at night and Marunouchi's and Kasumigaseki's offices worked late (the real picture): a
  // block lights 0.6 to all of its upper rooms (the coordinator's 0.45-0.85 put out more rooms than the 98% lit before).
  lateRooms: [.6, 1],
  // Round 27 (CITY, the owner's decision): the real picture's start stands between glass-walled offices, lit floors seen
  // through the glass over a boutique's plate glass on the left and over shops on the right (the target photograph).
  realBlocks: [
    { from: 6652, to: 6698, side: 1, typology: 'office', style: 'glass-boutique', storeys: 9, depth: 12 },
    { from: 6656, to: 6694, side: -1, typology: 'office', style: 'glass-shops', storeys: 8, depth: 12 },
  ],
  // Round 27 (CITY, fifth pass): seen from the start's grid, the owner's target's pink hotel sign high on the right-hand glass
  // block and, down the straight past the blocks, a rooftop board ringed with bulbs over the left-hand frontage.
  realSigns: [{ at: 6675, side: -1, sign: 'hotel' }, { at: 6740, side: 1, sign: 'roof-board' }],
  // Round 27 (CITY): the towers behind (the target's far street): half the third row's offices 10 to 15 floors, two thirds of
  // the fourth row's 13 to 21 (1986's high-rises past the 31 m limit's end, as Akasaka's, Toranomon's and Nishi-Shinjuku's).
  realRise: [
    { row: 3, typologies: ['office'], storeys: [10, 15], share: .5 },
    { row: 4, typologies: ['office'], storeys: [13, 21], share: .66 },
    // Where the start's straight bends left, its right-hand back rows stand square across the street's end (the hero's
    // vanishing point, 270-340 m on): office towers there, as the target's lit towers over the street's end.
    { row: 3, typologies: ['office', 'zakkyo', 'mansion'], storeys: [15, 22], share: 1, from: 6900, to: 7000, side: -1, as: 'office' },
    { row: 4, typologies: ['office', 'mansion'], storeys: [18, 26], share: 1, from: 6900, to: 7000, side: -1, as: 'office' },
    { row: 2, typologies: ['office', 'zakkyo', 'mansion'], storeys: [9, 13], share: 1, from: 6930, to: 7000, side: -1, as: 'office' },
  ],
  // And past them, over the street's end, clusters of anonymous high-rises outside the loop (none inside: the Palace).
  realTowers: { clusters: 30, perCluster: [3, 6], near: 170, far: 750, storeys: [12, 26] } };
/** Guide signs and footbridges along the Arcade roads. Yokohama's footbridge is France-bashi (1984) at Yamashita-bashi;
 * its freight viaduct is the Yamashita Rinkō line (1965, closed November 1986) along the park's road-side edge. */
export const ARCADE_1986_STREET: readonly PeriodStreetPlan[] = [
  { footbridges: [], guides: [{ p: 150, sign: 18 }, { p: 3560, sign: 18 }],
    buildings: [{ from: 0, to: 465, character: 'yumoto' }, { from: 990, to: 1350, character: 'tonosawa' }],
    arches: [{ p: 490, kind: 'tied-arch', span: 40, beside: -1 }, { p: 970, kind: 'tied-arch', span: 26 }, { p: 1960, kind: 'rail-girder' }],
    galleries: [{ from: 645, to: 745, kind: 'rock-shed', side: -1 }] },
  // A footbridge over Honchō 4-chōme's junction (1980s), and France-bashi (1984) at Yamashita-bashi. Past Bankoku-bashi
  // the Kisha-michi freight line crosses the road into Shinkō's yard (freight ran until 1 November 1986).
  { footbridges: [630, 3050], guides: [{ p: 2050, sign: 5 }, { p: 4560, sign: 19 }],
    buildings: [{ from: 110, to: 650, character: 'kannai' }, { from: 1640, to: 3030, character: 'kannai' }],
    arches: [{ p: 1050, kind: 'level-crossing', tracks: 2, gauge: 1.067, reach: [60, 60] }],
    galleries: [{ from: 2200, to: 3020, kind: 'viaduct', side: 1, clearance: 6.2 }],
    seaPark: { from: 2190, to: 3030, side: 1, edge: 62 } },
  { footbridges: [], guides: [{ p: 1620, sign: 6 }, { p: 2700, sign: 8 }], blossom: [[1900, 2460], [2940, 3180], [4040, 6000]],
    buildings: [{ from: 120, to: 1740, character: 'hatsuishi' },
      { from: 3250, to: 4060, character: 'hillside' }] },
];
/** Rivers under the Arcade roads: the Haya-kawa at Asahi-bashi and Chitose-bashi; the canal at Shinkō-bashi and the
 * Hori-kawa under the Kariba Line's viaduct (1984) at Yamashita-bashi; the Daiya beside Shinkyō, Tamozawa and Arasawa. */
export const ARCADE_1986_CROSSINGS: readonly (readonly PeriodCrossing[])[] = [
  [{ p: 490, span: 90, kind: 'gorge', half: 20 }, { p: 970, span: 90, kind: 'gorge', half: 13 }],
  [{ p: 270, span: 150, kind: 'river', half: 30 }, { p: 965, span: 150, kind: 'river', half: 15 }, { p: 1595, span: 150, kind: 'river', half: 25 },
    { p: 3100, span: 150, half: 30 }],
  [{ p: 1830, span: 150, kind: 'shinkyo' }, { p: 3215, span: 70, kind: 'gorge', half: 14.6, rail: 'steel' },
    { p: 4567, span: 80, kind: 'gorge', half: 20 }],
];
/** The upper hall and stairs at Ōhiradai. The lower platforms follow the rails independently of the hairpin. */
export const OHIRADAI: PeriodLandmark = { p: 4370, side: 1, kind: 'ohiradai', length: 27, clearance: 2, depth: 19, approach: 5 };

/** The Arcade roads' landmarks at their real places (metres along the course; side 1 is the driver's left). */
export const ARCADE_1986_LANDMARKS: readonly (readonly PeriodLandmark[])[] = [[
  { p: 34, side: -1, kind: 'yumoto-station', clearance: 6, length: 64, depth: 20 },
  // Tōnosawa: Fukuzumirō on the river side, then Kansuirō at the bend and Ichinoyu across the road from it.
  { p: 1004, side: 1, kind: 'fukuzumiro', clearance: 2, length: 24, depth: 18 },
  // Kansuirō's entrance wing faces the bend. The deeper lot includes its south hall behind the entrance.
  { p: 1100, side: 1, kind: 'kansuiro', clearance: 4.7, length: 24, depth: 44 },
  { p: 1100, side: -1, kind: 'ichinoyu', clearance: 2, length: 22, depth: 18 },
  { p: 1146, side: 1, kind: 'kansuiro-annex', clearance: 5.2, length: 20, depth: 23 },
  { p: 6280, side: 1, kind: 'fujiya', clearance: 6, length: 64, depth: 24 },
], [
  // JNR Sakuragichō's 1927 station beside the grid, its plaza facing Benten-bashi; the Dai-Ichi Bank's colonnade and the
  // Specie Bank's dome (the prefectural museum since 1967) along Honchō-dōri; the Silk Conditioning House up the left
  // of Bankoku-bashi-dōri.
  { p: 13, side: 1, kind: 'sakuragicho-station', clearance: 25, length: 64, depth: 36 },
  { p: 524, side: 1, kind: 'daiichi-yokohama', clearance: 6, length: 40, depth: 22 },
  { p: 620, side: -1, kind: 'specie-bank', clearance: 40, length: 54, depth: 32 },
  { p: 745, side: 1, kind: 'silk-conditioning', clearance: 4, length: 120, depth: 28 },
  // Warehouse No. 2 stands back across the pier's sidings and sheds from the road down Shinkō's east side.
  { p: 1445, side: 1, kind: 'red-brick', clearance: 60, length: 150, depth: 24 },
  // The Customs' tower over the block to the right, then the Prefectural Office on Kaigan-dōri.
  { p: 1875, side: -1, kind: 'queen', clearance: 105, length: 56, depth: 40 },
  { p: 1930, side: -1, kind: 'king', clearance: 25, length: 64, depth: 40 },
  { p: 2080, side: -1, kind: 'silk-center', clearance: 8, length: 70, depth: 48 },
  { p: 2134, side: 1, kind: 'osanbashi', clearance: 4.6, length: 32, depth: 440 },
  // The Trade Center and the two corners of the paired public plaza.
  { p: 2263, side: -1, kind: 'yokohama-trade', clearance: 6, length: 116, depth: 78 },
  // The west side of the hall is a public plaza shared with the Trade Center.
  { p: 2390, side: -1, kind: 'kenmin-hall', clearance: 4.5, length: 124, depth: 74 },
  // Hikawa Maru lies alongside Yamashita Park's sea wall, beyond its lawns.
  { p: 2689, side: 1, kind: 'liner', clearance: 65, length: 150, depth: 24 },
  { p: 2668, laidOutAt: 2705, side: -1, kind: 'new-grand', clearance: 8, length: 62, depth: 24 },
  // Opened in 1984 between the New Grand and the Marine Tower (closed 2020). All three stand where the map has them.
  { p: 2722, side: -1, kind: 'star-hotel', clearance: 6, length: 25, depth: 36, replaces: true },
  { p: 2815, laidOutAt: 2843, side: -1, kind: 'marine-tower', clearance: 30, length: 24, depth: 24 },
  // Opened on 1 June 1986, at the corner before Yamashita-bashi.
  { p: 2956, side: -1, kind: 'doll-museum', clearance: 3.4, length: 40, depth: 76, replaces: true },
  { p: 3175, side: -1, kind: 'bund-hotel', clearance: 6, length: 44, depth: 24 },
  { p: 7439, side: 1, kind: 'symbol-tower', clearance: 40, length: 28, depth: 28 },
], [
  // Both stations stand on the right of Route 119, the JNR station across its forecourt.
  { p: 40, side: -1, kind: 'nikko-station', clearance: 8, length: 40, depth: 22 },
  { p: 275, side: -1, kind: 'tobu-nikko-station', clearance: 6, length: 42, depth: 22 },
  { p: 805, side: 1, kind: 'nikko-city-hall', clearance: 5, length: 70, depth: 46 },
  // The bronze of Tenkai at the corner before Nikkō-bashi.
  { p: 1733, side: -1, kind: 'tenkai', clearance: 4.4, length: 5, depth: 5 },
  // The old cedar leans over Route 120 just beyond the bridge.
  { p: 1900, side: -1, kind: 'taro-sugi', clearance: 1.9, length: 7, depth: 7 },
  { p: 3050, side: 1, kind: 'tamozawa-gate', clearance: 3, length: 120, depth: 54 },
  // The drive enters the east half of the plot, six metres before its centre.
  { p: 3576, side: 1, kind: 'nikko-garden', clearance: 4.8, length: 44, depth: 42 },
]];
/** The Arcade district on one side at a progress. */
export function arcadeDistrictAt(style: number, p: number, side: PeriodSide): PeriodDistrict {
  const stretches = ARCADE_1986_STRETCHES[style] ?? ARCADE_1986_STRETCHES[0]!, at = stretches.find(item => p < item.to) ?? stretches.at(-1)!;
  return side < 0 ? at.right : at.left;
}
/** The bank factor beside an Arcade road (terrain.ts `setTerrainRelief`), eased over 160 m where two stretches meet. */
export function arcadeBankAt(style: number, p: number, side: PeriodSide): number {
  const stretches = ARCADE_1986_STRETCHES[style]; if (!stretches) return 1;
  const i = Math.max(0, stretches.findIndex(item => p < item.to)), column = side < 0 ? 0 : 1, value = (k: number) => stretches[k]!.banks[column];
  const ease = (from: number, to: number, edge: number) => { const t = clamp((p - (edge - 80)) / 160, 0, 1); return from + (to - from) * t * t * (3 - 2 * t); };
  if (i + 1 < stretches.length && p > stretches[i]!.to - 80) return ease(value(i), value(i + 1), stretches[i]!.to);
  if (i > 0 && p < stretches[i - 1]!.to + 80) return ease(value(i - 1), value(i), stretches[i - 1]!.to);
  return value(i);
}
// The island begins at the far abutment of Bankoku-bashi and ends at the near abutment of Shinkō-bashi.
export const SHINKO_FREIGHT_YARD = { from: shinkoStation(965) + 15, to: shinkoStation(1595) - 25 } as const;

/** The painted shore beyond the freight sheds eases down over 45 m inside each bridge landing. */
export function shinkoYardSky(progress: number): number {
  const inside = Math.min(progress - SHINKO_FREIGHT_YARD.from, SHINKO_FREIGHT_YARD.to - progress);
  const t = Math.min(1, Math.max(0, inside / 45));
  return t * t * (3 - 2 * t);
}

/**
 * The harbor's original furniture was measured along the Arcade road. On the 1986 pier, map each structure to its
 * corresponding station and look up each side's district and terrain in the authored distances.
 */
export function arcadePeriodScenery(style: number, revision?: ArcadeRoadRevision, periodWidths?: true) {
  const revised = style === 1 && revision === SHINKO_1986;
  const authored = (p: number) => revised ? originalHarborStation(p) : p;
  const districtAt = (p: number, side: PeriodSide): PeriodDistrict =>
    revised && p >= SHINKO_FREIGHT_YARD.from && p < SHINKO_FREIGHT_YARD.to ? 'freight-yard' : arcadeDistrictAt(style, authored(p), side);
  const bankAt = (p: number, side: PeriodSide) => arcadeBankAt(style, authored(p), side);
  const crossings = ARCADE_1986_CROSSINGS[style] ?? [], landmarks = ARCADE_1986_LANDMARKS[style] ?? [];
  const street = ARCADE_1986_STREET[style];
  if (style === 0 && periodWidths && street) {
    const sites = landmarks.map((site): PeriodLandmark => {
      if (site.kind === 'yumoto-station') return { ...site, p: 40, length: 64, clearance: 3.3, depth: 38, approach: 8 };
      if (site.kind === 'fukuzumiro') return { ...site, length: 30, depth: 37, approach: 6, approachOffset: -9 };
      if (site.kind === 'fujiya') return { ...site, p: FUJIYA_GATE, length: 104, clearance: 1.6, depth: 72, approach: 9 };
      if (site.kind === 'ichinoyu') return { ...site, p: 1095, length: 28, depth: 30, clearance: 2.3, approach: 4.8 };
      return site;
    });
    const bridges = crossings.map((site): PeriodCrossing => ({ ...site, rail: 'concrete' }));
    bridges.push({ p: TAMANOO, half: TAMANOO_HALF, span: 14, kind: 'tamanoo', rail: 'concrete' });
    bridges.push({ p: TOKIWA, half: TOKIWA_HALF, span: 12, kind: 'tokiwa', rail: 'concrete' });
    // The inside of the loop is a planted bank. Its other side is wooded
    // down to the turn, with a single detached lodge and a narrow drive.
    const hakoneDistrict = (p: number, side: PeriodSide): PeriodDistrict => {
      if (side === -1 && p >= 4080 && p < 4270) return 'forest';
      if (p >= 5700 && p < (side === 1 ? 5840 : 5890)) return 'forest';
      if (p >= 5840 && p < 6000) return 'onsen';
      return districtAt(p, side);
    };
    const approaches: PeriodApproach[] = [{ p: 457, side: -1, approach: 20 }, { p: 523, side: -1, approach: 20 },
      { p: 1010, side: 1, approach: 7 }, { p: DEYAMA_DRIVE, side: -1, approach: 10 },
      { p: CURVE_DRIVE, side: -1, approach: CURVE_HALF * 2 }, { p: 4457, side: 1, approach: 7 },
      { p: MIYA, side: 1, approach: 7 }, { p: NARAYA, side: -1, approach: 8 },
      { p: FUJIYA_EXIT, side: 1, approach: 7 }, { p: MIYA_FORK, side: -1, approach: 14 }];
    const arches = street.arches?.map(a => a.kind === 'rail-girder' ? { ...a, p: DEYAMA } : a);
    sites.push(OHIRADAI,
      { p: 10, side: 1, kind: 'ajisai-bridge', clearance: 23, length: 16, depth: 68, approach: 6.4 },
      { p: -48, side: 1, kind: 'yumoto-bus', clearance: 1.7, length: 42, depth: 16, approach: 35 },
    );
    const buildings = [...street.buildings ?? [], { from: 4280, to: 4620, character: 'ohiradai' as const },
      { from: 5840, to: 6500, character: 'miyanoshita' as const }];
    // The café and hotel above the station square look over the taxi rank.
    const realRise: PeriodRealRise[] = [
      { from: 72, to: 78, side: -1, row: 1, typologies: ['shophouse'], storeys: [3, 3], share: 1 },
      { from: 74, to: 96, side: -1, row: 2, typologies: ['hotel'], storeys: [4, 4], share: 1 },
    ];
    return { districtAt: hakoneDistrict, bankAt, crossings: bridges, landmarks: sites,
      street: { ...street, hakone1986: true as const, arches, approaches, buildings, realRise } };
  }
  if (style === 2 && periodWidths && street) {
    // Each footprint covers the passenger square and its hall. The narrower
    // entrance reaches the kerb between shop rows, uphill of the JNR clock.
    const sites = landmarks.map((site): PeriodLandmark => {
      if (site.kind === 'nikko-station')
        return { ...site, p: 46, length: 68, clearance: 44, depth: 82, approach: 20, approachOffset: 18 };
      if (site.kind === 'tobu-nikko-station')
        return { ...site, p: 279, length: 72, clearance: 29, depth: 80, approach: 29, approachOffset: -3 };
      if (site.kind === 'tamozawa-gate')
        return { ...site, p: 3035, length: 220, depth: 95, clearance: 3.3 };
      return site;
    });
    // The trace starts 100 m before the grid. The midpoint of the Daiya channel
    // is at trace station 1860, before the sharp left into Route 120.
    const bridges = crossings.map((c): PeriodCrossing => c.kind === 'shinkyo'
      ? { ...c, p: NIKKO_BASHI, half: NIKKO_HALF, rail: 'giboshi' } : c);
    const approaches: PeriodApproach[] = [{ p: 1489, side: -1, approach: 4.5 }, { p: KANAYA, side: 1, approach: 8 },
      { p: 1785, side: -1, approach: 8 }, ...YASUKAWA_OPENINGS, { p: 3009, side: 1, approach: 5 }];
    const nikkoDistrict = (p: number, side: PeriodSide): PeriodDistrict => {
      if (p >= (side > 0 ? 2140 : 1990) && p < 2440) return 'nikko';
      if (side > 0 && p >= 2925 && p < 2950) return 'park';
      return districtAt(p, side);
    };
    return { districtAt: nikkoDistrict, bankAt, crossings: bridges, landmarks: sites,
      street: { ...street, blossom: NIKKO_BLOSSOM, approaches, nikkoStations: true as const } };
  }
  if (!revised || !street) return { districtAt, bankAt, crossings, landmarks, street };

  const movePoint = <T extends { readonly p: number }>(item: T) => ({ ...item, p: shinkoStation(item.p) });
  const moveRange = <T extends { readonly from: number; readonly to: number }>(item: T) =>
    ({ ...item, from: shinkoStation(item.from), to: shinkoStation(item.to) });
  return {
    districtAt, bankAt, crossings: crossings.map(movePoint),
    landmarks: landmarks.map(item => item.kind === 'red-brick' ? { ...movePoint(item), gableToRoad: true, clearance: 17 }
      : item.laidOutAt !== undefined ? { ...movePoint(item), laidOutAt: shinkoStation(item.laidOutAt) } : movePoint(item)),
    street: { ...street, buildings: street.buildings?.map(moveRange), footbridges: street.footbridges.map(shinkoStation), guides: street.guides.map(movePoint),
      // The first cargo warehouse on the mainland approach, facing the driver coming off Shinkō Bridge.
      namedWarehouse: { p: 1462, side: -1 as const },
      // The truck lane follows the landward edge of the yard. The tracks lie alongside it until the warehouse turn.
      arches: street.arches?.filter(arch => arch.kind !== 'level-crossing').map(movePoint),
      galleries: [{ from: 1050, to: 1215, side: 1, clearance: 10, kind: 'freight-sidings' } as const,
        ...(street.galleries ?? []).map(moveRange)], markers: street.markers?.map(movePoint),
      seaPark: street.seaPark && moveRange(street.seaPark) }
  };
}
/** The real place an Arcade course is passing, for notes and the HUD. */
export function arcadePlaceAt(style: number, p: number): string {
  const stretches = ARCADE_1986_STRETCHES[style] ?? [];
  return (stretches.find(item => p < item.to) ?? stretches.at(-1))?.place ?? '';
}
const OPEN: ReadonlySet<PeriodDistrict> = new Set(['moat', 'park', 'shrine', 'temple', 'pond', 'forest', 'quay']);

type Range = readonly [number, number];
interface TypologySpec { readonly width: Range; readonly depth: Range; readonly storeys: Range; readonly setback: Range }
/** Real 1986 envelopes. Kanda lots are narrow (4-9 m frontage); the
 * Marunouchi office line stops at 31 m (eight or nine storeys). */
const TYPOLOGIES: Readonly<Record<PeriodTypology, TypologySpec>> = {
  shophouse: { width: [4.2, 8.6], depth: [8, 12], storeys: [2, 3], setback: [3.3, 3.7] },
  machiya: { width: [5.4, 9], depth: [9, 12], storeys: [2, 2], setback: [3.3, 3.8] },
  zakkyo: { width: [5.6, 11], depth: [11, 17], storeys: [4, 9], setback: [3.3, 3.7] },
  office: { width: [16, 42], depth: [16, 28], storeys: [6, 9], setback: [3.6, 6] },
  mansion: { width: [13, 28], depth: [10, 14], storeys: [5, 11], setback: [3.6, 5.5] },
  ministry: { width: [40, 84], depth: [18, 26], storeys: [6, 9], setback: [7, 12] },
  pachinko: { width: [11, 18], depth: [14, 20], storeys: [2, 4], setback: [3.3, 3.8] },
  station: { width: [18, 26], depth: [14, 18], storeys: [1, 1], setback: [3.3, 4] },
  parking: { width: [8, 16], depth: [10, 14], storeys: [0, 0], setback: [3.3, 3.6] },
  ryokan: { width: [12, 24], depth: [10, 14], storeys: [2, 4], setback: [3.6, 6] },
  hotel: { width: [16, 30], depth: [11, 15], storeys: [4, 8], setback: [4, 7] },
  house: { width: [7, 11], depth: [7, 10], storeys: [1, 2], setback: [4.5, 7.5] },
  'port-office': { width: [10, 19], depth: [8, 13], storeys: [1, 2], setback: [4, 8] },
  warehouse: { width: [14, 36], depth: [16, 28], storeys: [1, 3], setback: [3.6, 8] },
  containers: { width: [18, 36], depth: [14, 24], storeys: [1, 4], setback: [4, 8] },
};
/** Typologies whose storeys always come from their own envelope, never a tall back row's. */
const LOW: ReadonlySet<PeriodTypology> = new Set(['shophouse', 'machiya', 'station', 'parking', 'pachinko', 'ryokan', 'house', 'warehouse', 'containers', 'port-office']);
type Weights = Partial<Record<PeriodTypology, number>>;
/** Estimated neighbouring lots, not a parcel survey. See world/research/routes and world/research/arcade.
 * Weights are relative counts of street fronts. A rear height limit keeps Tokyo's skyline out of smaller towns. */
interface BuildingStock {
  readonly fronts?: Weights;
  readonly storeys?: Range;
  readonly rearLimit?: number;
  readonly setback?: Range;
  readonly gap?: Range;
  readonly rows?: number;
}
type BuildingCharacter = keyof typeof STOCK;
const STOCK = {
  // Named exceptions on the 100-shaku skyline have their own landmark models.
  marunouchi: { fronts: { office: 100 }, storeys: [8, 8], setback: [5.8, 7], gap: [1.2, 2.8] },
  // Keep the existing plot widths and alleys right through to the named Shinkō warehouse.
  kannai: { storeys: [4, 7], rearLimit: 8 },
  // Route 1 starts on the shopping street. The larger inns dominate only beyond the bridges.
  yumoto: { fronts: { shophouse: 60, machiya: 28, ryokan: 8, house: 4 }, setback: [3.3, 3.6], rearLimit: 3, gap: [.45, .9] },
  miyanoshita: { fronts: { house: 14, shophouse: 45, machiya: 26, ryokan: 15 }, rows: 2,
    storeys: [2, 3], rearLimit: 3, setback: [2.8, 3.5], gap: [.65, 1.5] },
  ohiradai: { fronts: { house: 40, ryokan: 26, shophouse: 22, machiya: 9, parking: 3 }, gap: [.8, 2.8], rearLimit: 3 },
  tonosawa: { fronts: { ryokan: 54, shophouse: 22, house: 14, machiya: 10 }, rearLimit: 4, gap: [1, 2.5] },
  hatsuishi: { fronts: { shophouse: 44, machiya: 33, ryokan: 14, house: 9 }, setback: [3.3, 3.5], rearLimit: 3, gap: [.45, 1] },
  shijo: { storeys: [4, 7], rearLimit: 8 },
  gion: { fronts: { machiya: 65, shophouse: 23, ryokan: 12 }, rearLimit: 3, setback: [3.3, 3.55], gap: [.5, .85] },
  templeTown: { fronts: { machiya: 44, shophouse: 38, ryokan: 10, zakkyo: 8 }, storeys: [3, 4], rearLimit: 4, gap: [.55, 1] },
  nanokamachi: { fronts: { shophouse: 51, machiya: 38, zakkyo: 6, parking: 5 }, storeys: [3, 3], rearLimit: 3, gap: [.6, 1] },
  aizuTown: { fronts: { house: 47, shophouse: 23, machiya: 22, parking: 8 }, rearLimit: 3, gap: [.9, 2], rows: 2 },
  sanjo: { fronts: { shophouse: 45, machiya: 26, ryokan: 12, zakkyo: 12, parking: 5 }, storeys: [3, 4], rearLimit: 4, gap: [.55, 1] },
  // Detached houses on the outskirts. Leave room for the wall, entrance and small front yard.
  hillside: { fronts: { house: 86, machiya: 8, parking: 6 }, rearLimit: 2, setback: [5.2, 8], gap: [1.5, 3.6], rows: 2 },
  undeveloped: { rows: 0 },
  akechidaira: { fronts: { parking: 100 }, setback: [5, 6], gap: [.3, .5], rows: 1 },
  hamlet: { fronts: { house: 72, shophouse: 16, parking: 12 }, setback: [5, 9], gap: [6, 15], rows: 1 },
  civic: { fronts: { ministry: 70, office: 30 }, storeys: [3, 5], rearLimit: 5, setback: [8, 13], gap: [4, 9], rows: 2 },
} as const satisfies Record<string, BuildingStock>;
interface RowSpec { readonly weights: Weights; readonly clearance: Range; readonly storeys?: Range; readonly scale?: number }
interface DistrictSpec { readonly alley: number; readonly rows: readonly RowSpec[] }
/** Frontage and back-row mixes. Back rows stand taller so the skyline layers. */
const DISTRICTS: Readonly<Record<PeriodDistrict, DistrictSpec>> = {
  kanda: { alley: 0.16, rows: [
    { weights: { shophouse: 30, zakkyo: 36, machiya: 7, pachinko: 4, office: 6, parking: 7, station: 2, mansion: 4 }, clearance: [0, 0] },
    { weights: { zakkyo: 46, mansion: 26, office: 18, shophouse: 10 }, clearance: [16, 30] },
    { weights: { zakkyo: 30, mansion: 34, office: 36 }, clearance: [38, 60], storeys: [6, 12] },
    { weights: { office: 55, mansion: 45 }, clearance: [68, 96], storeys: [8, 14], scale: 1.25 },
  ] },
  residential: { alley: 0.2, rows: [
    { weights: { mansion: 40, office: 18, zakkyo: 18, shophouse: 12, parking: 8, machiya: 4 }, clearance: [0, 0] },
    { weights: { mansion: 56, office: 26, zakkyo: 18 }, clearance: [20, 34] },
    { weights: { mansion: 50, office: 50 }, clearance: [42, 64], storeys: [6, 12] },
    { weights: { office: 50, mansion: 50 }, clearance: [72, 98], storeys: [8, 15], scale: 1.2 },
  ] },
  // A provincial town of 1986 (Aizu's back streets, Nara, Kyoto's side streets):
  // low shop-houses, machiya and houses, with the odd small tenant building or mansion.
  town: { alley: 0.18, rows: [
    { weights: { shophouse: 30, machiya: 18, house: 22, zakkyo: 7, parking: 9, office: 5, mansion: 4, pachinko: 2, station: 3 }, clearance: [0, 0], storeys: [2, 4] },
    { weights: { house: 46, machiya: 20, shophouse: 16, mansion: 18 }, clearance: [15, 24], storeys: [2, 5] },
    { weights: { house: 52, mansion: 30, office: 18 }, clearance: [32, 50], storeys: [3, 6] },
  ] },
  office: { alley: 0.1, rows: [
    { weights: { office: 74, zakkyo: 10, ministry: 8, parking: 4, station: 4 }, clearance: [0, 0] },
    { weights: { office: 80, mansion: 8, ministry: 12 }, clearance: [30, 46] },
    { weights: { office: 100 }, clearance: [56, 76], storeys: [7, 12] },
    { weights: { office: 100 }, clearance: [84, 100], storeys: [9, 16], scale: 1.3 },
  ] },
  government: { alley: 0.06, rows: [
    { weights: { ministry: 64, office: 32, parking: 4 }, clearance: [0, 0] },
    { weights: { ministry: 46, office: 54 }, clearance: [34, 52] },
    { weights: { office: 70, ministry: 30 }, clearance: [62, 84], storeys: [7, 12] },
  ] },
  // Arcade towns stand on the flat strip before the pass's banks rise (18 m).
  onsen: { alley: .14, rows: [
    { weights: { ryokan: 30, shophouse: 22, hotel: 16, machiya: 12, house: 8, parking: 7, station: 3, zakkyo: 2 }, clearance: [0, 0] },
    { weights: { ryokan: 40, hotel: 35, house: 25 }, clearance: [15, 20] },
  ] },
  rural: { alley: .45, rows: [
    { weights: { house: 72, machiya: 10, shophouse: 10, parking: 4, station: 4 }, clearance: [0, 0] },
    { weights: { house: 100 }, clearance: [15, 21] },
  ] },
  nikko: { alley: .12, rows: [
    { weights: { machiya: 34, shophouse: 28, ryokan: 20, house: 10, parking: 5, station: 3 }, clearance: [0, 0] },
    { weights: { ryokan: 40, house: 40, machiya: 20 }, clearance: [15, 20] },
  ] },
  // Shinkō's freight station and bonded warehouses. The yards continue behind the sheds on both sides of the lane.
  'freight-yard': { alley: .6, rows: [
    { weights: { warehouse: 74, containers: 12, 'port-office': 7, parking: 7 }, clearance: [0, 0] },
    { weights: { warehouse: 72, containers: 28 }, clearance: [28, 44] },
    { weights: { warehouse: 82, containers: 18 }, clearance: [55, 82] },
  ] },
  harbour: { alley: .2, rows: [
    { weights: { warehouse: 56, containers: 22, office: 8, parking: 8, station: 3, zakkyo: 3 }, clearance: [0, 0] },
    { weights: { warehouse: 60, containers: 40 }, clearance: [26, 44] },
    { weights: { warehouse: 55, containers: 30, office: 15 }, clearance: [52, 80] },
  ] },
  moat: { alley: 0, rows: [] },
  park: { alley: 0, rows: [] },
  shrine: { alley: 0, rows: [] },
  temple: { alley: 0, rows: [] },
  pond: { alley: 0, rows: [] },
  ravine: { alley: 0, rows: [] },
  forest: { alley: 0, rows: [] },
  quay: { alley: 0, rows: [] },
};

const TAU = Math.PI * 2;
const mod = (v: number, n: number) => (v % n + n) % n;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** A small stable hash (32-bit) of an integer tuple. */
export function hashInts(...values: number[]): number {
  let h = 0x811c9dc5;
  for (const value of values) { h ^= value | 0; h = Math.imul(h, 0x01000193); h ^= h >>> 13; }
  return h >>> 0;
}
/** Seeded generator (mulberry32), the same family as scenery.ts. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = state + 0x6d2b79f5 | 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
const within = (random: () => number, [low, high]: Range) => low + (high - low) * random();
function pick<T extends string>(random: () => number, weights: Partial<Record<T, number>>): T {
  const entries = Object.entries(weights) as [T, number][];
  let roll = random() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [key, weight] of entries) { roll -= weight; if (roll <= 0) return key; }
  return entries.at(-1)![0];
}

type Box = { minX: number; maxX: number; minZ: number; maxZ: number };
type Segment = { a: PeriodCityPose; b: PeriodCityPose };
const GRID_SIZE = 32;
class Grid<T> {
  private readonly columns = new Map<number, Map<number, T[]>>();

  add(value: T, box: Box): void {
    const maxX = Math.floor(box.maxX / GRID_SIZE), minZ = Math.floor(box.minZ / GRID_SIZE), maxZ = Math.floor(box.maxZ / GRID_SIZE);
    for (let x = Math.floor(box.minX / GRID_SIZE); x <= maxX; x++) {
      let column = this.columns.get(x);
      if (!column) this.columns.set(x, column = new Map());
      for (let z = minZ; z <= maxZ; z++) {
        const cell = column.get(z);
        if (cell) cell.push(value);
        else column.set(z, [value]);
      }
    }
  }

  remove(value: T, box: Box): void {
    const maxX = Math.floor(box.maxX / GRID_SIZE), minZ = Math.floor(box.minZ / GRID_SIZE), maxZ = Math.floor(box.maxZ / GRID_SIZE);
    for (let x = Math.floor(box.minX / GRID_SIZE); x <= maxX; x++) for (let z = minZ; z <= maxZ; z++) {
      const cell = this.columns.get(x)?.get(z), i = cell?.indexOf(value) ?? -1;
      if (i >= 0) cell!.splice(i, 1);
    }
  }

  at(x: number, z: number): readonly T[] {
    return this.columns.get(Math.floor(x / GRID_SIZE))?.get(Math.floor(z / GRID_SIZE)) ?? [];
  }

  /** Test candidates in place. A shape spanning cells can be visited more than once, so the predicate must be pure. */
  some(box: Box, intersects: (item: T) => boolean): boolean {
    const maxX = Math.floor(box.maxX / GRID_SIZE), minZ = Math.floor(box.minZ / GRID_SIZE), maxZ = Math.floor(box.maxZ / GRID_SIZE);
    for (let x = Math.floor(box.minX / GRID_SIZE); x <= maxX; x++) {
      const column = this.columns.get(x);
      if (!column) continue;
      for (let z = minZ; z <= maxZ; z++) {
        const cell = column.get(z);
        if (!cell) continue;
        for (const item of cell) if (intersects(item)) return true;
      }
    }
    return false;
  }
}
// Each layout owns its chunk map. Seasonal views share those chunks even
// when the wrapper is copied to change the street dressing. Keying the grids
// by that wrapper lost reservations (such as the ropeway) in the other season.
type LayoutChunks = PeriodCityLayout['chunks'];
const indices = new WeakMap<LayoutChunks, Grid<PeriodFootprint>>();
/** Each layout's canal channels (PeriodCanal): lots keep off them; trees keep only their trunks off them. */
const canalIndices = new WeakMap<LayoutChunks, Grid<PeriodFootprint>>();
const roadIndices = new WeakMap<LayoutChunks, Grid<Segment>>();

function boxOf(f: PeriodFootprint, margin = 0, cos = Math.cos(f.yaw), sin = Math.sin(f.yaw)): Box {
  const c = Math.abs(cos), s = Math.abs(sin);
  const x = c * f.halfX + s * f.halfZ + margin, z = s * f.halfX + c * f.halfZ + margin;
  return { minX: f.x - x, maxX: f.x + x, minZ: f.z - z, maxZ: f.z + z };
}
/** A world point in the footprint's local frame. */
function local(x: number, z: number, f: PeriodFootprint, c = Math.cos(f.yaw), s = Math.sin(f.yaw)): { x: number; z: number } {
  const dx = x - f.x, dz = z - f.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}
function overlaps(a: PeriodFootprint, b: PeriodFootprint, margin: number, cosA: number, sinA: number): boolean {
  const dx = b.x - a.x, dz = b.z - a.z;
  const cosB = Math.cos(b.yaw), sinB = Math.sin(b.yaw);
  // Both rectangles are orthogonal. The four separating axes share the same two absolute cross-frame projections.
  // Keep the measured squared axis lengths so nearly touching lots round as they do in a full projection.
  const lengthA2 = cosA * cosA + sinA * sinA, lengthB2 = cosB * cosB + sinB * sinB;
  const dot = Math.abs(cosA * cosB + sinA * sinB), cross = Math.abs(cosA * sinB - sinA * cosB);
  return !(Math.abs(dx * cosA - dz * sinA) >= lengthA2 * a.halfX + (dot * b.halfX + cross * b.halfZ) + margin
    || Math.abs(dx * sinA + dz * cosA) >= lengthA2 * a.halfZ + (cross * b.halfX + dot * b.halfZ) + margin
    || Math.abs(dx * cosB - dz * sinB) >= (dot * a.halfX + cross * a.halfZ) + lengthB2 * b.halfX + margin
    || Math.abs(dx * sinB + dz * cosB) >= (cross * a.halfX + dot * a.halfZ) + lengthB2 * b.halfZ + margin);
}
/** Round 27 (CITY, fourth pass): how far a footprint's -X and +X flanks stand clear of the other footprints (PeriodLot.realFlankGap). */
const FLANK_REACHES = [.2, .5, 1.45];
function flankGaps(f: PeriodFootprint, occupied: Grid<PeriodFootprint>, canals: Grid<PeriodFootprint>): [number, number] {
  const cos = Math.cos(f.yaw), sin = Math.sin(f.yaw);
  const gap = (side: -1 | 1) => {
    let free = 0;
    for (const reach of FLANK_REACHES) {
      const off = side * (f.halfX + reach / 2), band = { x: f.x + cos * off, z: f.z - sin * off, yaw: f.yaw, halfX: reach / 2, halfZ: f.halfZ };
      const bounds = boxOf(band, 0, cos, sin), hits = (other: PeriodFootprint) => other !== f && overlaps(band, other, 0, cos, sin);
      if (occupied.some(bounds, hits) || canals.some(bounds, hits)) break;
      free = reach;
    }
    return free;
  };
  return [gap(-1), gap(1)];
}
function segmentHitsBox(a: { x: number; z: number }, b: { x: number; z: number }, halfX: number, halfZ: number): boolean {
  let low = 0, high = 1;
  for (const [start, delta, half] of [[a.x, b.x - a.x, halfX], [a.z, b.z - a.z, halfZ]] as const) {
    if (Math.abs(delta) < 1e-9) { if (Math.abs(start) > half) return false; continue; }
    const near = (-half - start) / delta, far = (half - start) / delta;
    low = Math.max(low, Math.min(near, far)); high = Math.min(high, Math.max(near, far));
    if (low > high) return false;
  }
  return true;
}
/** Conservative: the road capsule plus its 1.67 m sidewalk never meets a lot. */
function hitsRoad(f: PeriodFootprint, roads: Grid<Segment>, c: number, s: number): boolean {
  return roads.some(boxOf(f, 10, c, s), ({ a, b }) => {
    const radius = Math.max(a.width, b.width) + 1.75;
    return segmentHitsBox(local(a.x, a.z, f, c, s), local(b.x, b.z, f, c, s), f.halfX + radius, f.halfZ + radius);
  });
}
export function poseAt(course: PeriodCityCourse, value: number): PeriodCityPose {
  const poses = course.poses, p = course.circuit ? mod(value, course.length) : clamp(value, poses[0]!.p, poses.at(-1)!.p);
  let lo = 0, hi = poses.length - 1;
  while (lo + 1 < hi) { const mid = (lo + hi) >>> 1; if (poses[mid]!.p <= p) lo = mid; else hi = mid; }
  const a = poses[lo]!, b = poses[hi]!, t = clamp((p - a.p) / (b.p - a.p || 1), 0, 1);
  return { p, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t,
    heading: a.heading + (mod(b.heading - a.heading + Math.PI, TAU) - Math.PI) * t, width: a.width + (b.width - a.width) * t };
}

/** Open districts as runs along each side, for the moat, park and shrine builders. */
export function periodCityOpenRuns(course: PeriodCityCourse, districtAt: (p: number, side: PeriodSide) => PeriodDistrict): PeriodOpenRun[] {
  const start = course.circuit ? 0 : course.poses[0]!.p, end = course.circuit ? course.length : course.poses.at(-1)!.p, runs: PeriodOpenRun[] = [];
  for (const side of [-1, 1] as const) {
    let run: { district: PeriodDistrict; start: number } | null = null;
    for (let p = start; p < end; p += 4) {
      const district = districtAt(p, side);
      if (run && run.district !== district) { runs.push({ district: run.district, side, start: run.start, end: p }); run = null; }
      if (!run && OPEN.has(district)) run = { district, start: p };
    }
    if (run) runs.push({ district: run.district, side, start: run.start, end });
  }
  return runs;
}

/** The moat cross-section, metres beyond the road edge and above the road. */
export const MOAT = { curb: 3.6, bank: 4.4, water: 9.5, level: -3.2, batter: 3.2, top: 6.2, platform: 24 } as const;
/** The same park sites guide the scenery builders and the separate woodland pools. */
export const SANNOMARU_COURTS = [4812, 4912];
/** The long island and side street on the east front of Higashi Honganji. */
export const HIGASHI = { start: 328, end: 772 } as const;
export const KASUGA_SHELTERS = [1844, 1972];
export const kasugaWalk = (p: number) => 7.8 + 1.25 * Math.sin(p / 22) + .68 * Math.sin(p / 11);
/** Marutamachi's sakaimachi-gomon timing gate. */
export const SAKAIMACHI = 8303;
export function isGyoen(run: PeriodOpenRun, landmarks: readonly PeriodLandmark[]): boolean {
  return run.district === 'park' && run.side === -1 && run.start < SAKAIMACHI && run.end > SAKAIMACHI
    && landmarks.some(site => site.kind === 'yasaka-gate');
}
/** The moat's width along the run: 26-48 m, varying smoothly like the real Uchibori. */
export function moatWidth(p: number): number {
  return 37 + 7 * Math.sin(p / 97 + .6) + 4 * Math.cos(p / 233 - 1.1);
}
/**
 * The nearest route point to (x, z) within `reach` metres of the road edge:
 * its progress, side and distance beyond the road edge. Null farther away.
 */
export function periodCityRouteFrame(course: PeriodCityCourse, reach: number): (x: number, z: number) => { p: number; side: PeriodSide; beyond: number } | null {
  const segments = new Grid<Segment>();
  for (let i = 1; i < course.poses.length; i++) {
    const a = course.poses[i - 1]!, b = course.poses[i]!, r = reach + Math.max(a.width, b.width);
    segments.add({ a, b }, { minX: Math.min(a.x, b.x) - r, maxX: Math.max(a.x, b.x) + r, minZ: Math.min(a.z, b.z) - r, maxZ: Math.max(a.z, b.z) + r });
  }
  return (x, z) => {
    let nearest: Segment | null = null, bestDistance = Infinity, bestT = 0, offsetX = 0, offsetZ = 0;
    for (const segment of segments.at(x, z)) {
      const { a, b } = segment;
      const dx = b.x - a.x, dz = b.z - a.z, length2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / length2, 0, 1), px = a.x + dx * t, pz = a.z + dz * t;
      const ox = x - px, oz = z - pz;
      // Each component bounds the distance from below. Equality keeps the earlier leg at a crossing.
      if (nearest && (Math.abs(ox) >= bestDistance || Math.abs(oz) >= bestDistance)) continue;
      const distance = Math.hypot(ox, oz);
      if (nearest && distance >= bestDistance) continue;
      nearest = segment; bestDistance = distance; bestT = t; offsetX = ox; offsetZ = oz;
    }
    if (!nearest) return null;
    const { a, b } = nearest;
    const heading = a.heading + (mod(b.heading - a.heading + Math.PI, TAU) - Math.PI) * bestT;
    const lateral = offsetX * Math.cos(heading) - offsetZ * Math.sin(heading);
    const width = a.width + (b.width - a.width) * bestT;
    return { p: a.p + (b.p - a.p) * bestT, side: lateral < 0 ? -1 : 1, beyond: Math.abs(lateral) - width };
  };
}

/** Fill only forest vegetation's missing ground from a hillside. Parks, water, lots and the other road legs keep
 * their existing ground; the nearest road frame determines the district on the point's own side. */
export function periodCityForestVegetationGround(course: PeriodCityCourse,
  districtAt: (p: number, side: PeriodSide) => PeriodDistrict,
  groundHeightAt: (x: number, z: number) => number | null,
  slope: { heightAt(x: number, z: number): number; clearOfOtherLegs(x: number, z: number, p: number, margin: number): boolean },
): (x: number, z: number) => number | null {
  const frame = periodCityRouteFrame(course, 58);
  return (x, z) => {
    const ground = groundHeightAt(x, z);
    if (ground !== null) return ground;
    const at = frame(x, z);
    if (!at || at.beyond < FOREST_VERGE || at.beyond > 58 || districtAt(at.p, at.side) !== 'forest'
      || !slope.clearOfOtherLegs(x, z, at.p, 3)) return null;
    const height = slope.heightAt(x, z);
    return Number.isFinite(height) ? height : null;
  };
}

/** Where the park and moat replace the paved ground (a cut for createUrbanGround). */
/**
 * Where a forest bank (terrain.ts `createTerrain`, its first clearance) begins beyond the road edge. On the Arcade
 * courses a flat ribbon covers the ground before it; on a city route whose forests are banks (`street.forestBanks`)
 * the paving does, so a forest district keeps its paving up to here. Cut from the shoulder (1.7 m), the verge of
 * Kyoto's Keage and Aizu's forests was a 16 m hole that showed the sky dome's dusk below the horizon, and the autumn
 * understory had no ground to stand on. A hillside route (Nara) is cut from the shoulder: its slope covers the verge.
 * Lots keep off a forest's verge from the shoulder (`createPeriodCityLayout`), so the towns are placed as they were.
 */
const FOREST_BANK_START = 18;
/** Where the shoulder ends beyond the road edge, and a forest district's verge begins. */
const FOREST_VERGE = 1.7;
export function periodCityGroundCut(course: PeriodCityCourse, runs: readonly PeriodOpenRun[],
  crossings: readonly PeriodCrossing[] = [], forestBanks = false, canals: readonly PeriodCanal[] = []): (x: number, z: number) => boolean {
  const forestFrom = forestBanks ? FOREST_BANK_START : FOREST_VERGE;
  const cuts = runs.filter(run => run.district === 'moat' || run.district === 'park' || run.district === 'pond' || run.district === 'forest');
  if (!cuts.length && !crossings.length && !canals.length) return () => false;
  const frame = periodCityRouteFrame(course, MOAT.water + 48 + MOAT.batter + MOAT.platform + 8);
  // A canal opens the ground over its channel and coping, and half a ground cell (4 m) beyond, so no paved cell overhangs
  // the water; its banks' own lawns and the road's walkway close round it. Never under the road and its walkway (the
  // bridge deck).
  const canalCut = (x: number, z: number) => {
    if (!canals.length || canalDistance(canals, x, z) > CANAL_COPING + 4) return false;
    const near = frame(x, z);
    return !near || near.beyond > CANAL_DECK;
  };
  // A sprint that finishes in a park or forest on a hill (Iimoriyama, Wakakusa-yama): paving past the finish
  // line would run on level with the road and read as a lake from the car. Leave that ground to the far land.
  const finish = course.poses.at(-1)!, openFinish = !course.circuit
    && cuts.some(run => run.end >= course.length - 1 && (run.district === 'forest' || run.district === 'park'));
  return (x, z) => {
    if (canalCut(x, z)) return true;
    const best = frame(x, z);
    if (!best) return false;
    const { side, beyond } = best;
    if (openFinish && best.p >= course.length - 20
      && (x - finish.x) * Math.sin(finish.heading) + (z - finish.z) * Math.cos(finish.heading) > 4) return true;
    for (const crossing of crossings) {
      // The river channel, beside its own bridge only (never under another street).
      const near = course.circuit ? Math.abs(mod(best.p - crossing.p + course.length / 2, course.length) - course.length / 2) : Math.abs(best.p - crossing.p);
      if (near > 60) continue;
      const f = crossingFootprint(course, crossing), point = local(x, z, f);
      if (Math.abs(point.z) < (crossing.half ?? RIVER.half) + 1 && Math.abs(point.x) > poseAt(course, crossing.p).width + 2.5 && Math.abs(point.x) < crossing.span) return true;
    }
    // Forest districts on a city route take the Arcade's forest banks instead of paving.
    return cuts.some(run => run.side === side && best!.p >= run.start && best!.p <= run.end && beyond >= (run.district === 'forest' ? forestFrom : 3)
      && beyond <= (run.district === 'moat' ? MOAT.water + moatWidth(best!.p) + MOAT.batter + MOAT.platform : run.district === 'forest' ? 120 : run.district === 'pond' ? 90 : 64));
  };
}

/** The crossing's corridor: local X runs across the route (side +1 positive), local Z along it. */
export function crossingFootprint(course: PeriodCityCourse, crossing: PeriodCrossing): PeriodFootprint {
  const at = poseAt(course, crossing.p);
  return { x: at.x, z: at.z, yaw: at.heading, halfX: crossing.span, halfZ: (crossing.half ?? RIVER.half) + 2 };
}

export interface LookoutSite { from: number; apex: number; to: number; level: number }

/** The outside of れ drops sharply into the valley. Project the back of
 * the sidewalk into a single frame on the bend so the parking stalls can
 * stand level along a straight edge while the entrance follows the grade. */
export function lookoutSections(course: PeriodCityCourse, site: LookoutSite) {
  const a = poseAt(course, site.apex), c = Math.cos(a.heading), s = Math.sin(a.heading);
  const span = site.to - site.from;
  return Array.from({ length: span + 1 }, (_, i) => {
    const at = poseAt(course, site.from + i), lateral = at.width + 1.56;
    const dx = at.x + lateral * Math.cos(at.heading) - a.x, dz = at.z - lateral * Math.sin(at.heading) - a.z;
    const inner = dx * c - dz * s, z = dx * s + dz * c, y = at.y - a.y + .17;
    // The earlier switchback runs along x = 13.28 + .194z, about 15 m
    // below. Leave six metres to its centreline including its walkway.
    const t = Math.min(1, i / 7, (span - i) / 8), back = Math.min(12, 7.25 + .194 * z);
    const outer = inner + (back - inner) * t;
    const row = Math.min((inner + back) / 2, Math.max(5.2, inner + .6));
    const aisle = inner + (row - inner) * t;
    const level = y + (site.level - y) * t * Math.max(0, Math.min(1, (z - 3) / 13));
    return { inner, z, y, aisle, outer, level };
  });
}

/** The car park starts at the finish and runs to the back of the station.
 * Its axis turns off the last bend towards the former funicular terminus. */
export function akechidairaApron(end: PeriodCityPose, station: { x: number; z: number }): PeriodFootprint {
  const dx = station.x - end.x, dz = station.z - end.z, yaw = Math.atan2(dx, dz);
  const halfZ = (Math.hypot(dx, dz) + 9) / 2;
  return { x: end.x + Math.sin(yaw) * halfZ, z: end.z + Math.cos(yaw) * halfZ, yaw, halfX: 18, halfZ };
}

/** Aizu station square occupies the otherwise empty half-plane behind
 * the grid. The local axes point right and back from the first road sample. */
export function aizuStationSquare(start: PeriodCityPose): PeriodFootprint {
  const yaw = start.heading + Math.PI, c = Math.cos(yaw), s = Math.sin(yaw);
  return { x: start.x + 70 * c + 110 * s, z: start.z - 70 * s + 110 * c, yaw, halfX: 124, halfZ: 110 };
}

/** A landmark's reserved footprint (local X along the road, local -Z toward it). */
export function landmarkFootprint(course: PeriodCityCourse, landmark: PeriodLandmark): PeriodFootprint {
  const at = poseAt(course, landmark.p), front = at.heading + landmark.side * Math.PI / 2;
  const yaw = landmark.gableToRoad ? front + Math.PI / 2 : front;
  const lateral = landmark.side * (at.width + landmark.clearance + (landmark.gableToRoad ? landmark.length : landmark.depth) / 2);
  return { x: at.x + Math.cos(at.heading) * lateral, z: at.z - Math.sin(at.heading) * lateral, yaw, halfX: landmark.length / 2, halfZ: landmark.depth / 2 };
}

/** Rails continue east as Route 1 turns away to the right. Include the
 * platform faces, stopping blocks, lower walk and both strips of planting. */
export function ohiradaiPlatforms(course: PeriodCityCourse): PeriodFootprint {
  const at = poseAt(course, OHIRADAI.p), yaw = at.heading + Math.PI / 2 + .14;
  return { x: at.x + Math.cos(at.heading) * 24 - Math.cos(yaw) * 26,
    z: at.z - Math.sin(at.heading) * 24 + Math.sin(yaw) * 26, yaw, halfX: 34, halfZ: 16 };
}

/** Railway tangent along the first stretch of Route 1, 38 m back and 84 m
 * forward of the point where the line begins to diverge from the road. */
export function yumotoPlatforms(course: PeriodCityCourse): PeriodFootprint {
  const at = poseAt(course, -60), s = Math.sin(at.heading), c = Math.cos(at.heading);
  const d = at.width + 14;
  return { x: at.x + 23 * s - d * c, z: at.z + 23 * c + d * s, yaw: at.heading - Math.PI / 2, halfX: 61, halfZ: 14 };
}

/** The Keage incline runs straight past the bend, even where Sanjō curves away
 * from it. Project back from the two ends of the straight to the wooded bank. */
export function keageFootprint(course: PeriodCityCourse, from: number, to: number): PeriodFootprint {
  const start = poseAt(course, from + 40), end = poseAt(course, to);
  const yaw = Math.atan2(end.x - start.x, end.z - start.z), halfZ = (to - from) / 2;
  return { yaw, halfX: 5.65, halfZ, x: end.x - 17.6 * Math.cos(yaw) - halfZ * Math.sin(yaw),
    z: end.z + 17.6 * Math.sin(yaw) - halfZ * Math.cos(yaw) };
}

/** End the approach to the pedestrian underpass just inside the 1.6 m
 * walkway. Measure from the actual road, since the incline runs straighter. */
export const KEAGE_PASSAGE = 5270;
export const KEAGE_EDGE = 5.1, KEAGE_BACK = KEAGE_EDGE + .02 - 3.7;
export function keageApproach(course: PeriodCityCourse, f: PeriodFootprint) {
  const at = poseAt(course, KEAGE_PASSAGE), road = local(at.x, at.z, f);
  // Clear the full recess. The bank scatter can grow through the paving
  // behind the arch even though the incline already excludes roadside trees.
  const end = road.x - at.width - 1.38, centre = (end + KEAGE_BACK) / 2;
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  const footprint: PeriodFootprint = { x: f.x + centre * c + road.z * s, z: f.z - centre * s + road.z * c,
    yaw: f.yaw, halfX: (end - KEAGE_BACK) / 2, halfZ: 2.42 };
  return { footprint, end, z: road.z, y: at.y + .18 };
}

/** Lay out the whole course once (lot records only, no geometry). */
export function createPeriodCityLayout(course: PeriodCityCourse, options: PeriodCityOptions): PeriodCityLayout {
  if (!(course.length > 0) || course.poses.length < 2) throw new Error('The period city needs a positive course length and at least two route poses.');
  const districtAt = options.districtAt ?? (() => 'kanda' as const), chunkLength = options.chunkLength ?? 80;
  const roads = new Grid<Segment>(), occupied = new Grid<PeriodFootprint>(), canals = new Grid<PeriodFootprint>();
  for (const canal of options.street?.canals ?? []) for (const f of canalFootprints(canal)) canals.add(f, boxOf(f));
  for (let i = 1; i < course.poses.length; i++) {
    const a = course.poses[i - 1]!, b = course.poses[i]!, r = Math.max(a.width, b.width) + 2;
    roads.add({ a, b }, { minX: Math.min(a.x, b.x) - r, maxX: Math.max(a.x, b.x) + r, minZ: Math.min(a.z, b.z) - r, maxZ: Math.max(a.z, b.z) + r });
  }
  const start = course.circuit ? 0 : course.poses[0]!.p, end = course.circuit ? course.length : course.poses.at(-1)!.p;
  const lots: PeriodLot[] = [], open: PeriodOpenRun[] = [];
  const stats = { attempts: 0, placed: 0, road: 0, occupied: 0, grade: 0 };
  const namedWarehouse = options.street?.namedWarehouse;
  const reservedSites: PeriodFootprint[] = [];
  const replacing: { site: PeriodLandmark; footprint: PeriodFootprint }[] = [], vacated: PeriodFootprint[] = [];
  let carvingShop: PeriodFootprint | undefined;
  let forestVerge: (x: number, z: number) => boolean = () => false;
  // Round 27, the real picture: the frontage lots inside a planned block's stretch give way to it (their draws and the
  // cursor's steps are kept, so every other lot stands where it stood); the block is placed over their extent at the end.
  const realBlocks = options.real ? options.street?.realBlocks ?? [] : [];
  const yielded = new Map<PeriodRealBlock, { from: number; to: number }>(), gaveWay = new Set<PeriodFootprint>();
  const place = (row: 1 | 2 | 3 | 4, side: PeriodSide, p: number, typology: PeriodTypology, district: PeriodDistrict,
    width: number, depth: number, storeys: number, clearances: readonly number[], seed: number,
    character?: BuildingCharacter, style?: PeriodBlockStyle): boolean => {
    stats.attempts++;
    // The riverbank has short groups of buildings separated by woodland.
    // Leave the two gaps available for planting and the forest floor.
    if (options.street?.hakone1986 && side < 0 && ((p + width / 2 > 1148 && p - width / 2 < 1215)
      || (p + width / 2 > 1244 && p - width / 2 < 1355))) {
      stats.occupied++;
      return false;
    }
    const at = poseAt(course, p), yaw = at.heading + (side < 0 ? -Math.PI / 2 : Math.PI / 2);
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    for (const clearance of clearances) {
      const lateral = side * (at.width + clearance);
      const x = at.x + Math.cos(at.heading) * lateral, z = at.z - Math.sin(at.heading) * lateral;
      // The footprint centre is half a depth behind the facade.
      const footprint = { x: x + sin * depth / 2, z: z + cos * depth / 2, yaw, halfX: width / 2, halfZ: depth / 2 };
      if (hitsRoad(footprint, roads, cos, sin)) { stats.road++; continue; }
      const bounds = boxOf(footprint, .3, cos, sin), intersects = (other: PeriodFootprint) => !(style && gaveWay.has(other)) && overlaps(footprint, other, .3, cos, sin);
      if (occupied.some(bounds, intersects) || canals.some(bounds, intersects)) { stats.occupied++; continue; }
      let low = Infinity, high = -Infinity, missing = false;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0], [0, -1]] as const) {
        const gx = footprint.x + cos * u * width / 2 * .96 + sin * v * depth / 2 * .96;
        const gz = footprint.z - sin * u * width / 2 * .96 + cos * v * depth / 2 * .96;
        const y = forestVerge(gx, gz) ? null : options.groundHeightAt(gx, gz);
        if (y === null) { missing = true; break; }
        low = Math.min(low, y); high = Math.max(high, y);
      }
      if (missing || high - low > (row === 1 ? 2.6 : 4)) { stats.grade++; continue; }
      // Replace only the houses on this plot. Consume their footprints and
      // cursor steps so the next village keeps its existing frontage.
      if (carvingShop && intersects(carvingShop)) {
        occupied.add(footprint, boxOf(footprint, 0, cos, sin));
        return true;
      }
      // (A frontage lot that would stand here inside a planned block's stretch gives way to it: the cursor steps as if it stood.)
      const block = row === 1 && !style ? realBlocks.find(item => item.side === side && p >= item.from && p < item.to) : undefined;
      if (block) {
        const extent = yielded.get(block);
        yielded.set(block, { from: Math.min(extent?.from ?? Infinity, p - width / 2), to: Math.max(extent?.to ?? -Infinity, p + width / 2) });
        // Its ground stays taken for the other lots' tests, so they stand as they did; only its block may build over it.
        occupied.add(footprint, boxOf(footprint, 0, cos, sin)); gaveWay.add(footprint);
        return true;
      }
      const named = namedWarehouse && row === 1 && side === namedWarehouse.side && typology === 'warehouse'
        && Math.abs(p - namedWarehouse.p) < width / 2;
      // A second-row building can fit behind a landmark while its wall or
      // carport reaches through it. Check the yard in the facade's frame,
      // out to the gate posts 1.6 m off the road, including wall overhangs.
      let blockedForecourt = false;
      if (row === 2 && clearance > 4 && (typology === 'house' || typology === 'ministry')) {
        const halfZ = (clearance - 1.6) / 2;
        const yard = { x: x - sin * halfZ, z: z - cos * halfZ, yaw, halfX: width / 2 + .4, halfZ };
        blockedForecourt = reservedSites.some(site => overlaps(yard, site, 0, cos, sin));
      }
      // Keep the original lot draws and choose the operation after the footprint
      // is accepted. The grade sampler can shift the parcels by a few metres.
      const freight = options.real && namedWarehouse && typology === 'containers' && row === 1;
      const loading = freight && width >= 27.5 && depth >= 14.5;
      const workingYard = !loading ? undefined
        : [1001, 5267, 5564, 6338].some(station => Math.abs(p - station) < 10) ? 'carrier' as const
        : [4743, 5474, 6089, 6629, 6991].some(station => Math.abs(p - station) < 10) ? 'truck' as const : undefined;
      const lot: PeriodLot = { id: `${row}:${side}:${Math.round(p * 10)}`, seed, typology, district, row, side, ...(named ? { warehouseFlankName: true } : {}),
        ...(workingYard ? { workingYard } : freight ? { cargoStack: true } : {}),
        ...(blockedForecourt ? { blockedForecourt: true } : {}),
        ...(character ? { character } : {}),
        ...(options.real && options.street?.nikkoStations && typology === 'station' && row === 1 ? { nikkoPumps: true } : {}),
        p: course.circuit ? mod(p, course.length) : p, x, z, yaw, clearance, width, depth, storeys, base: low, rise: high - low, footprint, ...(style ? { style } : {}) };
      lots.push(lot); occupied.add(footprint, boxOf(footprint, 0, cos, sin)); stats.placed++;
      return true;
    }
    return false;
  };
  open.push(...options.open ?? periodCityOpenRuns(course, districtAt));
  // A forest bank's verge is paved up to the bank (periodCityGroundCut) for the planting to stand on, never for lots.
  // Other routes keep their own ground there as before (a hillside's lots stand on its slope).
  const forestRuns = open.filter(run => run.district === 'forest');
  forestVerge = options.street?.forestBanks && forestRuns.length ? periodCityGroundCut(course, forestRuns, [], false) : () => false;
  const crossings = options.crossings ?? [], landmarks = options.landmarks ?? [];
  const gardens = open.filter(run => run.district === 'park' && landmarks.some(site => !site.replaces &&
    site.approach && site.side === run.side && site.p >= run.start && site.p < run.end));
  for (const crossing of crossings) { const f = crossingFootprint(course, crossing); occupied.add(f, boxOf(f)); }
  if (options.street?.aizuStation) {
    const square = aizuStationSquare(course.poses[0]!);
    occupied.add(square, boxOf(square));
  }
  if (options.street?.akechidaira) {
    const apron = akechidairaApron(course.poses.at(-1)!, options.street.akechidaira);
    occupied.add(apron, boxOf(apron));
    const { akechidaira: base, akechidairaSummit: top } = options.street;
    if (top) {
      // The clear cut on the 1970s aerial, continuing behind the station.
      const dx = top.x - base.x, dz = top.z - base.z;
      const line = { x: base.x + dx / 2, z: base.z + dz / 2, yaw: Math.atan2(dx, dz),
        halfX: 17, halfZ: Math.hypot(dx, dz) / 2 + 8 };
      occupied.add(line, boxOf(line));
    }
  }
  for (const landmark of landmarks) {
    if (landmark.kind === 'ohiradai') {
      const platforms = ohiradaiPlatforms(course);
      reservedSites.push(platforms);
      occupied.add(platforms, boxOf(platforms));
    }
    // Reserve the full lawn up to the kerb as well. A wide lot starting in the
    // previous district can otherwise straddle the boundary and block the view.
    const f = landmarkFootprint(course, (landmark.approach && !landmark.approachOffset) || landmark.kind === 'british-embassy'
      ? { ...landmark, clearance: 0, depth: landmark.clearance + landmark.depth } : landmark);
    reservedSites.push(f);
    if (landmark.laidOutAt !== undefined) {
      const old = landmarkFootprint(course, { ...landmark, p: landmark.laidOutAt });
      vacated.push(old); occupied.add(old, boxOf(old));
    }
    if (landmark.replaces || landmark.laidOutAt !== undefined) replacing.push({ site: landmark, footprint: f });
    else occupied.add(f, boxOf(f));
  }
  // A rock shed roofs the road and its verges, a viaduct's columns stand in a strip beside it, and a railway girder
  // brings its abutments and its truss: lots and planting keep clear of them all (road-structures.ts).
  const plot = (p: number, lateral: number, halfAlong: number, halfAcross: number, skew = 0) => {
    const at = poseAt(course, p), heading = at.heading - skew;
    return { x: at.x + Math.cos(heading) * lateral, z: at.z - Math.sin(heading) * lateral, yaw: heading + Math.PI / 2, halfX: halfAlong, halfZ: halfAcross };
  };
  const reserve = (p: number, lateral: number, halfAlong: number, halfAcross: number, skew = 0) => {
    const f = plot(p, lateral, halfAlong, halfAcross, skew);
    occupied.add(f, boxOf(f));
  };
  if (options.street?.nikkoStations) {
    reserve(1253, 18, 12, 13);
    reserve(1486, 15, 16.5, 10);
    reserve(1486, -14, 9, 9);
    reserve(KANAYA - 7, 29, 23, 26);
    reserve(KANAYA - 33, 103, 49, 53);
    reserve(NIKKO_BASHI - 22, -27, 8, 22);
    // Reserve the sloping shop rows in short sections, then the municipal
    // parking areas and hall. The river bends away behind the left row.
    for (let p = 2000; p <= 2420; p += 20) {
      reserve(p, -22, 10.5, 18);
      if (p >= 2140 && p <= 2380) reserve(p, 22, 10.5, 18);
    }
    reserve(2335, 74, 67, 37);
    reserve(NISHI_SANDO - 1, -(poseAt(course, NISHI_SANDO).width + 25), 41, 25);
    if (options.real) {
      carvingShop = plot(CARVER + 2, -(poseAt(course, CARVER).width + 12.5), 15, 12.5);
      reservedSites.push(carvingShop);
      reserve(SHIROGAKE, -(poseAt(course, SHIROGAKE).width + 23), 41, 17);
      reserve(KIYOTAKI_SHRINE + 4, -(poseAt(course, KIYOTAKI_SHRINE).width + 21), 22, 19);
      // Keep the wings of the river works clear of the generic verge.
      reserve(4593, 20, 14, 11);
      for (const p of [4541, 4593]) reserve(p, -12, 7, 4);
    }
  }
  if (options.street?.hakone1986) {
    // The inn continues behind the bend on the same axis as its front hall.
    const inn = poseAt(course, 1004), x = inn.width + 19, c = Math.cos(inn.heading), s = Math.sin(inn.heading);
    const wing = { x: inn.x + c * x + s * 29, z: inn.z - s * x + c * 29,
      yaw: inn.heading + Math.PI / 2, halfX: 15, halfZ: 18 };
    occupied.add(wing, boxOf(wing));
    reservedSites.push(wing);
    for (let p = 1028; p <= 1043; p += 5) reserve(p, poseAt(course, p).width + 11, 3, 8);
    const bridge = poseAt(course, TAMANOO);
    reserveTonosawa(bridge, tonosawaReaches(bridge, poseAt(course, 970)), f => occupied.add(f, boxOf(f)));
    reserveDeyamaShelf(course, f => occupied.add(f, boxOf(f)));
    // The wet rock cutting carries its own planting. Keep the stream open
    // below the bridge, including on the inner side of the return leg.
    for (let p = 2614; p < 2700; p += 6) reserve(p, 11, 4.5, 8);
    reserve(TOKIWA, -16, 5.5, 13);
    reserveOhiradaiCurve(course, f => occupied.add(f, boxOf(f)));
    // End of the station bend and the lane climbing to Ōhiradai's baths.
    for (let p = 4431; p <= 4491; p += 10) reserve(p, 22, 6.4, 18);
    reserve(4457, 42, 21, 16);
    reserve(4457, 18, 31, 12);
    reserveSennindai(course, f => occupied.add(f, boxOf(f)));
    // The station ramp turns back and climbs parallel to the road. The
    // platforms and the timber boarding houses occupy the slope above it.
    reserve(MIYA - 90, 34, 87, 32);
    for (let p = 5835; p <= 6007; p += 8) reserve(p, 18, 5, 14);
    for (let p = 5904; p <= 5998; p += 8) reserve(p, -18, 5, 14);
    // Hotel grounds, the descending drive to Naraya and the fork to Gotemba.
    for (let p = 6174; p <= 6308; p += 10) reserve(p, -46, 6.2, 42);
    for (let p = 6240; p <= 6416; p += 8) reserve(p, 24, 5, 20);
    reserve(MIYA_FORK, -34, 39, 31);
    reserve(MIYA_FORK, -70, 49, 38);
    // Keep the iron truss, suspension bridge, gorge and tunnel mouth open.
    reserve(DEYAMA, -50, 7.1, 67);
    reserve(DEYAMA_DRIVE, -49, 7, 49);
    reserve(DEYAMA, -48, 86, 41);
    reserve(DEYAMA, 20, 9, 14);
    // The long platforms east of Hakone-Yumoto follow the railway tangent,
    // while the road swings south at the station. Keep this second, oblique
    // plot clear of shop rows and trees, including the strip up to the kerb.
    const rail = yumotoPlatforms(course);
    occupied.add(rail, boxOf(rail));
    reservedSites.push(rail);
    reserve(1, -(poseAt(course, 1).width + 14), 9, 14);
    // No storefronts on the open river plaza or overhanging the revetment.
    for (let p = -95; p <= 25; p += 10) reserve(p, poseAt(course, p).width + 14, 5.9, 14);
    for (let p = -95; p <= 435; p += 10) reserve(p, poseAt(course, p).width + yumotoBank(p) + 10, 6.4, 12);
  }
  if (options.real && options.street?.mountainWoods === 'irohazaka') {
    // Keep the platforms and watercourse free of generated lots and trees. The old
    // incline runs obliquely up the bank, with denser woods along either edge.
    reserve(UMAGAESHI + 4, -16, 30, 12);
    reserve(INCLINE, -17, 23, 13);
    reserve(INCLINE + 25, -39, 21, 16);
    reserve(CASCADE - 6, 17, 21, 13);
    reserve(AKECHI_TUNNEL, 32, 32, 25);
  }
  if (options.real && landmarks.some(l => l.kind === 'kasuga-torii' && l.p === KASUGA_GATE)) {
    // Keep the stair, shrine avenue and the foreshortened far shore free of lots.
    reserve(NANENDO - 4, poseAt(course, NANENDO).width + 22, 24, 21);
    reserve(BELL - 14, poseAt(course, BELL).width + 15, 27, 14);
    reserve(KASUGA_GATE + 12, -33, 30, 28);
    reserve(DAIBUTSU_BEND + 8, -84, 72, 44);
  }
  if (options.real && landmarks.some(l => l.kind === 'yasaka-gate')) {
    // Keep the foreground of the Chion-in approach free of street trees.
    reserve(CHION, -(poseAt(course, CHION).width + 24), 22, 23);
  }
  if (options.real && open.some(run => isGyoen(run, landmarks))) {
    // The tiled wing walls, the gravel avenue and the diagonal view from Marutamachi.
    const width = poseAt(course, SAKAIMACHI).width;
    reserve(SAKAIMACHI, -(width + 25), 23, 25);
    reserve(SAKAIMACHI - 35, -(width + 10), 13, 10);
  }
  if (options.real) for (const site of landmarks) {
    if (site.side !== -1 || (site.kind !== 'fukushima-museum' && site.kind !== 'kasuga-torii')) continue;
    const park = open.find(run => run.district === 'park' && run.side === site.side && site.p >= run.start && site.p < run.end);
    if (!park) continue;
    if (site.kind === 'fukushima-museum') for (const p of SANNOMARU_COURTS)
      if (p >= park.start && p < park.end) reserve(p, -(poseAt(course, p).width + 32), 25.1, 18.1);
    if (site.kind === 'kasuga-torii') for (const p of KASUGA_SHELTERS)
      if (p >= park.start && p < park.end) reserve(p, -(poseAt(course, p).width + kasugaWalk(p) + 5.39), 3.8, 2.38);
  }
  if (landmarks.some(l => l.kind === 'higashi-goeido-gate')) {
    // Plant the two groves explicitly, leaving the side street, both
    // approaches and the views across the courtyard clear.
    for (let p = HIGASHI.start + 8; p < HIGASHI.end; p += 16)
      reserve(p, poseAt(course, p).width + 58, 15, 58);
  }
  // Keep the hillside vegetation off the two inn walks without opening
  // either building’s full width through the forest.
  for (const l of landmarks) if (l.kind === 'heijo-inn' || l.kind === 'mikasa-inn') {
    reserve(l.p, l.side * (poseAt(course, l.p).width + l.clearance / 2), 2, l.clearance / 2);
    if (options.real) {
      // A fan of open ground gives a moving view up the lamp-lined walks.
      // Retain the inner flanks and a screen of forest between the inns.
      const width = poseAt(course, l.p).width;
      reserve(l.p - 10, width + 8, 15, 8);
      reserve(l.p - 7, width + 20, 11, 7);
      reserve(l.p - 3, width + 33, 7, 8);
    }
  } else if (l.approachOffset && l.approach) {
    const p = l.p + l.approachOffset;
    reserve(p, l.side * (poseAt(course, p).width + l.clearance / 2), l.approach / 2, l.clearance / 2);
  } else if (l.kind === 'nikko-garden') {
    // The garden entrance is six metres east of the centre of the plot.
    const p = l.p - 6;
    reserve(p, l.side * (poseAt(course, p).width + l.clearance / 2), 3.25, l.clearance / 2);
  }
  let vegetationGroundHeightAt = options.vegetationGroundHeightAt ?? options.groundHeightAt;
  if (options.street?.kurokamidaira) {
    const site = options.street.kurokamidaira, at = poseAt(course, site.apex), sections = lookoutSections(course, site);
    const c = Math.cos(at.heading), s = Math.sin(at.heading);
    // Reserve only the paved fan, including both tapers. A single box
    // around the bend also clears trees on the opposite hillside.
    const slices = sections.slice(1).map((b, i) => {
      const a = sections[i]!, left = Math.min(a.inner, b.inner), right = Math.max(a.outer, b.outer);
      const x = (left + right) / 2, z = (a.z + b.z) / 2;
      const f = { x: at.x + c * x + s * z, z: at.z - s * x + c * z, yaw: at.heading,
        halfX: (right - left) / 2, halfZ: Math.abs(b.z - a.z) / 2 };
      occupied.add(f, boxOf(f));
      return f;
    });
    const ground = vegetationGroundHeightAt;
    vegetationGroundHeightAt = (x, z) => {
      if (Math.abs(x - at.x) < 44 && Math.abs(z - at.z) < 44 && slices.some(f => {
        const point = local(x, z, f, c, s);
        return Math.abs(point.x) < f.halfX + .9 && Math.abs(point.z) < f.halfZ + .9;
      })) return null;
      return ground(x, z);
    };
  }
  for (const gallery of options.street?.galleries ?? []) for (let p = gallery.from; p < gallery.to; p += 10) {
    const width = poseAt(course, p + 5).width;
    if (gallery.kind === 'keage-incline') {
      const f = keageFootprint(course, gallery.from, gallery.to);
      occupied.add(f, boxOf(f));
      const walk = keageApproach(course, f).footprint;
      occupied.add(walk, boxOf(walk));
      // Street-level grass, susuki and small shrubs sample the vegetation
      // surface directly, bypassing the trees' occupied-footprint check.
      const ground = vegetationGroundHeightAt, c = Math.cos(f.yaw), s = Math.sin(f.yaw);
      vegetationGroundHeightAt = (x, z) => {
        const point = local(x, z, walk, c, s);
        return Math.abs(point.x) <= walk.halfX + .9 && Math.abs(point.z) <= walk.halfZ + .7 ? null : ground(x, z);
      };
      break;
    }
    if (gallery.kind === 'rock-shed') reserve(p + 5, 0, 5.2, width + 21);
    else if (gallery.kind === 'freight-sidings') reserve(p + 5, gallery.side * (width + (gallery.clearance ?? 10)), 5.2, 3.7);
    else if (gallery.kind === 'viaduct') reserve(p + 5, gallery.side * (width + (gallery.clearance ?? 6)), 5.2, 2.7);
  }
  for (const arch of options.street?.arches ?? []) {
    const width = poseAt(course, arch.p).width;
    if (arch.kind === 'rail-girder') reserve(arch.p, -24, 4.5, width + 50);
    if (arch.kind === 'toll-canopy') reserve(arch.p, 0, 5, width + 6);
    if (arch.kind === 'tied-arch' && arch.beside) {
      if (options.street?.hakone1986) {
        // Include the spreading junctions and wing walls around the curved road.
        for (let p = arch.p - 40; p <= arch.p + 40; p += 8) reserve(p, arch.beside * (poseAt(course, p).width + 7), 5, 7);
      } else reserve(arch.p, arch.beside * (width + 8.5), (arch.span ?? 40) / 2 + 3, 5);
    }
    // A railway's corridor runs clear between the buildings either side of its crossing.
    if (arch.kind === 'level-crossing') {
      const [right, left] = arch.reach ?? [30, 30];
      reserve(arch.p, (left - right) / 2, (arch.tracks ?? 2) * 1.9 + 2.6, width + (left + right) / 2, arch.skew);
    }
  }
  for (const side of [-1, 1] as const) {
    for (let row = 1; row <= 4; row++) {
      let p = start + (side > 0 ? 3.1 : 0) + row * 1.7;
      const blocks = options.street?.buildings?.filter(run => run.rowStarts && run.from >= start && run.from < end) ?? [];
      let block = 0;
      while (p < end - 2) {
        // Only reset once on entering the block. A railway or station yard can
        // change every preceding rejection without rearranging this street.
        if (block < blocks.length && p >= blocks[block]!.from) {
          p = blocks[block++]!.rowStarts![side > 0 ? 'left' : 'right'][row - 1] ?? p;
        }
        const district = districtAt(p, side), spec = DISTRICTS[district].rows[row - 1];
        if (!spec) { p += 6; continue; }
        const character = options.street?.buildings?.find(run => p >= run.from && p < run.to)?.character;
        const stock: BuildingStock | undefined = character && STOCK[character];
        if (stock?.rows !== undefined && row > stock.rows) { p += 6; continue; }
        const seed = hashInts(row, side, Math.round(p * 10)), random = seeded(seed);
        const detached = character === 'hillside' || character === 'ohiradai';
        const typology = pick(random, stock?.fronts && (row === 1 || detached) ? stock.fronts : spec.weights);
        const shape = TYPOLOGIES[typology], scale = spec.scale ?? 1;
        const width = within(random, shape.width) * (row > 2 ? scale * (1 + random() * .4) : 1);
        const depth = within(random, shape.depth) * (row > 2 ? scale : 1);
        const heights = LOW.has(typology) ? shape.storeys : (row === 1 && stock?.storeys ? stock.storeys : spec.storeys ?? shape.storeys);
        const storeys = Math.min(Math.round(within(random, heights)),
          row > 1 || character === 'ohiradai' ? stock?.rearLimit ?? Infinity : Infinity);
        const centre = p + width / 2;
        if (centre >= end && !course.circuit) break;
        // A lot started just before a temple or garden must not take its frontage across that boundary.
        if ((stock && OPEN.has(districtAt(centre, side)))
          || gardens.some(run => side === run.side && p < run.end && p + width > run.start)) { p += 6; continue; }
        const setback = stock?.setback ?? shape.setback;
        const clearances = row === 1
          ? [within(random, setback), setback[1] + 1.2, setback[1] + 3]
          : [0, .3, .6, 1].map(t => spec.clearance[0] + (spec.clearance[1] - spec.clearance[0]) * mod(t + random(), 1));
        const placed = place(row as 1 | 2 | 3 | 4, side, centre, typology, district, width, depth, storeys, clearances, seed, character);
        // Kanda's frontage is continuous: party walls touch, with an occasional
        // alley. A rejected lot (an inside bend, a junction) leaves its width.
        const gap = row === 1 && stock?.gap ? within(random, stock.gap) + (random() < DISTRICTS[district].alley ? 1.5 : 0)
          : row === 1 ? random() < DISTRICTS[district].alley ? 1.1 + random() * 1.6 : .08 + random() * .25
          : 2 + random() * (row === 2 ? 5 : 12);
        p += (placed ? width : Math.min(width, 6)) + gap;
      }
    }
  }
  if (carvingShop) occupied.add(carvingShop, boxOf(carvingShop));
  for (const old of vacated) occupied.remove(old, boxOf(old));
  for (const { site, footprint } of replacing) {
    const covered = lots.filter(({ footprint: f }) => overlaps(f, footprint, .3, Math.cos(f.yaw), Math.sin(f.yaw)));
    for (const lot of covered) { lots.splice(lots.indexOf(lot), 1); occupied.remove(lot.footprint, boxOf(lot.footprint)); stats.placed--; }
    occupied.add(footprint, boxOf(footprint));
    // A front that only overhangs the site keeps the part beside it, if its kind is ever built so narrow.
    for (const lot of covered) if (lot.row === 1) {
      const from = lot.p - lot.width / 2, to = lot.p + lot.width / 2, near = site.p - site.length / 2 - .4, far = site.p + site.length / 2 + .4;
      const [a, b] = near - from > to - far ? [from, near] : [far, to];
      if (b - a >= TYPOLOGIES[lot.typology].width[0])
        place(1, lot.side, (a + b) / 2, lot.typology, lot.district, b - a, lot.depth, lot.storeys, [lot.clearance], lot.seed, lot.character);
    }
  }
  for (const block of realBlocks) {
    const extent = yielded.get(block);
    if (!extent) continue;
    // Over the yielded lots' frontage, its facade on the frontage's line (or a little back where the road bends in).
    const centre = (extent.from + extent.to) / 2, width = extent.to - extent.from;
    place(1, block.side, centre, block.typology, districtAt(centre, block.side), width, block.depth, block.storeys, [3.4, 4.2, 5.4],
      hashInts(1, block.side, Math.round(centre * 10), 27), undefined, block.style);
  }
  if (options.real) for (const rise of options.street?.realRise ?? []) for (let i = 0; i < lots.length; i++) {
    const lot = lots[i]!;
    if (lot.row !== rise.row || lot.style || !rise.typologies.includes(lot.typology)) continue;
    if (rise.side !== undefined && (lot.side !== rise.side || lot.p < rise.from! || lot.p >= rise.to!)) continue;
    const random = seeded(hashInts(lot.seed, 2727));
    if (random() >= rise.share) continue;
    const storeys = Math.round(rise.storeys[0] + (rise.storeys[1] - rise.storeys[0]) * random());
    if (storeys > lot.storeys) lots[i] = { ...lot, storeys, ...(rise.as ? { typology: rise.as } : {}) };
  }
  if (options.real) for (let i = 0; i < lots.length; i++) lots[i] = { ...lots[i]!, realFlankGap: flankGaps(lots[i]!.footprint, occupied, canals) };
  if (options.real) for (const sign of options.street?.realSigns ?? []) {
    const i = lots.findIndex(lot => lot.row === 1 && lot.side === sign.side && Math.abs(lot.p - sign.at) <= lot.width / 2);
    if (i >= 0) lots[i] = { ...lots[i]!, realSign: sign.sign };
  }
  lots.sort((a, b) => a.p - b.p || a.id.localeCompare(b.id));
  let street: PeriodStreetPlan = options.street ?? { footbridges: [], guides: [] };
  const region = options.real && roadRegion({ street, landmarks });
  if (region) assignFronts(lots, region);
  const chunks = new Map<number, PeriodLot[]>();
  for (const lot of lots) {
    const key = Math.floor(lot.p / chunkLength), list = chunks.get(key) ?? [];
    list.push(lot); chunks.set(key, list);
  }
  if (options.real && namedWarehouse) {
    const gates = lots.filter(l => l.workingYard).map(l => ({ p: l.p, side: l.side, approach: 6.35 }));
    street = { ...street, approaches: [...street.approaches ?? [], ...gates] };
  }
  if (options.real && street.nikkoStations) {
    const approaches: PeriodApproach[] = [...street.approaches ?? [], SHRINE_WALK];
    for (const lot of lots) if (lot.nikkoPumps) approaches.push({ p: lot.p, side: lot.side, approach: PUMP_DRIVE });
    street = { ...street, approaches };
  }
  const layout: PeriodCityLayout = { railApproaches: railApproaches(course, options.street), course, lots, open, crossings, landmarks, districtAt, localsAt: options.localsAt ?? (() => null),
    street, groundHeightAt: options.groundHeightAt,
    vegetationGroundHeightAt, chunkLength, chunks, stats };
  indices.set(chunks, occupied); roadIndices.set(chunks, roads); canalIndices.set(chunks, canals);
  return layout;
}

/** Chunk keys within a window around a progress (wrapping on circuits). */
export function periodCityChunksNear(layout: PeriodCityLayout, progress: number, behind = 110, ahead = 560): number[] {
  const { course, chunkLength } = layout, count = Math.ceil(course.length / chunkLength), keys: number[] = [];
  const first = Math.floor(course.poses[0]!.p / chunkLength), last = Math.floor(course.poses.at(-1)!.p / chunkLength);
  for (let p = progress - behind; p <= progress + ahead; p += chunkLength) {
    const key = Math.floor((course.circuit ? mod(p, course.length) : p) / chunkLength);
    // Open ground and landmarks can fill a chunk with no lots.
    if ((course.circuit ? key < count : key >= first && key <= last) && !keys.includes(key)) keys.push(key);
  }
  // The cut in the terrain stays put. The crossing owns the channel
  // and trees, which run alongside Route 120 for another 270 metres.
  if (layout.street.nikkoStations) {
    const keep = (origin: number, end: number) => {
      if (progress - behind <= origin || progress - behind > end) return;
      const owner = Math.floor(origin / chunkLength);
      if (!keys.includes(owner)) keys.unshift(owner);
    };
    keep(NIKKO_BASHI, NIKKO_BASHI + 270);
    keep(2040, 2290); // Upstream bank behind Yasukawa
    keep(2315, 2400); // Civic hall
    keep(3035, 3146); // Villa wall and gate
  }
  return keys;
}

/**
 * How far open ground may reach beside the road (metres beyond its edge, up
 * to `max`) before it meets another part of the route: the inside of a bend
 * or a junction. Open strips are drawn perpendicular to the road.
 */
export function periodCityReach(layout: PeriodCityLayout, p: number, side: PeriodSide, max: number): number {
  const roads = roadIndices.get(layout.chunks), at = poseAt(layout.course, p);
  if (!roads) return max;
  const cx = Math.cos(at.heading) * side, cz = -Math.sin(at.heading) * side;
  for (let e = 6; e <= max; e += 3) {
    const x = at.x + cx * (at.width + e), z = at.z + cz * (at.width + e);
    if (roads.some({ minX: x - 1, maxX: x + 1, minZ: z - 1, maxZ: z + 1 }, ({ a, b }) => {
      const near = layout.course.circuit ? Math.abs(mod(a.p - at.p + layout.course.length / 2, layout.course.length) - layout.course.length / 2) : Math.abs(a.p - at.p);
      if (near < 40) return false;
      const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      return Math.hypot(x - a.x - dx * t, z - a.z - dz * t) < Math.max(a.width, b.width) + 5;
    })) return Math.max(0, e - 6);
  }
  return max;
}

/** The open district at a progress and side, if any. */
export function periodCityOpenAt(layout: PeriodCityLayout, p: number, side: PeriodSide): PeriodOpenRun | null {
  const at = layout.course.circuit ? mod(p, layout.course.length) : p;
  return layout.open.find(run => run.side === side && at >= run.start && at < run.end) ?? null;
}

/** Keep trees, understory and lamps out of every placed building. */
export function periodCityPlantingClear(layout: PeriodCityLayout, x: number, z: number, radius: number): boolean {
  const grid = indices.get(layout.chunks), reach = radius + .4;
  const area = (r: number): Box => ({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
  const clear = (f: PeriodFootprint, r: number) => {
    const point = local(x, z, f);
    return Math.hypot(Math.max(0, Math.abs(point.x) - f.halfX), Math.max(0, Math.abs(point.z) - f.halfZ)) >= r;
  };
  if (grid ? grid.some(area(reach), f => !clear(f, reach)) : layout.lots.some(lot => !clear(lot.footprint, reach))) return false;
  // A canal keeps only a tree's trunk off its channel: on its banks the crowns lean over the water, as the cherries along
  // the Biwa canal do.
  const trunk = Math.min(radius, 1.1) + .4, canals = canalIndices.get(layout.chunks);
  return !canals?.some(area(trunk), f => !clear(f, trunk));
}
