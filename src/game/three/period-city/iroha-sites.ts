// Distances on the uphill road. Positive side is the left verge.
export const UMAGAESHI = 32, INCLINE = 565, CASCADE = 3318, AKECHI_TUNNEL = 6852;

export function onBusApron(p: number, side: number): boolean {
  return side < 0 && p >= UMAGAESHI - 15 && p < UMAGAESHI + 32;
}

export function irohaOpening(p: number, side: number): boolean {
  return side < 0 ? p < 66 || (p >= INCLINE - 34 && p < INCLINE + 23)
    : (p >= CASCADE - 39 && p < CASCADE + 13) || (p >= AKECHI_TUNNEL - 42 && p < AKECHI_TUNNEL + 46);
}
