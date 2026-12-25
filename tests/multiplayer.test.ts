import { fixturePqKey, fixturePqSeed } from './helpers/peer-pq';
import { formatGameCommitmentLiteralV1 } from '@iroha/iroha-js/game-certificates';
import { checkpointSigningFrame, frontierSigningFrame } from '../src/chain/certificates';
import { RACE_PROFILE_ID, environmentAt, environmentContacts } from '../src/game/environment';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ed25519 } from '@noble/curves/ed25519';
import { NetworkId } from '@iroha/iroha-js/connect-browser';
import { raceHashLiteralV1 } from '@iroha/iroha-js/race';
import { MultiplayerRaceController, replayConsensusFrontier, simulateNativeReplay, simulateNativeReplayWithCheckpoints } from '../src/network/controller';
import type { PeerTransport, NativeDisputeEvidence } from '../src/network/controller';
import { RacePeerSession, hex } from '../src/network/session';
import type { RaceScope, PeerMessage } from '../src/network/session';
import { nativeState, stateRoot, checkpointTranscriptRoot, mergeRaceReveals, raceRoster, raceContext } from '../src/chain/races';
import { collectAcceptedHistory } from '../src/chain/history';
import { buildStockProof, parseRaceProofBundle } from '../src/chain/proof';
import { stockFixture } from './helpers/stock-proof';
import { createRace, stepRace, stepRaceBatch } from '../src/game/engine';
import type { MeshEvent } from '../src/network/mesh';

const commitment = (n: number) => formatGameCommitmentLiteralV1(new Uint8Array(48).fill(n));
const hash = (n: number) => raceHashLiteralV1(new Uint8Array(32).fill(n | 1));
const setup = (count: number) => {
  const keys = Array.from({ length: count }, (_, i) => new Uint8Array(32).fill(i + 1));
  const scope: RaceScope = { networkId: NetworkId.fromBytes(new Uint8Array(32).fill(3)).toString(), raceId: hash(1), profileId: RACE_PROFILE_ID, activeScope: { manifest: commitment(5), admission: commitment(7) }, track: { kind: 'neon_tokyo', value: null }, epoch: 0, participants: keys.map((key, slot) => ({ slot, account: `test-account-${slot}`, pqKeyHex: fixturePqKey(slot), inputKeyHex: hex(ed25519.getPublicKey(key)) })) };
  const queue: { slot: number; packet: PeerMessage }[] = [];
  class Transport implements PeerTransport {
    onMessage = (_packet: PeerMessage) => {}; onEvent = (_event: MeshEvent) => {}; onReplayChunk = (_slot: number, _value: unknown) => {};
    constructor(readonly slot: number) {}
    get connectedSlots() { return scope.participants.filter(p => p.slot !== this.slot).map(p => p.slot); }
    broadcast(packet: PeerMessage) { for (const slot of this.connectedSlots) queue.push({ slot, packet }); }
    offer(): Promise<string> { throw new Error('Unit transport has no SDP'); }
    accept(): Promise<string | null> { throw new Error('Unit transport has no SDP'); }
    connectSignaling(): Promise<void> { throw new Error('Unit transport has no signaling'); }
    async sendReplay() { throw new Error('Unit transport has no replay channel'); }
    close() {}
  }
  const transports = keys.map((_, slot) => new Transport(slot));
  const flush = () => { let bound = 100_000; while (queue.length) { assert.ok(--bound > 0); const row = queue.pop()!; transports[row.slot]!.onMessage(row.packet); } };
  return { keys, scope, transports, flush };
};

for (const count of [2, 8]) test(`${count} controllers reconcile real integer physics and export the certified replay`, () => {
  const { keys, scope, transports, flush } = setup(count);
  const controllers = keys.map((key, slot) => new MultiplayerRaceController({ scope, slot, privateKey: key, pqSeed: fixturePqSeed(slot), input: () => 1, transport: transports[slot] }));
  try {
    controllers.forEach(c => { c.onDispute = e => assert.fail(e.reason); c.start(); }); flush();
    assert.ok(controllers.every(c => c.checkpoint?.checkpoint.tick === 0));
    // Local prediction has no authority until the other racers reveal and sign their checkpoints.
    for (let tick = 0; tick < 6; tick++) controllers[0]!.tick(1);
    assert.equal(controllers[0]!.state.tick, 0); assert.equal(controllers[0]!.predictedState.tick, 6);
    for (let tick = 0; tick < 6; tick++) controllers.slice(1).forEach((c, i) => c.tick(i % 2 ? 9 : 5));
    flush();
    for (let tick = 0; tick < 18; tick++) { controllers.forEach(c => c.tick(1)); flush(); }
    assert.equal(controllers[0]!.state.tick, 24);
    for (const c of controllers) {
      assert.deepEqual(c.state, controllers[0]!.state);
      assert.deepEqual(c.state, simulateNativeReplay(c.exportNativeReplay()));
      assert.deepEqual(c.exportNativeReplay(), controllers[0]!.exportNativeReplay());
      assert.equal(c.checkpoint!.checkpoint.state_root, stateRoot(scope, c.state));
      assert.equal(c.exportReplay().source, 'multiplayer');
      assert.equal(c.session.retainedRevealedInputs.length, count * 4, 'public nonces survive four certified rounds');
      assert.deepEqual([...new Set(c.session.retainedRevealedInputs.map(reveal => reveal.start_tick))], [0, 6, 12, 18]);
      const exported = c.session.retainedRevealedInputs; exported[0]!.payload[0] ^= 1;
      assert.notDeepEqual(exported, c.session.retainedRevealedInputs, 'export cannot mutate retained evidence');
    }
    const original = controllers[0]!, retained = original.session.retainedRevealedInputs, replay = original.exportNativeReplay();
    original.stop();
    assert.deepEqual(original.session.retainedRevealedInputs, retained, 'closing transport preserves already-public openings');
    const replacement = new MultiplayerRaceController({ scope, slot: 0, privateKey: keys[0]!, pqSeed: fixturePqSeed(0), input: () => 1, transport: transports[0], resume: { replay, activeSlots: scope.participants.map(p => p.slot), expectedTranscriptRoot: checkpointTranscriptRoot(scope, replay) } });
    try { assert.deepEqual(mergeRaceReveals(retained, replacement.session.retainedRevealedInputs), retained.map(reveal => ({ ...reveal, epoch: String(reveal.epoch) })), 'the public recovery archive survives controller replacement'); }
    finally { replacement.stop(); }
  } finally { controllers.forEach(c => c.stop()); }
});

test('initial-batch disagreement preserves genesis and native reveal evidence without local DNF', () => {
  const { keys, scope, transports, flush } = setup(2);
  const controller = new MultiplayerRaceController({ scope, slot: 0, privateKey: keys[0]!, pqSeed: fixturePqSeed(0), input: () => 1, transport: transports[0] });
  const other = new RacePeerSession(scope, 1, keys[1]!, fixturePqSeed(1));
  other.send = packet => transports[1]!.broadcast(packet);
  transports[1]!.onMessage = packet => other.receive(packet);
  other.onEvent = event => { if (event.type === 'inputs') other.checkpoint(commitment(19)); };
  let evidence: Parameters<typeof controller.onDispute>[0] | null = null;
  controller.onDispute = value => { evidence = value; };
  try {
    controller.start(); other.anchor(stateRoot(scope, createRace(0, 2))); flush();
    for (let tick = 0; tick < 6; tick++) controller.tick(1);
    other.commit([1, 1, 1, 1, 1, 1]); flush();
    assert.equal(controller.status.phase, 'disputed');
    const result = evidence as unknown as NativeDisputeEvidence;
    assert.ok(result); assert.equal(result.checkpoint!.checkpoint.tick, 0);
    assert.deepEqual(result.pqSignatures, controller.pqSignaturesFor(result.checkpoint!.checkpoint));
    assert.ok(result.frontier); assert.ok(result.revealedInput); assert.equal(result.instructions.length, 1);
    assert.deepEqual(nativeState(controller.state), nativeState(createRace(0, 2)));
    assert.ok(controller.state.cars.every(car => !car.dnf));
  } finally { controller.stop(); other.close(); }
});

test('a conflicting frontier retains the checkpoint for publication after a fresh ledger read', () => {
  const { keys, scope, transports, flush } = setup(2);
  const controller = new MultiplayerRaceController({ scope, slot: 0, privateKey: keys[0]!, pqSeed: fixturePqSeed(0), input: () => 1, transport: transports[0] });
  const other = new RacePeerSession(scope, 1, keys[1]!, fixturePqSeed(1));
  other.send = packet => {
    if (packet.kind === 'frontier') {
      const body = { ...(packet.body[0] as Record<string, unknown>), parent_transcript_root: commitment(29) };
      packet = { ...packet, body: [body], signature: hex(ed25519.sign(
        frontierSigningFrame(scope.networkId, body as unknown as Parameters<typeof frontierSigningFrame>[1]), keys[1]!)) };
    }
    transports[1]!.broadcast(packet);
  };
  transports[1]!.onMessage = packet => other.receive(packet);
  let evidence: NativeDisputeEvidence | undefined;
  controller.onDispute = value => { evidence = value; };
  try {
    controller.start(); other.anchor(stateRoot(scope, createRace(0, 2))); flush();
    const checkpoint = controller.checkpoint;
    for (let tick = 0; tick < 6; tick++) controller.tick(1);
    other.commit([1, 1, 1, 1, 1, 1]); flush();
    assert.equal(controller.status.phase, 'disputed');
    assert.ok(evidence);
    assert.match(evidence.reason, /different commitment frontiers/);
    assert.equal(evidence.frontier, null);
    assert.deepEqual(evidence.checkpoint, checkpoint);
    assert.deepEqual(evidence.instructions.map(instruction => Object.keys(instruction)[0]),
      ['ChallengeGameSessionV1']);
    assert.equal(evidence.frontier, null, 'checkpoint publication is constructed only after observing the complete ledger record');
    assert.equal(controller.state.tick, 0);
    assert.ok(controller.state.cars.every(car => !car.dnf));
  } finally { controller.stop(); other.close(); }
});

test('a spectator verifies the same native state without receiving any gameplay private key', async () => {
  const { RaceSpectator } = await import('../src/network/spectator');
  const { keys, scope, transports, flush } = setup(2);
  const spectator = new RaceSpectator(scope);
  const feeds: PeerMessage[] = [];
  for (const transport of transports) { const send = transport.broadcast.bind(transport); transport.broadcast = packet => { feeds.push(packet); send(packet); }; }
  const controllers = keys.map((key, slot) => new MultiplayerRaceController({ scope, slot, privateKey: key, pqSeed: fixturePqSeed(slot), input: () => 1, transport: transports[slot] }));
  try {
    controllers.forEach(c => c.start()); flush();
    for (let tick = 0; tick < 24; tick++) { controllers.forEach(c => c.tick(1)); flush(); }
    for (const packet of feeds) spectator.receive(packet);
    assert.deepEqual(spectator.state, controllers[0]!.state);
    assert.deepEqual(spectator.exportNativeReplay(), controllers[0]!.exportNativeReplay());
    const changed = { ...feeds.find(p => p.kind === 'commit')!, body: [commitment(27)] };
    assert.throws(() => spectator.receive(changed), /signature/);
  } finally { spectator.close(); controllers.forEach(c => c.stop()); }
});

test('a spectator follows racers whose feed packets reach the relay rounds apart', async () => {
  // Each racer publishes to the relay on its own socket, so one racer's packets can arrive several rounds before
  // another's. The spectator once kept only the next round's and dropped the rest, then stalled for good.
  const { RaceSpectator } = await import('../src/network/spectator');
  const { keys, scope, transports, flush } = setup(2);
  const spectator = new RaceSpectator(scope), statuses: string[] = [];
  spectator.onStatus = message => statuses.push(message);
  const feeds: PeerMessage[] = [];
  for (const transport of transports) { const send = transport.broadcast.bind(transport); transport.broadcast = packet => { feeds.push(packet); send(packet); }; }
  const controllers = keys.map((key, slot) => new MultiplayerRaceController({ scope, slot, privateKey: key, pqSeed: fixturePqSeed(slot), input: () => 1, transport: transports[slot] }));
  try {
    controllers.forEach(c => c.start()); flush();
    for (let tick = 0; tick < 48; tick++) { controllers.forEach(c => c.tick(1)); flush(); }
    // Every packet of racer 0, eight rounds of them, before any of racer 1's.
    for (const slot of [0, 1]) for (const packet of feeds.filter(p => p.slot === slot)) spectator.receive(packet);
    assert.equal(spectator.state.tick, 48);
    assert.deepEqual(spectator.state, controllers[0]!.state);
    assert.deepEqual(spectator.exportNativeReplay(), controllers[0]!.exportNativeReplay());
    assert.deepEqual(statuses.filter(status => /Rejected|cannot/.test(status)), []);
  } finally { spectator.close(); controllers.forEach(c => c.stop()); }
});

test('an observer can settle a forced suffix after every racer closes and loses eligibility to send inputs', async () => {
  const { RaceSpectator } = await import('../src/network/spectator');
  const { record, replay: reference, outcome } = stockFixture({ ticks: 6, lateRemoval: true });
  const { keys, transports, flush } = setup(record.participants.length);
  const checkpoint = record.checkpoint!.checkpoint;
  const scope: RaceScope = {
    ...raceContext(record), profileId: record.profile_id, epoch: Number(checkpoint.epoch),
    participants: raceRoster(record), track: record.rules.track,
  };
  const feed: PeerMessage[] = [];
  for (const transport of transports) {
    const send = transport.broadcast.bind(transport);
    transport.broadcast = packet => { feed.push(packet); send(packet); };
  }
  const drivers = keys.map((privateKey, slot) => new MultiplayerRaceController({
    scope, slot, privateKey, pqSeed: fixturePqSeed(slot), input: () => 0, transport: transports[slot],
  }));
  try {
    drivers.forEach(c => c.start()); flush();
    for (const frame of reference.frames) { drivers.forEach((c, slot) => c.tick(frame.controls[slot]!)); flush(); }
    assert.deepEqual(drivers[0]!.checkpoint!.signatures, record.checkpoint!.signatures);
  } finally { drivers.forEach(c => c.stop()); }

  // The observer has only a public recording and the selected ledger record.
  const spectator = new RaceSpectator(scope);
  for (const packet of JSON.parse(JSON.stringify(feed))) spectator.receive(packet);
  spectator.close();
  const signatures = spectator.pqSignaturesFor(checkpoint);
  const replay = replayConsensusFrontier(scope.networkId, record, spectator.exportNativeReplay());
  assert.deepEqual(replay, reference);
  const evidence = collectAcceptedHistory(record, replay, { commitments: [], reveals: [] });
  assert.deepEqual(evidence.transcript.dnf_events, [{ tick: 6, slots: [1] }, { tick: 12, slots: [0] }]);
  const bundle = buildStockProof(record.source_record, replay, evidence, signatures);
  assert.deepEqual(parseRaceProofBundle(bundle, record).outcome, outcome);
  assert.deepEqual(outcome.winner_slots, [0]);
});

test('a spectator rejects a unanimously signed false terminal claim against its own simulation', async () => {
  const { RaceSpectator } = await import('../src/network/spectator');
  const { keys, scope, transports, flush } = setup(2);
  const spectator = new RaceSpectator(scope), feed: PeerMessage[] = [];
  const statuses: string[] = [], certifiedTicks: number[] = [];
  spectator.onStatus = message => statuses.push(message);
  spectator.onCheckpoint = certificate => certifiedTicks.push(certificate.checkpoint.tick);
  const drivers = keys.map((key, slot) => new RacePeerSession(scope, slot, key, fixturePqSeed(slot)));
  const states = drivers.map(() => createRace(0, 2));
  drivers.forEach((driver, slot) => {
    driver.send = packet => { feed.push(packet); transports[slot]!.broadcast(packet); };
    transports[slot]!.onMessage = packet => driver.receive(packet);
    driver.onEvent = event => {
      if (event.type === 'inputs') {
        stepRaceBatch(states[slot]!, Array.from({ length: 6 }, (_, tick) => event.controls.map(row => row[tick]!)));
        // Both authenticated racers lie about completion while signing the
        // correct state and transcript roots. The spectator must still check it.
        driver.checkpoint(stateRoot(scope, states[slot]!), true);
      }
    };
  });
  const drain = () => { flush(); for (const packet of feed.splice(0)) spectator.receive(packet); };
  try {
    drivers.forEach((driver, slot) => driver.anchor(stateRoot(scope, states[slot]!)));
    drain();
    drivers.forEach(driver => driver.commit([1, 1, 1, 1, 1, 1]));
    drain();
    const forged = drivers[0]!.checkpoints[0]!.native;
    assert.equal(forged.checkpoint.tick, 6);
    assert.equal(forged.checkpoint.terminal, true);
    assert.equal(forged.checkpoint.state_root, stateRoot(scope, states[0]!));
    const signed = checkpointSigningFrame(scope.networkId, forged.checkpoint);
    for (const signature of forged.signatures) {
      assert.ok(ed25519.verify(Buffer.from(signature.signature, 'hex'), signed, ed25519.getPublicKey(keys[signature.slot]!), { zip215: false }));
    }
    assert.equal(spectator.state.tick, 0, 'valid signatures cannot replace deterministic completion checking');
    assert.equal(spectator.exportNativeReplay().frames.length, 0);
    assert.deepEqual(certifiedTicks, [0], 'only the joint genesis certificate survives');
    assert.match(statuses.at(-1)!, /cannot advance.*checkpoint/i);
  } finally { spectator.close(); drivers.forEach(driver => driver.close()); }
});

test('drivers and spectators receive a real mid-batch sign impact after checkpoint certification', async () => {
  // On the real roads only signs are hit; trees stand beyond the rails as scenery.
  const { RaceSpectator } = await import('../src/network/spectator');
  const { keys, scope, transports, flush } = setup(2), observer = new RaceSpectator(scope);
  const packets: PeerMessage[] = [], observed: number[] = [], delivered: number[][] = [[], []];
  for (const transport of transports) { const send = transport.broadcast.bind(transport); transport.broadcast = packet => { packets.push(packet); send(packet); }; }
  const controllers = keys.map((key, slot) => new MultiplayerRaceController({ scope, slot, privateKey: key, pqSeed: fixturePqSeed(slot), input: () => 1, transport: transports[slot] }));
  observer.onState = state => observed.push(...environmentContacts(state).filter(e => e.kind === 'sign').map(e => e.tick));
  const reference = createRace(0, 2), sign = environmentAt(0, 0).objects.find(object => object.kind === 'sign')!, expected: number[] = [];
  const drain = () => { flush(); for (const packet of packets.splice(0)) observer.receive(packet); };
  try {
    controllers.forEach((controller, slot) => {
      controller.onDispute = evidence => assert.fail(evidence.reason);
      controller.onState = state => delivered[slot]!.push(...environmentContacts(state).filter(e => e.kind === 'sign').map(e => e.tick));
      controller.start();
    }); drain();
    // Slot 1 starts on the sign's side of the road (+1.8 m) and drives at it, slowly enough (1,200 mm/tick) to hold its
    // line through the real road's bends; slot 0 holds the throttle.
    for (let tick = 0; tick < 240; tick++) {
      const car = reference.cars[1]!, target = car.progress < sign.progress - 60000 ? Math.sign(sign.x) * 1800 : sign.x;
      const predictedX = car.x + car.vx * 4;
      const input = (car.speed < 1200 ? 1 : 0) | 16 | (predictedX > target + 200 ? 4 : predictedX < target - 200 ? 8 : 0);
      stepRace(reference, [1, input]);
      expected.push(...environmentContacts(reference).filter(e => e.kind === 'sign').map(e => e.tick));
      controllers[0]!.tick(1); controllers[1]!.tick(input); drain();
    }
    assert.equal(new Set(expected).size, 1, `one sign impact: ${expected}`);
    assert.ok(expected[0]! % 6 !== 0 && expected[0]! < 228, `collision at tick ${expected[0]} precedes its batch's final tick and later batches`);
    for (const events of [...delivered, observed]) assert.deepEqual([...new Set(events)], [...new Set(expected)]);
    assert.deepEqual(environmentContacts(controllers[0]!.state), [], 'later certified batches clear old effects');
    assert.deepEqual(nativeState(observer.state), nativeState(reference));
    assert.equal(controllers[0]!.checkpoint!.checkpoint.state_root, stateRoot(scope, reference));
  } finally { observer.close(); controllers.forEach(c => c.stop()); }
});

test('a late spectator resumes from a fully signed replay snapshot and follows later inputs', async () => {
  const { RaceSpectator } = await import('../src/network/spectator');
  const { keys, scope, transports, flush } = setup(2);
  const feed: PeerMessage[] = [];
  for (const transport of transports) { const send = transport.broadcast.bind(transport); transport.broadcast = packet => { feed.push(packet); send(packet); }; }
  const controllers = keys.map((key, slot) => new MultiplayerRaceController({ scope, slot, privateKey: key, pqSeed: fixturePqSeed(slot), input: () => 1, transport: transports[slot] }));
  let spectator: InstanceType<typeof RaceSpectator> | undefined;
  try {
    controllers.forEach(c => c.start()); flush();
    for (let tick = 0; tick < 12; tick++) { controllers.forEach(c => c.tick(1)); flush(); }
    const checkpoint = controllers[0]!.checkpoint!, pqSignatures = controllers[0]!.pqSignaturesFor(checkpoint.checkpoint);
    const snapshot = { replay: controllers[0]!.exportNativeReplay(), checkpoint, activeSlots: [0, 1], pqSignatures };
    assert.throws(() => new RaceSpectator(scope, { ...snapshot, pqSignatures: [] }), /ML-DSA-65/);
    assert.throws(() => new RaceSpectator(scope, { ...snapshot, pqSignatures: [...pqSignatures].reverse() }), /ML-DSA-65/);
    spectator = new RaceSpectator(scope, snapshot);
    assert.deepEqual(spectator.pqSignaturesFor(checkpoint.checkpoint), pqSignatures);
    feed.length = 0;
    for (let tick = 0; tick < 12; tick++) { controllers.forEach(c => c.tick(1)); flush(); }
    for (const packet of feed) spectator.receive(packet);
    assert.equal(spectator.state.tick, 24); assert.deepEqual(spectator.state, controllers[0]!.state);
    const current = controllers[0]!.checkpoint!.checkpoint;
    assert.deepEqual(spectator.pqSignaturesFor(current), controllers[0]!.pqSignaturesFor(current));
    assert.deepEqual(spectator.pqSignaturesFor(checkpoint.checkpoint), pqSignatures);
  } finally { spectator?.close(); controllers.forEach(c => c.stop()); }
});


test('1,350 checkpoint snapshots use exactly one 8,100-frame walk and preserve pre-removal state', () => {
  const ticks = Array.from({ length: 1350 }, (_, i) => (i + 1) * 6);
  let frameReads = 0;
  const frames = new Proxy(Array.from({ length: 8100 }, (_, tick) => ({ tick, controls: [0, 0, 0] })), {
    get(target, key, receiver) { if (typeof key === 'string' && /^(0|[1-9][0-9]*)$/.test(key)) frameReads++; return Reflect.get(target, key, receiver); },
  });
  const replay = { track: { kind: 'neon_tokyo' as const, value: null }, player_count: 3, frames, dnf_events: [{ tick: 8100, slots: [1, 2] }] };
  const result = simulateNativeReplayWithCheckpoints(replay, ticks);
  assert.equal(frameReads, 8100);
  assert.deepEqual(result.checkpointStates.map(state => state.tick), ticks);
  assert.ok(result.checkpointStates.every(state => state.cars.every(car => car.dnfTick === null)));
  assert.deepEqual(result.state.cars.map(car => car.dnfTick), [null, 8100, 8100]);
  assert.throws(() => simulateNativeReplayWithCheckpoints(replay, [6, 6]), /ordered, unique/);
});
