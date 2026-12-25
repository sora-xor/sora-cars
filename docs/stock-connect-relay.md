# Separate ML-KEM wallet registration on Taira

The current Connect protocol uses a 1,184-byte ML-KEM-768 public key.
The earlier Torii endpoint accepts 32-byte X25519 keys. The standalone
`iroha-taira-connect` service uses Torii's current Connect implementation
without starting a node or opening a ledger. It accepts only the Taira
origin, the original genesis identity in `src/chain/taira.ts`, and prefix 369.
It has no account database, signing keys or validator connections.

The service listens on IPv4 loopback. The public HTTPS edge forwards
`/v1/connect/ml-kem-768/v1/` to one process and replaces `X-Real-IP` with
the peer address. The four operations are session registration, authenticated
session management, WebSocket upgrade and public status. Both socket roles
must reach the same process. The deployment disables retry, caching and
access logs for this path. Keep the existing origin allowlist and TLS.
Do not log QR links, authorization headers or WebSocket subprotocols.
Existing `/v1/connect/session` and `/v1/connect/ws` paths are unchanged.

## Local check

Build `cargo build --locked -p iroha_torii --bin iroha-taira-connect` in the
matching Iroha checkout. From the game checkout, supply its absolute executable
path as `STOCK_CONNECT_RELAY_BINARY` and run `npm run test:stock-connect-relay`.
The test uses ephemeral loopback ports, the game, the desktop wallet's URI
parser and approval codec and two newly generated ML-DSA-65 keys. It rejects
wrong network, node, session and key size. The test also requires zero account
lookups, the correct key commitment, a signed approval and an encrypted close.
No money moves and no connection leaves the machine.

## Release selection

The OVH controller's `taira-connect-build` action builds only the relay in
a separate Linux target. `taira-connect-edge inspect` previews the public
edge change. The edge installer requires an explicit build identifier,
image digest and prior gateway digest, checks the service locally, then
verifies public status. Keep the reviewed gateway backup and binary hash
for rollback. A failed or absent route cannot trigger a legacy retry.

The original Taira release defaults to this relay. Run the following
checks from the game checkout with the matching Iroha browser SDK built.

```sh
npm run check:stock
npm run check:stock-connect
node --import tsx scripts/check-stock-pair-live.mjs --live
```

The first command reads public metadata and inspects a disposable address.
The second creates a single
temporary registration, checks the SDK response and revokes it. It requests
no signature. Set `SORA_CARS_ORIGIN` on the registration check to exercise
a reviewed HTTPS game origin instead of the local development origin.

The third command opens two live sessions with independent disposable keys
and the desktop wallet's URI and wire codecs. It requests empty permissions,
verifies each signed approval and encrypted close, then inspects each address
separately. The exit status reflects pairing and cleanup. Check
`inspectionOk` separately before assessing paid entry. The relay can remove
a session on close, in which case the follow-up deletion returns HTTP 404.

Configure the settlement requester as described in
[Stock settlement](stock-requester.md). The game appends
`transport=taira-mlkem-v1` to an SDK-validated wallet link. The matching
wallet accepts the marker only for the exact Taira origin and network.
The marker cannot select another host, key suite or wallet permission.

The browser and `check:stock` size the maximum-duration checkpoint with
the native codec and the SDK's encrypted transaction overhead. For the
dedicated relay they check both limits from
`/v1/connect/ml-kem-768/v1/status` on the pinned Taira origin. An integrated
release reads `connect_transport` from `/v1/games/capabilities` instead.
Missing or inconsistent limits stop entry on the selected route.

These are advertised limits. A successful registration alone cannot prove
transaction delivery. Torii must still accept current account commitments,
advertise SCP1 and support the transaction size. Wallets independently
verify the commissioned finality policy.
