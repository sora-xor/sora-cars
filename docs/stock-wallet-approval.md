# Stock settlement approval

Anyone with the public Stock evidence and the selected session record can
rebuild and verify a settlement. The transaction submitter may be outside the
roster. Submitting pays a fee. The original roster, accepted history and
verified result determine the awards.

For **native SCP1** settlement and full owner claims, use [Settle or
Claim](stock-requester.md) and the [ML-DSA-65 wallet](stock-iroha.md).
These operations are independent of the browser's new-entry checks.

The remainder of this page covers portable SCR1. Its bundled execution
profile lacks release qualification. Its Connect account approval and
transaction signature use Ed25519, so paid entry and submission remain
disabled for that format. Gameplay certificates cannot authorize account
spending.

## What the game checks

1. The app compares the session to the release's network, application, profile
   and XOR asset. It verifies the Stock proof against the complete selected
   source record, including its revision, before calculating the payout.
2. Entrants are identified by their zero-based protocol slots and full wallet
   addresses. The escrow pool must equal the exact stake times the entrant
   count. Awards split in integer units at the recorded payout scale. Any
   extra units go to the lowest winning slots first. An empty winner set
   refunds each entrant. A sole winner receives the staked NFTs. A tie or a
   refund returns each NFT to its depositor.
3. The app encodes one canonical `SettleGameSessionV1` instruction. The signer
   pays the single displayed Nexus fee cap in the pinned XOR asset. The game
   rejects sponsorship, additional charges and separately specified gas limits.
4. The encrypted Connect request must fit the reviewed wallet's 524,288-byte
   frame ceiling. The pinned SDK adds 472 bytes to the unsigned payload,
   leaving **523,816 bytes**. Frames above 64,000 bytes also require a fresh
   transport readiness report for the pinned network.
5. The in-game review identifies the wager, pool, fee, signer, entrants,
   payouts, NFTs, session, profile, commitments, transaction digest and expiry.
   Cancel, Escape, disconnect or timeout stops the request. The client checks
   the selected proof, complete session record, account, wallet session and
   payload across both approval steps. A change or a signature that fails to
   verify against those transaction bytes prevents submission.

## What still depends on the wallet and chain

The game's review is visible to the same browser that prepares the transaction.
A production wallet must independently decode the instruction and fee intent,
authenticate the account and source against its own trusted chain view, and
bind its approval to the same bytes. The wallet and ledger also need compatible
post-quantum authorization for spending. Deployment requires native admission
of the Stock verifier and independent verification of finality. The historical
[wallet qualification report](live-staking-qualification-20261120.md) records
the frame limit and the wallet-side integration gaps.

The tests in `tests/settlement-review.test.ts` cover the full eight-driver
frame and an isolated test signer. The synthetic 8,100-tick fixture produced
91,363 proof bytes, 92,389 unsigned transaction bytes and a calculated
92,861-byte Connect frame. Actual requests must pass the size check every
time. `scripts/test-wallet.mjs` uses a local node
and test wallet to exercise both screen sizes and encrypted Connect traffic.
Its real race-signing gate stays closed throughout.
