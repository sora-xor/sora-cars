import * as THREE from 'three';

/** How fast a 21 W stop bulb comes up and dies down (1/s): nine tenths of its light in about .1 s, gone in about .08 s. */
export const BRAKE_LAMP = { rise: 22, fall: 30 };

/**
 * A stop lamp's light, 0..1. The cars of 1986 have filament bulbs: the wire takes a tenth of a second to heat, so the
 * lens, its reflection on the road and the red in the spray come up together, never in one frame. `level` is the last
 * frame's (undefined: a car just seen, which takes its state at once) and `dt` the race time since, so a paused race
 * holds the lamp and every frame rate draws the same curve. Pure.
 */
export function brakeLamp(level: number | undefined, braking: boolean, dt: number): number {
  const target = braking ? 1 : 0;
  if (level === undefined || !Number.isFinite(level) || !Number.isFinite(dt)) return target;
  if (dt <= 0) return level;
  const next = THREE.MathUtils.damp(level, target, braking ? BRAKE_LAMP.rise : BRAKE_LAMP.fall, dt);
  return Math.abs(next - target) < .004 ? target : next;
}
