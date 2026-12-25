import { encodeGameValueV1, decodeGameValueV1 } from '@iroha/iroha-js/game';
import { ed25519 } from '@noble/curves/ed25519';
import { hexToBytes } from '@noble/hashes/utils';
import { activeScope, frontierSigningFrame, inputDigest, inputSigningFrame, keyBytes } from './certificates';
import type { GameInputCommitmentV1, GameInputRevealV1, GameTranscriptV1 } from '@iroha/iroha-js/game';
import type { GameReplayEvidenceV1 } from '@iroha/iroha-js/game-replay';
import { raceControlsFromPayloadV1, raceGameTranscriptV1 } from '@iroha/iroha-js/race';
import type { RaceReplayV1, RaceResultV1, RaceSettlementResultV1 } from '@iroha/iroha-js/race';
import type { RaceRecord } from './races';
import { RULES } from '../game/rules';

/** Check the entire removal history, even after eligibility has frozen. */
function removalSchedule(full: GameTranscriptV1, throughTick: number, slots: number): Map<number, number> {
  if (!Number.isInteger(throughTick) || throughTick < 0 || throughTick > RULES.maxTicks || slots < 2 || slots > RULES.maxCars) throw new Error('Invalid accepted history bounds.');
  const removals = new Map<number, number>(); let prior = -1;
  for (const event of full.dnf_events) {
    if (!Number.isInteger(event.tick) || event.tick >= RULES.maxTicks || event.tick > throughTick || event.tick % 6 || event.tick <= prior || !event.slots.length) throw new Error('Invalid accepted removal chronology.');
    prior = event.tick; let previousSlot = -1;
    for (const slot of event.slots) {
      if (!Number.isInteger(slot) || slot >= slots || slot <= previousSlot || removals.has(slot)) throw new Error('Invalid accepted removal slot.');
      removals.set(slot, event.tick); previousSlot = slot;
    }
  }
  return removals;
}

/** Pending commitments are outside the accepted transcript. Only an exact
 * joint certificate may take the place of individual commitment envelopes. */
function validatePending(record: RaceRecord, terminal: number, evidence: GameReplayEvidenceV1): void {
  const source = record.source_record, pending = source.pending_certificate;
  const copied = pending !== null && ['forced_reveal', 'settled'].includes(source.phase.kind);
  const slots = source.participants.length;
  if (source.input_commitments.length !== slots || source.input_reveals.length !== slots) throw new Error('Invalid pending input roster.');
  source.participants.forEach((participant, slot) => {
    const hasCommitment = source.input_commitments[slot] !== null;
    const hasReveal = source.input_reveals[slot] !== null;
    if (participant.dnf_at_tick !== null && (hasReveal || hasCommitment && !copied)) throw new Error('Inactive slot has pending input authority.');
    if (hasReveal && !hasCommitment) throw new Error('Current reveal lacks a retained commitment.');
    if (hasReveal) raceControlsFromPayloadV1(source.input_reveals[slot]!);
  });
  if (!pending) return;
  const cp = source.checkpoint?.checkpoint, scope = activeScope(source);
  if (!cp || cp.terminal || pending.session_id !== source.session_id || cp.session_id !== source.session_id
      || pending.scope.manifest !== scope.manifest || pending.scope.admission !== scope.admission
      || cp.scope.manifest !== scope.manifest || cp.scope.admission !== scope.admission
      || String(pending.epoch) !== String(source.epoch) || String(cp.epoch) !== String(source.epoch)
      || pending.start_tick !== source.next_tick || pending.start_tick !== cp.tick
      || pending.start_tick < terminal || pending.start_tick >= RULES.maxTicks
      || pending.parent_transcript_root !== cp.transcript_root
      || pending.commitments.length !== slots || pending.signatures.length !== slots) {
    throw new Error('Pending frontier differs from the selected checkpoint or roster.');
  }
  if (copied) {
    if (source.input_commitments.some((value, slot) => value !== pending.commitments[slot]) || evidence.current_commitments.length) {
      throw new Error('Copied pending commitments must match the entire certified frontier.');
    }
  } else if (!['playing', 'selecting_checkpoint'].includes(source.phase.kind)
      || source.input_commitments.some(value => value !== null) || source.input_reveals.some(value => value !== null)
      || evidence.current_commitments.length || evidence.current_reveals.length) {
    throw new Error('Pending certificate is inconsistent with the current phase.');
  }
  const { signatures, ...body } = pending;
  const frame = frontierSigningFrame(source.network_id, body);
  for (const [slot, sig] of signatures.entries()) {
    if (sig.slot !== slot || !/^[0-9A-F]{128}$/.test(sig.signature)
        || !ed25519.verify(hexToBytes(sig.signature), frame, keyBytes(source.participants[slot]!.input_key), { zip215: false })) {
      throw new Error('Pending frontier requires every original gameplay signature.');
    }
  }
}

/** Pure source/replay consistency. Accepted-history authentication and finality
 * remain native verifier responsibilities. Nothing here authorizes settlement. */
export function validateDrivingProjection(record: RaceRecord, replay: RaceReplayV1, evidence: GameReplayEvidenceV1): GameReplayEvidenceV1 {
  const value = decodeGameValueV1('GameReplayEvidenceV1', encodeGameValueV1('GameReplayEvidenceV1', evidence)) as GameReplayEvidenceV1;
  const full = value.transcript, terminal = replay.frames.length, slots = record.participants.length;
  if (replay.player_count !== slots || terminal % 6 || record.next_tick % 6 || terminal > record.next_tick || full.batches.length !== record.next_tick / 6) throw new Error('Complete accepted history does not reach the source frontier.');
  const removals = removalSchedule(full, record.next_tick, slots);
  record.participants.forEach((p, slot) => { if (p.dnf_at_tick !== (removals.get(slot) ?? null)) throw new Error('Accepted removal history differs from the source roster.'); });
  full.batches.forEach((batch, index) => {
    if (batch.start_tick !== index * 6 || batch.inputs.length !== slots) throw new Error('Accepted inputs must preserve every original slot and interval.');
    batch.inputs.forEach((bytes, slot) => {
      if ((removals.get(slot) ?? Infinity) <= batch.start_tick) { if (bytes.length) throw new Error('Removed input slot retains controls.'); }
      else raceControlsFromPayloadV1(bytes);
    });
  });
  // Compare removal values, not object key order: canonical JSON exports sort keys, decoded rows follow the schema.
  const removalTimes = (events: readonly { tick: number; slots: ArrayLike<number> }[]) => JSON.stringify(events.map(event => [event.tick, Array.from(event.slots)]));
  if (removalTimes(replay.dnf_events) !== removalTimes(full.dnf_events.filter(event => event.tick <= terminal))) throw new Error('Physical replay omits or rewrites a removal at its terminal boundary.');
  replay.frames.forEach((frame, tick) => {
    const batch = full.batches[Math.floor(tick / 6)];
    if (!batch || frame.tick !== tick || frame.controls.length !== slots) throw new Error('Physical replay input chronology differs.');
    frame.controls.forEach((word, slot) => {
      const bytes = batch.inputs[slot]!, offset = (tick % 6) * 2;
      if (word !== (bytes.length ? bytes[offset]! | bytes[offset + 1]! << 8 : 0)) throw new Error('Physical replay controls differ from accepted inputs.');
    });
  });
  const retained = [...record.source_record.certified_batches, ...record.source_record.forced_batches].sort((a, b) => a.start_tick - b.start_tick);
  for (let index = 0; index < retained.length; index++) {
    const row = retained[index]!;
    if (index && row.start_tick === retained[index - 1]!.start_tick) throw new Error('Accepted history repeats a retained interval.');
    const batch = full.batches[row.start_tick / 6];
    if (!batch || JSON.stringify(batch.inputs) !== JSON.stringify(row.inputs)) throw new Error('Accepted history rewrites a retained consensus batch.');
  }
  const forcedRemovals = record.source_record.forced_batches.filter(row => row.dnf_slots.length)
    .map(row => ({ tick: row.start_tick, slots: row.dnf_slots }));
  if (removalTimes(full.dnf_events) !== removalTimes(forcedRemovals)) throw new Error('Accepted history rewrites forced removals.');
  validatePending(record, terminal, value);
  return value;
}

/** Freeze eligibility after applying the removals at T. The accepted frontier
 * still identifies the complete history, including subsequent inactivity. */
export function settlementResult(result: RaceResultV1, throughTick: number, full: GameTranscriptV1): RaceSettlementResultV1 {
  const schedule = removalSchedule(full, throughTick, result.standings.length);
  return terminalAwards(result, throughTick, Array.from({ length: result.standings.length }, (_, slot) => schedule.get(slot) ?? null));
}

/** The same rule checks endpoint-reported standings against the original
 * roster. The source roster tracks key inactivity past the end of driving. */
export function terminalAwards(result: RaceResultV1, throughTick: number, removals: readonly (number | null)[]): RaceSettlementResultV1 {
  const terminal = result.ticks, slots = removals.length;
  if (!Number.isInteger(terminal) || terminal < 0 || terminal % 6 || !Number.isInteger(throughTick) || throughTick < terminal || throughTick > RULES.maxTicks) throw new Error('Invalid economic frontier.');
  if (slots < 2 || slots > RULES.maxCars || result.standings.length !== slots) throw new Error('Settlement roster differs from the physical race.');
  const seen = new Set<number>();
  const standings = result.standings.map(s => {
    if (!Number.isInteger(s.slot) || s.slot < 0 || s.slot >= slots || seen.has(s.slot)) throw new Error('Invalid settlement slot.');
    seen.add(s.slot);
    const tick = removals[s.slot];
    if (tick !== null && (!Number.isInteger(tick) || tick < 0 || tick >= RULES.maxTicks || tick > throughTick || tick % 6)) throw new Error('Invalid accepted removal chronology.');
    if (s.dnf_tick !== (tick !== null && tick <= terminal ? tick : null)) throw new Error('Physical result differs from consensus removal times.');
    if (s.finish_tick !== null && (!Number.isInteger(s.finish_tick) || s.finish_tick <= 0 || s.finish_tick > terminal || s.dnf_tick !== null && s.finish_tick > s.dnf_tick)) throw new Error('Invalid physical finish tick.');
    return { ...s };
  }).sort((a, b) => Number(a.dnf_tick !== null) - Number(b.dnf_tick !== null) || (a.finish_tick !== null && b.finish_tick !== null ? a.finish_tick - b.finish_tick : a.finish_tick !== null ? -1 : b.finish_tick !== null ? 1 : Number(BigInt(b.progress_mm) - BigInt(a.progress_mm))) || a.slot - b.slot);
  const eligible = standings.filter(s => s.dnf_tick === null), first = eligible[0];
  if (terminal < RULES.maxTicks && eligible.length >= 2 && eligible.some(car => car.finish_tick === null)) throw new Error('The physical race is still active.');
  let winners: number[] = [];
  if (first?.finish_tick !== null && first?.finish_tick !== undefined) winners = eligible.filter(s => s.finish_tick === first.finish_tick).map(s => s.slot);
  else if (eligible.length === 1) winners = [first!.slot];
  else if (result.ticks === RULES.maxTicks && first) winners = eligible.filter(s => BigInt(s.progress_mm) === BigInt(first.progress_mm)).map(s => s.slot);
  if (standings.some((s, i) => s.slot !== result.standings[i].slot)
      || winners.length !== result.winners.length || winners.some((slot, i) => slot !== result.winners[i])) throw new Error('Standings or awards differ from the terminal result.');
  return { physical_terminal_tick: terminal, accepted_through_tick: throughTick, standings, winners };
}

/** Assemble only public evidence actually available to this browser. Missing
 * accepted rows or nonce-bearing reveals are errors, never neutral substitutes. */
export function collectAcceptedHistory(record: RaceRecord, replay: RaceReplayV1,
  observed: { commitments: GameInputCommitmentV1[]; reveals: GameInputRevealV1[] }): GameReplayEvidenceV1 {
  if (replay.frames.length > record.next_tick) throw new Error('The observed ledger has not retained this driving frontier yet.');
  const source = record.source_record, full = raceGameTranscriptV1(replay);
  const removals = new Map<number, number[]>();
  source.participants.forEach((participant, slot) => { if (participant.dnf_at_tick !== null) { const slots = removals.get(participant.dnf_at_tick) ?? []; slots.push(slot); removals.set(participant.dnf_at_tick, slots); } });
  full.dnf_events = [...removals].sort(([a], [b]) => a - b).map(([tick, slots]) => ({ tick, slots }));
  for (const batch of full.batches) batch.inputs.forEach((_, slot) => { const removal = source.participants[slot]!.dnf_at_tick; if (removal !== null && removal <= batch.start_tick) batch.inputs[slot] = []; });
  for (const batch of [...source.certified_batches, ...source.forced_batches].sort((a, b) => a.start_tick - b.start_tick)) {
    const index = batch.start_tick / 6;
    if (index < full.batches.length) continue;
    if (index !== full.batches.length) throw new Error('A complete accepted transcript interval is unavailable.');
    full.batches.push({ start_tick: batch.start_tick, inputs: structuredClone(batch.inputs) });
  }
  const scope = activeScope(source);
  const matchesContext = (item: GameInputCommitmentV1 | GameInputRevealV1, slot: number) => item.session_id === source.session_id && item.slot === slot && String(item.epoch) === String(source.epoch) && item.start_tick === source.next_tick && item.scope.manifest === scope.manifest && item.scope.admission === scope.admission;
  const copiedPending = source.pending_certificate !== null && ['forced_reveal', 'settled'].includes(source.phase.kind)
    && source.pending_certificate.commitments.length === source.input_commitments.length
    && source.input_commitments.every((value, slot) => value === source.pending_certificate!.commitments[slot]);
  const commitments: GameInputCommitmentV1[] = [];
  source.input_commitments.forEach((digest, slot) => {
    if (digest === null || copiedPending) return;
    const item = observed.commitments.find(item => matchesContext(item, slot) && item.commitment === digest);
    if (!item) throw new Error(`Missing public signed commitment for original slot ${slot}.`);
    const { signature, ...body } = item;
    if (!/^[0-9A-F]{128}$/.test(signature) || !ed25519.verify(hexToBytes(signature), inputSigningFrame(source.network_id, body), keyBytes(source.participants[slot]!.input_key), { zip215: false })) throw new Error('Invalid public commitment signature.');
    commitments.push(item);
  });
  const reveals: GameInputRevealV1[] = [];
  source.input_reveals.forEach((payload, slot) => {
    if (payload === null) return;
    const item = observed.reveals.find(item => matchesContext(item, slot) && JSON.stringify(item.payload) === JSON.stringify(payload) && inputDigest(source.network_id, item) === source.input_commitments[slot]);
    if (!item) throw new Error(`Missing matching public nonce-bearing reveal for original slot ${slot}.`);
    reveals.push(item);
  });
  return validateDrivingProjection(record, replay, { transcript: full, current_commitments: commitments, current_reveals: reveals });
}
