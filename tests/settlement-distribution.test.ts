import { deepStrictEqual, equal, throws } from 'node:assert/strict';
import test from 'node:test';
import { settlementDistribution } from '../src/chain/settlement-distribution';

const terms = {
  participants: Array.from({ length: 5 }, (_, slot) => ({ account: 'driver-' + slot, input_key: '', car_id: 0, dnf_at_tick: null })),
  item_stakes: [1, 3].map(slot => ({ slot, nft_id: 'car-' + slot, custody: '', metadata_hash: '', recipient: null, claimed: false })),
  stake: '1.01', payout_scale: 2,
};
test('settlement preview assigns indivisible remainder by slot and returns items on ties', () => {
  deepStrictEqual(settlementDistribution(terms, [0, 1, 4]), {
    awards: ['1.69', '1.68', '0', '0', '1.68'], pool: '5.05', itemRecipients: [1, 3],
  });
  deepStrictEqual(settlementDistribution(terms, [2]), {
    awards: ['0', '0', '5.05', '0', '0'], pool: '5.05', itemRecipients: [2, 2],
  });
  deepStrictEqual(settlementDistribution(terms, []), {
    awards: Array(5).fill('1.01'), pool: '5.05', itemRecipients: [1, 3],
  });
});

test('the payout quantum and original roster remain exact for large and fractional stakes', () => {
  const large = settlementDistribution({ ...terms, stake: '9007199254740993', payout_scale: 0 }, [1, 3]);
  deepStrictEqual(large.awards, ['0', '22517998136852483', '0', '22517998136852482', '0']);
  const tiny = settlementDistribution({ ...terms, stake: '0.0000000000000000000000000001', payout_scale: 28 }, [0, 1, 2, 3]);
  equal(tiny.pool, '0.0000000000000000000000000005');
  equal(tiny.awards[0], '0.0000000000000000000000000002');
  for (const winners of [[4, 0], [1, 1], [2, 5], [1.5], [-1]]) throws(() => settlementDistribution(terms, winners));
  for (const stake of ['1e2', '0.001', '1.00001', '-1', '2.3.1']) throws(() => settlementDistribution({ ...terms, stake }, [0]));
});
