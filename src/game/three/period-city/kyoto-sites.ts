/** Visual stations, in metres along the compiled Kyoto circuit. */
export const NIJO = { gate: 9832, turret: 9904, crest: 34 } as const;
export const NISHI = { gate: 12215, amida: 12312 } as const;
export const CHION = 3712;

/** Preserve the gap in the foreground foliage as the camera approaches.
 * Keep the more distant trees behind the temple and castle walls. */
export function kyotoOpening(p: number, side: number, far = false) {
  if (!far && p > 7574 && p < 7616) return true;
  if (side > 0) return !far && p > 3040 && p < 3096;
  if (far) return Math.abs(p - NIJO.gate) < 20 || Math.abs(p - NIJO.turret) < 12
    || Math.abs(p - NISHI.gate) < 20 || Math.abs(p - NISHI.amida) < 16 || Math.abs(p - CHION) < 16;
  return p >= 3512 && p <= 3551 || p > 3040 && p < 3122
    || p > CHION-48 && p < CHION+12 || p > NIJO.gate-94 && p < NIJO.turret+19
    || p > NISHI.gate-75 && p < NISHI.gate+22 || p > NISHI.amida-48 && p < NISHI.amida+15;
}
