import { CONTROL } from '../rules';

/** The original six buttons are also the entire native and network input. Local
 * driving stores partial stick travel above them, in 1/255 steps. Full travel
 * has the same encoding as pressing a steering key. */
export const BUTTON_MASK = 63;
const STEER = CONTROL.left | CONTROL.right;

/** Local versions that record partial stick travel on the player's car. */
export type AnalogSteering = 2 | 3 | 4;
export function isAnalogSteering(version: unknown): version is AnalogSteering {
  return version === 2 || version === 3 || version === 4;
}

export function isDriveControl(value: number, allowAnalog: boolean): boolean {
  if (!Number.isInteger(value) || value < 0 || value >= (255 << 6)) return false;
  const direction = value & STEER;
  return value <= BUTTON_MASK || allowAnalog && (direction === CONTROL.left || direction === CONTROL.right);
}

export function steeringStrength(control: number): number {
  return (control >>> 6 || 255) / 255;
}

/** Rescale the travel outside the stick's existing dead zone. */
function stickControl(axis: number): number {
  const depth = Math.abs(axis);
  if (!Number.isFinite(depth) || depth <= 0.2) return 0;
  const direction = axis < 0 ? CONTROL.left : CONTROL.right;
  if (depth >= 1) return direction;
  const strength = Math.max(1, Math.min(254, Math.round((depth - 0.2) / 0.8 * 255)));
  return direction | strength << 6;
}

/** Snapshot each read, since a browser may update a Gamepad in place. */
export function sampleGamepad(pad?: { readonly axes: readonly number[]; readonly buttons: readonly Pick<GamepadButton, 'pressed'>[] } | null) {
  let buttons = 0;
  if (pad?.buttons[14]?.pressed) buttons |= CONTROL.left;
  if (pad?.buttons[15]?.pressed) buttons |= CONTROL.right;
  if (pad?.buttons[7]?.pressed) buttons |= CONTROL.throttle;
  if (pad?.buttons[6]?.pressed) buttons |= CONTROL.brake;
  if (pad?.buttons[0]?.pressed) buttons |= CONTROL.boost;
  if (pad?.buttons[1]?.pressed) buttons |= CONTROL.drift;
  return { buttons, stick: stickControl(pad?.axes[0] ?? 0) };
}

/** Keys, touch and D-pad steer at full strength, even with a deflected stick.
 * Native and live races keep their original digital combination of all inputs. */
export function combineControls(keys: number, pad: ReturnType<typeof sampleGamepad>, allowAnalog: boolean): number {
  const buttons = keys | pad.buttons;
  if (!allowAnalog) return (buttons | pad.stick) & BUTTON_MASK;
  return buttons & STEER ? buttons : buttons | pad.stick;
}
