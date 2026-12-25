import { pachinkoEntrance } from './period-city/hall-front';
import type { PeriodDistrict, PeriodLot } from './period-city/layout';
import type { TreeKind } from './real/nature-trees';

/** Shared limits of the paved verge on the outside of れ. */
export const KUROKAMIDAIRA = { from: 4980, apex: 4995, to: 5033, level: 1.84 };

// The road, district and grove limits come from the route plans. Individual trees,
// gaps and species shares are estimates, stable across laps, seeks and pool reuse.
const layers = { avenue: 11, flowering: 23, wood: 47, ridge: 73 };
function sample(n: number): number {
  n = Math.imul(n ^ n >>> 16, 0x7feb352d);
  n = Math.imul(n ^ n >>> 15, 0x846ca68b);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}

export function plantingSite(station: number, side: number, layer: keyof typeof layers) {
  const n = station * 256 + (side > 0 ? 128 : 0) + layers[layer];
  return {
    shift: sample(n) * 2 - 1, depth: sample(n + 1), growth: sample(n + 2),
    yaw: sample(n + 3) * 2 * Math.PI, gap: sample(n + 4), species: sample(n + 5),
  };
}

/** Index only the halls with sliding doors once per course. Test the actual
 * staggered tree position to keep a 4.5 m approach clear on that pavement. */
export function hallTreeGaps(lots: readonly PeriodLot[], lap = 0) {
  const doors = lots.filter(pachinkoEntrance);
  return (p: number, side: number) => {
    for (const door of doors) {
      if (door.side !== side) continue;
      const delta = p - door.p;
      if (Math.abs(lap ? delta - lap * Math.round(delta / lap) : delta) < 2.25) return true;
    }
    return false;
  };
}

/** The signal is 1.2 m before the zebra, whose painted border ends at +4.2 m. */
export function kerbCrossingClear(crossings: readonly number[], p: number, reach: number, lap = 0): boolean {
  for (const start of crossings) {
    const delta = p - start;
    const along = lap ? delta - lap * Math.round(delta / lap) : delta;
    if (along + reach >= -1.4 && along - reach <= 4.2) return false;
  }
  return true;
}

/** The two rows along Yamashita Park have about 93 sites each. Stretch only this
 * part of the 15 m planting grid. A viewer crossing either end keeps the same
 * sites in view, and the seed and spacing beyond the avenue stay unchanged. */
export function avenueSpacing(route: string, parkStart = 2190) {
  if (route !== 'arcade-1') return undefined;
  const length = 3030 - 2190, sites = 93, pitch = 15;
  const extra = sites - length / pitch, expanded = sites * pitch;
  const convert = (p: number, from: number, to: number) => p <= parkStart ? p
    : p >= parkStart + from ? p + (to - from) : parkStart + (p - parkStart) * to / from;
  return {
    grid: (p: number) => convert(p, length, expanded),
    road: (p: number) => convert(p, expanded, length),
    seed: (station: number, p: number) => p >= parkStart + length ? station - extra : station,
    // The freight viaduct stands behind the narrow kerb strip. Keep the same
    // clearance checks as elsewhere and slide away from the 22 m lamp stations.
    kerb: (p: number, shift: number, lamps: number) => {
      if (p < parkStart || p >= parkStart + length) return undefined;
      const at = Math.max(parkStart, Math.min(parkStart + length - .01, p + shift * .55));
      const lamp = Math.round(at / lamps) * lamps, delta = at - lamp;
      return { p: Math.abs(delta) < 2 ? lamp + (delta < 0 ? -2 : 2) : at, clearance: 1.4, radius: 1.15 };
    },
  };
}

/** Ginkgo on both sides of Yamashita Park-dōri and on Kyoto's main avenues.
 * The short shopping frontages have more gaps. */
export function avenueTree(route: string, p: number, district: PeriodDistrict | undefined, gap: number): 'ginkgo' | 'keyaki' | undefined {
  if (route === 'arcade-1') {
    if (p >= 2190 && p < 3030 && (district === 'park' || district === 'office')) return 'ginkgo';
    if (district === 'park') return undefined; // former naval housing at Honmoku
  }
  if (route === 'nara-1986') {
    // Sanjō and Sarusawa remain open to Kōfuku-ji. A few ginkgo beside Daibutsu-ike.
    if (district === 'pond' && p >= 2370 && p <= 2540) return gap < .32 ? 'ginkgo' : undefined;
    if (district !== 'government') return undefined;
  }
  if (route === 'kyoto-1986' && (p < 2010 || p >= 7548) &&
    (district === 'office' || district === 'town' || district === 'kanda')) return gap < .93 ? 'ginkgo' : undefined;
  switch (district) {
    case 'office': case 'government': return gap < .94 ? 'ginkgo' : undefined;
    case 'kanda': return 'keyaki';
    case 'nikko': return route === 'kyoto-1986' && gap < .56 ? 'keyaki' : undefined;
    case 'town': return gap < .35 ? 'keyaki' : undefined;
    case 'residential': return gap < .24 ? 'keyaki' : undefined;
    default: return undefined;
  }
}

/** Inside the authored flowering sectors. Nikkō has individual wild cherries
 * and the villa gardens, while Tokyo's Chidorigafuchi is a planted walk. */
export function floweringDensity(route: string, district: PeriodDistrict | undefined): number {
  if (route === 'arcade-2') return district === 'park' ? .47 : district === 'forest' ? .19 : district === 'rural' ? .09 : 0;
  if (route === 'tokyo-1986') return district === 'moat' ? 1 : 0;
  if (route === 'nara-1986' && district === 'park') return .11;
  switch (district) {
    case 'pond': return 0;
    case 'park': case 'temple': return .49;
    case 'forest': return .83;
    default: return .27;
  }
}

/** Open parkland and planted hills have different canopy cover. In the port
 * the only woods are on the Yamate bluff and within the seafront park. */
export function woodlandDensity(route: string, p: number, district: PeriodDistrict | undefined, far: boolean, side?: number): number {
  // Hayabusachō has hand-planted gardens and paved approaches in open-ground.ts.
  if (route === 'tokyo-1986' && district === 'park' && p >= 1990 && p < 2215) return 0;
  // Brief clearings on the left give a view of the two hillside inns from the
  // loop. The opposite bank and the hairpins above remain continuous forest.
  if (route === 'nara-1986' && side === 1 && (Math.abs(p - 4135) < 10 || Math.abs(p - 4220) < 14)) return 0;
  if (route === 'nara-1986' && district === 'temple' && p < 1310) return 0;
  // Keep the paved bays at Kurokamidaira (left) and Akechidaira (right)
  // open without clearing the opposite hillside or the woods beyond them.
  if (route === 'irohazaka-1986' && !far) {
    if (side === 1 && p >= KUROKAMIDAIRA.from && p <= KUROKAMIDAIRA.to) return 0;
    if (side === -1 && district === 'rural' && p >= 7080) return 0;
  }
  // The river falls away to the driver's right in the Hayakawa gorge,
  // and to the left below the Sannai hill along the Daiya.
  if (district === 'forest' && (route === 'arcade-0' && side === -1
    || route === 'arcade-2' && side === 1 && p >= 1920 && p < 2440)) return far ? .84 : .63;
  if (route === 'arcade-1') {
    if (district === 'park' && p < 4000 && !far) return .38;
    return district === 'town' && p >= 3290 && p < 4160 ? .76 : 0;
  }
  switch (district) {
    case 'pond': case 'quay': case 'harbour': case 'freight-yard': return 0;
    case 'park':
      if (route === 'nara-1986' && p >= 5580) return 0; // Wakakusa's grass summit
      return far ? .31 : .45;
    case 'shrine': case 'temple': return .56;
    case 'moat': return far ? .88 : .65;
    case 'forest': return .94;
    default: return far ? .8 : .47;
  }
}

export interface WoodlandStand {
  readonly conifer: number;
  readonly green: number;
  readonly maple: number;
}

/** Shared across the verge, near trees and hillside. The road reaches 900 and
 * 1,000 m at the two change points. The onset of colour varies from grove to
 * grove even on the same contour. See world/research/forests-1986.md. */
export function irohazakaStand(p: number, side: number): WoodlandStand {
  const id = Math.floor(p / 57) * 2 + (side > 0 ? 1 : 0);
  const climb = Math.min(1, Math.max(0, (p - 1050) / (2370 - 1050)));
  const conifer = .32 - .21 * climb + (sample(id) - .5) * .20;
  const warmth = sample(id + 521);
  // Shares of the broadleaf crowns. A few stands turn early below Umagaeshi's
  // first bends, with pockets of green lasting into the upper hairpins.
  const green = (.13 + .47 * (1 - climb)) * (.42 + 1.12 * warmth);
  const maple = .16 + .46 * sample(id + 1447);
  return { conifer, green, maple };
}

/** Exposed shoulder before Akechidaira. Blend back into the full-height
 * woods at the parking apron, away from the sightline towards Nantai. */
export function irohazakaVista(p: number): number {
  const t = Math.max(0, Math.min(1, (p - 6780) / 110, (7080 - p) / 64));
  return t * t * (3 - 2 * t);
}

/** A second stand of low maples on the exposed shoulder after the break. */
export function irohazakaCanopy(p: number): number {
  return Math.min(1, Math.max(irohazakaVista(p), (6780 - p) / 180));
}

/** The first two rows see more sun than the mountainside behind them. Most
 * of the roadside maples have turned, with pockets of late oak below the
 * first bends. At the approach to the station the rows give way to the
 * woodland mix. Keep each stand rooted in the same 57 m planting cell. */
export function irohazakaVerge(p: number, side: number): WoodlandStand {
  const stand = irohazakaStand(p, side);
  const open = irohazakaCanopy(p);
  return {
    conifer: stand.conifer,
    green: stand.green * (1 - .88 * open),
    maple: stand.maple + (.61 - .45 * stand.maple) * open,
  };
}

/** The same roll always picks the same site. The flowering layer favours
 * maples along the edge of the woods, where no tall conifers are planted. */
export function autumnCrown(stand: WoodlandStand, roll: number, edge = false) {
  if (roll < stand.green) return 'oak';
  const share = edge ? .26 + stand.maple : stand.maple;
  return roll < stand.green + (1 - stand.green) * share ? 'maple' : 'beech';
}

/** Mix by stand as well as individual. The mountain pools use sugi for
 * conifers and oak for green broadleaves. See world/research/forests-1986.md.
 * The pine template is available in the near pool only. */
export function woodlandTree(route: string, p: number, side: number, district: PeriodDistrict | undefined,
  far: boolean, autumn: boolean, species: number): TreeKind {
  if (!far && district === 'park' && (route === 'nara-1986' || route === 'kyoto-1986' && p > 8000
    || route === 'tokyo-1986' && side > 0) && species < .78) return 'pine';
  if (route === 'irohazaka-1986') {
    const { conifer, maple } = irohazakaStand(p, side);
    if (species < conifer) return 'sugi';
    if (!autumn) return 'oak';
    return species < conifer + (1 - conifer) * maple ? 'maple' : 'beech';
  }
  const stand = sample(Math.floor(p / 57) * 2 + (side > 0 ? 1 : 0));
  let cedar = .13;
  if (route === 'arcade-0') {
    // Evergreen broadleaves below Tōnosawa, mixed stands on the upper slopes.
    cedar = .53;
    if (district === 'forest') cedar = p < 1350 ? .10 : side < 0 ? .17 : .31;
  } else if (route === 'arcade-2') {
    // The old cedars are on the shrine side of the river.
    cedar = p >= 1740 && p < 2440 ? .77 : .42;
    if (district === 'forest' && side > 0 && p >= 1920 && p < 2440) cedar = .16;
  } else if (route === 'aizu-wakamatsu-1986' && p >= 6932) cedar = .58;
  else if (route === 'nara-1986' && district === 'forest') cedar = .34;
  if (species < cedar + (stand - .5) * .49) return 'sugi';
  return autumn ? (species < .76 ? 'maple' : 'beech') : 'oak';
}
