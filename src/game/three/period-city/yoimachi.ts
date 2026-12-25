import { isRealPicture } from '../graphics';
import type { CityMeshBuilder } from './geometry';
import { stain } from './komorebi';
import type { PeriodLot } from './layout';

export const yoimachiFittings = ['yumakado', 'aonami', 'sushikan', 'yukanban'] as const;
export type YoimachiFitting = typeof yoimachiFittings[number];
export const isYoimachi = (name: string): name is YoimachiFitting => yoimachiFittings.some(part => part === name);

function mountainStreet(lot: PeriodLot): boolean {
  return isRealPicture() && lot.row === 1 && !lot.roadFront && lot.character !== 'gion' &&
    lot.clearance >= 2.49 && (lot.district === 'nikko' || lot.district === 'onsen');
}

/** Keep the tenant's own word on both faces. The bracket passes back
 * through the pier above the fascia. Missing kits keep the flat board. */
export function tradeBox(b: CityMeshBuilder, lot: PeriodLot, word: string, x: number, y: number,
  width: number, height: number): boolean {
  if (!mountainStreet(lot) || width < .56 || height < .98) return false;
  const fitting = word === '寿司' ? 'sushikan' : word === '喫茶' ? 'yukanban' : null;
  if (!fitting || !b.joinery) return false;
  // The long end of the bracket points into the wall on both sides
  // of the street. Its back plate sits at x=.804 in the Blender mesh.
  // Keep the lettering out in front of the timber pier. The lower eaves
  // of Nikkō and the café awning need a shorter pair of hangers.
  const scale = .84, rise = lot.district === 'nikko' || fitting === 'yukanban' ? .79 : .86;
  return b.joinery(fitting, x, y, -.804 * scale, scale, rise * height / 1.168, stain(lot), 1);
}

/** Place the carved lintels on the long wing only. Leave room for the
 * stone entrance lights and the projecting roof over the main door. */
export function lanternBank(b: CityMeshBuilder, lot: PeriodLot, door: number) {
  if (!mountainStreet(lot) || !b.joinery || lot.width < 14 || lot.clearance < 3.24) return;
  const side = door < 0 ? 1 : -1, end = lot.width * .5 - 1.9;
  const room = end - side * door - 4.85;
  if (room < 0) return;
  const count = room > 4.9 ? 2 : 1, step = 3.46;
  const start = end - Math.min(1.42, (room - (count - 1) * step) / 2);
  for (let i = 0; i < count; i++)
    b.joinery('yumakado', side * (start - i * step), 3.006, -1.858, 1, 1, stain(lot));
}

/** Hang the cotton between the two reed shades on the exposed return,
 * or on a short shop front without space for a second hanging cloth. */
export function waveCloth(b: CityMeshBuilder, lot: PeriodLot, start: number, end: number,
  y: number, wall: number, depth: number, side: -1 | 0 | 1, count: number) {
  if (!mountainStreet(lot) || !b.joinery || y >= 4) return;
  if (side && side === lot.side && lot.typology === 'house' && lot.clearance > 4.8) {
    b.joinery('aonami', wall + side * (depth + .129), y + 1.013, end * .5,
      Math.min(1.26, end / 6.4), 1, stain(lot), side);
  } else if (!side && count <= 2 && lot.typology === 'shophouse') {
    b.joinery('aonami', (start + end) * .5, y + 1.013, wall - depth - .129,
      Math.min(1.16, (end - start) / 4.4), 1, stain(lot));
  }
}
