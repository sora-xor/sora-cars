import { DriveStatus, type DriveRace } from './race';

/** Controller rumble: the low-frequency (strong) and high-frequency (weak) motors, 0–1 each, and how long a pulse lasts. */
export interface Rumble { readonly strong: number; readonly weak: number; readonly ms: number }
export const SILENT: Rumble = { strong: 0, weak: 0, ms: 0 };
/** Tyre slip angle (rad) past which the hands feel the tyres at their limit: 99% of the tyre's peak force, which it
 * reaches at about 0.19 rad (race.ts `sin(1.4·atan(11α))`); ordinary hard cornering stays below it. */
export const SLIP_FELT = 0.16;

/** What the player's car tells their hands this tick, read from the race's own feedback after the step: a hit (a thump
 * scaled by its delta-v), a wreck, grinding along a rail, the front tyres washing out or the tail letting go when the
 * player did not ask for a drift, the verge, a boost. Presentation only, never fed back into the simulation. */
export function carRumble(race: DriveRace, slot: number): Rumble {
  const car = race.cars[slot];
  if (!car) return SILENT;
  let strong = 0, weak = 0, ms = 90;
  for (const event of race.events) {
    if (event.slot !== slot) continue;
    if (event.kind === 'wreck') { strong = 1; weak = 1; ms = 450; }
    else if (event.kind === 'wall' || event.kind === 'car' || event.kind === 'prop') {
      // A knock at 2 m/s is a tap, a 10 m/s hit a full thump.
      if (event.strength > 1) { strong = Math.max(strong, Math.min(1, event.strength / 10)); weak = Math.max(weak, Math.min(0.6, event.strength / 16)); ms = Math.max(ms, 180); }
    } else if (event.kind === 'scrape') weak = Math.max(weak, 0.45);
  }
  if (car.status === DriveStatus.Racing) {
    const slip = Math.max(Math.abs(car.slipFront), car.drifting ? 0 : Math.abs(car.slipRear));
    if (slip > SLIP_FELT && Math.abs(car.u) > 8) weak = Math.max(weak, Math.min(0.5, 0.15 + (slip - SLIP_FELT) * 3));
    if (car.wall) weak = Math.max(weak, 0.4);
    if (car.offroad && Math.abs(car.u) > 3) { strong = Math.max(strong, 0.12); weak = Math.max(weak, 0.28); }
    if (car.boosting) weak = Math.max(weak, 0.12);
  }
  return strong > 0 || weak > 0 ? { strong, weak, ms } : SILENT;
}

/** The stronger of two rumbles, motor by motor: several ticks run in one frame and a hit on any of them counts. */
export function strongest(a: Rumble, b: Rumble): Rumble {
  if (b === SILENT) return a;
  if (a === SILENT) return b;
  return { strong: Math.max(a.strong, b.strong), weak: Math.max(a.weak, b.weak), ms: Math.max(a.ms, b.ms) };
}

interface Actuator { playEffect?(type: 'dual-rumble', params: { duration: number; strongMagnitude: number; weakMagnitude: number; startDelay?: number }): Promise<unknown>; reset?(): Promise<unknown> }

/** Plays `carRumble` on a gamepad's dual-rumble motors (where the browser offers them), without flooding the
 * controller: a continuous feel refreshes every 60 ms with 100 ms pulses, a hit plays out in full unless a harder one
 * arrives, and silence lets the last pulse end by itself; `stop` cuts it (pause, results). Call it once per frame that
 * ran a race tick. */
export class GamepadRumble {
  #playing: Rumble = SILENT; #busyUntil = 0; #refreshAt = 0;
  apply(pad: Gamepad | null | undefined, rumble: Rumble, now: number): void {
    const actuator = (pad as (Gamepad & { vibrationActuator?: Actuator }) | null | undefined)?.vibrationActuator;
    if (!actuator?.playEffect) return;
    // Nothing to feel: let the current pulse run out by itself (at most a tenth of a second, or a hit's own length).
    if (rumble.strong <= 0 && rumble.weak <= 0) { if (now >= this.#busyUntil) this.#playing = SILENT; return; }
    const harder = rumble.strong > this.#playing.strong + 0.1 || rumble.weak > this.#playing.weak + 0.1;
    if (now < this.#busyUntil && !harder) return;
    const same = Math.abs(rumble.strong - this.#playing.strong) < 0.05 && Math.abs(rumble.weak - this.#playing.weak) < 0.05;
    if (same && now < this.#refreshAt) return;
    void actuator.playEffect('dual-rumble', { duration: Math.max(rumble.ms, 100), strongMagnitude: Math.min(1, rumble.strong), weakMagnitude: Math.min(1, rumble.weak) })?.catch(() => undefined);
    this.#playing = rumble; this.#refreshAt = now + 60; this.#busyUntil = rumble.ms > 100 ? now + rumble.ms : 0;
  }
  stop(pad: Gamepad | null | undefined): void {
    if (this.#playing === SILENT) return;
    void (pad as (Gamepad & { vibrationActuator?: Actuator }) | null | undefined)?.vibrationActuator?.reset?.()?.catch(() => undefined);
    this.#playing = SILENT; this.#busyUntil = 0;
  }
}
