import type * as THREE from 'three';
import type { PeriodCityLayout, PeriodLot, PeriodTypology } from '../period-city/layout';
import { mountainCourt } from '../period-city/house-court';
import { MAX_MOVERS } from '../pixel-art/surfaces';

/**
 * Round 27 (CARS): where the real picture's parked cars stand (parked-cars.ts builds and shows them) and the registry the
 * car layer reads. Kept free of the car builders so the layer and the tests read it alone.
 *
 * Third pass: the car layer draws them in a second pass with slots of their own (car-layer.ts), PARKED_SLOTS at once (the
 * nearest spots); no race car ever gives up its slot.
 */
export const RACE_SLOTS = MAX_MOVERS;
/** The parked cars placed at once (the nearest spots), each in a slot of the layer's parked pass. */
export const PARKED_SLOTS = 6;

export type ParkedKind = 'saloon' | 'taxi' | 'hatch' | 'kei' | 'coupe' | 'keitruck' | 'van' | 'scooter';
export interface ParkedSpot {
  /** The lot's progress along the course (m). */
  readonly p: number;
  /** The car's centre on the ground (world) and its heading (rotation.y; its nose looks down (sin, cos)). */
  readonly x: number; readonly y: number; readonly z: number; readonly yaw: number;
  /** Its nose's tilt down the ground's grade (rotation.x after the heading; radians, + nose down). */
  readonly pitch: number;
  readonly kind: ParkedKind;
  /** Body colour, and the taxi's second tone below the waist (null: the body's own scheme). */
  readonly paint: string; readonly lower: string | null;
}

/**
 * The registry the car layer reads: the object in each parked slot (null: empty) and its paint; `version` moves on a
 * change; `ladder` false while the quality ladder's rung drops the parked cars (setParkedRung). `glow` (fourth pass,
 * setParkedGlow): the share of its own colour a parked car's paint gives off, so at night a car drawn as the layer's
 * scenery reads in its paint as the race cars' night lift reads theirs; `paints` every parked instance's paints.
 *
 * Fifth pass: an object in a slot is the car's stand-in (no drawn mesh: its boxes, frame and tyre contacts), and `drawn`
 * holds what draws every shown car (parked-cars.ts: one batched mesh per material); `view` is the last frame's view
 * (projection times view, the car layer's camera; `viewKnown` false: none yet), against which the next frame shows only
 * the cars in it; `wanted` false while the car layer draws no parked car (its `parked` switch), so none is drawn at all.
 */
export const parkedCars = {
  objects: new Array<THREE.Object3D | null>(PARKED_SLOTS).fill(null),
  colours: new Array<string | null>(PARKED_SLOTS).fill(null),
  version: 0,
  ladder: true,
  glow: 0,
  paints: [] as THREE.MeshStandardMaterial[],
  drawn: null as THREE.Object3D | null,
  view: new Array<number>(16).fill(0),
  viewKnown: false,
  wanted: true,
};
/**
 * Fifth pass: how far beyond the view a parked car still shows (m, past its bounding sphere): its shadow at a low sun and
 * its image in a race car's paint reach that far into the frame. The cull uses the last frame's view, so it also covers a
 * frame's turn of the camera.
 */
export const PARKED_VIEW_MARGIN = 6;
/** A paint's emissive at `share` of its own colour (parkedCars.glow). */
export function glowFrom(paint: THREE.MeshStandardMaterial, share: number): void { paint.emissive.copy(paint.color).multiplyScalar(share); }
/** Sets every parked paint's glow (the car layer, per frame: nothing is done or allocated while it holds). */
export function setParkedGlow(share: number): void {
  if (share === parkedCars.glow) return;
  parkedCars.glow = share;
  for (const paint of parkedCars.paints) glowFrom(paint, share);
}
/** The quality ladder's rung for the parked cars (scale.ts): a rung with `parked: false` draws none. Per frame, allocating nothing. */
export function setParkedRung(rung: { readonly parked?: false }): void { parkedCars.ladder = rung.parked !== false; }

/** The kinds built from the race's period bodies (the rest are parked-bodies.ts's own). */
export const KIND_BODY = { saloon: 'raimei', taxi: 'raimei', hatch: 'hokuto', kei: 'hibari', coupe: 'mikazuki' } as const;
/** Each kind's footprint: half its width and half its length (m), with the mirrors. */
export const KIND_SIZE: Readonly<Record<ParkedKind, readonly [number, number]>> = {
  saloon: [.86, 2.22], taxi: [.86, 2.22], hatch: [.88, 2.2], kei: [.81, 1.86], coupe: [.86, 2.13],
  keitruck: [.71, 1.6], van: [.85, 2.12], scooter: [.34, .92],
};
/** 1980s family paint: white, silver, champagne, navy, maroon, black, cream, pale blue, brown, sage. */
export const PARKED_PAINTS = ['#e8e4da', '#b9b7b0', '#c8b07a', '#34435f', '#6e2a2c', '#26272b', '#ddd3b8', '#7d93a6', '#5a4636', '#8c9284'] as const;
/** Work paint: the kei truck's and the van's white, silver, pale blue and cream; the scooters' red, blue, green and cream. */
export const WORK_PAINTS = ['#ecebe4', '#e6e3d8', '#b9bbb8', '#9fb4c2', '#dcd6c0'] as const;
export const SCOOTER_PAINTS = ['#b8322c', '#3a5f8f', '#4f7a4a', '#e2dcc6', '#2b2d33'] as const;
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

type Weights = readonly (readonly [ParkedKind, number])[];
/** What each place holds (relative weights). */
const CAR_PARK: Weights = [['saloon', 3], ['hatch', 2.4], ['kei', 2], ['van', 1.2], ['keitruck', 1.1], ['taxi', 1], ['coupe', .7], ['scooter', .4]];
const YARD: Weights = [['kei', 3], ['keitruck', 2.2], ['hatch', 2], ['saloon', 1.5], ['van', 1], ['scooter', 1.4]];
const FORECOURT: Weights = [['saloon', 3], ['van', 1.6], ['taxi', 1.2], ['hatch', 1], ['coupe', .8]];
const RANK: Weights = [['taxi', 4], ['saloon', 1]];
/** Nosed into the gap between two frontage lots (a side lane's mouth, a house's car space). */
const MOUTH: Weights = [['kei', 3], ['hatch', 2], ['saloon', 2], ['keitruck', 1.6], ['van', 1], ['coupe', .5], ['scooter', 1]];
/**
 * The gap between two neighbouring frontage lots that takes a car nosed in from the road (at least `least` metres
 * across, at most `most`: wider gaps are open ground or a road), and the share of such gaps holding one.
 */
export const MOUTHS = { least: 2.6, most: 9, share: .55 } as const;
const SHOP: Weights = [['scooter', 5], ['keitruck', 1], ['van', .8]];
function draw(weights: Weights, roll: number): ParkedKind {
  let total = 0;
  for (const [, w] of weights) total += w;
  let at = roll * total;
  for (const [kind, w] of weights) { if (at < w) return kind; at -= w; }
  return weights[weights.length - 1]![0];
}
function paintOf(kind: ParkedKind, tone: number): { paint: string; lower: string | null } {
  if (kind === 'taxi') { const livery = TAXI_LIVERIES[Math.floor(tone * TAXI_LIVERIES.length)]!; return { paint: livery[0], lower: livery[1] }; }
  const list = kind === 'scooter' ? SCOOTER_PAINTS : kind === 'keitruck' || kind === 'van' ? WORK_PAINTS : PARKED_PAINTS;
  return { paint: list[Math.floor(tone * list.length)]!, lower: null };
}

/**
 * Where a frontage lot puts a car before its facade (between the pavement and its front): the place's kinds, the share
 * of lots holding one, the least clearance (m from the road's edge to the facade) it needs, and the gap from the facade.
 * Houses park in the yard, offices and hotels on their forecourts (a hotel's or a station's are taxi ranks), shops stand a
 * scooter or a delivery by the door. A car stands on the ground's grade there, never steeper than FRONT_GRADE.
 */
const FRONTS: Partial<Record<PeriodTypology, { weights: Weights; share: number; clearance: number; gap: number }>> = {
  house: { weights: YARD, share: .5, clearance: 4.4, gap: .5 },
  mansion: { weights: FORECOURT, share: .3, clearance: 4.4, gap: .6 },
  office: { weights: FORECOURT, share: .3, clearance: 4.4, gap: .6 },
  ministry: { weights: FORECOURT, share: .4, clearance: 4.4, gap: 1.2 },
  hotel: { weights: RANK, share: .6, clearance: 4, gap: .6 },
  ryokan: { weights: RANK, share: .45, clearance: 4, gap: .6 },
  station: { weights: RANK, share: .7, clearance: 3.6, gap: .6 },
  shophouse: { weights: SHOP, share: .22, clearance: 3.2, gap: .2 },
  machiya: { weights: SHOP, share: .2, clearance: 3.2, gap: .2 },
  zakkyo: { weights: SHOP, share: .2, clearance: 3.2, gap: .2 },
  pachinko: { weights: SHOP, share: .35, clearance: 3.2, gap: .2 },
};
/** Metres of the clearance left clear on the road's side (the pavement walkers' and the kerb's). */
export const FRONT_KEEP = 1.6;

/** Lot frame: +x across the frontage, +z into the lot (away from the road), at the facade's front-centre. */
function place(lot: PeriodLot, cx: number, cz: number, y: number, yaw: number, kind: ParkedKind, tone: number, pitch = 0): ParkedSpot {
  const c = Math.cos(lot.yaw), s = Math.sin(lot.yaw);
  return { p: lot.p, x: lot.x + cx * c + cz * s, y, z: lot.z - cx * s + cz * c, yaw: lot.yaw + yaw, pitch, kind, ...paintOf(kind, tone) };
}
/** The steepest grade (rise over run) a car stands on before a facade. */
export const FRONT_GRADE = .08;

/** The actual bases of the street lamps and utility poles, after station adjustments. */
export interface RoadsidePost { x: number; z: number }

function clearOfPosts(spot: ParkedSpot, posts: readonly RoadsidePost[]): boolean {
  const [half, length] = KIND_SIZE[spot.kind], c = Math.cos(spot.yaw), s = Math.sin(spot.yaw);
  // A mouth's centre can be well away from the lot station. Work in the car's
  // frame, including mirrors, with 19 cm for the pole and a little air.
  const radius = .23, reach = Math.hypot(half, length) + radius;
  for (const post of posts) {
    const dx = post.x - spot.x, dz = post.z - spot.z;
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
    const u = Math.max(0, Math.abs(c * dx - s * dz) - half);
    const v = Math.max(0, Math.abs(s * dx + c * dz) - length);
    if (u * u + v * v < radius * radius) return false;
  }
  return true;
}

/**
 * Every parked car of a period city's course, sorted by progress: the street-front car parks' bays (as buildings.ts lays
 * them: floor(width / 2.5) bays, the car's rear end 0.35 of the depth in) on level lots, each bay filled by its own draw;
 * and before the frontage lots' facades (FRONTS), one car each where the lot's hash says so, along the facade, clear of
 * the kerb's FRONT_KEEP metres.
 */
export function parkedSpots(layout: PeriodCityLayout, posts: readonly RoadsidePost[] = []): ParkedSpot[] {
  const spots: ParkedSpot[] = [];
  for (const lot of layout.lots) {
    if (lot.row !== 1 || lot.roadFront) continue;
    if (lot.typology === 'parking') {
      if (lot.depth < 8 || lot.rise >= .25) continue;
      const bays = Math.max(2, Math.floor(lot.width / 2.5));
      for (let i = 0; i < bays; i++) {
        if (hash(lot.seed, i, 0) >= PARKED_FILL) continue;
        const kind = draw(CAR_PARK, hash(lot.seed, i, 1));
        const reversed = hash(lot.seed, i, 3) < PARKED_REVERSED;
        // The car's centre 2.2 m past its rear end (a scooter stands at the bay's head).
        const cx = -lot.width / 2 + lot.width * (i + .5) / bays + (hash(lot.seed, i, 4) - .5) * .2;
        const cz = lot.depth * .35 + (kind === 'scooter' ? 1 : 2.2);
        spots.push(place(lot, cx, cz, lot.base + lot.rise, (reversed ? Math.PI : 0) + (hash(lot.seed, i, 5) - .5) * .06, kind, hash(lot.seed, i, 2)));
      }
      continue;
    }
    const front = FRONTS[lot.typology];
    if (!front || lot.clearance < front.clearance || hash(lot.seed, 99, 0) >= front.share) continue;
    const kind = draw(front.weights, hash(lot.seed, 99, 1));
    // The reconstructed Route 120 filling stations have a level concrete
    // apron. Pull in alongside the first island, clear of the sloping drive.
    if (lot.nikkoPumps) {
      spots.push(place(lot, -lot.width * .25 + 2.76, lot.depth * .25, lot.base + lot.rise + .102,
        0, kind, hash(lot.seed, 99, 5)));
      continue;
    }
    const [half, length] = KIND_SIZE[kind];
    // These gardens are enclosed. A scooter can still pass through the gate.
    if (mountainCourt(lot) && half > .7) continue;
    // Along the facade (nose either way), `gap` off it, never into the kerb's FRONT_KEEP.
    const off = front.gap + half;
    if (lot.clearance - off - half < FRONT_KEEP || lot.width < 2 * length + .4) continue;
    const room = lot.width / 2 - length - .2, roll = hash(lot.seed, 99, 2);
    // A shop's scooter or delivery stands by one end of the front (clear of its door and its pavement goods).
    const cx = front.weights === SHOP ? (roll < .5 ? -room : room) : (roll * 2 - 1) * room;
    const yaw = (hash(lot.seed, 99, 3) < .5 ? Math.PI / 2 : -Math.PI / 2) + (hash(lot.seed, 99, 4) - .5) * .05;
    // On the ground's grade along the facade (a sloping street: the car's two ends on the ground), never too steep.
    const spot = place(lot, cx, -off, lot.base, yaw, kind, hash(lot.seed, 99, 5));
    const ground = layout.groundHeightAt as PeriodCityLayout['groundHeightAt'] | undefined;
    if (!ground) { if (lot.rise < .25) spots.push(spot); continue; }
    const ax = Math.sin(spot.yaw) * length, az = Math.cos(spot.yaw) * length;
    const nose = ground(spot.x + ax, spot.z + az), tail = ground(spot.x - ax, spot.z - az);
    if (nose === null || tail === null || Math.abs(nose - tail) > 2 * length * FRONT_GRADE) continue;
    spots.push({ ...spot, y: (nose + tail) / 2, pitch: Math.atan2(tail - nose, 2 * length) });
  }
  spots.push(...mouthSpots(layout));
  return (posts.length ? spots.filter(spot => clearOfPosts(spot, posts)) : spots).sort((a, b) => a.p - b.p);
}

/**
 * Cars nosed into the gaps between neighbouring frontage lots on one side (a side lane's mouth, a house's car space):
 * across the road's line, the road end FRONT_KEEP clear of the kerb, on the ground's grade (never steeper than
 * FRONT_GRADE), clear of both lots' walls by MOUTHS' margin.
 */
function mouthSpots(layout: PeriodCityLayout): ParkedSpot[] {
  const spots: ParkedSpot[] = [];
  const ground = layout.groundHeightAt as PeriodCityLayout['groundHeightAt'] | undefined;
  if (!ground) return spots;
  for (const side of [-1, 1]) {
    const row = layout.lots.filter(lot => lot.row === 1 && lot.side === side).sort((a, b) => a.p - b.p);
    for (let i = 1; i < row.length; i++) {
      const a = row[i - 1]!, b = row[i]!;
      if (hash(a.seed, 77, 0) >= MOUTHS.share || Math.abs(b.p - a.p) > 30) continue;
      // b in a's frame (+x across a's frontage, +z into the lot).
      const c = Math.cos(a.yaw), sn = Math.sin(a.yaw), dx = b.x - a.x, dz = b.z - a.z;
      const bx = dx * c - dz * sn, bz = dx * sn + dz * c;
      if (Math.abs(bz) > 2.5 || Math.abs(Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw))) > .35) continue;
      const near = bx > 0 ? a.width / 2 : -a.width / 2, far = bx > 0 ? bx - b.width / 2 : bx + b.width / 2;
      const gap = Math.abs(far - near);
      if ((far - near) * Math.sign(bx) < MOUTHS.least || gap > MOUTHS.most) continue;
      const kind = draw(MOUTH, hash(a.seed, 77, 1));
      const [half, length] = KIND_SIZE[kind];
      if (gap < 2 * half + .9) continue;
      const clearance = Math.min(a.clearance, b.clearance - bz);
      const cz = -clearance + FRONT_KEEP + length, cx = (near + far) / 2 + (hash(a.seed, 77, 2) - .5) * (gap - 2 * half - .9);
      const spot = place(a, cx, cz, a.base, hash(a.seed, 77, 3) < .6 ? Math.PI : 0, kind, hash(a.seed, 77, 4));
      const ax = Math.sin(spot.yaw) * length, az = Math.cos(spot.yaw) * length;
      const nose = ground(spot.x + ax, spot.z + az), tail = ground(spot.x - ax, spot.z - az);
      if (nose === null || tail === null || Math.abs(nose - tail) > 2 * length * FRONT_GRADE) continue;
      spots.push({ ...spot, y: (nose + tail) / 2, pitch: Math.atan2(tail - nose, 2 * length) });
    }
  }
  return spots;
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
