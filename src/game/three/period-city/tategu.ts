import { isRealPicture } from '../graphics';
import type { CityMeshBuilder } from './geometry';
import { paintedFront } from './painted-shops';
import { galleryCloth, loanUmbrellas } from './suzukaze';
import { lightBay } from './asahi';
import { stain } from './komorebi';
import { hashInts, type PeriodLot } from './layout';

export const tateguFittings = ['yukimi', 'tsuridoro', 'hijiki', 'sodegaki', 'genkan'] as const;
export type TateguFitting = typeof tateguFittings[number];
export const isTategu = (name: string): name is TateguFitting => tateguFittings.some(part => part === name);

function roadside(lot: PeriodLot): boolean {
  return lot.row === 1 && !lot.roadFront && lot.clearance >= 2.49 && lot.character !== 'gion' &&
    (lot.district === 'nikko' || lot.district === 'onsen');
}

/** The sill is slightly wider than the two tracks. Keep both ends inside
 * the existing uprights. A clear pane below the paper and a central gap
 * look into the original room from both ends of the street. */
export function snowWindow(b: CityMeshBuilder, lot: PeriodLot, left: number, right: number,
  sill: number, head: number, wall: number, side?: -1 | 1): boolean {
  const width = right - left, centre = (left + right) / 2;
  if (!roadside(lot) || width < 1.59 || width > 3.14 || head - sill < 1.46) return false;
  // Only rooms without a table or a seated guest take this screen.
  if (!side && lot.typology === 'ryokan' && sill < 6.5 &&
      ((lot.district === 'nikko' && sill < 4 && lot.side * centre > lot.width / 2 - 2) ||
        hashInts(lot.seed, Math.round(centre * 10), Math.round(sill * 10)) % 3 !== 0) &&
      lightBay(b, lot, centre, sill, wall - .03, width, head - sill)) return true;
  return !!b.joinery?.('yukimi', side ? wall + side * .03 : centre, sill, side ? centre : wall - .03,
    width / 2.536, (head - sill) / 1.9, stain(lot), side);
}

/** A pair of projecting corbels under the pent roof. Place these on the
 * posts at the ends of the shop, away from the hooks for the chōchin. */
export function eaveEnds(b: CityMeshBuilder, lot: PeriodLot, soffit: number): void {
  if (!b.joinery || !roadside(lot) || lot.width < 4.3) return;
  for (const side of [-1, 1]) {
    // Closed party walls hide the rear corbel. Leave that joint to the
    // existing wall framing, keeping the open return on the near side.
    if (side !== lot.side && (lot.realFlankGap?.[side < 0 ? 0 : 1] ?? 0) < 1.45) continue;
    const x = side * (lot.width / 2 - .112);
    if (!b.joinery('hijiki', x, soffit, -.017, .89, .89, stain(lot))) break;
  }
}

/** Suspend the light from the underside of a projecting tie beam, at the
 * joint between rooms. The next bay stays unlit. One run per building,
 * offset from projecting signs and the guests in the centre of each bay. */
export function hangingLights(b: CityMeshBuilder, lot: PeriodLot, bays: number, soffit: number): void {
  if (!b.joinery || !roadside(lot) || bays < 2 || lot.width / bays < 1.91) return;
  const roll = hashInts(lot.seed, 1986, 1529), wood = stain(lot);
  const first = bays < 4 ? 1 : 1 + (roll & 1);
  for (let i = first; i < bays; i += 3) {
    const x = lot.width * (i / bays - .5);
    if (!b.joinery('hijiki', x, soffit, -.017, .91, .86, wood)) break;
    // On the inns the outer tenon carries the open ranma. The shorter
    // shoulder under the carved brace takes the lamp behind that post.
    const inner = lot.typology === 'ryokan';
    b.joinery('tsuridoro', x, soffit - (inner ? .35 : .19), inner ? -.648 : -1.013,
      1, .89 + .037 * ((roll >>> 5) % 4), wood);
  }
}

/** The wing fence closes off the end of a porch, opposite the blade sign.
 * Its outer post remains behind the downpipe and clear of the kerb. */
export function porchScreen(b: CityMeshBuilder, lot: PeriodLot, occupied: readonly [number, number] | null): void {
  if (!b.joinery || !roadside(lot) || lot.blockedForecourt || lot.width < 6 || lot.typology === 'house') return;
  const x = -lot.side * (lot.width / 2 - .129);
  if (occupied && x + .16 > occupied[0] && x - .16 < occupied[1]) return;
  const seed = hashInts(lot.seed, 1986, 338);
  if (lot.typology !== 'ryokan' && seed % 3 === 1) return;
  b.joinery('sodegaki', x, 0, -.021, 1, .91 + .03 * ((seed >>> 3) % 7), stain(lot));
}

// The second pair of shoji sits just in front of the tatami's far
// edge in art/ajiro/interior.py. The painted room begins there.
export const LOBBY_DEPTH = 1.865;

/** The shoe chest and the flowers stay at the front of the new passage. */
export function innLobby(b: CityMeshBuilder, lot: PeriodLot, door: number): void {
  if (!roadside(lot)) return;
  loanUmbrellas(b, lot, door);
  if (b.joinery?.('genkan', door, 0, 0, 1, 1, stain(lot))) {
    const rooms = ['lounge', 'tea', 'dining', 'corner'] as const;
    paintedFront(b, rooms[(lot.seed >>> 5) % rooms.length]!, door - 1.398, door + 1.398, .416, 2.657, LOBBY_DEPTH, .88);
  }
}

/** The station-square inn has a bespoke Blender model. Along Route 119
 * its seven bays face +X. Use the actual soffits rather than the regular
 * lot's storey spacing. The gabled return keeps its carriage porch. */
export function stationGallery(b: CityMeshBuilder, lot: PeriodLot): void {
  if (!isRealPicture() || !b.joinery) return;
  const wood = stain(lot);
  for (const [floor, top] of [[3.21, 5.74], [6.08, 8.61]] as const) {
    const first = floor === 3.21;
    for (let i = 0; i < 7; i++) {
      const centre = (i - 3) * 2.6;
      if (i % 3 === (first ? 1 : 0)) {
        b.joinery('yukimi', 5.62, floor + .226, centre, .929, .981, wood, 1);
      } else if (i % 2 === (first ? 0 : 1)) {
        b.joinery('tsuridoro', 6.05, top, centre + .419, 1, .952, wood, 1);
      } else {
        lightBay(b, lot, 5.62, floor + .226, centre, 2.33, 1.878, 1);
      }
    }
  }
  b.joinery('tsuribi', 0, 5.81, -10.41, 1.04, 1, wood);
  // The carriage porch breaks the centre of the lower rail. Tie
  // the first pair on the wings and the upper pair over the gable.
  for (const side of [-1, 1]) {
    galleryCloth(b, lot, side * 4.36, 4.27, -10.185, 2.42);
    galleryCloth(b, lot, side * 1.42, 7.14, -10.185, 2.42);
  }
  for (const [z, top] of [[-5.2, 4.27], [0, 4.27], [5.2, 4.27], [-2.6, 7.14], [2.6, 7.14]] as const)
    galleryCloth(b, lot, 6.285, top, z, 2.44, 1);
  b.joinery('wagasa', -1.45, .397, -10.214, 1, 1, wood);
  b.joinery('komodaru', 1.39, .397, -10.19, 1, 1, wood);
  for (const side of [-1, 1])
    b.joinery('tsuridoro', side * 3.76, 5.74, -9.97, 1, .94, wood);
  for (const z of [-7.8, -2.6, 2.6, 7.8])
    b.joinery('sodegaki', 5.57, .053, z - 1.28, 1, .94, wood, 1);
}
