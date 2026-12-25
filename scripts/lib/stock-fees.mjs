// This is a client spending limit, independent of the network's signed
// tariff. An exact wallet quote is still required for each instruction.
export const ONE_XOR_FEE_CAP = '0.0125';

function positiveDecimal(value) {
  return typeof value === 'string' && value.length <= 160 && value !== '0'
    && /^(?:0|[1-9]\d*)(?:\.\d*[1-9])?$/u.test(value);
}

// Called with the selected stake for entry or the verified session stake
// for settlement. Never round a decimal fee down to the limit with Number().
export function assertStockFee(stake, maxFee) {
  if (!positiveDecimal(stake) || !positiveDecimal(maxFee)) {
    throw new Error('Use positive canonical XOR amounts for the stake and fee.');
  }
  if (stake === '1') enforceCap(maxFee);
}

// Existing non-wagered sessions can still require a paid settlement.
// Only the native review can establish that there is no prize to distribute.
export function assertStockSettlementFee(verified, maxFee) {
  if (verified.verified === true && verified.payout_policy === 'no_payout'
      && verified.stake === '0' && verified.liability === '0' && positiveDecimal(maxFee)) return;
  assertStockFee(verified.stake, maxFee);
}

// A native claim has an authenticated balance, but no original stake. Apply
// the same ceiling through the largest possible 1 XOR pool (eight drivers).
export function assertStockClaimFee(remaining, maxFee) {
  if (!positiveDecimal(remaining) || !positiveDecimal(maxFee)) {
    throw new Error('Use positive canonical XOR amounts for the claim and fee.');
  }
  if (/^(?:[0-7](?:\.\d+)?|8)$/u.test(remaining)) enforceCap(maxFee);
}

function enforceCap(maxFee) {
  const [whole, fraction = ''] = maxFee.split('.');
  const cap = ONE_XOR_FEE_CAP.slice(2);
  const width = Math.max(fraction.length, cap.length);
  if (whole !== '0' || fraction.padEnd(width, '0') > cap.padEnd(width, '0')) {
    throw new Error('A 1 XOR race allows at most ' + ONE_XOR_FEE_CAP
      + ' XOR per transaction. Stop if the wallet quotes more.');
  }
}
