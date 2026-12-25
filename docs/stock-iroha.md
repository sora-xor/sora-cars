# Native Iroha Stock settlement candidate

Use [Settle or Claim](stock-requester.md) in the multiplayer lobby for an
existing native race. The lobby prepares a command for the local requester.
The desktop wallet reviews the payout and signs after consent. The
requester can verify a previously submitted transaction without signing
again. Both actions are available independently of joining a race.

The paid browser flow uses the sibling Iroha SDK and its native Stock
profile, identified by `SCP1`. The browser proposes one operation per
approval. The desktop wallet authenticates the network, fee, immutable
terms and current ledger state. Only Join can fund a seat. Open, Start,
checkpoint publication and settlement are fee-only requests. The browser
retains its separate gameplay key. Losing the spending key or sharing a
gameplay key are different risks. Back up the encrypted gameplay key
before joining, and keep the wallet recovery material separate.

Check the wallet’s execution receipt before treating a seat or payout
as final. A submission hash identifies a request. The receipt verifies
successful execution in an authenticated block and the resulting session
row. The portable SCR1 multiplayer code remains a distinct format.
An SCR1 proof or a capability advertised by a remote node cannot authorize
SCP1 spending.

## What is available to a relayer

Iroha retains the input bytes with each signed checkpoint and the public
forced batches in the selected session. With no signed checkpoint the
genesis and forced inputs suffice. Any account using ML-DSA-65 can pay
the transaction fee and propose the result. The native adapter authenticates
the original gameplay signatures and recomputes the race from the public
record. A 52-byte source commitment binds the exact revision. Driver
eligibility freezes at the first terminal boundary, including removals at
that boundary. The verifier checks the remaining history as well.

This profile uses ML-DSA-65 spending and separate ML-DSA-65 gameplay keys.
It accepts cosmetic cars and no NFT stakes or upgrade resources. The wallet
replays the selected record independently of the relayer, checks the
transaction and fee, and displays every original entrant and award.
The ledger accepts equal fungible stakes in the globally scoped network fee
asset and pays winners or refunds the drivers. If the full award reaches
the winner during settlement, there is nothing left to claim. A separate
approval handles a full outstanding claim to its original owner.

The native wallet also reconstructs the exact single-instruction payload
from its authenticated record, signer, operation and fee selection. It
checks the record again after consent and before releasing the signature.
It can verify a successful settlement and a later payout against their
committed transaction results. A settlement receipt alone does not establish
that an award reached its owner.

The corresponding files in the Iroha checkout are
`docs/source/stock_replay.md`, `javascript/iroha_js/recipes/stock_relayer.mjs`
and `javascript/iroha_js/recipes/stock_settlement_wallet.mjs`.

## Check the same races in both checkouts

Run from the game root, adjusting the sibling path to the reviewed Iroha
checkout as needed.

```sh
npm run test:stock-iroha -- ../iroha
cd ../iroha
python3 -B scripts/check_stock_replay_profile.py
cargo test --locked -p iroha_core_privacy --lib execution_proofs::stock::
cargo test --locked -p iroha_core --lib stock_
cargo test --locked -p iroha_wallet --lib stock
node javascript/iroha_js/test/helpers/runStockNativeIntegration.mjs
```

The game command replays the shipped driver on all three tracks and compares
every input byte with Iroha's test vectors. The Rust test checks exact finish
ticks and the effect of removals at and after the terminal tick. Only the
explicit `--write` mode replaces those test vectors. Changing the native
profile inventory also requires an explicit new review.

The last command requires the Iroha JavaScript dependencies. It compares
the native and browser transaction formats using disposable wallet keys
and signed fixture blocks. The execution results in those blocks are
synthetic. The test never submits to a network.

## Paged finality checks on 15 December 2026

Chromium submitted the following four transactions through local Torii.
The desktop wallet checked one independently published history page per
decision, including the other driver's join at height 4. Rust checked each
signed transaction and its applied hash. An independent relayer completed
settlement. The harness supplied the pairing link and consent.

| Browser operation | Height | Local transaction hash |
| --- | ---: | --- |
| Open | 2 | `ab072975182439d575ed899c9d351b0270e6d19c620f0eee2555b6e3fd43171d` |
| Join | 3 | `42e0199332015f0cfb5552c1f15884561296a46d66e58396b415aa64beafef7d` |
| Start | 5 | `a94cc9b7d6e49b794ed0d09ee57fd6759a17fd1e690948e831e41e1cb1d2f45b` |
| Checkpoint | 6 | `29e56009672f920ec531c9f359305d7ecee07f22447897e5aa80fb5cfd1a7c7d` |

Separate four-validator networks restarted a peer after the checkpoint.
In the desktop tests another fee payer produced a real intervening block
at height 7. The race record stayed unchanged. The desktop verified the
full 6 test XOR direct credit at height 8. With delivery disabled the
wallet verified the 6 XOR reserve at height 8, restored delivery at 9 and
the full payment to the original owner at 10. The Rust-only checks ran
without the intervening transaction and settled one block earlier.

The [reference mirror](stock-mirror.md) served a separate signed fixture
over loopback HTTP to the requester. It exercised fresh receipt recovery
without a second submission. The two-profile WebRTC test also completed
8,100 ticks and produced identical 29,638-byte signed checkpoints against
local session fixtures. These were separate checks on disposable networks.

## Native ML-DSA-65 checks on 14 December 2026

The [paid browser room](stock-entry.md) completed 8,100 ticks in two
isolated Chromium profiles using signed control messages over loopback
WebRTC. Both drivers approved identical 29,638-byte checkpoint files.
This test supplied session reads locally.

A separate wallet run used a dedicated ML-DSA-65 genesis signer and
four local Iroha validators with native ML-DSA keys. The game found
the open race in Torii, fetched the actual lobby, inspected account
identities and rebuilt the checkpoint from its full replay. Chromium
registered each pairing with Torii, exchanged encrypted Connect frames
with the desktop wallet over WebSockets and submitted each transaction
once. Rust reconstructed the signed bytes independently. The wallet checked
execution receipts for Open at height 2, Join at 3, Start at 5 and the
signed terminal checkpoint at 6. A second driver joined at 4. A separate
relayer settled at 7 with zero remaining liability. This used local
balances, account inspection and real fee quotes. The test supplied
the wallet URI, scripted consent, temporary key storage and a local proof
exchange. Only loopback traffic was exercised.

Separate Rust and desktop wallet runs also exercised a peer restart
after the signed checkpoint at height 6.
All four validators agreed on the result. In one run a relayer paid
only the fee, the winner received all 6 test XOR at height 7 and the
reserve cleared. In another, the winner could not receive transfers.
Settlement still finalized at 7, with all 6 test XOR reserved. Restoring
transfers at 8 left the award intact. A separate claim paid the original
owner at 9 and cleared the reserve. See the transaction IDs in the
Iroha checkout's `docs/source/stock_replay.md`.

## Earlier BLS-native funded network checks on 14 December 2026

Four local validators processed two deposits of 3 test XOR each. Both
drivers signed the full checkpoint. After a validator restarted, a
nonparticipant paid the settlement fee without access to either driver's
key. Both Rust and desktop runs verified a 6 XOR credit to slot zero at
height 7 and an empty reserve.

Separate Rust and desktop runs disabled incoming transfers to slot zero. In
each case the relayer still settled at height 7. The entire award remained
in custody. Restoring incoming transfers at height 8 left that award
unchanged. A fresh claim paid it to the original owner at height 9.
The observer checked balances and actual fees at the same authenticated
heights as the verified session.
The requester also verified separate settlement and claim receipts in
the signed wallet fixture, including the outstanding amount before and
after payment.

The runs use disposable balances, a permissioned committee and local
evidence exchange. The wallet tests simulate consent, the operating
system key store and the Connect relay. Deployment requirements are below.

## Earlier zero-stake network check

On 14 December 2026 four local Iroha validators published ML-DSA-65
execution certificates alongside BLS consensus. Each daemon chose its
own durable execution and archived a verified quorum at heights 2 through 7.
The test published all 8,100 ticks of a zero-stake Stock race and restarted
one validator at height 6. Each daemon created and retained its own
independent finality and Stock witness keys. The harness enrolled only
their public keys. Three validators checked their own archived decisions and authenticated the selected
session before signing it. The restarted peer contributed to both quorums.

The desktop wallet generated a fresh ML-DSA-65 key for an independent
relayer. It authorized a draft fee quote and stored the key in its vault.
It reopened the vault for encrypted Connect pairing, a second independent
Torii fee quote and the settlement signature. The wallet checked the race
and reconstructed the exact transaction with the second fee intent. The
browser and Rust client assembled identical signed bytes. The relayer
paid the fee from a test balance. After disconnecting, the wallet verified
the successful transaction in block 7 and reproduced the Rust verifier's
final position. Neither driver was needed to settle.

The commands and observed hashes are in Iroha's `docs/source/stock_replay.md`
and the wallet's `docs/stock-finality.md`. The test uses a permissioned
committee and a private file exchange under one OS user. An authorized
observer obtained three certified World snapshots. No driver or relayer
received snapshot permissions. The desktop test supplied mirror responses
locally, used an in-memory socket, simulated OS key storage and scripted
consent. It did not exercise
the graphical prompt, the public Connect relay or a funded withdrawal.

The [Lean model](../formal/stock/StockFinality.lean) proves agreement
over the shared length of two verified histories, including validator
rotation. Run `npm run stock:formal` to check it alongside the game
transition and award proofs. The [model assumptions](../formal/stock/README.md)
include a common pinned genesis, a bound on faulty keys and durable
non-equivocation by honest signers.

## Commissioned and keyed publication on 15 December 2026

A local deployment of four independently enrolled `iroha3d_pq` processes
and the `iroha-stock` command verified the full decision history through
settlement and a validator restart. This network used baseline State.

In the separate [keyed mirror test](stock-mirror.md#verify-a-local-funded-race),
Core retained the exact session at each of six executions. A separate
payer settled a 6 test XOR award after 2,520 Sakura ticks, leaving no
custody balance or unpaid liability. The native SDK verified Open, both
Joins, Start, Checkpoint and Settle through the loopback HTTP server.
This fixture used one executor with four ML-DSA validators and separate
test execution and witness signatures. The two tests do not establish
that a live network has activated governed keyed State.

The [four-daemon keyed gate](stock-mirror.md#verify-a-local-funded-race)
passed on a fresh local ML-DSA network. The signed plan activated at
heights 6 and 11 after all four validators attested each step. Offline
replay through height 16 recovered the same 9,512 bytes as the live Start
proof at height 15. After restart, an independent payer settled at 17.
The native SDK verified all six receipts via the HTTP mirror. In a second
run a public reader obtained a fresh proof directly from the restarted
validator at height 17, without registering the session for retention.
Three witnesses checked the unchanged session against their own execution
archives. The desktop authorized settlement at 18, then recovered the
receipt from its saved approval. Slot zero received 6 test XOR and the remaining liability was zero.

In a third run, Chromium submitted the wallet-approved Open, Join, Start
and Checkpoint to Torii at heights 12, 13, 15 and 16. A native driver
joined at 14. The desktop recovered the checkpoint receipt and a separate
account settled at 17 after a validator restart. All four replicas agreed
on zero remaining liability. The wallet checkout documents both runs in
`docs/stock-finality.md` under “Settlement and paid browser entry on
commissioned validators”.

On 16 December 2026 both wallet paths passed again with the local
validators configured for prefix 369 and the funded test XOR definition.
The browser used the exact creation time of the quoted draft and its
real wall clock. A fresh wallet process verified the checkpoint at 16
and, on the separate desktop run, the settlement at 18 using only the
saved approval and public evidence. Every validator signed locally.
Only three served execution votes to the other validators. Each validator
still had to verify the full decision chain. A separate run verified every
paid transaction through the HTTP mirror and rejected the wrong hash for
each of the six receipts. These checks used loopback Torii, scripted
consent and a simulated Electron host.

These checks use disposable qualifications and a fixed four-validator
committee. Anyone with a funded ML-DSA account can pay to settle an
eligible race. The validator set and initial trust assignment are fixed.

## Commissioned settlement on 17 December 2026

The [combined test](stock-mirror.md#run-the-browser-wallet-and-mirror-together)
passed on four separate local deployments. Each used four validators
with independent ML-DSA-65 voting, execution and witness keys.

| Run | Verified result |
| --- | --- |
| Deferred delivery | Height 18 retained all 6 test XOR. The reserve survived another validator restart. A separate claim at 20 paid the original winner in full. |
| Direct delivery | An unrelated desktop wallet paid the fee. Slot zero received all 6 test XOR at 18. |
| Browser entry | Chromium posted Open, Join, Start and Checkpoint. A different account settled at 17 after a validator restart. |
| Public mirror | The SDK verified all six receipts and rejected a substituted transaction hash for each. |

Each wallet run recovered its last signed transaction in a fresh process
without the signing key. The tests compared both drivers' balances and
the reserve on each replica. These deployments used scripted consent
and disposable balances. Their fixed committees cannot qualify public
validator selection.

## Local committee replacement and 1 XOR racing on 20 December 2026

The [eight-process browser test](stock-mirror.md#browser-entry-through-committee-replacement)
settled two 1 test XOR stakes across a full PQ NPoS committee change.
Chromium used the desktop approval path for the host. A separate native
client signed the guest Join. The old committee certified the terminal
checkpoint at 24. New witnesses certified the same row at 25 and the new
committee finalized a relayer's settlement at 26. Fresh desktop and game
readers verified 2 XOR for slot zero and no remaining award. The game
also [rechecked the retained public proofs](stock-mirror.md#recheck-the-two-driver-payout-after-shutdown)
after the network stopped. Both readers use the same native verifier.

In the separate [four-validator balance test](stock-fees.md), the host
gained 0.99752158 test XOR net. A third run used a deferred 6 test XOR
award. The settlement at 8 left the full amount outstanding. A new claim
at 10 delivered it to the original owner. These local results use
scripted consent. No live tariff, payment or migration was qualified.

## Deployment requirements

The Iroha candidate now checks a contiguous Global prefix with an
independent ML-DSA-65 quorum at every eligible successor, including epoch handoffs.
It verifies the exact State row and a separate Stock witness quorum.
The desktop wallet in the sibling `iroha-demo-javascript` checkout has
a dedicated Connect approval and execution-receipt path. Its
`docs/stock-finality.md` describes provisioning, read freshness, exact
mirror formats and receipt checks.

The strict production policy requires ML-DSA-65 from signed genesis
and excludes BLS election randomness. The local permissioned tests use
this profile. A nonparticipant with a fee balance can relay a result.

On NPoS networks, operators can collect and authenticate the original
committee history in bounded pages during rotation and custody preparation.
See `crates/irohad/BEACON_BOOTSTRAP.md` in the Iroha checkout. Those pages
carry native blocks. The wallet separately checks the Stock execution and
witness quorums described below. Both public networks still use threshold
BLS for elections, so neither satisfies the strict policy.

The Iroha checkout now defines a separate signed genesis protocol
(`PqV1`) for qualification. At two blocks before each epoch boundary
the wallet checks the original ML-DSA dealer tables and custody receipts.
At the following block it checks the disclosed rows, reconstructs every
frozen contribution and compares the signed pulse and both seeds.
It verifies the new leader seed and any election preparation at the
boundary. These public frames travel in consecutive Stock history pages.
A mirror cannot supply a trusted checkpoint or switch a BLS genesis
to this protocol. The page is rejected as a unit on any discrepancy.

The [funded local rehearsal](stock-mirror.md#verify-a-local-funded-race)
uses the signed PQ NPoS profile. Two drivers each staked three test units.
At H6 both signatures authenticated the terminal checkpoint at tick 2,520.
At H7 a separate account paid one test unit to settle. The winning slot
received all six units and custody returned to zero. Both the Rust wallet
and the native JavaScript reader verified all six receipts. The reader
rejected altered H4 and H5 evidence and then accepted the original pages.
This used local test keys and a retained committee. Public deployment
still requires independent protocol review, live rotation, automatic peer
delivery and loss recovery for private shares and public frames.
A local rehearsal cannot qualify a public network for paid entry.
See `docs/source/sumeragi_pq_beacon.md` in the Iroha checkout.

The [Taira testnet policy](stock-entry.md#build-and-deployment) is a separate
trust file for the original Taira genesis. It verifies the historical BLS
prefix and permits the BLS NPoS beacon. After a pinned handoff, every vote,
execution quorum and Stock witness must use independent ML-DSA-65 keys.
The wallet, witness signer and publisher reject ML-DSA execution signatures
paired with BLS voting at a race height.
The desktop accepts writes only on the two official
profiles. Local tests exercise a disposable network under controlled test
bindings. A display prefix, a new genesis pin or passing browser checks
cannot qualify either public chain. The game and wallet must also agree on
an independently reviewed asset definition. Minamoto has no default XOR
definition and cannot use Taira's test asset.

The Iroha `iroha3d_pq` launcher commissions validators and retains scoped
public race proofs on governed keyed State. The `iroha-stock` operator
builds the first policy, witnesses local executions, assembles public
observations and verifies transaction receipts. The wallet can stage
matching requester and wallet settings with `npm run stock:stage`.
For recovery after a restart, the wallet saves the reviewed unsigned
payload before releasing a signature. It recomputes the ledger transaction
ID and checks the account, network, operation and session before accepting
the receipt. The checkpoint payload includes public gameplay signatures.
Recovery needs neither the account signature nor another signing request. See [public proof operations](stock-mirror.md).

A public deployment needs independent validator publishers, separately
provisioned keys, reviewed rotation and matching signed builds of the
wallet, SDK and game.
The wallet and [standalone requester](stock-requester.md) support
[public history pages](stock-mirror.md) with up to 256 decisions and
64 MiB per frame. A separate witnessed session observation binds each
review and transaction receipt to its verified tip. A cold start replays
every decision from the pinned genesis and checks the saved position.
Keep the complete original history available. A self-contained offline
archive still has a 64 MiB total limit.
The cooperative browser race requires every registered gameplay signature
on the same terminal history. Use [Recover or refund](stock-entry.md#recover-or-refund)
to challenge, force inputs or advance deadlines for a stalled race. Deployment still requires fee
calibration, public evidence access and measurements of cold replay time
and bandwidth on the target chain.
