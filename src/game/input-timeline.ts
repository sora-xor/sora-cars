import { CONTROL } from './rules';

/** The player's keys, timed against the fixed ticks of a local race.
 *
 * A race steps in 30 Hz ticks and records one set of control bits per tick, but the browser draws at whatever rate
 * the machine manages and runs every tick that is due in one go. Reading the keys as they are when a frame runs gives
 * every tick in that frame the same keys: at 15 fps a tap between two frames never reaches the car, and a press is
 * stretched or cut to whole frames, so the same tap turns the car twice as far one time as the next. The timeline
 * instead keeps each change of the held keys with its event time, and each tick takes the keys of its own time:
 *
 * - a tick takes the keys held at its middle moment, so a press is raced for its length to the nearest tick. The race
 *   runs up to the tick that holds the present (so the picture can show the present), and that tick takes the keys
 *   held now, when the frame runs (as the old loop read them): a press is always in the very next frame's ticks and
 *   picture;
 * - a press that no tick took (a tap between two ticks' middles) is owed one tick, raced next: a tap is never lost,
 *   and two taps of a key are two ticks;
 * - taps are raced in the order pressed, one steering way per tick: a tap one way and then the other are raced one
 *   after the other, not both at once (straight), and a steering key pressed after a tap waits for it; both ways
 *   pressed together are raced together. A tap the other way made while a steering key was held is raced with it
 *   (both keys down, straight), or not at all if that key has been let go (even if pressed again) by then;
 * - changes from before the race last started or stood still (rebase) count only for the keys they leave held (never
 *   as taps). Changes a busy page hands over late count from then, as taps if they are over, still in the order made;
 * - time the race skips (a stall longer than MAX_FRAME_SECONDS) has no length: presses in it count as taps.
 *
 * Every tick but the one that holds the present is a function of the key events alone; that one samples the keys when
 * the frame runs. So a press is raced for its length on average at any frame rate (from two ticks long within a tenth of a
 * tick; a press just over a tick can average up to a third of a tick long at some frame timings, as one that falls
 * between two samples is owed a tick), nearly always to the tick below or above it (always at 30 and 60 fps; frame
 * rates that do not divide into 30 Hz give a tick more or less a few times in a hundred, and at 24 fps up to four in
 * ten presses of whole ticks; a frame's callback running late by a varying few milliseconds adds a few in a hundred
 * at 30 and 60 fps). Sampling the newest tick at the frame's own time instead would be exact at 30 and 60 fps, but a
 * press made between that time and the callback would wait a frame (4 ms on average at 60 fps); sampling every tick
 * at its start would make every frame rate exactly alike, but costs half a tick (17 ms) on average.
 * Times are milliseconds on the page clock (event timeStamp, requestAnimationFrame time). Pure: no DOM, no race. */
const STEER = CONTROL.left | CONTROL.right;
const TICK_MS = 1000 / 30;
export class InputTimeline {
  /** Held bits after the newest change. */
  #held = 0;
  /** Changes not yet taken by a tick: when they count and the held bits after them. */
  readonly #changes: { time: number; bits: number; quiet?: boolean }[] = [];
  /** Held bits as of the last tick's moment, and that moment: a change handed over later counts from then. */
  #base = 0;
  #read = 0;
  /** The last rebase: changes from before it count only for the keys they leave held. */
  #floor = -Infinity;
  /** Where the next tick's stretch of time starts: the previous tick's end. */
  #start = 0;
  /** Held keys some tick has already taken (a key let go before that was a tap). */
  #taken = 0;
  /** Changes taken so far, counted: the order of presses (changes handed over late can share a time). */
  #order = 0;
  /** Which change last pressed each key, and the other steering way if that has been held ever since. */
  readonly #pressed = new Array<number>(6).fill(0);
  readonly #opposed = new Array<number>(6).fill(0);
  /** Taps owed a tick each, in the order pressed: the key, which change pressed it, and the other steering way if that
   * was held from its press to its release. */
  readonly #taps: { bit: number; order: number; against: number }[] = [];

  /** The control bits held now. */
  get held(): number { return this.#held; }

  /** The held bits became `bits` at `time`. Changes keep their order: one stamped before an earlier change, or before
   * the moment the last tick took, counts from then instead. */
  set(bits: number, time: number): void {
    if (bits === this.#held) return;
    const down = bits & ~this.#held;
    this.#held = bits;
    const early = Number.isFinite(time) && time < this.#floor;
    if (early && !this.#changes.length) {
      // From before the race started or stood still: as if it had been held then.
      this.#base = bits; this.#taken |= down;
      return;
    }
    // After changes still waiting, a change from before the rebase counts from then, but only for what it leaves held.
    const after = this.#changes.length ? this.#changes[this.#changes.length - 1]!.time : this.#read;
    this.#changes.push({ time: Number.isFinite(time) ? Math.max(time, after) : after, bits, ...early ? { quiet: true } : {} });
  }

  /** Start the ticks afresh at `time` (the start signal, the race standing still or resuming): taps and releases up
   * to `time` are forgotten, keys down then count as held, and later changes stay for the ticks. */
  rebase(time: number): void {
    let state = this.#base, used = 0;
    for (; used < this.#changes.length && this.#changes[used]!.time <= time; used++) state = this.#changes[used]!.bits;
    this.#changes.splice(0, used);
    this.#base = this.#taken = state;
    this.#taps.length = 0; this.#pressed.fill(++this.#order); this.#opposed.fill(0);
    this.#read = this.#start = this.#floor = time;
  }

  /** The control bits for the next tick, which runs from the previous tick's end to `end`, with the clock at `now`. */
  tick(end: number, now: number): number {
    const start = this.#start;
    this.#start = end;
    // The tick's middle (after a stall the race skipped, the middle of the tick-length it did race), or now for the
    // tick that holds the present (one ending right now included).
    const moment = end > now - 1e-6 ? now : Math.max(start, end - TICK_MS) + TICK_MS / 2;
    let state = this.#base, used = 0;
    for (; used < this.#changes.length && this.#changes[used]!.time <= moment; used++) {
      const { bits, quiet } = this.#changes[used]!, down = bits & ~state, up = state & ~bits, order = ++this.#order;
      for (let index = 0; index < this.#pressed.length; index++) {
        const bit = 1 << index;
        // Against the other steering way if that is held before and after this press.
        if (down & bit) { this.#pressed[index] = order; this.#opposed[index] = bit & STEER && !quiet ? state & bits & STEER & ~bit : 0; }
        // Let go before any tick took it: a tap, in press order (not one from before the rebase).
        if (up & bit && !(this.#taken & bit) && !quiet) {
          const tap = { bit, order: this.#pressed[index]!, against: this.#opposed[index]! };
          let at = this.#taps.length;
          while (at > 0 && this.#taps[at - 1]!.order > tap.order) at--;
          this.#taps.splice(at, 0, tap);
        }
      }
      // A press made while a steering key was held is no longer one made against it once that key is let go (a tap let
      // go in the same change was made against it all the while).
      if (up & STEER) for (let index = 0; index < this.#opposed.length; index++) this.#opposed[index]! &= ~up;
      if (quiet) this.#taken |= down; else this.#taken &= ~down;
      state = bits;
    }
    this.#changes.splice(0, used);
    this.#base = state; this.#read = Math.max(this.#read, moment);
    // Owed taps in order: each adds its key for this tick. A tap made against a steering key that has since been let
    // go (or let go and pressed again) is dropped. A second tap of a key, or a tap the other way after one this tick
    // (unless both were pressed together), waits for the next tick, and so do later taps of its kind. A steering key
    // held now but pressed after a raced tap waits a tick; a key pressed again after its tap races the tap first and
    // its own press from the next tick.
    let tapped = 0, held = 0, again = 0, waiting = 0, chord = 0;
    for (let at = 0; at < this.#taps.length;) {
      const { bit, order, against } = this.#taps[at]!, kind = bit & STEER ? STEER : bit;
      if (against && (!(state & against) || this.#pressed[31 - Math.clz32(against)]! > order)) { this.#taps.splice(at, 1); continue; }
      if (waiting & kind || tapped & bit || bit & STEER && tapped & STEER && order !== chord) { waiting |= kind; at++; continue; }
      if (bit & STEER) chord = order;
      const other = bit & STEER ? STEER & ~bit & state : 0;
      if (other && this.#pressed[31 - Math.clz32(other)]! > order) held |= other;
      if (state & bit) again |= bit;
      tapped |= bit; this.#taps.splice(at, 1);
    }
    // The taps, and the held keys but those held back for them.
    const bits = state & ~held | tapped;
    this.#taken |= bits & state & ~again;
    return bits;
  }
}
