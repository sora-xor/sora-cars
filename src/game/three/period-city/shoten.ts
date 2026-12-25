import { hashInts } from './layout';

// Door centre, sill and recess in local metres, matching art/shoten/build.py.
// With the shutters rolled up the open counters have no glazing in front.
export const thresholds = {
  tsukemono: [.03,.68,.21], ko: [-1.35,.41,.095], fude: [1.32,.28,.13],
  tofu: [1.74,.79,.28], tatami: [-.41,.16,.46], engawa: [.28,.21,.56],
  uoya: [-1.82,.72,.36], game: [.02,.11,.25], sentaku: [1.48,.52,.11],
  jun: [-1.52,.68,.17], men: [1.37,.81,.29], manju: [-.85,.59,.14],
} as const;
export type Store = keyof typeof thresholds;
export const storefronts = Object.keys(thresholds) as Store[];
export const isStore = (key: string): key is Store => Object.hasOwn(thresholds,key);
export const shopEntrances = Object.fromEntries(storefronts.map(key => [key, [thresholds[key][0],1.08] as const]));
const glazed: readonly Store[] = ['ko','fude','sentaku','jun','men','manju'];
export const shopGlass = Object.fromEntries(glazed.map(key => {
  const [door,sill,d] = thresholds[key];
  const pane = (a: number,b: number) => [a,b,sill+.023,2.169,d-.023] as const;
  return [key,[pane(-2.58,door-.618),pane(door+.618,2.58)]];
}));

const trades = new Map<string,Store>([
  ['pickles','tsukemono'], ['incense','ko'], ['brushes','fude'], ['tofu','tofu'],
  ['tatami','tatami'], ['bench','engawa'], ['fishmonger','uoya'], ['arcade','game'],
  ['cleaner','sentaku'], ['buns','manju'], ['ramen','men'],
]);

/** Keep the trade on the painted distance card. Use the doorway position
 * as well as the lot seed to vary the interior of a multi-tenant building. */
export function streetShop(trade: string, seed: number, x: number, width: number): Store | undefined {
  const pick = hashInts(seed, Math.round(x*100), 911);
  if (trade === 'wagashi' || trade === 'sweets') return pick % 3 === 0 ? 'manju' : undefined;
  if (trade === 'chinese') return pick % 3 !== 0 ? 'men' : undefined;
  // The wider booths take a double table. Narrow cafés retain the counter.
  if (trade === 'kissaten') return width >= 4.42 && pick % 4 !== 0 ? 'jun' : undefined;
  if (trade === 'snack') return 'jun';
  return trades.get(trade);
}
