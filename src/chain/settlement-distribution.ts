import type { RaceRecord } from './races';

type Terms = Pick<RaceRecord, 'payout_scale' | 'stake'> & {
  participants: readonly unknown[];
  item_stakes: readonly { slot: number }[];
};

/** Decimal payouts use the asset's frozen quantum, including the order of indivisible remainders. */
export function settlementDistribution(record: Terms, winners: readonly number[]) {
  const { participants, payout_scale: scale, stake, item_stakes: items } = record;
  const count = participants.length;
  if (count < 2 || count > 8 || !Number.isInteger(scale) || scale < 0 || scale > 28
    || typeof stake !== 'string' || stake.length > 156 || !/^(?:0|[1-9]\d*)(?:\.\d{1,28})?$/.test(stake)) {
    throw new Error('Invalid settlement stake or payout scale.');
  }
  const [whole, fraction = ''] = stake.split('.');
  if (/[1-9]/.test(fraction.slice(scale))) throw new Error('Stake cannot be represented at this payout scale.');
  const units = BigInt(whole! + fraction.slice(0, scale).padEnd(scale, '0'));
  const pool = units * BigInt(count);
  const decimal = (value: bigint) => {
    if (!scale) return String(value);
    const digits = String(value).padStart(scale + 1, '0');
    const tail = digits.slice(-scale).replace(/0+$/, '');
    return digits.slice(0, -scale) + (tail ? '.' + tail : '');
  };
  const awards = Array<string>(count).fill(winners.length ? '0' : decimal(units));
  let previous = -1;
  for (const [i, slot] of winners.entries()) {
    if (!Number.isInteger(slot) || slot <= previous || slot >= count) throw new Error('Invalid ordered winner slots.');
    previous = slot;
    const n = BigInt(winners.length);
    awards[slot] = decimal(pool / n + (BigInt(i) < pool % n ? 1n : 0n));
  }
  const itemRecipients = items.map(({ slot }) => {
    if (!Number.isInteger(slot) || slot < 0 || slot >= count) throw new Error('Unknown item depositor.');
    return winners.length === 1 ? winners[0]! : slot;
  });
  return Object.freeze({ pool: decimal(pool), awards: Object.freeze(awards), itemRecipients: Object.freeze(itemRecipients) });
}
