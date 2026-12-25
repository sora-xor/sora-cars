import type { PeriodCityLayout, PeriodLot } from './layout';
import type { WindowSeat } from './engawa';

type SannaiModel = 'jinjaodo' | 'ishimon' | 'tarosugi' | 'daiya' | 'daiya-bed' | 'shinkyo' | 'shida' | 'root-bed';
export type StreetJoinery = import('./komorebi').Joinery | import('./hibara').RoofFitting | import('./ajiro').ShopFitting |
  import('./hashira').GableFitting | import('./kumiko').CourtFitting | import('./kairo').GalleryFitting |
  import('./tategu').TateguFitting | import('./suzukaze').SuzukazeFitting | import('./asahi').AsahiFitting | import('./koharu').KoharuFitting |
  import('./amadare').AmadareFitting | import('./yoimachi').YoimachiFitting |
  import('./mukuri').MukuriFitting | import('./kogishi').KogishiFitting | 'tsutsuji';
type RoadFitting = import('./nokiba').RoofPart | 'gantry' | 'linepost' | 'suzuran' | StreetJoinery;
export type RoadModel = RoadFitting | 'kyuyu' | 'hotaru' | WindowSeat | SannaiModel | 'machiya' | 'kura' | 'sound' | 'shop' | 'yuba' | 'coach' | 'shelter' | 'yatai' |
  'news' | 'belfry' | 'chozuya' | 'recess' | 'jizo' | 'outcrop' | 'lantern' | 'chochin' | 'pole' | 'ekimae' | 'miyage' | 'onsen' | 'ryokan' | 'yoru' | 'denwa' | 'ramune';
export type Front = Exclude<RoadModel, RoadFitting | 'kyuyu' | 'hotaru' | WindowSeat | SannaiModel | 'jizo' | 'outcrop' | 'lantern' | 'chochin' | 'pole' | 'ekimae' | 'miyage' | 'onsen' | 'ryokan' | 'yoru' | 'denwa' | 'ramune'>;
export type Route = 'tokyo' | 'kyoto' | 'nara' | 'aizu' | 'iroha' | 'hakone' | 'nikko';

/** The inn beside the station drive occupies a single second-row parcel.
 * Its doorway opens onto the square, perpendicular to the shop fronts. */
export function stationInn(lot: PeriodLot): boolean {
  return lot.row === 2 && lot.side === -1 && Math.abs(lot.p - 86.5) < .5 &&
    lot.typology === 'ryokan' && lot.storeys === 4 && lot.width >= 22.2 && lot.depth >= 13.84 &&
    !lot.style && !lot.realSign && !lot.blockedForecourt;
}

/** Opposite corner of the drive, behind the first row of inns. */
export function stationShop(lot: PeriodLot): boolean {
  return lot.row === 2 && lot.side === -1 && Math.abs(lot.p - 43.6) < .5 &&
    lot.typology === 'house' && lot.storeys === 2 && lot.width >= 10.5 && lot.depth >= 7.3 &&
    !lot.style && !lot.realSign && !lot.blockedForecourt;
}

/** Only the current local and Street alignments have these measured sites.
 * Both the ordinary and summer plans carry the same landmarks. */
export function roadRegion({ street, landmarks }: Pick<PeriodCityLayout, 'street' | 'landmarks'>): Route | undefined {
  if (street.hakone1986) return 'hakone';
  if (street.nikkoStations) return 'nikko';
  if (street.mountainWoods === 'irohazaka') return 'iroha';
  if (street.aizuStation) return 'aizu';
  if (street.realTowers) return 'tokyo';
  if (landmarks.some(l => l.kind === 'nara-station')) return 'nara';
  if (landmarks.some(l => l.kind === 'kyoto-station-1952')) return 'kyoto';
}

// Signed metres along the course. Positive stations pick a site on the left.
// Keep the lamp posts, landmarks, building order and junctions on their original grid.
const streets: Record<Route, Partial<Record<Front, readonly number[]>>> = {
  tokyo: {
    sound: [118, -6614], news: [-271, -1335, 3570, 6861],
    shelter: [-816, -2382, -3941, 6555], yatai: [-1134, -6917], recess: [156, -1387, 6535, 6743],
    shop: [60, 6709],
  },
  kyoto: {
    machiya: [-309, -872, 2702, 3227, -3530, 3753, -4102, 4397, -4715, 6812, 7432, 8231, 11793, 12103, -12527],
    kura: [-1036, -3934, 4837, -7427, 9795], sound: [-2501],
    news: [1968, -3129, 7358, -8741], yatai: [2079, 2564, 5599, 6838, 7505, 8844, 9567],
    chozuya: [5776, 1242], belfry: [9428], shelter: [-2349, 5044, 8736], recess: [6985, -7843, -9155],
    shop: [3463],
  },
  nara: {
    kura: [149, -358, 675, -1030, 2243], machiya: [-232, 435, 847, -1420, 2386],
    yatai: [-389, 745, 1042, 2537], news: [576], recess: [-641, -913],
    belfry: [2098], chozuya: [2459], shelter: [2612], coach: [2151],
    shop: [-14],
  },
  aizu: {
    kura: [78, -364, 772, -973, 1259, 1602, -1890, 2104, -2941, 3435, 4703, 5434, -5593, 6183, 7386],
    machiya: [1022, -1323, -1684, 3181, 5793], sound: [-550],
    belfry: [5111], chozuya: [4848, -5657], news: [-152, 1549, 6592],
    yatai: [414, -1086, 1833, 2708, -3315, 5562, 6347, 7094],
    coach: [2343], shelter: [659, -2367, 3576, 6849], recess: [-706, -1475, 2272, -3119, 5880, 7536],
    shop: [3210],
  },
  iroha: { recess: [-7143], yatai: [-7110] },
  hakone: {
    machiya: [-119, 156, -253, 364, 1128, 4586], kura: [103, -192, -330, -1134],
    recess: [-90, 332, -4362], yatai: [-395, 1183, -4554],
    shop: [-142, 4528],
  },
  nikko: {
    kura: [-156, 323, -444, 699, -984, 1203, -1414, 1580, -2562, 2880, 3259, 3631],
    machiya: [132, -297, 589, 847, 1087, 1396, -1679, 2636, -3180],
    news: [13], coach: [-2654, -3138], shelter: [3465, -4224], chozuya: [-3035, -3672],
    yatai: [407, -825, 1528, 2891, 3618], recess: [865, -1455, -3566],
    shop: [10, -2514],
    yuba: [101],
  },
};

function fits(lot: PeriodLot, model: Front): boolean {
  if (lot.row !== 1 || lot.realSign || lot.style || lot.blockedForecourt || lot.clearance < 2.8) return false;
  const shop = lot.typology === 'shophouse' || lot.typology === 'machiya';
  // Allow the fifth step on the upper Hakone street only where the wider
  // pavement leaves room in front of all four projecting step nosings.
  if (model === 'shop') return shop && lot.rise < (lot.clearance >= 3.2 ? .72 : .6)
    && lot.width >= 6.5 && lot.depth >= 7;
  if (model === 'sound' || model === 'machiya' || model === 'kura' || model === 'yuba')
    return shop && lot.rise < .6 && lot.width >= 7.1 && lot.depth >= 8.1;
  if (model === 'coach') return lot.typology === 'parking' && lot.width > 11 && lot.depth > 8 && lot.rise < .45;
  if (lot.typology !== 'parking' && !shop && lot.typology !== 'house') return false;
  return lot.rise < .85 && lot.depth >= 6.6 &&
    lot.width >= (model === 'news' || model === 'belfry' ? 7.35 : model === 'chozuya' ? 6.2 : 5.55);
}

export function assignFronts(lots: PeriodLot[], region: Route): void {
  const used = new Set<number>();
  for (const [model, stations] of Object.entries(streets[region]) as [Front, readonly number[]][]) {
    for (const station of stations) {
      const p = Math.abs(station);
      // Settle on the nearest viable parcel. Limit the search to the same
      // frontage, even when the relief sampler rejects the first choice.
      let best = -1, distance = 24;
      for (let i = 0; i < lots.length; ++i) {
        const lot = lots[i], delta = Math.abs(lot.p - p);
        if (delta >= distance || lot.side !== Math.sign(station) || used.has(i) || !fits(lot, model)) continue;
        best = i; distance = delta;
      }
      if (best >= 0) {
        lots[best] = { ...lots[best], roadFront: model };
        used.add(best);
      }
    }
  }
}
