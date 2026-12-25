// Public interoperability vectors, not finality evidence. The fixture stores
// one Rust ReplayGameSessionV1 and patches for eight other synthetic records.
// Each SHA-256 covers the original bare Norito archive from the Rust codec.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { loadSdk } from './stock-settle.mjs';
import { prepareEntry, readRecovery } from './lib/stock-browser.mjs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const { base, cases, refund, dnf } = json('./fixtures/stock-recovery.json');
const { approval } = json('../../iroha/fixtures/connect/session_vectors.json');
const pins = { baseUrl: 'https://example.invalid', networkPrefix: 753, network: base.network_id,
  xorAssetDefinition: base.asset_definition };
const sessionId = base.session_id, maxFee = '0.01';
const sdk = await loadSdk();
const networkId = sdk.browser.NetworkId.parse(pins.network);
const authority = approval.account_id;
const nativeIdentity = await sdk.browser.inspectToriiAccountIdentityViaNativeTransport({
  accountId: authority, networkId, baseUrl: pins.baseUrl,
}, async ({ body }) => ({ ...JSON.parse(body), account_id_hex: approval.account_canonical_hex,
  kind: 'single_key', curve_id: 2, algorithm: 'ml-dsa', controller: { status: 'absent' } }));

function archive(row, expectedHash) {
  const bytes = sdk.stock.canonicalStockSessionV1(JSON.stringify(row), pins.networkPrefix);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expectedHash);
  return bytes;
}

for (const { operation, tip, sha256, entrants, patch } of cases) {
  const row = { ...base, ...patch, participants: base.participants.slice(0, entrants) };
  test(operation + ' on Rust revision ' + row.revision, async () => {
    const record = archive(row, sha256);
    const signal = new AbortController().signal;
    const fetchImpl = url => Response.json(String(url).endsWith('/capabilities')
      ? { version: 1, network_id: pins.network, current_height: tip } : row);
    const hint = await readRecovery(pins, sessionId, row.stake, signal, fetchImpl);
    assert.equal(hint.operation, operation);
    const controls = [1, 2, 4, 8, 16, 32];
    const draft = await prepareEntry(pins, { sessionId, stake: row.stake, maxFee, operation }, {
      fetchImpl, signal, recoveryRevision: hint.revision, recoveryControls: controls,
      async unlockRecovery() {
        // Public test driver only. The signing account is separate.
        const { publicKey, secretKey } = ml_dsa65.keygen(new Uint8Array(32).fill(19));
        return { publicKey, driver: {
          signRecovery: message => ml_dsa65.sign(message, secretKey),
          opening: async () => ({ controls, salt: new Uint8Array(32).fill(3), retain() {} }),
          close() { secretKey.fill(0); },
        } };
      },
    });
    // Decode the actual transaction payload, as the desktop wallet does.
    const payloadBytes = draft.unsignedPayload({ authority, nativeIdentity, creationTimeMs: Date.now() });
    const signable = sdk.codec.validateBrowserInstructionTransactionSignable({
      authority, nativeIdentity, payloadBytes, networkId, baseUrl: pins.baseUrl, networkPrefix: pins.networkPrefix,
      signingPublicKey: Buffer.from(approval.account_public_key_hex, 'hex'),
      payloadHashHex: sdk.codec.browserTransactionPayloadHashHex(payloadBytes, pins.networkPrefix),
    });
    const { body } = sdk.stock.inspectStockEntryPayloadV1(signable, pins.xorAssetDefinition, maxFee, operation);
    const instruction = sdk.game.encodeGameValueV1(operation, body);
    const inspect = (bytes, height) => sdk.stock.inspectNativeStockRecoveryV1(
      record, operation, bytes, String(height), pins.networkPrefix);
    const result = inspect(instruction, tip);
    for (const field of ['sessionId', 'manifestHash', 'stake', 'phase', 'epoch', 'nextTick', 'revision', 'missingSlots'])
      assert.deepEqual(result[field], hint[field]);
    assert.equal(result.deadlineHeight, hint.deadline);
    const changed = Uint8Array.from(instruction);
    changed[changed.length - 5] ^= 1;
    assert.throws(() => inspect(changed, tip));
    if (operation === 'AdvanceGameDeadlineV1' || operation === 'ExpireGameSessionV1')
      assert.throws(() => inspect(instruction, tip - 1));
    if (operation === 'CommitGameInputsV1' || operation === 'RevealGameInputsV1')
      assert.throws(() => inspect(instruction, row.deadline_height));
  });
}

test('the cancelled lobby preserves the unpaid stake for its sole entrant', () => {
  const row = { ...base, ...refund.patch, participants: base.participants.slice(0, 1) };
  const sessionRecordBytes = archive(row, refund.sha256);
  const claim = slot => sdk.stock.verifyNativeStockClaimV1({ sessionRecordBytes, slot, networkPrefix: pins.networkPrefix });
  const verified = claim(0);
  assert.equal(verified.session_id, sessionId);
  assert.equal(verified.owner, row.participants[0].account);
  assert.equal(verified.award, row.stake);
  assert.equal(verified.remaining, row.stake);
  assert.throws(() => claim(1));
});

test('the forced transcript settles for the remaining driver without a joint final signature', () => {
  const row = { ...base, ...dnf.patch, participants: [base.participants[0], { ...base.participants[1], dnf_at_tick: 0 }] };
  const sessionRecordBytes = archive(row, dnf.sha256);
  const { proof, outcome } = sdk.stock.deriveStockSettlementV1(sessionRecordBytes, pins.networkPrefix);
  const verify = result => sdk.stock.verifyNativeStockSettlementV1({
    sessionRecordBytes, networkPrefix: pins.networkPrefix,
    proofEnvelopeBytes: sdk.game.encodeGameValueV1('ExecutionProofEnvelopeV1', proof),
    outcomeBytes: sdk.game.encodeGameValueV1('GameOutcomeV1', result),
  });
  const verified = verify(outcome);
  assert.deepEqual(verified.winner_slots, [0]);
  assert.deepEqual(verified.entrants.map(({ amount }) => amount), [row.liability, '0']);
  assert.throws(() => verify({ ...outcome, winner_slots: [1] }));
});
