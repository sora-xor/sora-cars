// Distances from the station along the local Route 119 / 120 alignment.
export const CARVER = 3780;
export const SHIROGAKE = 5040;
export const KIYOTAKI_SHRINE = 5250;
export const SHRINE_WALK = { p: KIYOTAKI_SHRINE - 1.6, side: -1, approach: 5.4 } as const;
export const PUMP_DRIVE = 8;

// Leave the old wall and automatic trees out of the gully, rock face
// and shrine approach. The far hillside still carries its own forest.
export function kiyotakiOpening(p: number, side: number): boolean {
  return Math.abs(p - 4567) < 43 || side < 0 && (
    Math.abs(p - SHIROGAKE) < 44 || p > KIYOTAKI_SHRINE - 41 && p < KIYOTAKI_SHRINE + 31);
}
