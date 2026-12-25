# Native Stock racing

Choose **対戦ロビーへ / Race for XOR** to browse public races. Select a race
to fill its session ID and stake, or choose **対戦IDで参加 / Join by ID**.
To host, set the circuit, grid size and per-driver stake, then choose
**条件を確認 / Review race**. You can change these values in the entry dialog.
The title screen's **Connect Wallet** pairs an account and takes you to
the lobby. Each paid operation still requires its own wallet QR and approval.

**Quick Match** uses your selected circuit, grid size and per-driver stake.
It checks up to eight pages per search, preferring fuller public grids with
an open seat and a future deadline. Incomplete listings are skipped. The
search repeats every ten seconds for up to 90 seconds. If the first search
finds no room, **Host with these terms** switches to the Open form with
the same circuit, grid and stake. Editing a filter or
typing a session ID cancels it. You can also start it under **Join by ID**.
An empty stake field in Quick Match selects 1 XOR. The game rechecks the
bracket against the session before preparing Join. A match cannot reserve
a seat or authorize spending. Check the deadline and all terms in your wallet.

This room uses Iroha's
SCP1 public Stock profile. Drivers choose one of three tracks, two to eight
slots and a cosmetic car color. All drivers put up the same positive XOR
stake. The native payout rule splits the pot among equal winners or
refunds the drivers. No equipment, upgrades or NFT wagers are included.

The host's default single-race stake is **1 XOR per driver**. You can edit it.
A 1 XOR stake has a [0.0125 XOR limit per transaction](stock-fees.md).
Stop if the wallet quotes more. Future fees still depend on the ledger.
Joining a public listing uses that race's own stake. When joining by ID,
enter the exact stake you agreed with the host.

**Only Join locks a stake.** Open, Start and Relay checkpoint are fee-only
actions. The creator needs a separate Join approval to drive. Any eligible
ML-DSA-65 spending account can pay to start a ready room or relay a finished
checkpoint. Driving and exchanging gameplay messages do not debit funds.

This version of Drive supports cooperative races starting from the original
tick-zero checkpoint. All original drivers must be reachable and willing to
sign the finished replay. Before joining, make sure everyone can exchange
signals, connect over WebRTC and keep the gameplay key. If a driver
disappears or withholds their final signature, choose
[Recover or refund](#recover-or-refund). Only ledger-accepted history
is protected in a dispute. A local timeout cannot award a win.

## Tournament

Choose **大会 / Tournament** on the title screen or lobby, or open
`#/tournament`. Pick a first circuit and a grid of two to eight drivers.
The remaining circuits follow in rotation. Every driver must use the same
wallet account in every round. Starting positions may change.

| Round | Per driver | Two-driver pot |
| --- | ---: | ---: |
| 1 | 1 XOR | 2 XOR |
| 2 | 2 XOR | 4 XOR |
| Final | 4 XOR | 8 XOR |

Entering all three races stakes **7 testnet XOR per driver**, plus separate
network fees. Each round has a new public Stock session, its own one-time
wallet approvals and its own payout. There is no automatic re-entry.

1. Agree on the first circuit and grid size. One host chooses **Host round**.
   Verify the Open receipt and share the public session ID with the grid.
   The host must also Join. Other drivers select the same tournament setup
   and use **Join by ID**. The public protocol cannot reserve seats for the
   group. Check the roster and full terms in the wallet.
2. Start with everyone present. Choose **Drive** and use the gameplay key
   for this round. After everyone signs, save the checkpoint. Each browser
   records a win for each first-place driver. The highest win count takes
   the title, shared in a tie. The title carries no additional XOR payout.
3. Use **Relay** in Race Records to publish the signed checkpoint. Reviewing
   a complete signed checkpoint can also recover a missing local score from
   the current playing session before relay. Use **Settle or Claim** for
   that same ID and check the receipt in the wallet before the next race.
   A score records the drivers' signed result. It cannot confirm payment.
4. The next round shows the new circuit and stake. Open or join a new session
   and approve its terms separately. The game keeps one tournament per
   deployment in local browser storage. Reset clears the local tournament.
   Unlink clears only the current race ID. Neither affects the ledger or
   gameplay keys. Retain the original IDs and backups for settlement.

## Build and deployment

1. Use matching reviewed checkouts of Sora Cars, Iroha and the desktop
   wallet. Install their pinned dependencies. In
   `../iroha/javascript/iroha_js` run `npm run build:dist` before building or
   starting Sora Cars. Restart the dev server after rebuilding the SDK.
2. Choose the same release profile as the wallet. Taira is the default.
   For Minamoto, set `VITE_STOCK_PROFILE=minamoto` and set
   `VITE_STOCK_NETWORK_ID` to the separately verified Minamoto genesis
   NetworkId, quoted in the environment file so the checksum survives.
   Set `VITE_STOCK_XOR_ASSET_DEFINITION` to its independently reviewed
   Base58 XOR definition. Leave both Stock overrides empty on Taira.
   Run `npm run check:stock` to compare the release pin with block 1,
   account capabilities, game listings and game capabilities. It checks the
   XOR asset, browser origin, exact Stock profile and two-driver Connect
   capacity. It also compares the Connect registration schema with the
   native SDK, the consensus mode and the advertised key types at genesis
   and block 2. `observedVoting` reports the signing suite at the advertised
   game height separately. On the original Taira chain the browser
   requires NPoS and a current ML-DSA-65 committee before pairing for
   Open or Join. Recovery remains accessible. These public observations
   cannot prove a handoff or authorize a payment. An OPTIONS request checks whether the gateway
   allows the game origin, Content-Type and X-Iroha-Public-Key and exposes
   both transaction hash headers. These checks
   send no wallet credentials or transactions. Only the wallet verifies
   finality and payment. A failing check exits nonzero. The public
   consensus check requires NPoS for both profiles. Only the exact
   Taira testnet release pin selects the historical BLS check. It also
   requires ML-DSA-65 at the current game height. Minamoto and other pins
   use strict commissioning. For a new signed PQ NPoS genesis, set
   `STOCK_PQ_POLICY` to the canonical absolute path of the operator's
   public policy file and `STOCK_PQ_POLICY_SHA256` to its independently
   authenticated lowercase digest. Use a matching verified native SDK.
   The check verifies the network, signed genesis and strict key assignments
   locally. A permissioned policy cannot pass this NPoS check. Missing
   local evidence, an installed threshold beacon or a gateway advertising
   NPoS alone cannot qualify the release. This does not enable public
   settlement on the current threshold BLS profiles.
   For a release build, set `SORA_CARS_ORIGIN` to the game's exact HTTPS
   origin without a trailing slash and run `npm run check:stock -- --production`
   to check the production environment and that origin. The default check
   uses the local development origin.
3. Use the wallet's **Stock finality** provisioning instructions in
   `../iroha-demo-javascript/docs/stock-finality.md`. Independently verify
   the network, policy digest, mirror and XOR asset. Use a dedicated
   ML-DSA-65 spending account in the desktop wallet.
4. Use HTTPS or localhost with Web Crypto, Web Locks, storage and WebRTC.
   For Taira, `npm run dev:taira` binds to `http://127.0.0.1:3000`. The
   regular development port 5173 is outside Taira's browser allowlist.
   The browser bundles a separate SDK for native Stock. No Torii response
   or runtime settings change selects a different native SDK or endpoint.

**Minamoto uses mainnet funds.** Its reviewed build pins
`https://minamoto.sora.org`, chain `00000000-0000-0000-0000-000000000753`
in the wallet, prefix 753 and the reviewed Minamoto XOR definition.
It always selects ML-KEM-768 pairing. Missing or malformed pins and reuse
of Taira's genesis or XOR definition fail the build.
The separate portable client keeps its Taira settings. Changing those
settings cannot redirect a Stock payment. The build ships no Minamoto
genesis or asset pin. Verify both against the same independent record used
in the wallet checkout. Supply `--profile minamoto` and
`--xor-asset-definition-id "$MINAMOTO_XOR"` to the wallet's
`npm run stock:stage --` command alongside the other required arguments.
The profile is a build option and makes no claim about live service
availability. Run `STOCK_UI_PROFILE=minamoto npm run test:stock-entry-ui`
to exercise the in-memory production bundle on desktop and mobile with
external traffic intercepted. Use the same `STOCK_UI_PROFILE` for
`npm run test:tournament` and `npm run test:stock-request-ui` to check the
tournament and settlement screens. These checks use synthetic identities
and submit no transactions to public networks.

For a reviewed Taira deployment with an integrated ML-KEM endpoint, set
`VITE_TAIRA_CONNECT=ml-kem-768` alongside its verified network ID. The title
screen and lobby use the pinned Stock endpoint, request no signing
permissions and retain only the verified public account ID in memory
after closing the one-use session. Each transaction needs separate approval.
The portable SCR1 client keeps its own session format.

On the original October 22 network the default is the
[dedicated Taira relay](stock-connect-relay.md), `taira-mlkem-v1`. In the
desktop wallet choose **Read only** for the initial QR.
Use the separate paid action for an entry QR. Stock always uses ML-KEM-768.
Its application key occupies 1,184 bytes, encoded as 1,579 base64url
characters. The old public route expects 32 bytes. A build for portable
pairing can select `VITE_TAIRA_CONNECT=x25519` explicitly.

Read-only pairing verifies a canonical address with prefix 369, the
ML-DSA-65 key commitment, and the signature over the session and network.
It cannot sign a transaction or establish that an account exists on the
ledger. Paid actions still require separate native account inspection.

The default browser build targets Taira at `https://taira.sora.org` with prefix 369.
Its genesis-derived identity is in `src/chain/taira.ts`. The default XOR
definition is `6TEAJqbb8oEPmLncoNiMRbLEK6tw`, from Iroha's Taira genesis
template. A reviewed build can pin an updated genesis with
`VITE_TAIRA_NETWORK_ID`. The wallet independently checks the official
origin, chain, prefix, network and local policy. It also pins the XOR
definition for entry. Changing `VITE_XOR_ASSET_DEFINITION` alone cannot
change what the wallet will fund.

The [public network fixture](../tests/fixtures/taira-identity.json)
pins the October 22 Taira identity. The desktop wallet's
`docs/testnet-testing.md` records the same identity. The older SDK
explorer example predates the reset.
After a reset, verify the new identity independently before updating the
release pin, deployment record, environment and wallet provisioning together.

On December 20, 2026 JST, two disposable wallets each registered on the
live ML-KEM relay, approved the connection and received an encrypted close.
Both sessions were revoked. At height 22,424 the selected relay advertised
a 196,608-byte frame limit and a 262,144-byte session buffer. The browser
budgeted 31,134 bytes for a full two-driver checkpoint including framing.
Native inspection of both commitment IDs returned HTTP 400. Torii did
not advertise SCP1 and the committee still had four BLS voters. No stake
was submitted. Recheck the game's exact origin for each release.

The Taira policy targets the original NPoS chain. The adoption exporter
preserves the signed proposal and executed payloads. The wallet checks the
genesis signature, signed proposal digest and original BLS electorate before
following this history. Keep paid entry disabled until the wallet verifies
the voting transition and the network advertises SCP1, accepts the driver's
account commitment and supports the full checkpoint size.

The test policy permits the threshold BLS election beacon and checks every
historical BLS decision through the independently pinned voting handoff.
Iroha's voting upgrade selects one future election. The old committee
certifies the exact prepared replacement after a full preparation epoch.
A missed election or cancellation requires a fresh governance order.

This testnet exception requires `--finality taira-bls-testnet` when staging
the wallet and requester. The browser and wallet flag the BLS dependency
before payment. A fresh Taira network using the same address prefix cannot
inherit this exception. Leave the default strict profile in place for
post-quantum settlement.

Keep the ratified foundation checkpoint F unchanged. Independently verify
the final archived block A and the complete first current-format block A+1
against both pinned block hashes and execution results. Supply the resulting
`taira-encoding.norito` to `iroha-stock taira-policy --encoding-boundary`.
The final BLS voting height H comes later, with F < A < H. The wallet checks
the original genesis, chain label, BLS history through H, result digest at H
and ordered keys for H+1. From H+1 the wallet checks separate ML-DSA-65
quorums for native votes and execution. Each race read also needs keyed
State membership and a separate ML-DSA-65 witness quorum. The wallet
rejects a history gap, a different handoff or a race interval starting
at or before H. Minamoto still requires ML-DSA from genesis and a
selection process independent of BLS. No public policy ships in the game.

Paid play requires compatible validators, Stock-enabled Torii, ML-KEM
registration, a wallet with the matching native reader, a proof mirror
and a reviewed game origin. The policy alone cannot upgrade the running
validators or make their current BLS votes eligible for staking.
A local four-validator test uses its own genesis.

The native room uses these first-release Torii routes at the pinned origin.
Allow the exact deployed game origin for browser requests, including CORS
preflight. A new SoraFS CID changes the origin. Both Torii and its edge
must expose `x-iroha-entrypoint-hash` and `x-iroha-signed-transaction-hash`.
If either is missing, verify the transaction hash in the wallet before
attempting any new submission. Keep wallet credentials out of the game.

| Route | Purpose |
| --- | --- |
| `GET /v1/games/capabilities` | Public block height, game profiles and integrated Connect limits |
| `GET /v1/connect/ml-kem-768/v1/status` | Dedicated Taira relay network, suite and Connect limits |
| `GET /v1/games/sessions` and `GET /v1/games/sessions/{session_id}` | Public listings and unverified session observations |
| `POST /v1/connect/session`, `WSS /v1/connect/ws` and `DELETE /v1/connect/session/{sid}` | Register, pair and revoke this one-use session. The dedicated relay uses the prefix `/v1/connect/ml-kem-768/v1` in place of `/v1/connect`. |
| `POST /v1/accounts/inspect` | Inspect network-bound participant and spending identities |
| `POST /v1/fees/quote` | The wallet independently requests and verifies an authenticated quote |
| `POST /v1/pipeline/transactions` | Submit the exact locally verified signed transaction once |

The path parameter and exclusive list cursor use 64 lowercase hexadecimal
digits. The application and profile filters, JSON responses, game
instructions and wallet reviews use the full checksummed hash literal.
The browser validates the checksum before deriving a path and compares
the returned session with the full requested ID.

The wallet selects its own proof mirror and verifies the decisions from
pinned genesis, the exact race record and the execution of each signed
transaction. The mirror can serve history in bounded pages. The wallet
retains verified progress between lobby operations in the same process.
For a long chain, open **IrohaConnect Pairing** before scanning a QR.
Enter an existing Stock session ID and choose **Sync Stock history**.
Use **Resume sync** until the wallet reports **Ready**. The mirror sees
the selected public ID. The read does not unlock a key or approve a fee.
For Open, a future session has no row yet. You can sync an existing race
on the same network first. Enter the new race ID when pairing.
Session listings and HTTP admission do not establish execution. The game
does not need operator access to Connect status.

## Open, join and start

1. In **Open**, choose the circuit, grid size, positive per-driver stake,
   absolute join deadline and maximum fee. The deadline must be 1–300 blocks
   after execution. **Check height** gives an endpoint estimate. Leave
   enough time for approval. The game generates a fresh session ID.
2. **Review terms** displays the complete session ID, network, manifest hash,
   stake, current debit and fee cap. Keep these public values. Compare them
   with the intended race and share the public terms with the other drivers.
3. Choose **Review in wallet**. Scan the private one-use QR on the screen.
   The connection uses ML-KEM-768 and a direct ML-DSA-65 spending authority.
   Enter or compare the exact operation, session ID, manifest hash, stake,
   maximum fee, and the deadline for Open. Enter amounts canonically, such
   as `1` or `0.01`. Amount copy buttons copy just the number. Only the
   wallet receives an authenticated fee quote. If the amount differs,
   the game receives a refusal. Check the quote in the wallet. Choose
   **Edit**, enter the exact amount and pair again only if you agree.
4. After verifying the Open receipt, each driver chooses **Join**. Paste the
   session ID or use **Find public lobbies**. The lobby and entry dialog
   load one page of unverified listings at a time. Choose **Next page**
   to continue, even if a page has no open races. **Refresh** in the lobby
   or **Restart search** in the dialog returns to the first page. Entering
   an ID manually stops the search. Join skips full rooms, while Start can
   still find them. Check the full ID, expected stake, track, grid size,
   deadline and payout before approving. Choose the car color and a unique
   gameplay passphrase of at least 12 characters. Save the encrypted backup
   before pairing. Compare the zero-based car number and the lowercase
   SHA3-384 digest of the raw gameplay public key in the wallet.
5. After all intended admissions are confirmed, choose **Start**. The grid
   must be full or past the deadline with at least two participants.
   Starting freezes the original ordered roster.

The browser checks the proposed transaction against the selected terms
and rechecks observed state before delivery. Every write uses exactly one
instruction, an authority-paid Nexus fee cap in XOR and a two-minute
transaction lifetime. The wallet performs its own authorization. A signed
hash or HTTP response never establishes execution. Keep the hash and
verify the receipt in the wallet before retrying or moving to the next step.

Before pairing for Open or Join, the browser checks the public game
capabilities for the exact SCP1 profile and pinned fee asset. It checks
the selected Connect service for enough frame and buffer space to carry
all 8,100 ticks with every seat occupied. It sizes the native certificate, reserves
1 KiB for the transaction and adds the SDK's encrypted frame overhead.
For example, 96,000-byte frames fit six seats and 192 KiB fits eight if
the buffer is large enough. This capacity check does not authenticate the
ledger. Start, Drive, checkpoint relay and settlement remain independent
of these new-entry checks.

For eight drivers the wallet fixture measured a 118,826-byte encrypted
request and a 126,963-byte signed transaction. The authenticated quote
request needs about 162 kB of JSON. Provision the HTTP gateway, transaction
limits and peer relays for these messages too. A successful Connect check
only verifies the advertised local frame and buffer sizes.

## Drive with the original players

1. Select **Drive**, enter the same session and stake, and unlock your
   gameplay key. Supply the encrypted JSON backup if this browser lacks
   the key. The original passphrase is required. Never enter a wallet
   password, recovery seed or signing key into the game.
2. Compare the displayed session and original player accounts with the
   authenticated wallet record. For automatic connections, everyone must
   use the same [Stock signaling relay](#automatic-peer-connections).
   For manual connections, clear the relay field. The lower slot creates an
   offer for the higher slot. Send the entire signed signal privately.
   The higher slot accepts and sends the signed answer back. The lower
   slot accepts the answer. Repeat until every peer is connected. Direct
   connections can expose network addresses. You may supply your own
   STUN or TURN servers as an array of RTCIceServer objects before setup.
3. Choose **Drive**. Use WASD or the arrow keys, Space to drift and Shift to
   boost, or hold the touch controls. Each engine waits for all drivers'
   signed commitments before revealing its six controls. It checks each
   blinded opening and processes batches in original slot order. Network
   delays can slow play. None of the interpolated display frames enter
   the signed replay.
4. At the first terminal batch, compare the winning slots, tick and digest.
   Choose **Sign finished replay** only if the result is correct. This
   gameplay signature binds the network, manifest, original admissions,
   checkpoint and complete tick-major control history. Keep the room open
   until every participant has saved the same signed `.norito` checkpoint.
5. Choose **Review checkpoint fee** to reuse the signed checkpoint in
   memory. A separate relayer can choose **Relay checkpoint**, enter the exact session,
   stake and fee, and select that file. The game replays the inputs and
   checks the signatures before opening a spending request. Confirm the
   terminal tick, winners and original accounts in the wallet. Verify
   execution before choosing **Review settlement** to continue with
   the same session. The [local Taira launcher](stock-requester.md#use-the-local-taira-wallet-flow)
   can display the wallet QR and check execution in the game.
   If someone else pays the settlement fee, use
   [Verify public settlement](stock-requester.md#verify-another-payers-settlement)
   in the desktop wallet to check your award.

The game creates a different ML-DSA-65 key for each network and session.
It stores only an AES-GCM encrypted gameplay seed with a random salt and
nonce. PBKDF2-SHA-256 uses 600,000 iterations. A backup is bound to its
original network and session. Use a strong passphrase and store it apart
from the backup. The browser remembers the terminal digest it signed to
avoid conflicting replays on the same device. That local memory does not
follow an imported backup to another device.

## Automatic peer connections

The Stock relay exchanges signed WebRTC offers and answers between the
original drivers. It is separate from the wallet relay and the SCR1 relay.
Only use an operator you trust with your IP address, connection details,
race scope, slot and public gameplay key. A dishonest relay can interrupt
setup. The browser verifies the peer signature, race and answer's original
offer before accepting a connection. Controls and replay signatures travel
over the WebRTC data channel. No passphrases, wallet QR codes or private
keys are sent to the relay.

Run `npm run stock:signal` with `npm run dev:taira` for local testing.
Set **Optional Stock signaling relay** to `ws://127.0.0.1:8789` in each
browser before setting up Drive. For separate devices, serve the relay
through a TLS reverse proxy supporting WebSocket upgrades. Set
`SORA_CARS_ORIGIN` to the exact HTTPS game origin without a trailing slash,
and optionally set `STOCK_SIGNAL_PORT` for the loopback listener. Direct
all drivers to the same relay process. It keeps connections in memory.
Use rate limits at the proxy. The server accepts one origin, up to 256
connections, and a maximum of 32 messages per second per client.
Use the same reviewed `wss://` URL on both devices or prefill it at build
time with `VITE_STOCK_SIGNALING_URL`. Leave it blank for manual offers.
Signaling does not replace STUN or TURN when a network requires them.

Setup waits two minutes for the original drivers. After a channel drops,
keep both tabs open. The browsers pause sampling and retry that connection
for 45 seconds. A replacement channel checks delivery counters and sends
only the missing signed packets or openings. Keep the result screen open
until all drivers have the checkpoint. Reloading or closing the tab erases
the live delivery history. A timeout cannot award a win or issue a refund.

## Recover or refund

If a peer disconnects, first keep the race open for reconnection. For
a stalled race, expand **Stalled race** and choose **Leave & check
recovery**. After a restart, open **Join by ID**, choose **Recover or
refund** and enter the original checksummed session ID and stake. Choose
**Check recovery** to read the public phase, block height and next action.

The game reads an unverified hint. The wallet verifies the same operation
against the authenticated session, original roster and a fresh block.
Compare the operation, phase, deadlines, missing slots and fee there.
Each write needs a separate approval. Keep the wallet synchronized before
starting a dispute. The 15-block input windows may be short. Verify each
receipt before using **Check next phase after receipt**. Never blindly
resubmit a transaction with an unknown outcome.

| Observed phase | Available action |
| --- | --- |
| Lobby | Expire refunds original stakes only after the join deadline with fewer than two entrants. Otherwise use Start when eligible. |
| Playing | An active driver can sign a challenge. Once the playing deadline passes, anyone can advance without a gameplay key. |
| Selecting checkpoint | A 30-block window allows the ledger to select a jointly signed checkpoint. After the window, advance the deadline. |
| Forced commit | Enter six controls, unlock the original gameplay key and commit. The reveal window starts once everyone commits or someone advances the expired deadline. |
| Forced reveal | Publish only your matching six controls. After the deadline an advance records missing drivers as DNF. With two or more active drivers the next batch may need another commit and reveal. |
| Awaiting proof | Choose [Settle or Claim](stock-requester.md). The native requester derives the result from the authenticated history. |
| Settled or cancelled | Verify payment in the wallet. The next dialog selects Claim. If custody still holds an award, choose the original slot and claim its full outstanding amount for its owner. |

For each of the six ticks, add gas 1, brake 2, left 4, right 8, drift 16
and boost 32. Enter comma-separated numbers from 0 to 63. Keep the six
numbers private until Reveal. The gameplay key derives the opening salt
for this session, epoch, tick, slot and controls. The browser stores an
encrypted copy of these controls for each commitment. Leave the input
blank to reveal on this device. If storage is lost, restore the original
encrypted gameplay backup, use its passphrase and re-enter exactly those
six numbers. An incorrect opening fails before wallet pairing.

**Progress can roll back to tick zero.** The peer replay alone cannot
replace a missing signature. This browser publishes a cooperative terminal
checkpoint and starts recovery from the checkpoint accepted on the ledger.
It does not submit intermediate certificates during the selection window
or recover an externally installed joint pending input certificate. If
all drivers keep playing through forced batches, multiple transactions
per six ticks can outweigh the stake. Check fees before committing.
The native receipt verifier checks the exact next recovery revision.
Concurrent changes can leave a receipt unresolved. Check authenticated
state and the transaction hash before considering another approval.

### Reproduce the recovery checks

Build the matching JavaScript SDK and prepare its verified native host
using Iroha's `scripts/test_js_local.py`. Set `IROHA_JS_NATIVE_DIR` to
the absolute path to the original local-unit artifact directory as in
[the native requester check](stock-requester.md). From Sora Cars run

```sh
npm run test:stock-recovery-native
npm run test:stock-drive-ui -- --recover
npm run test:stock-drive-ui -- --complete --recover
```

The [interoperability test](../scripts/test-stock-recovery-native.mjs)
reads [nine synthetic public rows](../scripts/fixtures/stock-recovery.json)
based on the Rust wallet's `stock_tests::forced_source` fixture. Each
case reconstructs a row from the initial record, participant count and
patch, then checks the SHA-256 of its canonical Norito archive against
the Rust output. The native wallet checks the instruction decoded from
the actual browser draft, including challenge and commitment signatures,
reveal, expiry and deadline advances. The last two cases check an unpaid
refund and a settlement after a driver failed to reveal. Changed
instructions, invalid deadlines and a substituted winner must fail.
This test uses public fixture credentials only.

The two Chromium checks interrupt a peer or withhold the final signature
after 8,100 ticks. The recovery steps use intercepted ledger responses.
For native state transition, DNF, original-owner refund and deferred claim
tests, run `cargo test -p iroha_wallet --lib stock::recovery::` in Iroha.
These checks do not authorize a payment or attest a live block.

## Local checks

Run these from the game checkout after building the matching SDK.

- `npm run test:stock-entry` uses the sibling desktop wallet's wire codec,
  isolated public fixtures and intercepted HTTP. It checks Open, Join,
  Start and checkpoint relay. Two independent engines drive the original
  Tokyo control vector, compare the entire replay and sign identical files.
- [`npm run test:stock-pq-wallet`](stock-mirror.md#verify-a-local-funded-race)
  checks the local strict NPoS policy, six funded transaction receipts,
  recovery from the public mirror and the independent desktop payout
  calculation. It also tests a damaged opening and a wrong network pin.
- `npm run test:stock-entry-ui` exercises the desktop and mobile browser
  room, including Quick Match, discovery, gameplay key encryption and backup recovery.
- `npm run test:stock-match` checks filtering, cancellation, relay registration,
  acknowledgement loss and bounded resumption. Two local browser profiles
  lose the relay sockets and one WebRTC packet, then reconnect and continue.
  Add `-- --complete` for an entire 8,100-tick race and relay review, or
  `-- --mesh` to test a third driver whose links stay up during recovery.
- `npm run test:tournament` checks scoring, roster changes and tournament
  setup on desktop and mobile. Use
  `npm run test:stock-drive-ui -- --complete --tournament` for a full
  two-browser first round, score comparison and second-round review.
- `npm run test:stock-drive-ui` exchanges real WebRTC offers between two
  browser profiles over UDP loopback, rejects an altered offer and checks
  signed inputs against a local ledger fixture. Add `-- --complete` to
  finish the race in real time, sign in each browser, compare both downloaded
  checkpoints and inspect the relay review.
- `npm run test:stock-drive-ui -- --recover` drops a peer, checks fee
  rejection and exercises recovery reviews on an intercepted ledger,
  including the restored backup, wrong controls and DNF. Add `--complete`
  to drive 8,100 ticks and withhold one final signature instead.
- The [requester checks](stock-requester.md#local-checks) cover the
  subsequent settlement and payout paths.

These checks use no funded account or public ledger submission.

### Compare the game with a funded local ledger

To cross a complete validator handoff during a paid race, run
[`npm run test:stock-pq-browser`](stock-mirror.md#browser-entry-through-committee-replacement).
It uses eight local operators and requires the desktop wallet and
the game to verify the same successor settlement.

Run the sibling wallet's four-validator paid entry test as described in
`iroha-demo-javascript/docs/stock-finality.md`. Set both
`STOCK_WALLET_ENTRY=1` and `STOCK_WALLET_CARS=1`. Install the
dependencies in all three checkouts and Playwright Chromium in Sora Cars.
The test passes only public terms, the gameplay public key, quoted amounts,
a draft timestamp and the signed checkpoint to
[the game helper](../scripts/stock-entry-browser.mjs). It uses local balances.

Chromium runs the game's paid entry code against a disposable Torii on
loopback. It checks transport limits, reads the lobby, inspects accounts
and verifies the complete replay. It registers each Connect session,
exchanges encrypted messages with the desktop wallet through Torii,
and submits each approved transaction once. The Rust observer reconstructs
the signed bytes independently and waits for that exact transaction.
Only the browser posts the four wallet transactions. A separate account
relays the final result. Chromium uses the exact quoted creation time
with its real clock. Time spent pairing counts against the original
120-second transaction lifetime. The wallet independently checks the
signed timestamp and the freshness of its authenticated history.
The test uses scripted consent and disposable key storage. Public CORS,
release pins and custody still need deployment checks.
