# Stock proof arithmetic, December 2, 2026

The follow-up benchmarks the next trace-commitment patch against this build
and records peak memory for all three races. [Trace commitment results](commitments.md)

This study compares two native Iroha builds for SORA Cars. Both use commit
`7667e62b72bb48d3891269d39e69fc4437f43439` and the first optimization
patch. The December build also applies the incremental patch below. The
ledger profile commits to native source files, so deploying the December
build requires qualifying its source profile. [First optimization](README.md) · [December patch](december.patch)

## Measurements

| 8,100-tick race | Previous CPU | December CPU | Reduction |
| --- | ---: | ---: | ---: |
| Prove, two moving drivers | 3.126 s | 2.932 s | 6.2% |
| Prove, eight moving drivers | 9.847 s | 8.944 s | 9.2% |
| Prove, eight idle drivers and 1,350 checkpoints | 8.060 s | 6.440 s | 20.1% |
| Verify, two moving drivers | 22.576 ms | 13.843 ms | 38.7% |
| Verify, eight moving drivers | 34.690 ms | 25.569 ms | 26.3% |
| Verify, same retained checkpoint proof | 43.418 ms | 34.526 ms | 20.5% |

In the eight-driver moving race, out-of-domain evaluation fell from 184 to
59 ms of CPU, DEEP composition from 601 to 328 ms, and FRI commitment from
57 to 15 ms. The two trace commitments still account for about 5.3 seconds
of the December build's CPU time. In the smaller two-driver race, grinding
alone accounted for 1.11 seconds in each build.

Each run generated and verified a complete 8,100-tick NeonTokyo proof. For
the two generated-control workloads, five pairs per driver count alternated
which binary ran first. The harness checked the circuit ID, replay digest,
parameters, proof byte count and BLAKE3 digest against the first run in each
group. For the eight-driver idle race, both builds independently reproduced
all 1,775,284 bytes of the retained checkpoint proof twice. Its SHA-256 is
`4b3ffcf0cce84abfa45292b3b3665869ffb4d79a042cff2c85e8ebad1d5d566f`.

All figures are medians on one shared Apple M4 Max with Rust 1.93.1 in
release mode and four Rayon threads. Proving CPU sums all eleven phase
counters, including grinding. Each verification-only benchmark prepared its
circuit and decoded the same proof on both builds, warmed up once per process,
and timed 32 in-memory checks per build. For the eight-driver moving proof,
median verification CPU fell by 26.3% while median elapsed time rose from
127.5 to 145.2 ms on the shared host. These runs support a CPU reduction.
[Run data](december-results.json)

## Arithmetic changes

- **Goldilocks dot products.** For the prime `p = 2⁶⁴ − 2³² + 1`, a carry
  beyond 128 bits contributes `2¹²⁸ ≡ −2³² (mod p)`. Each of the four
  extension coordinates accumulates 64-by-64-bit products and counts
  overflows. One correction at the end replaces a reduction after every
  product. Each term can cause at most one carry per coordinate, so a
  64-bit counter covers any addressable input slice. The prover uses this
  for polynomial combinations and the verifier uses it for weighted
  evaluations. Delaying reduction in finite-field dot products is a
  classical technique. [Dumas, Efficient dot product over word-size finite fields](https://arxiv.org/abs/cs/0404008)
- **Quartic extension multiplication.** In `Fp[X]/(X⁴ − 7)`, multiplying
  a coefficient vector by `X` rotates it and multiplies the wrapped
  coefficient by seven. The four rotations of one operand are the four
  weights for the dot product with the other operand. This accelerates
  ordinary extension products throughout the prover and verifier.
- **Interpolation on a power-of-two subgroup.** Let `L(r,n)` denote the
  Lagrange basis polynomial for the root `r` in a subgroup of size `n`.
  The two children of a size-`h` subgroup weight satisfy
  `L(±r,2h)(z) = L(r²,h)(z²) · (1 ± z/r)/2`. Squaring maps the two
  roots to the same parent. With precomputed inverse roots and the total
  factor `1/n` applied once, all weights take `n − 1` extension products,
  `log₂ n` extension squarings and zero extension inversions. The verifier
  rejects points in the interpolation subgroup as before.
- **FRI folding.** Each layer shares its challenge powers and inverse-root
  factors across leaves. The binary stages defer their factors of one half
  to one division by the fold arity. Consecutive prover leaves obtain their
  inverse coordinates from a geometric progression. The verifier authenticates
  and checks every incoming query slot, then computes one outgoing value per
  distinct leaf. This matters when many queries converge in late layers.

The release suite passed 72 unit and 20 integration tests. The added tests
compare extension products to coefficient convolution, exercise long sums
with carries, compare interpolation weights to the defining fraction, and
check folds of arity 2, 4, 8 and 16 against polynomial evaluations. The FRI
tests also cover conflicting values on paths that merge.

## Research available through December 2

The December 1 revision by Oku and Kudo compares Toom-4, Karatsuba and
incomplete NTT multiplication for lattice polynomials. Stock's small quartic
extension and native Goldilocks subgroups have different multiplication
costs. On the M4 Max we compared the previous schoolbook product, a
nine-product tower Karatsuba implementation and the rotated dot product.
They took 45.51, 41.76 and 19.46 ns per independent quartic product,
respectively. Each figure is the median of nine warmed trials with 2,097,152
products per trial. Counting coefficient multiplications alone would have
missed the advantage of delaying modular reduction on this CPU.
[Oku and Kudo](https://eprint.iacr.org/2026/971) · [Quartic timings](december-results.json)

In October, Plonky3 specialized arity-four and arity-eight verifier folds
using inverse FFT kernels followed by Horner evaluation. This motivated
testing the cost of the fold itself. Stock uses its staged binary formula
with shared factors on both sides of the protocol. The LCH paper also
removes inversions from parts of proof arithmetic using characteristic-two
additive subspaces. Stock's Goldilocks field has odd characteristic, so the
interpolation identity above was derived for its multiplicative subgroup.
[Plonky3 implementation](https://github.com/Plonky3/Plonky3/pull/2546) · [Badakhshan, Samanta and Gong](https://eprint.iacr.org/2026/1784)

The November preprints *DEEP Revisited* and *BEEP* study proximity bounds
using multiple out-of-domain samples. Stock draws one extension challenge
`z` and derives `ωz` for next-row openings. Applying those bounds to reduce
queries would require a separate analysis of this dependence or a change
to the protocol. The measured generated races used 87 queries, eight-way
folds, eightfold blowup and 20 grinding bits in both builds.
[DEEP Revisited](https://eprint.iacr.org/2026/3053) · [BEEP](https://eprint.iacr.org/2026/2930)

## Reproduce the generated races

Set `IROHA_ROOT` to an Iroha checkout containing the pinned commit and
`BENCH_ROOT` to an absolute directory for the two comparison worktrees.
Run from the SORA Cars root.

```sh
set -e
GAME_ROOT="$(pwd)"
STUDY="$GAME_ROOT/artifacts/stock-proof-performance"
PIN=7667e62b72bb48d3891269d39e69fc4437f43439
for variant in previous december; do
  git -C "$IROHA_ROOT" worktree add --detach "$BENCH_ROOT/$variant" "$PIN"
  git -C "$BENCH_ROOT/$variant" apply "$STUDY/native.patch"
done
git -C "$BENCH_ROOT/december" apply "$STUDY/december.patch"
for variant in previous december; do
  (cd "$BENCH_ROOT/$variant" && cargo build --locked --release -p iroha_execution_stark --example race_bench)
done
(cd "$BENCH_ROOT/december" && cargo test --locked --release -p iroha_execution_stark)
for players in 2 8; do
  python3 "$STUDY/compare.py" \
    "$BENCH_ROOT/previous/target/release/examples/race_bench" \
    "$BENCH_ROOT/december/target/release/examples/race_bench" --players "$players" --pairs 5
done
```

## Reproduce the retained checkpoint proof

The November qualification archive contains `public.bin`, `binding.bin`,
`inner.stark` and the native adapter's `checkpoint_circuit.rs`. Set
`FIXTURE_DIR` to the absolute path of its `linux-engine` directory. A
fresh checkout needs that archive to run this particular fixture.
The example reconstructs the idle race, checks every exported public value
and pins all three binary inputs by digest. The command below checks the
archived circuit source before compiling it into the example.
[Checkpoint runner](checkpoint_bench.rs) · [Archived fixture digests](checkpoint.json)

```sh
set -e
export SORA_CHECKPOINT_CIRCUIT="$FIXTURE_DIR/checkpoint_circuit.rs"
python3 - "$SORA_CHECKPOINT_CIRCUIT" "$STUDY/checkpoint.json" <<'PY'
import hashlib, json, pathlib, sys
source, report = map(pathlib.Path, sys.argv[1:])
if hashlib.sha256(source.read_bytes()).hexdigest() != json.loads(report.read_text())["inputs_sha256"][source.name]:
    sys.exit("Checkpoint circuit digest mismatch")
PY
for variant in previous december; do
  tree="$BENCH_ROOT/$variant"
  cp "$STUDY/checkpoint_bench.rs" "$tree/crates/iroha_execution_stark/examples/"
  (cd "$tree" && cargo build --locked --release -p iroha_execution_stark --example checkpoint_bench)
done
export RAYON_NUM_THREADS=4
for variant in december previous previous december; do
  IROHA_EXECUTION_STARK_TIMINGS=1 "$BENCH_ROOT/$variant/target/release/examples/checkpoint_bench" prove "$FIXTURE_DIR"
done
for variant in december previous previous december; do
  "$BENCH_ROOT/$variant/target/release/examples/checkpoint_bench" verify "$FIXTURE_DIR" 16
done
```

## Reproduce isolated verification on generated controls

The verification runner generates each reference proof once. Both binaries
then decode the same file, reconstruct the public inputs and check the proof
and replay digests. Setup and one warm-up verification precede the timed
loop. Each output row gives process CPU and elapsed nanoseconds for one
verification. [Moving-race verification runner](moving_verify.rs)

```sh
set -e
for variant in previous december; do
  tree="$BENCH_ROOT/$variant"
  cp "$STUDY/moving_verify.rs" "$tree/crates/iroha_execution_stark/examples/"
  (cd "$tree" && cargo build --locked --release -p iroha_execution_stark --example moving_verify)
done
RAYON_NUM_THREADS=4 python3 - "$BENCH_ROOT" "$STUDY/december-results.json" <<'PY'
import json, pathlib, subprocess, sys
from statistics import median
root, report = map(pathlib.Path, sys.argv[1:])
races = json.loads(report.read_text())["generated_controls"]
for players in (2, 8):
    f = races[f"{players}_drivers"]["fixture"]
    args = [str(players), root / f"moving-{players}.stark", str(f["proof_bytes"]),
            f["proof_blake3"], f["replay"].split("digest=")[1], f["circuit id"], "16"]
    previous, december = (root / v / "target/release/examples/moving_verify"
                           for v in ("previous", "december"))
    subprocess.run([december, "generate", *args], check=True)
    samples = {previous: [], december: []}
    for binary in (previous, december, december, previous):
        out = subprocess.check_output([binary, "verify", *args], text=True)
        samples[binary].extend(int(line.split()[0]) for line in out.splitlines())
    for binary, cpu in samples.items():
        print(players, binary, len(cpu), "checks, median CPU ms", median(cpu) / 1e6)
PY
```
