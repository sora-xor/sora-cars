/**
 * Cross-sections of the roads driven in 1986. Stations are metres from the
 * start (one street lap, the entire unrolled Arcade run). Widths exclude
 * pavements. See world/research/road-widths-1986.md for evidence and estimates.
 */
import { shinkoStation, type ArcadeRoadRevision } from './arcade-geography';

export interface RoadSection {
  /** 1 denotes a street without a centre line, including shared lanes. */
  lanes: 1 | 2 | 4 | 6 | 8;
  oneWay: boolean;
  /** Offsets from the axis to the outside line and median or tram reservation. */
  edge: number;
  inner: number;
  /** Lane width from the median out. The kerb lane takes any remainder. */
  pitch: number;
}

// The running lanes and the whole paved width differ on roads with loading
// strips, shoulders, trams and medians. Use full widths here, in metres.
type Section = readonly [from: number, paved: number, lanes: RoadSection['lanes'], running: number, median?: number, oneWay?: boolean, insideLane?: number];
const profiles: Readonly<Record<string, readonly Section[]>> = {
  'arcade-0': [
    [0, 9, 2, 6.5], [460, 7, 1, 4, 0, true], // Yumoto, Asahi-bashi uphill deck
    [520, 7, 2, 6], [620, 5.8, 2, 5.5], [765, 7, 2, 6],
    [935, 8, 2, 6.5], [1340, 7, 2, 6], [4290, 8, 2, 6.5], [4630, 7, 2, 6],
    [5700, 8, 2, 6.5],
  ],
  'arcade-1': [
    [0, 16, 4, 13, 1], [650, 9, 2, 6.5], [1030, 8, 2, 7], // Honchō, Bankoku, pier
    [shinkoStation(1640), 10, 2, 7], [shinkoStation(2190), 15, 4, 13],
    [shinkoStation(4500), 16, 4, 13, 1], [shinkoStation(6450), 10, 2, 7],
  ],
  'arcade-2': [
    [0, 10, 2, 6.5], [1830, 8, 2, 6.5], [1875, 5.7, 2, 5.5], // Tarō-sugi
    [1930, 7, 2, 6], [2515, 8, 2, 6.5],
  ],
  'tokyo-1986': [
    [0, 22, 6, 19.5, 1], [620, 16, 4, 13, 1], [1220, 19, 6, 17.5, .5], // Yasukuni, Uchibori
    [1805, 24, 8, 22.75, .5], [2280, 14, 4, 12.5, .5], // Route 20, Diet
    [3200, 24, 8, 22, 1], [3745, 22, 6, 19.5, 1], // Sakurada, Hibiya
    [5930, 15, 4, 13, .5], [6250, 12, 4, 11.5], [6903, 22, 6, 19.5, 1],
  ],
  'irohazaka-1986': [[0, 8, 2, 7, 0, true]],
  'aizu-wakamatsu-1986': [
    [0, 7, 1, 4, 0, true], [960, 7, 2, 6], [1175, 6.5, 2, 5.5],
    [1740, 7.5, 2, 6], [2730, 9, 2, 7], [3325, 10, 2, 7],
    [3920, 8, 2, 6.5], [7535, 5, 1, 4.5], [7670, 3, 1, 3],
  ],
  'kyoto-1986': [
    [0, 16, 4, 13, 1], [115, 20.3, 4, 13.1, 2], // Shiokōji, Karasuma
    [1945, 15, 4, 13.3, .7, false, 3.25], [3535, 14, 4, 13], // Shijō, Higashiōji
    [4160, 14, 2, 7, 6], [5100, 12, 2, 7], // Keishin tracks, Keage
    [5488, 10, 2, 6.5], [6528, 15, 4, 13, .5], // Okazaki, Marutamachi
    [9342, 24, 6, 19.5, 2], [12691, 16, 4, 13, 1], // Horikawa, Shiokōji
  ],
  'nara-1986': [
    [0, 7.6, 2, 6], [155, 6, 1, 3.5, 0, true], // JNR crossing, Sanjō
    [1045, 8, 2, 6], [1445, 9, 2, 6.5], [2240, 5, 1, 4.5], // park, Tōdai-ji
    [3050, 6.6, 2, 6], // Wakakusa climb
  ],
};

function sectionIndex(rows: readonly Section[], p: number): number {
  let i = 0;
  while (i + 1 < rows.length && rows[i + 1]![0] <= p) i++;
  return i;
}

/** Join changes of cross-section with a taper, so the rails, AI and tyres
 * use continuous edges even where the street changes at a junction. */
function pavedWidth(rows: readonly Section[], p: number): number {
  const i = sectionIndex(rows, p);
  for (let j = Math.max(1, i); j <= Math.min(i + 1, rows.length - 1); j++) {
    const [from, after] = rows[j]!, before = rows[j - 1]![1];
    const radius = Math.max(15, Math.abs(after - before) * 4);
    if (Math.abs(p - from) <= radius) return before + (after - before) * ((p - from + radius) / (2 * radius));
  }
  return rows[i]![1];
}

export function arcadeHalfWidth(trackId: number, progressM: number): number {
  return pavedWidth(profiles[`arcade-${trackId}`]!, progressM) / 2;
}

export function streetHalfWidthMm(id: string, progressMm: number, original: number): number {
  const rows = profiles[id];
  // Preserve the wider apron at Akechidaira and the separate delivery route.
  return rows && id !== 'irohazaka-1986' ? Math.round(pavedWidth(rows, progressMm / 1000) * 500) : original;
}

/** Use the actual available width, including on older and native tracks.
 * Drop a pair of lanes on a taper before squeezing lanes below 2.75 m. */
export function roadSection(id: string, progressM: number, halfWidthM: number, revision?: ArcadeRoadRevision): RoadSection {
  // Sections use the 1986 pier alignment. The original road takes a longer
  // route through the yards, so its junctions occur at different distances.
  if (id === 'arcade-1' && !revision) progressM = shinkoStation(progressM);
  const rows = profiles[id], row = rows?.[sectionIndex(rows, progressM)];
  let lanes = row?.[2] ?? (halfWidthM >= 6 ? 4 : 2);
  const oneWay = row?.[5] ?? false;
  const outer = Math.max(0, halfWidthM - .1);
  const inner = Math.min((row?.[4] ?? 0) / 2, Math.max(0, outer - lanes * 2.75 / 2));
  while (lanes > 2 && outer - inner < lanes * 2.75 / 2) lanes = lanes === 8 ? 6 : lanes === 6 ? 4 : 2;
  if (lanes === 2 && outer < 2.75) lanes = 1;
  const running = lanes === row?.[2] ? row[3] : lanes * 3.25;
  const edge = Math.min(outer, inner + running / 2);
  // On Shijō the inner lane is 3.25 m and buses get an extra 15 cm at the kerb.
  const pitch = Math.min(row?.[6] ?? Infinity, (edge - inner) * 2 / lanes);
  return { lanes, oneWay, edge, inner, pitch };
}
