import { isRealPicture } from '../graphics';
import type { CityMeshBuilder } from './geometry';
import { stain } from './komorebi';
import { hashInts, type PeriodLot } from './layout';

export const asahiFittings = ['demado', 'tsuribi'] as const;
export type AsahiFitting = typeof asahiFittings[number];
export const isAsahi = (name: string): name is AsahiFitting => asahiFittings.some(part => part === name);

/** The back edge of the copper hood bites into the outer sash. Keep a
 * clear centre onto the existing room and leave both posts in place. */
export function lightBay(b: CityMeshBuilder, lot: PeriodLot, x: number, sill: number, wall: number,
  width: number, height: number, side?: 1): boolean {
  return !!(isRealPicture() && width >= 1.87 && width <= 2.84 && height >= 1.51 &&
    b.joinery?.('demado', x, sill, wall, width / 2.294, height / 1.757, stain(lot), side));
}

/** A short row on the first balcony. Project the lamps beyond the
 * balusters so their bottoms clear the handrail. Keep both the blade
 * sign and the occupied centre rooms clear, even on narrow approaches. */
export function eaveLamps(b: CityMeshBuilder, lot: PeriodLot, y: number, lip: number): void {
  if (!isRealPicture() || !b.joinery || y < 5 || lot.width < 5 || lot.clearance + lip < 1.63) return;
  const inn = lot.typology === 'ryokan', seed = hashInts(lot.seed, 1986, 350);
  if (!inn && (lot.typology !== 'machiya' || seed % 3 !== 0)) return;
  const x = -lot.side * (lot.width / 2 - (inn ? 1.41 : 1.27));
  b.joinery('tsuribi', x, y - .136, lip + .041, .92 + .04 * (seed % 4), inn ? 1 : .85, stain(lot));
}
