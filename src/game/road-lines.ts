import type { RoadSection } from './road-sections';

export const LINE_COLOUR = { white: '#d7ccc0', yellow: '#d9bb7d' } as const;

/** Give the paint a break at a junction instead of cutting across the lane. */
export function continuousLines(a: RoadSection, b: RoadSection): boolean {
  return a.lanes === b.lanes && a.oneWay === b.oneWay && Math.abs(a.edge - b.edge) <= 1 && Math.abs(a.inner - b.inner) <= 1;
}

/** Draw a 5 m slice with the same lateral offsets in Pixel, Clean and both Canvas projections.
 * Each end of a stripe follows its own cross section as the carriageway tapers. */
export function paintRoadLines(a: RoadSection, b: RoadSection, dash: boolean,
  line: (from: number, to: number, colour: keyof typeof LINE_COLOUR) => void): void {
  if (!continuousLines(a, b) || a.lanes === 1) return;
  for (const side of [-1, 1]) line(side * a.edge, side * b.edge, 'white');
  if (a.oneWay) {
    if (dash) line(0, 0, 'white');
    return;
  }
  if (!a.inner && !b.inner) line(0, 0, 'yellow');
  const count = a.lanes / 2;
  for (const side of [-1, 1]) {
    if (a.inner || b.inner) line(side * a.inner, side * b.inner, 'yellow');
    if (dash) for (let i = 1; i < count; i++) {
      line(side * (a.inner + a.pitch * i), side * (b.inner + b.pitch * i), 'white');
    }
  }
}
