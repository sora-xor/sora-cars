import { isRealPicture } from '../graphics';
import type { CityMeshBuilder } from './geometry';
import { supperHouse } from './yumoto-supper';
import { stain } from './komorebi';
import { hashInts, type PeriodLot } from './layout';

export const kogishiFittings = ['momijibachi', 'bonbori'] as const;
export type KogishiFitting = typeof kogishiFittings[number];
export const isKogishi = (name: string): name is KogishiFitting => kogishiFittings.some(part => part === name);

/** Furnish the end room on the approach. An inn has a deeper gallery
 * than a shop, with a flush floor and occasional blinds on the outer rail. */
export function galleryDisplay(b: CityMeshBuilder, lot: PeriodLot, level: number, seed: number) {
  if (!isRealPicture() || !b.joinery || lot.row !== 1 || lot.roadFront || lot.character === 'gion' ||
      (lot.district !== 'nikko' && lot.district !== 'onsen') || lot.clearance < 2.98) return;
  const inn = lot.typology === 'ryokan', shop = lot.typology === 'shophouse', house = lot.typology === 'house';
  // The two supper galleries have occupied tables or deep planters
  // in the outside bay where an ordinary inn has an empty deck.
  if (supperHouse(lot) || (!inn && !shop && !house)) return;
  const roll = hashInts(lot.seed, 1986, 941) >>> 0;
  if (!inn && roll % 5 === 1) return;
  const wood = stain(lot), side = lot.side, half = lot.width / 2;
  const pitch = lot.width / Math.max(3, Math.round(lot.width / 2.6));
  const bay = side > 0 ? Math.round(lot.width / 2.6) - 1 : 0;
  const shaded = inn && lot.district === 'nikko' && (hashInts(seed, 1, bay) >>> 0) % 5 <= 1;
  const y = level + (inn ? 0 : .04), z = inn ? (shaded ? -.526 : -.655) : -.627;
  const paired = inn || (!house && roll % 3 === 0 && lot.width > 5.8);
  const lamp = paired || (!house && roll % 2 === 0);
  const centre = half - (inn ? pitch / 2 : Math.min(1.63, half * .56));
  if (lamp)
    b.joinery('bonbori', side * (centre + (paired ? .436 : 0)), y, z, 1, 1, wood);
  if (!lamp || paired)
    b.joinery('momijibachi', side * (centre - (paired ? .391 : 0)), y, z, .9 + (roll % 7) * .027, 1, wood);
}
