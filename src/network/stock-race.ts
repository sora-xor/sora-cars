import { sha3_384 } from '@noble/hashes/sha3';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import type { StockRace } from 'virtual:sora-cars-stock-entry';
import { createRace, raceFinished, stepRace, type RaceState } from '../game/engine';
import { raceResultPlaces } from '../game/presentation';

const utf8 = new TextEncoder();
const digest = (...fields: unknown[]) => sha3_384(utf8.encode(JSON.stringify(fields)));
const signature = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{6618}$/u.test(value);
const hex = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{96}$/u.test(value);
const words = (value: unknown): value is number[] => Array.isArray(value) && value.length === 6
  && value.every(n => Number.isInteger(n) && n >= 0 && n < 64);

function requireRace(valid: unknown): asserts valid {
  if (!valid) throw new Error('Invalid Stock peer message, replay or signature.');
}

export function raceScope(race: StockRace): string {
  return bytesToHex(digest('sora-cars/scp1/peer/v1', race.network, race.sessionId, race.manifestHash, race.rosterHash));
}

export function winners(state: RaceState): number[] {
  const places = raceResultPlaces(state);
  return state.cars.filter(car => places.get(car.slot) === 1).map(car => car.slot);
}

/** Independently replay the entire cooperative history before relaying.
 * A zero-based certificate cannot represent previous forced or DNF history. */
export function replayRace(track: number, count: number, replay: Uint8Array) {
  requireRace(Number.isInteger(count) && count >= 2 && count <= 8 && replay.length > 0
    && replay.length <= 8100 * count && replay.length % (count * 6) === 0);
  const state = createRace(track, count);
  for (let offset = 0; offset < replay.length; offset += count) {
    requireRace(!raceFinished(state));
    stepRace(state, Array.from(replay.subarray(offset, offset + count)));
  }
  requireRace(raceFinished(state));
  return { state, winners: winners(state) };
}

/** Every peer commits before anyone reveals. The signed, salted commitment
 * includes the complete preceding history through a rolling SHA3-384 chain.
 * Each engine contributes exactly six controls per active batch, in slot order.
 * A disconnect cannot manufacture controls, remove a driver or choose a winner. */
export class StockRun {
  readonly state: RaceState;
  readonly scope: string;
  readonly #keys: Uint8Array[];
  readonly #history: number[] = [];
  readonly #commits = new Map<number, string>();
  readonly #reveals = new Map<number, number[]>();
  readonly #signatures = new Map<number, Uint8Array>();
  readonly #ahead = new Map<number, string>();
  #chain: string;
  #pending: { salt:string; inputs:number[] } | null = null;
  #terminal: Uint8Array | null = null;
  readonly #slot: number;
  readonly #sign: (hash:Uint8Array) => Uint8Array;
  readonly #broadcast: (packet:string) => void;
  readonly #finish: (bytes:Uint8Array, state: RaceState) => Uint8Array;

  constructor(race: StockRace, slot: number, sign: (hash:Uint8Array) => Uint8Array, broadcast: (packet:string) => void,
    finish: (bytes:Uint8Array, state: RaceState) => Uint8Array) {
    this.#keys = race.players.map(player => hexToBytes(player.inputKeyHex));
    requireRace(this.#keys[slot]?.length === 1952);
    this.#slot = slot;
    this.#sign = sign;
    this.#broadcast = broadcast;
    this.#finish = finish;
    this.state = createRace(race.track, race.players.length);
    this.scope = raceScope(race);
    this.#chain = this.scope;
  }

  get canPlay(): boolean { return !this.#terminal && !this.#commits.has(this.#slot); }
  get terminal(): Uint8Array | null { return this.#terminal?.slice() ?? null; }
  get replay(): Uint8Array { return Uint8Array.from(this.#history); }
  get signatures(): Uint8Array[] | null {
    if (!this.#terminal || this.#signatures.size !== this.#keys.length) return null;
    return this.#keys.map((_, index) => this.#signatures.get(index)!.slice());
  }

  #message(slot: number, commitment: string) {
    return digest('sora-cars/scp1/commit/v1', this.#chain, this.state.tick, slot, commitment);
  }

  play(controls: readonly number[]): void {
    requireRace(this.canPlay && words(controls));
    const inputs = [...controls];
    const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
    const commitment = bytesToHex(digest('sora-cars/scp1/controls/v1', salt, inputs));
    const signed = this.#sign(this.#message(this.#slot, commitment));
    this.#pending = { salt, inputs };
    this.#commits.set(this.#slot, commitment);
    this.#broadcast(JSON.stringify(['commit', this.state.tick, commitment, bytesToHex(signed)]));
    this.#advance();
  }

  receive(slot: number, text: string): void {
    requireRace(slot !== this.#slot && this.#keys[slot] && typeof text === 'string' && text.length < 7168);
    const packet: unknown = JSON.parse(text);
    requireRace(Array.isArray(packet));
    // Ordered channels maintain order per sender, across peers a driver
    // may already have received every reveal while we await the last one.
    if (packet[1] === this.state.tick + 6 && !this.#terminal) {
      requireRace(this.#reveals.has(slot) && !this.#ahead.has(slot) && (packet[0] === 'commit' || packet[0] === 'terminal'));
      this.#ahead.set(slot, text);
      return;
    }
    requireRace(packet[1] === this.state.tick);
    const [kind, , value, auth] = packet;
    if (kind === 'terminal') {
      requireRace(packet.length === 3 && signature(value));
      this.#accept(slot, hexToBytes(value));
      return;
    }
    requireRace(!this.#terminal && packet.length === 4);
    if (kind === 'commit') {
      requireRace(hex(value) && signature(auth) && !this.#commits.has(slot)
        && ml_dsa65.verify(hexToBytes(auth), this.#message(slot, value), this.#keys[slot]!));
      this.#commits.set(slot, value);
    } else {
      // Other peers' reveals can arrive before their respective commitments
      // over different links. Accept only an opening from its own signed slot.
      requireRace(kind === 'reveal' && words(value) && typeof auth === 'string' && /^[0-9a-f]{64}$/u.test(auth)
        && !this.#reveals.has(slot) && this.#commits.get(slot) === bytesToHex(digest('sora-cars/scp1/controls/v1', auth, value)));
      this.#reveals.set(slot, value);
    }
    this.#advance();
  }

  #advance(): void {
    if (this.#commits.size !== this.#keys.length) return;
    if (this.#pending) {
      const { salt, inputs } = this.#pending;
      this.#pending = null;
      this.#reveals.set(this.#slot, inputs);
      this.#broadcast(JSON.stringify(['reveal', this.state.tick, inputs, salt]));
    }
    if (this.#reveals.size !== this.#keys.length) return;
    const batch = this.#keys.map((_, i) => this.#reveals.get(i)!);
    this.#chain = bytesToHex(digest('sora-cars/scp1/history/v1', this.#chain, batch));
    for (let frame = 0; frame < 6; frame++) {
      const inputs = batch.map(slot => slot[frame]!);
      this.#history.push(...inputs);
      stepRace(this.state, inputs);
    }
    this.#commits.clear();
    this.#reveals.clear();
    if (raceFinished(this.state)) this.#terminal = this.#finish(this.replay, this.state).slice();
    const ahead = [...this.#ahead];
    this.#ahead.clear();
    for (const [slot, text] of ahead) this.receive(slot, text);
  }

  #accept(slot: number, bytes: Uint8Array): void {
    requireRace(this.#terminal && !this.#signatures.has(slot) && bytes.length === 3309
      && ml_dsa65.verify(bytes, this.#terminal, this.#keys[slot]!));
    this.#signatures.set(slot, bytes.slice());
  }

  approve(bytes: Uint8Array): void {
    this.#accept(this.#slot, bytes);
    this.#broadcast(JSON.stringify(['terminal', this.state.tick, bytesToHex(bytes)]));
  }
}
