# Stock race outcomes

The ranking uses the physical race state at the [earliest terminal boundary](game-terminal-history.md), including removals at that boundary. A later timeout only marks an inactive input key in the ledger. It leaves the standings and awards intact.

Eligible racers rank ahead of forfeited racers, even if a removed racer finished first. Within each group, finishers rank by increasing finish tick, followed by unfinished cars in order of decreasing distance. Equal results display in original slot order. This order never breaks an award tie.

- If an eligible car finished, all eligible racers tied for the earliest finish share the win.
- If only one eligible car remains, it wins even without reaching the finish.
- At the time limit, if no eligible car finished, all eligible cars tied for the greatest progress win.
- If every racer forfeited by the terminal boundary, there are no winners and the original stakes are refunded.

The browser uses the pinned SDK's [RaceV1 outcome derivation](../vendor/iroha/javascript/iroha_js/src/raceOutcomes.js) on the simulated terminal state. [Stock history validation](../src/chain/history.ts) checks eligibility, order and winner slots against the full accepted history. The result records both `physical_terminal_tick` and `accepted_through_tick` so a longer dispute history is visible.

A well-formed result alone cannot establish reachability, input acceptance, ledger inclusion or finality. Settlement requires the public replay, original roster's checkpoint certificates and authenticated ledger record for the exact Stock profile.
