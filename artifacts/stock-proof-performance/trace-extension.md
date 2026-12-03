# Stock trace extensions and Merkle commitments, December 2, 2026

The next study benchmarks witness generation, LogUp helpers, quotient evaluation and DEEP composition against this build. [Witness and composition results](composition.md)

This patch accelerates the two most expensive phases of the eight-driver Stock prover. The main commitment binds the race trace. The LogUp commitment binds the lookup witnesses. Each phase extends field-valued columns to a larger domain and hashes their rows into a Merkle tree. The baseline includes the December nonce-search optimization. Each Stock proof uses the same statement, circuit, transcript and 20-bit work target in both runs. [Baseline](grinding.md) · [Incremental native patch](trace-extension.patch)

## Full-race measurements

| 8,100-tick race | Main + LogUp commitment CPU | Reduction | Whole-prover CPU | Reduction |
| --- | ---: | ---: | ---: | ---: |
| Eight moving drivers | 4.582 → 3.297 s | 28.0% | 7.090 → 5.731 s | 19.2% |
| Two moving drivers | 0.915 → 0.655 s | 28.4% | 1.951 → 1.663 s | 14.8% |
| Eight idle drivers with 1,350 checkpoints | 1.842 → 1.097 s | 40.4% | 4.324 → 3.594 s | 16.9% |

The candidate used less CPU for the two commitments in 13 of 13 pairs and less CPU for the whole prover in 13 of 13. The median whole-prover reduction within a pair was 19.2% for eight moving drivers, 13.9% for two moving drivers, 17.1% for eight idle drivers.

Median elapsed proving time on the shared host was 26.080 → 22.823 s for eight moving drivers, 8.149 → 7.114 s for two moving drivers, 21.683 → 18.237 s for eight idle drivers. Median peak resident memory for the full process was 1,309.3 → 1,310.7 MiB for eight moving drivers, 264.2 → 265.2 MiB for two moving drivers, 563.9 → 578.1 MiB for eight idle drivers.

All runs used release builds of Rust 1.93.1 on the same shared Apple M4 Max with four Rayon threads. The prover CPU figures sum its eleven phase counters. Commitment CPU sums the main and LogUp commitment counters **within each run**, then takes the median for that build. The counter for constructing the LogUp witness is separate. Each moving fixture ran five alternating pairs. The retained fixture ran three. [All phase counters, peak process memory and proof identities](trace-extension-results.json)

## Goldilocks butterflies

A transform butterfly returns `a + bt` and `a − bt` modulo `p = 2⁶⁴ − 2³² + 1`. The coefficient `t`, called a twiddle factor, is reused across many butterflies. The prover stores `tR mod p` once, where `R = 2⁶⁴`. All trace values stay in their usual canonical representation. Each product then needs one full-width multiplication and a specialized Montgomery reduction. [Montgomery, *Modular Multiplication Without Trial Division*](https://doi.org/10.1090/S0025-5718-1985-0777282-X)

For `T = b·(tR mod p)`, choose `m = low(T)·(1 + 2³²) mod R`. Since `p·(1 + 2³²) ≡ 1 mod R`, the low words of `T` and `mp` agree. Therefore `(T − mp)/R = high(T) − high(mp) ≡ bt mod p`. Both high words are less than `p`. Writing `m = H·2³² + L` gives `high(mp) = m − H − [L > H]`. The carry in the addition used to form `m` supplies that last bit. This eliminates a second full-width product. Twiddle table entries remain eight bytes. [Goldilocks reduction derivations and implementation comparisons](https://xn--2-umb.com/23/gold-reduce/)

## Trace columns with two changes

In the eight-moving-driver trace, 106 of 1,136 distinct main columns changed value exactly twice around the cyclic domain. Each takes a base value except for one interval at a second value. All 668 distinct LogUp columns had more than four changes. The prover checks the values in each distinct main column and applies the interval formula only when the entire trace matches.

Let `ω` generate the `n` trace points, and let `R(X)` be the degree-below-`n` polynomial with `R(ωᵏ) = k` for `0 ≤ k < n`. Suppose the column equals `v` on `[a,b)` and `u` elsewhere. Put `s = (v − u)/n`. Its interpolation polynomial is

```text
f(X) = u + (b − a)·s + s·[R(ω⁻ᵇ X) − R(ω⁻ᵃ X)].
```

On the trace domain, the bracket equals `a − b + n` inside the interval and `a − b` outside. Both polynomials have degree below `n`, so equality on the trace domain establishes equality at every extension point. The prover extends the ramp once on demand. Each accepted column takes two rotations within each coset, one subtraction, one multiplication and one addition per output. The shared ramp occupies 512 KiB for Stock and is released before the rows are hashed. The dense transform handles the other column shapes. A related 2026 Plonky3 optimization exploits repetition in periodic columns during quotient evaluation. [Plonky3 periodic-column implementation and tests](https://github.com/Plonky3/Plonky3/pull/2197)

## Merkle leaves

A field element's canonical little-endian encoding is exactly one BLAKE2b message word. On AArch64 NEON, the prover works on 64 rows at a time. It puts the corresponding words of adjacent rows into two independent 64-bit lanes. It reads the columns needed for one 128-byte hash block at a time and keeps the 32 pairs of chaining states between blocks. This removes the intermediate row-byte buffer on full tiles. For a 1,385-column matrix that buffer would hold 709,120 bytes per worker. Short tiles and other architectures use the existing canonical byte encoder. The verifier checks each leaf with its existing hash. Both lanes compress full independent BLAKE2b-384 messages and set the final flag on the last block, including an exactly full last block. [BLAKE2b message words, byte counters and final block flag](https://www.rfc-editor.org/rfc/rfc7693#section-3.2)

In isolated CPU measurements, extending a dense 8,192-coefficient column to eight cosets fell from 1.199 to 0.912 ms with the new butterfly. For a single-interval column, the new dense transform took 0.841 ms and the rotated-ramp method took 0.155 ms, with the ramp already prepared. Each comparison used seven samples with 64 column evaluations per sample. A separate prototype hashed 1,536 representative wide rows in 18.423 ms after packing them and 16.016 ms directly from columns, using paired BLAKE2b in both cases (five samples). The full-race measurements include ramp setup, column gathering and tree construction.

## Verification and reproduction

The native release suite passed 84 unit and 20 integration tests. The field tests compare against direct 128-bit integer remainders. Polynomial tests evaluate every interval boundary on small domains against Horner evaluation, and the commitment tests compare complete leaves and roots with the canonical byte encoder. The x86-64 macOS release binary passed 6 focused tests under Rosetta, the x86-64 Linux release library type-checked, and all five application source-catalog tests passed. Timings cover Apple silicon only. Every moving-race proof verified with the archived byte length and BLAKE3 digest. All six retained-race proofs matched the archived 1,775,284 bytes exactly and verified. Z3 4.15.4 found no counterexample to six bit-vector properties covering low-word cancellation, the high-word calculation and canonical addition and subtraction. These checks quantify over 64-bit words and cover the arithmetic model. Run `z3 montgomery.smt2` to reproduce them. [Arithmetic certificate](montgomery.smt2)

Start with the pinned Iroha checkout and the grinding baseline described in the previous study. Set `STUDY` to the absolute path of this artifact directory, `IROHA_ROOT` to a full checkout containing the pinned commit, and `BENCH_ROOT` to the parent of the benchmark worktrees. [Baseline preparation](grinding.md#reproduce)

```sh
set -e
pin=7667e62b72bb48d3891269d39e69fc4437f43439
git -C "$IROHA_ROOT" worktree add --detach "$BENCH_ROOT/trace-extension" "$pin"
for patch in native december commitments air grinding trace-extension; do
  git -C "$BENCH_ROOT/trace-extension" apply "$STUDY/$patch.patch"
done
for variant in grinding trace-extension; do
  (cd "$BENCH_ROOT/$variant" && cargo build --locked --release \
    -p iroha_execution_stark --example race_bench)
done
(cd "$BENCH_ROOT/trace-extension" && cargo test --locked --release -p iroha_execution_stark --lib --tests)
for players in 8 2; do
  python3 "$STUDY/compare.py" "$BENCH_ROOT/grinding/target/release/examples/race_bench" \
    "$BENCH_ROOT/trace-extension/target/release/examples/race_bench" --players "$players" --threads 4 --pairs 5
done
```

For the retained race, build the checkpoint example in both worktrees with the pinned circuit. Set `RAYON_NUM_THREADS=4` and `IROHA_EXECUTION_STARK_TIMINGS=1`, then run `checkpoint_bench prove` on the archive. The run order was candidate/baseline, baseline/candidate, candidate/baseline. The native ledger profile commits to the prover sources, so deployment requires qualification of the patched profile. [Checkpoint fixture and example](december.md#reproduce-the-retained-checkpoint-proof)
