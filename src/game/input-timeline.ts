import { CONTROL } from './rules';

/** The player's keys, timed against the fixed ticks of a local race.
 *
 * A race steps in 30 Hz ticks and records one set of control bits per tick, but the browser draws at whatever rate
 * the machine manages and runs every tick that is due in one go. Reading the keys as they are when a frame runs gives
 * every tick in that frame the same keys: at 15 fps a tap between two frames never reaches the car, and a press is
 * stretched or cut to whole frames, so the same tap turns the car twice as far one time as the next. The timeline
 * instead keeps each change of the held keys with its event time, and gives each press as many ticks as it lasted:
 *
 * - a press is raced from the tick that holds it, or the next one when it came in the tick's second half or that tick
 *   had already been simulated (the race runs up to the tick that holds the present moment, so the picture can show
 *   the present, and such a tick counts the keys down at that moment as held to its end);
 * - it stays on while the key is down, with no gaps, and after the release it is raced for as many ticks as it was
 *   held (by its events' times, even when a busy page handles them late), to the nearest tick and at least one: a tap
 *   is never lost, two taps are two ticks, and the same press turns the car as far at 10 fps as at 60 fps, give or
 *   take the one tick that was raced while the key was still down (its release was not known yet);
 * - one steering way per tick, in the order pressed: a tap one way and then the other inside one tick are raced one
 *   after the other, not both at once (straight); a tap the other way while one steering key stays down still reaches
 *   the race (both keys down is straight, as when holding both);
 * - time the race skips (a stall longer than MAX_FRAME_SECONDS) has no length: presses in it count as taps.
 *
 * Times are milliseconds on the page clock (event timeStamp, requestAnimationFrame time). Pure: no DOM, no race. */
/** Bit positions of the steering keys. */
const LEFT = 31 - Math.clz32(CONTROL.left), RIGHT = 31 - Math.clz32(CONTROL.right);
const BITS = 6, TICK_MS = 1000 / 30;
export class InputTimeline {
  /** Held bits after the newest change. */
  #held = 0;
  /** Changes since the last tick took its keys: when they count, the held bits after them, and the event's own time
   * (earlier than `time` only for an event handled after the ticks had read past it). */
  readonly #changes: { time: number; bits: number; stamp: number }[] = [];
  /** Held bits as of the time the last tick read up to, and that time. */
  #base = 0;
  #read = 0;
  /** Where the next tick's stretch of time starts: the previous tick's end. */
  #start = 0;
  /** Per control bit: when its current press began, the ticks raced for it so far, and the ticks still owed to
   * presses already released. */
  readonly #pressed = new Array<number>(BITS).fill(0);
  readonly #raced = new Array<number>(BITS).fill(0);
  readonly #owed = new Array<number>(BITS).fill(0);

  /** The control bits held now. */
  get held(): number { return this.#held; }

  /** The held bits became `bits` at `time`. Changes keep their order: one stamped before an earlier change, or
   * before what the last tick already read, counts from then instead (it is never lost, only late, and a press's
   * length is still taken from its events' own times). */
  set(bits: number, time: number): void {
    if (bits === this.#held) return;
    const after = this.#changes.length ? this.#changes[this.#changes.length - 1]!.time : this.#read;
    const at = Number.isFinite(time) ? Math.max(time, after) : after;
    this.#changes.push({ time: at, bits, stamp: Number.isFinite(time) ? Math.min(time, at) : at });
    this.#held = bits;
  }

  /** Start the ticks afresh at `time` (the start signal, the race standing still or resuming): taps and releases up
   * to `time` are forgotten, keys down then count as pressed at `time`, and later changes stay for the ticks. */
  rebase(time: number): void {
    let state = this.#base, taken = 0;
    for (; taken < this.#changes.length && this.#changes[taken]!.time <= time; taken++) state = this.#changes[taken]!.bits;
    this.#changes.splice(0, taken);
    this.#base = state;
    this.#read = this.#start = time;
    this.#pressed.fill(time); this.#raced.fill(0); this.#owed.fill(0);
  }

  /** The control bits for the next tick, which runs from the previous tick's end to `end`, with the clock at `now`. */
  tick(end: number, now: number): number {
    const start = this.#start, past = end <= now + 1e-6, horizon = past ? end : now;
    this.#start = end;
    // A stretch longer than a tick: the race skipped all but its last tick of time. Keys held through it count from
    // there, and changes in the skipped part have no length.
    const skip = end - start > TICK_MS * 1.5 ? end - TICK_MS : -Infinity;
    for (let bit = 0; bit < BITS; bit++) if (this.#base & 1 << bit && this.#pressed[bit]! < skip) { this.#pressed[bit] = skip; this.#raced[bit] = 0; }
    // Changes up to the tick's end belong to it; when the tick runs past now, every change received so far does.
    // A key pressed in the second half of a tick already past starts with the next tick.
    let state = this.#base, taken = 0, late = 0;
    for (; taken < this.#changes.length; taken++) {
      const change = this.#changes[taken]!;
      if (past && change.time > end) break;
      const down = change.bits & ~state, up = state & ~change.bits;
      const time = Math.min(Math.max(change.time, skip), horizon), stamp = Math.min(Math.max(change.stamp, skip), time);
      for (let bit = 0; bit < BITS; bit++) {
        const mask = 1 << bit;
        if (down & mask) { this.#pressed[bit] = stamp; this.#raced[bit] = 0; }
        if (up & mask) this.#owed[bit] = Math.max(0, this.#owed[bit]!) + Math.max(0, Math.max(1, Math.round((stamp - this.#pressed[bit]!) / TICK_MS)) - this.#raced[bit]!);
      }
      state = change.bits;
      if (past && time - start > (end - start) / 2) late |= down; else late &= ~down;
    }
    this.#changes.splice(0, taken);
    this.#base = state; this.#read = Math.max(this.#read, horizon);
    const held = state & ~late;
    let bits = 0;
    for (let bit = 0; bit < BITS; bit++) if (held & 1 << bit || this.#owed[bit]! > 0 && !(late & 1 << bit)) bits |= 1 << bit;
    // Both steering ways in one tick from presses one after the other: the earlier first, the later waits a tick.
    // Both held, or a tap the other way while one is held, is both (straight), as the keys were.
    if (bits & 1 << LEFT && bits & 1 << RIGHT) {
      const heldLeft = held & 1 << LEFT, heldRight = held & 1 << RIGHT;
      const leftFirst = this.#pressed[LEFT]! <= this.#pressed[RIGHT]!;
      if (!heldLeft && !heldRight) bits &= ~(1 << (leftFirst ? RIGHT : LEFT));
      else if (heldLeft && !heldRight && !leftFirst) bits &= ~(1 << LEFT);
      else if (heldRight && !heldLeft && leftFirst) bits &= ~(1 << RIGHT);
    }
    for (let bit = 0; bit < BITS; bit++) {
      if (!(bits & 1 << bit)) continue;
      this.#raced[bit]!++;
      if (!(state & 1 << bit)) this.#owed[bit]!--;
    }
    return bits;
  }
}
