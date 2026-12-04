# Main-trace and LogUp commitments, December 3, 2026

The follow-up study uses this merged CPU build as the baseline for the eight-driver moving race on Apple silicon. [Metal commitment wall times](moving-wall.md)

The baseline is the December 3 Iroha merge at `de9ae2fce1`. Both release builds use Rust 1.99.1 with the same verifier, transcript parameters and archived race inputs. The candidate changes trace interpolation, low-degree extension (LDE) of sparse columns and BLAKE2b-384 Merkle hashing. [Baseline integration](composition.md#iroha-integration-december-3-2026) · [Candidate commit](https://github.com/hyperledger-iroha/iroha/commit/b858178ef016d7668b3835b8f5def5e593164e28) · [Patch against the merged baseline](main-logup.patch)

## Full-length races

| 8,100-tick race | Main commitment CPU (s) | LogUp commitment CPU (s) | Combined commitment CPU (s) | Combined CPU reduction |
| --- | ---: | ---: | ---: | ---: |
| Eight moving drivers | 2.131 → 2.051 | 1.104 → 1.083 | 3.236 → 3.150 | 2.7% |
| Two moving drivers | 0.408 → 0.390 | 0.235 → 0.217 | 0.645 → 0.612 | 5.1% |
| Eight idle drivers, 1,350 checkpoints | 0.763 → 0.348 | 0.418 → 0.386 | 1.181 → 0.718 | 39.2% |

| Race | Whole prover CPU (s) | Proving wall time (s) | Peak RSS (MiB) |
| --- | ---: | ---: | ---: |
| Eight moving drivers | 5.134 → 4.990 | 15.349 → 15.862 | 1174.1 → 1176.2 |
| Two moving drivers | 1.634 → 1.572 | 7.420 → 6.906 | 234.0 → 231.4 |
| Eight idle drivers, 1,350 checkpoints | 2.984 → 2.478 | 7.483 → 7.103 | 440.0 → 347.9 |

Each workload used three alternating baseline/candidate pairs, four Rayon workers and fresh processes on a shared Apple M4 Max. Each table entry is the median for that build. Combined commitment CPU is the median of the two stage times **added within each run**. Total prover CPU sums eleven process CPU phase counters, including grinding. The timers print milliseconds. Peak resident memory covers both proving and verification. Both moving races start baseline-first. The retained race starts candidate-first. The order reverses on each subsequent pair. The individual runs include phase wall times, proof identities and binary hashes. [Raw measurements](main-logup-results.json)

Combined commitment CPU fell in 8 of 9 pairs. Whole-prover CPU fell in 9 of 9 pairs. In the second eight-driver moving pair, LogUp used 4.4% more CPU and the two commitments together used 1.1% more. Median proving wall time rose for eight moving drivers.

## Main trace

Interpolation on the size-`n` subgroup is a bijection. Two logical columns that agree at every trace row therefore have identical degree-below-`n` polynomials, extensions and out-of-domain evaluations. The prover samples four positions to find candidate duplicates, then checks full equality. It interpolates each distinct main column once, tracks its original positions, and restores logical column order when constructing leaves and opening claims. The eight-driver moving witness has 1,136 distinct main polynomials across 1,385 columns. The retained witness has 59 across the same width.

For a sparse column, let `R(ωᵏ) = k/n` for `0 ≤ k < n`, with `ω` a generator of the trace subgroup. The indicator of a run `[a,b)` agrees on that subgroup with

```text
(b − a)/n + R(ω⁻ᵇ X) − R(ω⁻ᵃ X).
```

Both sides have the same unique interpolant of degree below `n`. Starting from the common base value and adding each run’s height difference times its indicator gives the exact extension on all eight cosets. The prover extends the shared ramp once, adds its rotations for up to four runs, and uses the dense radix-two transform for other columns. Tests cover adjacent runs at different heights, wraparound indexing, the cutoff, and equality with dense extension.

## Main and LogUp Merkle trees

A logical column whose nonconstant coefficients all vanish contributes the same eight bytes to every leaf. The prover checks each distinct polynomial at most once when identifying the constant prefix. It keeps those columns in logical order and frames the **full row length**. The scalar path clones the framed BLAKE2b state. The Arm NEON path reuses the chaining state after each complete nonfinal 128-byte block. Each row keeps its byte counter, final block and finalization flag. The retained main matrix starts with 792 constant columns. Together with its 64-byte leaf header they cover 50 complete blocks shared by all 65,536 leaves. The retained LogUp matrix starts with 16 constant columns, enough for one complete shared block. The moving fixtures have zero shared blocks. [BLAKE2 specification, sections 3.2 and 3.3](https://www.rfc-editor.org/rfc/rfc7693#section-3.2)

For dense rows, the Arm implementation loads sixteen column words where it compresses a pair of leaves. Pairs of interior nodes also occupy independent SIMD lanes, with both child lengths and the Merkle-node domain framed individually. The same implementation serves main and LogUp matrices. The moving eight-driver LogUp matrix has 668 distinct coordinate polynomials. Its helper equations and challenge sampling follow the existing protocol. [Logarithmic-derivative lookup construction](https://eprint.iacr.org/2022/1530)

We compared additional dense transforms at the production size of 8,192 coefficients and eight cosets. A radix-four decomposition used 5.3% more CPU in the median paired kernel comparison. Factoring out a common coset shift to use small power-of-two roots used 10.3% more. The production path uses the existing radix-two Montgomery butterflies. Plonky3’s small-batch transform also uses radix-two butterflies. [Plonky3 implementation](https://github.com/Plonky3/Plonky3/blob/9734387626cf5a859885de6a6b30dc49532ed96c/dft/src/radix_2_small_batch.rs)

## Verification and reproduction

The release crate passed 98 unit tests and 19 integration tests. All 30 focused checks passed on x86-64 under Rosetta. Strict release Clippy passed for the library and tests. The release library type-checked for x86-64 Linux and Windows. Eight SORA Cars catalog and provenance checks passed. Replaying the native patch from the baseline reconstructed the exact candidate Git tree. All twelve moving proofs verified and matched the archived BLAKE3 digests and lengths. All six retained proofs verified and matched every one of the 1,775,284 archived bytes. The Iroha branch also includes a test-only change exercising the re-exported Merkle node type on x86-64. Both release benchmark executables from the branch tip are byte-for-byte identical to the measured executables. [Iroha branch-tip commit](https://github.com/hyperledger-iroha/iroha/commit/b96fa159fced424a8d989529ddcef5823b8ddd39)

For the moving fixtures, set `IROHA_ROOT` to a local Iroha checkout containing the baseline and `BENCH_ROOT` to a benchmark directory. Set `STUDY` to the absolute path of this study directory. The runner creates two detached builds, regenerates the controls and checks every proof against its archived digest and byte length. An existing Cargo target directory can be reused sequentially via `--target-dir`. [Benchmark runner](commitment_bench.py)

```sh
python3 "$STUDY/commitment_bench.py" build --iroha "$IROHA_ROOT" \
  --patch "$STUDY/main-logup.patch" --out "$BENCH_ROOT/builds" --target-dir "$IROHA_ROOT/target"
python3 "$STUDY/commitment_bench.py" compare --build "$BENCH_ROOT/builds" \
  --out "$BENCH_ROOT/results.json" --pairs 3
python3 "$STUDY/commitment_bench.py" audit "$BENCH_ROOT/results.json" --build "$BENCH_ROOT/builds"
```

To include the retained checkpoint proof, pass `--fixture "$FIXTURE_DIR"` to all three commands. Its November archive supplies the circuit, public inputs, binding and serialized proof. The runner checks their SHA-256 identities and enables per-call timing in both builds. The distributed checkpoint example also provides a Windows process timer. Its Unix timing and proof code match the measured example. The published results can be audited directly with `python3 "$STUDY/commitment_bench.py" audit "$STUDY/main-logup-results.json"`. Deploying the changed prover still requires qualifying the ledger profile that binds its native sources. [Retained fixture instructions](december.md#reproduce-the-retained-checkpoint-proof) · [Timing instrumentation](checkpoint-phase-timings.patch)
