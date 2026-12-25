import { hashInts } from './layout';

// In metres from the threshold centres of art/machikado/build.py.
// All eight sliding panels leave a 1.10 m opening before lot scaling.
export const shopCentres = {
  hana: -1.38, senbei: .03, kado: 1.66, shokudo: -.66,
  sensu: .67, pan: 1.24, nurimono: -1.53, tomoshibi: -.11,
} as const;
export type CornerShop = keyof typeof shopCentres;
export const cornerShops = Object.keys(shopCentres) as CornerShop[];
export const cornerDoors = Object.fromEntries(cornerShops.map(key => [key, [shopCentres[key], 1.1] as const]));

const tradeModel: Readonly<Partial<Record<string, CornerShop>>> = {
  tobacco: 'kado', flowers: 'hana', bakery: 'pan', fans: 'sensu',
  lanterns: 'tomoshibi', lacquer: 'nurimono', crackers: 'senbei',
  tonkatsu: 'shokudo', okonomiyaki: 'shokudo',
};

/** Related trades can occupy more than one type of shop. Keep a pair of
 * neighbouring openings independent, including when a chunk gets rebuilt. */
export function cornerShop(trade: string, seed: number, x: number): CornerShop | undefined {
  const pick = hashInts(seed, Math.round(x * 100), 3163);
  if (trade === 'wagashi' || trade === 'sweets' || trade === 'buns')
    return pick % 3 === 0 ? undefined : 'senbei';
  if (trade === 'souvenirs') return (['sensu', 'nurimono', 'tomoshibi'] as const)[pick % 5];
  if (trade === 'chinese' || trade === 'ramen') return pick & 1 ? 'shokudo' : undefined;
  return tradeModel[trade];
}
