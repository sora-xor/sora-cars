# Stock terminal boundary and retained history

Stock computes the result at **the earliest six-tick boundary T** where all eligible cars have finished, at most one eligible car remains, or the race reaches 8,100 ticks. A driver crossing the finish line can still forfeit before or at T. Eligibility freezes immediately after applying the removals recorded at T.

| Accepted history | Effect on settlement |
| --- | --- |
| Controls before T | Replay exactly once in tick order. |
| Removals before T | Apply before the corresponding driving tick. |
| Removals at T | Apply before ranking, without driving another tick. |
| Controls at T or later | Validate and retain the complete inputs. Never execute them. |
| Removals strictly after T | Retain as input-key inactivity history. Preserve the standings and awards fixed at T. |

For example, if the last car finishes at tick 120, a forced batch starting at 120 can remove the leading driver. The next eligible finisher wins. If that removal is first recorded at 126, the lead driver keeps the win. Even if every key later becomes inactive, the awards stay fixed.

## Two views of the same history

The physical replay has exactly T frames and includes all removals through T. At each checkpoint tick the state and transcript represent the instant **before** that tick's removals. A checkpoint at T can therefore have a different terminal flag from the post-removal state that determines awards.

The accepted transcript extends through the ledger's `next_tick`. It keeps one input position per original slot, every accepted six-tick batch and every forced removal. An active slot supplies twelve bytes encoding six little-endian six-bit controls. A removed slot has an empty payload from its removal boundary onward. For the physical simulation alone, its input projects to zero. An accepted batch cannot begin at the maximum tick.

The browser checks that the replay matches this transcript and that the full transcript matches retained source rows, removal markers and checkpoint roots. It rejects missing accepted intervals, repeated removals, malformed controls and statements for a different source. Pending commitments alone cannot supply a missing driving batch.

## Public settlement

The selected checkpoint carries the original roster's Ed25519 signatures. Peers and observers retain the corresponding ML-DSA-65 signatures from gameplay. Together these certify the prefix. The ledger supplies the accepted suffix, including later forced rounds. A submitter with the public data can build the Stock replay proof without a new signature from a racer or winner.

Every verifier must bind the entire current session record, independently reproduce the terminal state and apply the [race outcome rule](race-outcomes.md). The outcome's `winner_slots` determine awards. Rechecking those winners against later raw `dnf_at_tick` values would incorrectly change the result. A change to retained history requires a new proof even when the awards remain the same.

A matching replay alone cannot establish ledger inclusion, finality, network availability or human participation. A verifier needs an authenticated session record on the intended network. Live deployment also requires a qualified native verifier for the exact Stock profile.
