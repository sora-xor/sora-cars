import { isRealPicture } from '../graphics';
import type { CityMeshBuilder } from './geometry';
import { yardLevel, type GroundSampler } from './forecourts';
import { stain } from './komorebi';
import { hashInts, type PeriodLot } from './layout';

export const suzukazeFittings = ['umemaku', 'wagasa', 'komodaru'] as const;
export type SuzukazeFitting = typeof suzukazeFittings[number];
export const isSuzukaze = (name: string): name is SuzukazeFitting => suzukazeFittings.some(part => part === name);

const colours = ['#344974', '#943045', '#386563', '#593861', '#a13925'] as const;

/** Tie the drop to the cap, with the hem short of the sill. The white
 * resist, ochre trim and scarlet knots keep their original pigment. */
export function galleryCloth(b: CityMeshBuilder, lot: PeriodLot, x: number, top: number, z: number,
  width: number, side?: 1): void {
  if (!isRealPicture() || !b.joinery || width < 1.61) return;
  const seed = hashInts(lot.seed, 121);
  b.joinery('umemaku', x, top, z, Math.min(1.21, width / 2.06), .89 + (seed % 5) * .032,
    colours[(seed >>> 6) % colours.length]!, side);
}

/** The stand fits on the right end of the outer granite tread. The
 * lit 旅館 sign and shoe chest occupy the opposite jamb. */
export function loanUmbrellas(b: CityMeshBuilder, lot: PeriodLot, door: number): void {
  if (isRealPicture() && !lot.blockedForecourt && hashInts(lot.seed, 777) % 5 !== 0)
    b.joinery?.('wagasa', door + 1.094, .119, -.371, 1, 1, stain(lot));
}

/** Use a single existing planter space for the local brewer's display.
 * The legs reach below the plinth on sloping sections of the street. */
export function shopCask(b: CityMeshBuilder, lot: PeriodLot, x: number, z: number, terrain?: GroundSampler): boolean {
  if (!isRealPicture() || lot.row !== 1 || lot.roadFront || lot.blockedForecourt || lot.character === 'gion' ||
      (lot.district !== 'nikko' && lot.district !== 'onsen') || hashInts(lot.seed, 623) % 5 !== 0) return false;
  const foot = (u: number, v: number) => yardLevel(lot, terrain, x + u, z + v);
  const y = terrain ? Math.min(foot(-.24,-.24), foot(.24,-.24), foot(-.24,.24), foot(.24,.24)) : -.1;
  return !!b.joinery?.('komodaru', x, y - .022, z, 1, 1, stain(lot));
}
