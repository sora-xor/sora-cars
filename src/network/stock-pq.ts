import { sha3_384 } from '@noble/hashes/sha3';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';

export const PQ_KEY_BYTES = 1952;
export const PQ_SIGNATURE_BYTES = 3309;
const DOMAIN = new TextEncoder().encode('sora-cars/stock/checkpoint/v1\0');

function canonical(value: unknown, bytes: number): value is string {
  return typeof value === 'string' && value.length === bytes * 2 && /^[0-9a-f]+$/.test(value);
}

export function isPqPublicKey(value: unknown): value is string {
  return canonical(value, PQ_KEY_BYTES) && !/^0+$/.test(value);
}

function expand(seed: Uint8Array) {
  if (!(seed instanceof Uint8Array) || seed.length !== 32) throw new Error('Expected a 32-byte ML-DSA-65 seed.');
  return ml_dsa65.keygen(seed);
}

export function pqPublicKeyHex(seed: Uint8Array): string {
  const { publicKey, secretKey } = expand(seed);
  secretKey.fill(0);
  return bytesToHex(publicKey);
}

/** The native Stock verifier receives a pure ML-DSA-65 signature on these
 * 48 bytes. The input frame is the exact canonical SDK checkpoint frame. */
export function pqCheckpointDigest(frame: Uint8Array): Uint8Array {
  return sha3_384.create().update(DOMAIN).update(frame).digest();
}

export function verifyPqSignature(signatureHex: unknown, frame: Uint8Array, pqKeyHex: string): boolean {
  if (!canonical(signatureHex, PQ_SIGNATURE_BYTES) || !isPqPublicKey(pqKeyHex)) return false;
  return ml_dsa65.verify(hexToBytes(signatureHex), pqCheckpointDigest(frame), hexToBytes(pqKeyHex));
}

/** Expand a race-only key once. Keep the seed outside peer and replay state. */
export function checkpointSigner(seed: Uint8Array, expectedKeyHex: string) {
  const { publicKey, secretKey } = expand(seed);
  if (bytesToHex(publicKey) !== expectedKeyHex) {
    secretKey.fill(0);
    throw new Error('ML-DSA-65 key does not belong to this finalized race slot.');
  }
  let closed = false;
  return {
    sign(frame: Uint8Array): string {
      if (closed) throw new Error('Checkpoint signer is closed.');
      return bytesToHex(ml_dsa65.sign(pqCheckpointDigest(frame), secretKey));
    },
    close(): void { closed = true; secretKey.fill(0); },
  };
}
