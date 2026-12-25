# Checking the Stock replay model

From the repository root run `npm run stock:formal` with Lean and leanc
4.30.0, Cargo, Rust, Python 3 and the npm dependencies installed. The driver
uses an isolated temporary build directory. It checks the arithmetic modules
retained in `artifacts/stock-staking-protocol-20261120` together with the
release-specific modules here. The audit checks transitive axioms and treats
Lean warnings as errors.

- StockExecution defines the deterministic trace and proves reachability,
  row agreement and uniqueness using the actual transition recurrence.
- StockCutoff covers the first terminal cut, eligibility, agreement on the
  driving prefix and independence from later removals.
- StockAwards covers slot ordering, refunds, integer allocation of indivisible
  remainders and item destinations.
- [StockFinality](StockFinality.lean) models the additional Iroha execution
  quorum. It proves honest intersection and agreement over a whole prefix,
  including changes to the ordered validator roster. Two votes out of four
  provide a counterexample to a lower threshold.
- CheckReplay compares the executable model against the pinned Rust engine
  and the application payout function. Cases include the 21 native track
  and grid combinations, moving finishes, control masks, same-tick and later
  removals, a tie and a zero-tick refund.

The release verifier evaluates the integer transition directly. It has no
field witness, AIR, padding rows or FRI verifier. These theorems do not close
the previous experimental circuit's field-to-integer correspondence. Agreement
with compiled Rust and TypeScript is tested on fixtures. No proof here covers
the source translation, cryptographic implementations, ledger consensus,
custody or network availability.

The finality theorem assumes the same pinned genesis, an authenticated
vote set, a collision-free observed transcript and at most
`floor((n − 1) / 3)` faulty keys in each observed committee. Each honest
key may sign only one digest at a given position. The native certificate
is an opaque predicate. The proof derives agreement without assuming
that predicate alone rules out conflicting decisions. It permits any
two valid quorums to have different members. A witness or mirror can
still withhold evidence or serve an older prefix. The wallet enforces
the previous position and a separate freshness limit.
