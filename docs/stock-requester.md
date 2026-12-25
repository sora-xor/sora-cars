# Settle a native Stock race from Sora Cars

**Settle or Claim** in the multiplayer lobby works independently of
[browser race entry](stock-entry.md). A third party can pay the fee. The winning drivers
can stay offline. A settlement decides awards. A separate claim transfers
an original slot's entire unpaid balance to the original owner.

Use this for native Iroha SCP1 sessions. A portable SCR1 race, its exported
proof or its lobby ID cannot be converted to a native game session. The
portable build still uses its own SDK for local replay and the header wallet.
The native requester runs separately because it needs Iroha's compiled Rust
verifier. The [protocol notes](stock-iroha.md) describe the two profiles.

## Provision public pins once

Use a reviewed sibling checkout at `../iroha` with its JS distribution built
and its matching native host. The requester loads the SDK and Connect recipe
from this same checkout. Use the SDK's normal native verification.
Independently provision the desktop wallet as described in the wallet's
`docs/stock-finality.md`. No wallet seed, vault file, signer state, operator
credential or secret is needed by Sora Cars.

For a qualified [standalone Taira relay](stock-connect-relay.md), add
`"connectTransport": "taira-mlkem-v1"` in this network's `public.json`.
Omitting it keeps the integrated endpoint. The requester validates the
Taira network, prefix and origin before selecting the alternate route.

Obtain the public deployment and policy from the network's trusted
distribution. Compare the genesis identity and SHA3-384 policy digest with
independently authenticated records. The requester checks the pin on every
run. A proof mirror cannot set these pins. On a POSIX host, place the
following files under
`~/.sora-cars/stock/<network-hex>/`. Use the 64 lowercase hexadecimal digits
of the NetworkId without the hash prefix and checksum for the directory.
Keep `stock`, the network directory and its `receipts` subdirectory
private to the current user (0700). Use canonical local paths under
trusted parents. The requester rejects symbolic links, multiply linked
files, files owned or writable by other users and directory replacements.

For a first installation the sibling desktop wallet's
`npm run stock:stage` command can prepare these files together with the
wallet deployment. Follow `../iroha-demo-javascript/docs/stock-finality.md`.
For Minamoto, include `--profile minamoto --xor-asset-definition-id "$MINAMOTO_XOR"`
using the canonical definition from the authenticated deployment record.
Compare the policy SHA-256 from an authenticated source, then review
the deployment and SHA3-384 pins before installation. Preserve any
existing wallet position and requester receipts during upgrades.

The default `strict` profile requires post-quantum finality from genesis.
The [original Taira testnet](stock-entry.md#build-and-deployment) relies on
BLS for historical votes and election randomness. Only that specific
genesis accepts the wallet staging option `--finality taira-bls-testnet`.
This writes `"finality": "taira-bls-testnet"` to both private deployments.
The game and wallet flag this exception before approval. No remote service
or QR code can select it. Receipt recovery does not grant permission for a
new payment.

- `policy.norito` is the original public StockFinalityPolicyV1 or, for
  that testnet only, the tagged TairaStockFinalityPolicyV1.
- `public.json` holds the exact network, prefix, Torii and proof mirror origins,
  XOR asset and SHA3-384 digest of the original policy bytes. For example, a
  fresh, strict Taira deployment has this shape. Replace each placeholder independently.

```json
{
  "networkId": "<canonical checksummed network ID>",
  "networkPrefix": 369,
  "finality": "strict",
  "toriiUrl": "https://taira.sora.org",
  "mirrorOrigin": "https://mirror.example",
  "xorAssetDefinition": "<canonical XOR asset definition>",
  "policySha3_384": "<96 lowercase hexadecimal digits>",
  "historyBatches": 1
}
```

Use the canonical fee asset for the selected deployment. Never infer the
Minamoto asset from Taira. The requester checks the staged definition
against the independently verified ledger row. These examples do not
assert that a public deployment or funded session is available.

## Serve and verify the history

Independent operators can [serve public proofs](stock-mirror.md) from
prepublished pages behind their own HTTPS proxy.

The requester uses credential-free HTTPS GETs to the pinned mirror. It
rejects redirects and compressed bodies. The prefix is
`/v1/stock/<network-hex>/`. Use lowercase hex for the network, session and
signed transaction hashes.

- `<session-hex>.norito` serves the current authenticated session.
- `<session-hex>/transactions/<transaction-hash>.norito` serves the execution
  proof at the transaction's block. HTTP 202 or 404 means to poll again.
- `<session-hex>/transactions/<transaction-hash>/review.norito` serves the
  public pre-settlement observation for a relayer's transaction. Keep it
  immutable and retain the matching history and execution proof.
- `history/<first>.norito?through=<target>` serves a page of 1 to 256
  consecutive decisions as `application/x-norito`. The first decision must
  match the requested height. The last must be at or below the target.

The session and execution endpoints can serve a complete StockEvidenceV1
archive as `application/x-norito`. For a longer history, serve
StockObservationV1 with content type
`application/vnd.iroha.stock-observation.v1+norito` and the
`x-iroha-stock-height` header. Use a decimal u64 of at least 2 with no
leading zeros. Omit this header on archives and history pages. Keep the
same representation for confirmation, execution and receipt recovery.
Each response body has a 64 MiB limit and each request has a 15-second
timeout.

The height header selects a download range. The requester starts at height
one and checks every decision against the locally pinned policy. The native
verifier determines the next height and checks that the observation belongs
to this history. A later read in the same command downloads only the missing
decisions. The SDK finishes verifying the native host before the first
mirror request. At both initial sync and the last check before broadcast,
the requester can refresh a verified but stale observation once. The last
check requires the same reviewed session bytes, even on the stale read.

Before pairing and again before submission, the requester checks the
verified review height against the local policy's witness interval. The
policy must cover the review and at least one later block for execution.
An execution in the last covered block can still be verified or recovered
with the original pins. Starting a new approval at that height requires a
policy covering a later block.

`historyBatches` is an optional local setting from 1 to 65535, defaulting
to 1. Each batch allows up to 64 history pages, 512 MiB of page data and
90 seconds. The initial read and its optional refresh share that budget.
Increase the setting for long histories only after checking the expected
cost. Additional batches require verified progress. The requester finishes
initial sync before starting the wallet session. The pre-submission read
also allows the configured number of batches to cover any gap during
pairing. The remaining signed transaction lifetime caps that read, even
across batches. Elapsed time and the transaction's absolute expiry are
checked again before submission. If the read takes too long, use a mirror
with batched pages. Changing the budget cannot extend a signature's life.
Both immediate confirmation and later `receipt` recovery can use the
configured budget for the execution proof. Recovery also verifies the
approved prefix from genesis. Each command starts a new verifier.

For a transient mirror read failure, the requester can retry the same
credential-free GET at the same verified position. Initial sync,
pre-submission confirmation and execution checking each allow two
extra reads across their entire set of pages. The requester honors
integer `Retry-After` delays of up to ten seconds within the remaining
time budget and stops on longer or unsupported delays. Pending execution
responses allow up to 60 polls two seconds apart. They do not reset
the retry count. A malformed proof or a changed transaction still stops
verification. These retries never repeat signing or submission.

An operator with a second copy of the public proofs can add
`"mirrorReplicaOrigin": "https://second.example"` to the requester's
`public.json`. Use a distinct, independently pinned HTTPS origin serving
the same paths. Only credential-free proof reads can switch to the replica.
Both servers may learn the requested heights, session and transaction hash.
Transient errors and unpublished pages use the existing retry budget.
Pending execution polls alternate between mirrors. Invalid proof bytes
stop verification. Keep the same origin pins when recovering a saved receipt.
The wallet has its own deployment and does its own verification.

The wallet checks the chain independently of the requester. For a long
history, open **IrohaConnect Pairing** before starting the command. Enter
the session ID, choose **Sync Stock history** and use **Resume sync** if
needed. The wallet's mirror sees the network, session ID and requested
heights. The read neither signs nor changes the saved position.
Keep the wallet open and approve the transaction separately.

## Use the local Taira wallet flow

After provisioning both readers, run `npm run dev:taira:wallet`. Open
`http://127.0.0.1:3000` and use **Settle or Claim** from the lobby or
**Review settlement** after a checkpoint submission. Confirm the checkpoint
in the wallet first. The button preserves the public session ID.

Choose the operation, enter the exact quoted fee for a paid request and
select **Review with wallet**. The local requester checks the signed history
before showing a private, single-use wallet QR. Scan it in the desktop wallet
and check its independent review. Verify the pool, original slots, accounts
and fee before approving. The game and wallet apply the [fee limits](stock-fees.md)
to 1 XOR races and claims through 8 XOR.

Keep the dialog open through verification. Once a transaction is signed
and the approval is saved, the dialog switches to **Verify my receipt**.
Keep the public transaction hash from the dialog or local terminal. If
the connection drops, check the hash before considering another payment.
Closing the dialog cancels outstanding proof reads and pairing. A transaction
already sent to Torii can still execute.

This launcher serves one request at a time on a fixed loopback address
for the original Taira network. Keep it private. The browser cannot supply
the Torii endpoint, mirror, policy or executable path. A regular build
and the standard dev server provide only the command handoff. No launch
mode enables a missing validator feature.

## Submit and verify from a terminal

In **対戦 → 精算と賞金請求 / Settle or Claim**, paste the checksummed session ID.
Choose the operation. For a claim, select the original zero-based slot.
Enter the exact authority-paid Nexus fee cap in XOR. The lobby copies only
the operation, public network and session IDs, fee and optional slot. The
settings URL and endpoint metadata cannot choose the requester deployment.
Run the command in a private terminal in this checkout. The shell equivalent
uses these variables.

```sh
npm run stock:settle -- settle "$NETWORK_ID" "$SESSION_ID" "$MAX_XOR_FEE"
npm run stock:settle -- claim "$NETWORK_ID" "$SESSION_ID" "$MAX_XOR_FEE" "$SLOT"
```

The requester verifies a contiguous PQ history, membership and Stock
witnesses before pairing. It derives the outcome or reads the outstanding
award from the authenticated row. Compare the printed identity, revision,
awards and fee with your intent. Open the printed loopback address directly
in a private browser window within two minutes. It serves a single QR image
from memory to this computer. Keep both the link and QR private. In the
desktop wallet, choose **Scan screen QR** with a dedicated ML-DSA-65 account,
then close the image window. Select the same operation, session, maximum fee
and optional slot in the wallet. Closing the command cancels
local work. A transaction already submitted can still execute.

The wallet obtains its own finality evidence and authenticated fee quote.
Both requester and wallet require a verified tip at most 60 seconds old
and no more than five seconds ahead. The race itself can be older. If the
tip is stale, check your local clock. An idle chain needs a new block and
an observation witnessed at the new height. Refreshing the same HTTP file
cannot make its evidence current. The requester creates no paid heartbeat.
For a signed transaction, check its hash before starting another request.
If the quote differs, repeat with a fresh request and the exact fee only
if you agree. The requester never adds a margin. After approval it hashes
the signed bytes and verifies that the fresh authenticated session still
matches the reviewed bytes exactly. It checks expiry before submitting once.
Before submission it creates two mode-0600 files, flushes the data and
directory entries to storage, and checks both files are still present.
It never replaces an existing approval.
Keep both private, especially when the network uses full World snapshots.

- `receipts/<transaction-hash>.norito` holds the approved observation or archive.
- `receipts/<transaction-hash>.json` records the verified height and digest,
  representation, evidence digest, policy and request identifiers, network
  prefix, asset definition and exact Torii and mirror origins.

Only **execution verified** reports successful execution. A signed
transaction or lost HTTP response can be checked without repeating payment.
Use the printed command for the exact hash or choose **Verify receipt**
in the same lobby dialog on the computer that sent the original request.

```sh
npm run stock:settle -- receipt "$NETWORK_ID" "$SESSION_ID" "$TRANSACTION_HASH"
```

The receipt command checks the same deployment pins and re-verifies the
retained evidence. Changing `historyBatches` does not change the pins.
For a paged history the mirror must still serve decisions from
genesis. The command reconstructs the exact approved height and digest,
then checks the extension, executed transaction and resulting session.
The historical approval may be older than 60 seconds. It cannot authorize
another payment. The command never pairs, signs or submits. Check the
wallet's own receipt as well. The `outstandingAtExecution` list shows each original owner,
slot and amount still in custody at that block. An empty list means no
claim remained. A null value means the requester could not establish the
payout status. Later claims can change that balance. Every new claim reads
a fresh authenticated session before it asks for consent.

## Verify another payer's settlement

In the game, choose **Verify a relayer’s settlement** and enter the public
session ID and transaction hash. Use the local verification button or run
the equivalent command.

```sh
npm run stock:settle -- verify "$NETWORK_ID" "$SESSION_ID" "$TRANSACTION_HASH"
```

The requester starts a fresh reader with the installed policy, authenticates
the published review, recomputes the awards and checks the exact transaction
and resulting row. This path uses no signing key or local receipt file.
The reported `award` is the original allocation. Check
`outstandingAtExecution` separately for unpaid balances at that block.
An unavailable proof leaves the payment unconfirmed.

Drivers can check a settlement from their own desktop wallet even when a
third party paid the fee. Obtain the public session ID and settlement
transaction hash. Keep the payer's local approval files private.

1. Select the driver's ML-DSA account. Open **IrohaConnect Pairing** before scanning a QR code.
2. Enter the checksummed session ID and the lowercase transaction hash in the settlement field.
3. Choose **Verify public settlement**. Use **Resume sync** if the history check pauses.

The wallet uses the installed strict policy and the mirror sees the two
identifiers. The publisher must [release the review](stock-mirror.md#prepare-a-directory-and-publish)
alongside the execution receipt. After a witness change, install the
successor policy covering both observations. The wallet checks the
relayer's transaction and shows the driver's total award at settlement.
That amount includes any unpaid claim. A missing proof leaves payment
unconfirmed. This lookup never signs or resubmits.

## Local checks

`npm run test:stock-requester` tests the requester lifecycle with simulated
dependencies. `npm run test:stock-request-ui` checks the lobby on desktop and
phone viewports without contacting a public endpoint. `npm run test:stock-local`
exercises the loopback request, private QR, cancellation and receipt recovery
in Chromium with a simulated native requester.

For the separate native check use the matching local-unit artifact from
Iroha's `scripts/test_js_local.py` and a warm Cargo target with the locked
offline dependencies. Use absolute paths.

```sh
export IROHA_JS_NATIVE_DIR="$artifact" CARGO_TARGET_DIR="$target"
npm run test:stock-request-native
```

Match the Cargo profile settings used to warm that target. If the SDK's
local-unit provenance check needs longer than three minutes, run
`NODE_ENV=test IROHA_JS_LOCAL_UNIT_SLOW_VERIFY=1 npm run test:stock-request-native`.
This allows up to 15 minutes for the same artifact checks. It does not
extend the 60 seconds available for a fresh observation. If the Rust
fixture has aged out during generation, repeat on an idle host.

This check rebuilds the exact Rust settlement and claim payloads from the
requester's verified terms, exercises the wallet SDK with public fixture
signatures, compares the signed bytes and verifies both execution receipts.
It runs once with complete archives and once with one decision per page,
including recovery in a fresh verifier for each transaction.
The paged run fetches observations and decisions over loopback HTTP from
the [reference mirror](stock-mirror.md). The test supplies consent and
substitutes local delivery for Torii submission. The Rust wallet fixture
supplies signed synthetic blocks. No network transaction is sent.

The independent cold recovery test starts with public approval files
derived from the Rust fixture and contacts only the receipt and history
routes. It passes no Connect or signing methods to the requester. This
can check older executions when the fixture is too old for a new payment.
To run that check separately, keep the same local environment and run
`node --test --test-name-pattern='cold recovery' scripts/test-stock-settle-native.mjs`.
The normal signing test always enforces the real clock and freshness limit.
