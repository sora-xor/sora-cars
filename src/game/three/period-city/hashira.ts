import type { CityMeshBuilder } from './geometry';
import { stain } from './komorebi';
import type { PeriodLot } from './layout';

export const gableFittings = ['hafu', 'hisashi', 'tsumado'] as const;
export type GableFitting = typeof gableFittings[number];
export const isGableFitting = (name: string): name is GableFitting => gableFittings.some(part => part === name);

/** A full roof return can only project into the wide alley on the approach
 * side. The inns have deeper bargeboards of their own. */
export function exposedEnd(lot: PeriodLot): boolean {
  return lot.row === 1 && !lot.roadFront && lot.character !== 'gion' &&
    (lot.district === 'onsen' || lot.district === 'nikko') && lot.clearance >= 2.49 &&
    (lot.typology === 'house' || lot.typology === 'machiya' || lot.typology === 'shophouse') &&
    lot.storeys > 1 && (lot.realFlankGap?.[lot.side < 0 ? 0 : 1] ?? 0) >= 1.45 &&
    lot.depth >= 6.1 && lot.depth < 11.8;
}

/** The model's outer tiles run from the dropped eave to the ridge.
 * Match both ends to CityMeshBuilder.gableRoof, including the asymmetric
 * shop fronts where the roof starts behind a false parapet. */
export function fitBargeboard(b: CityMeshBuilder, lot: PeriodLot, h: number, rise: number,
  overhang: number, front = 0): boolean {
  if (!b.joinery || !exposedEnd(lot)) return false;
  const run = (lot.depth - front) * .5 + overhang;
  const drop = rise * overhang / run;
  if (run > 6.42 || rise + drop < 1.46) return false;
  return b.joinery('hafu', lot.side * lot.width * .5, h - drop, (lot.depth + front) * .5,
    run / 4.2, (rise + drop) / 2.1, stain(lot), lot.side);
}

/** The painted rooms start just behind the first track. Keep the central
 * bay clear so a driver sees past the adjacent screens into the house. */
export function fitAlley(b: CityMeshBuilder, lot: PeriodLot, wall: number, long: number, level: number): boolean {
  if (!b.joinery || !exposedEnd(lot)) return false;
  const side = lot.side, pitch = long / 3, wood = stain(lot);
  const outer = wall + side * .147;
  for (const i of [0, 2]) {
    const z = (i + .5) * pitch + .02, width = (pitch - .21) / 2.16;
    // The first shop bay and the lanterns have their own fittings.
    if (i === 2 || lot.typology === 'house')
      b.joinery('tsumado', outer, .49, z, width, 1, wood, side);
    b.joinery('tsumado', outer, level + .25, z, width, 1.88 / 2.30, wood, side);
  }
  return b.joinery('hisashi', wall, level + 2.14, long * .5, (long + .28) / 7.12, 1, wood, side);
}
