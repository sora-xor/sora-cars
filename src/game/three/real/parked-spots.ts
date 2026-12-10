import type * as THREE from 'three';
import type { PeriodCityLayout } from '../period-city/layout';
import { MAX_MOVERS } from '../pixel-art/surfaces';

/**
 * Round 27 (CARS): where the real picture's parked cars stand (parked-cars.ts builds and shows them) and the registry the
 * car layer reads. Kept free of the car builders so the layer and the tests read it alone.
 *
 * The pixel-art car programs sit at WebGL 2's guaranteed 224 fragment uniform vectors with the race's eight mover slots
 * (15 vectors a slot), so the parked cars get no slots of their own: the car layer lends them the race slots whose car is
 * hidden or far away (lendSlots), nearest parked car first. A parked car without a slot is not drawn.
 */
export const RACE_SLOTS = MAX_MOVERS;
/** The parked cars placed at once (the nearest spots); the layer shows as many as it has slots to lend. */
export const PARKED_SLOTS = 6;

export type ParkedKind = 'saloon' | 'taxi' | 'hatch' | 'kei' | 'coupe';
export interface ParkedSpot {
  /** The lot's progress along the course (m). */
  readonly p: number;
  /** The car's centre on the ground (world) and its heading (rotation.y; its nose looks down (sin, cos)). */
  readonly x: number; readonly y: number; readonly z: number; readonly yaw: number;
  readonly kind: ParkedKind;
  /** Body colour, and the taxi's second tone below the waist (null: the body's own scheme). */
  readonly paint: string; readonly lower: string | null;
}

/** The registry the car layer reads: the object in each parked slot (null: empty) and its paint; `version` moves on a change. */
export const parkedCars = {
  objects: new Array<THREE.Object3D | null>(PARKED_SLOTS).fill(null),
  colours: new Array<string | null>(PARKED_SLOTS).fill(null),
  version: 0,
};

export const KIND_BODY = { saloon: 'raimei', taxi: 'raimei', hatch: 'hokuto', kei: 'hibari', coupe: 'mikazuki' } as const;
/** How often each kind is parked (cumulative draw). */
const KIND_WEIGHTS: readonly (readonly [ParkedKind, number])[] = [['saloon', 3], ['hatch', 2.6], ['kei', 2.2], ['taxi', 1.4], ['coupe', .8]];
/** 1980s family paint: white, silver, champagne, navy, maroon, black, cream, pale blue, brown, sage. */
export const PARKED_PAINTS = ['#e8e4da', '#b9b7b0', '#c8b07a', '#34435f', '#6e2a2c', '#26272b', '#ddd3b8', '#7d93a6', '#5a4636', '#8c9284'] as const;
/** Invented taxi companies' two tones (body, below the waist). */
export const TAXI_LIVERIES = [['#e9dfc2', '#2f5d3a'], ['#efe6d2', '#d9692a'], ['#f2c623', '#26272b'], ['#d8d2c2', '#2c3e6b']] as const;

/** A small integer hash (deterministic per lot seed and bay). */
function hash(a: number, b: number, c: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(c + 0x27d4eb2f, 0x165667b1);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** The share of bays holding a car, and how many of those are reversed in (nose to the road). */
export const PARKED_FILL = .6, PARKED_REVERSED = .65;

/**
 * Every parked car of a period city's course, sorted by progress: the street-front car parks' bays (as buildings.ts lays
 * them: floor(width / 2.5) bays, the car's rear end 0.35 of the depth in) on level lots, each bay filled by its own draw.
 */
export function parkedSpots(layout: PeriodCityLayout): ParkedSpot[] {
  const spots: ParkedSpot[] = [];
  for (const lot of layout.lots) {
    if (lot.typology !== 'parking' || lot.row !== 1 || lot.rise >= .25 || lot.depth < 8) continue;
    const bays = Math.max(2, Math.floor(lot.width / 2.5)), c = Math.cos(lot.yaw), s = Math.sin(lot.yaw);
    for (let i = 0; i < bays; i++) {
      if (hash(lot.seed, i, 0) >= PARKED_FILL) continue;
      const draw = hash(lot.seed, i, 1) * KIND_WEIGHTS.reduce((sum, [, w]) => sum + w, 0);
      let kind: ParkedKind = 'saloon';
      for (let k = 0, sum = 0; k < KIND_WEIGHTS.length; k++) { sum += KIND_WEIGHTS[k]![1]; if (draw < sum) { kind = KIND_WEIGHTS[k]![0]; break; } }
      const tone = hash(lot.seed, i, 2);
      const livery = kind === 'taxi' ? TAXI_LIVERIES[Math.floor(tone * TAXI_LIVERIES.length)]! : null;
      const reversed = hash(lot.seed, i, 3) < PARKED_REVERSED;
      // Lot frame: +x across the frontage, +z into the lot (away from the road); the car's centre 2.2 m past its rear end.
      const cx = -lot.width / 2 + lot.width * (i + .5) / bays + (hash(lot.seed, i, 4) - .5) * .2, cz = lot.depth * .35 + 2.2;
      spots.push({ p: lot.p, x: lot.x + cx * c + cz * s, y: lot.base + lot.rise, z: lot.z - cx * s + cz * c,
        yaw: lot.yaw + (reversed ? Math.PI : 0) + (hash(lot.seed, i, 5) - .5) * .06, kind,
        paint: livery ? livery[0] : PARKED_PAINTS[Math.floor(tone * PARKED_PAINTS.length)]!, lower: livery ? livery[1] : null });
    }
  }
  return spots.sort((a, b) => a.p - b.p);
}

/** How far behind and ahead of the car (m along the course) a parked car is shown. */
export const PARKED_RANGE = { behind: 30, ahead: 170 } as const;

/**
 * The spots to show at `progress`: those within PARKED_RANGE (wrapping on a circuit), nearest first (behind counts double),
 * at most `out.length`; fills `out` (null past the last) and returns the count. Allocation-free.
 */
export function wantedSpots(spots: readonly ParkedSpot[], length: number, circuit: boolean, progress: number, out: (ParkedSpot | null)[]): number {
  let n = 0;
  out.fill(null);
  for (const spot of spots) {
    let ahead = spot.p - progress;
    if (circuit && length > 0) ahead = ((ahead % length) + length * 1.5) % length - length / 2;
    if (ahead < -PARKED_RANGE.behind || ahead > PARKED_RANGE.ahead) continue;
    const score = ahead < 0 ? -2 * ahead : ahead;
    // Insertion by score into the first `out.length`.
    let at = n < out.length ? n++ : out.length;
    while (at > 0 && score < spotScore(out[at - 1]!, length, circuit, progress)) { if (at < out.length) out[at] = out[at - 1]!; at--; }
    if (at < out.length) out[at] = spot;
  }
  return n;
}
function spotScore(spot: ParkedSpot, length: number, circuit: boolean, progress: number): number {
  let ahead = spot.p - progress;
  if (circuit && length > 0) ahead = ((ahead % length) + length * 1.5) % length - length / 2;
  return ahead < 0 ? -2 * ahead : ahead;
}

/**
 * Which race slots the parked cars borrow. `free[i]`: race slot i may lend (its car missing, hidden or far away);
 * `order`: parked indices nearest first (-1 ends the list); `lent[i]`: the parked index in race slot i (-1 none), updated
 * in place. The nearest parked cars, as many as there are free slots, each keep the slot they hold while it stays free;
 * the rest take the free slots in order. True when any slot changed. Allocation-free.
 */
export function lendSlots(free: readonly boolean[], order: readonly number[], lent: number[]): boolean {
  let slots = 0;
  for (let i = 0; i < lent.length; i++) if (free[i]) slots++;
  let wanted = 0;
  while (wanted < order.length && wanted < slots && order[wanted]! >= 0) wanted++;
  let changed = false;
  for (let i = 0; i < lent.length; i++) {
    const k = lent[i]!;
    if (k < 0) continue;
    let keep = free[i] === true;
    if (keep) { keep = false; for (let j = 0; j < wanted; j++) if (order[j] === k) { keep = true; break; } }
    if (!keep) { lent[i] = -1; changed = true; }
  }
  for (let j = 0; j < wanted; j++) {
    const k = order[j]!;
    if (lent.includes(k)) continue;
    for (let i = 0; i < lent.length; i++) if (free[i] && lent[i]! < 0) { lent[i] = k; changed = true; break; }
  }
  return changed;
}
