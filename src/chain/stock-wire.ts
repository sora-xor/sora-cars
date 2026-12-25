import { sha3_384 } from '@noble/hashes/sha3';
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils';
import { decodeGameValueV1, encodeGameValueV1 } from '@iroha/iroha-js/game';
import type { GameReplayEvidenceV1 } from '@iroha/iroha-js/game-replay';
import { raceControlsFromPayloadV1, raceInputPayloadV1 } from '@iroha/iroha-js/race';
import type { RaceReplayV1 } from '@iroha/iroha-js/race';
import type { RaceRecord } from './races';
import profile from '../game/generated/stock-profile.json';
import { STOCK_PROOF_LIMIT } from './proof-limits';
import { PQ_SIGNATURE_BYTES } from '../network/stock-pq';

export function equalBytes(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

const MAGIC = Uint8Array.of(83, 67, 82, 49); // SCR1
const DOMAIN = new TextEncoder().encode('sora-cars/stock/record/v1\0');

/** Bind the entire canonical ledger source, including unused pending fields.
 * The generic envelope carries six canonical field limbs. Rejection sampling
 * preserves the full width without truncating or reducing individual limbs. */
export function stockRecordDigest(source: Uint8Array): Uint8Array {
  const prefix = sha3_384.create().update(DOMAIN).update(hexToBytes(profile.commitment)).update(source);
  for (let i = 0; i < 16; i++) {
    const digest = prefix.clone().update(Uint8Array.of(i)).digest();
    const view = new DataView(digest.buffer, digest.byteOffset, 48);
    if ([0, 8, 16, 24, 32, 40].every(offset => view.getBigUint64(offset, true) < 0xffffffff00000001n)) return digest;
  }
  throw new Error('No canonical Stock record binding.');
}

export function packControls(evidence: GameReplayEvidenceV1, slots: number) {
  const controls = new Uint8Array(evidence.transcript.batches.length * 6 * slots);
  for (const row of evidence.transcript.batches) row.inputs.forEach((payload, slot) => {
    if (payload.length) raceControlsFromPayloadV1(payload).forEach((word, i) => {
      controls[(row.start_tick + i) * slots + slot] = word;
    });
  });
  return controls;
}

export function pendingBytes(evidence: GameReplayEvidenceV1) {
  return encodeGameValueV1('GameReplayEvidenceV1', { transcript: { batches: [], dnf_events: [] },
    current_commitments: evidence.current_commitments, current_reveals: evidence.current_reveals });
}

/** One control byte per original slot per tick. Removed slots are canonically
 * zero. The roster and removal schedule come from the selected source. */
export function packStock(digest: Uint8Array, terminal: number, evidence: GameReplayEvidenceV1, signatures: readonly string[]) {
  const wire = concatBytes(MAGIC, digest, Uint8Array.of(terminal & 255, terminal >> 8),
    packControls(evidence, signatures.length), ...signatures.map(s => hexToBytes(s)), pendingBytes(evidence));
  if (wire.length > STOCK_PROOF_LIMIT) throw new RangeError('Stock settlement payload exceeds 96 KiB.');
  return Array.from(wire);
}

export function unpackStock(record: RaceRecord, wire: Uint8Array, digest: Uint8Array) {
  const slots = record.participants.length, ticks = Math.ceil(record.next_tick / 6) * 6;
  const sigStart = 54 + slots * ticks, pendingStart = sigStart + slots * PQ_SIGNATURE_BYTES;
  if (wire.length <= pendingStart || wire.length > STOCK_PROOF_LIMIT || !equalBytes(wire.subarray(0, 4), MAGIC)
      || !equalBytes(wire.subarray(4, 52), digest)) throw new Error('Wrong Stock format or complete source record.');
  const terminal = wire[52]! + wire[53]! * 256;
  if (terminal > record.next_tick || terminal % 6) throw new Error('Invalid Stock terminal boundary.');
  const signatures = record.participants.map((_, i) => bytesToHex(wire.subarray(sigStart + i * PQ_SIGNATURE_BYTES, sigStart + (i + 1) * PQ_SIGNATURE_BYTES)));
  const pending = wire.subarray(pendingStart);
  const evidence = decodeGameValueV1('GameReplayEvidenceV1', pending) as GameReplayEvidenceV1;
  if (!equalBytes(pendingBytes(evidence), pending)) throw new Error('Noncanonical pending Stock evidence.');
  const events = new Map<number, number[]>();
  record.participants.forEach(({ dnf_at_tick: tick }, slot) => {
    if (tick !== null) events.set(tick, [...(events.get(tick) ?? []), slot]);
  });
  evidence.transcript.dnf_events = [...events].sort(([a], [b]) => a - b).map(([tick, slots]) => ({ tick, slots }));
  const replay: RaceReplayV1 = { player_count: slots, track: record.rules.track, frames: [],
    dnf_events: evidence.transcript.dnf_events.filter(event => event.tick <= terminal) };
  for (let start = 0; start < ticks; start += 6) {
    const inputs = record.participants.map((participant, slot) => {
      const controls = Array.from({ length: 6 }, (_, i) => wire[54 + (start + i) * slots + slot]!);
      if ((participant.dnf_at_tick ?? Infinity) > start) return raceInputPayloadV1(controls);
      if (controls.some(Boolean)) throw new Error('Removed Stock slot has nonzero controls.');
      return [];
    });
    evidence.transcript.batches.push({ start_tick: start, inputs });
    for (let tick = start; tick < start + 6 && tick < terminal; tick++) {
      replay.frames.push({ tick, controls: Array.from(wire.subarray(54 + tick * slots, 54 + (tick + 1) * slots)) });
    }
  }
  return { replay, evidence, signatures };
}
