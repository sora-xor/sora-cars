import { pqPublicKeyHex } from '../../src/network/stock-pq.ts';

/** Fixed, independent gameplay keys for the synthetic peer fixtures. */
export function fixturePqSeed(slot: number): Uint8Array {
  return new Uint8Array(32).fill(101 + slot);
}

export function fixturePqKey(slot: number): string {
  return pqPublicKeyHex(fixturePqSeed(slot));
}
