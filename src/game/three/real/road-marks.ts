/**
 * Round 27 (ROAD, fourth pass), the real picture only: where a course's period paint and road furniture go. Planned
 * once per course from its line, its districts, its zebra crossings and its bridges; deterministic (the same course
 * always gets the same marks) and kept out of the places a 1986 road crew would not paint them: no lettering at a
 * hairpin's apex, at a crossing or on a bridge, no bus stop on a bridge or at a bend.
 *
 * - 止まれ and its stop bar where the course meets a cross street in town: before each town corner, in each approach
 *   (the course turning there is the minor road at that junction). The layout has no side streets of its own.
 * - The speed numerals, 40 in town and 30 on the mountain, in each lane, every 400 m or so and soon after the limit
 *   changes.
 * - バス in its bus-stop box along the kerb of a built-up side, with the stop's pole and timetable on the walkway.
 * - Per 16 m of course (the zone row): the centre line's variant (追越し禁止 and its relatives), the shopping streets'
 *   yellow no-parking edge (a dashed yellow edge line, the kerb painted yellow), cat's-eyes on the centre line of the
 *   mountain roads, and the concrete gutter lids (側溝) along the kerb of the narrow town streets.
 * - Furniture: delineators on the guard rail of the mountain roads, chevron boards round the outside of their hairpins,
 *   a curve mirror where the period city does not already stand one, and kilometre posts every 100 m.
 *
 * The shader side (road.ts) reads the marks and zones from one float texture; the furniture is one static mesh
 * (road-furniture.ts). Nothing here runs per frame.
 */
import { poseAt, type PeriodCityCourse, type PeriodDistrict } from '../period-city/layout';
import { onMountainDeck } from '../period-city/fixtures';

export type RoadSide = -1 | 1;
/** The lane lettering, as drawn in the glyph atlas (road.ts), in this order. */
export const ROAD_WORDS = ['止まれ', '40', '30', 'バス'] as const;
export const WORD = { stop: 0, forty: 1, thirty: 2, bus: 3 } as const;
export type RoadWord = typeof WORD[keyof typeof WORD];
/** The lettering's length along the lane (m): elongated, as the road font is; and the bus-stop box's reach. */
export const WORD_LENGTH: Readonly<Record<RoadWord, number>> = { 0: 2.6, 1: 4, 2: 4, 3: 2.8 };
/** The stop bar beyond 止まれ (m past the lettering's far end, and its width along the lane). */
export const STOP_BAR = { gap: 1.3, width: .45 } as const;
/** The bus-stop box along the kerb lane, from `from` to `to` m along the traffic from the lettering's near end. */
export const BUS_BOX = { from: -6, to: 13 } as const;
export interface RoadMark {
  readonly word: RoadWord;
  /** Progress where the lettering starts, nearest the approaching driver. */
  readonly p: number;
  /** The side of the road it is painted on: 1 left of the course's direction (lateral > 0), -1 right. */
  readonly side: RoadSide;
  /** The direction its traffic runs: 1 toward increasing progress. */
  readonly travel: RoadSide;
}
/** The centre line's variants (the zone row's first channel). */
export const CENTRE = { double: 0, single: 1, passLeft: 2, passRight: 3, dashed: 4 } as const;
export type RoadFurnitureKind = 'bus-stop' | 'delineator' | 'chevron' | 'mirror' | 'km-post';
export interface RoadFurniture {
  readonly kind: RoadFurnitureKind;
  readonly p: number;
  readonly side: RoadSide;
  /** The traffic it faces (chevrons point its way; the bus stop serves it). */
  readonly travel: RoadSide;
  /** A kilometre post's figure. */
  readonly label?: string;
  /** A delineator's reflector colour: orange on the right of a one-way road, white elsewhere. */
  readonly orange?: boolean;
  /** Shorter arrow boards over the rail on the one-way climb. */
  readonly compact?: boolean;
}
export interface RoadPlanInput {
  readonly course: PeriodCityCourse;
  /** Street route, for markings specific to the illustrated approaches. */
  readonly route?: string;
  /** The period city's districts (null: a plain town everywhere). */
  readonly districtAt: ((p: number, side: RoadSide) => PeriodDistrict) | null;
  /** The zebra crossings' progress (road.ts setRealRoadCrossings). */
  readonly crossings: readonly number[];
  /** Mountain crossings give the deck length directly. Other crossings give the channel width. */
  readonly bridges: readonly { readonly p: number; readonly half?: number; readonly mountainSpans?: number; readonly rail?: string }[];
  readonly oneWay: boolean;
  /** Whether the period city already stands a curve mirror at a hairpin here (its autumn stretches). */
  readonly cityMirrors?: (p: number) => boolean;
  /** A site with its own guardrail, mirror and reflectors. */
  readonly customFurniture?: (p: number, side: RoadSide) => boolean;
  /** Fixed kana boards take priority over the repeated bend chevrons. */
  readonly markers?: readonly { readonly p: number; readonly side: RoadSide }[];
}
export interface RoadPlan {
  readonly marks: readonly RoadMark[];
  /** Four bytes a 16 m bucket: centre variant, shopping sides (bit 0 left, bit 1 right), cat's-eyes, lid sides. */
  readonly zones: Uint8Array;
  readonly buckets: number;
  readonly furniture: readonly RoadFurniture[];
  /** Bridge decks, [from, to] in progress. */
  readonly bridges: readonly (readonly [number, number])[];
  /** Corners and hairpins: progress of the turn's peak, its signed turn (rad over 30 m), and what it is. */
  readonly corners: readonly { readonly p: number; readonly turn: number; readonly kind: 'corner' | 'hairpin' | 'bend' }[];
}

export const MARK_BUCKET = 16;
const TOWN: ReadonlySet<PeriodDistrict> = new Set(['kanda', 'residential', 'town', 'office', 'government', 'onsen', 'nikko', 'harbour', 'freight-yard']);
const WILD: ReadonlySet<PeriodDistrict> = new Set(['forest', 'rural']);
const SHOPPING: ReadonlySet<PeriodDistrict> = new Set(['kanda', 'town', 'onsen', 'nikko']);
const LIDDED: ReadonlySet<PeriodDistrict> = new Set(['residential', 'town', 'onsen', 'nikko']);

/** The paired ochre lines in the pond, shrine and castle paintings. These
 * replace the random 192 m paint changes within each approach. The shader
 * still clears the full crossing and leaves single-lane streets unmarked. */
const DOUBLE_LINES: Readonly<Record<string, readonly [number, number]>> = {
  'nara-1986': [1045, 1445],
  'kyoto-1986': [5488, 6528],
  'aizu-wakamatsu-1986': [3325, 4485],
};

/** A deterministic draw in [0, 1) from integers. */
export function markHash(a: number, b: number, c = 0): number {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Plan the course's period paint and furniture (deterministic, once per course). */
export function planRoadMarks(input: RoadPlanInput): RoadPlan {
  const { course, districtAt, oneWay } = input;
  const start = course.circuit ? 0 : course.poses[0]!.p, end = course.circuit ? course.length : course.poses.at(-1)!.p;
  const apart = (a: number, b: number) => {
    const d = Math.abs(a - b);
    return course.circuit ? Math.min(d, course.length - d) : d;
  };
  // Marks keep off the start line of a circuit too (their buckets do not wrap).
  const inside = (p: number) => p > start + 1 && p < end - 1;
  const turnAt = (p: number) => {
    const a = poseAt(course, p - 15).heading, b = poseAt(course, p + 15).heading;
    return Math.atan2(Math.sin(b - a), Math.cos(b - a));
  };
  const district = (p: number, side: RoadSide): PeriodDistrict => districtAt ? districtAt(course.circuit ? ((p % course.length) + course.length) % course.length : p, side) : 'town';
  const mountainAt = (p: number) => {
    const l = district(p, 1), r = district(p, -1);
    return (WILD.has(l) && !TOWN.has(r)) || (WILD.has(r) && !TOWN.has(l));
  };
  const bridges = input.bridges.map(b => {
    const half = (b.half ?? 11) + (b.mountainSpans || b.rail === 'giboshi' ? 0 : 4);
    return [b.p - half, b.p + half] as const;
  });
  const onBridge = (p: number, margin = 0) => bridges.some(([a, b]) => apart(p, (a + b) / 2) < (b - a) / 2 + margin);

  // Corners: the peaks of the turn over 30 m on a 5 m grid (as the period city finds its hairpins), one a turn (peaks
  // closer than 40 m are one turn's, the sharpest kept). A turn past 100 degrees is a hairpin wherever it lies; on the
  // mountain a turn past 70 degrees is one too, less a bend; in town a corner (a junction the course turns at).
  const corners: { p: number; turn: number; kind: 'corner' | 'hairpin' | 'bend' }[] = [];
  for (let p = Math.ceil((start + 20) / 5) * 5; p < end - 20; p += 5) {
    const t = turnAt(p);
    if (Math.abs(t) < .8 || Math.abs(turnAt(p - 5)) > Math.abs(t) || Math.abs(turnAt(p + 5)) >= Math.abs(t)) continue;
    const kind = Math.abs(t) >= 1.75 ? 'hairpin' : mountainAt(p) ? Math.abs(t) >= 1.2 ? 'hairpin' : 'bend' : 'corner';
    const last = corners.at(-1);
    if (last && p - last.p < 40 && Math.sign(last.turn) === Math.sign(t)) {
      if (Math.abs(t) > Math.abs(last.turn)) corners[corners.length - 1] = { p, turn: t, kind };
      continue;
    }
    corners.push({ p, turn: t, kind });
  }
  const nearCorner = (p: number, reach: number) => corners.some(c => apart(c.p, p) < reach);
  const nearCrossing = (p: number, reach: number) => input.crossings.some(c => apart(c + 2, p) < reach);
  const straight = (p: number, reach: number) => {
    for (let q = p - reach; q <= p + reach; q += 10) if (Math.abs(turnAt(q)) > .22) return false;
    return true;
  };

  const marks: RoadMark[] = [];
  const reserved: [number, number][] = [];
  const free = (a: number, b: number) => reserved.every(([c, d]) => apart((a + b) / 2, (c + d) / 2) > (b - a) / 2 + (d - c) / 2 + 12);
  const reserve = (a: number, b: number) => reserved.push([a, b]);
  /** The progress a mark covers, lettering (and stop bar or box) included. */
  const span = (word: RoadWord, p: number, travel: RoadSide): [number, number] => {
    const near = word === WORD.bus ? BUS_BOX.from : 0;
    const far = word === WORD.bus ? BUS_BOX.to : WORD_LENGTH[word] + (word === WORD.stop ? STOP_BAR.gap + STOP_BAR.width : 0);
    return travel > 0 ? [p + near, p + far] : [p - far, p - near];
  };
  const sides = (travel: RoadSide): RoadSide[] => oneWay ? [1, -1] : [travel];

  // 止まれ before each town corner, in each approach.
  for (const c of corners) {
    if (c.kind !== 'corner' || Math.abs(c.turn) > 1.75 || !(TOWN.has(district(c.p, 1)) || TOWN.has(district(c.p, -1)))) continue;
    for (const travel of (oneWay ? [1] : [1, -1]) as RoadSide[]) {
      const bar = c.p - travel * 13, p = bar - travel * (STOP_BAR.gap + WORD_LENGTH[WORD.stop]);
      const [a, b] = span(WORD.stop, p, travel);
      if (!inside(a) || !inside(b) || nearCrossing((a + b) / 2, 45) || onBridge((a + b) / 2, 8) || !free(a, b)) continue;
      reserve(a, b);
      for (const side of sides(travel)) marks.push({ word: WORD.stop, p, side, travel });
    }
  }

  // Bus stops along the kerb of a built-up side, some 450 m apart.
  for (const travel of (oneWay ? [1] : [1, -1]) as RoadSide[]) {
    const side = travel;
    let last = -Infinity;
    for (let k = Math.ceil((start + 60) / 8); k * 8 < end - 60; k++) {
      const p = k * 8;
      if (p - last < 450 || markHash(k, side, 31) > .3) continue;
      const [a, b] = span(WORD.bus, p, travel);
      if (![a, (a + b) / 2, b].every(q => TOWN.has(district(q, side)))) continue;
      if (!straight((a + b) / 2, 20) || nearCorner((a + b) / 2, 55) || nearCrossing((a + b) / 2, 50) || onBridge((a + b) / 2, 25) || !free(a, b)) continue;
      reserve(a, b); last = p;
      marks.push({ word: WORD.bus, p, side, travel });
    }
  }

  // The speed numerals in each direction: soon after the limit changes, then every 400 m or so.
  for (const travel of (oneWay ? [1] : [1, -1]) as RoadSide[]) {
    let last = -Infinity, lastZone = -1, changed = -Infinity;
    const from = Math.ceil((start + 30) / 10), to = Math.floor((end - 30) / 10);
    for (let i = 0; i <= to - from; i++) {
      const k = travel > 0 ? from + i : to - i, p = k * 10;
      const zone = mountainAt(p) ? 1 : 0;
      if (zone !== lastZone) { lastZone = zone; changed = i * 10; }
      const due = i * 10 - last > 400 || (changed > last && i * 10 - changed > 40);
      if (!due) continue;
      const word = zone ? WORD.thirty : WORD.forty;
      const [a, b] = span(word, p, travel);
      if (!inside(a) || !inside(b) || !straight((a + b) / 2, 20) || nearCorner((a + b) / 2, 45) || nearCrossing((a + b) / 2, 60) || onBridge((a + b) / 2, 10) || !free(a, b)) continue;
      reserve(a, b); last = i * 10;
      for (const side of sides(travel)) marks.push({ word, p, side, travel });
    }
  }

  // The zone row.
  const buckets = Math.max(1, Math.min(8192, Math.ceil(end / MARK_BUCKET) + 1));
  const zones = new Uint8Array(buckets * 4);
  const paired = !oneWay && input.route ? DOUBLE_LINES[input.route] : undefined;
  for (let k = 0; k < buckets; k++) {
    const p = (k + .5) * MARK_BUCKET;
    const mountain = mountainAt(p), cell = Math.floor(p / 192), h = markHash(cell, 17);
    let centre: number = CENTRE.double;
    if (!nearCorner(p, 70) && !nearCrossing(p, 70) && !onBridge(p, 20)) {
      centre = mountain ? h < .3 ? CENTRE.single : h < .5 ? CENTRE.passLeft : h < .7 ? CENTRE.passRight : CENTRE.dashed
        : h < .4 ? CENTRE.double : h < .75 ? CENTRE.single : h < .875 ? CENTRE.passLeft : CENTRE.passRight;
    }
    const width = poseAt(course, p).width;
    zones[k * 4] = paired && p >= paired[0] && p < paired[1] ? CENTRE.double : centre;
    zones[k * 4 + 1] = (SHOPPING.has(district(p, 1)) ? 1 : 0) | (SHOPPING.has(district(p, -1)) ? 2 : 0);
    zones[k * 4 + 2] = mountain || onBridge(p) && corners.some(c => c.kind !== 'corner') ? 1 : 0;
    zones[k * 4 + 3] = width < 5.2 ? (LIDDED.has(district(p, 1)) ? 1 : 0) | (LIDDED.has(district(p, -1)) ? 2 : 0) : 0;
  }

  // Furniture.
  const furniture: RoadFurniture[] = [];
  for (const m of marks) if (m.word === WORD.bus) furniture.push({ kind: 'bus-stop', p: m.p + m.travel * (BUS_BOX.to - 1.5), side: m.side, travel: m.travel });
  // Delineators on the guard rail of the mountain roads: every 20 m, 10 m through the bends.
  for (let p = Math.ceil((start + 5) / 10) * 10; p < end - 5; p += 10) {
    if (!mountainAt(p) || onMountainDeck(input.bridges, p) || (Math.abs(turnAt(p)) < .3 && (p / 10) % 2)) continue;
    for (const side of [-1, 1] as RoadSide[]) furniture.push({ kind: 'delineator', p, side, travel: oneWay ? 1 : side, orange: oneWay && side < 0 });
  }
  // Chevrons round the outside of the mountain bends; a curve mirror at the hairpin's peak where the city has none.
  for (const c of corners) {
    if (c.kind === 'corner' || Math.abs(c.turn) < 1) continue;
    const side: RoadSide = c.turn > 0 ? -1 : 1;
    // The numbered Iroha bends already carry a kana board, mirror and reflectors.
    // Leave room around them, with two direction boards visible on the approach.
    const iroha = input.route === 'irohazaka-1986' && oneWay;
    const offsets = iroha ? [[-15, 1], [-5, 1], [10, 1]]
      : oneWay ? [[-20, 1], [-15, 1], [-10, 1], [-5, 1], [5, 1], [10, 1], [15, 1]]
      : [[-22, 1], [-17, 1], [-12, 1], [-6, 1], [6, -1], [12, -1], [17, -1], [22, -1]];
    for (const [d, travel] of offsets) if (inside(c.p + d!)) {
      const at = c.p + d!;
      const board = input.markers?.find(m => m.side === side && apart(m.p, at) < (iroha ? 3 : .8));
      if (iroha && board) continue;
      furniture.push({ kind: 'chevron', p: board ? board.p + 1 : at, side, travel: travel as RoadSide, ...(iroha ? { compact: true } : {}) });
    }
    if (c.kind === 'hairpin' && !input.cityMirrors?.(c.p)) furniture.push({ kind: 'mirror', p: c.p, side, travel: 1 });
  }
  // Kilometre posts every 100 m on the left, the figure counted from the course's start (200 m past 128 posts).
  const step = (end - start) / 100 > 128 ? 200 : 100;
  for (let p = Math.ceil((start + 50) / step) * step; p < end - 20; p += step) {
    if (onBridge(p, 5) || nearCrossing(p, 12) || nearCorner(p, 10) || marks.some(m => m.word === WORD.bus && apart(m.p, p) < 25)) continue;
    // The 16 m shopping lamps share every fourth hundred-metre station.
    const at = p % 16 === 0 && SHOPPING.has(district(p, 1)) ? p + .7 : p;
    furniture.push({ kind: 'km-post', p: at, side: 1, travel: 1, label: (p / 1000).toFixed(1) });
  }
  const custom = input.customFurniture;
  return { marks, zones, buckets, furniture: custom ? furniture.filter(f => !custom(f.p, f.side)) : furniture, bridges, corners };
}

/**
 * The marks and zones as one float texture's rows (RGBA a 16 m bucket): row 0 the left side's lettering, row 1 the
 * right side's (progress where it starts, word + 1, travel, 0), row 2 the zone. A mark fills every bucket it reaches.
 */
export function roadMarkRows(plan: RoadPlan): Float32Array {
  const n = plan.buckets, data = new Float32Array(n * 3 * 4);
  for (let k = 0; k < n; k++) data[(0 * n + k) * 4] = data[(1 * n + k) * 4] = -1e6;
  for (const m of plan.marks) {
    const row = m.side > 0 ? 0 : 1;
    const near = m.word === WORD.bus ? BUS_BOX.from : 0;
    const far = m.word === WORD.bus ? BUS_BOX.to : WORD_LENGTH[m.word] + (m.word === WORD.stop ? STOP_BAR.gap + STOP_BAR.width : 0);
    const a = m.travel > 0 ? m.p + near : m.p - far, b = m.travel > 0 ? m.p + far : m.p - near;
    for (let k = Math.max(0, Math.floor((a - 1) / MARK_BUCKET)); k <= Math.floor((b + 1) / MARK_BUCKET) && k < n; k++) {
      const i = (row * n + k) * 4;
      data[i] = m.p; data[i + 1] = m.word + 1; data[i + 2] = m.travel; data[i + 3] = 0;
    }
  }
  for (let k = 0; k < n; k++) for (let c = 0; c < 4; c++) data[(2 * n + k) * 4 + c] = plan.zones[k * 4 + c]!;
  // A bridge's expansion joints, at each end of its deck, in the left row's fourth channel (p + 1; 0 none), in each
  // bucket the 60 cm joint touches.
  for (const [a, b] of plan.bridges) for (const e of [a, b]) {
    for (let k = Math.floor((e - .4) / MARK_BUCKET); k <= Math.floor((e + .4) / MARK_BUCKET); k++) if (e >= 0 && k >= 0 && k < n) data[k * 4 + 3] = e + 1;
  }
  return data;
}
