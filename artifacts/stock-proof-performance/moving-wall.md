# Eight-driver moving race proving time, December 3, 2026

On an Apple M4 Max, the median time to prove the 8,100-tick NeonTokyo race fell from **1.1885 s to 0.8005 s**. Moving the main and LogUp low-degree extensions and leaf hashes to Metal reduced proving wall time by **36.3%** on the prespecified paired measure. All twelve release proofs verified and matched the archived 1,778,491-byte proof by BLAKE3. [Iroha implementation](https://github.com/hyperledger-iroha/iroha/commit/89227f74182d469837296ccf2ff4a7c2b44abbef) · [Measurements](moving-wall-results.json)

| Elapsed time | CPU baseline median | Metal candidate median | Paired reduction |
| --- | ---: | ---: | ---: |
| Main trace commitment | 508.5 ms | 320.0 ms | 42.6% |
| LogUp commitment | 240.0 ms | 72.0 ms | 70.7% |
| Both commitments | 746.0 ms | 393.5 ms | 51.7% |
| Whole proof generation | 1.1885 s | 0.8005 s | 36.3% |
| Whole process, including verification | 1.2472 s | 0.8667 s | 34.4% |

Each percentage is one minus the geometric mean of the six within-pair candidate/baseline ratios. The combined commitment time adds the two stages within each run. The candidate was faster in all six pairs. Baseline proof times ranged from 0.950 to 2.281 s and candidate times ranged from 0.691 to 0.964 s. The machine was shared. Three pairs ran the baseline first and three ran the candidate first, in a fixed order published with the results. The one-sided test over the 20 balanced assignments gives **p = 0.05**. Each invocation started a fresh process with four Rayon workers and included Metal initialization, transfers and readback. The measurements cover this machine and fixture. [Frozen benchmark plan](moving-wall-plan.json) · [Original process logs](moving-wall-logs)

Median peak process RSS increased from **1,156.8 to 1,332.6 MiB**. Median process CPU charged to the proving phases fell from 4.0255 s to 1.9045 s. These CPU counters exclude GPU execution time. [Per-process measurements](moving-wall-results.json)

## Commitment arithmetic

The witness has 8,192 rows, 1,136 distinct polynomials across 1,385 logical main columns, and 668 distinct LogUp coordinate polynomials. Each polynomial must be evaluated on eight cosets. On the first radix-two split, the two halves of a transform reuse the same input. Giving each half its own GPU threadgroup lets all later butterflies for that half use 32 KiB of threadgroup memory at this trace size. The butterflies use exact Montgomery multiplication by the CPU's coset twiddles in the Goldilocks field, with modulus `2^64 − 2^32 + 1`. A final bit permutation places the evaluations in natural row order. [Native implementation and patch](moving-wall.patch)

The next GPU kernel hashes one row per thread using the logical column map, including duplicate columns and the original 64-byte leaf header. Each BLAKE2b-384 compression uses the byte count of the framed message and the final-block flag. Both kernels share a buffer for one coset. After completion, the host retains the field evaluations for the quotient and interleaves the leaf digests in opening order for the existing Merkle tree. Main interpolation overlaps Metal pipeline preparation. [BLAKE2 specification](https://www.rfc-editor.org/rfc/rfc7693#section-3.2) · [Apple shared-buffer storage](https://developer.apple.com/documentation/metal/mtlstoragemode/shared)

The default Apple silicon macOS build selects Metal for 1,024 through 8,192 rows when at least 512 polynomials are distinct and at least half the logical columns are distinct. Smaller or highly repetitive matrices use the CPU. A missing device, failed pipeline, failed Metal buffer allocation or unsuccessful dispatch also selects the CPU. The crate supports a CPU-only build with `--no-default-features`. The ledger profile binds the new Rust and Metal sources, so deployment requires qualification of the resulting profile. [Engine and profile changes](moving-wall.patch)

## Verification

The Apple silicon release build passed 99 unit tests and 19 integration tests. The hardware-required differential test compared 87,296 field evaluations and 21,824 row digests against independent CPU calculations. It exercised duplicate columns, block-aligned and partial final hash blocks, and the maximum supported transform size. Strict release Clippy passed, and the library type-checked for x86-64 Linux and Windows. Seven Iroha profile and catalog checks and eight SORA Cars source-catalog and provenance checks passed. Applying the published patch to the pinned baseline reconstructed the measured Iroha commit's exact Git tree. [Engine and differential test](moving-wall.patch)

The CPU-only build passed 30 focused tests and reproduced the eight-driver moving proof. The default build selected the CPU for both commitments on the two-driver moving fixture and reproduced its 562,236-byte proof. On the retained eight-driver checkpoint fixture it also selected the CPU for both commitments, and its proof verified and matched all 1,775,284 archived bytes. [Retained run](moving-wall-logs/retained.log)

## Reproduction

Set `STUDY` to the absolute path of this directory. To audit the published measurements, run the following from the SORA Cars checkout. The runner checks the original per-call Metal diagnostics, proof digests, phase timers, pair order, patch identity and paired statistics. [Benchmark runner](moving_wall_bench.py)

```sh
python3 -B "$STUDY/moving_wall_bench.py" audit "$STUDY/moving-wall-results.json" \
  --plan "$STUDY/moving-wall-plan.json" --patch "$STUDY/moving-wall.patch" \
  --logs "$STUDY/moving-wall-logs" --require-metal
```

For a new comparison on Apple silicon with Metal, use Rust 1.99.1 and clean Iroha worktrees at the baseline and candidate revisions below. Set `OUT` to a new directory for the frozen executables, logs and results. Each worktree reuses its Cargo target directory. The runner can also record CPU fallback runs when invoked without `--require-metal`. [Baseline commit](https://github.com/hyperledger-iroha/iroha/commit/b96fa159fced424a8d989529ddcef5823b8ddd39) · [Candidate commit](https://github.com/hyperledger-iroha/iroha/commit/89227f74182d469837296ccf2ff4a7c2b44abbef)

```sh
mkdir -p "$OUT"
python3 -B "$STUDY/moving_wall_bench.py" build --iroha "$BASELINE_IROHA" --baseline --out "$OUT/baseline"
python3 -B "$STUDY/moving_wall_bench.py" build --iroha "$CANDIDATE_IROHA" --out "$OUT/candidate"
python3 -B "$STUDY/moving_wall_bench.py" compare --baseline "$OUT/baseline" --candidate "$OUT/candidate" \
  --plan "$STUDY/moving-wall-plan.json" --out "$OUT/results.json" --require-metal
python3 -B "$STUDY/moving_wall_bench.py" audit "$OUT/results.json" --plan "$STUDY/moving-wall-plan.json" \
  --patch "$OUT/candidate/native.patch" --logs "$OUT/results.logs" --require-metal
```
