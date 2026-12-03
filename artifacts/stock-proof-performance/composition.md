# Stock witness generation and polynomial composition, December 2, 2026

This patch speeds up the native SORA Cars prover by batching inverse hints, streaming lookup helpers, gathering fewer inputs for the constraint quotient, and combining DEEP-FRI polynomials in blocks. Both builds start at Iroha commit `7667e62b72bb48d3891269d39e69fc4437f43439` with the six patches through trace extension. The tables compare the previous build with the additional patch on the same full-length races. [Native patch](composition.patch) · [Previous build](trace-extension.md)

| 8,100-tick race | Prover CPU (s) | CPU reduction | Proving wall time (s) | Peak process memory (MiB) |
| --- | ---: | ---: | ---: | ---: |
| Eight moving drivers | 6.557 → 5.814 | 11.3% | 39.211 → 32.581 | 1311.6 → 1171.6 |
| Two moving drivers | 1.855 → 1.792 | 3.4% | 19.071 → 21.587 | 262.8 → 233.2 |
| Eight idle drivers, 1,350 checkpoints | 4.001 → 3.276 | 18.1% | 46.734 → 30.530 | 556.6 → 412.8 |

Each race ran three alternating pairs in fresh processes on a shared Apple M4 Max, using Rust 1.93.1 release builds and four Rayon threads. The CPU metric sums the eleven proving phase counters, including grinding. Each table entry is the median for that build and workload. Phase counters measure the four changes together. The candidate used less prover CPU in 8 of nine pairs. One two-driver pair used 5.4% more prover CPU. Median two-driver elapsed time increased by 13.2% on the shared host. Peak resident memory covers the whole process, including verification. The raw results include individual pairs, CPU and wall time for all phases, executable hashes and proof identities. [Raw measurements](composition-results.json)

| Race | Execution witness CPU (s) | LogUp columns CPU (s) | DEEP composition CPU (s) | Constraint evaluation CPU (s) |
| --- | ---: | ---: | ---: | ---: |
| Eight moving drivers | 0.573 → 0.461 | 0.385 → 0.178 | 0.313 → 0.077 | 1.317 → 1.240 |
| Two moving drivers | 0.115 → 0.106 | 0.075 → 0.043 | 0.050 → 0.023 | 0.248 → 0.233 |
| Eight idle drivers, 1,350 checkpoints | 0.614 → 0.485 | 0.274 → 0.071 | 0.371 → 0.017 | 1.276 → 1.261 |

DEEP composition fell by 75.4% for eight moving drivers and 95.4% for the checkpoint race, whose trace contains many repeated columns. Peak process memory fell by roughly 140 MiB on both eight-driver fixtures.

## Execution and lookup witnesses

An inverse hint contributes zero to later integer expressions and the reciprocal of its nonzero value to the committed field column. The prover computes the denominators while interpreting each row and recovers the reciprocals in batches of up to 4,096 rows. For nonzero denominators `aᵢ`, one inversion of their product and a backwards pass through prefix products yield every `1/aᵢ`. Zeros and ones already have their final witness values. Each worker counts checked lookups directly in a local histogram. The prover merges the histograms and transposes the witness in bands of 16 columns. Signed 128-bit inputs use a direct signed 64-bit embedding when they fit, or the Goldilocks reduction of their unsigned magnitude followed by the field sign. [arkworks batch inversion](https://docs.rs/ark-ff/latest/src/ark_ff/fields/mod.rs.html) · [Polygon Zero Goldilocks arithmetic](https://github.com/0xPolygonZero/plonky2/blob/main/field/src/goldilocks_field.rs)

A LogUp helper holds a sum of reciprocals `Σ 1/(β − aᵢ)`. Within each helper the challenge and inverse table are shared across rows. The prover walks down the source columns of each lookup, borrows a slice for a direct column reference, and writes the four extension-field coordinates to their final columns. A prefix sum on each coordinate reconstructs the accumulator and checks that it closes around the trace. Range and fixed-table lookups each use their original challenge and helper grouping. In the eight-driver circuit 376 of 664 lookup expressions are direct references. Miden also parallelized construction of its auxiliary trace in 2026. [Haböck, *Multivariate lookups based on logarithmic derivatives*](https://eprint.iacr.org/2022/1530) · [Miden auxiliary trace implementation](https://github.com/0xMiden/crypto/pull/1074)

## Constraint quotient

The eight-driver circuit uses four evaluation cosets. On two of them the prover evaluates both quotient groups. On the two cosets used only by the high-degree quotient, the helper identities read 916 main columns and nine public columns out of 1,434 available. The prover compiles those references once, rebases both current- and successor-row indices, and extends only the public polynomials those helpers use. The field expressions, challenge weights and cyclic successor at the end of a coset follow the original evaluation. The complete row layout remains available on cosets that also evaluate the low-degree quotient.

## DEEP composition

After the transcript fixes the challenge, the prover forms a polynomial `G(X) = Σ wᵢ fᵢ(X)` for each opening point. If two main columns have exactly equal coefficient vectors, their terms contribute `(wᵢ + wⱼ) fᵢ(X)`. The commitment stage has already compared those vectors, so the prover reuses its equivalence classes for the opening at `z`. A constant polynomial contributes only to coefficient zero. The other terms are accumulated 128 neighboring coefficients at a time, reading consecutive memory from each source polynomial. The 128-coefficient choice was measured on Apple silicon. Plonky3's 2026 batched-linear-combination work likewise measures chunk sizes against a concrete field and machine. [Plonky3 chunk-size experiments](https://github.com/Plonky3/Plonky3/pull/1451) · [Miden's batched DEEP quotient](https://docs.rs/p3-miden-lifted-fri/latest/p3_miden_lifted_fri/deep/index.html)

For each of the four Goldilocks coordinates, the accumulator represents an exact integer dot product as `L + C·2¹²⁸`. Since `p = 2⁶⁴ − 2³² + 1`, squaring `2⁶⁴ ≡ 2³² − 1` gives `2¹²⁸ ≡ −2³² (mod p)`. Reducing the low word and carry correction after the dot product gives the canonical coordinate `(L mod p) − (C·2³² mod p)` in the field. The number of carries is bounded by the number of terms, a slice length. The scalar and tiled paths share this accumulator. The prover uses the original opening claims, synthetic division and FRI inputs.

## Iroha integration, December 3, 2026

The Iroha `optimizations` branch integrates all seven patches at `de9ae2fce1`, retaining its per-call timing API and Windows process clock. On that revision, the two- and eight-driver moving proofs matched the archived BLAKE3 digests and lengths. The retained checkpoint proof matched all 1,775,284 archived bytes. The measurements above were taken on the December 2 study builds. Stock deployment still requires qualification of the source-bound ledger profile. [Iroha integration commit](https://github.com/hyperledger-iroha/iroha/commit/de9ae2fce1a75f4b8c59f15b752c1afa5eb6b80e)

The follow-up study uses the merged revision as its baseline and measures both commitment stages directly. [Main trace and LogUp results](main-logup.md)

## Verification and reproduction

The native release suite passed 90 unit tests and 20 integration tests. The x86-64 macOS release binary passed 8 focused tests under Rosetta. The x86-64 Linux release library type-checked and five SORA Cars source-catalog tests passed. The focused checks cover signed integer boundaries, zero-containing inversion batches, ordered trace errors, full lookup columns, cyclic closure, quotient-row rotations, and partial coefficient tiles against termwise arithmetic.

All 12 moving-race proofs verified and matched the archived BLAKE3 digest and byte count for their fixture. All six checkpoint proofs verified and matched the archived 1,775,284 bytes byte for byte. A replay of all seven patches from the pinned Git archive matched the built crate's source files and lockfile. The candidate is a benchmark build. Deployment requires a newly qualified ledger profile because the profile binds native sources.

Begin with the previous study's trace-extension worktree. Set `STUDY` to the absolute path of this study directory, `IROHA_ROOT` to a checkout containing the pinned revision, and `BENCH_ROOT` to the parent of the two benchmark worktrees. [Previous build instructions](trace-extension.md#verification-and-reproduction)

```sh
set -e
pin=7667e62b72bb48d3891269d39e69fc4437f43439
git -C "$IROHA_ROOT" worktree add --detach "$BENCH_ROOT/composition" "$pin"
for patch in native december commitments air grinding trace-extension composition; do
  git -C "$BENCH_ROOT/composition" apply --whitespace=error "$STUDY/$patch.patch"
done
for variant in trace-extension composition; do
  (cd "$BENCH_ROOT/$variant" && cargo build --locked --release -p iroha_execution_stark --example race_bench)
done
(cd "$BENCH_ROOT/composition" && cargo test --locked --release -p iroha_execution_stark --lib --tests)
for players in 8 2; do
  python3 "$STUDY/compare.py" "$BENCH_ROOT/trace-extension/target/release/examples/race_bench" \
    "$BENCH_ROOT/composition/target/release/examples/race_bench" --players "$players" --threads 4 --pairs 3 --mac-resources
done
```

The macOS resource flag also records peak RSS. On Linux, omit `--mac-resources` to reproduce the CPU and elapsed-time comparison. Check the moving proof digests against the corresponding fixtures in the raw measurements.

For the archived checkpoint fixture, build the checkpoint example in both worktrees with the pinned circuit. Run each example with `RAYON_NUM_THREADS=4 IROHA_EXECUTION_STARK_TIMINGS=1 checkpoint_bench prove "$FIXTURE_DIR"`. Alternate candidate/baseline, baseline/candidate, candidate/baseline. The harness verifies the proof and compares its serialization with the archive. [Checkpoint example and fixture instructions](december.md#reproduce-the-retained-checkpoint-proof)
