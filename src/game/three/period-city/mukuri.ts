import { isRealPicture } from '../graphics';
import type { CityMeshBuilder } from './geometry';
import { stain } from './komorebi';
import { hashInts, type PeriodLot } from './layout';

export const mukuriFittings = ['mukuriyane', 'tatekoshi', 'udegi'] as const;
export type MukuriFitting = typeof mukuriFittings[number];
export const isMukuri = (name: string): name is MukuriFitting => mukuriFittings.some(part => part === name);

/** The roof meets the upper fascia. A projecting drip and two braces
 * extend further out over the gallery. Keep projecting shop signs and
 * rain hoppers at the ends of the building clear. */
export function upperGallery(b: CityMeshBuilder, lot: PeriodLot, level: number) {
  if (!isRealPicture() || !b.joinery || lot.row !== 1 || lot.roadFront || lot.character === 'gion' ||
      (lot.district !== 'nikko' && lot.district !== 'onsen') || lot.clearance < 2.98) return;
  const wood = stain(lot), half = lot.width * .5, side = lot.side;
  const seed = hashInts(lot.seed, 1986, 743) >>> 0;
  const house = lot.typology === 'house', inn = lot.typology === 'ryokan', shop = lot.typology === 'shophouse';
  const gap = lot.realFlankGap?.[side < 0 ? 0 : 1] ?? 0;
  // The terrace on the exposed end wraps around the corner. Its long
  // centre window, the downpipe and the middle curtain remain open.
  const long = Math.min(lot.depth - .36, 8.2);
  if (gap >= 1.45 && long >= 5.88 && (shop || house || inn)) {
    const x = side * (half + .781);
    for (const z of [1.04, long - .88]) {
      if (z > 2 && !house && seed % 3 === 0) continue;
      b.joinery('tatekoshi', x, level + .023, z, 1, .984, wood, side);
    }
  }

  if (inn && lot.width >= 14 && lot.clearance >= 3.36) {
    const bays = Math.round(lot.width / 2.6), pitch = lot.width / bays;
    const x = side * (half - pitch * 2);
    // Sit the central vent between rooms and preserve the end bay
    // for the projecting sign. The tiled gallery runs under the sill.
    b.joinery('mukuriyane', x, level + 2.615, -1.558, pitch / 2.59, .925, wood);
    for (const post of [x - pitch, x + pitch])
      b.joinery('tatekoshi', post, level + .05, -1.319, 1, 1.11, wood);
    return;
  }

  if (house && lot.width >= 8.7 && gap >= 1.45) {
    // Overlap the copper hood at the street corner. The existing gable
    // and ridge of the long roof still return into the side street.
    const x = side * (half - 2.667);
    b.joinery('mukuriyane', x, level + 2.334, -1.119, 1.04, .903, wood);
    b.joinery('tatekoshi', side * (half - .792), level + .041, -1.229, 1, 1.014, wood);
    return;
  }

  if (!shop) return;
  // Broad three-storey shops get a gabled centre over the lower
  // balcony. The shorter hoods have paired ceramic line insulators.
  if (lot.storeys >= 3 && lot.width > 7.04 && gap < 1.45) {
    b.joinery('mukuriyane', 0, level + 2.333, -1.227, Math.min(lot.width / 6.57, 1.24), .8, wood);
  } else if (lot.width <= 5.51 || gap >= 1.45 || seed % 3 === 1) {
    const width = Math.min(lot.width - .15, 5.68);
    b.joinery('udegi', 0, level + 2.221, -1.141, width / 4.533, 1, wood);
  }
}
