/** Measured along the compiled Nara road. The wall is laid in four-metre bays. */
export const NANENDO = 1108;
export const COURT_START = NANENDO - 28;
export const COURT_END = NANENDO + 12;
export const KASUGA_GATE = 1448;
export const BELL = 1604;
export const BELL_START = BELL - 40;
export const BELL_END = BELL + 12;
export const DAIBUTSU_BEND = 2433;
/** A view of the Prefectural Office's tower, thinned for the game on the owner's word (2026-12-24): the wood hid it in
 * 1986. It shows from the right-hand lane for some 40 m before the bell court; in the left lane the wall's roof is in
 * the way. `near` is the planting along the wall, `far` the wood behind the court. */
export const TOWER_VIEW = { near: { from: 1533, to: BELL + 14 }, far: { from: 1545, to: 1656 } } as const;

export function naraOpening(p: number, side: number, far = false): boolean {
  if (side > 0 && p > TOWER_VIEW[far ? 'far' : 'near'].from && p < TOWER_VIEW[far ? 'far' : 'near'].to) return true;
  if (side > 0) return !far && (p > 1048 && p < COURT_END
    || p > 2300 && p < 2412 || p > 3002 && p < 3040
    || p > 4110 && p < 4145 || p > 4188 && p < 4230);
  if (p > KASUGA_GATE - 35 && p < KASUGA_GATE + 16) return true;
  if (p > DAIBUTSU_BEND - 107 && p < DAIBUTSU_BEND + 34) return true;
  return !far && (p > 3002 && p < 3040 || p > 6195);
}
