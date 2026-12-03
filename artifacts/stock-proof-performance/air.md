# Stock constraint evaluation, December 2, 2026

This patch targets the stage that evaluates the race constraints and constructs
the quotient polynomial. The baseline is the December trace-commitment build.
All measurements use the same native circuit, Fiat–Shamir transcript, proof
parameters and verifier as that build. [Baseline](commitments.md) · [Incremental patch](air.patch)

The next study measures the proof-of-work search against this build. [Nonce search](grinding.md)

## Full-race results

| 8,100-tick race | Constraint CPU, baseline → new | Reduction | Prover CPU, baseline → new | Reduction |
| --- | ---: | ---: | ---: | ---: |
| Two moving drivers | 0.342 → 0.198 s | 42.1% | 2.705 → 2.580 s | 4.6% |
| Eight moving drivers | 1.793 → 1.124 s | 37.3% | 7.749 → 7.084 s | 8.6% |
| Eight idle drivers, 1,350 checkpoints | 1.675 → 1.048 s | 37.4% | 5.142 → 4.525 s | 12.0% |

The candidate used less CPU for both constraint evaluation and the whole
prover in all 13 paired runs.

On the shared machine, median elapsed time rose from 4.639 to 5.373 seconds
for two moving drivers and from 11.071 to 14.405 seconds for eight. It fell
from 11.658 to 8.316 seconds for the retained checkpoint race. Median peak
resident memory for eight moving drivers was 1,309 MiB on the baseline and
1,310 MiB on the candidate.

Each moving race ran five times per build with alternating order. The retained
checkpoint race ran three times per build. Proving CPU sums eleven per-phase
process counters, including grinding. Constraint evaluation is one of those
eleven phases. All timings are medians from release builds of Rust 1.93.1 on
an Apple M4 Max with four Rayon threads. The raw data includes individual
phase CPU, wall time and peak resident memory. [Measurements and fixture digests](air-results.json)

## Arithmetic

**Low-degree constraints.** At every quotient point the prover needs a sum
of circuit equations weighted by powers of the same transcript challenge.
Once the challenge is known, the prover collects the coefficient for each
linear slot and simple quadratic monomial. For example, a product
`w(l + ax)(r + by)` contributes `wlr` to the constant, `war` and `wbl`
to the linear slots, and `wab` to the coefficient of `xy`. The plan
canonicalizes the pair of slots so `xy` and `yx` share that coefficient.
It keeps gated equations and products of wider linear expressions factored,
which bounds plan storage by the input expression size. It computes the
every-row and transition sums separately because the protocol applies
different zerofiers to them. At each point it evaluates four-coordinate
weighted sums using the existing Goldilocks dot product.

**Lookup helpers.** For one helper with values `a₁, …, aₘ`, write
`P(X) = ∏(X − aᵢ)`. Its contribution is `w·[h·P(β) − P′(β)]`. If
`P(X) = Σ cⱼ Xʲ`, then the factors `wβʲ` and `−jwβʲ⁻¹` depend only
on the transcript and the helper index. The prover precomputes them and
combines them with the row's base-field coefficients. As `P` is monic,
the leading derivative term is also constant across rows. Range lookups
and fixed-table lookups use their respective challenges. With 166 helpers
and 32,768 high-degree evaluation points, the eight-driver race avoids
5,439,488 repeated quartic multiplications in the row loop, before accounting
for the one-time setup. The underlying logarithmic derivative identity is
described by Haböck. [Multivariate lookups based on logarithmic derivatives](https://eprint.iacr.org/2022/1530)

**Quotient rows.** The prover packs eight main or public columns at a time
into a row-major tile. It reads consecutive values directly and handles
wraparound once for the final successor row. The transition factor
`x − ω⁻¹` lies in the base field, so scaling its extension-valued constraint
sum needs four base-field multiplications.

On isolated eight-driver rows, the low-degree evaluator fell from 43.147
to 16.982 microseconds per row (seven alternating samples). The standard
four-value lookup evaluator fell from 25.163 to 21.059 microseconds per
row (three alternating samples). These timings use deterministic dense
inputs and exclude setup. The full proofs above include setup.

## Verification and reproduction

The native release suite passed 77 unit and 20 integration tests. New
tests compare the two optimized evaluators with the independent generic
extension-field equations and exercise short tiles, remainder columns and
cyclic successors. The five application source-catalog tests passed as
well. Every moving run verified the proof and matched the baseline digest.
All six fresh checkpoint proofs reproduced the archived 1,775,284 bytes
exactly and verified successfully.

Start with the baseline worktree described in the trace-commitment study.
Set `STUDY` to the absolute path of this directory, `IROHA_ROOT` to a full
Iroha checkout containing the pinned commit, and `BENCH_ROOT` to the
parent of the comparison worktrees. Run the following on the same machine
for both builds. [Baseline and fixture preparation](commitments.md)

```sh
set -e
pin=7667e62b72bb48d3891269d39e69fc4437f43439
git -C "$IROHA_ROOT" worktree add --detach "$BENCH_ROOT/air" "$pin"
for patch in native december commitments air; do
  git -C "$BENCH_ROOT/air" apply "$STUDY/$patch.patch"
done
for variant in commitments air; do
  (cd "$BENCH_ROOT/$variant" && cargo build --locked --release -p iroha_execution_stark --example race_bench)
done
(cd "$BENCH_ROOT/air" && cargo test --locked --release -p iroha_execution_stark)
for players in 2 8; do
  python3 "$STUDY/compare.py" "$BENCH_ROOT/commitments/target/release/examples/race_bench" \
    "$BENCH_ROOT/air/target/release/examples/race_bench" --players "$players" --threads 4 --pairs 5
done
```

For the checkpoint measurement, use the existing checkpoint example and
authenticated fixture described in the December study. Build it in the
`commitments` and `air` worktrees. Set `RAYON_NUM_THREADS=4` and
`IROHA_EXECUTION_STARK_TIMINGS=1`, then run `checkpoint_bench prove` with
the same fixture directory for each binary. The recorded order was air,
commitments, commitments, air, air, commitments. The example checks every
new proof against the archived bytes and verifies it. Deploying the native
engine requires qualification of its source-bound ledger profile.
[Checkpoint example and fixture instructions](december.md#reproduce-the-retained-checkpoint-proof)
