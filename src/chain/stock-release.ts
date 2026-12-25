import { selectStockRelease } from './stock-profile';

// Explicit build inputs keep the local portable endpoint separate from
// native Stock entry, account pairing and the settlement requester.
export const stockRelease = selectStockRelease(typeof import.meta.env === 'undefined' ? {} : {
  VITE_STOCK_PROFILE: import.meta.env.VITE_STOCK_PROFILE,
  VITE_STOCK_NETWORK_ID: import.meta.env.VITE_STOCK_NETWORK_ID,
  VITE_STOCK_XOR_ASSET_DEFINITION: import.meta.env.VITE_STOCK_XOR_ASSET_DEFINITION,
  VITE_TAIRA_NETWORK_ID: import.meta.env.VITE_TAIRA_NETWORK_ID,
  VITE_TAIRA_CONNECT: import.meta.env.VITE_TAIRA_CONNECT,
  VITE_XOR_ASSET_DEFINITION: import.meta.env.VITE_XOR_ASSET_DEFINITION,
});
