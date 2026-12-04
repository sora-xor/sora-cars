# Stock RaceV1 proving performance

The eight-driver moving race proved in a median 0.8005 s on an Apple M4 Max, down from 1.1885 s after moving the dense main and LogUp commitments to Metal. [Paired wall-time study and reproduction](moving-wall.md)

The preceding December 3 study measures CPU main-trace and LogUp commitments across moving and retained workloads. [Measurements and reproduction](main-logup.md)

The December study builds on this patch. It measures two- and eight-driver
moving races and the retained checkpoint proof against the optimized build
reported here. [December results and reproduction steps](december.md)

The [native patch](native.patch) applies to the Iroha revision used by SORA Cars,
`7667e62b72bb48d3891269d39e69fc4437f43439`. It changes the Rust engine that
produces the inner STARK. Stock's ledger profile commits to the native source
files. Deploying a CLI or validator built from the patch therefore requires
qualifying its new profile. The benchmarks below hold the circuit, statement
and transcript inputs fixed to measure the arithmetic change.

## Measurements

Median process CPU seconds spent generating one proof, using Rust 1.93.1
release builds on an Apple M4 Max with four Rayon threads.

| 8,100-tick NeonTokyo replay | Runs per build | Original | Optimized | Reduction |
| --- | ---: | ---: | ---: | ---: |
| Two drivers, generated controls | 5 | 3.407 s | 3.132 s | 8.1% |
| Eight drivers, idle controls, 1,350 retained checkpoints | 2 | 10.720 s | 7.642 s | 28.7% |

The two-driver DEEP composition stage fell from 119 to 70 ms of CPU time.
Constraint evaluation fell from 574 to 435 ms. All ten runs verified the same
562,236-byte proof digest. Median proving wall times on the shared machine
were 36.29 and 25.60 seconds. [Two-driver runs](paired.json)

Each eight-driver run reproduced all 1,775,284 bytes of the previously verified
inner STARK under the retained public inputs and statement binding. Every run
also decoded and verified the proof. The idle controls produce many constant
columns. This fixture's gain depends on that workload. Median proving wall
times were 50.94 and 45.92 seconds. A separate verification-only benchmark
on this proof took 45.48 ms of CPU with the original build and 45.45 ms with
the optimized build, across 32 timed checks per build. [Eight-driver runs and fixture digests](checkpoint.json)

The optimized crate passed all 66 unit tests and 20 integration tests in
release mode. These include proof round trips, modified-proof rejection and
comparisons of the optimized arithmetic against independent evaluation.

## Arithmetic

- In DEEP composition, the prover opens two weighted polynomials at `z` and
  `ωz`. Synthetic division gives `G(X) = (X − z)Q(X) + G(z)`. The prover
  checks each remainder against the opening already in the transcript, adds
  the two quotient polynomials, then extends their sum to the evaluation
  domain once. This removes one extension and both arrays of inverse
  denominators. The verifier still evaluates the two fractions directly.
- A constant trace column interpolates to `[c, 0, …, 0]`, and extending this
  polynomial gives `c` on every coset. The transform checks these conditions
  exactly and fills the result directly.
- For a four-value LogUp lookup, let `P(X) = ∏(X − aᵢ)`. The prover groups
  the factors into two monic quadratics and uses their coefficients to compute
  both `P(β)` and its derivative `P′(β)`. It checks the same identity
  `helper · P(β) − P′(β)` with fewer field operations.

## Reproduce the two-driver benchmark

From the SORA Cars root, set `IROHA_ROOT` to the absolute path of a full Iroha
checkout containing the pinned revision. Set `BENCH_ROOT` to an absolute
directory for the two worktrees. Each worktree reuses its Cargo target.

```sh
GAME_ROOT="$(pwd)"
PIN=7667e62b72bb48d3891269d39e69fc4437f43439
git -C "$IROHA_ROOT" worktree add --detach "$BENCH_ROOT/baseline" "$PIN"
git -C "$IROHA_ROOT" worktree add --detach "$BENCH_ROOT/candidate" "$PIN"
git -C "$BENCH_ROOT/candidate" apply "$GAME_ROOT/artifacts/stock-proof-performance/native.patch"
for variant in baseline candidate; do
  (cd "$BENCH_ROOT/$variant" && cargo build --locked --release -p iroha_execution_stark --example race_bench)
done
(cd "$BENCH_ROOT/candidate" && cargo test --locked --release -p iroha_execution_stark)
python3 artifacts/stock-proof-performance/compare.py \
  "$BENCH_ROOT/baseline/target/release/examples/race_bench" \
  "$BENCH_ROOT/candidate/target/release/examples/race_bench"
```

Each invocation of `race_bench` proves and verifies a deterministic 8,100-tick
NeonTokyo replay using the standard parameters. The comparison alternates run
order across five pairs and checks the circuit ID, replay digest, parameters,
proof length and proof digest on every run. Prover CPU is the sum of the
engine's phase counters, which are reported to the nearest millisecond.
