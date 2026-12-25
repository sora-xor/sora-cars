import { hashInts, type PeriodLot } from './layout';
import type { Route } from './roads-plan';

const parts = ['kemuri', 'monitor', 'yagi', 'cooler', 'onigawara'] as const;
export type RoofPart = typeof parts[number];
export const isRoofPart = (name: string): name is RoofPart => parts.some(part => part === name);
type District = Route | 'stations';

export function roofInventory(lots: readonly PeriodLot[]): Set<RoofPart> {
  const inventory = new Set<RoofPart>();
  for (const l of lots) {
    if (l.row !== 1 || l.roadFront || l.style || l.realSign || l.warehouseFlankName) continue;
    switch (l.typology) {
      case 'ryokan': case 'machiya':
        inventory.add('kemuri'); inventory.add('onigawara'); break;
      case 'house':
        inventory.add('onigawara'); inventory.add('yagi'); break;
      case 'warehouse':
        inventory.add('monitor'); inventory.add('yagi'); break;
      case 'hotel': case 'office': case 'mansion':
        inventory.add('cooler'); inventory.add('yagi'); break;
      case 'shophouse': case 'zakkyo': case 'port-office':
        inventory.add('yagi'); break;
    }
  }
  return inventory;
}

type Fit = (name: RoofPart, x: number, y: number, z: number, sx: number, sy: number, sz: number,
  paint?: string, yaw?: number) => boolean;
const paint = ['#95a59e', '#b5b4a6', '#70878d', '#b8bfba', '#aba697'] as const;

/** Aerials in one town point at the same transmitter even as the street bends.
 * The azimuth is a composition choice. The footprint is kept on the roof. */
const bearing: Record<District, number> = {
  tokyo: .53, kyoto: -.73, nara: 1.36, aizu: -1.04, nikko: .16, hakone: .81, stations: -.46, iroha: 1.83,
};

export function roofEquipment(region: District, fit: Fit) {
  const equipment = (name: 'yagi' | 'cooler', lot: PeriodLot, x: number, y: number, z: number, height: number) => {
    const hash = hashInts(lot.seed, Math.round(x * 100), 1243);
    if (name === 'cooler') {
      if (hash % 5 === 0 || Math.min(lot.width, lot.depth) < 7) return false;
      const s = .94 + (hash % 19) * .01;
      return fit(name, x, y, z, s, s, s, paint[(hash >>> 8) % paint.length], hash & 1 ? 0 : Math.PI);
    }
    if (hash % 7 === 0 || lot.width < 3) return false;
    const yaw = bearing[region] - lot.yaw + ((hash >>> 10) % 13 - 6) * .018;
    return fit(name, x, y, z, 1, height / 2.886, 1, undefined, yaw);
  };
  const craft = (lot: PeriodLot, eave: number, rise: number, overhang: number) => {
    const { width, depth, seed, typology } = lot;
    const kind = hashInts(seed, 956), ridge = depth / 2, peak = eave + rise;
    if (!rise) {
      if (typology === 'port-office' && kind % 3 === 0 && width > 6)
        equipment('yagi', lot, width * .23, peak, .7 * depth, 3.64);
      return;
    }
    if (typology === 'warehouse') {
      if (kind % 5 >= 3 || width < 8 || depth < 6) return;
      const span = Math.min(2.8, width * (.095 + (kind % 13) * .004));
      fit('monitor', 0, peak, ridge, span, 1, 1, paint[(kind >>> 8) % paint.length]);
      return;
    }
    const old = typology === 'ryokan' || typology === 'machiya';
    if (!old && typology !== 'house') return;
    // The vestibule's small gable is on the street slope. Seat the smoke
    // outlet astride the main ridge, well behind that gable and its sign.
    if (old && width >= 5 && depth >= 5 && kind % 100 < (region === 'nara' ? 54 : region === 'kyoto' ? 39 : 25)) {
      const scale = Math.min(width / 5, .84 + (kind >>> 8) % 24 / 100);
      const shift = (((kind >>> 16) % 7) - 3) * (width - 4) * .093;
      fit('kemuri', shift, peak, ridge, scale, scale, scale);
    }
    // Pairs of cast end tiles belong to one ridge. Use a separate draw
    // from the smoke outlet so they do not recur as a single silhouette.
    const relief = hashInts(seed, 308);
    if (relief % 100 >= (old ? 53 : 18)) return;
    const size = (old ? 1.03 : .78) + ((relief >>> 10) % 12) / 100;
    for (const side of [-1, 1]) {
      const x = side * (width / 2 + .6 * overhang - .16);
      fit('onigawara', x, peak, ridge, size, size, size, undefined, side > 0 ? 0 : Math.PI);
    }
  };
  return { equipment, craft };
}
