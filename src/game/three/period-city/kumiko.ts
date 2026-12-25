import type { CityMeshBuilder } from './geometry';
import { mountainCourt, mountainHouse } from './house-court';
import { stain } from './komorebi';
import type { PeriodLot } from './layout';
import { paintedFront } from './painted-shops';

export const courtFittings = ['yakuimon', 'itabei', 'shoin', 'chatansu'] as const;
export type CourtFitting = typeof courtFittings[number];
export const isCourtFitting = (name: string): name is CourtFitting => courtFittings.some(part => part === name);
export const teaDisplays = new Set(['lacquer', 'pottery', 'incense', 'ochaya', 'tofu', 'tea', 'wagashi']);

/** The roof spans the path without lowering the lintel. Keep stone lanterns
 * on smaller sites, where a full ridge would crowd the corner. */
export function fitCourt(b: CityMeshBuilder, lot: PeriodLot, gate: number, z: number): boolean {
  if (!b.joinery || !mountainCourt(lot) || lot.width < 9) return false;
  const wood = stain(lot);
  if (!b.joinery('yakuimon', gate, 0, z, 1, 1, wood)) return false;
  const end = lot.width / 2 + .4, height = .89 + .032 * ((lot.seed >>> 9) % 4);
  for (const [start, stop] of [[-end, gate - 1.12], [gate + 1.12, end]] as const) {
    const n = Math.ceil((stop - start) / 2.35), pitch = (stop - start) / n;
    for (let i = 0; i < n; i++)
      b.joinery('itabei', start + pitch * (i + .5), 0, z - .111, pitch / 1.849, height, wood);
  }
  return true;
}

export function fitShoin(b: CityMeshBuilder, lot: PeriodLot): boolean {
  return !!(mountainHouse(lot) && b.joinery?.('shoin', lot.width * .2725, .062, -.182,
    lot.width * .275 / 2.39, 2.25 / 2.42, stain(lot)));
}

/** Fit the shelf between the jambs, proud of the shallow rail that guards
 * dining rooms. The three open bays still look into the painted room. */
export function fitShelf(b: CityMeshBuilder, lot: PeriodLot, left: number, right: number,
  sill: number, head: number, z: number): boolean {
  const span = right - left, height = head - sill;
  return !!(lot.row === 1 && !lot.roadFront && lot.clearance >= 2.49 && span >= 1.87 && span <= 3.16 &&
    height >= 1.53 && height <= 2.43 && sill < .6 &&
    b.joinery?.('chatansu', (left + right) / 2, sill, z, (span - .055) / 2.32, height / 1.818, stain(lot)));
}

/** On the solid parts of the facade: a weatherboard dado, raised
 * vertical battens and a darker, recessed band below the projecting eave. */
export function weatherboards(b: CityMeshBuilder, lot: PeriodLot, left: number, right: number): void {
  const span = right - left;
  if (span < .28) return;
  const count = Math.ceil(span / (.205 + .042 * ((lot.seed >>> 12) % 3)));
  const wood = stain(lot);
  paintedFront(b, 'boards', left, right, .145, 2.49, -.112);
  b.tint('#35242b').box('metal', left, right, 2.301, 2.54, -.18, 0, 'bkt');
  b.tint('#55403a').box('stone', left, right, -.05, .268, -.181, 0, 'bk');
  b.tint(wood);
  for (const y of [.294, .882, 2.299]) b.box('metal', left, right, y, y + .058, -.216, -.113, 'k');
  for (let i = 0; i < count; i++) {
    const x = left + span * (i + .5) / count;
    b.box('metal', x - .029, x + .029, .342, 2.322, -.185, -.102, 'bkt');
  }
}
