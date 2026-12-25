import { HANAMIKOJI } from './ichiriki';
import { NISHI } from './kyoto-sites';
/**
 * How each street route is dressed: districts by route sector, landmarks,
 * crossings, far silhouettes, planting and light. Presentation only; the
 * native road table and physics never read any of it.
 */
import { TOKYO_1986_CROSSINGS, TOKYO_1986_DISTRICTS, TOKYO_1986_LANDMARKS, TOKYO_1986_OVERRIDES, TOKYO_1986_STREET,
  type PeriodCrossing, type PeriodDistrict, type PeriodLandmark, type PeriodLocals, type PeriodSide, type PeriodStreetPlan } from './layout';
import { FAR_LAND_METRES_PER_DEGREE, farLand, type FarLandPlan } from './far-land';
import { AIZU_WAKAMATSU_1986_LAND } from './generated/aizu-wakamatsu-1986-land';
import { IROHAZAKA_1986_LAND } from './generated/irohazaka-1986-land';
import { KUROKAMIDAIRA } from '../period-planting';
import { NARA_TRACK_SKEW } from './nara-station';
import { NARA_1986_LAND } from './generated/nara-1986-land';
import { buildLandmark } from './landmarks';
import { mountain, type PeriodDistant } from './skyline';
import { guideIndex, type SIGN_REGIONS } from './signs';

/** Light over a route. Daylight runs 0 night, .45 dusk, 1 sunrise. */
export interface StreetSceneMood {
  readonly night: 'mountain' | 'harbor' | 'city';
  readonly stars: number;
  /** Road wetness when dry. */
  readonly damp: number;
  readonly lamp: string;
  /** Daylight at the start of each soundtrack chapter and at the finish, or
   * Tokyo's night-to-sunrise arc. */
  readonly daylight: readonly number[] | 'dawn-arc';
  /** Compass bearing (degrees) toward the low sun of a late-day route, its true late-afternoon bearing. By afternoon
   * light (daylight 0.9 and up) the key light and the painted sun stand there, easing back to the dusk key below 0.6
   * (world.ts): the climbs that head into it drive toward a golden sky, and the streets that head away from it are lit
   * gold from behind under a rose and violet sky. A dusk route (Kyoto, Aizu) gives the bearing where its sun has just
   * set: its key light and afterglow stand there through the evening (October 31: they came from the dusk key's bearing
   * 126, opposite the true afterglow at 245). Absent: Tokyo's sunrise bearing. */
  readonly sun?: number;
  /** Degrees above the horizon for the painted low sun, for a route whose own hills stand higher toward the sun than
   * world.ts's low sun on the horizon. Absent: the low sun on the horizon. */
  readonly sunHeight?: number;
  /** Display colour of the sky's painted far ridges by day (painted-sky.ts RacingSkyMood.ridges). Absent: the sky's own. */
  readonly ridges?: string;
  /** Height of the sky's painted far ridges (RacingSkyMood.ridgeHeight). Absent: the night keyframe's. */
  readonly ridgeHeight?: number;
  /** Share of upper and ground-floor windows lit at dusk (0–1), for a town whose cutscenes light nearly every room by
   * evening, as the repaints of Gion's machiya and Aizu's merchant streets do. world.ts lifts the dusk window lights
   * toward it, easing back to the night's own share. Absent: the period city's dusk share. */
  readonly windows?: number;
}
export interface StreetScene {
  /** 3 lays the period city's paved ground; 0–2 borrow an Arcade landscape's
   * forest banks, planting and guard rails. */
  readonly style: 0 | 1 | 2 | 3;
  /** 'slope' replaces the banks with one hillside for a road that folds back on itself. */
  readonly terrain?: 'slope';
  /** Districts right and left of the road, indexed by the route's `sector`. */
  readonly districts: readonly { readonly right: PeriodDistrict; readonly left: PeriodDistrict }[];
  /** Stretches (metres along the lap) whose district on one side differs from the sector's. */
  readonly overrides?: readonly { readonly from: number; readonly to: number; readonly side: PeriodSide; readonly district: PeriodDistrict }[];
  readonly crossings: readonly PeriodCrossing[];
  readonly landmarks: readonly PeriodLandmark[];
  readonly street?: PeriodStreetPlan;
  /** Far silhouettes, in render metres from the route's origin (X west, Z north). */
  readonly distant: readonly PeriodDistant[];
  /** Tokyo's 1986 skyline towers at their real bearings. */
  readonly tokyoSkyline: boolean;
  readonly snow: number;
  /** Flowering cherries or autumn maples along the listed sectors: on the
   * left-hand curb only (Tokyo's moat side), or on both sides. */
  readonly trees?: { readonly kind: 'sakura' | 'momiji'; readonly sectors: readonly number[]; readonly bothSides: boolean };
  /** Regional shop signs; absent keeps the whole original atlas (Tokyo). */
  readonly signs?: keyof typeof SIGN_REGIONS;
  /** People and animals found only on this route, by sector (people.ts). */
  readonly locals?: readonly (PeriodLocals & { readonly sectors: readonly number[] })[];
  readonly mood: StreetSceneMood;
}

const TOKYO: StreetScene = {
  style: 3, districts: TOKYO_1986_DISTRICTS, overrides: TOKYO_1986_OVERRIDES, crossings: TOKYO_1986_CROSSINGS, landmarks: TOKYO_1986_LANDMARKS,
  street: TOKYO_1986_STREET, distant: [], tokyoSkyline: true, snow: 0, trees: { kind: 'sakura', sectors: [2], bothSides: false },
  mood: { night: 'city', stars: .5, damp: .6, lamp: '#ffb065', daylight: 'dawn-arc' },
};

const forest = { right: 'forest', left: 'forest' } as const;
const sky = (origin: { lat: number; lon: number }, lat: number, lon: number, y: number, build: PeriodDistant['build'], hideWithin = 0): PeriodDistant =>
  ({ ...realBearing(origin, lat, lon), y, build, hideWithin });
/** Curve boards on the outside of each of the Second Irohazaka's twenty bends,
 * 20 m before the apex (positions from the research table). Curve た was opened
 * on 2026-10-29, which moved its apex and shortened the road after it by 18 m. */
const IROHAZAKA_CURVES: readonly (readonly [string, number, PeriodSide])[] = [
  ['い', 790, 1], ['ろ', 900, -1], ['は', 1259, 1], ['に', 1919, -1], ['ほ', 2179, 1], ['へ', 2989, -1], ['と', 3234, 1],
  ['ち', 3494, -1], ['り', 3698, 1], ['ぬ', 3918, -1], ['る', 4048, 1], ['を', 4233, -1], ['わ', 4318, 1], ['か', 4518, -1],
  ['よ', 4718, 1], ['た', 4898, -1], ['れ', 4995, 1], ['そ', 5730, 1], ['つ', 5895, 1], ['ね', 6129, -1],
];

/** The Second Irohazaka, Umagaeshi to Akechidaira: an autumn-coloured climb
 * through forest, its bridges over the Daiya gorge, with Nantai-san to the north-west. */
const IROHAZAKA_ORIGIN = { lat: 36.7387631, lon: 139.5272846 };
/** The mountains round the climb (far-land.ts): the Daiya valley falling east to Nikko and the ranges beyond, fading
 * into a blue-violet haze so they step back ridge by ridge, as the cutscene-style repaints of the hairpins paint them.
 * Without it the valley side showed the sky's own lower half, a flat pink sheet below the guard wall. */
const IROHAZAKA_LAND: FarLandPlan = {
  origin: IROHAZAKA_ORIGIN, grid: IROHAZAKA_1986_LAND, floor: 700, basin: 'daiya',
  towns: [
    { lat: 36.7500, lon: 139.6050, rx: 1800, rz: 900, lit: .7 },    // Nikko, from the shrines down to the stations
    { lat: 36.7370, lon: 139.5650, rx: 700, rz: 350, lit: .5 },     // Kiyotaki and the Furukawa works
  ],
  roads: [[[36.7387, 139.5273], [36.7370, 139.5670], [36.7535, 139.6034], [36.7476, 139.6197]]],   // Route 120 down to Nikko
  parks: [], grass: [],
  light: 245, haze: { away: '#7a6c9c', toward: '#7a6c9c', metres: 3000 },
  // The mountainsides the road climbs between, crown by crown in autumn colour and at afternoon brightness.
  autumn: .6, canopy: true, dayGain: 2.5,
  // The ranges across the Daiya valley as blue-violet masses (its true-light repaints), not the pale lavender of the haze.
  ridges: { away: '#3f3a72', toward: '#4c3866', metres: 1200 },
  // At Akechidaira's dusk (finish pass, round eighteen) Nantai-san stands dark navy-violet against the afterglow, the
  // Nyohō range behind it paler, as the repaint paints its ranges; the day's pale haze washed the cone lavender.
  dusk: { haze: '#4e4068', ridge: '#2c2c46', metres: 7000 },
  // Spurs and gullies down the volcanoes' flanks, and the first snow on Nantai-san, Nyohō-san and Ōmanago above about
  // 2,200 m (the grid's Nantai summit is 2,463 m): the Utsunomiya observatory's normal first snow on Nantai-san falls in
  // early November (2024's on 7 November, three days late; 2023's on 25 October), as the maples on the climb finish.
  relief: { snow: 2200 },
};
const IROHAZAKA: StreetScene = {
  style: 2, terrain: 'slope',
  districts: [{ right: 'rural', left: 'forest' }, forest, forest, forest, forest, forest,
    forest, forest, forest, forest, { right: 'rural', left: 'forest' }],
  // Tochigi bridge inventory BR0-090000-00693 and 00694, both built in 1964.
  crossings: [{ p: 168, span: 80, kind: 'gorge', half: 28.5, mountainSpans: 1, asphaltWidth: 8 },
    { p: 654, span: 60, kind: 'gorge', half: 41.4, mountainSpans: 3, asphaltWidth: 7.3 }],
  landmarks: [],
  street: { footbridges: [], guides: [{ p: 60, sign: guideIndex('中禅寺湖') }],
    // The paved overlook is on the outside of れ, between wooded slopes.
    kurokamidaira: KUROKAMIDAIRA,
    // The turning loop leads to the old rest house beyond the timed road.
    akechidaira: realBearing(IROHAZAKA_ORIGIN, 36.737194, 139.517698),
    akechidairaSummit: realBearing(IROHAZAKA_ORIGIN, 36.737346, 139.514484),
    // Houses at Umagaeshi only. The 1970s aerial shows a turning loop and car park at the top.
    buildings: [{ from: 0, to: 120, character: 'hamlet' }, { from: 6884, to: 7080, character: 'undeveloped' },
      { from: 7080, to: 7178, character: 'akechidaira' }],
    markers: IROHAZAKA_CURVES.map(([text, p, side]) => ({ p: p - 20, side, text })),
    // Fallen maple leaves wherever the maples stand (`trees`: sectors 0-10, the whole climb).
    // The mixed woods thin out in conifers above Umagaeshi.
    mountainWoods: 'irohazaka',
    // Gold leaves and thick kerb drifts through the afternoon chapters; the last chapter's dusk at Akechidaira keeps them
    // crimson and sparse (its repaint's dusk road is dark).
    litter: [[0, 7170]], cedars: [[0, 7170]], autumn: true, afternoonLeaves: { gold: .2, drifts: 12, until: 5730 } },
  // Nantai-san and Nyohō-san stand in the far land's own elevation grid, hazed by distance behind the nearer ridges; the
  // cone silhouettes they replaced filled the sky as one flat dark slab low on the climb.
  distant: [farLand(IROHAZAKA_LAND)],
  tokyoSkyline: false, snow: 0,
  trees: { kind: 'momiji', sectors: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], bothSides: true },
  signs: 'nikko',
  // Macaque troops sit by the road all the way up, most of all at the Kurokamidaira rest area and Akechidaira.
  locals: [{ kind: 'monkeys', sectors: [0, 1, 2, 3, 4, 5, 7, 8], density: .02 }, { kind: 'monkeys', sectors: [6, 9], density: .08 },
    { kind: 'monkeys', sectors: [10], density: .2 }],
  // A wet evening (damp .75), so the dusk at Akechidaira stays dark between its lamps' streaks as the repaint paints it
  // (measured: .318 -> .252); by afternoon light the renderer dries the road toward its sunrise wetness, so the golden
  // climb stays dry (its frames unchanged).
  mood: { night: 'mountain', stars: .7, damp: .75, lamp: '#ffb468', daylight: [1, .97, .94, .9, .78, .52], sun: 245,
    // A mid-afternoon sun, about 9 degrees up: hidden behind the valley's ridges low on the climb, as it is in life, and
    // over them higher up, where the repaints set it.
    // November 1: the far land's elevation grid has the ridges toward it (bearing 245) rise 14-28 degrees from the road
    // the whole way up, still 10 at Akechidaira, so the climb lies in their shade; the true-light repaints paint its far
    // ridges hazed blue-violet (#5f4a88 their measure), where the sky's gold toward the sun stood them tan.
    sunHeight: 9, ridges: '#5f4a88' },
};

/** Aizu-Wakamatsu: the station's merchant streets, Tsuruga-jō across its moats,
 * then up the wooded flank of Iimoriyama with Bandai-san beyond. */
const AIZU_ORIGIN = { lat: 37.5068315, lon: 139.9311888 };
/** The Aizu basin as the Byakkotai saw it from Iimoriyama (far-land.ts): 1986 Aizu-Wakamatsu round the dark castle
 * grounds, Kitakata and the villages over the harvested paddies, Bandai-san to the north-east. */
const AIZU_LAND: FarLandPlan = {
  origin: AIZU_ORIGIN, grid: AIZU_WAKAMATSU_1986_LAND, floor: 240, basin: 'aizu',
  towns: [
    { lat: 37.4970, lon: 139.9280, rx: 1600, rz: 1500 },             // the station, Nanokamachi and the castle town
    { lat: 37.4750, lon: 139.9250, rx: 1300, rz: 1000, lit: .6 },    // Monden, south of the castle
    { lat: 37.5050, lon: 139.9050, rx: 1000, rz: 900, lit: .6 },     // west of the station
    { lat: 37.5200, lon: 139.9300, rx: 1000, rz: 700, lit: .5 },     // north along Route 121
    { lat: 37.4790, lon: 139.9630, rx: 400, rz: 300, lit: .7 },      // Higashiyama Onsen in its valley
    { lat: 37.6510, lon: 139.8740, rx: 1400, rz: 1200, lit: .8 },    // Kitakata
    { lat: 37.5880, lon: 139.9040, rx: 600, rz: 500, lit: .5 },      // Shiokawa
    { lat: 37.5610, lon: 139.8220, rx: 900, rz: 800, lit: .6 },      // Aizu-Bange
    { lat: 37.4710, lon: 139.8300, rx: 700, rz: 600, lit: .5 },      // Aizu-Takada
  ],
  roads: [
    [[37.505, 140.0], [37.505, 139.955], [37.505, 139.93], [37.53, 139.89], [37.56, 139.82], [37.58, 139.75]],                 // Route 49, over the pass from Inawashiro
    [[37.68, 139.87], [37.65, 139.875], [37.59, 139.90], [37.53, 139.92], [37.50, 139.93], [37.44, 139.935], [37.39, 139.94]], // Route 121, Kitakata to the south
    [[37.49, 139.92], [37.47, 139.83]],                                                                                          // the road west to Aizu-Takada
  ],
  parks: [{ lat: 37.4876, lon: 139.9298, rx: 450, rz: 400 }],   // Tsuruga-jō's grounds and moats
  grass: [],
  autumn: .5,
};
const AIZU: StreetScene = {
  style: 3,
  districts: [
    { right: 'town', left: 'town' }, { right: 'nikko', left: 'nikko' }, { right: 'town', left: 'town' },
    { right: 'town', left: 'town' }, { right: 'town', left: 'town' },
    { right: 'moat', left: 'town' }, { right: 'moat', left: 'government' }, { right: 'park', left: 'town' },
    { right: 'temple', left: 'town' }, { right: 'temple', left: 'town' }, { right: 'forest', left: 'town' },
    { right: 'rural', left: 'town' }, { right: 'rural', left: 'forest' },
  ],
  crossings: [],
  // The moat ends before the Sannomaru museum grounds, west of the sector cut.
  overrides: [{ from: 4485, to: 4580, side: -1, district: 'park' }],
  // The keep stands 276 m inside its moats at the nearest, so it is drawn as a
  // far silhouette (unfogged, like the cutscenes' distant shapes) the whole way.
  landmarks: [
    // Ōmachi crossroads, then the former Daishi Bank next to Shirokiya on Nanokamachi.
    { p: 946, side: 1, kind: 'koriyama-bank', clearance: 3.1, length: 13, depth: 12 },
    { p: 1040, side: -1, kind: 'takiya-office', clearance: 3.3, length: 22, depth: 16 },
    { p: 1061, side: -1, kind: 'shirokiya', clearance: 3.6, length: 17, depth: 15 },
    { p: 1219, side: 1, kind: 'mitsutaya', clearance: 4.1, length: 13, depth: 16 },
    { p: 4600, side: -1, kind: 'fukushima-museum', clearance: 42, length: 132, depth: 130, approach: 16 },
  ],
  // Fallen maple leaves under the maples (`trees`: sectors 9-12, the climb up Iimoriyama).
  street: { footbridges: [], guides: [{ p: 900, sign: guideIndex('鶴ヶ城') }, { p: 5880, sign: guideIndex('飯盛山') }], litter: [[5947, 8057]],
    aizuStation: realBearing(AIZU_ORIGIN, 37.5079, 139.9304),
    airship: { p: 3630, forward: 343, left: -79, height: 106, yaw: -2.22 },
    buildings: [{ from: 720, to: 1174, character: 'nanokamachi' }, { from: 1174, to: 2110, character: 'aizuTown' },
      { from: 2110, to: 2730, character: 'hillside' }, { from: 2730, to: 3330, character: 'aizuTown' },
      { from: 3918, to: 4578, character: 'civic' }, { from: 4578, to: 5150, character: 'hillside' },
      { from: 5150, to: 5947, character: 'aizuTown' }, { from: 5947, to: 7666, character: 'hillside' },
      { from: 7666, to: 8057, character: 'undeveloped' }],
    // Iimoriyama's flank, where the Byakkotai graves stand under old cedars.
    // Its forests rise as banks beside the road (no shared hillside), so their verges hold only the understory.
    cedars: [[6932, 8057]], autumn: true, forestBanks: true },
  // From the finish on Iimoriyama the keep is still there, as the Byakkotai looked back to it.
  distant: [farLand(AIZU_LAND), sky(AIZU_ORIGIN, 37.6012, 140.0723, 230, mountain(1586, 9000, 1.01, '#4a5a72', '#e8e6ee')),
    sky(AIZU_ORIGIN, 37.48775, 139.92980, 220, (b, random) => buildLandmark(b, 'tsuruga-keep', random))],
  tokyoSkyline: false, snow: 0,
  trees: { kind: 'momiji', sectors: [9, 10, 11, 12], bothSides: true },
  signs: 'aizu',
  // A wet evening (damp .75): the renderer's dusk-road dim reaches near full, so the road stays dark between its streaks,
  // as the repaints paint Aizu's streets (measured: the station street .238 -> .198).
  // The sun has just set behind the mountains in the west-southwest (bearing 245), as on Kyoto's evening.
  mood: { night: 'mountain', stars: .4, damp: .75, lamp: '#ffb065', daylight: [.6, .55, .5, .46, .42, .38], windows: .9, sun: 245,
    // The ranges round the basin as navy-violet masses against the afterglow (the moat's true-light repaint, body #36265b),
    // where the sky's own low gradient painted them maroon.
    ridges: '#3a2c5e' },
};

/** A real place in a route's own metres (x west, z north), by the track compiler's projection, as the far land's. */
function routeMetres(origin: { readonly lat: number; readonly lon: number }, lat: number, lon: number): readonly [number, number] {
  const north = FAR_LAND_METRES_PER_DEGREE, east = north * Math.cos(origin.lat * Math.PI / 180);
  return [-(lon - origin.lon) * east, (lat - origin.lat) * north];
}

/** Kyoto: Shiokōji, Karasuma and Shijō past Gion to Yasaka, Sanjō to Keage,
 * under Heian Jingū's great torii, and back by Marutamachi and Horikawa. */
const KYOTO_ORIGIN = { lat: 34.9871862, lon: 135.758451 };
/**
 * The Biwa canal (琵琶湖疏水, 1890) at Okazaki, from OpenStreetMap: out of the Nanzen-ji basin it runs due west beside
 * Niōmon-dōri, under Keiryū-bashi just before the great torii, and on west toward its turn north (drawn to about 90 m
 * beyond Jingū-michi, as far as the race's ground reaches). Stone-walled, about 16 m wide (the map's width, not
 * surveyed); its water about 1.2 m below the street (an estimate from photographs, not a survey). Before it, Okazaki's
 * verge was a park lawn, where the true-light repaint paints water. At 2.1 m the near bank hid the water from the car.
 */
const KYOTO_CANAL = { width: 16, depth: 1.2,
  points: ([[35.01203, 135.78698], [35.01203, 135.78619], [35.01202, 135.78483], [35.01202, 135.78285], [35.01202, 135.78222],
    [35.01203, 135.78175]] as const).map(([lat, lon]) => routeMetres(KYOTO_ORIGIN, lat, lon)) };
const KYOTO: StreetScene = {
  style: 3,
  districts: [
    { right: 'office', left: 'office' }, { right: 'kanda', left: 'temple' }, { right: 'office', left: 'office' },
    { right: 'kanda', left: 'kanda' }, { right: 'kanda', left: 'kanda' }, { right: 'nikko', left: 'nikko' },
    { right: 'park', left: 'kanda' }, { right: 'nikko', left: 'nikko' }, { right: 'forest', left: 'town' },
    { right: 'park', left: 'town' }, { right: 'park', left: 'park' }, { right: 'kanda', left: 'town' },
    { right: 'kanda', left: 'kanda' }, { right: 'park', left: 'kanda' }, { right: 'moat', left: 'town' },
    { right: 'office', left: 'office' }, { right: 'temple', left: 'kanda' }, { right: 'office', left: 'office' },
  ],
  crossings: [{ p: 3012, span: 120, kind: 'river', half: 30 }, { p: 7548, span: 120, kind: 'river', half: 30 }],
  landmarks: [
    { p: 75, side: -1, kind: 'kyoto-station-1952', clearance: 5, length: 196, depth: 125 },
    { p: 149, side: 1, kind: 'kyoto-tower', clearance: 32, length: 60, depth: 40 },
    // Higashi Honganji: the Amida-dō, the great gate on Karasuma, and the Goei-dō behind it.
    { p: 428, side: 1, kind: 'honganji-amidado', clearance: 113, length: 56, depth: 51 },
    { p: 539, side: 1, kind: 'higashi-goeido-gate', clearance: 48, length: 40, depth: 24 },
    { p: 586, side: 1, kind: 'honganji-goeido', clearance: 124, length: 80, depth: 62 },
    // North side of Shijō-dōri, west of Takakura. Reserve the whole block behind the shop windows.
    { p: 2152, side: 1, kind: 'daimaru', clearance: 3.2, length: 104, depth: 88 },
    // Reserve up to the middle of Kawaramachi (2822 m) from both sides. The shop walls stop 14 m short.
    { p: 2760, side: -1, kind: 'takashimaya', clearance: 3.2, length: 124, depth: 94 },
    { p: 2856, side: -1, kind: 'kawaramachi-hankyu', clearance: 3.2, length: 68, depth: 62 },
    // Vories' restaurant. The river wall angles back toward Kiyamachi on the narrow southwest corner.
    { p: 2969, side: -1, kind: 'toka-saikan', clearance: 2.8, length: 20, depth: 29 },
    // Minami-za, its lot running back across Kawabata-dōri to the river so the bridge sees it.
    { p: 3082, side: -1, kind: 'minamiza', clearance: 10, length: 76, depth: 42 },
    { p: 3554, side: -1, kind: 'yasaka-gate', clearance: 30, length: 22, depth: 20 },
    // The hotel terraces and approach cut into the wooded bank. The slopes either side stay wooded.
    { p: 5054, side: -1, kind: 'miyako-hotel', clearance: 10, length: 118, depth: 78 },
    { p: 5274, side: 1, kind: 'keage-power', clearance: 11, length: 62, depth: 22 },
    { p: 6065, side: -1, kind: 'kyoto-museum', clearance: 40, length: 112, depth: 72 },
    // West of Jingū-michi: the modern art museum beside the canal (it had opened on 25 October 1986), then the library.
    { p: 6012, side: 1, kind: 'modern-art-museum', clearance: 24, length: 36, depth: 72 },
    { p: 6079, side: 1, kind: 'prefectural-library', clearance: 38, length: 46, depth: 25 },
    { p: 6173, side: -1, kind: 'otenmon', clearance: 188, length: 32, depth: 13 },
    { p: 6291, side: -1, kind: 'kyoto-kaikan', clearance: 24, length: 102, depth: 78 },
    // The Kumano shrine at the Higashiōji corner of Marutamachi-dōri.
    { p: 6947, side: -1, kind: 'kumano-shrine', clearance: 3, length: 33, depth: 38, replaces: true },
    { p: 9832, side: -1, kind: 'sakurada-gate', clearance: 4, length: 20, depth: 70 },
    // Nishi Honganji on Horikawa: the Goei-dō and, on the street, its gate.
    { p: 12161, side: -1, kind: 'nishi-goeido', clearance: 111, length: 66, depth: 52 },
    { p: 12215, side: -1, kind: 'nandaimon', clearance: 14, length: 34, depth: 14 },
    // The Central Post Office (1961, enlarged 1983) beside the station.
    { p: 13016, side: -1, kind: 'kyoto-post-office', clearance: 3.4, length: 124, depth: 100, replaces: true },
  ],
  street: { footbridges: [], guides: [{ p: 1880, sign: guideIndex('四条通') }, { p: 2840, sign: guideIndex('祇園') },
    { p: 4800, sign: guideIndex('蹴上') }, { p: 8000, sign: guideIndex('京都御所') }, { p: 11900, sign: guideIndex('京都駅') }],
    buildings: [{ from: 115, to: 1120, character: 'templeTown' }, { from: 1945, to: 2980, character: 'shijo' },
      { from: 3160, to: 3534, character: 'gion' },
      { from: 3534, to: 4844, character: 'templeTown' }, { from: 4844, to: 5963, character: 'hillside' },
      { from: 11697, to: 12691, character: 'templeTown' }],
    // 1986: the Keihan main line still crossed Shijō-dōri at grade at the east end of the bridge (underground from 24
    // May 1987), and the Keishin line's trams ran down the middle of Sanjō-dōri from the Higashiōji corner to Keage
    // (until October 1997). Shijo station's staggered platforms stood either side of the road; on the right the line
    // runs across Minami-za's forecourt, which stands for Kawabata-dori.
    arches: [{ p: 6038, kind: 'heian-torii' }, { p: 3052, kind: 'level-crossing', tracks: 2, gauge: 1.435, reach: [50, 34], station: true }],
    airship: { p: 6038, forward: 244, left: 128, height: 101 },
    galleries: [{ from: 4160, to: 5100, kind: 'tram-track', side: 1 },
      { from: 5180, to: 5470, kind: 'keage-incline', side: -1 }],
    // Fallen maple leaves under the maples (`trees`: sectors 8-10, Keage to Okazaki and the great torii).
    litter: [[4844, 6528]], autumn: true, forestBanks: true, canals: [KYOTO_CANAL] },
  distant: [sky(KYOTO_ORIGIN, 34.9806, 135.7476, 25, (b, random) => buildLandmark(b, 'pagoda-toji', random)),
    sky(KYOTO_ORIGIN, 34.98755, 135.75933, 28, (b, random) => buildLandmark(b, 'kyoto-tower', random), 420),
    // Yasaka's pagoda (Hōkan-ji) rises over Higashiyama's roofs south of the shrine.
    sky(KYOTO_ORIGIN, 34.99868, 135.78091, 50, (b, random) => buildLandmark(b, 'pagoda-yasaka', random)),
    sky(KYOTO_ORIGIN, 35.0670, 135.8358, 50, mountain(800, 4500, 1.01, '#3e4a5a', '#e8e6ee'))],
  tokyoSkyline: false, snow: 0,
  trees: { kind: 'momiji', sectors: [8, 9, 10], bothSides: true },
  signs: 'kyoto',
  // Maiko walk between the ochaya of Gion, and a few cross Shijō Ōhashi or turn up Higashiōji.
  locals: [{ kind: 'maiko', sectors: [5], density: .35 }, { kind: 'maiko', sectors: [4], density: .12 }, { kind: 'maiko', sectors: [3, 6], density: .05 }],
  // The late-autumn sun has just set in the west-southwest: the evening's afterglow and key light stand there.
  mood: { night: 'city', stars: .3, damp: .55, lamp: '#ffb065', daylight: [.55, .5, .45, .4, .32, .22], windows: .9, sun: 245 },
};

/** Nara: Sanjō-dōri from the JNR station past Sarusawa-ike and Kōfuku-ji's
 * pagoda, Nara Park and Daibutsu-ike, then the Wakakusa-yama driveway's
 * switchbacks to the summit. */
const NARA_ORIGIN = { lat: 34.6819736, lon: 135.8189031 };
/** The basin below the driveway and the summit, out to the Ikoma ridge (far-land.ts): 1986 Nara, its western new
 * towns, Kōriyama and Tenri, the main roads, with Nara Park and the Heijō palace site dark between them. */
const NARA_LAND: FarLandPlan = {
  origin: NARA_ORIGIN, grid: NARA_1986_LAND, floor: 95, basin: 'kasuga',
  towns: [
    { lat: 34.6825, lon: 135.8250, rx: 1500, rz: 1300 },             // the old town and both stations
    { lat: 34.6660, lon: 135.8180, rx: 1200, rz: 1000, lit: .7 },    // Kyōbate and Ōmori
    { lat: 34.6980, lon: 135.8150, rx: 1000, rz: 600, lit: .6 },     // Hokke-ji, under the Sahoyama hills
    { lat: 34.6860, lon: 135.8050, rx: 900, rz: 600, lit: .8 },      // Shin-Ōmiya on Ōmiya-dōri
    { lat: 34.6935, lon: 135.7825, rx: 800, rz: 700, lit: .8 },      // Saidaiji
    { lat: 34.6950, lon: 135.7550, rx: 1400, rz: 1100, lit: .6 },    // Gakuen-mae and Tomigaoka, the new towns on the western hills
    { lat: 34.6495, lon: 135.7830, rx: 1300, rz: 1300, lit: .8 },    // Yamato-Kōriyama
    { lat: 34.5965, lon: 135.8370, rx: 1200, rz: 1100, lit: .7 },    // Tenri
    { lat: 34.6200, lon: 135.7500, rx: 1000, rz: 900, lit: .4 },     // Koizumi, toward Hōryū-ji
    { lat: 34.7250, lon: 135.7900, rx: 800, rz: 600, lit: .5 },      // the Heijō new town on the northern hills
    { lat: 34.7350, lon: 135.8200, rx: 900, rz: 600, lit: .4 },      // Kizu, across the prefecture line
    { lat: 34.5300, lon: 135.7900, rx: 1500, rz: 1300, lit: .5 },    // Tawaramoto and Kashihara, far to the south
  ],
  roads: [
    [[34.78, 135.815], [34.72, 135.815], [34.69, 135.818], [34.66, 135.815], [34.62, 135.822], [34.597, 135.835], [34.55, 135.83]], // Route 24, Kyoto to Tenri
    [[34.684, 135.835], [34.684, 135.80], [34.69, 135.78], [34.695, 135.74]],    // Ōmiya-dōri, west toward the hills
    [[34.68, 135.815], [34.65, 135.783], [34.62, 135.735]],                        // Route 25 to Kōriyama and Hōryū-ji
    [[34.68, 135.835], [34.62, 135.845], [34.597, 135.84]],                         // the road south under the eastern hills
  ],
  parks: [
    { lat: 34.6860, lon: 135.8420, rx: 900, rz: 900 },   // Nara Park, Tōdai-ji and Kasuga Taisha
    { lat: 34.6920, lon: 135.7925, rx: 650, rz: 600 },   // the Heijō palace site, open fields in 1986
  ],
  grass: [{ lat: 34.6905, lon: 135.8512, rx: 640, rz: 360 }],   // Wakakusa-yama's lawns, from its foot to the summit
  autumn: .4, light: 240, haze: { away: '#8478a6', toward: '#d99a7c', metres: 9000 },
  // The Kasuga hills over Sanjō-dōri and Sarusawa-ike, and the Ikoma ridge beyond the basin, as violet masses darker
  // than the sky (the true-light repaints: Sarusawa's mountain #714879 under a sky of #d1727e).
  ridges: { away: '#4a3468', toward: '#5a3450', metres: 1800 },
};
const NARA: StreetScene = {
  style: 3, terrain: 'slope',
  districts: [
    { right: 'town', left: 'town' }, { right: 'nikko', left: 'town' }, { right: 'pond', left: 'temple' },
    { right: 'nikko', left: 'temple' }, { right: 'park', left: 'temple' }, { right: 'park', left: 'government' },
    { right: 'pond', left: 'town' }, { right: 'forest', left: 'town' }, forest,
    forest, forest, { right: 'park', left: 'forest' },
  ],
  crossings: [],
  landmarks: [
    // The 1984–86 aerial places the hall near p71, 48 m south. Reserve the whole
    // east forecourt to the station-front road, including its planted island.
    { p: 93, side: -1, kind: 'nara-station', clearance: 3.2, length: 88, depth: 124, gableToRoad: true },
    { p: 780, side: 1, kind: 'zeitaku-mame', clearance: 1.7, length: 13.7, depth: 12.3 },
    { p: 885, side: 1, kind: 'nanto-bank', clearance: 3.8, length: 25, depth: 22 },
    // Kōfuku-ji's three-storey pagoda in the wood along the north side of Sanjō-dōri, and the Uneme shrine at the
    // pond's corner across the road (GSI aerial, 1984-86).
    { p: 1007, side: 1, kind: 'sanjunoto', clearance: 1.9, length: 78, depth: 45, replaces: true },
    { p: 1036.5, side: -1, kind: 'uneme-shrine', clearance: 1.9, length: 16, depth: 16, replaces: true },
    { p: 1221, side: 1, kind: 'pagoda-kofukuji', clearance: 40, length: 20, depth: 20 },
    // Kikusui-rō (1891 and 1901) at the corner before the torii, its gate on Sanjō-dōri (cultural register).
    { p: 1402, side: -1, kind: 'kikusuiro', clearance: 2.2, length: 70, depth: 46, replaces: true },
    { p: 1448, side: -1, kind: 'kasuga-torii', clearance: 11, length: 11, depth: 3 },
    // The National Museum's 1894 hall across the park, and the Prefectural Office behind the open car park (a bus
    // terminal since 2019), with Noborioji-dōri along its south side.
    { p: 1615, side: -1, kind: 'nara-museum', clearance: 154, length: 60, depth: 40 },
    // South of it the bronze hall, and beyond the trees the new hall of 1972.
    { p: 1572, side: -1, kind: 'nara-bronze-hall', clearance: 160.8, length: 30, depth: 29 },
    { p: 1542.5, side: -1, kind: 'nara-new-hall', clearance: 253.7, length: 43, depth: 66 },
    { p: 1768, side: 1, kind: 'nara-prefecture', clearance: 3.2, length: 120, depth: 238, approach: 8 },
    { p: 2433, side: -1, kind: 'daibutsuden', clearance: 270, length: 62, depth: 56 },
    // The 1984–86 GSI aerial shows two groups of buildings off the loop, then
    // forest. The inn sites project 81 and 48 m left of the compiled centreline.
    { p: 4135, side: 1, kind: 'heijo-inn', clearance: 69, length: 38, depth: 18 },
    { p: 4220, side: 1, kind: 'mikasa-inn', clearance: 45, length: 46, depth: 24 },
    // The rest house at Jikkoku-dai inside the bend, and its car park.
    { p: 5295, side: 1, kind: 'jikkokudai', clearance: 5.5, length: 22, depth: 27 },
    { p: 5327, side: 1, kind: 'jikkokudai-yard', clearance: .6, length: 22, depth: 19, approach: 13.6 },
  ],
  // Fallen maple leaves under the maples (`trees`: sectors 1-11, Sarusawa-ike to the summit).
  // 1986: Sanjō-dōri crossed the JNR Kansai Main Line and Sakurai Line at grade beside the station (until 2008).
  street: { footbridges: [], guides: [{ p: 520, sign: guideIndex('奈良公園') }, { p: 1560, sign: guideIndex('東大寺') }], litter: [[1310, 6225]],
    airship: { p: 1150, forward: 354, left: 31, height: 117 },
    // Preserve the original procedural row starts east of the station-front
    // crossing. Sub-metre digits seed the lot draws and are not surveyed data.
    buildings: [{ from: 155, to: 1045, character: 'sanjo', rowStarts: {
      left: [161.539197, 155.182183, 158.858267], right: [164.456182, 162.826832, 183.596794],
    } }, { from: 1705, to: 1828, character: 'civic' },
      // The street beyond the Prefectural Office keeps the plots it had before the office took its site.
      { from: 1828, to: 1920, character: 'civic', rowStarts: { left: [1861.149926, 1849.13767, 1860.755862, 1857.9], right: [] } },
      { from: 1920, to: 3180, character: 'hillside' }],
    arches: [{ p: 60, kind: 'level-crossing', tracks: 3, gauge: 1.067, reach: [98, 55], skew: NARA_TRACK_SKEW },
      { p: 3155, kind: 'toll-canopy' }],
    afternoonLeaves: { gold: .2, drifts: 12 },
    // The driveway's climb through the Kasuga hill forest, cedars among its old broadleaves.
    cedars: [[2785, 5580]], autumn: true },
  // From the summit the city lies below: the Great Buddha Hall and Kōfuku-ji's pagoda, the Ikoma ridge beyond.
  distant: [farLand(NARA_LAND), sky(NARA_ORIGIN, 34.6781, 135.6786, 80, mountain(560, 9000, 1.01, '#4a5468', '#e8e6ee')),
    sky(NARA_ORIGIN, 34.68899, 135.83987, 100, (b, random) => buildLandmark(b, 'daibutsuden', random), 520),
    sky(NARA_ORIGIN, 34.68248, 135.83223, 90, (b, random) => buildLandmark(b, 'pagoda-kofukuji', random), 450),
    // Farther out over the basin: Yakushi-ji's two pagodas (the west one rebuilt in 1981), Nara Dreamland's
    // castle on the Sahoyama hills (1961–2006), and the broadcast towers along the Ikoma ridge.
    sky(NARA_ORIGIN, 34.6686, 135.7849, 63, (b, random) => buildLandmark(b, 'pagoda-yakushiji', random)),
    sky(NARA_ORIGIN, 34.6686, 135.784, 64, (b, random) => buildLandmark(b, 'pagoda-yakushiji-west', random)),
    sky(NARA_ORIGIN, 34.699444, 135.8225, 117, (b, random) => buildLandmark(b, 'dreamland-castle', random)),
    sky(NARA_ORIGIN, 34.6781, 135.6786, 621, (b, random) => buildLandmark(b, 'ikoma-towers', random))],
  tokyoSkyline: false, snow: 0,
  // From the Kasuga approach up: along Sanjō-dōri and Sarusawa-ike the view stays open to Kōfuku-ji's pagoda over the
  // temple wall and to the pond, as the cutscene and its repaint show them (roadside crowns hid the pagoda).
  trees: { kind: 'momiji', sectors: [3, 4, 5, 6, 7, 8, 9, 10, 11], bothSides: true },
  signs: 'nara',
  // Deer roam from Sanjō-dōri by Kōfuku-ji through the park to Tōdai-ji, a few in the hill forest, and graze the summit lawns.
  locals: [{ kind: 'deer', sectors: [1], density: .05 }, { kind: 'deer', sectors: [2, 3, 4, 5, 6], density: .15 }, { kind: 'deer', sectors: [7], density: .08 },
    { kind: 'deer', sectors: [8, 9, 10], density: .03 }, { kind: 'deer', sectors: [11], density: .12 }],
  mood: { night: 'mountain', stars: .5, damp: .12, lamp: '#ffb468', daylight: [.96, .93, .9, .9, .93, .97], sun: 240,
    // November 1: a basin rimmed by low hills (the Ikoma range stands some 2 degrees high from the park), where the
    // mountain night's ridges (2.6, Hakone's pass) stood a tall tan mountain behind Nara Park's maples.
    // Mauve-violet, as the far land's own ridges and the true-light repaint's hills beyond the pond; the sky's low
    // gradient painted them tan (finish pass, November 11).
    ridgeHeight: 1.6, ridges: '#5e4470' },
};

const DELIVERY: StreetScene = {
  style: 3, districts: [{ right: 'harbour', left: 'residential' }, { right: 'town', left: 'residential' },
    { right: 'harbour', left: 'quay' }, { right: 'quay', left: 'harbour' }],
  crossings: [], landmarks: [], street: { raceCrowds: false, footbridges: [820], guides: [], markers: [{ p: 962, side: 1, text: 'パン積込' }, { p: 2662, side: 1, text: '外ふ頭受付' }, { p: 4760, side: 1, text: '港配達所' }], arches: [{ p: 2010, kind: 'rail-girder', span: 16 }] },
  distant: [], tokyoSkyline: false, snow: 0,
  mood: { night: 'harbor', stars: .1, damp: .14, lamp: '#efbd83', daylight: [.8, .92] },
};
const SCENES: Readonly<Record<string, StreetScene>> = { 'yokohama-delivery-1986': DELIVERY, 'tokyo-1986': TOKYO, 'irohazaka-1986': IROHAZAKA, 'aizu-wakamatsu-1986': AIZU, 'kyoto-1986': KYOTO, 'nara-1986': NARA };

// Keep the same quays, groves and roads in the campaign. The autumn litter, snowline
// and orange forest canopy belong to the standalone routes.
const SUMMER_SCENES: Readonly<Record<string, StreetScene>> = Object.fromEntries(Object.entries(SCENES).map(([id, scene]) => [
  id, { ...scene, landmarks: scene === KYOTO
    ? scene.landmarks.map(site => site.kind === 'minamiza' ? { ...site, kind: 'minamiza-summer' as const } : site)
    : scene.landmarks,
    street: scene.street && { ...scene.street, litter: undefined, autumn: false, afternoonLeaves: undefined },
    distant: scene.distant.map(item => item.land ? farLand({ ...item.land, autumn: 0, relief: item.land.relief && {} }) : item) },
]));

// Align Yasaka's steps with the end of the view down Shijō, and bring the maples and
// the leaf drifts into Gion. These are art placements only. The bend is unchanged.
const gion = (scene: StreetScene): StreetScene => ({
  ...scene,
  // Marutamachi passes the south bank of the Gyoen as far as Karasuma. The
  // remaining blocks to Horikawa are a mix of offices and low residential streets.
  overrides: [...(scene.overrides ?? []),
    // Past the Chion-in approach the temple-town shops face Higashiōji.
    { from: 3760, to: 4164, side: -1, district: 'nikko' },
    { from: 8732, to: 8940, side: -1, district: 'office' },
    { from: 8940, to: 9156, side: -1, district: 'town' },
    { from: 9156, to: 9344, side: -1, district: 'office' },
    { from: 11700, to: 11936, side: -1, district: 'nikko' },
    { from: 12516, to: 12692, side: -1, district: 'nikko' }],
  // Nishi's two gates belong to its garden wall. Bring the halls forward
  // so the roofs can be seen through the trees from the carriageway.
  landmarks: [
    ...scene.landmarks.map(site => {
      if (site.kind === 'yasaka-gate') return { ...site, p: 3541, clearance: 11 };
      if (site.kind === 'nandaimon') return { ...site, p: NISHI.gate, kind: 'nishi-goei-gate' as const, clearance: 9, depth: 16 };
      if (site.kind === 'nishi-goeido') return { ...site, p: NISHI.gate, clearance: 43 };
      return site;
    }),
    // Hanamikōji's mouth and the teahouse on its far corner, one site.
    { p: 3351, side: -1, kind: 'ichiriki', clearance: 3.4, length: 28, depth: 34, approach: 6, approachOffset: (HANAMIKOJI.from + HANAMIKOJI.to) / 2 },
    { p: 3073, side: 1, kind: scene.street?.autumn ? 'kikusui' : 'kikusui-summer', clearance: 3.65, length: 21, depth: 21.5 },
    // Smaller plots by the western bridgehead. Their river walls face
    // down Marutamachi, in full view before the turn towards the Gyoen.
    { p: 7597, side: 1, kind: 'kamo-cafe', clearance: 4, length: 28, depth: 20 },
    { p: 7599, side: -1, kind: scene.street?.autumn ? 'kamo-inn' : 'kamo-inn-summer', clearance: 4.1, length: 32, depth: 21 },
    { p: NISHI.amida, side: -1, kind: 'nishi-amida-gate', clearance: 9, length: 24, depth: 14 },
    { p: NISHI.amida, side: -1, kind: 'honganji-amidado', clearance: 47, length: 56, depth: 51 },
  ],
  street: scene.street && {
    ...scene.street,
    // Restart the rows at their existing lot seeds beyond the bridge.
    buildings: scene.street.buildings?.map(run => run.character === 'gion'
      ? { ...run, rowStarts: { left: [3163.739953,3168.299525], right: [] } } : run),
    litter: scene.street.autumn ? [[3160, 3510], ...(scene.street.litter ?? [])] : undefined,
    // Three blocks of glass over lit retail bays opposite the Horikawa temple wall.
    realBlocks: [
      { from: 12240, to: 12283, side: 1, typology: 'office', style: 'glass-boutique', storeys: 5, depth: 11 },
      { from: 12308, to: 12343, side: 1, typology: 'office', style: 'glass-shops', storeys: 5, depth: 11 },
      { from: 12366, to: 12402, side: 1, typology: 'office', style: 'glass-shops', storeys: 4, depth: 10 },
    ],
    // Keep the two-storey machiya rows. Only purpose-built inns get the extra floors.
    realRise: ([-1, 1] as const).map(side => ({
      row: 1, side, from: 3160, to: 3505, typologies: ['ryokan'], share: .83, storeys: [3, 4],
    })),
  },
});
const GION = gion(KYOTO), GION_SUMMER = gion(SUMMER_SCENES['kyoto-1986']!);

// East of Jōkō-ji the back street returns to two-storey houses and
// workshops before the wooded temple precincts on the hillside.
const castleTown = (scene: StreetScene): StreetScene => ({
  ...scene, overrides: [...(scene.overrides ?? []), { from: 5312, to: 5780, side: -1, district: 'town' }],
});
const WAKAMATSU = castleTown(AIZU), WAKAMATSU_SUMMER = castleTown(SUMMER_SCENES['aizu-wakamatsu-1986']!);

/** The scene for a street route, if it has one. */
export function streetScene(id: string, storySummer = false, real = false): StreetScene | undefined {
  if (real && id === 'aizu-wakamatsu-1986') return storySummer ? WAKAMATSU_SUMMER : WAKAMATSU;
  if (real && id === 'kyoto-1986') return storySummer ? GION_SUMMER : GION;
  return (storySummer ? SUMMER_SCENES : SCENES)[id];
}

/** Metres west (x) and north (z) of `origin` for a real place, as the skyline places Tokyo's towers. */
export function realBearing(origin: { readonly lat: number; readonly lon: number }, lat: number, lon: number): { x: number; z: number } {
  const east = 111320 * Math.cos(origin.lat * Math.PI / 180);
  return { x: -(lon - origin.lon) * east, z: (lat - origin.lat) * 110574 };
}
