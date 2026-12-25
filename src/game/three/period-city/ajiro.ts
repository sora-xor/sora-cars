import { yardLevel, type GroundSampler } from './forecourts';
import type { CityMeshBuilder } from './geometry';
import { stain } from './komorebi';
import { innLobby } from './tategu';
import type { PeriodLot } from './layout';

export const shopFittings = ['hikido', 'marumado', 'sudare'] as const;
export type ShopFitting = typeof shopFittings[number];
export const isShopFitting = (name: string): name is ShopFitting => shopFittings.some(part => part === name);

function streetLevel(lot: PeriodLot): boolean {
  return lot.row === 1 && !lot.roadFront && lot.clearance >= 2.48;
}

/** A successful placement needs the full-depth recess behind its sliders. */
export function innThreshold(b: CityMeshBuilder, lot: PeriodLot, door: number, terrain?: GroundSampler): boolean {
  if (!streetLevel(lot) || !b.joinery?.('hikido', door, 0, 0, 1, 1, stain(lot))) return false;

  innLobby(b, lot, door);

  // The granite threshold sits at the high end of the building plinth.
  // Sample the pavement at the door and under both corners of the stair
  // so the lower courses run into the hill even on a falling street.
  const edge = -.565, tread = .278, sill = .119;
  const grade = (x: number, z: number) => terrain ? yardLevel(lot, terrain, x, z) : -.1;
  const count = Math.min(6, Math.floor((lot.clearance - 1.69) / tread),
    Math.max(0, Math.round((sill - grade(door, edge)) / .164) - 1));
  const lip = edge - count * tread;
  const bottom = Math.min(0, grade(door, lip));
  const base = Math.min(bottom, grade(door - 1.48, lip), grade(door + 1.48, lip)) - .21;
  const colour = b.colour.clone();
  b.tint('#605a55').box('stone', door - 1.47, door + 1.47, base, .025, edge + .014, .012, 'bk');
  for (let i = 1; i <= count; i++) {
    const z = edge - i * tread, top = sill + (bottom - sill) * i / (count + 1);
    const half = 1.23 + .025 * i;
    b.tint('#736b63').box('stone', door - half, door + half, base, top - .03, z, z + tread + .022, 'bk');
    b.tint('#b7a994').box('stone', door - half - .019, door + half + .019, top - .048, top, z - .019, z + tread + .01, 'bk');
    b.tint('#554840').box('metal', door - half + .02, door + half - .02, top - .004, top + .003, z + .035, z + .052, 'bk');
  }
  b.colour.copy(colour);
  return true;
}

/** Fit the display to the *window* beside the sliding door. Mount the
 * rebated sill over the old rail, keeping the room visible through it. */
export function dressWindow(b: CityMeshBuilder, lot: PeriodLot, left: number, right: number,
  sill: number, head: number, z: number, pick: number, display: boolean): void {
  if (!b.joinery || !streetLevel(lot)) return;
  const span = right - left, height = head - sill;
  if (span < 1.64 || height < 1.55 || sill > .6) return;
  const x = (left + right) * .5, wood = stain(lot);
  if (display && span >= 2.13 && span <= 3.82) {
    const width = Math.min(3.26, span - .09);
    if (b.joinery('marumado', x, sill, z - .303, width / 2.72, height / 1.96, wood)) return;
  }
  // Restrict the rolled edge to the upper part of the window. Wide bays
  // have two independently lifted blinds on the same lintel.
  const n = span > 3.62 ? 2 : 1, pitch = span / n;
  for (let i = 0; i < n; i++) {
    const drop = .62 + ((pick >>> (i * 5)) % 6) * .105;
    b.joinery('sudare', left + pitch * (i + .5), head, z - .25, (pitch - .125) / 2.41, drop, wood);
  }
}
