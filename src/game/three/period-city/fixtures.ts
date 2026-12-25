import type { PeriodApproach } from './layout';

type Bridge = { readonly p: number; readonly half?: number; readonly mountainSpans?: number; readonly rail?: string };

/** The mountain decks have parapets in place of roadside poles and reflectors. */
export function onMountainDeck(bridges: readonly Bridge[], p: number): boolean {
  return bridges.some(b => (b.mountainSpans || b.rail === 'concrete' || b.rail === 'giboshi') && Math.abs(p - b.p) < (b.half ?? 11) + 1);
}

export function approachAt<T extends PeriodApproach>(sites: readonly T[], p: number, side: number, margin: number) {
  for (const site of sites) {
    if (site.side === side && site.approach && Math.abs(p - site.p - (site.approachOffset ?? 0)) < site.approach / 2 + margin) return site;
  }
  return undefined;
}

/** Leave the through path clear from a zebra to the shops behind it. Stand the
 * lamp just beside the crossing so the landing still gets the lamp's light.
 * Wider paved approaches and bridge decks use no pole at this station. */
export function fixtureStation(p: number, side: number, crossings: readonly number[],
  bridges: readonly Bridge[], sites: readonly PeriodApproach[], lap = 0): number | null {
  if (onMountainDeck(bridges, p) || approachAt(sites, p, side, .4)) return null;
  for (const start of crossings) {
    const delta = p - start;
    const along = lap ? delta - lap * Math.round(delta / lap) : delta;
    if (along >= -.5 && along <= 4.5) return p - along + (along < 2 ? -2 : 6);
  }
  return p;
}
