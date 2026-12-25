import type { CityMeshBuilder } from './geometry';
import { stain } from './komorebi';
import type { PeriodLot } from './layout';

export const roofFittings = ['karahafu', 'chidori', 'raintray'] as const;
export type RoofFitting = typeof roofFittings[number];
export const isRoofFitting = (name: string): name is RoofFitting => roofFittings.some(part => part === name);

/** Follow the recessed doorway, including inns whose noren sits well off
 * centre. Keep the brass tips inside the end bay and the road clear. */
export function innCanopy(b: CityMeshBuilder, lot: PeriodLot, door: number): void {
  if (!b.joinery || lot.row !== 1 || lot.roadFront || lot.width < 14 || lot.clearance < 3.12) return;
  if (lot.width < 21 && (lot.seed >>> 2) % 3 === 2) return;
  const room = lot.width / 2 - Math.abs(door) - .94;
  const span = Math.min(room / 2.14, .92 + (lot.seed % 6) * .027);
  if (span < .8) return;
  b.joinery('karahafu', door, 3.12, -1.66, span, 1, stain(lot));
}

/** Hang the trough off the upper cedar fascia. The attic crib rests on
 * the pitched roof, whose edge moves with the depth of the house. */
export function merchantRoof(b: CityMeshBuilder, lot: PeriodLot, eaves: number, sign: boolean): boolean {
  const { width, seed } = lot;
  if (!b.joinery || lot.row !== 1 || lot.roadFront || width < 5 || lot.clearance < 2.7) return false;
  const wood = stain(lot);
  b.joinery('raintray', 0, 5.23, -1.1, (width + .16) / 7, 1, wood);
  if (sign || seed % 3 !== 0 || lot.depth < 6) return false;
  const x = ((seed >>> 3) % 3 - 1) * width * .059;
  return b.joinery('chidori', x, eaves + .088, -.772, Math.min(width * .134, 1.14), .92 + (seed % 5) * .04, wood);
}
