import { ed25519 } from '@noble/curves/ed25519';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { admissionCommitment, checkpointSigningFrame, disputeCommitment, keyBytes, manifestCommitment, outcomeCommitment, prepareRaceTranscript } from './certificates';
import { verifyPqSignature } from '../network/stock-pq';
import { equalBytes, packStock, stockRecordDigest, unpackStock } from './stock-wire';
import { STOCK_PROOF_LIMIT } from './proof-limits';
import { collectAcceptedHistory, validateDrivingProjection, settlementResult } from './history';
import type { GameReplayEvidenceV1 } from '@iroha/iroha-js/game-replay';
import { RACE_PROFILE_ID } from '../game/environment';
import { encodeGameValueV1, decodeGameValueV1 } from '@iroha/iroha-js/game';
import type { ExecutionProofEnvelopeV1, GameOutcomeV1, GameSessionRecordV1 } from '@iroha/iroha-js/game';
import { deriveRaceResultV1, buildRaceProverRequestV1 } from '@iroha/iroha-js/race';
import type { RaceProverRequestV1, RaceReplayV1, RaceResultV1 } from '@iroha/iroha-js/race';
import { raceFinished } from '../game/engine';
import { RULES } from '../game/rules';
import { hex } from '../network/session';
import type { RaceState } from '../game/engine';
import { simulateNativeReplayWithCheckpoints } from '../network/controller';
import { nativeState, raceOutcome, raceContext, stateRoot, raceAdmission, parseRaceRecord } from './races';
import type { RaceRecord } from './races';

export function nativeRaceResult(state: RaceState): RaceResultV1 {
  if (!raceFinished(state)) throw new Error('Only a terminal deterministic race has an outcome.');
  return deriveRaceResultV1(nativeState(state));
}
/** Check the application's public replay against its displayed native view.
 * Neither these consistency checks nor endpoint provenance authenticate finality. */
function validateReplay(record: RaceRecord, replay: RaceReplayV1, evidence: GameReplayEvidenceV1) {
  if (record.profile_id !== RACE_PROFILE_ID) throw new Error('This session requires a different compiled simulation profile.');
  const admission = raceAdmission(record);
  if (admission.resources.length !== 0) throw new Error('Stock RaceV1 does not admit equipment resources.');
  if (admissionCommitment(record.network_id, record.race_id, admission) !== record.admission_commitment) throw new Error('Native admission commitment mismatch.');
  const full = validateDrivingProjection(record, replay, evidence);
  const context = raceContext(record);
  if (replay.player_count !== record.participants.length || replay.track.kind !== record.rules.track.kind) throw new Error('Proof replay differs from the native session manifest.');
  const prepared = prepareRaceTranscript(context, full.transcript, record.next_tick, record.participants.length);
  const root = prepared.acceptedRoot(), checkpoint = record.checkpoint?.checkpoint;
  if (manifestCommitment(record.network_id, record.race_id, record.manifest) !== record.manifest_commitment) throw new Error('Native manifest commitment mismatch.');
  const anchors = [...record.checkpoint_history, ...(checkpoint ? [checkpoint] : [])];
  if (!checkpoint || anchors.length > RULES.maxTicks / 6 || record.checkpoint_history.some(anchor => anchor.tick === 0)) throw new Error('Proof requires the complete retained checkpoint history.');
  const simulation = simulateNativeReplayWithCheckpoints(replay, anchors.map(anchor => anchor.tick));
  const result = nativeRaceResult(simulation.state), outcome = raceOutcome(settlementResult(result, record.next_tick, full.transcript));
  simulation.checkpointStates.forEach((state, index) => {
    const anchor = anchors[index]!;
    if (prepared.checkpointRoot(anchor.tick) !== anchor.transcript_root || stateRoot(context, state) !== anchor.state_root) throw new Error('Replay rewrites a retained checkpoint state or certified input history.');
  });
  return { outcome, transcriptRoot: root, checkpointStates: simulation.checkpointStates, checkpointTerminal: raceFinished(simulation.checkpointStates.at(-1)!), prepared };
}
/** Diagnostic SDK export for the retained checkpoint and history tests.
 * A prover request carries no settlement authority under the replay profile. */
export function buildRaceProverRequest(sourceRecord: GameSessionRecordV1, replay: RaceReplayV1, observationHeight: string | number | bigint, historyEvidence: GameReplayEvidenceV1): RaceProverRequestV1 {
  const record = parseRaceRecord(sourceRecord);
  const { checkpointStates } = validateReplay(record, replay, historyEvidence);
  return buildRaceProverRequestV1({ history_evidence: historyEvidence, source_record: record.source_record, observation_height: observationHeight, replay, checkpoint_states: checkpointStates.map(nativeState) });
}
export interface RaceProofBundle {
  proof: ExecutionProofEnvelopeV1;
  outcome: GameOutcomeV1;
  /** Locally observed canonical source. This does not authenticate ledger inclusion. */
  readonly sourceRecordHex: string;
}
/** Recheck every canonical source byte on refresh and immediately before consent. */
export function raceProofSourceMatches(bundle: Pick<RaceProofBundle, 'sourceRecordHex'>, record: Pick<RaceRecord, 'source_record'>): boolean {
  return bundle.sourceRecordHex === hex(encodeGameValueV1('GameSessionRecordV1', record.source_record));
}
export function assertRaceProofSourceUnchanged(bundle: Pick<RaceProofBundle, 'sourceRecordHex'>, record: Pick<RaceRecord, 'source_record'>): void {
  if (!raceProofSourceMatches(bundle, record)) throw new Error('対戦記録が変わりました。新しい記録に対応する証明を読み込んでください。 / The complete session record changed. Load a proof for the new record before submitting.');
}
/** Authenticate the selected checkpoint, then require exact source-owned
 * coverage from that checkpoint through the final accepted interval. The
 * submitter never supplies an authority, a new signature, or a trust root. */
function authenticate(record: RaceRecord, replay: RaceReplayV1, evidence: GameReplayEvidenceV1, signatures: readonly string[]) {
  const signed = record.checkpoint, count = record.participants.length;
  if (!signed || count < 2 || record.phase.kind === 'lobby' || record.phase.kind === 'cancelled'
      || record.phase.kind === 'settled' || record.source_record.result !== null || record.payout_claims.length
      || record.source_record.pending_certificate !== null) throw new Error('Expected an unsettled Stock source with a retained checkpoint.');
  const cp = signed.checkpoint;
  if (cp.session_id !== record.race_id || cp.scope.manifest !== record.manifest_commitment || cp.scope.admission !== record.admission_commitment
      || cp.tick % 6 || cp.tick > replay.frames.length || BigInt(cp.epoch) > BigInt(record.epoch)
      || signed.signatures.length !== count || signatures.length !== count) throw new Error('Stock requires the selected original-roster checkpoint.');
  const frame = checkpointSigningFrame(record.network_id, cp);
  for (const [slot, participant] of record.participants.entries()) {
    const sig = signed.signatures[slot]!;
    if (sig.slot !== slot || !ed25519.verify(hexToBytes(sig.signature), frame, keyBytes(participant.input_key), { zip215: false })
        || !verifyPqSignature(signatures[slot], frame, participant.pqKeyHex)) throw new Error('Invalid Ed25519 or ML-DSA-65 checkpoint certificate.');
  }
  const checked = validateReplay(record, replay, evidence);
  if (cp.terminal !== checked.checkpointTerminal) throw new Error('Checkpoint terminal flag differs from replay.');
  const source = record.source_record, forced = source.forced_batches;
  if (disputeCommitment(source) !== record.dispute_commitment) throw new Error('Invalid complete dispute commitment.');
  if (BigInt(record.epoch) !== BigInt(forced.length) || cp.terminal && cp.tick !== record.next_tick) throw new Error('Invalid accepted epoch or terminal certificate.');
  const cuts = new Set([0, ...record.checkpoint_history.map(anchor => anchor.tick), cp.tick]);
  let epoch = 0;
  const epochs = new Map<number, bigint>();
  for (let tick = 0; tick <= record.next_tick; tick += 6) {
    epochs.set(tick, BigInt(epoch));
    const row = forced[epoch];
    if (row?.start_tick === tick) {
      if (tick === record.next_tick || BigInt(row.epoch) !== BigInt(epoch) || row.certified_frontier_id !== null && !cuts.has(tick)) throw new Error('Invalid forced epoch or certificate association.');
      epoch++;
    } else if (tick >= cp.tick && tick < record.next_tick) throw new Error('Incomplete forced suffix after Stock checkpoint.');
  }
  if (epoch !== forced.length) throw new Error('Invalid forced interval chronology.');
  for (const anchor of [...record.checkpoint_history, cp]) {
    if (epochs.get(anchor.tick) !== BigInt(anchor.epoch)) throw new Error('Invalid retained checkpoint epoch.');
  }
  for (const row of source.certified_batches) {
    if (row.start_tick >= cp.tick || !cuts.has(row.start_tick) || BigInt(row.epoch) !== epochs.get(row.start_tick)
        || checked.prepared.checkpointRoot(row.start_tick) !== row.parent_transcript_root) throw new Error('Invalid certified checkpoint interval.');
  }
  const exact = collectAcceptedHistory(record, replay, { commitments: evidence.current_commitments, reveals: evidence.current_reveals });
  if (!equalBytes(encodeGameValueV1('GameReplayEvidenceV1', exact), encodeGameValueV1('GameReplayEvidenceV1', evidence))) throw new Error('Stock evidence differs from the complete accepted history.');
  return checked;
}

/** A permissionless builder. Inputs are public records and existing peer
 * certificates. It does not invoke a proof service, wallet, or signing key. */
export function buildStockProof(source: GameSessionRecordV1, replay: RaceReplayV1, evidence: GameReplayEvidenceV1,
  signatures: readonly string[]): RaceProofBundle {
  const record = parseRaceRecord(source);
  const { transcriptRoot, outcome } = authenticate(record, replay, evidence, signatures);
  const bytes = encodeGameValueV1('GameSessionRecordV1', record.source_record);
  const digest = stockRecordDigest(bytes);
  const proof: ExecutionProofEnvelopeV1 = {
    version: 1, profile_id: RACE_PROFILE_ID,
    statement: { network_id: record.network_id, session_id: record.race_id,
      source_record_binding: { bytes: bytesToHex(digest).toUpperCase() }, manifest_commitment: record.manifest_commitment,
      admission_commitment: record.admission_commitment!, dispute_commitment: record.dispute_commitment,
      transcript_root: transcriptRoot, outcome_commitment: outcomeCommitment(raceContext(record), outcome) },
    proof_bytes: packStock(digest, replay.frames.length, evidence, signatures),
  };
  return { proof, outcome, sourceRecordHex: hex(bytes) };
}

/** Verify against an independently selected record. Finality and custody must
 * be established by the ledger. Never derive the record from a submitted proof. */
export function parseRaceProofBundle(value: unknown, observed: RaceRecord): RaceProofBundle {
  if (!value || typeof value !== 'object' || !Object.hasOwn(value, 'proof') || !Object.hasOwn(value, 'outcome')) throw new Error('Expected a Stock settlement bundle.');
  const candidate = value as RaceProofBundle;
  if (!Array.isArray(candidate.proof?.proof_bytes) || candidate.proof.proof_bytes.length > STOCK_PROOF_LIMIT) throw new Error('Invalid Stock payload size.');
  const record = parseRaceRecord(observed.source_record, observed.network_id, observed.race_id);
  const encoded = encodeGameValueV1('ExecutionProofEnvelopeV1', candidate.proof);
  const proof = decodeGameValueV1('ExecutionProofEnvelopeV1', encoded) as ExecutionProofEnvelopeV1;
  const binding = stockRecordDigest(encodeGameValueV1('GameSessionRecordV1', record.source_record));
  if (proof.profile_id !== RACE_PROFILE_ID || proof.statement.source_record_binding.bytes !== bytesToHex(binding).toUpperCase()) throw new Error('Stale Stock record or different profile.');
  const { replay, evidence, signatures } = unpackStock(record, Uint8Array.from(proof.proof_bytes), binding);
  const expected = buildStockProof(record.source_record, replay, evidence, signatures);
  if (!equalBytes(encodeGameValueV1('ExecutionProofEnvelopeV1', expected.proof), encoded)
      || !equalBytes(encodeGameValueV1('GameOutcomeV1', expected.outcome), encodeGameValueV1('GameOutcomeV1', candidate.outcome))) {
    throw new Error('Stock settlement statement or awards differ from verified replay.');
  }
  return expected;
}
