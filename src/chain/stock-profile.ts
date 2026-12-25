import { normalizeAssetDefinitionId } from '@iroha/iroha-js/normalizers';
import { NetworkId } from '@iroha/iroha-js/connect-browser';
import {
  accountProtocol, releaseNetworkId, TAIRA_NETWORK_ID, TAIRA_NETWORK_PREFIX, TAIRA_TORII_URL,
  TAIRA_BLS_STOCK_NETWORK_ID, TAIRA_MLKEM_RELAY, TAIRA_XOR_ASSET_DEFINITION,
} from './taira.ts';

function canonicalNetworkId(value: string) {
  return /^hash:[0-9A-F]{63}[13579BDF]#[0-9A-F]{4}$/u.test(value)
    && NetworkId.parse(value).toString() === value;
}

// These origin/prefix pairs are release constants shared with the wallet's
// firstReleaseNetworkIdentity. No endpoint, URL parameter or saved preference
// contributes an identity. Never infer a mainnet genesis from a Torii reply.
export function selectStockRelease(env: Record<string, string | undefined>) {
  const profile = env.VITE_STOCK_PROFILE || 'taira';
  if (profile === 'taira') {
    if (env.VITE_STOCK_NETWORK_ID || env.VITE_STOCK_XOR_ASSET_DEFINITION) {
      throw new Error('Minamoto Stock pins require the Minamoto profile.');
    }
    if (env.VITE_XOR_ASSET_DEFINITION && env.VITE_XOR_ASSET_DEFINITION !== TAIRA_XOR_ASSET_DEFINITION) {
      throw new Error('Taira requires its release XOR definition.');
    }
    const network = releaseNetworkId(env.VITE_TAIRA_NETWORK_ID);
    if (!canonicalNetworkId(network)) throw new Error('Invalid VITE_TAIRA_NETWORK_ID.');
    const connect = env.VITE_TAIRA_CONNECT || (network === TAIRA_BLS_STOCK_NETWORK_ID ? TAIRA_MLKEM_RELAY : undefined);
    const relay = connect === TAIRA_MLKEM_RELAY;
    if (relay && network !== TAIRA_BLS_STOCK_NETWORK_ID) {
      throw new Error('The versioned Taira Connect relay requires the original Taira network.');
    }
    return Object.freeze({
      profile, label: 'TAIRA TESTNET' as const, accountProtocol: accountProtocol(connect),
      pins: Object.freeze({
        baseUrl: TAIRA_TORII_URL, networkPrefix: TAIRA_NETWORK_PREFIX,
        network, xorAssetDefinition: TAIRA_XOR_ASSET_DEFINITION,
        ...(relay ? { connectTransport: TAIRA_MLKEM_RELAY } : {}),
      }),
    });
  }
  if (profile !== 'minamoto') throw new Error('Unknown Stock release profile.');
  const network = env.VITE_STOCK_NETWORK_ID;
  if (!network || !canonicalNetworkId(network)
      || network === TAIRA_NETWORK_ID || network === env.VITE_TAIRA_NETWORK_ID) {
    throw new Error('Minamoto requires its own independently verified VITE_STOCK_NETWORK_ID.');
  }
  // Kagami's Nexus genesis takes an operator-selected definition. The
  // portable Taira client has a separate asset and cannot supply this pin.
  const asset = env.VITE_STOCK_XOR_ASSET_DEFINITION;
  if (!asset || asset === TAIRA_XOR_ASSET_DEFINITION || asset.length > 32
      || normalizeAssetDefinitionId(asset) !== asset) {
    throw new Error('Minamoto requires a distinct canonical VITE_STOCK_XOR_ASSET_DEFINITION.');
  }
  return Object.freeze({
    profile, label: 'MINAMOTO MAINNET' as const, accountProtocol: 'ml-kem-768' as const,
    pins: Object.freeze({ baseUrl: 'https://minamoto.sora.org', networkPrefix: 753, network, xorAssetDefinition: asset }),
  });
}
