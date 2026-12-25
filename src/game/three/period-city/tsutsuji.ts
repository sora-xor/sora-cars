import type { CityMeshBuilder } from './geometry';
import { galleryCloth } from './suzukaze';
import { stain } from './komorebi';
import { hashInts, type PeriodCityLayout, type PeriodLot } from './layout';
import { ladderRow } from './street-sprites';
import { supperHouse } from './yumoto-supper';

/** One occupied dining room per floor along Yumoto. Keep it in the
 * interior row of bays clear of the projecting sign and downpipe. */
export function diningBay(lot: PeriodLot, floor: number, bays: number): number {
  return lot.character === 'yumoto' && lot.district === 'onsen' && lot.row === 1 &&
    lot.clearance >= 2.49 && bays >= 3 && lot.width / bays >= 2.11 && floor <= 2
    ? 1 + (hashInts(lot.seed, 1986, 841) + floor) % (bays - 2) : -1;
}

function available(lot: PeriodLot, floor: number, bays: number, i: number, dining: boolean): boolean {
  // Supper galleries already have boxes in some of the unoccupied bays.
  if (dining) return (i + floor) % 3 !== 1 && !(hashInts(lot.seed, floor, i, 39) & 1);
  return i !== diningBay(lot, floor, bays);
}

/** The visitors and the flower boxes share a single plan. Reserve at most
 * one bay per inn. Keep the open doors visible and avoid the places taken
 * by the deep tea alcoves, dinner tables and lowered screens. */
function watchingBay(lot: PeriodLot, floor: number, bays: number, dining: boolean): number {
  const pick = hashInts(lot.seed, 327);
  if (floor !== (lot.storeys >= 3 && pick % 4 === 0 ? 2 : 1)) return -1;
  const shades = hashInts(lot.seed, 1986, 511);
  for (let j = 0; j < bays - 2; j++) {
    const i = 1 + ((pick >>> 5) + j) % (bays - 2);
    if (!available(lot, floor, bays, i, dining)) continue;
    if (!dining) {
      const view = hashInts(lot.seed, 1986, floor, i);
      if (view % 4 === 1 || (lot.district === 'onsen' && (view & 3) === 0)) continue;
    }
    if (lot.district === 'nikko' && hashInts(shades, floor, i) % 5 <= 1) continue;
    return i;
  }
  return -1;
}

interface InnGuest {
  p: number; x: number; y: number; z: number; yaw: number;
  row: number; phase: number; scale: number;
}

/** Use the building's frame and plinth height even on sloping, curving
 * approaches. These people stay under the eaves in both rain and sun. */
export function galleryGuests(layout: PeriodCityLayout): InnGuest[] {
  const guests: InnGuest[] = [];
  if (!(layout.street.nikkoStations || layout.street.hakone1986) || layout.street.raceCrowds === false) return guests;
  const cast = [['yukata-woman','yukata-man'], ['old-man','obaachan'], ['yukata-man','yukata-woman'],
    ['housewife','old-man'], ['yukata-woman','obaachan']] as const;
  for (const lot of layout.lots) {
    if (lot.row !== 1 || lot.typology !== 'ryokan' || lot.roadFront || lot.clearance < 2.49 ||
        (lot.district !== 'onsen' && lot.district !== 'nikko') || lot.character === 'gion') continue;
    const bays = Math.round(lot.width / 2.6);
    if (bays < 4) continue;
    const dining = supperHouse(lot), c = Math.cos(lot.yaw), s = Math.sin(lot.yaw);
    for (let floor = 1; floor <= 2; floor++) {
      const i = watchingBay(lot, floor, bays, dining);
      if (i < 0) continue;
      const pick = hashInts(lot.seed, i, 986), pair = pick % 3 !== 0;
      const outfits = cast[(pick >>> 3) % cast.length]!;
      const mid = lot.width * ((i + .5) / bays - .5);
      const y = lot.base + lot.rise + .1 + 3.2 + (floor - 1) * 2.9;
      for (let j = 0; j < (pair ? 2 : 1); j++) {
        const phase = (hashInts(pick, j, 719) % 997) / 997;
        const x = mid + (pair ? (j - .5) * .735 : .09), z = j === 0 ? -.748 : -.621;
        guests.push({
          p: lot.p, x: lot.x + x * c + z * s, y, z: lot.z - x * s + z * c,
          yaw: lot.yaw + Math.PI - lot.side * (.13 + phase * .31) + (j - .5) * .27,
          row: ladderRow(outfits[j]!), phase, scale: .941 + phase * .076,
        });
      }
    }
  }
  return guests;
}

/** The saddles clamp around the top rail between the wider posts. Leave
 * the end bays for the inn blade and downpipe and the entrance canopy clear. */
export function railGarden(b: CityMeshBuilder, lot: PeriodLot, floor: number, y: number,
  bays: number, deep: number, door: number, dining: boolean): void {
  if (!b.joinery || lot.row !== 1 || lot.roadFront || lot.clearance < 2.49 || floor > 2 || bays < 4) return;
  const width = lot.width - .14, pitch = width / bays;
  if (pitch < 1.97) return;
  const seed = hashInts(lot.seed, floor, 714);
  // Supper galleries already alternate diners with planted bays.
  // A small drop hangs outside a single dining rail below table level.
  if (dining) {
    for (let i = 1; i < bays - 1; i++) {
      const x = (i + .5) * pitch - width / 2;
      if ((i + floor) % 3 !== 1 || (floor === 1 && Math.abs(x - door) < 3.1)) continue;
      galleryCloth(b, lot, x, y + .95, -deep + .05, pitch - .36);
      break;
    }
  }
  const skipFlowers = floor > 1 && seed % 3 === 0;
  const inner = bays - 2, first = seed % inner;
  const guest = watchingBay(lot, floor, bays, dining);
  let remaining = skipFlowers ? 0 : floor === 1 && bays >= 7 ? 2 : 1;
  // Start on opposite sides of the building on successive attempts.
  const drape = !dining && (skipFlowers || (seed & 4) !== 0);
  for (let j = 0; j < inner && (remaining || drape); j++) {
    const i = 1 + (first + (j >> 1) + (j & 1) * Math.ceil(inner / 2)) % inner;
    const x = (i + .5) * pitch - width / 2;
    if (i === guest || (floor === 1 && Math.abs(x - door) < 3.1) || !available(lot, floor, bays, i, dining)) continue;
    // Any unclaimed bay can take a cloth below the rail. Never
    // replace an existing flower box or obscure a guest at the window.
    if (!remaining) {
      galleryCloth(b, lot, x, y + .95, -deep + .05, pitch - .27);
      break;
    }
    const roll = hashInts(seed, i);
    const span = Math.min((pitch - .32) / 1.55, .88 + (roll % 7) * .049);
    b.joinery('tsutsuji', x, y + .95, -deep + .05, span, .85 + ((roll >>> 4) % 8) * .049, stain(lot));
    remaining--;
  }
}
