# Stock proof-of-work search, December 2, 2026

The Stock prover searches for the smallest nonce that makes the low 20 bits of the first little-endian BLAKE2b-384 digest word zero. The new AArch64 NEON implementation checks two consecutive nonces together. The baseline is the previous constraint-evaluation build. [Baseline](air.md) · [Incremental native patch](grinding.patch)

The next study measures the cost of extending trace columns and committing their rows against this build. [Trace extensions and Merkle commitments](trace-extension.md)

## Full-length race proofs

| 8,100-tick race | First valid nonce | Grinding CPU, baseline → new | Reduction | Whole prover CPU, baseline → new | Change |
| --- | ---: | ---: | ---: | ---: | ---: |
| Two moving drivers | 2,511,983 | 1.207 → 0.545 s | 54.8% | 2.776 → 2.060 s | 25.8% lower |
| Eight moving drivers | 132,306 | 0.063 → 0.029 s | 54.0% | 8.146 → 7.766 s | 4.7% lower |
| Eight idle drivers, 1,350 checkpoints | 953,530 | 0.440 → 0.197 s | 55.2% | 4.737 → 4.546 s | 4.0% lower |

Grinding used less CPU in 13 of 13 pairs. Whole-prover CPU fell in 10 pairs. The median change within a pair was 24.5% lower for two moving drivers, 3.7% higher for eight moving drivers, 3.5% lower for the retained race. For eight moving drivers, the grind saved 34 ms of median CPU. Whole-prover comparisons were mixed.

Median elapsed proving times on the shared host were 13.395 → 9.190 s for two moving drivers, 32.154 → 31.435 s for eight moving drivers, 19.313 → 20.917 s for the retained checkpoint race.

Both release binaries ran each 8,100-tick NeonTokyo replay with four Rayon threads on an Apple M4 Max. The two moving workloads used five alternating baseline/candidate pairs each. The retained eight-driver idle race used three pairs. The table compares medians. Whole-prover CPU sums the same eleven phase counters in both builds. The raw data includes elapsed time, peak resident memory, each phase and the proof identity checked by the runner. [Raw measurements](grinding-results.json)

## Why two nonces can share work

The hash absorbs 130 bytes. Its fixed 122-byte prefix contains the suite identifier, domain, transcript state and the length of the nonce. The low 48 bits of the nonce occupy the last six bytes of the first BLAKE2b block. The high 16 bits occupy the start of the final block. Both blocks therefore contribute to every candidate. The implementation obtains the prefix from the same length-framing code as the verifier. [RFC 7693, §§2–3](https://www.rfc-editor.org/rfc/rfc7693)

In the first compression round, message word 15 first appears halfway through the eighth mixing function. The prover evaluates the preceding seven and a half mixing functions once per transcript. It then packs the even and odd nonces into independent 64-bit SIMD lanes. Addition modulo 2⁶⁴, XOR and rotations operate within each lane, so each computes the ordinary 12-round BLAKE2b compression. The two block counters are 128 and 130 bytes. The second block carries the finalization flag. The search reads one output word per lane, then checks the selected nonce once with the verifier's ordinary 48-byte hash. [BLAKE2 design and implementation](https://www.blake2.net/blake2.pdf)

Rayon searches groups of 256 nonces in ascending 16,384-nonce windows. It returns the earliest successful group, and that group returns its first matching lane. This makes the result independent of which worker finishes first. Targets built without AArch64 NEON use the existing RustCrypto hasher with a prepared prefix and the same ordered search. The verifier uses its existing hash and predicate on every architecture. [Rayon ordered parallel search](https://docs.rs/rayon/1.12.0/rayon/iter/trait.ParallelIterator.html#method.find_map_first)

Plonky3's September 2026 grinding study also identified transcript processing that repeats on every trial. Its serializing challengers introduced a pre-search squeeze and regenerated affected fixtures. Stock already binds a fixed-size transcript digest. This patch reuses the bytes and mixing operations already prescribed by the Stock transcript, allowing previously generated proofs to serve as exact reference fixtures. [Plonky3 grinding change, September 18, 2026](https://github.com/Plonky3/Plonky3/pull/2199)

If each distinct nonce produces an independent uniform digest, a trial succeeds with probability 2⁻²⁰ and the expected search takes 2²⁰ trials. A particular race can finish much earlier or later. Bünz, Chen and Guan study how the expected work grows across distinct accepted Fiat–Shamir puzzles. Here the measured improvement is the CPU cost of testing the same candidates under the existing 20-bit predicate. [It Takes Two, 2026](https://eprint.iacr.org/2026/2326)

## Independent workload and verification

Python's independent BLAKE2b implementation searched every nonce in ascending order for 32 predeclared transcript states at the Stock difficulty. The first valid nonces ranged from 19,315 to 4,049,468. Across the 32 cases, a serial search requires 33,725,756 attempts. Both Rust builds returned the same 32 minima and post-grind prover/verifier challenges matched in every run. [Independent vectors](grinding-vectors.json)

In two alternating pairs of four-thread runs, total median grinding CPU for the 32 states fell from 13.417 to 7.359 seconds. That is 397.8 → 218.2 ns per logically required attempt, a 45.2% reduction. The denominator includes every nonce through each minimum. A parallel worker can test additional candidates while an earlier group finishes. [Distribution runner](grinding_distribution.py) · [Rust example](grinding_distribution.rs)

All 20 moving-race runs generated verified proofs with the archived digest and length. All six retained-race runs reproduced the archived bytes exactly and verified them. The native release suite passed 80 unit and 20 integration tests and the application passed five source-catalog tests. Both lanes were compared with the entire 48-byte RustCrypto digest for 312 state/nonce combinations, including nonces above 2⁴⁸ and the final pair ending at 2⁶⁴ − 1. The filtered x86-64 macOS release suite passed 3 tests under Rosetta. The portable x86-64 Linux build passed a release type-check. Portable-target timings are unmeasured.

## Reproduce

Start with the pinned Iroha checkout and the AIR baseline described in the preceding study. Set `STUDY` to this artifact directory, `IROHA_ROOT` to the full native checkout and `BENCH_ROOT` to the parent of the benchmark worktrees. Use Rust 1.93.1, release mode and the same machine for both builds. [Baseline and fixture preparation](air.md#verification-and-reproduction)

```sh
set -e
pin=7667e62b72bb48d3891269d39e69fc4437f43439
git -C "$IROHA_ROOT" worktree add --detach "$BENCH_ROOT/grinding" "$pin"
for patch in native december commitments air grinding; do
  git -C "$BENCH_ROOT/grinding" apply "$STUDY/$patch.patch"
done
for variant in air grinding; do
  cp "$STUDY/grinding_distribution.rs" \
    "$BENCH_ROOT/$variant/crates/iroha_execution_stark/examples/grinding_distribution.rs"
  (cd "$BENCH_ROOT/$variant" && cargo build --locked --release \
    -p iroha_execution_stark --example race_bench --example grinding_distribution)
done
(cd "$BENCH_ROOT/grinding" && cargo test --locked --release -p iroha_execution_stark --lib --tests)
for players in 2 8; do
  python3 "$STUDY/compare.py" "$BENCH_ROOT/air/target/release/examples/race_bench" \
    "$BENCH_ROOT/grinding/target/release/examples/race_bench" --players "$players" --threads 4 --pairs 5
done
python3 "$STUDY/grinding_distribution.py" reference "$BENCH_ROOT/reference.json"
cmp "$BENCH_ROOT/reference.json" "$STUDY/grinding-vectors.json"
python3 "$STUDY/grinding_distribution.py" compare \
  "$BENCH_ROOT/air/target/release/examples/grinding_distribution" \
  "$BENCH_ROOT/grinding/target/release/examples/grinding_distribution" \
  --reference "$BENCH_ROOT/reference.json" --output "$BENCH_ROOT/grinding-distribution-results.json"
```

For the retained race, build the checkpoint example in both worktrees with the archived circuit, set `RAYON_NUM_THREADS=4` and `IROHA_EXECUTION_STARK_TIMINGS=1`, then run `checkpoint_bench prove` on the retained fixture. Alternate candidate/baseline, baseline/candidate, candidate/baseline. Every run checks all 1,775,284 bytes and verifies the proof. The native ledger profile binds the prover source. Deployment requires qualification of the patched profile. [Checkpoint example and fixture instructions](december.md#reproduce-the-retained-checkpoint-proof)
