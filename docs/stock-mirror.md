# Serve public Stock proofs

An independent operator can serve the [requester](stock-requester.md) and
desktop wallet from published Norito pages. The server needs a public file
directory and an HTTPS reverse proxy. It does not need a full history archive,
a native SDK, a wallet, a validator key or access to a node. Clients verify
every decision from pinned genesis and authenticate each observation.

**Only publish proofs explicitly authorized for public distribution.**
Never point this process at node storage, a wallet, a requester deployment
directory, test exchange files, validator secrets or private World snapshots.
An observation can include sensitive state in its membership proof. Inspect
what the network's exporter discloses before enabling publication. The
mirror does no redaction, signing, finality checking or proof generation.
If the exporter cannot supply authorized proofs, keep the mirror offline.

Keep the current session observation fresh even when the race has stopped
changing. Approval uses the verified block time and expires after 60
seconds. On an idle network, wait for a new finalized decision, publish its
page, and obtain a new membership proof and witness responses at that tip.
A new HTTP timestamp cannot refresh old evidence. Preserve the original
transaction receipts at the heights where execution actually occurred.

## Verify a local funded race

Run `npm run test:stock-keyed-native` with the sibling Iroha workspace
and `IROHA_JS_NATIVE_DIR` pointing to a verified local-unit artifact.
The command executes a disposable paid race in Core with four native
ML-DSA validator keys and keyed State, then commissions separate test
execution and witness keys through the operator test. It serves the
public files on loopback. The native SDK must authenticate history from
genesis, verify all six transaction receipts, reject a substituted hash
for each and match the final current row. The command removes its
temporary files. This uses one in-process executor and a test State
setup. It does not deploy a network or spend live funds.

For the signed PQ NPoS profile, use the matching freshly built artifact and run
`npm run test:stock-pq-beacon`. This separate in-process rehearsal crosses
a six-height epoch. The freeze is at H4, the opening at H5 and the
retention decision at H6. The H7 settlement payer is outside the race.
The native SDK must reject a changed byte of each public frame without
moving the history cursor, accept the authentic retry and verify all six
receipts. The default four-daemon network test uses a fixed committee.

For signed PQ epochs on four separate local daemons, set the SDK path
and run `npm run test:stock-pq-network`. It selects the signed NPoS genesis
and automatic native peer delivery. The gate expects two verified draws
at H7 and H15, retention at H8, cancellation of an unready successor at H16,
read-only replay and restart, then settlement by a separate payer at H17.
The game and desktop readers each check the four public beacon frames
and reject a damaged page before retrying. The test uses disposable local
operator homes and keeps the same native committee throughout.

Use `npm run test:stock-pq-rotation` for the separate eight-process gate.
Four incoming operators pay to register and sign readiness after the first
draw. The test expects a complete handoff at H16, restarts one outgoing and
one incoming operator, then continues through the new committee's first
draw at H23 and boundary at H24. Three of the incumbents load an independently
approved key assignment while running. The new witness interval is H17–24.
Fresh game and desktop readers must reconstruct the entire history from H1
and reject a damaged version of each of the six public beacon frames.
The desktop must refuse H17 without the original H16 decision. H24 cancels
the second preparation after no operator signed that new challenge.
This gate exercises voting, handoff and wallet policy recovery.

### Browser entry through committee replacement

Run `npm run test:stock-pq-browser` to follow one paid race across a full
change of validators and Stock witnesses. Use a verified local SDK in
`IROHA_JS_NATIVE_DIR`, the sibling desktop checkout with its test dependencies,
Playwright Chromium in Sora Cars and Python 3.11 or newer for the execution
vote relay. Set `IROHA_STOCK_PYTHON` to the absolute interpreter path.

On eight local processes, Chromium posts the desktop-approved Open, Join,
Start and terminal checkpoint transactions at H20, H21, H23 and H24.
The second driver's native Join occupies H22. The retiring committee
authenticates the checkpoint and the handoff at H24. The incoming
witnesses certify the unchanged terminal row at H25. A separate account
pays for settlement at H26.

The desktop must recover the H24 receipt in a fresh process, renew the
witness policy, then verify the relayer's H26 settlement through the
wallet's read-only **Verify public settlement** action. Neither receipt
lookup may change the renewed H25 position. The game starts a separate reader with that
H24 digest and the H25–36 witness policy. It replays the mirror from H1,
rejects altered beacon frames and a skipped handoff, and reconstructs the
six-unit award from the H25 observation published with the H26 receipt.
Both proofs are fetched over loopback HTTP. The game verifies the H26
receipt, compares the current row and checks that both claims are clear.
The two readers share the native verification implementation. The test
uses scripted approval, disposable keys and local balances on one host.

### Recheck the two-driver payout after shutdown

The [reduced-fee run](stock-fees.md) uses a 1 test XOR stake per driver.
To keep its public proofs after the eight processes exit, run the following
from the game checkout with the same verified local SDK.

```sh
STOCK_KEEP_PROOFS=1 npm run test:stock-pq-browser-one-xor
```

Record the operator's `STOCK_KEYED_POLICY_SHA256` separately. The four
fields of `STOCK_KEYED_RECEIPT` are the network, session, height and
settlement transaction. Check the height is 26. Save the entire directory
named by `STOCK_PUBLIC_ARCHIVE`. It contains only the policy, 26 history
pages, the H25 review and the H26 receipt. Local test keys and wallet
state are discarded. Treat the output as an isolated test fixture.

In a fresh process with the same SDK, pass those independently recorded
values in this order, omitting the height.

```sh
NODE_ENV=test IROHA_JS_LOCAL_UNIT_SLOW_VERIFY=1 npm run --silent stock:verify-handoff -- \
  "$directory" "$policy_sha256" "$network_hex" "$session_hex" "$transaction_hex"
```

The verifier serves only the retained evidence over loopback. It starts
from genesis, verifies the committee change, derives the award and checks
the exact transaction. No wallet or remote node is needed. For this run,
expect a 1 XOR stake, 2 XOR pool, slot 0 as the sole winner and an empty
`outstandingAtExecution` list. Missing or altered evidence fails verification.
An archive supplied together with its own pins cannot authenticate which
network or transaction you meant to check. This verifies the isolated
payout. Fee accounting requires the separate balance and fee evidence.

To check the same archive through the game, run
`npm run test:stock-handoff-ui --` with the same five arguments and
environment. A fresh Chromium profile opens the settlement dialog against
the isolated network pin. The test first substitutes another hash and
requires an unconfirmed result. It then checks the original hash, award
and absence of any unpaid balance. The test intercepts outbound browser
traffic and exposes only read-only verification through the local requester.

### Local wallet and build requirements

With the sibling `iroha-demo-javascript` desktop checkout and its test
dependencies available, `npm run test:stock-pq-wallet` repeats the in-process check
and opens the public files in a new wallet process. The wallet receives
the operator's policy digest, network, session and settlement transaction
pins. It must independently review H6, reproduce the award and establish
that neither slot has any unpaid claim at H7. This checks receipt recovery
without authorizing a new payment.

The network tests build the daemon and integration harness together, then
build the operator. They use the exact executables Cargo reports for this
checkout. To warm the offline builds from the sibling Iroha checkout, run

```sh
export CARGO_PROFILE_DEV_DEBUG=0 CARGO_INCREMENTAL=0 VERGEN_GIT_SHA=local-fast-build
CARGO_TARGET_DIR="$PWD/target/stock-verify" cargo build --locked --offline \
  -p integration_tests --test core_api -p irohad --bin iroha3d_pq
CARGO_TARGET_DIR="$PWD/target/stock-operator" cargo build --locked --offline \
  -p iroha_cli --bin iroha-stock
```

The browser handoff builds the operator in `target/stock-handoff-operator`.
Use that target for the second command when warming this test. Both wallet
processes check the exact executable path.

Return to Sora Cars, set `IROHA_JS_NATIVE_DIR` as above and run
`npm run test:stock-keyed-network`. The test requires two signed genesis
changes and four independent validator support signatures for each. The
local changes are due at heights 6 and 11. It checks six transactions at
heights 12–17, including an exact historical row recovered by replay on a
stopped validator. The public mirror must verify through the same reader
as the in-process test. The gate uses Iroha's `scripts/sumeragi_pq_relay.py`
on loopback. Three of four validator endpoints publish votes while all
four nodes independently assemble decisions. Use Python 3.12 on PATH or
set `IROHA_STOCK_PYTHON` to an absolute Python 3.11+ executable. See
`docs/source/sumeragi_pq_archive.md` in Iroha for HTTPS deployment,
separate read-only exports and isolated writable peer directories. The
short notice, test qualifications and test accounts are confined to this
disposable network.

### Run the browser, wallet and mirror together

With the same two binaries, the original verified SDK artifact and the
sibling `iroha-demo-javascript` checkout prepared, install the wallet's
test dependencies and Playwright Chromium in Sora Cars. Run
`npm run test:stock-commissioned` from Sora Cars. Set
`IROHA_JS_NATIVE_DIR` to the canonical absolute artifact directory.
The wallet and game each check the producer record against the checkout.
Rebuild the binaries and artifact after changing their sources.

The command runs four disposable local networks in sequence. The first
reserves six test XOR, restarts a validator with the award outstanding,
then authorizes a separate claim to the original winner. The second
checks immediate delivery. The third posts paid race entry from Chromium
and uses a different account to settle. Each wallet test must recover its
last approved transaction in a fresh process without the signing key.
The fourth checks all six published receipts and substituted hashes.
The tests also compare the actual driver and custody balances on all
four replicas. These extra queries never authorize a wallet action.

This exercises fixed ML-DSA committees using test balances, loopback
services and scripted consent. It cannot qualify the public NPoS beacon,
independent key custody or a production wallet build.

## Prepare a directory and publish

Use an exclusively managed local directory named after the network's 64
lowercase hexadecimal digits. Use the canonical absolute path, including
all resolved parent directories. Keep the directory and its parents under
trusted control. The server rejects a group- or world-writable root, linked
files, nonregular files, replaced directories and paths outside its fixed
file names. Give the server read access only. A single local publisher
should own the write path. The helper creates files with mode 0600, so a
read-only mount of the publication directory can separate the two processes.

For example, set `NETWORK_HEX` to the independently selected network and
`PUBLIC_ROOT` to a dedicated canonical directory. Run from the game checkout.

```sh
mkdir -m 700 "$PUBLIC_ROOT/$NETWORK_HEX"
node scripts/stock-mirror.mjs "$NETWORK_HEX" "$PUBLIC_ROOT/$NETWORK_HEX" 9143
```

The sibling Iroha checkout builds `iroha3d_pq` and `iroha-stock`.
The validator can opt in to retaining scoped proofs for public Stock
changes on governed keyed State. The operator commands in
`crates/iroha_cli/README.md` commission separate witness keys, verify
the public prefix and write the mirror's exact disk format. Use
`iroha-stock publish --mirror "$PUBLIC_ROOT"` with the selected policy,
export, height, session and witness response directories. The command
creates the network child directory. Verify published receipts with
`iroha-stock receipt` at the actual execution height. Its cold replay
reads immutable pages and observations while the live publisher can keep
advancing. Receipt output uses its own writer lock. Keep the earlier
reviewed observation for every operation except Open. Use one writer,
and give this server read access only. The server does not route the
assembler's private observation inventory or its writer lock.

If the reviewed row is authorized for public distribution, add
`--publish-review` to the receipt command alongside `--prior`. This
publishes the exact observation checked against that successful transaction.
The review stays available under the transaction hash even when the current
row advances. A missing review requires a separate trusted copy of the
original review bytes or a retry after publication. A reader checks the
observation against history at its own height before verifying the receipt.

When a race has not changed recently, a public reader can request
`GET /v1/games/sessions/<sessionHex>/proof` from Torii with
`Accept: application/x-norito` at the current certified height. Stage
the response outside the web root and validator storage. Pass `--row`
to the witness and publish commands or use `iroha-stock stream --rows`
with a dedicated directory. The operator verifies the original response
against the exact signed execution before publication. Only the resulting
witnessed observation belongs on the mirror. A fresh HTTP response for
an old execution cannot refresh its timestamp.

For a custom exporter, use the local helper. The following calls show
a single decision, a current observation and a receipt. Use the respective
bytes and heights supplied by the authorized exporter. All heights are
canonical decimal strings. Hashes are lowercase hex without prefixes.

```js
import { stockPublisher } from './scripts/stock-mirror.mjs';

const publish = stockPublisher({ directory, networkHex });
publish.history({ first, pageBytes });
publish.current({ sessionHex, height, observationBytes });
publish.review({ sessionHex, transactionHashHex, height, observationBytes });
publish.receipt({ sessionHex, transactionHashHex,
  height: executionHeight, observationBytes: executionObservationBytes });
```

- Publish the original genesis decision at height one. Publish a single
  StockHistoryPageV1 decision at each successive height before publishing
  observations there. Genesis occurs only on pages starting at one.
- For efficiency, also publish one larger StockHistoryPageV1 for a starting
  height with `publish.history({ first, last, pageBytes })`. Both ends are
  inclusive. A batch contains 2 to 256 consecutive decisions. Keep single
  decisions available for targets inside a batch and clients resuming at
  other heights.
- Publish the latest StockObservationV1 for each session. Refresh it as
  certified blocks arrive. Both clients require a fresh tip for consent.
  Publish transaction observations at the exact execution height and retain
  them along with history so older receipts can be checked again.

The local format stores an eight-byte unsigned big-endian height followed
by the raw Norito frame. For history the stored height is the last included
decision. The header never enters the response body. Each frame must fit
in 64 MiB. The single-writer helper stages a complete file, flushes it,
atomically replaces `current-<session>.stock` and flushes the directory.
It accepts an identical retry at the same height and rejects conflicting
or older observations. Publication of
`receipt-<session>-<transaction>.stock`, `review-<session>-<transaction>.stock`,
`history-<first>.stock` and
`batch-<first>.stock` is create-only. A duplicate raises `EEXIST`.
Use a filesystem supporting atomic rename and link creation. Never edit a
published file in place. Clients reject falsely labeled proofs.

## Recover an interrupted publication

The publisher creates an immutable page or receipt by linking the complete
staged file under its final name and removing the staging name. A crash
between those steps leaves two links to one file. The server refuses to
serve it and another publication gets `EEXIST`.

Stop the local writer. In the network directory, use `ls -lai` to identify
the final file and the matching `.stage-<48 lowercase hex digits>` with the
same inode and a link count of two. Verify that this is the intended public
proof against your exporter. Set `PUBLICATION` and `STAGE` to the exact
file names without directory prefixes. Run the local maintenance command.

```sh
node scripts/stock-mirror.mjs recover "$NETWORK_HEX" "$PUBLIC_ROOT/$NETWORK_HEX" "$PUBLICATION" "$STAGE"
```

The command checks the file types, link counts, device and inode, frame
size and height. It removes only the matching staging name. It cannot
authenticate the proof, recover an unpublished frame or replace an existing
observation. Confirm the original publication now has one link and serves
the expected bytes before resuming the writer. If the names or metadata
do not match, keep the file offline and reconcile it with the exporter.

## Expose HTTPS

The server binds only to `127.0.0.1`. Point a dedicated HTTPS origin's
reverse proxy at `http://127.0.0.1:9143` and set the upstream Host to
`127.0.0.1:9143`. Keep the original path and query, status, content type,
content length and `x-iroha-stock-height` header. Disable compression,
redirects, credential forwarding, caching and request logging. The paths
reveal session and transaction identifiers. Apply rate limits and restrict
the proxy to plain GET requests. Never expose the directory as static files.

Under `/v1/stock/<network-hex>/` the proxy serves four routes.

| Suffix | Response |
| --- | --- |
| `<session>.norito` | Current observation |
| `<session>/transactions/<transaction>.norito` | Immutable execution observation |
| `<session>/transactions/<transaction>/review.norito` | Optional immutable observation reviewed before execution |
| `history/<first>.norito?through=<target>` | Batch ending by the target, otherwise one decision |

Observations use `application/vnd.iroha.stock-observation.v1+norito` with
the `x-iroha-stock-height` header. History uses `application/x-norito`
without that header. A missing publication returns HTTP 404. Clients may
poll again for a pending transaction. Invalid local frames return HTTP 503.
The server caps connections at 16, headers at 8 KiB and 32 fields, and
connection lifetime at 15 seconds. Configure clients with the public HTTPS
origin only. A mirror cannot supply the network trust pins.

Run `node --test scripts/test-stock-mirror.mjs` for loopback checks.
The [native requester test](stock-requester.md#local-checks) also sends
the paged Rust fixture through a temporary loopback mirror.
