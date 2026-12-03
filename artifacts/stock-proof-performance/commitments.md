# Stock trace commitments, December 2, 2026

The next study uses this build as its baseline and measures the cost of
evaluating the race and lookup equations. [Constraint evaluation](air.md)

The comparison starts from the December Goldilocks, interpolation and FRI
optimizations. Both builds use the same circuit, public inputs, Fiat–Shamir
transcript, BLAKE2b-384 commitments and proof parameters. Apply the three
patches in order to Iroha commit `7667e62b72bb48d3891269d39e69fc4437f43439`.
[First patch](native.patch) · [December arithmetic patch](december.patch) · [Trace commitment patch](commitments.patch)

## Full-race results

| 8,100-tick race | December prover CPU | New prover CPU | CPU change | December peak RSS | New peak RSS |
| --- | ---: | ---: | ---: | ---: | ---: |
| 2 moving drivers | 2.780 s | 2.705 s | -2.7% | 294.8 MiB | 263.2 MiB |
| 8 moving drivers | 8.045 s | 7.724 s | -4.0% | 1,440.3 MiB | 1,310.4 MiB |
| 8 idle drivers, 1,350 checkpoints | 6.165 s | 5.095 s | -17.4% | 1,456.0 MiB | 593.5 MiB |

The new build used less prover CPU in every moving-race pair. For the
eight-driver moving race, main commitment CPU fell from 3.311 to 3.018 s.
Median elapsed proving time fell from 11.738 to 10.492 s for eight moving
drivers and rose from 4.609 to 4.748 s for two. The moving races retired
0.3–0.7% more instructions despite using less CPU time. The checkpoint
fixture saved 59.2% of peak resident memory and retired 8.4% fewer
instructions. Its 1,385 main columns represented just 59 distinct
polynomials, which explains why it benefits more from sharing.

Each generated race ran five times per build with alternating order. The
checkpoint race ran twice per build in candidate, baseline, baseline,
candidate order. Prover CPU is the sum of eleven phase counters, including
grinding, rounded to milliseconds per phase. Peak resident memory and retired
instructions come from macOS `/usr/bin/time -l` for the whole process. CPU
seconds and elapsed seconds are recorded separately. All runs used four
Rayon threads and release Rust 1.93.1 on the same shared Apple M4 Max.
[Individual measurements and proof identities](commitments-results.json)

## How the commitments are computed

**Coset evaluation.** Let a block contain the coefficients of
`f(X) = A(X) + Xʰ B(X)`, where both halves have degree below `h`. At the
points `x = s·ωᵏ` of a coset with `ω` of order `2h`,
`xʰ = sʰ·(−1)ᵏ`. The polynomials for the even and odd positions therefore
have coefficients `A + sʰ B` and `A − sʰ B`. Repeating the split leaves
one evaluation per point. One permutation restores the natural point order
used by the Merkle tree. The prover computes the factors and permutation once
and reuses them across columns, including the public columns used for
constraint evaluation. This specializes a classical radix-two Fourier
factorization to the Stock cosets. Plonky3 also uses one twiddle per block in its
small-batch transform. [Gentleman and Sande](https://doi.org/10.1145/1464291.1464352) · [Plonky3 implementation, October 2026](https://github.com/Plonky3/Plonky3/blob/9734387626cf5a859885de6a6b30dc49532ed96c/dft/src/radix_2_small_batch.rs)

For dense input, the previous implementation explicitly multiplied each of
the `n` coefficients by a coset power, then did a length-`n` transform
whose first stage needed no multiplication. The new implementation uses one
multiply per butterfly, removing `n/2` field multiplications per coset from
those two steps. For an 8,192-coefficient column evaluated on eight cosets,
median process CPU fell from 1.329 to 1.155 ms across eight alternating
samples per implementation. Each sample evaluated 128 columns. The
full-race results above include hashing, constraints and grinding as well.
I also tested four specializations of the last few butterfly stages. Each
retired fewer instructions and used more CPU time at this size. The final
build keeps the generic stages.

**Repeated columns.** An eight-driver moving trace contained 1,385 main
columns but only 1,136 distinct polynomials. The two-driver trace contained
251 and 203 respectively. The prover uses the first and last coefficients
to find possible matches and compares the full slices for equality.
Distinct polynomials that share both endpoints use a second table keyed
by the full coefficient slice. It computes and stores an extension once
per distinct polynomial. An index for every logical column restores all
original positions in Merkle leaves, constraint evaluation and openings.

**Leaf construction.** Workers transpose a block of positions into row
bytes. The inner loop takes eight columns at a time and writes 64 contiguous bytes
per row. In a synthetic matrix of 1,385 distinct columns and 65,536 rows,
this reduced CPU for packing and hashing leaves from 1.357 to 1.194 s.
Every leaf digest matched. Each worker writes its hashes directly to their final
indices `j + blowup·k`, where `j` is the coset number and `k` the
position within it. This removes the intermediate array of per-block
digests and the serial copy that followed it.

## Validation

The release suite passed all 74 unit and 20 integration tests. New tests
compare coset outputs with both the previous transform and Horner evaluation.
They reconstruct rows and Merkle roots independently, including for columns
whose endpoints match but whose middle coefficients differ. Each moving
race reproduced the previous build's proof digest across all ten runs.
All four retained runs matched all 1,775,284 bytes of the archived proof
and verified it. The five SORA Cars source-catalog tests also passed.

The native ledger profile binds engine source files. The patch is available
for profile qualification. These measurements were made against the local
proof engine.

## Reproduction

Prepare the `december` worktree as described in the December study and set
`STUDY` to the absolute path of this directory, `IROHA_ROOT` to the full
Iroha checkout and `BENCH_ROOT` to the parent of the comparison worktrees.
[December build and checkpoint fixture instructions](december.md)

```sh
set -e
git -C "$IROHA_ROOT" worktree add --detach "$BENCH_ROOT/commitments" 7667e62b72bb48d3891269d39e69fc4437f43439
for patch in native december commitments; do
  git -C "$BENCH_ROOT/commitments" apply "$STUDY/$patch.patch"
done
for variant in december commitments; do
  (cd "$BENCH_ROOT/$variant" && cargo build --locked --release -p iroha_execution_stark --example race_bench)
done
(cd "$BENCH_ROOT/commitments" && cargo test --locked --release -p iroha_execution_stark)
for players in 2 8; do
  python3 "$STUDY/compare.py" "$BENCH_ROOT/december/target/release/examples/race_bench" \
    "$BENCH_ROOT/commitments/target/release/examples/race_bench" --players "$players" --pairs 5 --mac-resources
done
```

On other operating systems, omit `--mac-resources` to reproduce the proof
checks and phase timings. For the retained workload, use the checkpoint
example and authenticated fixture from the December study, building it in
both the `december` and `commitments` worktrees. Run `checkpoint_bench prove`
in the order above with the same fixture for each invocation.
