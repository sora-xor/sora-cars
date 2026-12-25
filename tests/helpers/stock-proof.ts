import { ed25519 } from '@noble/curves/ed25519';
import { bytesToHex } from '@noble/hashes/utils';
import { AccountAddress } from '@iroha/iroha-js/address';
import { gameHashLiteralV1, type GameSessionRecordV1 } from '@iroha/iroha-js/game';
import { formatGameCommitmentLiteralV1 } from '@iroha/iroha-js/game-certificates';
import { raceGameTranscriptV1, raceInputPayloadV1, type RaceReplayV1 } from '@iroha/iroha-js/race';
import { RACE_PROFILE_ID } from '../../src/game/environment';
import { prepareRaceTranscript, activeScope, admissionCommitment, checkpointSigningFrame, manifestCommitment, disputeCommitment } from '../../src/chain/certificates';
import { buildStockProof } from '../../src/chain/proof';
import { nativeTrack, parseRaceRecord, raceManifest, stateRoot, stockAdmissionData } from '../../src/chain/races';
import { simulateNativeReplayWithCheckpoints } from '../../src/network/controller';
import { checkpointSigner } from '../../src/network/stock-pq';
import { fixturePqKey, fixturePqSeed } from './peer-pq';

const hash = (n: number) => gameHashLiteralV1(new Uint8Array(32).fill(n | 1));
const key = (slot: number) => new Uint8Array(32).fill(slot + 1);
const account = (slot: number) => AccountAddress.fromAccount({ publicKey: ed25519.getPublicKey(key(slot)) }).toI105();

/** Synthetic test ledger with independent, deterministic gameplay seeds. */
export function stockFixture({ stake = '1', players = 2, ticks = 6, lateRemoval = true, trackId = 0 } = {}) {
  const manifest = raceManifest({ trackId, maxRacers: players, applicationId: hash(3), profileId: RACE_PROFILE_ID });
  const slots = Array.from({ length: players }, (_, slot) => slot);
  const dnf = ticks < 8100;
  const source: GameSessionRecordV1 = {
    version: 1, network_id: hash(1), session_id: hash(5), manifest, profile_id: RACE_PROFILE_ID,
    manifest_commitment: manifestCommitment(hash(1), hash(5), manifest), admission_commitment: null,
    asset_definition: '7hRQeXR7CypB6XD9Avoog24ND7ZU', stake, payout_scale: 0,
    custody: account(10), liability: String(BigInt(stake) * BigInt(players)), payout_claims: [], item_stakes: [], resources: [],
    participants: slots.map(slot => ({ account: account(slot), input_key: 'ed0120' + bytesToHex(ed25519.getPublicKey(key(slot))).toUpperCase(),
      application_data: stockAdmissionData(slot % 6, fixturePqKey(slot)), dnf_at_tick: !dnf ? null : slot ? ticks : lateRemoval ? ticks + 6 : null })),
    phase: { kind: 'awaiting_proof', value: null }, revision: '1', epoch: String(dnf ? lateRemoval ? 2 : 1 : 0), deadline_height: '100', checkpoint: null,
    pending_certificate: null, next_tick: ticks + (dnf ? lateRemoval ? 12 : 6 : 0), input_commitments: slots.map(() => null), input_reveals: slots.map(() => null),
    checkpoint_history: [], certified_batches: [], forced_batches: [], dispute_commitment: formatGameCommitmentLiteralV1(new Uint8Array(48).fill(7)),
    verification_id: null, terminal_at_height: null, result: null,
  };
  source.admission_commitment = admissionCommitment(source.network_id, source.session_id, { version: 1, participants: source.participants.map(({ account, input_key, application_data }) => ({ account, input_key, application_data })), wagers: [], resources: [] });
  const context = { networkId: source.network_id, raceId: source.session_id, activeScope: activeScope(source) };
  const replay: RaceReplayV1 = { track: nativeTrack(trackId), player_count: players,
    frames: Array.from({ length: ticks }, (_, tick) => ({ tick, controls: slots.map(slot => Number((tick + slot) % 5 < 3)) })),
    dnf_events: dnf ? [{ tick: ticks, slots: slots.slice(1) }] : [] };
  const transcript = raceGameTranscriptV1(replay);
  if (dnf) {
    transcript.batches.push({ start_tick: ticks, inputs: slots.map(slot => slot ? [] : raceInputPayloadV1([1,1,1,1,1,1])) });
    if (lateRemoval) {
      transcript.dnf_events.push({ tick: ticks + 6, slots: [0] });
      transcript.batches.push({ start_tick: ticks + 6, inputs: slots.map(() => []) });
    }
    source.forced_batches = transcript.dnf_events.map(({tick, slots}, i) => ({ epoch: String(i), ...transcript.batches[tick / 6]!, dnf_slots: slots, certified_frontier_id: null }));
  }
  const prepared = prepareRaceTranscript(context, transcript, source.next_tick, players);
  const checkpoints = Array.from({ length: ticks / 6 }, (_, i) => 6 * (i + 1));
  const states = simulateNativeReplayWithCheckpoints(replay, checkpoints).checkpointStates;
  const anchors = checkpoints.map((tick, i) => ({ epoch: '0', tick, transcript_root: prepared.checkpointRoot(tick), state_root: stateRoot(context, states[i]!) }));
  source.checkpoint_history = anchors.slice(0, -1);
  const checkpoint = { session_id: source.session_id, scope: activeScope(source), ...anchors.at(-1)!, terminal: !dnf };
  const frame = checkpointSigningFrame(source.network_id, checkpoint);
  source.checkpoint = { checkpoint, signatures: slots.map(slot => ({slot, signature: bytesToHex(ed25519.sign(frame, key(slot))).toUpperCase()})) };
  source.dispute_commitment = disputeCommitment(source);
  const signatures = slots.map(slot => {
    const signer = checkpointSigner(fixturePqSeed(slot), fixturePqKey(slot));
    try { return signer.sign(frame); } finally { signer.close(); }
  });
  const evidence = { transcript, current_commitments: [], current_reveals: [] };
  return { source, record: parseRaceRecord(source), replay, evidence, signatures, ...buildStockProof(source, replay, evidence, signatures) };
}
