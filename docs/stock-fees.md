# Fees for a 1 XOR Stock race

The game and desktop wallet refuse an individual fee over **0.0125 XOR**
on a race with a 1 XOR stake. The wallet still obtains its own authenticated
quote and requires the signed transaction to contain the exact quoted amount.
A claim receipt omits the stake, so the same limit applies to **claims of
up to 8 XOR**, regardless of stake. This covers the entire pool for an
eight-driver race at 1 XOR per seat. All amounts use decimal arithmetic.

For a cooperative two-driver race with one winner, two stakes of 1 XOR make
a 2 XOR prize. A host who pays for Open, Join, Start and one terminal checkpoint
can spend at most 0.05 XOR on those four transactions. If a separate relayer
pays for settlement and the host wins, the host gains at least **0.95 XOR**
after stake and those fees. A guest paying only for Join and winning gains
at least 0.9875 XOR. Extra submissions, retries charged by the network,
disputes and claims can incur additional fees. Ties, refunds and losses have
different outcomes. Other stake sizes retain the explicit wallet fee review.

Forced play from tick zero could require 1,350 batches of six ticks.
If both drivers stay active for all 8,100 ticks, one commit and one reveal
per batch would cost each driver **33.75 XOR** at the per-transaction cap,
before deadline advances and settlement. This is an illustration at the
cap. A driver who fails to reveal can be disqualified much sooner. Budget
for the [recovery steps](stock-entry.md#recover-or-refund) separately.

**This limit cannot set the price on a network.** If a required quote exceeds
it, the operation stops. Check the full lifecycle on the intended deployment
before opening funded play. A low Open fee does not guarantee affordable
settlement later. Never assume a local fee or a listed stake is a live quote.

## Reproduce the isolated payment

From the game checkout, with the matching sibling Iroha checkout, offline
Cargo dependencies and Python 3 available, run the following commands.

```sh
mkdir -p output/stock-fees
npm run --silent test:stock-fees >output/stock-fees/result.json 2>output/stock-fees/validator.log
npm run --silent test:stock-fees -- --log output/stock-fees/validator.log
```

The Rust test `native_game_sessions::stock_gate::ml_dsa_stock_one_xor_four_validators`
uses four disposable ML-DSA validators, native test signers and an independent
relayer wallet. It commits the test tariff in the isolated genesis
`root_fees_v1` policy. Each instruction costs 0.0001 test XOR plus 0.000000005
per gas unit. The base and per-byte rates are zero. This affects the entire
disposable network. It changes no existing ledger or default network policy.

The validators accept two signed deposits, replay 8,100 ticks and settle the
original award. One validator restarts before settlement. A separately funded
nonparticipant submits a log after the restart to provide a current decision
for wallet review. Its fee is reported separately. The test checks every fee
receipt, the four balances and the reserve against certified state. It rejects
a paid winner gain below 0.95 XOR or any remaining liability. The second
command only cross-checks the saved amounts and identifiers. The log and
summary alone cannot authenticate a payment.

For Chromium wallet approvals, follow the sibling wallet's
`docs/stock-finality.md` four-validator instructions with
`STOCK_WALLET_FOUR_PEERS=1 STOCK_WALLET_ENTRY=1 STOCK_WALLET_CARS=1 STOCK_WALLET_ONE_XOR=1`.
That test uses the game browser for the host and a separate native signer for
the guest. It uses the same reduced test tariff with no restart.

For the [eight-validator browser handoff](stock-mirror.md#browser-entry-through-committee-replacement),
use the same prerequisites and run `npm run test:stock-pq-browser-one-xor`.
The browser checkpoint lands at height 24, the retiring validators hand off
to a new committee, and an independent relayer settles at height 26. The
test requires a 2 XOR award and a winning host gain of at least 0.95 XOR.
The original `test:stock-pq-browser` keeps the 3 XOR stake, 6 XOR prize and
standard fees.

## Change and restore a running test network's tariff

The isolated integration test
`native_game_sessions::stock_gate::custody::rollout::ml_dsa_stock_post_genesis_tariff_and_rollback`
starts four permissioned ML-DSA validators on the standard tariff. A separate
test administrator has permission to change parameters. The test reads the
original parameters, changes the two rates, runs a paid race, restores the
original parameters and verifies the restored hash. It checks the charge for
each change under the tariff in force before that change.

| Observation in test XOR | Original | Reduced | Restored |
| --- | ---: | ---: | ---: |
| Race Open quote | 1.8041 | 0.00028031 | 1.8041 |
| Unrelated Global Log receipt after first use | 0.00235 | 0.000100135 | 0.00235 |

The December 20 isolated test settled two 1 XOR deposits at block 11.
The winning host received 2 XOR,
paid 0.00247842 in fees and gained 0.99752158. A separate payer paid
0.00620992 for settlement. The original parameter hash returned at block 12.
Block 13 confirmed the original unrelated charge.

**This change affects every user of the Global tariff.** The test grants
authority in its disposable genesis. Taira requires its own authorization,
an assessment of the impact on existing applications, and
fresh quotes and receipts after activation. A race-specific sponsor would
need a separately verified funding and authorization path.
