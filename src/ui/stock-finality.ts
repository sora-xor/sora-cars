import { TAIRA_BLS_STOCK_NETWORK_ID } from '../chain/taira';

// The original genesis is immutable. A local four-peer build can use
// the same address prefix while having an independent strict trust root.
export function stockFinalityNotice(network: string): string {
  if (network !== TAIRA_BLS_STOCK_NETWORK_ID) return '';
  return `<p class="fine-print" data-stock-testnet><strong>Tairaテストネット</strong>では過去の投票と選出用乱数にBLSを使用しており、全過程が耐量子ではありません。<small lang="en">Taira testnet relies on BLS for historical votes and election randomness. Finality is only partly post-quantum.</small></p>`;
}
