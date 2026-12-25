# SORA CARS peer protocol

The browser runs the integer Stock simulation at 30 Hz. A wallet-authorized join binds an Ed25519 gameplay key and an independent ML-DSA-65 gameplay key to the original participant slot. The generic input key holds the Ed25519 public key. The 1,953 bytes of Stock admission data contain a one-byte car identifier followed by the 1,952-byte ML-DSA-65 public key. Both keys are race-specific. The wallet alone authorizes transactions and spending.

## Gameplay and certificates

Every original participant jointly certifies the initial or recovered state. Each six-tick batch then proceeds in the following order.

1. Every racer signs a commitment to six control words and a random salt.
2. All racers sign the ordered commitment set before disclosing their inputs.
3. Peers reveal the controls and salts and verify them against the commitments.
4. Peers independently simulate the batch and sign the cumulative transcript, state and terminal flag. The browser advances the certified state only after checking the signatures of every original participant and comparing the result with its own simulation.

Each active input occupies twelve bytes containing six little-endian control words. The cumulative transcript uses the generic game commitment and preserves consensus removals. Stock state commitments cover the canonical game state at a boundary before same-tick removals.

Both the initial anchor and every later checkpoint require **two signatures per original slot**. Ed25519 signs the SDK's purpose-104 checkpoint frame. ML-DSA-65 signs the 48-byte SHA3-384 digest of the ASCII domain `sora-cars/stock/checkpoint/v1`, a zero byte, and that same frame, in order. This uses pure ML-DSA-65 with empty context. The frame binds the network, session, manifest and admission commitments, epoch, tick, transcript root, state root and terminal flag. Peer packets encode the 3,309-byte signature as lowercase hexadecimal in `pqSignature`.

Commitment, reveal, challenge and signaling packets still use Ed25519. The post-quantum property applies to the Stock checkpoint certificate. Wallet authorization, forced phases and authenticated ledger finality depend on the connected network's own rules.

## Recovery and settlement

Prediction can extend at most twelve ticks beyond the certified state and affects rendering only. A timeout or disagreement rolls back the prediction. The browser retains the last certificate, any jointly signed pending commitment set, known commitments and disclosed inputs. It can prepare a challenge immediately. Publishing a checkpoint requires a fresh ledger record and the exact public openings for its pending frontier.

If a racer is unavailable, bounded forced phases on the ledger determine accepted inputs and removals. An observer can use the public replay, the selected checkpoint's signatures in original slot order, and the complete ledger history to assemble a Stock settlement proof. No participant needs to sign again at settlement. The verifier independently checks the [terminal boundary](game-terminal-history.md) and [awards](race-outcomes.md). A missing public certificate or missing accepted inputs prevent reconstruction. Keep the public data available independently of the relay.

## Transport

`RaceMesh` creates an ordered WebRTC DataChannel between every participant pair. Signed offers and answers can be copied manually. Run the optional signaling relay locally with the following command.

```sh
node scripts/signaling.mjs
```

It binds `127.0.0.1:8788` by default. Configure `SORA_SIGNAL_HOST` and `SORA_SIGNAL_PORT` explicitly for a different binding. Public deployments need a TLS endpoint. In **Peer connection & recovery**, configure an optional STUN/TURN server list before connecting. A TURN username and credential may be provided together; these remain in tab memory and are excluded from invitations, replay exports and chain transactions. **Route peer traffic through TURN only** requires a configured TURN server. Existing connections retain their settings. No external provider is assumed; the programmatic API accepts the same `iceServers` and `relayOnly` options. The relay cannot choose participants, forge inputs or authorize outcomes.

Public spectator publication is opt-in through `publicFeed`. A no-key `RaceSpectator` verifies the full commitment/reveal/checkpoint sequence and independently simulates it. The relay buffers at most one MiB of public packets per room, with at most 64 rooms. A late observer can initialize from a signed checkpoint, its slot-ordered `pqSignatures` and the matching public replay. A truncated feed requests that snapshot. Peers and spectators can retrieve signatures for an exact observed checkpoint through `pqSignaturesFor(checkpoint)`. Public replay chunks are accepted only against a caller-pinned generic transcript root.

## Verification

Run `npm test` for signed protocol, real physics reconciliation, spectator, replay and process-boundary tests. For eight racers, each in its own Chromium process, and all 28 actual WebRTC links, run `scripts/test-mesh.mjs` against the Vite dev server. These pages import `/src` modules directly.

```sh
npx vite --port 5183 --strictPort --host 127.0.0.1
SORA_CARS_TEST_ORIGIN=http://127.0.0.1:5183 node scripts/test-mesh.mjs
```

Eight contexts in one browser share one GPU process: on November 16 the fourth or fifth race scene missed its 90 s preparation deadline at any machine load, while one browser per racer prepared all eight in seconds. A dev-server reload during the run fails it, and the test checks that its sources did not change, so run it while no one is editing the tree. This transport test does not qualify the native proof relation or prove testnet deployment.

The static harness serves `tests/mesh-harness.html` without development reloads for the spectator test.

```sh
node scripts/mesh-test-server.mjs
```

`npm run test:dispute-mesh` uses four real browser participants and six WebRTC
connections. One participant withholds its tick-18 checkpoint after accepted
inward-steering inputs cause a collision. Honest participants retain the tick-12
checkpoint, the complete jointly signed pending commitment set, and matching
reveals. Independent signature checks and replay reproduce the hidden collision
state from that public evidence. Prediction resets without creating a local
forfeit. The runner saves captures and public evidence in
`output/browser/withheld-collision/`; `artifacts/mesh-withheld-collision.json`
records its scope. It does not submit transactions or replace native consensus
recovery tests. Set `SORA_CARS_TEST_ORIGIN` to the Vite server for the direct module imports.

Torii JSON and transaction pipeline status are endpoint reports. They are not authenticated block-finality proofs. The current browser SDK's finality verification remains unavailable; live stake admission also requires the release-pinned native proof profile to be marked qualified.
