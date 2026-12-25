import { isRealPicture } from '../graphics';
import type { CityMeshBuilder } from './geometry';
import { stain } from './komorebi';
import { hashInts, type PeriodLot } from './layout';

export const amadareFittings = ['hanaakari', 'amadoi', 'shusui', 'misu'] as const;
export type AmadareFitting = typeof amadareFittings[number];
export const isAmadare = (name: string): name is AmadareFitting => amadareFittings.some(part => part === name);

function mountainStreet(lot: PeriodLot) {
  return isRealPicture() && lot.row === 1 && !lot.roadFront && lot.character !== 'gion' &&
    lot.clearance >= 2.49 && (lot.district === 'nikko' || lot.district === 'onsen');
}

/** The web stops behind the handrail. The roll and two cords sit another
 * 17 cm forward of the head, leaving the fanlight visible between reeds. */
export function reedShade(b: CityMeshBuilder, lot: PeriodLot, x: number, y: number, z: number,
  width: number, drop: number, side?: -1 | 1): boolean {
  if (!mountainStreet(lot) || width < 1.61 || width > 2.93 || drop < .52) return false;
  return !!b.joinery?.('misu', x, y, z, width / 2.156, Math.min(1.12, drop), stain(lot), side);
}

/** A single exposed end faces the approach. Clip three lengths of
 * gutter to the existing tile returns, then run the outlet down the
 * corner post to the lower eave. Keep the middle room open. */
export function rainGallery(b: CityMeshBuilder, lot: PeriodLot, wall: number, long: number, level: number) {
  if (!mountainStreet(lot) || !b.joinery) return;
  const wood = stain(lot), s = lot.side, pitch = long / 3;
  const run = (long + .24) / 3, lip = wall + s * .704, y = level + 2.14;
  const pick = hashInts(lot.seed, 2501);
  // Two independently raised shades, with the side facing the road
  // unrolled farther. Leave a single shorter shade on narrow returns.
  const pair = (lot.typology === 'house' && lot.clearance > 4.8) || (long >= 8 && lot.width < 5.5);
  for (const i of [0, 2]) {
    if (i !== (pick & 2) && !pair) continue;
    const drop = (pair && i === 0 ? .839 : .557) + .079 * ((pick >>> (i + 7)) % 4);
    reedShade(b, lot, wall + s * .444, y - .17, pitch * (i + .5), pitch - .337, drop, s);
  }
  for (let i = 0; i < 3; i++)
    if (!b.joinery('amadoi', lip, y - .036, run * (i + .5) - .12, run / 2.4, 1, wood, s)) return;
  b.joinery('shusui', lip, y - .036, -.031, 1, (y - .036 - 2.874) / 2.128, wood, s);
}

/** At the inns, one end has a tall projecting sign and the other takes
 * the three suspended shades. Keep the collector hard against the post
 * and discharge over the lower pent roof. */
export function rainHead(b: CityMeshBuilder, lot: PeriodLot, y: number, z: number) {
  if (mountainStreet(lot) && lot.typology === 'ryokan' && y > 5 && lot.width > 8)
    b.joinery?.('shusui', lot.side * (lot.width * .5 - .123), y, z - .011, 1, (y - 3.268) / 2.128, stain(lot));
}

/** Replace only the lantern at an existing hook. The gallery lamps
 * have a long carved return that enters the building's timber lintel. */
export function bronzeLamp(b: CityMeshBuilder, lot: PeriodLot, x: number, y: number, z: number, side?: -1 | 1) {
  if (!mountainStreet(lot)) return false;
  return !!b.joinery?.('hanaakari', x, y, z, 1, side ? .94 : 1, stain(lot), side);
}
