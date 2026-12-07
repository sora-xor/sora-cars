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
 *   is never lost, and the same press turns the car as far at 10 fps as at 60 fps;
 * - a reversal inside one tick (one steering key let go and the other pressed) steers the new way rather than
 *   cancelling to straight; a tap the other way while one steering key stays down still reaches the race.
 *
 * Times are milliseconds on the page clock (event timeStamp, requestAnimationFrame time). Pure: no DOM, no race. */
const STEER = CONTROL.left | CONTROL.right;
const BITS = 6, TICK_MS = 1000 / 30;
export class InputTimeline {
  /** Held bits after the newest change. */
  #held = 0;
  /** Changes since the last tick took its keys: when they count, the held bits after them, and the event's own time
   * (later than `time` only for an event handled after the ticks had read past it). */
  readonly #changes: { time: number; bits: number; stamp: number }[] = [];
  /** Held bits as of the time the last tick read up to, and that time. */
  #base = 0;
  #read = 0;
  /** Where the next tick's stretch of time starts: the previous tick's end. */
  #start = 0;
  /** Per control bit: when its current press began, the ticks raced for it so far, and the ticks it is still owed
   * after its release. */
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

  /** Start the ticks afresh at `time` (the start signal, or the race resuming): taps and releases before it are
   * forgotten, and keys still down count as pressed at `time`. */
  rebase(time: number): void {
    this.#changes.length = 0;
    this.#base = this.#held;
    this.#read = this.#start = time;
    this.#pressed.fill(time); this.#raced.fill(0); this.#owed.fill(0);
  }

  /** The control bits for the next tick, which runs from the previous tick's end to `end`, with the clock at `now`. */
  tick(end: number, now: number): number {
    const start = this.#start, past = end <= now + 1e-6, horizon = past ? end : now;
    this.#start = end;
    // Changes up to the tick's end belong to it; when the tick runs past now, every change received so far does.
    // A key pressed in the second half of a tick already past starts with the next tick.
    let state = this.#base, taken = 0, pressed = 0, late = 0;
    for (; taken < this.#changes.length; taken++) {
      const change = this.#changes[taken]!;
      if (past && change.time > end) break;
      const down = change.bits & ~state, up = state & ~change.bits, time = Math.min(change.time, horizon);
      for (let bit = 0; bit < BITS; bit++) {
        const mask = 1 << bit;
        if (down & mask) { this.#pressed[bit] = Math.min(change.stamp, time); this.#raced[bit] = 0; this.#owed[bit] = 0; }
        if (up & mask) this.#owed[bit] = Math.max(1, Math.round((Math.min(change.stamp, time) - this.#pressed[bit]!) / TICK_MS)) - this.#raced[bit]!;
      }
      pressed |= down; state = change.bits;
      if (past && time - start > (end - start) / 2) late |= down; else late &= ~down;
    }
    this.#changes.splice(0, taken);
    this.#base = state; this.#read = Math.max(this.#read, horizon);
    let bits = 0;
    for (let bit = 0; bit < BITS; bit++) if (state & ~late & 1 << bit || this.#owed[bit]! > 0) bits |= 1 << bit;
    // Both ways in one tick, the other way pressed in it and the first let go: a reversal, the new way wins.
    const still = state & STEER;
    if ((bits & STEER) === STEER && still !== STEER && pressed & still) {
      bits = bits & ~STEER | still;
      for (let bit = 0; bit < BITS; bit++) if (STEER & ~still & 1 << bit) this.#owed[bit] = 0;
    }
    for (let bit = 0; bit < BITS; bit++) {
      if (!(bits & 1 << bit)) continue;
      this.#raced[bit]!++;
      if (!(state & 1 << bit)) this.#owed[bit]!--;
    }
    return bits;
  }
}
