import { CONNECT_SIGN_REQUEST_TX_FRAME_OVERHEAD_V1 } from '@iroha/iroha-js/connect-browser';

// TAIRA Wallet's UI admits a complete encrypted frame up to 512 KiB. The pinned
// SDK counts both hops, including Torii's expanded 32-byte session identifier.
export const WALLET_FRAME_LIMIT = 512 * 1024;
export const WALLET_PAYLOAD_LIMIT = WALLET_FRAME_LIMIT - CONNECT_SIGN_REQUEST_TX_FRAME_OVERHEAD_V1;

export function walletFrameBytes(payloadBytes: number): number {
  if (!Number.isSafeInteger(payloadBytes) || payloadBytes < 1) throw new RangeError('Invalid wallet transaction size.');
  if (payloadBytes > WALLET_PAYLOAD_LIMIT) {
    throw new RangeError('署名要求がウォレットの上限を超えています。 / Encrypted signing request exceeds the 512 KiB wallet frame limit.');
  }
  return payloadBytes + CONNECT_SIGN_REQUEST_TX_FRAME_OVERHEAD_V1;
}
