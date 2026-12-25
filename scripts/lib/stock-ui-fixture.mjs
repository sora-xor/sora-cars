import assert from 'node:assert/strict';

// Set all release inputs in this isolated test process before creating Vite.
// Every test must also intercept network access before navigating.
export function stockUiFixture(network) {
  const profile = process.env.STOCK_UI_PROFILE ?? 'taira';
  assert(['taira', 'minamoto'].includes(profile), 'STOCK_UI_PROFILE must be taira or minamoto');
  const mainnet = profile === 'minamoto';
  // The Minamoto test definition is synthetic. It is never a release pin.
  const xorAssetDefinition = mainnet ? '62Fk4FPcMuLvW5QjDGNF2a4jAmjM' : '6TEAJqbb8oEPmLncoNiMRbLEK6tw';
  const label = mainnet ? 'MINAMOTO MAINNET' : 'TAIRA TESTNET';
  const networkPrefix = mainnet ? 753 : 369;
  const baseUrl = mainnet ? 'https://minamoto.sora.org' : 'https://taira.sora.org';
  const socketOrigin = mainnet ? 'wss://minamoto.sora.org' : 'wss://taira.sora.org';
  // Give the separate portable client a different identity and protocol in the
  // Minamoto run so any native fallback fails against the intercepted fixture.
  Object.assign(process.env, {
    VITE_STOCK_PROFILE: profile, VITE_STOCK_NETWORK_ID: mainnet ? network : '',
    VITE_STOCK_XOR_ASSET_DEFINITION: mainnet ? xorAssetDefinition : '',
    VITE_TAIRA_CONNECT: mainnet ? 'x25519' : 'ml-kem-768',
    VITE_TAIRA_NETWORK_ID: mainnet ? '' : network, VITE_XOR_ASSET_DEFINITION: '6TEAJqbb8oEPmLncoNiMRbLEK6tw',
  });
  return { profile, mainnet, label, networkPrefix, baseUrl, socketOrigin, xorAssetDefinition };
}
