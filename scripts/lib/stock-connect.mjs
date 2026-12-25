import {
  TAIRA_BLS_STOCK_NETWORK_ID, TAIRA_MLKEM_PATH, TAIRA_MLKEM_RELAY, TAIRA_NETWORK_PREFIX, TAIRA_TORII_URL,
} from '../../src/chain/taira.ts';

// The standalone relay describes the same Connect bus used by both socket
// roles. Its v1 response contains no ledger or account readiness information.
export function tairaRelayStatus(status) {
  return status?.version === 1 && status.network_id === TAIRA_BLS_STOCK_NETWORK_ID
    && status.transport === 'ML-KEM-768' && Object.keys(status).length === 5
    && status.frame_max_bytes === 196608 && status.session_buffer_max_bytes === 262144;
}

function requireRelay(pins) {
  if (pins.connectTransport !== TAIRA_MLKEM_RELAY || pins.baseUrl !== TAIRA_TORII_URL
      || pins.network !== TAIRA_BLS_STOCK_NETWORK_ID || pins.networkPrefix !== TAIRA_NETWORK_PREFIX) {
    throw new Error('Unexpected Stock Connect transport or network.');
  }
}

// Torii reports its integrated bus at /v1/games/capabilities. When a release
// routes the actual transaction sockets to the separate relay, only that
// relay's own limits can size a SignRequestTx. Never retry the other bus.
export function stockTransactionTransport(pins, game, relay) {
  if (pins.connectTransport === undefined) return game?.connect_transport;
  requireRelay(pins);
  if (!tairaRelayStatus(relay)) return undefined;
  return { enabled:true, policy:{
    frame_max_bytes:relay.frame_max_bytes, session_buffer_max_bytes:relay.session_buffer_max_bytes,
  } };
}

// The SDK keeps its original HTTPS identity boundary. Only Connect registration,
// the one-use sockets and session management move to the optional relay.
export function stockConnectTransport(pins, fetchImpl, webSocketImpl) {
  if (pins.connectTransport === undefined) return { fetchImpl, webSocketImpl, walletUri: uri => uri };
  requireRelay(pins);
  function http(url, init) {
    const target = new URL(url);
    if (target.origin !== TAIRA_TORII_URL || target.username || target.password || target.hash) {
      throw new Error('Unexpected Stock request origin.');
    }
    if (!target.pathname.startsWith('/v1/connect/')) return fetchImpl(url, init);
    if (target.search || !/^\/v1\/connect\/session(?:\/[A-Za-z0-9_-]{43})?$/u.test(target.pathname)) {
      throw new Error('Unexpected Stock Connect request.');
    }
    target.pathname = TAIRA_MLKEM_PATH + target.pathname.slice('/v1/connect'.length);
    return fetchImpl(target, { ...init, redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
  }
  function Socket(url, protocols) {
    const target = new URL(url);
    if (target.origin !== 'wss://taira.sora.org' || target.username || target.password || target.hash
        || target.pathname !== '/v1/connect/ws' || !/^\?sid=[A-Za-z0-9_-]{43}&role=app$/u.test(target.search)) {
      throw new Error('Unexpected Stock Connect socket.');
    }
    target.pathname = TAIRA_MLKEM_PATH + '/ws';
    const WebSocketClient = webSocketImpl ?? globalThis.WebSocket;
    return new WebSocketClient(target.href, protocols);
  }
  function walletUri(uri) {
    const target = new URL(uri);
    const q = target.searchParams;
    if (target.protocol !== 'iroha:' || target.host !== 'connect' || target.hash
        || q.get('node') !== TAIRA_TORII_URL || q.get('network_id') !== TAIRA_BLS_STOCK_NETWORK_ID
        || q.get('role') !== 'wallet' || q.get('v') !== '1' || q.has('transport')) {
      throw new Error('Unexpected Stock Connect pairing link.');
    }
    // This tag chooses the matching desktop socket after the native SDK
    // validates both links. It grants no permissions and selects no host.
    return uri + '&transport=' + TAIRA_MLKEM_RELAY;
  }
  return { fetchImpl: http, webSocketImpl: Socket, walletUri };
}
