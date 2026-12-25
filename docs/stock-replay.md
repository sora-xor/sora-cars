# Stock public replay, first release

This page covers portable SCR1 replay. The bundled browser SDK can verify
and export evidence locally. Paid entry and settlement for that portable
format require a matching validator and transaction signer.

For an existing **native SCP1** race, use the [settlement and claim
requester](stock-requester.md). It uses the sibling Iroha SDK and a separate
ML-DSA-65 wallet. The [network tests](stock-iroha.md) cover both immediate
payment and settlement with an outstanding award.

## The claim

Given the independently selected canonical session record, every verifier can
reproduce the first terminal tick, standings, winner slots and accepted input
root. The witness contains public driving controls and existing certificates.
Building or checking it requires no private key, trusted setup, proving service,
committee of game operators or permission from the drivers after the race.
Any fee payer can prepare the settlement. Prize recipients come from original
slots, independently of who submits.

The caller must establish **which record was finalized**. A server response,
an embedded roster or a digest in the same download cannot do this. A record
pin authenticates bytes only to the extent that the caller trusts its source.
A checkpoint authenticates the racers' agreed prefix. Later forced controls,
inactivity decisions, custody identities, fees and ledger finality rely on the
ledger. The record alone cannot prove that the chain accepted them lawfully.

This is a public computation. Anyone verifying it sees the controls and
performs every driving step. There is no zero knowledge, sampling, proof of
work or probabilistic STARK soundness parameter. The previous single-statement
FRI estimates do not apply. Archived worker exports and teaching bundles are
ineligible for settlement under this profile.

## Independent verification

Use the room's public replay export. The file must include `history_evidence`
and `pq_signatures` for the selected checkpoint. The recovery export can
still be useful before all evidence is present. A missing evidence diagnostic
means it is incomplete for settlement.

Obtain the pre-settlement `source.json` separately as a GameSessionRecordV1, and the expected
lowercase SHA3-384 of its binary SDK encoding from an independently
authenticated source. The pin is over **canonical bytes**, with no JSON,
transport header, domain prefix or rejection counter. The CLI ignores the
embedded endpoint view. From the repository root, after installing the locked
dependencies, use a fresh destination directory.

```sh
npm run stock:proof -- build source.json "$RECORD_SHA3_384" public-replay.json stock-export
npm run stock:proof -- verify source.json "$RECORD_SHA3_384" stock-export/bundle.json
cargo run --release --locked --manifest-path native/stock/Cargo.toml -- stock-export "$RECORD_SHA3_384"
```

The browser and TypeScript tool use the same builder. The Rust executable
reads `record.bin`, `envelope.bin` and `outcome.bin` without JavaScript.
It checks the pin, rebuilds the public statement and compares the complete
outcome. An integrator already holding a validated canonical ledger record can
call `stock_replay::verify` directly. The ledger must supply the record and
enforce the application, chain, phase, height, custody and finality policies.

## Format and verification order

1. The manifest selects 2–8 original slots, 6 ticks per batch, a maximum
   of 8,100 ticks and one of three compiled tracks. Admission data is the
   car byte followed by a 1,952-byte ML-DSA-65 public key. Each participant
   also has an Ed25519 gameplay key. A private invitation covers both keys.
   Wallet keys and gameplay seeds have separate purposes.
2. Recompute the complete manifest, admission and dispute commitments. Check
   the selected checkpoint under both keys of every original participant.
   Ed25519 signs the SDK purpose-104 checkpoint frame. Pure ML-DSA-65 signs
   SHA3-384 of the ASCII domain `sora-cars/stock/checkpoint/v1`, a zero
   byte and that exact frame. The SDK frame includes the network, session,
   admission, manifest, epoch, tick, input root, state root and terminal flag.
   This is application-level hashing before signing, distinct from HashML-DSA.
3. The binary payload is at most 98,304 bytes. All lengths below derive from
   the trusted record. The SDK envelope also binds the execution profile,
   network, session, source, manifest, admission, transcript, dispute and
   outcome. The separate GameOutcomeV1 must match byte for byte.

| Position | Encoding |
| --- | --- |
| 0 | Four ASCII bytes `SCR1` |
| 4 | 48-byte complete record binding |
| 52 | Physical terminal tick, unsigned little-endian u16 |
| 54 | One control byte per tick per original slot, tick first, through the accepted frontier |
| After controls | One 3,309-byte ML-DSA-65 signature per original slot in order |
| Remainder | Canonical GameReplayEvidenceV1 with an empty transcript and exact current openings |

4. The binding hashes `sora-cars/stock/record/v1`, a zero byte, the full
   48-byte profile commitment, canonical GameSessionRecordV1 and a one-byte
   counter. Take the first counter from 0 through 15 whose SHA3-384 digest
   has six little-endian u64 limbs below 0xffffffff00000001, as required by
   the generic record binding codec. Reject if none qualify. This operation
   preserves the entire selected digest. The 32-byte marked registry ID is a
   lookup key. The full profile commitment participates in every binding.
5. Reject omitted, repeated, misordered or conflicting intervals, altered
   retained bytes, duplicate or invalid removals, nonzero inactive controls,
   undefined bits, missing signatures and mismatched current evidence.
   Each checkpoint root is taken before removals at its tick. All retained
   state anchors must match deterministic execution. After the selected
   checkpoint, every interval must have a ledger-owned forced row.
6. Apply removals at the boundary, then test terminality. At the first terminal
   boundary T freeze eligibility and stop advancing physics. Hash and validate
   all later accepted intervals, including removed slots and unused controls.
   They cannot change prizes. The result retains both T and the accepted
   frontier. See [the boundary rule](game-terminal-history.md) and
   [exact decimal payouts and wallet consent](stock-wallet-approval.md).

Only the selected checkpoint carries the complete dual certificate. Earlier
state anchors are authenticated by the pinned source and reproduced from the
same history. The public evidence must remain available. A peer withholding
its signature can prevent a new cooperative checkpoint. An unavailable
selected certificate or missing public history fails closed. The first
release must retain the corresponding evidence when publishing checkpoints
and support independent retrieval before enabling stakes.

## Engineering checks

- `npm run test:stock` runs native boundary tests and passes the same public
  files through both implementations on all three tracks. It checks changed
  pins, controls, signatures, terminal ticks, outcomes and trailing data.
- `npm run stock:bench` checks moving 2- and 8-driver histories, each with
  1,350 anchors. On POSIX hosts it reports 11 warm native verifications,
  median process CPU and total wall time, including signatures, source binding,
  state roots and awards. The inputs are synthetic. File I/O, validator block
  scheduling, custody and consensus latency are outside the timer.
- `npm run stock:formal` uses Lean 4.30.0 and the locked Rust library. The
  [proof scope](../formal/stock/README.md) explains the assumptions.
- `node scripts/stock-profile.mjs` checks the generated profile, including
  the actual verifier, simulation and road catalog. Review changes before
  regenerating with `npm run stock:profile`. Benchmark code, prover settings,
  GPU kernels and the experimental circuit are excluded. The signed source
  snapshot remains unchanged. Record toolchain, lockfiles and binary hashes
  separately for deployment.

## Local measurements

The [small conformance vector](../tests/fixtures/stock-replay/README.md) is
enough to run the Rust verifier without Node. For capacity checks, two
synthetic moving races ran for 8,100 ticks on Neon Tokyo. Both retained all
1,350 checkpoint roots. The table records byte counts and median process CPU
on an Apple M1 Ultra with the native release build.

| Drivers | Source | Payload | Envelope | Outcome | CPU per verification |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2 | 163,279 | 22,909 | 23,329 | 125 | 14.6 ms |
| 8 | 176,888 | 91,363 | 91,783 | 223 | 20.4 ms |

A separate eight-driver memory run used `/usr/bin/time -l` around the native cost
example and reached 5,636,096 bytes maximum resident size. This includes
the input files in memory and excludes the TypeScript builder. The 11 calls in that run
took a median of 27.2 ms CPU and 9.76 seconds total wall time on a heavily
contended host, compared with 2.15 seconds total in the benchmark above.
Use dedicated validator hardware to determine capacity and a tariff.
The [wallet measurements](stock-wallet-approval.md) count the additional
transaction and Connect framing. Earlier standalone STARK timings used
different authentication work and cannot establish a speedup factor here.

## Remaining release gates

The checkpoint layer uses [ML-DSA-65](https://csrc.nist.gov/pubs/fips/204/final)
and [SHA3-384](https://csrc.nist.gov/pubs/fips/202/final). No end-to-end
post-quantum claim is made. The current wallet, ledger authorities and
forced-round authorization still have classical dependencies. The Rust
implementation's [security notice](https://docs.rs/ml-dsa/latest/ml_dsa/)
also warrants review before use with funds.

Deployment needs a matching registered validator implementation, durable
public evidence, authenticated post-quantum account and ledger authorization,
independent review of the two implementations and dependencies, and a
calibrated verification tariff. Charge for source bytes, signature checks,
retained interval and anchor work, and the bounded replay even on rejection.
Measure block throughput, peak memory, fee limits and time to finality on
the target network. Finally exercise a moving race through a real approved
transaction, finalized receipt and exact balance and item reconciliation.
No endpoint readiness flag can grant this qualification.
