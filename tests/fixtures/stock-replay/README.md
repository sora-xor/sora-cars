# Public Stock conformance vector

This is a synthetic two-driver race with moving cars, retained anchors at
ticks 6 and 12, a dual-signed checkpoint at tick 18, removals of slots 1
and 0 at ticks 18 and 24, and an accepted frontier at tick 30. Slot 0 wins.
No live accounts, secret seeds or authenticated ledger records are included.

The three binary files are canonical SDK payloads generated from
`stockFixture({ players: 2, ticks: 18, trackId: 0 })`. The record is
deterministic. ML-DSA uses signing randomness, so another valid envelope
need not have identical signature bytes.

From the repository root run

```sh
cargo run --release --locked --manifest-path native/stock/Cargo.toml -- tests/fixtures/stock-replay 5222b32ea20d83d1869348042a10293a70cbfb52930f4f29601f5ce99052db83f5548458314716b5233e7c6ef25370c1
```

This pin is only a test constant. The real pin must come from a source
independent of the downloaded proof. See [the protocol](../../../docs/stock-replay.md).
