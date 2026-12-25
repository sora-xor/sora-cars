import { CONTROL } from './rules';
import { BUTTON_MASK } from './drive/controls';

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
 *   held when the frame runs (as the old loop read them), up to the tick's end: a press is always in the very next
 *   frame's ticks and picture;
 * - a press that no tick took (a tap between two ticks' middles) is owed one tick, raced next: a tap is never lost,
 *   and two taps of a key are two ticks;
 * - taps are raced in the order pressed, one steering way per tick: a tap one way and then the other are raced one
 *   after the other, not both at once (straight), and a steering key pressed after a tap waits for it; both ways
 *   pressed together are raced together. A tap the other way made while a steering key was held is raced with it
 *   (both keys down, straight), or not at all if that key has been let go (even if pressed again) by then;
 * - changes a busy page hands over late count from then, as taps if they are over, still in the order made; but one
 *   made before the race last started or stood still (rebase) counts only for the keys it leaves held: a key it presses
 *   is held from the rebase on (raced once if let go after the first tick since then, which would have raced it), and
 *   a key it lets go of was let go before anything pressed since (the keys come in as one set of bits, so a key
 *   pressed since then on another control is let go of as usual);
 * - time the race skips (a stall longer than MAX_FRAME_SECONDS) has no length: presses in it count as taps.
 *
 * Every tick but the one that holds the present is a function of the key events alone; that one samples the keys when
 * the frame runs, or at its end if that is earlier. So a press is raced for its length on average at any frame rate
 * (from two ticks long within a tenth of a tick; a press just over a tick can average up to a third of a tick long at
 * some frame timings, as one that falls between two samples is owed a tick), nearly always to the tick below or above
 * it (always at 30 and 60 fps; frame rates that do not divide into 30 Hz give a tick more or less a few times in a
 * hundred, and at 24 fps up to four in ten presses of whole ticks; a frame's callback running late by a varying few
 * milliseconds adds one or two in a hundred at 30 and 60 fps). Sampling the newest tick at the frame's own time instead
 * would be exact at 30 and 60 fps, but a press made between that time and the callback would wait a frame (3-4 ms on
 * average at 30 and 60 fps); sampling every tick at its start would make every frame rate exactly alike, but costs half
 * a tick (17 ms) on average.
 * Times are milliseconds on the page clock (event timeStamp, requestAnimationFrame time). Pure: no DOM, no race. */
const STEER = CONTROL.left | CONTROL.right;
const TICK_MS = 1000 / 30;
export class InputTimeline {
  /** Held bits after the newest change. */
  #held = 0;
  /** Changes not yet taken by a tick: when they count, when they were made (the event's own time) and the held bits
   * after them. */
  readonly #changes: { time: number; stamp: number; bits: number }[] = [];
  /** Held bits as of the last tick's moment, and that moment: a change handed over later counts from then. */
  #base = 0;
  #read = 0;
  /** The last rebase: changes made before it count only for the keys they leave held. */
  #floor = -Infinity;
  /** When the first tick since the last rebase took the keys (Infinity until one has). */
  #first = Infinity;
  /** Where the next tick's stretch of time starts: the previous tick's end. */
  #start = 0;
  /** Held keys some tick has already taken (a key let go before that was a tap). */
  #taken = 0;
  /** Changes taken so far, counted: the order of presses (changes handed over late can share a time). */
  #order = 0;
  /** The count at the last rebase: keys held since then count as pressed by it. */
  #rebased = 0;
  /** Which change last pressed each key, and the other steering way if that has been held ever since. */
  readonly #pressed = new Array<number>(6).fill(0);
  readonly #opposed = new Array<number>(6).fill(0);
  /** Taps owed a tick each, in the order pressed: the key, which change pressed it, and the other steering way if that
   * was held from its press to its release. */
  readonly #taps: { bit: number; order: number; against: number; strength: number }[] = [];

  /** The control bits held now. */
  get held(): number { return this.#held; }

  /** The held bits became `bits` at `time`. Changes keep their order: one stamped before an earlier change, or before
   * the moment the last tick took, counts from then instead; one made before the last rebase (even one waiting since
   * before that rebase) counts only for what it leaves held. */
  set(bits: number, time: number): void {
    if (bits === this.#held) return;
    this.#held = bits;
    const after = this.#changes.length ? this.#changes[this.#changes.length - 1]!.time : this.#read;
    const at = Number.isFinite(time) ? Math.max(time, after) : after;
    this.#changes.push({ time: at, stamp: Number.isFinite(time) ? time : at, bits });
  }

  /** Start the ticks afresh at `time` (the start signal, the race standing still or resuming): taps and releases up
   * to `time` are forgotten, keys down then count as held, and later changes stay for the ticks. */
  rebase(time: number): void {
    let state = this.#base, used = 0;
    for (; used < this.#changes.length && this.#changes[used]!.time <= time; used++) state = this.#changes[used]!.bits;
    this.#changes.splice(0, used);
    this.#base = state; this.#taken = state & BUTTON_MASK;
    this.#taps.length = 0; this.#pressed.fill(this.#rebased = ++this.#order); this.#opposed.fill(0);
    this.#read = this.#start = this.#floor = time; this.#first = Infinity;
  }

  /** The control bits for the next tick, which runs from the previous tick's end to `end`, in a frame whose time is
   * `now` and whose callback runs at `sampled` (by default `now`). */
  tick(end: number, now: number, sampled = now): number {
    const start = this.#start;
    this.#start = end;
    // The tick's middle (after a stall the race skipped, the middle of the tick-length it did race); for the tick that
    // holds the frame's time (one ending right at it included), when the frame runs, but never after the tick's end.
    const moment = end > now - 1e-6 ? Math.min(sampled, end) : Math.max(start, end - TICK_MS) + TICK_MS / 2;
    if (this.#first === Infinity) this.#first = moment;
    let state = this.#base, used = 0, fullStroke = false;
    for (; used < this.#changes.length && this.#changes[used]!.time <= moment; used++) {
      const { bits, stamp } = this.#changes[used]!, order = ++this.#order;
      // Changes of stick depth update the sample without making another key press.
      const down = bits & ~state & BUTTON_MASK, up = state & ~bits & BUTTON_MASK;
      const quiet = stamp < this.#floor;
      // A key tap (or full stick deflection) over partial steering in the
      // same direction gets full strength this tick only, while still held.
      if (quiet || (down | up) & STEER) fullStroke = false;
      else if (state > BUTTON_MASK && bits <= BUTTON_MASK) fullStroke = true;
      // A change made before the rebase, handed over late, only says what has been held since then: its presses count
      // as held from the rebase on (no tick has taken them yet), and the keys held since then that it lets go of were
      // let go before any change since (no tap, and nothing pressed since was pressed against them). A key pressed
      // since the rebase (on another control: the keys come in as one set of bits) it lets go of as any change does.
      let early = 0;
      if (quiet) for (let index = 0; index < this.#pressed.length; index++) {
        if (down & 1 << index || up & 1 << index && this.#pressed[index]! <= this.#rebased) early |= 1 << index;
      }
      for (let index = 0; index < this.#pressed.length; index++) {
        const bit = 1 << index;
        // Against the other steering way if that is held before and after this press.
        if (down & bit) {
          this.#pressed[index] = early & bit ? this.#rebased : order;
          this.#opposed[index] = bit & STEER && !(early & bit) ? state & bits & STEER & ~bit : 0;
        }
        // Let go before any tick took it: a tap, in press order. A key held since the rebase that no tick took (its
        // press was handed over late) only if let go after the first tick since then took the keys, as that tick would
        // have raced it had the press come on time.
        if (up & bit && !(this.#taken & bit) && !(early & bit) && (this.#pressed[index]! > this.#rebased || stamp > this.#first)) {
          const tap = { bit, order: this.#pressed[index]!, against: this.#opposed[index]!, strength: state & ~BUTTON_MASK };
          let at = this.#taps.length;
          while (at > 0 && this.#taps[at - 1]!.order > tap.order) at--;
          this.#taps.splice(at, 0, tap);
        }
      }
      if (up & early & STEER) for (const tap of this.#taps) tap.against &= ~(up & early);
      // A press made while a steering key was held is no longer one made against it once that key is let go (a tap let
      // go in the same change was made against it all the while).
      if (up & STEER) for (let index = 0; index < this.#opposed.length; index++) this.#opposed[index]! &= ~up;
      this.#taken &= ~down;
      state = bits;
    }
    this.#changes.splice(0, used);
    this.#base = state; this.#read = Math.max(this.#read, moment);
    // Owed taps in order: each adds its key for this tick. A tap made against a steering key that has since been let
    // go (or let go and pressed again) is dropped. A second tap of a key, or a tap the other way after one this tick
    // (unless both were pressed together), waits for the next tick, and so do later taps of its kind. A steering key
    // held now but pressed after a raced tap waits a tick; a key pressed again after its tap races the tap first and
    // its own press from the next tick.
    let tapped = 0, held = 0, again = 0, waiting = 0, chord = 0, tapStrength = 0;
    for (let at = 0; at < this.#taps.length;) {
      const { bit, order, against, strength } = this.#taps[at]!, kind = bit & STEER ? STEER : bit;
      if (against && (!(state & against) || this.#pressed[31 - Math.clz32(against)]! > order)) { this.#taps.splice(at, 1); continue; }
      if (waiting & kind || tapped & bit || bit & STEER && tapped & STEER && order !== chord) { waiting |= kind; at++; continue; }
      if (bit & STEER) { chord = order; tapStrength = strength; }
      const other = bit & STEER ? STEER & ~bit & state : 0;
      if (other && this.#pressed[31 - Math.clz32(other)]! > order) held |= other;
      if (state & bit) again |= bit;
      tapped |= bit; this.#taps.splice(at, 1);
    }
    // The taps, and the held keys but those held back for them.
    const bits = state & BUTTON_MASK & ~held | tapped;
    this.#taken |= bits & state & ~again;
    // A queued tap keeps its last stick sample even if another press is held
    // when its turn comes. Both directions together mean straight.
    const direction = bits & STEER;
    if (!direction || direction === STEER) return bits;
    if (tapped & STEER) return bits | tapStrength;
    return fullStroke ? bits : bits | (state & ~BUTTON_MASK);
  }
}
