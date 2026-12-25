import assert from 'node:assert/strict';
import test from 'node:test';
import { ed25519 } from '@noble/curves/ed25519';
import { hexToBytes } from '@noble/hashes/utils';
import { AccountAddress } from '@iroha/iroha-js/address';
import { NetworkId } from '@iroha/iroha-js/connect-browser';
import { buildGameInstructionV1 } from '@iroha/iroha-js/game';
import { buildBrowserInstructionTransactionPayload, browserTransactionPayloadHashHex, finalizeBrowserInstructionTransaction } from '@iroha/iroha-js/transaction-codec';
import { prepareSettlement, requestSettlementSignature } from '../src/chain/settlement-review';
import { WALLET_FRAME_LIMIT } from '../src/chain/wallet-transport';
import { stockFixture } from './helpers/stock-proof';

function sample(options?: Parameters<typeof stockFixture>[0]) {
  const { record, proof, outcome } = stockFixture(options);
  const pins = {
    authority: record.participants[0]!.account, networkId: NetworkId.parse(record.network_id),
    applicationId: record.manifest.application_id, profileId: record.profile_id, xorAssetDefinition: record.asset_definition,
  };
  const context = { source: structuredClone(record.source_record), current: () => true };
  const fee = { payer: 'authority' as const, chargeLimits: [{ kind: 'nexus' as const, assetDefinitionId: record.asset_definition, maxAmount: '0.25' }] };
  return { context, pins, fee, settlement: { session_id: record.race_id, proof, outcome } };
}

test('settlement terms identify the immutable, exactly fee-capped transaction sent for consent', async () => {
  const { pins, context, fee, settlement } = sample();
  const now = Date.now();
  const { payloadBytes, review, assertCurrent } = prepareSettlement(pins, context, settlement, fee, now);
  const expected = buildBrowserInstructionTransactionPayload({
    networkId: pins.networkId, authority: pins.authority, creationTimeMs: now, ttlMs: 120_000, feePayment: fee,
    instructions: [buildGameInstructionV1('SettleGameSessionV1', settlement)],
  });
  assert.deepEqual(payloadBytes, expected);
  assert.equal(review.payloadHash, browserTransactionPayloadHashHex(expected));
  assert.equal(review.frameBytes, expected.length + 472);
  assert.equal(review.network, pins.networkId.toString());
  assert.equal(review.application, pins.applicationId);
  assert.equal(review.asset, pins.xorAssetDefinition);
  assert.equal(review.profile, pins.profileId);
  assert.equal(review.session, settlement.session_id);
  assert.equal(review.binding, settlement.proof.statement.source_record_binding.bytes);
  assert.equal(review.terminalTick, settlement.outcome.terminal_tick);
  assert.equal(review.acceptedThroughTick, context.source.next_tick);
  assert.equal(review.authority, pins.authority);
  assert.equal(review.stake, context.source.stake);
  assert.equal(review.pool, context.source.liability);
  assert.deepEqual(review.entrants.map(({ account }) => account), context.source.participants.map(({ account }) => account));
  assert.deepEqual(review.entrants.filter(e => e.winner).map(e => e.slot), settlement.outcome.winner_slots);
  assert(Object.isFrozen(review) && Object.isFrozen(review.entrants) && Object.isFrozen(review.entrants[0]));
  fee.chargeLimits[0]!.maxAmount = '2';
  assert.equal(review.maxFee, '0.25');
  assertCurrent();
  context.current = () => false;
  assert.throws(assertCurrent, /changed/);
  context.current = () => true;
  context.source.revision = String(BigInt(context.source.revision) + 1n);
  assert.throws(assertCurrent, /changed/);
  context.source.revision = review.revision;
  assertCurrent();
  payloadBytes[0] = payloadBytes[0]! ^ 1;
  assert.throws(assertCurrent, /changed/);
});

test('review rejects wrong release terms, stale evidence, excess fees and an expired payload', async () => {
  const { pins, context, fee, settlement } = sample();
  for (const field of ['applicationId', 'profileId', 'xorAssetDefinition'] as const) {
    assert.throws(() => prepareSettlement({ ...pins, [field]: 'foreign' }, context, settlement, fee), /pinned/);
  }
  assert.throws(() => prepareSettlement(pins, { ...context, current: () => false }, settlement, fee), /current/);
  assert.throws(() => prepareSettlement(pins, { ...context, source: { ...context.source, stake: '10' } }, settlement, fee));
  assert.throws(() => prepareSettlement(pins, context, settlement, { ...fee, gasLimit: 1 }), /authority-paid/);
  assert.throws(() => prepareSettlement(pins, context, settlement, { ...fee, chargeLimits: [] }), /authority-paid/);
  assert.throws(() => prepareSettlement(pins, context, settlement, { ...fee, chargeLimits: [...fee.chargeLimits, ...fee.chargeLimits] }), /authority-paid/);
  assert.throws(() => prepareSettlement(pins, context, settlement, { ...fee, payer: 'sponsor', programId: 'test', programRevision: 1 }), /authority-paid/);
  const expired = prepareSettlement(pins, context, settlement, fee, 1);
  assert.throws(expired.assertCurrent, /expired/);
});

test('an independent test account signs exactly the displayed digest only after approval', async () => {
  const { pins, context, fee, settlement } = sample();
  const testKey = new Uint8Array(32).fill(87);
  const signingPublicKey = ed25519.getPublicKey(testKey);
  const authority = AccountAddress.fromAccount({ publicKey: signingPublicKey }).toI105();
  assert(!context.source.participants.some(p => p.account === authority), 'permissionless submission');
  const prepared = prepareSettlement({ ...pins, authority }, context, settlement, fee);
  const controller = new AbortController();
  let requests = 0;
  const sign = async (bytes: Uint8Array) => {
    requests++;
    const hash = browserTransactionPayloadHashHex(bytes);
    assert.equal(hash, prepared.review.payloadHash);
    return ed25519.sign(hexToBytes(hash), testKey);
  };
  await assert.rejects(requestSettlementSignature(prepared, controller.signal, async () => false, sign), /cancelled/);
  await assert.rejects(requestSettlementSignature(prepared, controller.signal, async () => {
    context.current = () => false;
    return true;
  }, sign), /changed/);
  context.current = () => true;
  assert.equal(requests, 0);
  const signature = await requestSettlementSignature(prepared, controller.signal, async terms => {
    assert.equal(terms, prepared.review);
    assert.equal(terms.authority, authority);
    return true;
  }, sign);
  assert.equal(requests, 1);
  const signed = finalizeBrowserInstructionTransaction({
    authority, networkId: pins.networkId, signingPublicKey,
    payloadBytes: prepared.payloadBytes, payloadHashHex: prepared.review.payloadHash,
  }, signature, signingPublicKey);
  assert(signed.signedTransaction.byteLength > prepared.payloadBytes.byteLength);
  await assert.rejects(requestSettlementSignature(prepared, controller.signal, async () => true, async bytes => {
    const result = await sign(bytes);
    context.current = () => false;
    return result;
  }), /changed/);
  context.current = () => true;
  await assert.rejects(requestSettlementSignature(prepared, controller.signal, async () => {
    controller.abort();
    return true;
  }, sign), { name: 'AbortError' });
  assert.equal(requests, 2);
});

test('an 8,100-tick eight-driver Stock settlement fits the complete wallet frame', t => {
  const { pins, context, fee, settlement } = sample({ players: 8, ticks: 8100 });
  const { payloadBytes, review } = prepareSettlement(pins, context, settlement, fee);
  assert.equal(review.terminalTick, 8100);
  assert.equal(review.acceptedThroughTick, 8100);
  assert.equal(review.entrants.length, 8);
  assert.equal(review.frameBytes, payloadBytes.length + 472);
  assert(review.frameBytes > 64_000 && review.frameBytes <= WALLET_FRAME_LIMIT);
  t.diagnostic(`Stock proof ${settlement.proof.proof_bytes.length} bytes, transaction ${payloadBytes.length} bytes, encrypted wallet frame ${review.frameBytes} bytes`);
});
