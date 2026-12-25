import type { NetworkId } from '@iroha/iroha-js/connect-browser';
import { buildGameInstructionV1 } from '@iroha/iroha-js/game';
import type { GameSessionRecordV1, SettleGameSessionV1 } from '@iroha/iroha-js/game';
import { browserTransactionPayloadHashHex, buildBrowserInstructionTransactionPayload } from '@iroha/iroha-js/transaction-codec';
import type { BrowserFeePayment } from '@iroha/iroha-js/transaction-codec';
import { RACE_PROFILE_ID } from '../game/environment';
import { parseRaceRecord } from './races';
import { parseRaceProofBundle, raceProofSourceMatches } from './proof';
import { settlementDistribution } from './settlement-distribution';
import { WALLET_PAYLOAD_LIMIT, walletFrameBytes } from './wallet-transport';

export interface SettlementContext {
  readonly source: GameSessionRecordV1;
  /** False after navigation, a different proof import or a changed session. */
  readonly current: () => boolean;
}

interface SettlementPins {
  readonly networkId: NetworkId;
  readonly authority: string;
  readonly profileId?: string;
  readonly applicationId?: string;
  readonly xorAssetDefinition?: string;
}

/** Build a single transaction and derive the display from the same canonical copy.
 * Review can neither supply bytes nor change the outcome. Ledger finality is separate. */
export function prepareSettlement(
  pins: SettlementPins, context: SettlementContext, settlement: SettleGameSessionV1,
  feePayment: BrowserFeePayment, now?: number,
) {
  if (!context?.current()) throw new Error('Select the current settlement record before signing.');
  if (settlement.proof.proof_bytes.length > WALLET_PAYLOAD_LIMIT) throw new RangeError('Proof alone exceeds the 512 KiB wallet frame limit.');
  const fee = structuredClone(feePayment);
  const limit = fee.chargeLimits[0];
  // The live game offers exactly one authority-paid XOR cap. A different fee
  // intent needs its own complete presentation before this path can approve it.
  if (!pins.xorAssetDefinition || fee.payer !== 'authority' || fee.gasLimit != null || fee.chargeLimits.length !== 1
    || limit?.kind !== 'nexus' || limit.assetDefinitionId !== pins.xorAssetDefinition || typeof limit.maxAmount !== 'string') {
    throw new Error('Settlement requires one authority-paid fee cap in the release-pinned XOR asset.');
  }
  const network = pins.networkId.toString();
  const instruction = buildGameInstructionV1('SettleGameSessionV1', settlement);
  const { session_id: session, proof, outcome } = instruction.SettleGameSessionV1;
  const record = parseRaceRecord(context.source, network, session);
  if (pins.profileId !== RACE_PROFILE_ID || pins.profileId !== record.profile_id
    || pins.applicationId !== record.manifest.application_id || record.asset_definition !== pins.xorAssetDefinition) {
    throw new Error('Settlement differs from the pinned application, proof profile or XOR asset.');
  }
  if (record.phase.kind === 'lobby' || record.phase.kind === 'settled' || record.phase.kind === 'cancelled' || record.result !== null) {
    throw new Error('This session cannot be settled.');
  }
  const { sourceRecordHex } = parseRaceProofBundle({ proof, outcome }, record);
  const { pool, awards, itemRecipients } = settlementDistribution(record, outcome.winner_slots);
  if (record.source_record.liability !== pool || record.payout_claims.length !== 0) {
    throw new Error('Outstanding session liability differs from the pre-settlement pool.');
  }
  // The full replay check can take time. Start the signing window only after it succeeds.
  const creationTimeMs = now ?? Date.now();
  const ttlMs = 120_000;
  const payloadBytes = buildBrowserInstructionTransactionPayload({
    networkId: pins.networkId, authority: pins.authority, instructions: [instruction], feePayment: fee, creationTimeMs, ttlMs,
  });
  const review = Object.freeze({
    network, session, application: record.manifest.application_id, profile: record.profile_id, revision: record.revision,
    manifest: proof.statement.manifest_commitment, admission: proof.statement.admission_commitment,
    binding: proof.statement.source_record_binding.bytes, outcomeCommitment: proof.statement.outcome_commitment,
    terminalTick: outcome.terminal_tick, acceptedThroughTick: record.next_tick, asset: record.asset_definition,
    stake: record.stake, payoutScale: record.payout_scale, pool, refund: outcome.winner_slots.length === 0,
    entrants: Object.freeze(record.participants.map(({ account }, slot) => Object.freeze({
      account, slot, winner: outcome.winner_slots.includes(slot), amount: awards[slot]!,
    }))),
    items: Object.freeze(record.item_stakes.map((item, i) => Object.freeze({
      id: item.nft_id, metadata: item.metadata_hash, depositor: item.slot, recipient: itemRecipients[i]!,
    }))),
    authority: pins.authority, maxFee: limit.maxAmount, feeAsset: limit.assetDefinitionId,
    expires: creationTimeMs + ttlMs, frameBytes: walletFrameBytes(payloadBytes.byteLength),
    payloadHash: browserTransactionPayloadHashHex(payloadBytes),
  });
  function assertCurrent() {
    if (Date.now() >= review.expires || !context.current()
      || !raceProofSourceMatches({ sourceRecordHex }, { source_record: context.source })
      || browserTransactionPayloadHashHex(payloadBytes) !== review.payloadHash) {
      throw new Error('精算内容を再確認してください。 / Settlement expired or changed. Review the current terms again.');
    }
  }
  return Object.freeze({ payloadBytes, review, assertCurrent });
}

export type PreparedSettlement = ReturnType<typeof prepareSettlement>;
export type SettlementReview = PreparedSettlement['review'];

/** Only this reviewed payload can cross the wallet boundary. Both prompts may
 * remain open across a refresh, disconnect, room change or transaction expiry. */
export async function requestSettlementSignature(
  prepared: PreparedSettlement,
  signal: AbortSignal,
  confirm: (review: SettlementReview, signal: AbortSignal) => Promise<boolean>,
  sign: (payload: Uint8Array) => Promise<Uint8Array>,
) {
  const check = () => {
    signal.throwIfAborted();
    prepared.assertCurrent();
  };
  check();
  if (!await confirm(prepared.review, signal)) throw new Error('精算を中止しました。 / Settlement cancelled.');
  check();
  const signature = await sign(prepared.payloadBytes);
  check();
  return signature;
}
