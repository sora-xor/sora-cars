// SCR1 is bounded separately from the generic archived Iroha proof codec.
export const STOCK_PROOF_LIMIT = 96 * 1024;
// Decimal arrays cost up to four characters per byte. The fixed-width
// statement and the eight-slot outcome fit in the remaining 16 KiB.
export const PROOF_BUNDLE_JSON_LIMIT = 4 * STOCK_PROOF_LIMIT + 16 * 1024;

// Eight original slots across 1,350 rounds plus the replay and complete Stock
// record fit below this byte bound. Export and import use the identical limit.
export const PUBLIC_REPLAY_JSON_LIMIT = 16 * 1024 * 1024;
export function encodePublicReplayJson(value: unknown): string {
  const json = JSON.stringify(value);
  if (typeof json !== 'string' || new TextEncoder().encode(json).length > PUBLIC_REPLAY_JSON_LIMIT) throw new Error('Public recovery JSON exceeds the 16 MiB bound.');
  return json;
}
