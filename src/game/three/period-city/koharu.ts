import { isRealPicture } from '../graphics';
import { yardLevel, type GroundSampler } from './forecourts';
import type { CityMeshBuilder } from './geometry';
import { exposedEnd } from './hashira';
import { stain } from './komorebi';
import type { PeriodLot } from './layout';

export const koharuFittings = ['kissamado', 'ramunebako', 'sakabako'] as const;
export type KoharuFitting = typeof koharuFittings[number];
export const isKoharu = (name: string): name is KoharuFitting => koharuFittings.some(part => part === name);

/** The two outer screens leave a full opening over the brass sill.
 * Keep the counter in that one bay, its valance below the 2.71 m eave. */
export function coffeeWindow(b: CityMeshBuilder, lot: PeriodLot, trade: string, face: number, a: number, c: number) {
  if (!isRealPicture() || !b.joinery || !exposedEnd(lot) || c - a < 1.8) return false;
  const corner = lot.typology === 'house' && lot.clearance > 4.8;
  if (!corner && trade !== 'kissaten' && trade !== 'bookshop' && trade !== 'buns') return false;
  return b.joinery('kissamado', face + lot.side * .034, .49, (a + c) / 2, (c - a - .03) / 2.2, .97, stain(lot), lot.side);
}

/** The cold case faces up the street from a menu stand. Delivery cases
 * sit by the other jamb, in the planter space, with their stamps streetward. */
export function drinks(b: CityMeshBuilder, lot: PeriodLot, trade: string, x: number, z: number,
  model: 'ramunebako' | 'sakabako', terrain?: GroundSampler): boolean {
  if (!isRealPicture() || !b.joinery || lot.row !== 1 || lot.blockedForecourt || lot.roadFront || lot.character === 'gion' ||
      (lot.district !== 'nikko' && lot.district !== 'onsen')) return false;
  const cooler = model === 'ramunebako';
  if (cooler ? trade !== 'sushi' && trade !== 'sweets' && trade !== 'buns'
    : trade !== 'sushi' && trade !== 'yakitori' && trade !== 'soba' && trade !== 'brewery') return false;
  const dx = cooler ? .3 : .28, dz = cooler ? .38 : .2;
  if (z + lot.clearance - dz < 1.12 || z + dz > -.94 || b.frontage?.obstructed(x, z, cooler ? .51 : .35)) return false;
  const foot = (u: number, v: number) => yardLevel(lot, terrain, x + u, z + v);
  const y = terrain ? Math.min(foot(-dx, -dz), foot(dx, -dz), foot(-dx, dz), foot(dx, dz)) : -.1;
  return b.joinery(model, x, y - .004, z, 1, 1, stain(lot), cooler ? lot.side : undefined);
}
