import type { CityMeshBuilder } from './geometry';
import { galleryCloth } from './suzukaze';
import { waveCloth } from './yoimachi';
import { rainHead } from './amadare';
import { eaveLamps } from './asahi';
import { stain } from './komorebi';
import { hashInts, type PeriodLot } from './layout';

export const galleryFittings = ['kouran', 'nokigawara', 'himaku', 'ishidoro'] as const;
export type GalleryFitting = typeof galleryFittings[number];
export const isGalleryFitting = (name: string): name is GalleryFitting => galleryFittings.some(part => part === name);

function street(lot: PeriodLot): boolean {
  return lot.row === 1 && !lot.roadFront && lot.clearance >= 2.49 && lot.character !== 'gion' &&
    (lot.district === 'nikko' || lot.district === 'onsen');
}

/** The joints between the rails are half a bay from the centre post.
 * Both ends of each run land on the building's existing corner posts. */
export function fitRail(b: CityMeshBuilder, lot: PeriodLot, start: number, end: number,
  y: number, wall: number, depth: number, side: -1 | 0 | 1): boolean {
  if (!b.joinery || !street(lot) || end - start < 3.8) return false;
  const wood = stain(lot), count = Math.max(2, Math.round((end - start) / 2.16));
  const pitch = (end - start) / count;
  for (let i = 0; i < count; i++) {
    const centre = start + (i + .5) * pitch;
    if (!b.joinery('kouran', side ? wall + side * depth : centre, y, side ? centre : wall - depth,
      pitch / 2.16, 1, wood, side || undefined)) return false;
  }
  waveCloth(b, lot, start, end, y, wall, depth, side, count);
  // Tie between the capped posts. Keep the end bays for signs and planters.
  const roll = hashInts(lot.seed, 662);
  if (!side && count >= 3 && y < 4 && lot.typology !== 'house' && roll % 3 !== 0) {
    const x = start + (1 + (roll >>> 4) % (count - 1)) * pitch;
    if (Math.abs(x) < lot.width / 2 - 2.36)
      galleryCloth(b, lot, x, y + 1.031, wall - depth - .047, pitch - .25);
  }
  return true;
}

/** Rolled tile stops follow the projecting fascia above the first gallery.
 * The lower pent roof at the inns already has its own kawara mesh. */
export function fitTiles(b: CityMeshBuilder, lot: PeriodLot, y: number, z: number): void {
  if (!b.joinery || !street(lot)) return;
  const width = lot.width + .2, n = Math.max(2, Math.round(width / 2.52)), pitch = width / n;
  for (let i = 0; i < n; i++) {
    const x = (i + .5) * pitch - width / 2;
    if (!b.joinery('nokigawara', x, y, z - .006, pitch / 2.52, 1, stain(lot))) return;
  }
  rainHead(b, lot, y, z);
  eaveLamps(b, lot, y, z);
}

/** A short run of linen shades on the longer wing. The bamboo ends stay
 * inside the outer pier and clear of the gate lights and entrance canopy. */
export function innShades(b: CityMeshBuilder, lot: PeriodLot, door: number): void {
  if (!b.joinery || !street(lot)) return;
  const side = door < 0 ? 1 : -1, end = lot.width / 2 - .42;
  const space = end - side * door - 3.84;
  if (space < 1.88) return;
  const seed = hashInts(lot.seed, 609, 31) >>> 0;
  const count = Math.min(1 + seed % 3, Math.floor(space / 1.88));
  const pitch = Math.min(2.51, space / count), wood = stain(lot);
  const drop = (lot.district === 'nikko' ? .91 : .65) + .095 * ((seed >>> 4) % 4);
  for (let i = 0; i < count; i++) {
    const x = side * (end - (i + .5) * pitch);
    if (!b.joinery('himaku', x, 2.93, -.713, pitch / 2.14, drop, wood)) break;
  }
}

export function gateLantern(b: CityMeshBuilder, lot: PeriodLot, x: number): boolean {
  return !!(street(lot) && b.joinery?.('ishidoro', x, 0, -1.3, 1, 1, stain(lot)));
}
