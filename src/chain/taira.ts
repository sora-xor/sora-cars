/** Public genesis-derived identity, pinned independently of the selected Torii endpoint.
 * The public network fixture in tests/fixtures/taira-identity.json and the wallet's
 * docs/testnet-testing.md record the 2026-10-22 identity. The SDK explorer fixture predates it.
 * Check the deployment record against block 1 and account capabilities on each reset.
 */
export const TAIRA_BLS_STOCK_NETWORK_ID = 'hash:4978D0BD15FC32B834672B27BBD8A03653B1DF060A1EEE7E9374D29AF3886D91#6774';
// A fresh genesis must never inherit the original testnet's BLS exception.
export const TAIRA_NETWORK_ID = TAIRA_BLS_STOCK_NETWORK_ID;
export const TAIRA_TORII_URL = 'https://taira.sora.org';
export const TAIRA_NETWORK_PREFIX = 369;
export const TAIRA_XOR_ASSET_DEFINITION = '6TEAJqbb8oEPmLncoNiMRbLEK6tw';
export const TAIRA_MLKEM_RELAY = 'taira-mlkem-v1';
export const TAIRA_MLKEM_PATH = '/v1/connect/ml-kem-768/v1';

/** Build-time overrides support independently reviewed deployments and local qualification. */
export function releaseNetworkId(override?: string): string {
  return override || TAIRA_NETWORK_ID;
}

/** Only the reviewed build selects the account pairing protocol. Stock transactions always use ML-KEM. */
export function accountProtocol(value?: string): 'x25519' | 'ml-kem-768' | null {
  if (!value || value === 'x25519') return 'x25519';
  return value === 'ml-kem-768' || value === TAIRA_MLKEM_RELAY ? 'ml-kem-768' : null;
}
