import * as THREE from 'three';
import { ManagedTextureLoader } from '../asset-texture-loader';
import { hashInts, poseAt, seeded, type PeriodApproach, type PeriodCityLayout, type PeriodDistrict, type PeriodLocals, type PeriodSide } from './layout';
import { cityNight } from './materials';
import { isRealPicture } from '../graphics';
import { realLight } from '../real/light-state';
import { realCity } from '../real/city';
import type { KerbBed } from '../real/nature-trees';
import { approachAt } from './fixtures';
import { RIVER_DECKS } from './river-decks';
import { KASUGA_BEND } from './kasuga-hollow';
import { streetCrossings } from './street';
import { PavementCrowd, pedestrianHeight } from '../real/pavement-crowd';
import { KIMONO_BOLTS, kimonoHeight } from './rainwear';
import type { SikaHerd } from './shika';
import { fitFootsteps } from './footsteps';
import { wardrobeDye, StreetWalkers } from './walkers';
import type { PassingCar } from './pedestrian-wind';
import { PavementPassing } from './passing';
import { galleryGuests } from './tsutsuji';
import { SPRITE_BASELINE, SPRITE_CELL, SPRITE_COLUMNS, SPRITE_LADDER1_ROW_COUNT, SPRITE_LADDER_ROWS, SPRITE_LADDER_UNITS, SPRITE_LAYOUT, SPRITE_PIXELS_PER_METRE, SPRITE_ROWS, SPRITE_STANCE, ladderRow, spriteLadderLayout, spriteRow,
  type SpriteLadderLayout } from './street-sprites';

/**
 * People on the 1986 streets as pixel-art sprites (street-sprites.ts):
 * salarymen, office ladies, police officers (some signalling traffic at the
 * crossings), schoolgirls and sukeban, gakuran schoolboys, bosozoku gangs
 * lounging by their bikes, SORA's crew and fans (cheering with SORA's flag at
 * the start), shoppers, obaachan, yukata strollers in the onsen town, school
 * trips in Nikko, dock workers on the quay, cyclists on mamachari and stray
 * cats; and each route's locals: maiko in Gion, deer in Nara Park, monkeys on
 * the Irohazaka guard rails. Each sprite turns to the camera and shows its front, back or side
 * (mirrored for the other side) for the way it faces, walking, cheering and
 * pedalling on the render clock, with a soft shadow at its feet.
 * Presentation only: deterministic per course position and the clock.
 */
const CAPACITY = 640;
/** Spacing of the candidate spots along each side, and how far around the player they live. */
const STATION = 6, BEHIND = 40, AHEAD = 230;
/** One cyclist per this many metres of each pavement, riding either way. */
const RIDE = 55;
const RIDER_BASE_SPEED = 3.4, RIDER_SPEED_RANGE = 1.8;
/** The pavement (infrastructure.ts): its top from 0.31 m to 1.6 m beyond the road edge, the guard rail at 0.6 m. */
const PAVEMENT = { top: .18, edge: 1.67, ground: -.08 } as const;
/** Fans gather this far either side of the start line. */
const START_CROWD = 130;
/**
 * Round 27 (CITY, the owner's decision): the real picture's pavements hold what a rainy 1986 evening would, never empty.
 * The share of each district's people who stay out at night: Kanda's shopping street a handful under umbrellas where the
 * other pictures crowd it shoulder to shoulder, the quieter streets more of their own thinner crowds. By day more of them
 * (realCrowdShare), fewer in the rain; cats, deer, monkeys and the start's fans stay.
 */
export const REAL_CROWD_SHARE: Readonly<Partial<Record<PeriodDistrict, number>>> = { kanda: .3, town: .45, onsen: .42, nikko: .48, residential: .45,
  office: .36, government: .5, harbour: .5, 'freight-yard': .8, moat: .6, park: .6, shrine: .6, temple: .6, pond: .6 };
/** The share of a district's people out (REAL_CROWD_SHARE) at LIGHT's `night` (0 day, 1 night) in `rain` (0-1), times `scale`. */
export function realCrowdShare(district: PeriodDistrict, night: number, rain: number, scale = 1): number {
  const base = REAL_CROWD_SHARE[district] ?? .6, day = 1 - Math.min(1, Math.max(0, night));
  return Math.min(1, Math.max(0, base * (1 + .8 * day) * (1 - .3 * Math.min(1, Math.max(0, rain))) * scale));
}
/** Sprite rows never thinned: the animals and the gangs' parked bikes. */
const UNTHINNED: ReadonlySet<number> = new Set(SPRITE_LADDER_ROWS.flatMap((row, i) => /^(calico|orange-tabby|black-cat|monkey|deer|bike-)/.test(row.name) ? [i] : []));
/**
 * The figures of a station the real picture keeps (realCrowdShare): people who walk or stand together (friends side by
 * side, a knot before a shop: next in the list, within a metre along the pavement) stay or go together, by a hash of the
 * station, side and group, so the same people stay at every visit.
 */
export function thinCrowd<T extends { p: number; side: PeriodSide; row: number }>(list: readonly T[], k: number, share: (side: PeriodSide) => number): T[] {
  const kept: T[] = [];
  let group = 0, keep = true, last: T | null = null;
  for (const figure of list) {
    if (UNTHINNED.has(figure.row)) { kept.push(figure); continue; }
    if (!last || last.side !== figure.side || Math.abs(figure.p - last.p) > 1) {
      group++;
      // (hashInts' low bits follow its last values: mixed once more, as shop-tiles.ts spreads its bays.)
      let hash = hashInts(2702, k, figure.side, group);
      hash ^= hash >>> 16; hash = Math.imul(hash, 0x7feb352d); hash ^= hash >>> 15; hash = Math.imul(hash, 0x846ca68b); hash = (hash ^ hash >>> 16) >>> 0;
      keep = hash / 4294967296 < share(figure.side);
    }
    last = figure;
    if (keep) kept.push(figure);
  }
  return kept;
}
/** A sprite cell's height in the world. */
const CELL_HEIGHT = SPRITE_CELL.height / SPRITE_PIXELS_PER_METRE;
const SOLE = (SPRITE_CELL.height - SPRITE_BASELINE - 1) / SPRITE_CELL.height;
/** The flag and wrist occupy the top 32 texels, above the spectator's head. */
const WRIST = 1 - 32 / SPRITE_CELL.height;

/**
 * How the crowd is drawn and cast (round 21). Every field at 0 gives the round-20 picture: the shipped atlas sampled
 * trilinearly, one camera-facing normal, the shipped rows and crowds.
 */
export interface PeopleLook {
  /** 1: draw from the size ladder, one texel of the level nearest the figure's size to each art cell (needs the ladder image). */
  crisp: number;
  /** Ladder levels toward the finer (+) or coarser (-) level than the nearest. */
  levelBias: number;
  /** 1: set each figure's foot on the art grid, so its texels keep to the same cells while it stands still on screen. */
  snap: number;
  /** 0-1: bend the shading normal across a figure (up to about 32 degrees) so a lamp or shop lights its near side; needs `crisp`. */
  shape: number;
  /** 0-1: ink the silhouette's rim in the figure's own darkened colour, where no light catches it. */
  ink: number;
  /** Direct light (irradiance, after the cap) at which a rim texel starts to turn from ink to a lit rim (0: never). */
  rim: number;
  /** The night's ceiling on a figure's direct light (irradiance; it rolls off toward it; 0: none), so a shop front cannot bleach a face. */
  cap: number;
  /** The night's lift of a figure's own colour, toward violet with `crisp` (the round-20 picture has an even 0.1). */
  lift: number;
  /** 1: repainted rows stand in for their shipped rows (needs `crisp`: only the ladder holds them). */
  painted: number;
  /**
   * 1: round 21's crowd (cast anew: more umbrellas on wet nights, standing figures too; shoppers; fuller shopping streets).
   * 2: round 22's: the shipped crowd in its places, in street clothes where it was cast as fans or crew, each under an
   * umbrella of their own that opens at its own wetness, joined by more passers-by on the shopping streets.
   */
  crowd: number;
  /**
   * Which ladder `crisp` draws from. 1: round 21's single image (7344 texels tall: not drawn where textures stop at 4096).
   * 2: round 22's two images within 4096 a side, its commonest walkers repainted in neutral light.
   */
  ladder: number;
  /**
   * 1: suits come in five cloths (round 22): a salaryman or office lady wears navy, charcoal, brown, grey or moss, drawn
   * from the one sheet by recolouring its blue cloth; side by side, and from one station to the next, never the same.
   */
  tint: number;
  /**
   * After dark, the warm light of the shop fronts on the side of a figure that faces them (round 22; 0 off): a share
   * of the figure's own colour in amber on that half, more on its rim, by how many lit fronts its street has.
   */
  shopRim: number;
  /**
   * Umbrella canopies (round 22 review; 0 as merged). 1: a suit's cloth is not dyed onto its umbrella, and a clear
   * vinyl canopy shows the night through it: its panels dimmed, its ribs a little, under a light rim that is not inked
   * (lit by the shop fronts it was a cream blob over the faces beside it).
   */
  canopy: number;
}
export const PEOPLE_LOOK_OFF: PeopleLook = { crisp: 0, levelBias: 0, snap: 0, shape: 0, ink: 0, rim: 0, cap: 0, lift: .1, painted: 0, crowd: 0, ladder: 1, tint: 0, shopRim: 0, canopy: 0 };
/** Round 21's look: the round-22 picture's "before". */
export const PEOPLE_LOOK_R21: PeopleLook = { crisp: 1, levelBias: 0, snap: 1, shape: .8, ink: .7, rim: .45, cap: 2, lift: .3, painted: 1, crowd: 1, ladder: 1, tint: 0, shopRim: 0, canopy: 0 };
export const PEOPLE_LOOK: PeopleLook = { ...PEOPLE_LOOK_R21, snap: 0, crowd: 2, ladder: 2, tint: 1, shopRim: 1, canopy: 1 };
/**
 * Round 26 review (critique 3's B3), the real picture only: the share of the night's lift (PeopleLook.lift: a figure's
 * own colour, toward violet, added whatever light reaches it) its figures keep. Whole, the nearest umbrellas at
 * tokyo:0:0.95 glowed as sprites before the eye reached the car; at a third the street's own light and the shop fronts'
 * rim pick them out of the night, and a figure before a dark doorway keeps its silhouette.
 */
export const REAL_PEOPLE_NIGHT_LIFT = 1 / 3;
/** Repainted rows (ladder only) and the shipped rows they stand in for. */
const PAINTED: Readonly<Record<string, string>> = { obaachan: 'obaachan-painted' };

type Cast = readonly (readonly [string, number])[];
interface Crowd { readonly density: number; readonly cast: Cast; readonly cats: number; readonly gangs?: boolean }
/** Who walks each district, how thickly, and how many cats. Kanda's 1980s shopping streets are busiest. */
const CROWDS: Partial<Record<PeriodDistrict, Crowd>> = {
  kanda: { density: .92, cats: .05, gangs: true, cast: [['salaryman', 10], ['trench', 4], ['office-lady', 7], ['schoolgirl', 6], ['sukeban', 1],
    ['schoolboy', 5], ['youth', 4], ['denim', 4], ['housewife', 4], ['obaachan', 2], ['old-man', 2], ['crew', 1], ['fan', 2], ['drunk', 1], ['police', 1]] },
  residential: { density: .4, cats: .14, gangs: true, cast: [['housewife', 6], ['obaachan', 5], ['old-man', 4], ['schoolgirl', 3], ['schoolboy', 3],
    ['salaryman', 3], ['youth', 2], ['denim', 2], ['sukeban', 1], ['drunk', 1]] },
  office: { density: .45, cats: .01, cast: [['salaryman', 12], ['trench', 6], ['office-lady', 8], ['police', 1], ['old-man', 1]] },
  government: { density: .18, cats: 0, cast: [['salaryman', 8], ['trench', 4], ['office-lady', 3], ['police', 3]] },
  onsen: { density: .6, cats: .1, cast: [['yukata-woman', 6], ['yukata-man', 6], ['tourist', 4], ['obaachan', 2], ['old-man', 2], ['housewife', 1]] },
  nikko: { density: .5, cats: .08, cast: [['tourist', 6], ['schoolgirl', 4], ['schoolboy', 4], ['obaachan', 2], ['old-man', 2], ['yukata-woman', 1]] },
  town: { density: .45, cats: .1, cast: [['salaryman', 4], ['obaachan', 4], ['schoolgirl', 4], ['schoolboy', 4], ['old-man', 3], ['office-lady', 2], ['tourist', 2]] },
  'freight-yard': { density: .09, cats: .04, cast: [['dock', 9], ['salaryman', 1]] },
  harbour: { density: .16, cats: .08, gangs: true, cast: [['dock', 8], ['salaryman', 2], ['denim', 2], ['youth', 1]] },
  moat: { density: .16, cats: .02, cast: [['salaryman', 3], ['office-lady', 2], ['youth', 2], ['denim', 2], ['old-man', 2], ['tourist', 1]] },
  park: { density: .14, cats: .06, cast: [['old-man', 3], ['obaachan', 2], ['housewife', 2], ['youth', 2], ['schoolgirl', 1], ['denim', 1]] },
  shrine: { density: .2, cats: .12, cast: [['tourist', 3], ['obaachan', 3], ['old-man', 2], ['schoolgirl', 1], ['yukata-woman', 1]] },
  temple: { density: .18, cats: .14, cast: [['tourist', 3], ['obaachan', 3], ['old-man', 2], ['schoolgirl', 2]] },
  pond: { density: .12, cats: .1, cast: [['tourist', 3], ['obaachan', 2], ['old-man', 2]] },
};
const FANS: Cast = [['fan', 5], ['crew', 3], ['youth', 2], ['denim', 2], ['schoolgirl', 2], ['schoolboy', 1]];
const SPECTATORS = ['crew', 'schoolgirl', 'tourist', 'denim', 'schoolboy', 'housewife', 'youth'] as const;
// People who have stepped out of a nearby inn to watch. Use the same local
// wardrobe as the promenade, including its own rainy-day rows.
const INN_GUESTS: Cast = [['yukata-woman', 4], ['yukata-man', 3], ['trench', 2], ['salaryman', 2], ['obaachan', 1]];
/** Friends who walk together. */
const COMPANIONS: Readonly<Record<string, readonly string[]>> = {
  schoolgirl: ['schoolgirl', 'schoolgirl', 'sukeban'], schoolboy: ['schoolboy', 'schoolgirl'], youth: ['denim', 'youth'], denim: ['youth'],
  'yukata-woman': ['yukata-man', 'yukata-woman'], tourist: ['tourist', 'obaachan', 'old-man'], 'office-lady': ['office-lady', 'salaryman'],
  salaryman: ['salaryman', 'trench', 'office-lady'], maiko: ['maiko'], shopper: ['shopper', 'office-lady', 'housewife'],
};
const CATS = ['calico', 'orange-tabby', 'black-cat'] as const;
/** Walkers who open an umbrella when the road is wet, and how wet (0-1) it must be. */
const UMBRELLAS: Readonly<Record<string, string>> = { salaryman: 'umbrella-salaryman', trench: 'umbrella-salaryman', 'office-lady': 'umbrella-woman',
  housewife: 'umbrella-woman', maiko: 'umbrella-maiko' };
const UMBRELLA_WETNESS = .7;
/** The round-21 crowd's umbrellas (ladder rows): everyone keeps their own clothes under one, and schoolchildren, youths and the old open theirs too. */
const UMBRELLAS_R21: Readonly<Record<string, string>> = { ...UMBRELLAS, trench: 'umbrella-trench', 'office-lady': 'umbrella-office-lady',
  housewife: 'umbrella-housewife', shopper: 'umbrella-woman', schoolgirl: 'umbrella-schoolgirl', schoolboy: 'umbrella-schoolboy', youth: 'umbrella-youth',
  denim: 'umbrella-denim', obaachan: 'umbrella-obaachan', 'old-man': 'umbrella-old-man' };
/** Round 22's umbrellas: the onsen town's yukata strollers take the inn's paper umbrellas too (rows of the round-22 ladder only). */
const UMBRELLAS_R22: Readonly<Record<string, string>> = { ...UMBRELLAS_R21, 'yukata-woman': 'umbrella-yukata-woman', 'yukata-man': 'umbrella-yukata-man' };
/**
 * Shopping streets. Round 21 (`crowd` 1): shoppers among the walkers (`shoppers`, their share) and `fuller` pavements.
 * Round 22 (`crowd` 2): the shipped crowd keeps its places and `busy` x the district's density more walkers join it at
 * each 6 m station and side, a fifth to a tenth of them shoppers, with pairs stopped before the shop fronts.
 */
const SHOPPING: Partial<Record<PeriodDistrict, { readonly shoppers: number; readonly fuller: number; readonly busy: number; readonly bags: number }>> = {
  kanda: { shoppers: .09, fuller: .8, busy: .8, bags: .2 }, town: { shoppers: .06, fuller: .6, busy: 1.2, bags: .15 },
  onsen: { shoppers: .03, fuller: .6, busy: .7, bags: .06 }, nikko: { shoppers: .03, fuller: .5, busy: 1.1, bags: .1 },
  residential: { shoppers: .04, fuller: .15, busy: .15, bags: .1 }, office: { shoppers: 0, fuller: .2, busy: .2, bags: 0 },
};
/**
 * Round 22: SORA's fans and crew belong at the start line and the kerb (cheering at the crossings); a walker cast as
 * one on an ordinary pavement wears street clothes. No draw is spent on it, so everyone keeps their place.
 */
const STREET_CLOTHES: Readonly<Record<string, string>> = { fan: 'youth', crew: 'denim' };
/** Those who join a shopping street in round 22 are ordinary passers-by. */
const NOT_JOINING: ReadonlySet<string> = new Set(['fan', 'crew', 'drunk', 'police']);
/** Round 22's suits: the rows whose blue cloth the shader recolours (their umbrella rows with them). */
const SUITED: readonly string[] = ['salaryman', 'office-lady'];
/** Navy (as drawn), charcoal, brown, grey and moss. */
const CLOTHS = 5;
/** How much of the shop fronts' warm light a district's pavements take after dark (0-3: none to a street of lit fronts). */
const SHOP_GLOW: Partial<Record<PeriodDistrict, number>> = { kanda: 3, town: 3, onsen: 3, nikko: 2, residential: 1, office: 1, harbour: 1 };
/**
 * An umbrella row's canopy, for PeopleLook.canopy: 1 opaque cloth; 2 and 3 clear vinyl, whose canopy ends 27% or 31% of
 * the way down the cell (the tall-haired office worker's sits lower). Anything else in the atlas: 0.
 */
const CLEAR_VINYL: Readonly<Record<string, number>> = { 'umbrella-youth': 2, 'umbrella-denim': 2, 'umbrella-schoolboy': 2, 'umbrella-woman': 3 };
const CANOPIES: readonly number[] = SPRITE_LADDER_ROWS.map(row => row.name.startsWith('umbrella-') ? CLEAR_VINYL[row.name] ?? 1 : 0);
/** Round 22: umbrellas open one by one as the road wets, each at its own wetness within this range (the shipped crowd: all at UMBRELLA_WETNESS). */
const UMBRELLA_RANGE = [.45, .65] as const;
const GANG = ['bosozoku', 'bosozoku-black'] as const;
const CYCLED: ReadonlySet<PeriodDistrict> = new Set(['kanda', 'residential', 'office', 'onsen', 'nikko']);
/** Walker actions (the shader's spriteA.z): standing, walking, a drunk's sway; cats sit, walk or curl up (a monkey eats);
 * deer also graze, bow and lie down. */
const ACT = { stand: 0, walk: 1, sway: 2, sit: 0, prowl: 1, curl: 2, graze: 2, bow: 3, lie: 4 } as const;
/** The guard rail (world.ts): 0.6 m beyond the road edge, its top 0.84 m up, 0.66 m above the pavement's height there. */
const RAIL = { e: .6, lift: .66 } as const;
const GUEST_SHADOW = [.3, .23] as const;
const DEER_SHADOW = [.32, .75] as const, MONKEY_SHADOW = [.22, .2] as const;

function pick(cast: Cast, random: () => number): string {
  let total = 0; for (const [, w] of cast) total += w;
  let roll = random() * total;
  for (const [name, w] of cast) { roll -= w; if (roll < 0) return name; }
  return cast[0]![0];
}

interface Figure {
  p: number; side: PeriodSide; e: number; row: number; action: number; scale: number;
  /** Where a walker is along its pacing (0-2), and where its animation is in its cycle (0-1). */ phase: number; step: number;
  /** Walkers: +1 or -1 along the road. Everyone else: yaw from the road's heading. */
  facing: number;
  /** A walker half-turned to the companion on their right or left, measured on the outbound walk. */
  turn?: number;
  /** Walkers pace `span` metres at `speed`. */ span: number; speed: number;
  /** The same walker under an open umbrella, for wet roads (-1 none). */ wet: number;
  /** The road wetness at which the umbrella opens (UMBRELLA_WETNESS unless given). */ wetAt?: number;
  /** A suit's cloth (0 navy as drawn, then charcoal, brown, grey, moss) and the district's shop glow (0-3), for the round-22 look. */ tint?: number; glow?: number;
  /** Animation cycles per second. */ rate: number;
  /** Ground shadow: half-width and half-length in metres. */ shadow: readonly [number, number];
  /** Metres above the pavement, for a monkey on the guard rail (no shadow). */ lift?: number;
  /** A stationary animal standing on the hillside instead of the pavement. */ groundY?: number;
}
interface Rider { p: number; side: PeriodSide; e: number; dir: 1 | -1; speed: number; phase: number; row: number; scale: number }

const SCHOOLGIRL = ladderRow('schoolgirl'), SUKEBAN = ladderRow('sukeban'), SCHOOLBOY = ladderRow('schoolboy');
const KIMONOS = new Set(['yukata-woman', 'umbrella-yukata-woman'].map(ladderRow));
const sailor = (row: number) => row === SCHOOLGIRL || row === SUKEBAN;

/** Stage groups once, after the route, companions and rain gear have been picked.
 * A separate stream leaves the kerb, walking paths and neighbouring groups untouched. */
function stagePavement(list: Figure[], from: number, end: number, k: number, side: PeriodSide): void {
  const random = seeded(hashInts(198604, side, k));
  let previous: Figure | undefined;
  for (let i = from; i < end; i++) {
    const person = list[i]!;
    if (person.side !== side || SPRITE_LADDER_ROWS[person.row]!.layout !== 'walker') {
      previous = undefined;
      continue;
    }
    const friend = previous;
    previous = person;
    // A school trip may bring several classes together. Spring still sees navy serge
    // alongside pale sailor blouses. Keep the sailor collar and scarf in school colours.
    if (sailor(person.row)) person.tint = random() < .54 ? 0 : 1 + Math.floor(random() * 3);
    if (!friend) continue;
    const along = person.p - friend.p, across = side * (person.e - friend.e);
    if (person.span && person.phase === friend.phase && person.speed === friend.speed) {
      if (sailor(person.row) && sailor(friend.row)) {
        if (person.row === friend.row && random() < .48) {
          person.row = ladderRow('schoolboy');
          if (person.wet >= 0) person.wet = ladderRow('umbrella-schoolboy');
          person.tint = 0;
        } else if (!!person.tint === !!friend.tint) {
          person.tint = friend.tint ? 0 : 1 + Math.floor(random() * 3);
        }
      }
      // Side by side, sharing a pace without marching in lockstep. Turn only a
      // few degrees off the path, switching sides when the pair doubles back.
      const toward = Math.sign(across) * person.facing;
      person.step += .28 * (random() - .5);
      friend.turn = toward * (.035 + .12 * random());
      person.turn = -toward * (.035 + .12 * random());
      if (Math.abs(person.scale - friend.scale) < .028)
        person.scale = friend.scale + (friend.scale < .99 ? 1 : -1) * (.035 + .029 * random());
      // Two boys in the same black tunic read as one figure drawn twice. Send some with a girl from their
      // class, and set the rest further apart in height and out of step.
      if (person.row === SCHOOLBOY && friend.row === SCHOOLBOY) {
        if (random() < .6) {
          person.row = SCHOOLGIRL;
          if (person.wet >= 0) person.wet = ladderRow('umbrella-schoolgirl');
          person.tint = random() < .54 ? 0 : 1 + Math.floor(random() * 3);
        } else {
          person.scale = friend.scale + (friend.scale < .99 ? 1 : -1) * (.062 + .02 * random());
          person.step += .17;
        }
      }
    } else if (!person.span && !friend.span && Math.abs(along) < 3.3 && Math.abs(across) < .72) {
      // Paused in front of the glass, or waiting for the cars at the rail.
      // Keep the road in view at the kerb and leave space for flag bearers.
      const window = Math.min(person.e, friend.e) > 2;
      if (!window && random() < .48) continue;
      const toward = Math.atan2(across, along);
      const outward = (window ? side : -side) * Math.PI / 2;
      const opening = window ? .26 : .6;
      const ease = (yaw: number) => yaw + Math.atan2(Math.sin(outward - yaw), Math.cos(outward - yaw)) * (opening + .22 * (random() - .5));
      friend.facing = ease(toward);
      person.facing = ease(toward + Math.PI);
      previous = undefined;
    }
  }
  // Hand the kimonos out in turn, as the suits' cloths are: the first on a pavement never wears what the first of the
  // next seven stations does (48 m), nor what the first across the road does.
  let robes = side > 0 ? 4 : 0;
  for (let i = from; i < end; i++) {
    const person = list[i]!;
    if (!KIMONOS.has(person.row) || person.side !== side) continue;
    const drawn = pedestrianHeight(person.row) / 1.71;
    person.scale = kimonoHeight(person.scale * drawn, mod(3 * k + robes++, KIMONO_BOLTS.length)) / drawn;
  }
}

const mod = (value: number, length: number) => ((value % length) + length) % length;
const riderCache = new WeakMap<PeriodCityLayout, readonly Rider[]>();
/** The course's cyclists, each riding its pavement on from where it started (deterministic per course). */
function ridersOf(layout: PeriodCityLayout): readonly Rider[] {
  const cached = riderCache.get(layout); if (cached) return cached;
  const { course } = layout, start = course.circuit ? 0 : course.poses[0]!.p, end = course.circuit ? course.length : course.poses.at(-1)!.p;
  const list: Rider[] = [];
  for (const side of [-1, 1] as PeriodSide[]) for (let i = 0; start + i * RIDE < end; i++) {
    const random = seeded(hashInts(i, side, 4242));
    if (random() < .25) continue;
    list.push({ p: start + (i + random() * .8) * RIDE, side, e: 1.05 + random() * .3, dir: random() < .5 ? 1 : -1, speed: RIDER_BASE_SPEED + random() * RIDER_SPEED_RANGE,
      phase: random(), row: spriteRow(random() < .55 ? 'rider-housewife' : 'rider-schoolboy'), scale: .95 + random() * .08 });
  }
  riderCache.set(layout, list);
  return list;
}
function riderProgress(rider: Rider, start: number, length: number, time: number): number {
  return start + mod(rider.p - start + rider.dir * rider.speed * time, length);
}
/** Bosozoku gather at least 150 m apart, chunk-independent like the street banners. */
const gangDraw = (k: number) => seeded(hashInts(k, 77))();
function gangStation(k: number): boolean {
  const own = gangDraw(k);
  if (own >= .03) return false;
  for (let j = k - 25; j <= k + 25; j++) if (j !== k && gangDraw(j) < Math.min(.03, own)) return false;
  return true;
}

/** A cast with `name` added as `share` of it. */
function withShare(cast: Cast, name: string, share: number): Cast {
  let total = 0; for (const [, w] of cast) total += w;
  return [...cast, [name, total * share / (1 - share)]];
}

/** Nara's deer or an Irohazaka monkey troop at the 6 m station `k`, from their own random stream so the people stay as they were. */
function animals(local: PeriodLocals, district: PeriodDistrict, k: number, side: PeriodSide): Figure[] {
  const random = seeded(hashInts(k, side, local.kind === 'deer' ? 1300 : 1400));
  if (local.kind === 'maiko' || random() >= local.density) return [];
  const list: Figure[] = [], p = k * STATION, still = { phase: 0, span: 0, speed: 0, rate: 0, wet: -1 };
  if (local.kind === 'deer') {
    // A few deer grazing, lying down, bowing for crackers, standing about or ambling: on the pavement, and back
    // across the grass to the curb in the park, by the ponds and before the temple walls.
    const room = district === 'park' || district === 'pond' || district === 'temple' ? 2.2 : 1.4;
    for (let i = 0, n = 1 + Math.floor(random() * 3); i < n; i++) {
      const row = spriteRow(random() < .3 ? 'deer-stag' : 'deer'), roll = random();
      const deer = { ...still, p: p + random() * STATION, side, e: 1.1 + random() * room, row, step: random(), scale: .92 + random() * .12, shadow: DEER_SHADOW };
      list.push(roll < .3 ? { ...deer, action: ACT.walk, facing: random() < .5 ? 1 : -1, phase: random() * 2, span: 2 + random() * 5, speed: .55, rate: 1.1 }
        : { ...deer, action: roll < .58 ? ACT.graze : roll < .8 ? ACT.lie : roll < .9 ? ACT.bow : ACT.stand, facing: random() * Math.PI * 2, rate: .45 });
    }
    return list;
  }
  // A troop: some perch on the guard rail watching the traffic, the rest sit, eat or amble on the verge behind it.
  for (let i = 0, n = 2 + Math.floor(random() * 4); i < n; i++) {
    const row = spriteRow(random() < .35 ? 'monkey-mother' : 'monkey'), perch = random() < .45, roll = random();
    const monkey = { ...still, p: p + random() * STATION, side, e: perch ? RAIL.e : 1.9 + random() * .7, lift: perch ? RAIL.lift : 0, row,
      step: random(), scale: .9 + random() * .15, shadow: MONKEY_SHADOW };
    list.push(roll < .25 ? { ...monkey, action: ACT.prowl, facing: random() < .5 ? 1 : -1, phase: random() * 2, span: 2 + random() * 4, speed: .5, rate: 1.2 }
      : { ...monkey, action: roll < .7 ? ACT.sit : ACT.curl, facing: perch ? -side * Math.PI / 2 + (random() - .5) * 2 : random() * Math.PI * 2 });
  }
  return list;
}

/** A soft round shadow for the sprites' feet. */
function shadowTexture(real: boolean): THREE.DataTexture {
  const size = 32, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot((x + .5) / size * 2 - 1, (y + .5) / size * 2 - 1);
    // Concentrate the contact shade under the feet. The wider penumbra
    // still reaches the pavement on the open side of a step.
    const fade = Math.max(0, 1 - r * r);
    const alpha = real ? .58 * fade ** 3 + .42 * fade ** 12 : fade ** 1.4;
    data[(y * size + x) * 4 + 3] = Math.round(alpha * 255);
  }
  const texture = new THREE.DataTexture(data, size, size);
  if (real) texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true; texture.name = 'SORA crowd shadow';
  return texture;
}

/** Keep a single pending GPU upload, including any changes made since the last draw. */
function uploadInstances(attribute: THREE.InstancedBufferAttribute, first: number, end: number): void {
  const start = first * attribute.itemSize, limit = end * attribute.itemSize;
  const pending = attribute.updateRanges[0];
  if (pending) {
    const pastEnd = Math.max(pending.start + pending.count, limit);
    pending.start = Math.min(pending.start, start);
    pending.count = pastEnd - pending.start;
  } else attribute.addUpdateRange(start, limit - start);
  attribute.needsUpdate = true;
}

/** Round 27 (CARS, third pass): the share of a level's span (log2) over which a figure's size blends into the next level's. */
export const WHOLE_BLEND = .15;
// Keep distant silhouettes readable. Once a figure is large enough for individual
// limbs to resolve, its height should follow perspective all the way past the car.
const DISTANT_CELLS = 12, NEAR_CELLS = 24;
/**
 * A crisp figure's height in art cells (the people shader's whole-texel branch, mirrored for tests).
 * Mode 2 locks to a level. Mode 3 blends between distant levels and uses projected size up close.
 */
export function wholeFigureCells(levels: readonly number[], cells: number, bias: number, mode: number): number {
  const misses = levels.map(size => Math.abs(Math.log2(size / Math.max(cells, .001)) - bias));
  let level = 0;
  for (let k = 1; k < levels.length; k++) if (misses[k]! < misses[level]!) level = k;
  if (mode < 2.5) return levels[level]!;
  let other = -1;
  for (let k = 0; k < levels.length; k++) if (k !== level && (other < 0 || misses[k]! < misses[other]!)) other = k;
  const t = THREE.MathUtils.smoothstep(misses[other]! - misses[level]!, 0, WHOLE_BLEND);
  const distant = THREE.MathUtils.lerp(.5 * (levels[level]! + levels[other]!), levels[level]!, t);
  return THREE.MathUtils.lerp(distant, cells, THREE.MathUtils.smoothstep(cells, DISTANT_CELLS, NEAR_CELLS));
}

/** The sprite crowd for a course; `update` re-places it around the player each frame. */
export class PeriodPeople {
  readonly mesh: THREE.InstancedMesh;
  readonly shadows: THREE.InstancedMesh;
  readonly spectators: PavementCrowd | null;
  readonly walkers: StreetWalkers | null;
  herd?: SikaHerd;
  private readonly passing: PavementPassing | null;
  private readonly cellA: THREE.InstancedBufferAttribute;
  private readonly cellB: THREE.InstancedBufferAttribute;
  private readonly time = { value: 0 };
  /** The share of the look's night lift drawn (REAL_PEOPLE_NIGHT_LIFT in the real picture, the whole in the others); `configure` applies a change. */
  nightLift = isRealPicture() ? REAL_PEOPLE_NIGHT_LIFT : 1;
  /** The look, as the shader reads it: (crisp, level bias, snap, shape) and (ink, rim, cap, lift). */
  private look: PeopleLook;
  private readonly lookA = { value: new THREE.Vector4() };
  private readonly lookB = { value: new THREE.Vector4() };
  /** The shop fronts' warm side light (PeopleLook.shopRim). */
  private readonly shopRim = { value: 0 };
  /** PeopleLook.canopy, as the shader reads it. */
  private readonly canopy = { value: 0 };
  /** Scene pixels to an art cell (0: no art grid), and the render target's size. */
  private readonly art = { value: new THREE.Vector3(0, 1, 1) };
  /** The real picture's wholeTexels mode for the current draw, or zero outside that pass. */
  private readonly whole = { value: 0 };
  private readonly bufferSize = new THREE.Vector2();
  private readonly atlas: THREE.Texture;
  /** What stands in for an image the look does not draw from: the map while a ladder draws, the ladder while the atlas does (it has no image and is never uploaded). */
  private readonly empty = new THREE.Texture();
  private atlasReady: Promise<void> | null = null;
  /** The ladders by version: their image URLs and textures, where everything sits, and whether they can be drawn. */
  private readonly ladders: Record<1 | 2, { readonly urls: readonly string[]; readonly textures: THREE.Texture[]; readonly layout: SpriteLadderLayout;
    ready: Promise<void> | null; /** It failed to load, or is larger than the GPU's textures. */ failed: boolean }>;
  /** The ladder as the shader reads it: its two textures (one image twice for version 1), each level's place and blocks, the palettes' place. */
  private readonly ladderA = { value: new THREE.Texture() };
  private readonly ladderB = { value: new THREE.Texture() };
  private readonly levelPlaces = { value: SPRITE_LADDER_UNITS.map(() => new THREE.Vector4()) };
  private readonly levelBlocks = { value: SPRITE_LADDER_UNITS.map(() => new THREE.Vector3()) };
  private readonly palettePlace = { value: new THREE.Vector3() };
  private readonly material: THREE.MeshStandardMaterial;
  /** The renderer's MAX_TEXTURE_SIZE (world.ts sets it): a taller ladder would be rescaled by three.js and its palette indices lost. */
  maxTextureSize = Infinity;
  private readonly cache = new Map<number, Figure[]>();
  /** Round 27, the real picture: the hour, rain and scale the cached stations were thinned for (LIGHT's, in quarters), or null. */
  private thin: { night: number; rain: number; scale: number } | null = null;
  private layout: PeriodCityLayout | null = null;
  private balcony: ReturnType<typeof galleryGuests> = [];
  private firstStation = 0;
  private figureCount = 0;
  private beds: readonly KerbBed[] = [];
  private readonly nearbyRiders: Rider[] = [];
  private riderWindowProgress = Infinity;
  private riderWindowTime = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly axis = new THREE.Vector3(0, 1, 0);
  private readonly suited: ReadonlySet<number> = new Set(SUITED.map(ladderRow));
  private readonly paintedRows: readonly (number | undefined)[] = SPRITE_LADDER_ROWS.map(row => PAINTED[row.name] === undefined ? undefined : ladderRow(PAINTED[row.name]!));

  /**
   * `atlasUrl`: the street-people sprite atlas (public/assets/sprites/street-people.png); `ladderUrl`: round 21's size
   * ladder (public/assets/r21/people/street-people-ladder-v1.png); `ladder2Urls`: round 22's two images
   * (public/assets/r22/people/street-people-ladder-v2-a.png and -b.png, scripts/build-street-sprites-r22.ts). With a
   * ladder the round's look is on, and the atlas (or the other ladder) loads only if `configure` asks for it.
   */
  constructor(private readonly atlasUrl?: string, ladderUrl?: string, ladder2Urls?: readonly string[], supporterFlag?: THREE.Texture) {
    this.walkers = isRealPicture() ? new StreetWalkers(CAPACITY, supporterFlag) : null;
    this.passing = this.walkers ? new PavementPassing(CAPACITY) : null;
    this.look = ladder2Urls?.length ? { ...PEOPLE_LOOK } : ladderUrl ? { ...PEOPLE_LOOK, ladder: 1 } : { ...PEOPLE_LOOK_OFF, crowd: PEOPLE_LOOK.crowd };
    this.atlas = new THREE.Texture();
    this.atlas.colorSpace = THREE.SRGBColorSpace; this.atlas.magFilter = THREE.NearestFilter; this.atlas.minFilter = THREE.LinearMipmapLinearFilter;
    this.atlas.name = 'SORA street people';
    if (!ladderUrl && !ladder2Urls?.length) void this.loadAtlas();
    // One byte to a texel: the palette index, with the rim's ink bit (street-sprites.ts).
    const texture = (name: string) => {
      const ladder = new THREE.Texture();
      ladder.format = THREE.RedFormat; ladder.type = THREE.UnsignedByteType; ladder.colorSpace = THREE.NoColorSpace;
      ladder.magFilter = ladder.minFilter = THREE.NearestFilter; ladder.generateMipmaps = false; ladder.flipY = false; ladder.unpackAlignment = 1;
      ladder.name = name;
      return ladder;
    };
    this.ladders = {
      1: { urls: ladderUrl ? [ladderUrl] : [], textures: [texture('SORA street people (size ladder)')], layout: spriteLadderLayout(1), ready: null, failed: false },
      2: { urls: ladder2Urls ?? [], textures: [texture('SORA street people (size ladder 2, level 0)'), texture('SORA street people (size ladder 2, levels 1-8)')],
        layout: spriteLadderLayout(2), ready: null, failed: false },
    };
    this.syncLook();
    // A seam at the wrist lets the flag swing while the body stays planted.
    const quad = new THREE.PlaneGeometry(1, 1, 1, 2); quad.translate(0, .5, 0);
    for (const i of [2, 3]) {
      quad.getAttribute('position').setY(i, WRIST);
      quad.getAttribute('uv').setY(i, WRIST);
    }
    this.cellA = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4);
    this.cellB = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4);
    for (const attribute of [this.cellA, this.cellB]) attribute.setUsage(THREE.DynamicDrawUsage);
    quad.setAttribute('spriteA', this.cellA); quad.setAttribute('spriteB', this.cellB);
    this.spectators = this.walkers ? new PavementCrowd(CAPACITY, this.cellA, this.cellB) : null;
    if (this.walkers && this.spectators) {
      quad.setAttribute('spriteCovered', this.walkers.covered);
      quad.setAttribute('portrait', this.spectators.poses);
    }
    const material = this.material = new THREE.MeshStandardMaterial({ map: this.atlas, alphaTest: .5, roughness: 1, metalness: 0 });
    material.name = 'period-city-street-sprites';
    // The ladder reaches the shader only as uniforms: applyLadder lists its textures in material.userData.warmTextures so
    // the race's warm-up uploads them before GO (shader-warmup.ts).
    this.applyLadder(); this.releaseUnused();
    if (this.look.crisp >= .5) void this.loadLadder(this.look.ladder >= 1.5 ? 2 : 1);
    const L = SPRITE_LAYOUT, LEVELS = SPRITE_LADDER_UNITS.length;
    material.onBeforeCompile = shader => {
      shader.uniforms.spriteTime = this.time; shader.uniforms.spriteNight = cityNight;
      shader.uniforms.spriteLadderA = this.ladderA; shader.uniforms.spriteLadderB = this.ladderB;
      shader.uniforms.spriteLevels = this.levelPlaces; shader.uniforms.spriteBlocks = this.levelBlocks; shader.uniforms.spritePalette = this.palettePlace;
      shader.uniforms.spriteLook = this.lookA; shader.uniforms.spriteShade = this.lookB; shader.uniforms.spriteShop = this.shopRim; shader.uniforms.spriteCanopy = this.canopy;
      shader.uniforms.spriteArt = this.art;
      // Round 27 (CARS): the whole-texel code in the real picture's program only, so the pixel and clean pictures keep
      // their program text exactly (an inactive branch alone moved some of their pixels by a level: their compile).
      const whole = isRealPicture();
      if (whole) shader.uniforms.spriteWhole = this.whole;
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', /* glsl */ `uniform float spriteTime; uniform vec4 spriteLook; uniform vec3 spriteArt;${whole ? ' uniform float spriteWhole;' : ''}
attribute vec4 spriteA; attribute vec4 spriteB;
const float cheerStance[8] = float[8](${SPRITE_STANCE.cheer.map(x => x.toFixed(1)).join(', ')});
const float signalStance[6] = float[6](${SPRITE_STANCE.signal.map(x => x.toFixed(1)).join(', ')});
// The ladder: the frame's cell (texel origin and size) at the level chosen for the figure's size on screen; the row,
// +1 or -1 for a mirrored profile, the frame's width in cells and the figure's height in art cells; 1 for a person.
flat out vec4 vSpriteCell; flat out vec4 vSpriteInfo; flat out float vSpritePerson; flat out float vSpriteTexture; out vec2 vSpriteUv;
// The round-22 dress (spriteB.w): the suit's cloth; the shop fronts' side across the figure (-1 to 1, the viewer's right
// positive) and their glow (0-1); the row's canopy (0 none, 1 an umbrella's cloth, 2 and 3 clear vinyl).
flat out vec4 vSpriteDress;
// Each level's first cell and cell size; its rows to a block, the blocks' spacing and its texture (street-sprites.ts SpriteLadderPlace).
uniform vec4 spriteLevels[${LEVELS}]; uniform vec3 spriteBlocks[${LEVELS}];
vec4 spriteFoot = vec4(0.);
// Toward the camera across the ground, from the sprite's foot.
vec2 spriteToCamera() {
  vec3 origin = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
  vec2 d = cameraPosition.xz - origin.xz;
  return length(d) > 1e-4 ? normalize(d) : vec2(0., 1.);
}
void main() {`)
        // Lit as if facing the camera and a little skyward, so the sun and the shop lights both reach it.
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ vec2 c = spriteToCamera(); objectNormal = normalize(vec3(c.x, .35, c.y)); }')
        .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        {
          vec2 toCam = spriteToCamera(), right = vec2(toCam.y, -toCam.x), facing = vec2(sin(spriteB.x), cos(spriteB.x));
          float front = dot(facing, toCam), across = dot(facing, right);
          float view = front > .707 ? 0. : front < -.707 ? 1. : 2.;
          float t = spriteTime * spriteB.y + spriteA.w, f4 = floor(fract(t) * 4.), f2 = floor(fract(t) * 2.);
          float sheet = spriteA.y, action = spriteA.z, column = 0., wide = 1., profile = view > 1.5 ? 1. : 0.;
          float stance = 0., wave = 0.;
          if (sheet < ${L.cheer - .5}) column = action > .5 ? (view < .5 ? 1. : view < 1.5 ? 6. : 11.) + f4 : view < .5 ? 0. : view < 1.5 ? 5. : 10.;
          else if (sheet < ${L.squat - .5}) {
            // The drawings use different hands. Pick a pose once per fan, keeping
            // the same arm raised from behind. Only the flag moves with the clock.
            float pose = floor(fract(spriteA.w) * 4.);
            column = view < .5 ? pose * 2. : view < 1.5 ? (pose == 2. ? 8. : 10.) : 12.;
            wide = 2.;
            stance = cheerStance[int(column * .5)];
            float swing = sin(6.2831853 * t) * (.75 + .25 * sin(2.0943951 * t));
            wave = 10. * swing * max(0., (position.y - ${WRIST}) / (1. - ${WRIST}));
          }
          else if (sheet < ${L.signal - .5}) column = view < .5 ? 0. : view < 1.5 ? 2. : 1.;
          else if (sheet < ${L.cat - .5}) {
            column = (view < .5 ? 0. : view < 1.5 ? 4. : 8.) + f2 * 2.;
            wide = 2.;
            stance = signalStance[int(column * .5)];
          }
          else if (sheet < ${L.rider - .5}) {
            if (action > 1.5) { column = 7.; profile = 1.; }
            else column = action > .5 ? (view < .5 ? 5. : view < 1.5 ? 6. : 3. + f2) : view < .5 ? 0. : view < 1.5 ? 1. : 2.;
          }
          else if (sheet < ${L.bike - .5}) { if (view > 1.5) { column = f4 * 2.; wide = 2.; } else column = (view < .5 ? 8. : 10.) + f2; }
          else if (sheet < ${L.deer - .5}) { if (view > 1.5) { column = 0.; wide = 2.; } else column = view < .5 ? 2. : 3.; }
          else {
            // Deer graze, bow (dipping and rising again) and lie down side-on; they stand and walk from any side.
            if (action > 1.5) { column = action > 3.5 ? 10. : action > 2.5 ? 8. * f2 : 6.; wide = 2.; profile = 1.; }
            else if (view > 1.5) { column = action > .5 ? 2. + f2 * 2. : 0.; wide = 2.; }
            else column = (view < .5 ? 12. : 14.) + (action > .5 ? f2 : 0.);
          }
          // Sprites face right in profile: mirror them for those facing the viewer's left.
          float mirrored = profile > .5 && across < 0. ? 1. : 0.;
          float u = mirrored > .5 ? 1. - uv.x : uv.x;
          float height = spriteB.z, width = height * wide * ${(SPRITE_CELL.width / SPRITE_CELL.height).toFixed(4)};
          vec3 side = vec3(right.x, 0., right.y);
          float shift = (wave - stance) * (mirrored > .5 ? -1. : 1.) * height / ${SPRITE_CELL.height}.;
          transformed = side * (position.x * width + shift) + vec3(0., (position.y - ${SOLE}) * height, 0.);
          if (sheet < .5 && action > 1.5) transformed += side * sin(spriteTime * 1.9 + spriteA.w * 6.283) * .08 * position.y * height;
          vMapUv = vec2((column + u * wide) / ${SPRITE_COLUMNS}., 1. - (spriteA.x + 1. - uv.y) / ${SPRITE_ROWS.length}.);
          // The ladder level whose cell is nearest the figure's height in art cells (scene pixels without an art grid).
          vec4 foot = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.);
          spriteFoot = projectionMatrix * viewMatrix * foot;
          vec4 head = projectionMatrix * viewMatrix * (foot + vec4(0., height, 0., 0.));
          float cells = abs(head.y / head.w - spriteFoot.y / spriteFoot.w) * .5 * spriteArt.z / max(spriteArt.x, 1.);
          int level = 0; float least = 1e9;
          for (int k = 0; k < ${LEVELS}; k++) {
            float miss = abs(log2(spriteLevels[k].w / max(cells, .001)) - spriteLook.y);
            if (miss < least) { least = miss; level = k; }
          }
          vec4 at = spriteLevels[level]; vec3 blocks = spriteBlocks[level];${whole ? `
          // Blend the small, distant figures across level changes. Up close the ladder
          // chooses the artwork only, so a change of level cannot jerk the head up.
          if (spriteWhole > 1.5 && spriteLook.x > .5 && spriteArt.x > 0. && cells > 0.
              && (spriteWhole < 2.5 || cells < ${NEAR_CELLS}.)) {
            float wholeSize = at.w;
            if (spriteWhole > 2.5) {
              float other = 1e9, otherSize = at.w;
              for (int k = 0; k < ${LEVELS}; k++) {
                if (k == level) continue;
                float miss = abs(log2(spriteLevels[k].w / max(cells, .001)) - spriteLook.y);
                if (miss < other) { other = miss; otherSize = spriteLevels[k].w; }
              }
              wholeSize = mix(.5 * (at.w + otherSize), at.w, smoothstep(0., ${WHOLE_BLEND}, other - least));
              wholeSize = mix(wholeSize, cells, smoothstep(${DISTANT_CELLS}., ${NEAR_CELLS}., cells));
            }
            transformed *= wholeSize / cells;
          }` : ''}
          float block = floor((spriteA.x + .5) / blocks.x);
          vSpriteCell = vec4(at.x + block * blocks.y + column * at.z, at.y + (spriteA.x - block * blocks.x) * at.w, at.z * wide, at.w);
          vSpriteTexture = blocks.z;
          vSpriteInfo = vec4(spriteA.x, mirrored > .5 ? -1. : 1., wide, cells * ${(117 / 144).toFixed(4)});
          vSpritePerson = sheet < ${L.cat - .5} || abs(sheet - ${L.rider}.) < .5 ? 1. : 0.;
          float dress = floor(spriteB.w + .5), shops = floor(dress / 8.), turn = mod(shops, 64.) / 64. * 6.2831853;
          vSpriteDress = vec4(mod(dress, 8.), dot(vec2(cos(turn), sin(turn)), right), mod(floor(shops / 64.), 4.) / 3., floor(dress / 2048.));
          // The distant cards already carry the three colours that
          // distinguish otherwise identical cuts in the 3D wardrobe.
          if (vSpriteDress.x >= 5.) vSpriteDress.x = 0.;
          vSpriteUv = vec2(u, 1. - uv.y);
        }`)
        // The foot on the art grid: the figure's texels then fall on the same cells from frame to frame.
        .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        if (spriteLook.z > .5 && spriteArt.x > 0. && spriteFoot.w > 0.) {
          vec2 pixel = (spriteFoot.xy / spriteFoot.w * .5 + .5) * spriteArt.yz;
          gl_Position.xy += (floor(pixel / spriteArt.x + .5) * spriteArt.x - pixel) / (spriteArt.yz * .5) * gl_Position.w;
        }`);
      if (whole && this.walkers) shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'attribute float spriteCovered; attribute vec4 portrait;\nvoid main() {')
        .replace('#include <project_vertex>', 'if (spriteCovered > .5 || portrait.x >= 0.) transformed = vec3(0.);\n#include <project_vertex>');
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', /* glsl */ `uniform float spriteNight; uniform sampler2D spriteLadderA; uniform sampler2D spriteLadderB; uniform vec3 spritePalette;
uniform vec4 spriteLook; uniform vec4 spriteShade; uniform vec3 spriteArt; uniform float spriteShop; uniform float spriteCanopy;
flat in vec4 vSpriteDress;
flat in vec4 vSpriteCell; flat in vec4 vSpriteInfo; flat in float vSpritePerson; flat in float vSpriteTexture; in vec2 vSpriteUv;
// The ladder texel's byte: the row's palette index (0 clear) and the rim's ink bit.
int spriteByte(ivec2 texel) { return int((vSpriteTexture < .5 ? texelFetch(spriteLadderA, texel, 0).r : texelFetch(spriteLadderB, texel, 0).r) * 255. + .5); }
float spritePaletteByte(ivec2 texel) { return spritePalette.z < .5 ? texelFetch(spriteLadderA, texel, 0).r : texelFetch(spriteLadderB, texel, 0).r; }
float spriteClear(ivec2 local, ivec2 size, ivec2 origin) {
  return local.x < 0 || local.y < 0 || local.x >= size.x || local.y >= size.y ? 1. : float((spriteByte(origin + local) & 63) == 0);
}
vec3 spriteLinear(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
void main() {
  // Where the fragment sits across its figure (-1 to 1, the viewer's right positive), 1 on the inked rim, and which way is out of the figure there.
  float spriteAcross = 0., spriteRim = 0.; vec2 spriteOut = vec2(0.);
  // 1 on a clear vinyl canopy's texels (round 22 review): its rim is left light, not inked.
  float spriteVinyl = 0.;`)
        // A sharper mip on far sprites, so faces and clothes stay clear in the distance (refine round 4). From the ladder
        // (round 21): the one texel under the art cell's centre, for every sample of the cell, in its row's palette.
        .replace('#include <map_fragment>', /* glsl */ `if (spriteLook.x < .5) {
${THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'texture2D( map, vMapUv, -1. )')}
} else {
  vec2 at = vSpriteUv;
  if (spriteArt.x > 0.) {
    vec2 toCentre = (floor(gl_FragCoord.xy / spriteArt.x) + .5) * spriteArt.x - gl_FragCoord.xy;
    at += dFdx(vSpriteUv) * toCentre.x + dFdy(vSpriteUv) * toCentre.y;
  }
  at = clamp(at, vec2(0.), vec2(.99999));
  ivec2 size = ivec2(vSpriteCell.zw), origin = ivec2(vSpriteCell.xy), local = ivec2(at * vSpriteCell.zw);
  int byte = spriteByte(origin + local), colour = byte & 63;
  if (colour == 0) discard;
  ivec2 entry = ivec2(int(spritePalette.x) + colour * 3, int(spritePalette.y) + int(vSpriteInfo.x + .5));
  diffuseColor = vec4(diffuse * spriteLinear(vec3(spritePaletteByte(entry), spritePaletteByte(entry + ivec2(1, 0)), spritePaletteByte(entry + ivec2(2, 0)))), 1.);
  // An umbrella's canopy keeps its own colour over a dyed suit (round 22 review).
  bool canopy = spriteCanopy > .5 && vSpriteDress.w > .5 && at.y < (vSpriteDress.w > 2.5 ? .31 : vSpriteDress.w > 1.5 ? .27 : .3);
  if (vSpriteDress.x > .5 && !canopy) {
    // Another cloth from the one drawing: the suit's blue and its umbrella's (saturated blues of any lightness, not the
    // blue-black hair and lines, the lavender-white shirt or the skin) turns charcoal, brown, grey or moss.
    vec3 cloth = diffuseColor.rgb; float value = dot(cloth, vec3(.2126, .7152, .0722)), blue = cloth.b - max(cloth.r, cloth.g);
    if (blue > 0. && value > .012) {
      float tone = (value + blue * .35) * 1.25;   // a navy's lightness is mostly its blue
      vec3 dyed = vSpriteDress.x < 1.5 ? vec3(.95, .97, 1.12) : vSpriteDress.x < 2.5 ? vec3(1.55, 1., .62) : vSpriteDress.x < 3.5 ? vec3(2., 2., 2.2) : vec3(.95, 1.2, .78);
      diffuseColor.rgb = mix(cloth, tone * dyed, smoothstep(.2 * cloth.b, .6 * cloth.b, blue) * smoothstep(.012, .02, value));
    }
  }
  if (canopy && vSpriteDress.w > 1.5) {
    // Clear vinyl (its pale, cool colours; not the hair and face drawn under it) shows the night through it: the panels
    // dimmed, the light ribs a little, the rim left as drawn.
    vec3 vinyl = diffuseColor.rgb; float value = dot(vinyl, vec3(.2126, .7152, .0722)), most = max(vinyl.r, max(vinyl.g, vinyl.b));
    if (value > .1 && vinyl.b > vinyl.r * .85 && most - min(vinyl.r, min(vinyl.g, vinyl.b)) < most * .5) {
      spriteVinyl = 1.;
      if (byte < 64) diffuseColor.rgb *= value < .66 ? mix(.75, .3, spriteNight) : mix(.9, .55, spriteNight);
    }
  }
  spriteAcross = clamp((at.x - .5) * vSpriteInfo.z * 4.8, -1., 1.) * vSpriteInfo.y;
  if (byte >= 64) {
    spriteRim = 1.;
    spriteOut = vec2((spriteClear(local + ivec2(1, 0), size, origin) - spriteClear(local - ivec2(1, 0), size, origin)) * vSpriteInfo.y,
      spriteClear(local - ivec2(0, 1), size, origin) - spriteClear(local + ivec2(0, 1), size, origin));
  }
}`)
        // The shading normal bent across the figure (view space: x to the viewer's right), and turned outward on its rim,
        // so the street's own lamps and shop fronts light the near sleeve and cheek and catch the edge.
        .replace('#include <normal_fragment_begin>', /* glsl */ `#include <normal_fragment_begin>
  float spriteShape = spriteLook.x < .5 ? 0. : spriteLook.w * vSpritePerson * smoothstep(9., 26., vSpriteInfo.w);
  if (spriteShape > 0.) {
    normal = normalize(normal + vec3(spriteAcross * .62, 0., 0.) * spriteShape);
    if (spriteRim > .5 && dot(spriteOut, spriteOut) > 0.) normal = normalize(mix(normal, vec3(normalize(spriteOut), .12), .8 * spriteShape));
  }`)
        // At night the shop fronts and signs light the crowd a little.
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * spriteNight * (spriteLook.x < .5 ? vec3(.1) : spriteShade.w * vec3(.92, .86, 1.3));')
        // Ink on the rim where no light catches it (the figure's own colour, darkened toward plum), a lit rim where a
        // lamp does; and a limit on the direct light, so a shop front does not bleach a coat.
        .replace('#include <opaque_fragment>', /* glsl */ `if (spriteLook.x > .5) {
    const vec3 LUMA = vec3(.2126, .7152, .0722);
    float albedo = max(dot(diffuseColor.rgb, LUMA), .001), direct = dot(reflectedLight.directDiffuse, LUMA), lit = direct / albedo * 3.14159;
    // After dark the direct light rolls off toward the cap (by day the sun passes whole): lit sides keep their colour and their shape.
    float cap = spriteShade.z > 0. ? spriteShade.z / max(spriteNight, .05) : 0., kept = cap > 0. && lit > 0. ? cap * (1. - exp(-lit / cap)) : lit;
    if (kept < lit) outgoingLight -= reflectedLight.directDiffuse * (1. - kept / lit);
    // The shop fronts' side of the figure (round 22): its rim there is lit, not inked, and that half takes their amber.
    float shop = spriteShop * vSpriteDress.z * spriteNight * vSpritePerson, toShop = spriteAcross * vSpriteDress.y;
    float shopEdge = shop > 0. && spriteRim > .5 && spriteOut.x * vSpriteDress.y > 0. ? 1. : 0.;
    if (spriteRim > .5) {
      float catchLight = max(spriteShade.y > 0. ? smoothstep(spriteShade.y, spriteShade.y * 2.5, kept) : 0., shopEdge * min(shop * 1.5, 1.));
      float ink = spriteShade.x * vSpritePerson * smoothstep(12., 34., vSpriteInfo.w) * (1. - spriteVinyl);
      outgoingLight = mix(outgoingLight, mix(outgoingLight * vec3(.3, .24, .4), outgoingLight, catchLight), ink);
    }
    // (Less of it on pale skin, shirts and bags, which it bleached to cream.)
    if (shop > 0.) outgoingLight += diffuseColor.rgb / (1. + 1.5 * albedo) * vec3(1.9, 1.15, .55) * shop * (smoothstep(.1, .8, toShop) * .5 + shopEdge);
    // No one is a lamp: after dark a figure stays under the glow stage's emitter threshold (a white glove grew a halo).
    float top = .78 / max(spriteNight, .05), radiance = dot(outgoingLight, LUMA);
    if (spriteShade.z > 0. && radiance > top) outgoingLight *= top / radiance;
  }
#include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => isRealPicture() ? this.walkers ? 'period-city-street-sprites-v13-dyes' : 'period-city-street-sprites-v10-whole' : 'period-city-street-sprites-v10';
    this.mesh = new THREE.InstancedMesh(quad, material, CAPACITY);
    this.mesh.name = 'SORA street people (1986 sprites)';
    // The real picture draws the inhabitants as pixel-art cells with the cars (real/car-layer.ts), not in its world pass.
    this.mesh.userData.pixelInhabitant = true;
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // The size of whatever is being drawn into, for the figure's height in art cells.
    this.mesh.onBeforeRender = renderer => {
      this.whole.value = isRealPicture() && this.look.crisp >= .5 ? this.wholeTexels : 0;
      // (Whole texels set the foot on the art grid too.)
      this.lookA.value.z = this.whole.value > .5 ? 1 : this.look.snap;
      const target = renderer.getRenderTarget();
      if (target) this.art.value.set(this.art.value.x, target.width, target.height);
      else { renderer.getDrawingBufferSize(this.bufferSize); this.art.value.set(this.art.value.x, this.bufferSize.x, this.bufferSize.y); }
    };
    const ground = new THREE.PlaneGeometry(2, 2); ground.rotateX(-Math.PI / 2);
    const real = isRealPicture();
    const shade = new THREE.MeshBasicMaterial({ map: shadowTexture(real), color: 0x000000, transparent: true, opacity: real ? .74 : .38, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
    shade.name = 'period-city-street-sprite-shadows';
    if (this.walkers) fitFootsteps(ground, shade, this.walkers.feet);
    this.shadows = new THREE.InstancedMesh(ground, shade, CAPACITY);
    this.shadows.name = 'SORA street people shadows';
    this.shadows.count = 0; this.shadows.frustumCulled = false;
    this.shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  /** The shipped atlas, fetched the first time it is needed (the ladder replaces it while `crisp` is on). */
  private loadAtlas(): Promise<void> {
    if (!this.atlasUrl || typeof document === 'undefined') return Promise.resolve();
    return this.atlasReady ??= new Promise(resolve => new ManagedTextureLoader().load(this.atlasUrl!, texture => {
      this.atlas.image = texture.image; this.atlas.needsUpdate = true; resolve();
    }, undefined, () => resolve()));
  }

  private syncLook(): void {
    const look = this.look;
    this.lookA.value.set(look.crisp, look.levelBias, look.snap, look.shape);
    this.lookB.value.set(look.ink, look.rim, look.cap, look.lift * this.nightLift);
    this.shopRim.value = look.crisp >= .5 ? look.shopRim : 0;
    this.canopy.value = look.crisp >= .5 ? look.canopy : 0;
  }

  /** Point the shader at the look's ladder: its textures, each level's place, the palettes. */
  private applyLadder(): void {
    const { textures, layout } = this.ladders[this.look.ladder >= 1.5 ? 2 : 1], crisp = this.look.crisp >= .5;
    // While the atlas draws, the ladder's samplers hold an empty stand-in: bound to a released ladder they would upload it again.
    this.ladderA.value = crisp ? textures[0]! : this.empty; this.ladderB.value = crisp ? textures[1] ?? textures[0]! : this.empty;
    layout.levels.forEach((level, k) => {
      this.levelPlaces.value[k]!.set(level.x, level.y, level.cellWidth, level.cellHeight);
      this.levelBlocks.value[k]!.set(level.rowsPerBlock, level.blockWidth, level.texture);
    });
    this.palettePlace.value.set(layout.palette.x, layout.palette.y, layout.palette.texture);
    this.material.userData.warmTextures = crisp ? [...textures] : [];
  }

  /**
   * Free the GPU copies of the images the look does not draw from: the other ladder (25-28 MB each) or both, and the
   * atlas (47 MB with its mips) while a ladder draws. The decoded images stay, so three.js uploads one again the first
   * time a look that draws from it returns.
   */
  private releaseUnused(): void {
    const crisp = this.look.crisp >= .5, drawn = crisp ? this.look.ladder >= 1.5 ? 2 : 1 : 0;
    for (const version of [1, 2] as const) if (version !== drawn) for (const texture of this.ladders[version].textures) texture.dispose();
    // The atlas is the material's map: an empty stand-in takes its place while a ladder draws, or three.js would upload it again.
    if (crisp) this.atlas.dispose();
    this.material.map = crisp ? this.empty : this.atlas;
  }

  /** A ladder's images, fetched the first time it is asked for. Marks it failed if one cannot be loaded or drawn, and the look falls back. */
  private loadLadder(version: 1 | 2): Promise<void> {
    const ladder = this.ladders[version];
    // A load in flight (or settled) answers first: once one image has failed while another is still pending, `failed` is
    // already set but the fallback has not started, and every waiter must see that fallback's own load.
    if (ladder.ready) return ladder.ready;
    if (!ladder.urls.length) ladder.failed = true;
    if (ladder.failed || typeof document === 'undefined') return Promise.resolve();
    return ladder.ready = Promise.all(ladder.urls.map((url, i) => new Promise<void>(resolve => new ManagedTextureLoader().load(url, loaded => {
      const image = loaded.image as { width?: number; height?: number } | undefined;
      if (Math.max(image?.width ?? 0, image?.height ?? 0) > this.maxTextureSize) {
        console.error(`The street-people size ladder ${version} exceeds this GPU's ${this.maxTextureSize}-texel textures.`); ladder.failed = true;
      } else { ladder.textures[i]!.image = loaded.image; ladder.textures[i]!.needsUpdate = true; }
      resolve();
    }, undefined, error => { console.error(`The street-people size ladder ${version} failed to load.`, error); ladder.failed = true; resolve(); }))))
      // A ladder that cannot be drawn: the other one if it can be, else the atlas (configure settles the fallback's own load).
      .then(() => ladder.failed ? this.configure({}) : undefined);
  }

  /** The look in use. */
  options(): PeopleLook { return { ...this.look }; }

  /** Settles once the image the look draws from has loaded or failed (the race waits for it before warming up). */
  ready(): Promise<void> {
    const sprites = this.look.crisp < .5 ? this.loadAtlas() : this.loadLadder(this.look.ladder >= 1.5 ? 2 : 1);
    return this.spectators ? Promise.all([sprites, this.spectators.ready, this.walkers?.ready]).then(() => undefined) : sprites;
  }

  /**
   * Change the look live; resolves once the image the new look draws from has loaded. PEOPLE_LOOK_OFF is the round-20
   * picture, PEOPLE_LOOK_R21 round 21's.
   */
  configure(look: Partial<PeopleLook>): Promise<void> {
    const before = this.look;
    this.look = { ...before, ...look };
    if (this.look.crisp >= .5) {
      // Round 22's ladder gives way to round 21's when it cannot be drawn, and that one to the atlas. Round 21's, asked
      // for by name, gives way to the atlas only, as it did in round 21 (46965470): PEOPLE_LOOK_R21 stays that round's
      // picture on a GPU whose textures stop at 4096 too.
      const usable = (version: 1 | 2) => this.ladders[version].urls.length > 0 && !this.ladders[version].failed;
      if (this.look.ladder >= 1.5 && !usable(2)) this.look.ladder = 1;
      if (this.look.ladder < 1.5 && !usable(1)) { this.look.crisp = 0; this.look.painted = 0; }
    }
    this.syncLook(); this.applyLadder(); this.releaseUnused();
    // Rows and umbrellas follow the look: every figure is written again, and a new crowd is cast.
    if (this.look.crowd !== before.crowd) this.cache.clear();
    this.figureCount = 0; this.riderWindowProgress = Infinity;
    return this.ready();
  }

  /** Scene pixels to an art cell while the pixel-art pass draws the race (0 otherwise): sprites then sample by art cell. */
  setArtCell(pixels: number): void { this.art.value.x = Math.max(0, pixels); }
  /**
   * Whole texels in the real picture. 3 keeps distant figures crisp and nearby ones at
   * projected size (wholeFigureCells), 2 locks every size, 1 snaps feet only, 0 disables both.
   */
  wholeTexels = 3;

  /** The row to draw `row` from: its repainted row with the ladder; a row the image in use does not hold falls back to `plain`. */
  private rowFor(row: number, plain: number): number {
    if (this.look.crisp < .5) return row < SPRITE_ROWS.length ? row : plain < SPRITE_ROWS.length ? plain : spriteRow('housewife');
    // A row only round 22's ladder holds, drawn from round 21's: the figure as it walks dry.
    if (this.look.ladder < 1.5 && row >= SPRITE_LADDER1_ROW_COUNT) row = plain;
    return this.look.painted >= .5 ? this.paintedRows[row] ?? row : row;
  }

  clear(): void {
    this.walkers?.clear();
    this.herd?.clear();
    if (this.spectators) this.spectators.mesh.count = 0;
    this.cache.clear(); this.layout = null; this.figureCount = 0; this.balcony = [];
    this.nearbyRiders.length = 0; this.riderWindowProgress = Infinity;
    this.mesh.count = this.shadows.count = 0;
  }

  /** A rider outside the padded window cannot reach the view until car and rider combined have covered the padding. */
  private ridersNear(layout: PeriodCityLayout, progress: number, time: number, start: number, length: number): readonly Rider[] {
    const travel = Math.abs(progress - this.riderWindowProgress) + Math.abs(time - this.riderWindowTime) * (RIDER_BASE_SPEED + RIDER_SPEED_RANGE);
    if (travel < RIDE) return this.nearbyRiders;
    this.riderWindowProgress = progress; this.riderWindowTime = time;
    this.nearbyRiders.length = 0;
    // Cyclists wrap at both circuit and sprint endpoints. Measure from the padded rear edge on that circle.
    const width = BEHIND + AHEAD + 2 * RIDE;
    for (const rider of ridersOf(layout)) {
      const p = riderProgress(rider, start, length, time);
      if (mod(p - progress + BEHIND + RIDE, length) <= width) this.nearbyRiders.push(rider);
    }
    return this.nearbyRiders;
  }

  /** Progress distance on the course (wrapping on circuits). */
  private static apart(layout: PeriodCityLayout, a: number, b: number): number {
    const { course } = layout;
    if (!course.circuit) return Math.abs(a - b);
    const d = mod(a - b, course.length);
    return Math.min(d, course.length - d);
  }

  /** The figures of the 6 m station `k` (both sides), deterministic per course. */
  private station(layout: PeriodCityLayout, k: number): Figure[] {
    const cached = this.cache.get(k); if (cached) return cached;
    const list: Figure[] = [];
    const crossing = streetCrossings(layout).find(c => c >= k * STATION - 3 && c < (k + 1) * STATION - 3);
    // An open course may include a run-up behind the grid (100 m at
    // Nikkō). Keep the Real crowd straddling the line the cars cross.
    const first = layout.course.poses[0]!.p;
    const start = layout.course.circuit ? 0 : isRealPicture() ? Math.max(0, first) : first;
    const fans = layout.street.raceCrowds !== false && PeriodPeople.apart(layout, k * STATION + STATION / 2, start) < START_CROWD;
    const person: readonly [number, number] = isRealPicture() ? [.48, .39] : [.3, .2];
    /** Where each side's people start in the list, for dressing them once they are all cast. */
    const sides: [number, PeriodSide, PeriodDistrict][] = [];
    for (const side of [-1, 1] as PeriodSide[]) {
      const p = k * STATION, district = layout.districtAt(p, side), local = layout.localsAt(p);
      const quay = district === 'quay' && fans && isRealPicture() ? layout.street.quaySpectators : undefined;
      const crowd = quay ? CROWDS.harbour : CROWDS[district];
      if (local) list.push(...animals(local, district, k, side));
      if (!crowd) continue;
      sides.push([list.length, side, district]);
      // Round 21 (`crowd` 1) cast its crowd anew; round 22 (2 and up) leaves the shipped crowd's stream alone, so everyone
      // keeps their place, and draws everything of its own from a second stream.
      const r21 = this.look.crowd >= .5, legacy = r21 && this.look.crowd < 1.5, r22 = r21 && !legacy;
      const shopping = r21 ? SHOPPING[district] : undefined, extra = seeded(hashInts(k, side, 2101));
      const locals = local?.kind === 'maiko' ? withShare(crowd.cast, 'maiko', local.density) : crowd.cast;
      const cast = legacy && shopping?.shoppers ? withShare(locals, 'shopper', shopping.shoppers) : locals;
      const umbrellas = r22 ? UMBRELLAS_R22 : r21 ? UMBRELLAS_R21 : UMBRELLAS;
      const wear = (name: string) => r22 ? STREET_CLOTHES[name] ?? name : name;
      const random = seeded(hashInts(k, side, 1986));
      /** The umbrella row of someone cast as `look` and dressed as `worn` (-1: none, or it stays shut), and when it opens. */
      const umbrella = (look: string, worn: string): { wet: number; wetAt?: number } => {
        // The shipped crowd's draw is spent exactly as it was; round 22's own-clothes umbrellas draw from the second stream.
        const opens = r22 ? UMBRELLAS[look] ? random() < .8 : !!umbrellas[worn] && extra() < .85 : !!umbrellas[look] && random() < .8;
        if (!opens || !umbrellas[worn]) return { wet: -1 };
        return r22 ? { wet: ladderRow(umbrellas[worn]!), wetAt: UMBRELLA_RANGE[0] + extra() * (UMBRELLA_RANGE[1] - UMBRELLA_RANGE[0]) } : { wet: ladderRow(umbrellas[worn]!) };
      };
      /** Facing the road (yaw from the heading) with a little turn of its own. */
      const roadward = (turn: number) => -side * Math.PI / 2 + (random() - .5) * turn;
      // From round 21 those who stand about open their umbrellas on a wet road too. `draw`: the stream for the figure's own step and size.
      const stander = (row: string, at: number, e: number, facing: number, more: Partial<Figure> = {}, draw = random): Figure => {
        const step = draw(), scale = .94 + draw() * .1, wet = r21 && umbrellas[row] && extra() < .85 ? ladderRow(umbrellas[row]!) : -1;
        return { p: at, side, e, row: ladderRow(row), action: ACT.stand, phase: 0, step, scale, facing, span: 0, speed: 0, rate: 0, shadow: person, wet,
          ...(r22 && wet >= 0 ? { wetAt: UMBRELLA_RANGE[0] + extra() * (UMBRELLA_RANGE[1] - UMBRELLA_RANGE[0]) } : {}), ...more };
      };
      if (crossing !== undefined) {
        // A knot of people waiting at the zebra crossing; a fan cheers the race; at some a police officer signals.
        for (let i = 0, n = 3 + Math.floor(random() * 4); i < n; i++) {
          const cheer = layout.street.raceCrowds !== false && random() < .18;
          list.push(stander(cheer ? 'fan-cheer' : wear(pick(cast, random)), crossing - .4 + random() * 4.8, 1 + random() * .55, roadward(.5),
            cheer ? { rate: .8 } : {}));
        }
        if ((hashInts(Math.round(crossing), 9) >>> 0) % 3 === 0 && side === ((hashInts(Math.round(crossing), 10) >>> 0) % 2 ? 1 : -1))
          list.push(stander('police-signal', crossing - 2.2, 1, roadward(.2), { rate: .45 }));
        continue;
      }
      if (fans) {
        // Keep the original cheering cast. Spread the 3D fans within their
        // station so a raised arm has room to swing past a neighbour.
        const illustrated = isRealPicture(), seed = hashInts(k, side, 1986) >>> 0;
        const guests = illustrated && r22 && district === 'onsen' ? seeded(hashInts(k, side, 4136)) : null;
        for (let i = 0, n = 2 + Math.floor(random() * 2); i < n; i++) {
          const look = pick(FANS, random), fan = look === 'fan' || random() < .3;
          const at = p + random() * STATION, e = 1 + random() * .6, facing = roadward(.6);
          // Draw the original flag's tempo before casting guests. Neither
          // the neighbours nor their steps should move when an inn is open.
          const rate = fan ? .7 + random() * .25 : .8;
          const guest = guests && guests() < .38 ? pick(INN_GUESTS, guests) : null;
          const waving = fan && !guest;
          const row = guest ?? (illustrated ? SPECTATORS[(seed + i) % SPECTATORS.length]! : look);
          const position = illustrated ? p + (i + .5) * STATION / n + (at - p - STATION / 2) * .14 : at;
          // Watch the incoming cars. Keep the flag high and off the carriageway.
          const yaw = illustrated && waving ? facing - side * .49 : facing;
          list.push(stander(waving ? 'fan-cheer' : row, position, quay ? 1 + (e - 1) * .45 : e, yaw, waving ? { rate } : {}));
        }
        continue;
      }
      if (crowd.gangs && side === (k % 2 ? 1 : -1) && gangStation(k)) {
        // A bosozoku gang by their parked bikes: some squat, the rest stand about.
        const bikes = 1 + Math.floor(random() * 2);
        for (let i = 0; i < bikes; i++) list.push(stander(random() < .5 ? 'bike-purple' : 'bike-black', p + i * 2.6, 1.15, random() < .5 ? 0 : Math.PI,
          { scale: 1, shadow: [.45, 1.05] }));
        for (let i = 0, n = 2 + Math.floor(random() * 3); i < n; i++) {
          const coat = GANG[Math.floor(random() * GANG.length)]!, squat = random() < .45;
          list.push(stander(squat ? `${coat}-squat` : coat, p - 1 + random() * (bikes * 2.6 + 1), 1.9 + random() * .8, random() * Math.PI * 2));
        }
        continue;
      }
      if (r22 && shopping) {
        // Round 22's busier shopping street, all from the second stream: passers-by (some with a friend, some with
        // shopping bags) and, at some stations, one or two stopped before a shop front, half turned to each other:
        // looking in, or out of the rain under the awning.
        const joining = locals.filter(([name]) => !NOT_JOINING.has(name)), more = shopping.bags ? withShare(joining, 'shopper', shopping.bags) : joining;
        const busy = crowd.density * shopping.busy;
        for (let i = 0, n = Math.floor(busy) + (extra() < busy % 1 ? 1 : 0); i < n; i++) {
          const look = pick(more, extra), speed = 1.1 + extra() * .5, facing = extra() < .5 ? 1 : -1;
          const walker: Figure = { p: p + extra() * STATION, side, e: 1 + extra() * .5, row: ladderRow(look), action: ACT.walk, phase: extra() * 2, step: extra(),
            scale: .94 + extra() * .1, facing, span: 8 + extra() * 16, speed, rate: speed / 1.5, shadow: person, wet: -1 };
          const cover = (name: string): Partial<Figure> => umbrellas[name] && extra() < .85
            ? { wet: ladderRow(umbrellas[name]!), wetAt: UMBRELLA_RANGE[0] + extra() * (UMBRELLA_RANGE[1] - UMBRELLA_RANGE[0]) } : { wet: -1 };
          list.push({ ...walker, ...cover(look) });
          const friends = COMPANIONS[look];
          if (friends && extra() < .45) {
            const friend = wear(friends[Math.floor(extra() * friends.length)]!);
            list.push({ ...walker, row: ladderRow(friend), e: walker.e < 1.25 ? walker.e + .45 : Math.max(1, walker.e - .45), p: walker.p + (extra() - .5) * .6,
              step: walker.step + .5, scale: .94 + extra() * .1, ...cover(friend) });
          }
        }
        if (extra() < busy * .45) {
          const at = p + extra() * (STATION - 1), e = 2.25 + extra() * .5, turn = side * Math.PI / 2;
          for (let i = 0, n = 1 + (extra() < .6 ? 1 : 0); i < n; i++)
            list.push(stander(pick(more, extra), at + i * .75, e + i * .12, turn + (i ? .9 : -.5) * (extra() < .5 ? 1 : -1) * (i ? 1 : extra()), {}, extra));
        }
      }
      if (random() < crowd.cats) {
        // A stray cat by the shop fronts: sitting, curled up or prowling.
        const roll = random(), prowl = roll > .72;
        list.push(stander(CATS[Math.floor(random() * CATS.length)]!, p + random() * STATION, random() < .6 ? 2 + random() * .8 : 1.1 + random() * .4,
          prowl ? random() < .5 ? 1 : -1 : random() * Math.PI * 2, prowl ? { action: ACT.prowl, span: 3 + random() * 3, speed: .45, rate: 1.1, shadow: [.2, .14] }
            : { action: roll < .42 ? ACT.sit : ACT.curl, shadow: [.18, .14] }));
      }
      const shipped = random() < crowd.density ? 1 + (random() < crowd.density * .55 ? 1 : 0) + (random() < crowd.density * .25 ? 1 : 0) : 0;
      // Round 21's fuller shopping streets (`crowd` 1): another walker at some stations, and someone where the shipped crowd left a gap.
      const count = shipped + (legacy && shopping && extra() < crowd.density * shopping.fuller ? 1 : 0);
      if (legacy && shopping && extra() < crowd.density * shopping.fuller * .5) {
        // Two stopped before a shop front (their step and size from the shipped stream, as round 21 drew them).
        const at = p + extra() * (STATION - 1), e = 2.25 + extra() * .5, turn = side * Math.PI / 2;
        for (let i = 0, n = 1 + (extra() < .6 ? 1 : 0); i < n; i++)
          list.push(stander(pick(cast, extra), at + i * .75, e + i * .12, turn + (i ? .9 : -.5) * (extra() < .5 ? 1 : -1) * (i ? 1 : extra())));
      }
      if (count > 1 && random() < .3) {
        // Friends stopped to talk before the shops, turned toward each other.
        const at = p + random() * (STATION - 1.5), e = 2 + random() * .5;
        for (let i = 0; i < count; i++) list.push(stander(wear(pick(cast, random)), at + (i % 2) * .8, e + (i > 1 ? .55 : 0),
          i > 1 ? side * Math.PI / 2 + Math.PI : (i % 2 ? -Math.PI / 2 : Math.PI / 2) + (random() - .5) * .4));
        continue;
      }
      for (let i = 0; i < count; i++) {
        const look = pick(cast, random), worn = wear(look), walking = random() < .72;
        if (!walking) {
          // Some stand by the guard rail, others before the shops.
          const kerb = random() < .5;
          list.push(stander(worn, p + random() * STATION, kerb ? 1 + random() * .5 : 2 + random() * .7, kerb ? roadward(1) : side * Math.PI / 2 + (random() - .5)));
          continue;
        }
        const drunk = look === 'drunk', speed = drunk ? .6 + random() * .25 : 1.1 + random() * .5, facing = random() < .5 ? 1 : -1;
        // Most of those with an umbrella open it on a wet road; a few hurry on without.
        const cover = umbrella(look, worn);
        const walker: Figure = { p: p + random() * STATION, side, e: 1 + random() * .5, row: ladderRow(worn), action: drunk ? ACT.sway : ACT.walk,
          phase: random() * 2, step: random(), scale: .94 + random() * .1, facing, span: 8 + random() * 16, speed, rate: speed / (drunk ? 1.2 : 1.5), shadow: person,
          ...cover };
        list.push(walker);
        const friends = COMPANIONS[look];
        if (friends && random() < .4) {
          // A friend alongside, keeping pace, on the other foot.
          const friend = friends[Math.floor(random() * friends.length)]!;
          const beside = { e: walker.e < 1.25 ? walker.e + .45 : Math.max(1, walker.e - .45), p: walker.p + (random() - .5) * .6, step: walker.step + .5, scale: .94 + random() * .1 };
          list.push({ ...walker, row: ladderRow(wear(friend)), ...beside, wetAt: undefined, ...umbrella(friend, wear(friend)) });
        }
      }
    }
    // The round-22 look's cloths and shop glow, from the figure's place: no random stream is drawn. The five cloths step
    // by two from one 6 m station to the next and by one along a station's suits, so those who start side by side never
    // wear the same, nor do the first suits of five stations running (30 m of pavement).
    sides.forEach(([from, side, district], i) => {
      const end = sides[i + 1]?.[0] ?? list.length; let suits = side > 0 ? 3 : 0;
      if (this.walkers && this.look.crowd >= 1.5) stagePavement(list, from, end, k, side);
      for (let n = from; n < end; n++) {
        const figure = list[n]!; figure.glow = SHOP_GLOW[district] ?? 0;
        if (this.suited.has(figure.row)) figure.tint = mod(2 * k + suits++, CLOTHS);
      }
    });
    if (this.cache.size > 4000) this.cache.clear();
    // Round 27, the real picture: a rainy evening's pavements (realCrowdShare), the start's fans as they are.
    const shown = this.thin && !fans ? thinCrowd(list, k, side => realCrowdShare(layout.districtAt(k * STATION, side), this.thin!.night, this.thin!.rain, this.thin!.scale)) : list;
    if (isRealPicture() && k === Math.floor(KASUGA_BEND / STATION) && layout.localsAt(KASUGA_BEND)?.kind === 'deer') {
      // Stagger the herd up the meadow. Both the feet and their shadows
      // follow the slope, which drops several metres below the drive.
      for (const [p, e, stag, facing] of [[3737, 5.3, true, -1.03], [3740, 6.2, false, -.8], [3742.1, 6.5, false, -.7]] as const) {
        const at = poseAt(layout.course, p);
        const groundY = layout.vegetationGroundHeightAt(at.x + Math.cos(at.heading) * (at.width + e), at.z - Math.sin(at.heading) * (at.width + e));
        if (groundY == null || !Number.isFinite(groundY)) continue;
        shown.push({ p, e, side: 1, facing, groundY, row: spriteRow(stag ? 'deer-stag' : 'deer'), wet: -1,
          action: stag ? ACT.stand : ACT.graze, phase: 0, step: e % 1, scale: stag ? 1.14 : 1,
          span: 0, speed: 0, rate: .45, shadow: DEER_SHADOW });
      }
    }
    // The viewing platforms have their own fixed cast. Keep each group on
    // the planks and use the same animated umbrella rows as the town.
    if (layout.street.riverside === 'hakone' && !layout.street.hakone1986 && layout.street.raceCrowds !== false) {
      for (const p of RIVER_DECKS) {
        if (Math.floor(p / STATION) !== k) continue;
        const side = p < -17 ? 1 : -1, random = seeded(hashInts(p, 4135));
        const clothes = ['yukata-woman', 'salaryman', 'denim', 'youth', 'office-lady', 'trench', 'yukata-man'];
        const count = 2 + Math.floor(random() * 2);
        for (let i = 0; i < count; i++) {
          const name = clothes[Math.floor(random() * clothes.length)]!;
          shown.push({
            p: p + (i - (count - 1) / 2) * 1.54, side, e: 1.38 + random() * .25,
            row: ladderRow(name), wet: ladderRow(UMBRELLAS_R22[name]!), wetAt: .35 + random() * .23,
            action: ACT.stand, phase: 0, step: random(), scale: .94 + random() * .13,
            facing: -side * Math.PI / 2 + random() * .77 - .39, tint: Math.floor(random() * CLOTHS),
            span: 0, speed: 0, rate: 0, glow: 2, shadow: person,
          });
        }
      }
    }
    // Keep the whole walk clear, including the far end when people turn back.
    const drives: readonly PeriodApproach[] = layout.street.hakone1986 || layout.street.nikkoStations
      ? [...layout.landmarks, ...layout.street.approaches ?? []] : layout.railApproaches;
    const quay = fans && isRealPicture() ? layout.street.quaySpectators : undefined;
    const onWalk = drives.length || quay ? shown.filter(f => {
      if (quay && layout.districtAt(k * STATION, f.side) === 'quay'
        && !quay.some(zone => zone.side === f.side && f.p >= zone.from && f.p < zone.to)) return false;
      return !approachAt(drives, f.p + f.span * f.facing / 2, f.side, f.span / 2 + 1.15);
    }) : shown;
    this.cache.set(k, onWalk);
    return onWalk;
  }

  /** Only the planting strips the scenery pool has placed can displace the crowd. */
  setKerbBeds(beds: readonly KerbBed[]): void {
    if (this.beds.length || beds.length) this.figureCount = 0;
    this.beds = beds;
  }

  /** Write sprite `n`: its foot at lateral `e` off the course pose `at`, `lift` above the pavement, its frame data and its shadow. */
  private put(n: number, at: { x: number; y: number; z: number; heading: number; width: number }, side: PeriodSide, e: number, yaw: number,
    row: number, action: number, phase: number, rate: number, scale: number, shadow: readonly [number, number], lift = 0, dress = 0, groundY?: number): void {
    const nx = side * Math.cos(at.heading), nz = -side * Math.sin(at.heading);
    const x = at.x + nx * (at.width + e), z = at.z + nz * (at.width + e);
    let step = 0, inner = .9;
    if (!lift && e < 2) for (const bed of this.beds) {
      // Pass behind the hedge, easing around its ends. Work in its own frame
      // so the crowd follows bends and the same strip either side of a lap.
      const dx = x - bed.x, dz = z - bed.z;
      if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue;
      const beyond = Math.abs(dx * bed.dx + dz * bed.dz) - bed.half;
      const dot = side * (nx * bed.dz - nz * bed.dx);
      if (beyond >= 2.5 || dot < .75) continue;
      const across = side * (dx * bed.dz - dz * bed.dx);
      const room = bed.depth + .4 + Math.max(0, e - 1) * .5 - across;
      const ease = 1 - THREE.MathUtils.smoothstep(beyond, .65, 2.5);
      step = Math.max(step, room / dot * ease);
      inner = Math.max(inner, .9 + Math.max(0, e + room / dot - .9) * ease);
    }
    this.position.set(x + nx * step, groundY ?? at.y + (e + step > PAVEMENT.edge ? PAVEMENT.ground : PAVEMENT.top) + lift, z + nz * step);
    if (step && e + step > PAVEMENT.edge) {
      const ground = this.layout?.groundHeightAt(this.position.x, this.position.z);
      if (ground != null && Number.isFinite(ground)) this.position.y = ground;
    }
    const layout = SPRITE_LAYOUT[SPRITE_LADDER_ROWS[row]!.layout];
    this.passing?.record(n, nx, nz, e + step, inner, PAVEMENT.edge - .06, layout, action === ACT.walk, yaw, phase);
    this.writeFigure(n, yaw, row, layout, action, phase, rate, scale, shadow, lift, dress);
  }

  private writeFigure(n: number, yaw: number, row: number, layout: number, action: number, phase: number,
    rate: number, scale: number, shadow: readonly [number, number], lift: number, dress: number): void {
    // InstancedMesh initializes every slot to identity. Cards always face
    // the lens in the shader, so only their translation ever changes.
    const cards = this.mesh.instanceMatrix.array, offset = n * 16 + 12;
    cards[offset] = this.position.x; cards[offset + 1] = this.position.y; cards[offset + 2] = this.position.z;
    this.cellA.setXYZW(n, row, layout, action, phase);
    this.cellB.setXYZW(n, yaw, rate, CELL_HEIGHT * scale, dress);
    // A monkey on the guard rail casts no shadow there.
    const shade = lift ? 0 : scale;
    this.position.y += .015; this.rotation.setFromAxisAngle(this.axis, yaw); this.scale.set(shadow[0] * shade, 1, shadow[1] * shade);
    this.shadows.setMatrixAt(n, this.matrix.compose(this.position, this.rotation, this.scale));
  }

  /** Place everyone near `progress` at render time `time` (seconds); on a road wetter than UMBRELLA_WETNESS umbrellas open. */
  update(layout: PeriodCityLayout | null, progress: number, time: number, wetness = 0, eye?: THREE.Vector3,
    traffic?: readonly PassingCar[]): void {
    this.time.value = time;
    if (!layout) {
      this.mesh.count = this.shadows.count = 0;
      this.walkers?.clear();
      this.herd?.clear();
      if (this.spectators) this.spectators.mesh.count = 0;
      return;
    }
    if (layout !== this.layout) {
      this.clear();
      this.layout = layout;
      if (this.walkers) this.balcony = galleryGuests(layout);
    }
    if (isRealPicture()) {
      // Round 27: the stations are thinned for LIGHT's hour and rain, in quarters; a change casts them again.
      const night = Math.round(realLight.night * 4) / 4, rain = Math.round(realLight.rain * 4) / 4, scale = realCity.crowd;
      if (!this.thin || this.thin.night !== night || this.thin.rain !== rain || this.thin.scale !== scale) {
        this.thin = { night, rain, scale }; this.cache.clear(); this.figureCount = 0; this.firstStation = NaN;
      }
    }
    const { course } = layout, stations = Math.ceil(course.length / STATION);
    const first = Math.floor((progress - BEHIND) / STATION);
    // The overlapping prefix stays in the same instance slots while the first station is unchanged.
    const retained = first === this.firstStation ? this.figureCount : 0;
    let n = 0, firstChanged = CAPACITY;
    const tint = this.look.tint >= .5, glow = this.look.shopRim > 0, canopies = this.look.canopy > 0;
    for (let k = first; k * STATION < progress + AHEAD && n < CAPACITY; k++) {
      const station = course.circuit ? mod(k, stations) : k;
      if (!course.circuit && (k * STATION < course.poses[0]!.p || k * STATION > course.poses.at(-1)!.p)) continue;
      for (const figure of this.station(layout, station)) {
        if (n >= CAPACITY) break;
        // Stationary figures animate on the GPU. Only a change of umbrella
        // row can move them to a different outfit between station updates.
        if (n < retained && figure.span === 0 && figure.wet < 0) { n++; continue; }
        const open = figure.wet >= 0 && wetness >= (figure.wetAt ?? UMBRELLA_WETNESS);
        const row = this.rowFor(open ? figure.wet : figure.row, figure.row);
        if (n < retained && figure.span === 0 && this.cellA.getX(n) === row) { n++; continue; }
        firstChanged = Math.min(firstChanged, n);
        // Walkers pace a stretch of pavement and turn back; everyone else keeps their spot.
        const pacing = figure.span > 0, travel = pacing ? (time * figure.speed / figure.span + figure.phase) % 2 : 0;
        const forward = travel < 1, along = pacing ? (forward ? travel : 2 - travel) * figure.span * figure.facing : 0;
        // poseAt wraps by the actual lap length, which need not be a multiple of STATION.
        const at = poseAt(course, figure.p + along);
        let yaw = at.heading + (pacing ? (forward === (figure.facing > 0) ? 0 : Math.PI) : figure.facing);
        if (figure.turn) yaw += forward ? figure.turn : -figure.turn;
        // The round-22 look rides in spriteB.w: the suit's cloth (0-7), then which way the shop fronts are (64ths of a turn
        // in the ground plane), how much they glow (0-3) and the row's canopy (0-3). 0 with the switches off, as in rounds
        // 20 and 21.
        // The dye and the suit tint share three bits. Pick one even
        // when the viewing platform supplies a tint to every visitor.
        const dye = this.walkers ? wardrobeDye(row) : 0;
        let dress = tint ? dye || (figure.tint ?? 0) : 0;
        if (glow && figure.glow) {
          const turn = Math.atan2(-Math.sin(at.heading) * figure.side, Math.cos(at.heading) * figure.side) / (2 * Math.PI);
          dress += 8 * (((Math.round(turn * 64) % 64) + 64) % 64) + 512 * figure.glow;
        }
        if (canopies) dress += 2048 * CANOPIES[row]!;
        this.put(n++, at, figure.side, figure.e, yaw, row, figure.action, figure.step, figure.rate, figure.scale, figure.shadow, figure.lift, dress, figure.groundY);
      }
    }
    this.firstStation = first; this.figureCount = n;
    firstChanged = Math.min(firstChanged, n);
    // Cyclists ride on through the town streets, either way along the pavement.
    const start = course.circuit ? 0 : course.poses[0]!.p, end = course.circuit ? course.length : course.poses.at(-1)!.p;
    for (const rider of this.ridersNear(layout, progress, time, start, end - start)) {
      if (n >= CAPACITY) break;
      const p = riderProgress(rider, start, end - start, time);
      const ahead = course.circuit ? mod(p - progress + course.length / 2, course.length) - course.length / 2 : p - progress;
      if (ahead < -BEHIND || ahead > AHEAD || !CYCLED.has(layout.districtAt(p, rider.side))) continue;
      const at = poseAt(course, p);
      // Riders pass through the open gates, easing down to the planks between the rails.
      const gap = approachAt(layout.railApproaches, p, rider.side, 2);
      const drive = layout.street.nikkoStations || layout.street.hakone1986 ? approachAt(layout.landmarks, p, rider.side, 2) : undefined;
      const opening = gap ?? drive ?? (layout.street.approaches && approachAt(layout.street.approaches, p, rider.side, 2));
      const outside = opening ? Math.abs(p - opening.p - (opening.approachOffset ?? 0)) - opening.approach! / 2 : 2;
      const e = opening ? THREE.MathUtils.lerp(.95, rider.e, THREE.MathUtils.smoothstep(outside, 0, 2)) : rider.e;
      const y = opening ? THREE.MathUtils.lerp(gap?.deckY ?? at.y + .05, at.y + PAVEMENT.top, THREE.MathUtils.clamp(outside, 0, 1)) : undefined;
      this.put(n++, at, rider.side, e, at.heading + (rider.dir > 0 ? 0 : Math.PI), this.rowFor(rider.row, rider.row), 0, rider.phase,
        rider.speed / 4, rider.scale, [.3, .85], 0, 0, y);
    }
    this.mesh.count = this.shadows.count = n;
    if (this.walkers) {
      this.passing!.update(this.mesh, this.shadows);
      // People standing above the pavement never displace a passer-by.
      // Append after the street cast so its slots and footsteps stay stable.
      if (realCity.crowd > 0) for (const guest of this.balcony) {
        if (n >= CAPACITY) break;
        if (guest.p < progress - BEHIND || guest.p > progress + AHEAD) continue;
        const row = this.rowFor(guest.row, guest.row);
        this.position.set(guest.x, guest.y, guest.z);
        this.writeFigure(n++, guest.yaw, row, SPRITE_LAYOUT.walker, ACT.stand, guest.phase,
          0, guest.scale, GUEST_SHADOW, 0, 0);
      }
      this.mesh.count = this.shadows.count = n;
      const origin = poseAt(course, progress);
      this.walkers.wind.prepare(course, traffic, time, wetness);
      this.walkers.update(this.mesh, this.cellA, this.cellB, origin, time, CELL_HEIGHT, eye);
      this.herd?.update(this.mesh, this.cellA, this.cellB, this.walkers.covered, origin, time, CELL_HEIGHT, layout.street.autumn, wetness);
      this.spectators?.update(this.mesh, this.walkers.covered, time, CELL_HEIGHT);
    }
    if (firstChanged < n) {
      uploadInstances(this.mesh.instanceMatrix, firstChanged, n);
      uploadInstances(this.shadows.instanceMatrix, firstChanged, n);
      uploadInstances(this.cellA, firstChanged, n);
      uploadInstances(this.cellB, firstChanged, n);
    }
  }
}
